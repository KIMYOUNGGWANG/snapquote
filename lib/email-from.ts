// Resend's shared test sender only delivers to the Resend account owner's own inbox (403 for anyone else),
// so real customer mail needs RESEND_FROM_EMAIL set to an address on a domain verified in Resend.
const RESEND_TEST_SENDER = "onboarding@resend.dev"
const EMAIL_ADDRESS = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

export function getEmailFrom(displayName = "SnapQuote"): string {
    const configured = process.env.RESEND_FROM_EMAIL?.trim() ?? ""
    const address = EMAIL_ADDRESS.test(configured) ? configured : RESEND_TEST_SENDER
    return `${displayName} <${address}>`
}
