import assert from "node:assert/strict"
import { afterEach, describe, test } from "node:test"
import { getEmailFrom } from "../../lib/email-from.ts"

describe("getEmailFrom", () => {
  const original = process.env.RESEND_FROM_EMAIL
  afterEach(() => {
    if (original === undefined) delete process.env.RESEND_FROM_EMAIL
    else process.env.RESEND_FROM_EMAIL = original
  })

  test("uses the verified sender from RESEND_FROM_EMAIL", () => {
    process.env.RESEND_FROM_EMAIL = "  no-reply@example.com "
    assert.equal(getEmailFrom(), "SnapQuote <no-reply@example.com>")
    assert.equal(getEmailFrom("SnapQuote Ops"), "SnapQuote Ops <no-reply@example.com>")
  })

  test("falls back to the Resend test sender when unset or malformed", () => {
    delete process.env.RESEND_FROM_EMAIL
    assert.equal(getEmailFrom(), "SnapQuote <onboarding@resend.dev>")
    process.env.RESEND_FROM_EMAIL = "Evil <x@example.com>"
    assert.equal(getEmailFrom(), "SnapQuote <onboarding@resend.dev>")
  })
})
