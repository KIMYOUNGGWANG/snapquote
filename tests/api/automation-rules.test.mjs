import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, test } from "node:test"
import {
  SEND_EMAIL_LIMITS,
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
} from "../../supabase/functions/_shared/automation-rules.ts"
import { resolveEffectivePlanTier } from "../../lib/server/effective-plan.ts"
import { FREE_PLAN_SEND_EMAIL_LIMIT } from "../../lib/free-tier.ts"

const NOW = Date.parse("2026-12-01T12:00:00.000Z")
const hoursAgo = (hours) => new Date(NOW - hours * 3600_000).toISOString()
const sentEstimate = (overrides = {}) => ({ status: "sent", sent_at: hoursAgo(50), ...overrides })

describe("automation rules stay in sync with the app", () => {
  test("plan resolution matches lib/server/effective-plan.ts", () => {
    const future = new Date(Date.now() + 86400_000).toISOString()
    const past = new Date(Date.now() - 86400_000).toISOString()
    const profiles = [
      null,
      { plan_tier: "free" },
      { plan_tier: "team", stripe_subscription_status: "active" },
      { plan_tier: "free", stripe_subscription_status: "trialing" },
      { plan_tier: "starter", stripe_subscription_status: "canceled" },
      { plan_tier: "free", referral_trial_ends_at: future },
      { plan_tier: "pro", referral_bonus_ends_at: past },
      { plan_tier: "starter", referral_trial_ends_at: past },
      { plan_tier: "bogus" },
    ]
    for (const profile of profiles) {
      assert.equal(resolvePlanTier(profile, Date.now()), resolveEffectivePlanTier(profile), JSON.stringify(profile))
    }
  })

  test("send_email limits match lib/server/usage-quota.ts", async () => {
    const source = await readFile(new URL("../../lib/server/usage-quota.ts", import.meta.url), "utf8")
    assert.equal(SEND_EMAIL_LIMITS.free, FREE_PLAN_SEND_EMAIL_LIMIT)
    for (const tier of ["starter", "pro", "team"]) {
      const block = source.match(new RegExp(`${tier}: \\{[^}]*send_email: (\\d+)`))
      assert.ok(block, tier)
      assert.equal(SEND_EMAIL_LIMITS[tier], Number(block[1]), tier)
    }
  })
})

describe("quota and helpers", () => {
  test("remaining quota counts sent and still-pending jobs", () => {
    assert.equal(remainingEmailQuota("free", 1, 1), 1)
    assert.equal(remainingEmailQuota("free", 3, 0), 0)
    assert.equal(remainingEmailQuota("free", 5, 2), 0)
    assert.equal(remainingEmailQuota("team", 0, 0), 600)
  })

  test("month period start is UTC", () => {
    assert.equal(monthPeriodStart(Date.parse("2026-12-31T23:30:00Z")), "2026-12-01")
  })

  test("recipient email and review link validation", () => {
    assert.equal(isValidRecipientEmail("a@b.co"), true)
    assert.equal(isValidRecipientEmail("not an email"), false)
    assert.equal(isValidRecipientEmail(undefined), false)
    assert.equal(safeReviewLink("https://g.page/r/abc"), "https://g.page/r/abc")
    assert.equal(safeReviewLink("http://evil.example"), "")
    assert.equal(safeReviewLink("javascript:alert(1)"), "")
  })

  test("delays keep stage 2 at least a day after stage 1", () => {
    assert.equal(getDelayHours({}, 1), 48)
    assert.equal(getDelayHours({ delay_days: 3 }, 1), 72)
    assert.equal(getDelayHours({}, 2), 168)
    assert.equal(getDelayHours({ first_delay_hours: 100, second_delay_hours: 110 }, 2), 124)
  })

  test("due window spans delay+72h back to delay", () => {
    assert.deepEqual(dueWindow(48, NOW), { from: hoursAgo(120), to: hoursAgo(48) })
  })

  test("shuffle keeps every item", () => {
    assert.deepEqual(shuffle([1, 2, 3, 4], () => 0).sort(), [1, 2, 3, 4])
  })
})

describe("stage 1", () => {
  test("queues a sent estimate inside the window", () => {
    assert.equal(isStage1Candidate(sentEstimate(), null, {}, NOW), true)
    assert.equal(isStage1Candidate(sentEstimate({ sent_at: null, created_at: hoursAgo(60) }), "viewed", {}, NOW), true)
  })

  test("skips old backlog and not-yet-due estimates", () => {
    assert.equal(isStage1Candidate(sentEstimate({ sent_at: hoursAgo(121) }), null, {}, NOW), false)
    assert.equal(isStage1Candidate(sentEstimate({ sent_at: hoursAgo(47) }), null, {}, NOW), false)
  })

  test("skips decided, superseded, queued or manually contacted estimates", () => {
    assert.equal(isStage1Candidate(sentEstimate(), "approved", {}, NOW), false)
    assert.equal(isStage1Candidate(sentEstimate(), "change_requested", {}, NOW), false)
    assert.equal(isStage1Candidate(sentEstimate({ superseded_by_estimate_id: "next" }), null, {}, NOW), false)
    assert.equal(isStage1Candidate(sentEstimate({ first_followup_queued_at: hoursAgo(1) }), null, {}, NOW), false)
    assert.equal(isStage1Candidate(sentEstimate({ last_followed_up_at: hoursAgo(5) }), null, {}, NOW), false)
    assert.equal(isStage1Candidate(sentEstimate({ status: "paid" }), null, {}, NOW), false)
  })
})

describe("stage 2", () => {
  // Default gap between stages is 168 - 48 = 120h.
  test("queues once the gap after the real stage-1 send has passed", () => {
    assert.equal(isStage2Candidate(sentEstimate(), null, hoursAgo(121), {}, NOW), true)
  })

  test("needs a completed stage-1 job inside the window", () => {
    assert.equal(isStage2Candidate(sentEstimate(), null, null, {}, NOW), false)
    assert.equal(isStage2Candidate(sentEstimate(), null, hoursAgo(100), {}, NOW), false)
    assert.equal(isStage2Candidate(sentEstimate(), null, hoursAgo(200), {}, NOW), false)
  })

  test("manual contact after the automated send cancels stage 2", () => {
    const stage1 = hoursAgo(121)
    assert.equal(isStage2Candidate(sentEstimate({ last_followed_up_at: stage1 }), null, stage1, {}, NOW), true)
    assert.equal(isStage2Candidate(sentEstimate({ last_followed_up_at: hoursAgo(30) }), null, stage1, {}, NOW), false)
  })

  test("skips decided, superseded or already queued estimates", () => {
    const stage1 = hoursAgo(121)
    assert.equal(isStage2Candidate(sentEstimate(), "approved", stage1, {}, NOW), false)
    assert.equal(isStage2Candidate(sentEstimate({ superseded_by_estimate_id: "x" }), null, stage1, {}, NOW), false)
    assert.equal(isStage2Candidate(sentEstimate({ second_followup_queued_at: hoursAgo(1) }), null, stage1, {}, NOW), false)
  })
})

describe("review request", () => {
  const paid = (overrides = {}) => ({ status: "paid", payment_completed_at: hoursAgo(30), ...overrides })

  test("queues 1-4 days after the recorded payment", () => {
    assert.equal(isReviewCandidate(paid(), NOW), true)
  })

  test("skips too-early, too-old, unpaid-time and already requested estimates", () => {
    assert.equal(isReviewCandidate(paid({ payment_completed_at: hoursAgo(10) }), NOW), false)
    assert.equal(isReviewCandidate(paid({ payment_completed_at: hoursAgo(100) }), NOW), false)
    assert.equal(isReviewCandidate(paid({ payment_completed_at: null }), NOW), false)
    assert.equal(isReviewCandidate(paid({ review_requested_at: hoursAgo(1) }), NOW), false)
  })
})
