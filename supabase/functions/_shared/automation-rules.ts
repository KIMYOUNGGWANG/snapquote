// Pure Auto-Pilot rules shared by the cron-scheduler and send-message edge functions.
// No Deno or Node APIs here so tests/api/automation-rules.test.mjs can run it under node.
// Plan and quota rules mirror lib/server/effective-plan.ts and lib/server/usage-quota.ts (edge functions cannot
// import from lib/); the test file checks they stay in sync.

export type PlanTier = "free" | "starter" | "pro" | "team"

export const SEND_EMAIL_LIMITS: Record<PlanTier, number> = {
    free: 3,
    starter: 60,
    pro: 200,
    team: 600,
}

const HOUR_MS = 60 * 60 * 1000
// How late a run may still pick up a candidate. Covers outages of the 15-minute schedule without reaching
// back to estimates sent long before Auto-Pilot was switched on.
export const CATCH_UP_WINDOW_HOURS = 72
const REVIEW_MIN_AGE_HOURS = 24
const REVIEW_MAX_AGE_HOURS = 96
// Manual contact recorded this long after the automated stage-1 send cancels stage 2.
const MANUAL_CONTACT_GRACE_MS = 5 * 60 * 1000

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface ProfilePlanRow {
    plan_tier?: unknown
    stripe_subscription_status?: unknown
    referral_trial_ends_at?: unknown
    referral_bonus_ends_at?: unknown
}

export interface DelaySettings {
    first_delay_hours?: unknown
    delay_days?: unknown
    second_delay_hours?: unknown
    review_link?: unknown
}

export interface CandidateEstimate {
    status?: unknown
    sent_at?: unknown
    created_at?: unknown
    first_followup_queued_at?: unknown
    second_followup_queued_at?: unknown
    first_followed_up_at?: unknown
    last_followed_up_at?: unknown
    superseded_by_estimate_id?: unknown
    review_requested_at?: unknown
    payment_completed_at?: unknown
}

function toText(value: unknown): string | null {
    if (typeof value !== "string") return null
    const trimmed = value.trim()
    return trimmed || null
}

function toTime(value: unknown): number | null {
    const text = toText(value)
    if (!text) return null
    const parsed = Date.parse(text)
    return Number.isFinite(parsed) ? parsed : null
}

function isFuture(value: unknown, now: number): boolean {
    const time = toTime(value)
    return time !== null && time > now
}

export function resolvePlanTier(profile: ProfilePlanRow | null | undefined, now: number): PlanTier {
    const raw = profile?.plan_tier
    const stored: PlanTier = raw === "starter" || raw === "pro" || raw === "team" ? raw : "free"
    const status = toText(profile?.stripe_subscription_status)

    if (status === "active" || status === "trialing") {
        return stored === "free" ? "pro" : stored
    }

    if (isFuture(profile?.referral_trial_ends_at, now) || isFuture(profile?.referral_bonus_ends_at, now)) {
        return "pro"
    }

    const hadReferralWindow = Boolean(toText(profile?.referral_trial_ends_at) || toText(profile?.referral_bonus_ends_at))
    if (hadReferralWindow && stored === "pro") return "free"

    return stored
}

export function remainingEmailQuota(tier: PlanTier, sentThisMonth: number, pendingJobs: number): number {
    const used = Math.max(0, Math.floor(sentThisMonth)) + Math.max(0, Math.floor(pendingJobs))
    return Math.max(0, SEND_EMAIL_LIMITS[tier] - used)
}

export function monthPeriodStart(now: number): string {
    const date = new Date(now)
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString().slice(0, 10)
}

export function isValidRecipientEmail(value: unknown): value is string {
    return typeof value === "string" && value.length <= 320 && EMAIL_PATTERN.test(value)
}

export function getDelayHours(settings: DelaySettings | null | undefined, stage: 1 | 2): number {
    const first = (() => {
        const explicit = Number(settings?.first_delay_hours)
        if (Number.isFinite(explicit) && explicit > 0) return explicit
        const legacyDays = Number(settings?.delay_days)
        if (Number.isFinite(legacyDays) && legacyDays > 0) return legacyDays * 24
        return 48
    })()
    if (stage === 1) return first

    const explicit = Number(settings?.second_delay_hours)
    const second = Number.isFinite(explicit) && explicit > 0 ? explicit : 168
    return Math.max(second, first + 24)
}

/** [from, to] ISO bounds for "happened between delay+catch-up and delay hours ago". */
export function dueWindow(delayHours: number, now: number): { from: string; to: string } {
    return {
        from: new Date(now - (delayHours + CATCH_UP_WINDOW_HOURS) * HOUR_MS).toISOString(),
        to: new Date(now - delayHours * HOUR_MS).toISOString(),
    }
}

function isWithin(time: number | null, window: { from: string; to: string }): boolean {
    return time !== null && time >= Date.parse(window.from) && time <= Date.parse(window.to)
}

function hasOpenCustomerDecision(shareLinkStatus: unknown): boolean {
    return shareLinkStatus === "approved" || shareLinkStatus === "change_requested"
}

export function isStage1Candidate(
    estimate: CandidateEstimate,
    shareLinkStatus: unknown,
    settings: DelaySettings | null | undefined,
    now: number
): boolean {
    if (estimate.status !== "sent") return false
    if (toText(estimate.superseded_by_estimate_id)) return false
    if (hasOpenCustomerDecision(shareLinkStatus)) return false
    if (toText(estimate.first_followup_queued_at)) return false
    // Already contacted by hand (history screen or quote recovery): do not add an automated "checking in".
    if (toText(estimate.first_followed_up_at) || toText(estimate.last_followed_up_at)) return false

    const sentAt = toTime(estimate.sent_at) ?? toTime(estimate.created_at)
    return isWithin(sentAt, dueWindow(getDelayHours(settings, 1), now))
}

/** stage1CompletedAt is job_queue.completed_at of the stage-1 job (server-only, unlike estimate columns). */
export function isStage2Candidate(
    estimate: CandidateEstimate,
    shareLinkStatus: unknown,
    stage1CompletedAt: unknown,
    settings: DelaySettings | null | undefined,
    now: number
): boolean {
    if (estimate.status !== "sent") return false
    if (toText(estimate.superseded_by_estimate_id)) return false
    if (hasOpenCustomerDecision(shareLinkStatus)) return false
    if (toText(estimate.second_followup_queued_at)) return false

    const stage1At = toTime(stage1CompletedAt)
    if (stage1At === null) return false

    const lastContact = toTime(estimate.last_followed_up_at)
    if (lastContact !== null && lastContact > stage1At + MANUAL_CONTACT_GRACE_MS) return false

    const gapHours = getDelayHours(settings, 2) - getDelayHours(settings, 1)
    return isWithin(stage1At, dueWindow(gapHours, now))
}

export function isReviewCandidate(estimate: CandidateEstimate, now: number): boolean {
    if (estimate.status !== "paid") return false
    if (toText(estimate.superseded_by_estimate_id)) return false
    if (toText(estimate.review_requested_at)) return false

    const paidAt = toTime(estimate.payment_completed_at)
    return isWithin(paidAt, {
        from: new Date(now - REVIEW_MAX_AGE_HOURS * HOUR_MS).toISOString(),
        to: new Date(now - REVIEW_MIN_AGE_HOURS * HOUR_MS).toISOString(),
    })
}

/** Only https links go into a SnapQuote-branded email button. */
export function safeReviewLink(value: unknown): string {
    const text = toText(value)
    if (!text || text.length > 500) return ""
    try {
        return new URL(text).protocol === "https:" ? text : ""
    } catch {
        return ""
    }
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
    const copy = [...items]
    for (let index = copy.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1))
        ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
    }
    return copy
}
