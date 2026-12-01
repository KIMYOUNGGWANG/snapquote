import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    dueWindow,
    getDelayHours,
    isReviewCandidate,
    isStage1Candidate,
    isStage2Candidate,
    isValidRecipientEmail,
    monthPeriodStart,
    remainingEmailQuota,
    resolvePlanTier,
    safeReviewLink,
    shuffle,
    type CandidateEstimate,
    type DelaySettings,
} from '../_shared/automation-rules.ts'

// Auto-Pilot scheduler. pg_cron calls it every 15 minutes (private.invoke_followup_scheduler, see migration
// 20261201090000). Each run: revive jobs stuck in 'processing', queue due follow-up / review-request jobs within
// each user's monthly email quota, then hand due jobs to the send-message function.

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? ''
const JOB_RUNNER_SECRET = Deno.env.get('JOB_RUNNER_SECRET') ?? CRON_SECRET

const supabase = createClient(supabaseUrl, supabaseKey)

// Budgets keep a run under the 150s edge function limit (pg_net waits 140s).
const QUEUE_BUDGET_MS = 60_000
const TOTAL_BUDGET_MS = 100_000
const SEND_TIMEOUT_MS = 15_000
const MAX_JOBS_PER_USER_PER_RUN = 20
const DISPATCH_LIMIT_PER_RUN = 25
const CANDIDATE_LIMIT = 100
const STUCK_AFTER_MS = 30 * 60 * 1000

type EstimateRow = CandidateEstimate & {
    id: string
    estimate_number?: string | null
    clients?: { name?: string | null; email?: string | null } | null
}

type QueueTarget = {
    estimate: EstimateRow
    taskType: 'email_followup' | 'review_request'
    stage: 1 | 2 | null
    markerColumn: 'first_followup_queued_at' | 'second_followup_queued_at' | 'review_requested_at'
}

type RunSummary = {
    recovered: number
    queued: string[]
    skipped_no_email: number
    dispatched: number
    dispatch_failed: number
    users_skipped_for_budget: number
}

function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function secretsMatch(given: string | null, expected: string): boolean {
    if (!given || given.length !== expected.length) return false
    let diff = 0
    for (let index = 0; index < expected.length; index += 1) diff |= given.charCodeAt(index) ^ expected.charCodeAt(index)
    return diff === 0
}

function errorText(error: unknown): string {
    if (error instanceof Error) return error.message
    if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message)
    return String(error)
}

async function recordAlert(alertKey: string, message: string, context: Record<string, unknown>): Promise<void> {
    const { error } = await supabase.rpc('record_automation_ops_alert', {
        p_alert_key: alertKey,
        p_message: message,
        p_context: context,
    })
    if (error) console.error('Failed to record ops alert:', alertKey, error)
}

async function recoverStuckJobs(now: number): Promise<number> {
    const { data, error } = await supabase
        .from('job_queue')
        .select('id, attempt_count, max_attempts, last_attempt_at, updated_at, created_at')
        .eq('status', 'processing')
        .limit(100)
    if (error) throw error

    let recovered = 0
    for (const job of data ?? []) {
        const lastTouched = Date.parse(job.last_attempt_at ?? job.updated_at ?? job.created_at ?? '')
        if (Number.isFinite(lastTouched) && now - lastTouched < STUCK_AFTER_MS) continue

        // send-message counts an attempt when it stamps last_attempt_at; count it here when that never landed,
        // so a job that keeps dying still reaches max_attempts instead of cycling forever.
        const attempts = Number(job.attempt_count || 0) + (job.last_attempt_at ? 0 : 1)
        const exhausted = attempts >= Number(job.max_attempts || 3)
        const nowIso = new Date(now).toISOString()
        const { error: updateError } = await supabase
            .from('job_queue')
            .update(
                exhausted
                    ? { status: 'failed', attempt_count: attempts, error_message: 'stuck_in_processing', updated_at: nowIso }
                    : { status: 'pending', attempt_count: attempts, scheduled_for: nowIso, error_message: 'recovered_from_processing', updated_at: nowIso }
            )
            .eq('id', job.id)
            .eq('status', 'processing')
        if (updateError) {
            await recordAlert('automation_scheduler_error', 'Failed to recover a stuck job', { job_id: job.id, error: errorText(updateError) })
            continue
        }
        recovered += 1
    }
    return recovered
}

async function loadShareStatuses(userId: string, estimateIds: string[]): Promise<Map<string, string>> {
    const statuses = new Map<string, string>()
    if (estimateIds.length === 0) return statuses
    const { data, error } = await supabase
        .from('estimate_share_links')
        .select('estimate_id, status')
        .eq('user_id', userId)
        .in('estimate_id', estimateIds)
    if (error) throw error
    for (const row of data ?? []) statuses.set(String(row.estimate_id), String(row.status))
    return statuses
}

const ESTIMATE_COLUMNS = 'id, estimate_number, status, sent_at, created_at, first_followup_queued_at, second_followup_queued_at, first_followed_up_at, last_followed_up_at, superseded_by_estimate_id, review_requested_at, payment_completed_at, clients(name, email)'

async function findStage1(userId: string, settings: DelaySettings | null, now: number): Promise<QueueTarget[]> {
    const window = dueWindow(getDelayHours(settings, 1), now)
    const { data, error } = await supabase
        .from('estimates')
        .select(ESTIMATE_COLUMNS)
        .eq('user_id', userId)
        .eq('status', 'sent')
        .is('first_followup_queued_at', null)
        .or(`and(sent_at.gte.${window.from},sent_at.lte.${window.to}),and(sent_at.is.null,created_at.gte.${window.from},created_at.lte.${window.to})`)
        .limit(CANDIDATE_LIMIT)
    if (error) throw error

    const rows = (data ?? []) as EstimateRow[]
    const shares = await loadShareStatuses(userId, rows.map((row) => row.id))
    return rows
        .filter((row) => isStage1Candidate(row, shares.get(row.id), settings, now))
        .map((estimate) => ({ estimate, taskType: 'email_followup', stage: 1, markerColumn: 'first_followup_queued_at' }))
}

async function findStage2(userId: string, settings: DelaySettings | null, now: number): Promise<QueueTarget[]> {
    const gapHours = getDelayHours(settings, 2) - getDelayHours(settings, 1)
    const window = dueWindow(gapHours, now)
    const { data: jobs, error: jobsError } = await supabase
        .from('job_queue')
        .select('payload, completed_at')
        .eq('user_id', userId)
        .eq('task_type', 'email_followup')
        .eq('status', 'completed')
        .eq('payload->>followup_stage', '1')
        .gte('completed_at', window.from)
        .lte('completed_at', window.to)
        .limit(CANDIDATE_LIMIT)
    if (jobsError) throw jobsError

    const completedAtByEstimate = new Map<string, string>()
    for (const job of jobs ?? []) {
        const estimateId = typeof job.payload?.estimate_id === 'string' ? job.payload.estimate_id : ''
        if (estimateId && job.completed_at) completedAtByEstimate.set(estimateId, job.completed_at)
    }
    const estimateIds = [...completedAtByEstimate.keys()]
    if (estimateIds.length === 0) return []

    const { data, error } = await supabase
        .from('estimates')
        .select(ESTIMATE_COLUMNS)
        .eq('user_id', userId)
        .in('id', estimateIds)
    if (error) throw error

    const rows = (data ?? []) as EstimateRow[]
    const shares = await loadShareStatuses(userId, rows.map((row) => row.id))
    return rows
        .filter((row) => isStage2Candidate(row, shares.get(row.id), completedAtByEstimate.get(row.id), settings, now))
        .map((estimate) => ({ estimate, taskType: 'email_followup', stage: 2, markerColumn: 'second_followup_queued_at' }))
}

async function findReviewRequests(userId: string, now: number): Promise<QueueTarget[]> {
    const { data, error } = await supabase
        .from('estimates')
        .select(ESTIMATE_COLUMNS)
        .eq('user_id', userId)
        .eq('status', 'paid')
        .is('review_requested_at', null)
        .not('payment_completed_at', 'is', null)
        .limit(CANDIDATE_LIMIT)
    if (error) throw error

    return ((data ?? []) as EstimateRow[])
        .filter((row) => isReviewCandidate(row, now))
        .map((estimate) => ({ estimate, taskType: 'review_request', stage: null, markerColumn: 'review_requested_at' }))
}

async function recordNoEmailSkip(userId: string, target: QueueTarget): Promise<void> {
    const label = target.stage ? `stage${target.stage}` : 'review'
    const { error } = await supabase.from('analytics_events').upsert(
        {
            user_id: userId,
            event_name: 'followup_skipped_no_email',
            estimate_id: target.estimate.id,
            estimate_number: target.estimate.estimate_number,
            channel: 'automation',
            external_id: `followup_skip_no_email:${target.estimate.id}:${label}`,
            metadata: { automation: target.taskType, stage: target.stage, reason: 'missing_or_invalid_client_email' },
        },
        { onConflict: 'external_id', ignoreDuplicates: true }
    )
    if (error) console.error('Failed to record skipped follow-up:', error)
}

/** Returns true when a job now exists for the target (newly inserted or already queued earlier). */
async function queueTarget(
    userId: string,
    target: QueueTarget,
    businessName: string | null,
    settings: DelaySettings | null,
    now: number
): Promise<boolean> {
    const { estimate } = target
    const payload: Record<string, unknown> = {
        estimate_id: estimate.id,
        estimate_number: estimate.estimate_number,
        client_name: estimate.clients?.name,
        client_email: estimate.clients?.email,
        business_name: businessName,
    }
    if (target.stage) payload.followup_stage = target.stage
    if (target.taskType === 'review_request') payload.review_link = safeReviewLink(settings?.review_link)

    const nowIso = new Date(now).toISOString()
    const { error: insertError } = await supabase.from('job_queue').insert({
        user_id: userId,
        task_type: target.taskType,
        payload,
        scheduled_for: nowIso,
        max_attempts: 3,
    })
    // 23505: job_queue_dedupe_key says this estimate/stage was already queued; just make sure the marker is set.
    const alreadyQueued = insertError?.code === '23505'
    if (insertError && !alreadyQueued) {
        await recordAlert('automation_scheduler_error', 'Failed to queue an automation job', {
            user_id: userId,
            estimate_id: estimate.id,
            task_type: target.taskType,
            error: errorText(insertError),
        })
        return false
    }

    const { error: markerError } = await supabase
        .from('estimates')
        .update({ [target.markerColumn]: nowIso })
        .eq('id', estimate.id)
        .is(target.markerColumn, null)
    if (markerError) {
        // Not fatal: the dedupe index still blocks a second job for this estimate/stage.
        await recordAlert('automation_scheduler_error', 'Failed to mark an estimate as queued', {
            estimate_id: estimate.id,
            column: target.markerColumn,
            error: errorText(markerError),
        })
    }
    return !alreadyQueued
}

async function queueForUser(
    userId: string,
    automations: Map<string, DelaySettings | null>,
    now: number,
    summary: RunSummary
): Promise<void> {
    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('plan_tier, stripe_subscription_status, referral_trial_ends_at, referral_bonus_ends_at, business_name')
        .eq('id', userId)
        .maybeSingle()
    if (profileError) throw profileError

    const { data: usage, error: usageError } = await supabase
        .from('usage_counters_monthly')
        .select('send_email_count')
        .eq('user_id', userId)
        .eq('period_start', monthPeriodStart(now))
        .maybeSingle()
    if (usageError) throw usageError

    const { count: pendingJobs, error: pendingError } = await supabase
        .from('job_queue')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('status', ['pending', 'processing'])
    if (pendingError) throw pendingError

    let remaining = Math.min(
        MAX_JOBS_PER_USER_PER_RUN,
        remainingEmailQuota(resolvePlanTier(profile, now), Number(usage?.send_email_count || 0), pendingJobs ?? 0)
    )
    if (remaining <= 0) return

    const targets: Array<{ target: QueueTarget; settings: DelaySettings | null }> = []
    if (automations.has('quote_chaser')) {
        const settings = automations.get('quote_chaser') ?? null
        for (const target of await findStage1(userId, settings, now)) targets.push({ target, settings })
        for (const target of await findStage2(userId, settings, now)) targets.push({ target, settings })
    }
    if (automations.has('review_request')) {
        const settings = automations.get('review_request') ?? null
        for (const target of await findReviewRequests(userId, now)) targets.push({ target, settings })
    }

    const businessName = typeof profile?.business_name === 'string' ? profile.business_name : null
    for (const { target, settings } of targets) {
        if (remaining <= 0) break
        if (!isValidRecipientEmail(target.estimate.clients?.email)) {
            summary.skipped_no_email += 1
            await recordNoEmailSkip(userId, target)
            continue
        }
        if (await queueTarget(userId, target, businessName, settings, now)) {
            remaining -= 1
            summary.queued.push(`${target.estimate.id}:${target.stage ? `stage${target.stage}` : 'review'}`)
        }
    }
}

async function queueDueJobs(startedAt: number, summary: RunSummary): Promise<void> {
    const { data, error } = await supabase
        .from('automations')
        .select('user_id, type, settings')
        .eq('is_enabled', true)
    if (error) throw error

    const byUser = new Map<string, Map<string, DelaySettings | null>>()
    for (const row of data ?? []) {
        const types = byUser.get(row.user_id) ?? new Map<string, DelaySettings | null>()
        types.set(row.type, (row.settings ?? null) as DelaySettings | null)
        byUser.set(row.user_id, types)
    }

    // Random order so a slow run never starves the same users at the end of the list.
    const users = shuffle([...byUser.keys()])
    for (let index = 0; index < users.length; index += 1) {
        if (Date.now() - startedAt > QUEUE_BUDGET_MS) {
            summary.users_skipped_for_budget = users.length - index
            break
        }
        const userId = users[index]
        try {
            await queueForUser(userId, byUser.get(userId)!, Date.now(), summary)
        } catch (userError) {
            await recordAlert('automation_scheduler_error', 'Failed to queue jobs for a user', {
                user_id: userId,
                error: errorText(userError),
            })
        }
    }
}

async function dispatchDueJobs(startedAt: number, summary: RunSummary): Promise<void> {
    const { data, error } = await supabase
        .from('job_queue')
        .select('id')
        .eq('status', 'pending')
        .lte('scheduled_for', new Date().toISOString())
        .order('scheduled_for', { ascending: true })
        .limit(DISPATCH_LIMIT_PER_RUN)
    if (error) throw error

    const failures: Array<{ job_id: string; status?: number; error?: string }> = []
    for (const job of data ?? []) {
        if (Date.now() - startedAt > TOTAL_BUDGET_MS) break
        try {
            const response = await fetch(`${supabaseUrl}/functions/v1/send-message`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-job-secret': JOB_RUNNER_SECRET },
                body: JSON.stringify({ job_id: job.id }),
                signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
            })
            if (response.ok) summary.dispatched += 1
            else failures.push({ job_id: job.id, status: response.status, error: (await response.text()).slice(0, 300) })
        } catch (dispatchError) {
            failures.push({ job_id: job.id, error: errorText(dispatchError) })
        }
    }

    summary.dispatch_failed = failures.length
    if (failures.length > 0) {
        await recordAlert('automation_dispatch_failed', `${failures.length} automation job(s) failed to send`, {
            failures: failures.slice(0, 10),
        })
    }
}

Deno.serve(async (req: Request) => {
    if (!CRON_SECRET) {
        await recordAlert('automation_secret_missing', 'cron-scheduler has no CRON_SECRET', {})
        return json({ error: 'CRON_SECRET is not configured' }, 503)
    }

    const bearer = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? null
    if (!secretsMatch(req.headers.get('x-cron-secret'), CRON_SECRET) && !secretsMatch(bearer, CRON_SECRET)) {
        return json({ error: 'Unauthorized' }, 401)
    }

    const startedAt = Date.now()
    const summary: RunSummary = {
        recovered: 0,
        queued: [],
        skipped_no_email: 0,
        dispatched: 0,
        dispatch_failed: 0,
        users_skipped_for_budget: 0,
    }

    try {
        summary.recovered = await recoverStuckJobs(startedAt)
        await queueDueJobs(startedAt, summary)
        await dispatchDueJobs(startedAt, summary)
        if (summary.users_skipped_for_budget > 0) {
            await recordAlert('automation_scheduler_error', 'Scheduler ran out of time before queueing every user', {
                users_skipped: summary.users_skipped_for_budget,
            })
        }
        return json({ success: true, ...summary, queued: summary.queued.length, details: summary.queued })
    } catch (error) {
        console.error('Scheduler error:', error)
        await recordAlert('automation_scheduler_error', 'cron-scheduler run failed', { error: errorText(error) })
        return json({ error: errorText(error) }, 500)
    }
})
