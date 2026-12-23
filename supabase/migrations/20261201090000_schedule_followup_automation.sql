-- Auto-Pilot pipeline: pg_cron calls the cron-scheduler edge function every 15 minutes; cron-scheduler queues
-- follow-up / review-request jobs into job_queue and dispatches due jobs to the send-message edge function.
--
-- Secrets are NOT stored here. Create them once per project in the SQL editor (never in git):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<same value as the CRON_SECRET edge function secret>', 'snapquote_cron_secret');
-- Without them private.invoke_followup_scheduler() raises. With them, an HTTP error from cron-scheduler (not deployed,
-- or deployed without --no-verify-jwt) still shows as success in cron.job_run_details; check net._http_response.
--
-- This migration does NOT start the schedule. Enable it by hand after cron-scheduler is deployed with
-- --no-verify-jwt and the vault secrets exist (see the end of this file).

-- Do not queue behind a long transaction while holding locks on job_queue.
set local lock_timeout = '5s';

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- When the job was actually sent. Stage 2 of the quote chaser is timed from this server-only value because
-- browser sync can overwrite estimates.first_followed_up_at.
alter table public.job_queue add column if not exists completed_at timestamp with time zone;

do $$
declare
  extra_policies text;
  duplicate_groups int;
begin
  -- Jobs become emails, so only the service role (edge functions) may write them. The app only reads job_queue.
  drop policy if exists "Users can insert own job queue" on public.job_queue;
  drop policy if exists "Users cannot insert jobs directly" on public.job_queue;
  revoke insert, update, delete, truncate on public.job_queue from public, anon, authenticated;
  grant select on public.job_queue to authenticated;
  grant select, insert, update on public.job_queue to service_role;

  select string_agg(policyname, ', ')
    into extra_policies
    from pg_policies
   where schemaname = 'public' and tablename = 'job_queue'
     and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL');
  if extra_policies is not null then
    raise exception 'unexpected write policies on job_queue, review before applying: %', extra_policies;
  end if;

  select count(*)
    into duplicate_groups
    from (
      select 1
        from public.job_queue
       where payload ? 'estimate_id'
         -- The unique index never collides on NULL keys, so JSON-null estimate ids are not duplicates.
         and payload->>'estimate_id' is not null
       group by payload->>'estimate_id', task_type, coalesce(payload->>'followup_stage', '0')
      having count(*) > 1
    ) as duplicates;
  if duplicate_groups > 0 then
    raise exception 'job_queue has % duplicate (estimate, task, stage) groups; mark the extras failed before applying', duplicate_groups;
  end if;
end
$$;

-- No scheduler ever ran in production, so every pending/processing row predates this pipeline. Some may have been
-- inserted by browsers through the old "Users can insert own job queue" policy with arbitrary recipients. Close them
-- (kept, not deleted) so the first scheduler run cannot mass-send stale or forged emails.
update public.job_queue
   set status = 'failed',
       error_message = 'closed before automation launch (migration 20261201090000)',
       updated_at = timezone('utc'::text, now())
 where status in ('pending', 'processing');

-- One job per estimate, task and stage, so overlapping or retried scheduler runs can never queue a second email.
create unique index if not exists job_queue_dedupe_key
  on public.job_queue ((payload->>'estimate_id'), task_type, (coalesce(payload->>'followup_stage', '0')))
  where payload ? 'estimate_id';

-- Atomic "insert or bump" for ops alerts from edge functions. A select-then-insert races on the partial unique
-- index idx_ops_alerts_alert_key_unresolved, and PostgREST upsert cannot target a partial index.
create or replace function public.record_automation_ops_alert(
  p_alert_key text,
  p_message text,
  p_context jsonb default '{}'::jsonb,
  p_severity text default 'error'
)
returns void
language sql
set search_path = ''
as $$
  insert into public.ops_alerts (source, severity, alert_key, message, context)
  values ('automation', p_severity, left(p_alert_key, 120), left(p_message, 500), coalesce(p_context, '{}'::jsonb))
  on conflict (alert_key) where resolved_at is null
  do update set
    occurrences = public.ops_alerts.occurrences + 1,
    last_seen_at = timezone('utc'::text, now()),
    severity = excluded.severity,
    message = excluded.message,
    context = excluded.context;
$$;

revoke all on function public.record_automation_ops_alert(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.record_automation_ops_alert(text, text, jsonb, text) to service_role;

-- Not exposed through the Data API (only public/graphql_public are), so browsers cannot trigger the scheduler.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.invoke_followup_scheduler()
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  project_url text;
  cron_secret text;
begin
  select decrypted_secret into project_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into cron_secret from vault.decrypted_secrets where name = 'snapquote_cron_secret';

  if coalesce(project_url, '') = '' or coalesce(cron_secret, '') = '' then
    raise exception 'automation scheduler: vault secret project_url or snapquote_cron_secret is missing';
  end if;

  -- 140s stays under the 150s edge function idle timeout; cron-scheduler budgets its own work below that.
  return net.http_post(
    url := rtrim(project_url, '/') || '/functions/v1/cron-scheduler',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', cron_secret),
    timeout_milliseconds := 140000
  );
end;
$$;

revoke all on function private.invoke_followup_scheduler() from public, anon, authenticated;

-- Enable by hand in the SQL editor once cron-scheduler is deployed (--no-verify-jwt) and both vault secrets exist.
-- cron.schedule replaces an existing job with the same name, so running it twice is safe:
--   select cron.schedule('snapquote-followup-scheduler', '*/15 * * * *', 'select private.invoke_followup_scheduler();');
-- Stop it with: select cron.unschedule('snapquote-followup-scheduler');
