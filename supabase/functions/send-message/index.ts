import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    SEND_EMAIL_LIMITS,
    isValidRecipientEmail,
    monthPeriodStart,
    resolvePlanTier,
    safeReviewLink,
} from '../_shared/automation-rules.ts'

// This function processes a single job from the job_queue.
// Called by cron-scheduler for each due job (x-job-secret header).

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const JOB_RUNNER_SECRET = Deno.env.get('JOB_RUNNER_SECRET') ?? Deno.env.get('CRON_SECRET') ?? ''
const DEFAULT_RESEND_COST_USD = 0.001
// Same rule as lib/email-from.ts (Deno can't import it): onboarding@resend.dev only reaches the Resend
// account owner, so real customer mail needs RESEND_FROM_EMAIL on a domain verified in Resend.
const CONFIGURED_FROM_ADDRESS = (Deno.env.get('RESEND_FROM_EMAIL') ?? '').trim()
const EMAIL_FROM = `SnapQuote <${
    /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(CONFIGURED_FROM_ADDRESS) ? CONFIGURED_FROM_ADDRESS : 'onboarding@resend.dev'
}>`
const RESEND_TIMEOUT_MS = 15_000
// Resend returns this 409 while an earlier request with the same Idempotency-Key is still running.
class RetryLaterError extends Error {}

const supabase = createClient(supabaseUrl, supabaseKey)

// Security: HTML escape function to prevent XSS
function escapeHtml(text: string | undefined | null): string {
    if (!text) return ''
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

// Automated mail counts against the same monthly send_email quota as mail sent from the app.
async function hasEmailQuotaLeft(userId: string): Promise<boolean> {
    const now = Date.now()
    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('plan_tier, stripe_subscription_status, referral_trial_ends_at, referral_bonus_ends_at')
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

    return Number(usage?.send_email_count || 0) < SEND_EMAIL_LIMITS[resolvePlanTier(profile, now)]
}

async function sendWithResend(jobId: string, message: { to: string; subject: string; html: string }): Promise<void> {
    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${RESEND_API_KEY}`,
            // Same key on every retry of this job, so a send that succeeded but timed out is not sent twice.
            'Idempotency-Key': `job-${jobId}`,
        },
        body: JSON.stringify({ from: EMAIL_FROM, to: [message.to], subject: message.subject, html: message.html }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    })

    if (!response.ok) {
        const detail = await response.text()
        if (response.status === 409 && detail.includes('concurrent_idempotent_requests')) {
            throw new RetryLaterError(`Resend is still processing job ${jobId}`)
        }
        throw new Error(`Resend API error: ${detail}`)
    }
}

async function recordResendUsage(userId: string): Promise<void> {
    const periodStart = monthPeriodStart(Date.now())

    const { data: existing, error: existingError } = await supabase
        .from('usage_counters_monthly')
        .select('id, send_email_count, resend_estimated_cost')
        .eq('user_id', userId)
        .eq('period_start', periodStart)
        .maybeSingle()

    if (existingError) {
        console.error('Failed to fetch usage row for resend usage:', existingError)
        return
    }

    if (!existing?.id) {
        const { error: insertError } = await supabase
            .from('usage_counters_monthly')
            .insert({
                user_id: userId,
                period_start: periodStart,
                send_email_count: 1,
                resend_estimated_cost: DEFAULT_RESEND_COST_USD,
            })

        if (insertError) {
            console.error('Failed to insert usage row for resend usage:', insertError)
        }
        return
    }

    const nextSendCount = Number(existing.send_email_count || 0) + 1
    const nextResendCost = Number((Number(existing.resend_estimated_cost || 0) + DEFAULT_RESEND_COST_USD).toFixed(6))

    const { error: updateError } = await supabase
        .from('usage_counters_monthly')
        .update({
            send_email_count: nextSendCount,
            resend_estimated_cost: nextResendCost,
            updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)

    if (updateError) {
        console.error('Failed to update usage row for resend usage:', updateError)
    }
}

// 시도 횟수 추적에 필요한 필드만 타입으로 둔다.
type ClaimedJob = { attempt_count?: unknown; max_attempts?: unknown }

Deno.serve(async (req: Request) => {
    let jobId: string | undefined
    let hasJobLock = false
    let claimedJob: ClaimedJob | null = null

    try {
        if (!JOB_RUNNER_SECRET) {
            return new Response(JSON.stringify({ error: 'JOB_RUNNER_SECRET is not configured' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
            })
        }

        const authHeader = req.headers.get('Authorization')
        const secretHeader = req.headers.get('x-job-secret')
        const isAuthorized =
            authHeader === `Bearer ${JOB_RUNNER_SECRET}` || secretHeader === JOB_RUNNER_SECRET

        if (!isAuthorized) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
            })
        }

        const body = await req.json()
        jobId = body.job_id

        if (!jobId) {
            return new Response(JSON.stringify({ error: 'job_id is required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            })
        }

        // 1. Atomically claim pending/queued job to prevent duplicate sends.
        const { data: job, error: jobFetchError } = await supabase
            .from('job_queue')
            .update({ status: 'processing' })
            .eq('id', jobId)
            .or('status.eq.pending,status.eq.queued,status.is.null')
            .select('*')
            .maybeSingle()

        if (jobFetchError) throw jobFetchError

        if (!job) {
            const { data: existingJob, error: existingJobError } = await supabase
                .from('job_queue')
                .select('id, status')
                .eq('id', jobId)
                .maybeSingle()

            if (existingJobError) throw existingJobError
            if (!existingJob) throw new Error('Job not found')

            return new Response(
                JSON.stringify({
                    success: true,
                    skipped: true,
                    reason: `job_already_${existingJob.status || 'processed'}`,
                }),
                { headers: { 'Content-Type': 'application/json' } }
            )
        }

        hasJobLock = true
        const lockedJob: ClaimedJob = job
        claimedJob = lockedJob

        // 2. Track attempts (best-effort)
        const nowIso = new Date().toISOString()
        const nextAttemptCount = Number(lockedJob.attempt_count || 0) + 1
        const maxAttempts = Number(lockedJob.max_attempts || 3)

        lockedJob.attempt_count = nextAttemptCount
        lockedJob.max_attempts = maxAttempts

        await supabase
            .from('job_queue')
            .update({
                attempt_count: nextAttemptCount,
                last_attempt_at: nowIso,
                updated_at: nowIso,
            })
            .eq('id', jobId)
            .eq('status', 'processing')

        // 3. Quota: automated mail uses the same monthly send_email allowance as the app. No retry when over.
        if (job.user_id && !(await hasEmailQuotaLeft(job.user_id))) {
            await supabase
                .from('job_queue')
                .update({ status: 'failed', error_message: 'quota_exceeded', updated_at: new Date().toISOString() })
                .eq('id', jobId)
                .eq('status', 'processing')
            return new Response(JSON.stringify({ success: true, skipped: true, reason: 'quota_exceeded' }), {
                headers: { 'Content-Type': 'application/json' },
            })
        }

        // 4. Dispatch based on type
        let shouldRecordResendUsage = false

        if (job.task_type === 'email_followup') {
            const { client_email, client_name, business_name, estimate_number, followup_stage } = job.payload

            if (!RESEND_API_KEY) {
                throw new Error('RESEND_API_KEY is not configured')
            }

            // Security: Validate email before sending
            if (!isValidRecipientEmail(client_email)) {
                throw new Error(`Invalid client email: ${client_email}`)
            }

            // Security: Escape user-provided content
            const safeName = escapeHtml(client_name)
            const safeBusiness = escapeHtml(business_name)
            const safeEstimate = escapeHtml(estimate_number)
            const stage = Number(followup_stage) === 2 ? 2 : 1
            const subject =
                stage === 2
                    ? `Final follow-up: Estimate ${safeEstimate}`
                    : `Checking in: Estimate ${safeEstimate}`
            const html =
                stage === 2
                    ? `<p>Hi ${safeName},</p><p>I wanted to send one final follow-up on the estimate from <strong>${safeBusiness}</strong>. If you'd like to proceed, just reply and we can lock in the schedule.</p>`
                    : `<p>Hi ${safeName},</p><p>Just checking in on the estimate I sent over from <strong>${safeBusiness}</strong>. Let me know if you have any questions!</p>`

            await sendWithResend(jobId, { to: client_email, subject, html })

            // Acknowledge send-complete time for follow-up tracking (stage timestamps).
            const estimateId = job.payload?.estimate_id
            if (estimateId) {
                const sentAt = new Date().toISOString()
                const update: Record<string, string> = {
                    last_followed_up_at: sentAt,
                }

                if (stage === 2) update.second_followed_up_at = sentAt
                else update.first_followed_up_at = sentAt

                const { error: followupAckError } = await supabase
                    .from('estimates')
                    .update(update)
                    .eq('id', estimateId)

                if (followupAckError) {
                    console.error('Failed to ack follow-up send time:', followupAckError)
                }
            }

            shouldRecordResendUsage = true
        }

        // ---- Review Request Email ----
        if (job.task_type === 'review_request') {
            const { client_email, client_name, business_name, review_link } = job.payload

            if (!RESEND_API_KEY) {
                throw new Error('RESEND_API_KEY is not configured')
            }

            // Security: Validate email before sending
            if (!isValidRecipientEmail(client_email)) {
                throw new Error(`Invalid client email: ${client_email}`)
            }

            // Security: Escape user-provided content; only https review links become a button.
            const safeName = escapeHtml(client_name)
            const safeBusiness = escapeHtml(business_name)
            const reviewHref = escapeHtml(safeReviewLink(review_link))

            await sendWithResend(jobId, {
                to: client_email,
                subject: `Thank you for choosing ${safeBusiness}!`,
                html: `
                        <p>Hi ${safeName},</p>
                        <p>Thank you for trusting <strong>${safeBusiness}</strong> with your recent project.</p>
                        <p>If you were happy with our work, we'd really appreciate it if you could leave us a quick review. It helps other customers find us!</p>
                        ${reviewHref ? `<p><a href="${reviewHref}" style="background-color:#4F46E5;color:white;padding:10px 20px;text-decoration:none;border-radius:5px;display:inline-block;">Leave a Review ⭐</a></p>` : ''}
                        <p>Thanks again!</p>
                    `,
            })

            shouldRecordResendUsage = true
        }

        if (shouldRecordResendUsage && job.user_id) {
            await recordResendUsage(job.user_id)
        }

        // 5. Mark as completed. completed_at is the real send time; cron-scheduler times stage 2 from it.
        const completedAt = new Date().toISOString()
        await supabase
            .from('job_queue')
            .update({ status: 'completed', completed_at: completedAt, updated_at: completedAt })
            .eq('id', jobId)
            .eq('status', 'processing')

        return new Response(JSON.stringify({ success: true }), {
            headers: { 'Content-Type': 'application/json' }
        })

    } catch (error) {
        console.error('Send message error:', error)

        // 6. Update failure - use stored jobId from before the try block
        if (jobId && hasJobLock && error instanceof RetryLaterError) {
            // Resend is still handling this job's earlier request: try again later without using up an attempt.
            await supabase
                .from('job_queue')
                .update({
                    status: 'pending',
                    attempt_count: Math.max(0, Number(claimedJob?.attempt_count || 1) - 1),
                    scheduled_for: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
                    error_message: error.message,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', jobId)
                .eq('status', 'processing')
        } else if (jobId && hasJobLock) {
            const message = error instanceof Error ? error.message : 'Unknown error'
            const nowIso = new Date().toISOString()
            const attemptCount = Number(claimedJob?.attempt_count || 0)
            const maxAttempts = Number(claimedJob?.max_attempts || 3)

            // Basic retry/backoff: reschedule pending jobs up to max_attempts.
            if (attemptCount > 0 && attemptCount < maxAttempts) {
                const delayMinutes = Math.min(60, 15 * Math.pow(2, Math.max(0, attemptCount - 1)))
                const nextScheduledFor = new Date(Date.now() + delayMinutes * 60 * 1000).toISOString()

                await supabase
                    .from('job_queue')
                    .update({
                        status: 'pending',
                        scheduled_for: nextScheduledFor,
                        error_message: message,
                        updated_at: nowIso,
                    })
                    .eq('id', jobId)
                    .eq('status', 'processing')
            } else {
                await supabase
                    .from('job_queue')
                    .update({
                        status: 'failed',
                        error_message: message,
                        updated_at: nowIso,
                    })
                    .eq('id', jobId)
                    .eq('status', 'processing')
            }
        }

        return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        })
    }
})
