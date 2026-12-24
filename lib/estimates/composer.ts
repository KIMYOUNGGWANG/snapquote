import type { BusinessInfo, EstimateItem } from "@/lib/estimates-storage"
import { normalizeCategory, normalizeUnit, toSafeNumber, type EstimateDraft } from "@/lib/estimates/normalize"
import { withoutPriceTbdMarker } from "@/lib/price-memory"

export type Estimate = EstimateDraft

export type CustomerRevisionContext = {
    originalEstimateId?: string
    originalEstimateNumber?: string
    requestedAt?: string
    customerName?: string
    customerEmail?: string
    note?: string
}

export type EstimateResumeIntent = "payment-link" | "referral-invite" | "approval-link"

export type ApprovalLinkStatus = "included" | "signin" | "offline" | "saving"

export type QuotaIssueMetric = "generate" | "transcribe" | "send_email"

export type QuotaIssue = {
    metric: QuotaIssueMetric
    title: string
    message: string
    toastMessage: string
}

export type GenerationIssue = {
    title: string
    message: string
    actionHref?: string
    actionLabel?: string
}

export type PdfDeliveryIssue = {
    kind: "share" | "download" | "sent_status"
    title: string
    message: string
}

export type ReceiptScanResult = {
    items: Array<{
        id?: string
        description?: string
        quantity?: number
        unit_price?: number
        total?: number
        confidence_score?: number
    }>
    warnings: string[]
}

export function getOptionalString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined
}

export function getEffectiveCustomerPaymentLink(paymentLink: string | null, businessProfile?: BusinessInfo): string {
    return paymentLink?.trim() || businessProfile?.payment_link?.trim() || ""
}

export function getQuotaIssue(metric: QuotaIssueMetric): QuotaIssue {
    if (metric === "transcribe") {
        return {
            metric,
            title: "Voice quota reached",
            message: "Your field notes are still saved here. Upgrade from Pricing to process more recordings this month, or type the scope manually and keep moving.",
            toastMessage: "Monthly voice quota reached. Your capture is still saved.",
        }
    }

    if (metric === "send_email") {
        return {
            metric,
            title: "Email quota reached",
            message: "The estimate is still available. Upgrade from Pricing to send more PDF emails this month, or download the PDF and send it manually.",
            toastMessage: "Monthly email quota reached. Download the PDF or upgrade to keep sending.",
        }
    }

    return {
        metric,
        title: "AI draft quota reached",
        message: "Your capture is still saved in the composer. Upgrade from Pricing for more AI drafts this month, or save the field capture and finish later.",
        toastMessage: "Monthly AI generation quota reached. Your capture is still saved.",
    }
}

export function buildGenerationIssue(message: string): GenerationIssue {
    const normalizedMessage = message.toLowerCase()

    if (normalizedMessage.includes("network") || normalizedMessage.includes("fetch")) {
        return {
            title: "AI draft paused by connection",
            message: "Your field notes and photos are still here. Reconnect and try again, or save the capture to Drafts before leaving.",
        }
    }

    if (normalizedMessage.includes("photo estimate") || normalizedMessage.includes("pro or team")) {
        return {
            title: "Photo Estimate is not available yet",
            message: "Your photos and notes are still in the composer. Open Pricing to unlock Photo Estimate, retry with the right plan, or switch to manual line entry.",
            actionHref: "/pricing?source=photo_estimate_generation",
            actionLabel: "Open Pricing",
        }
    }

    return {
        title: "AI draft did not finish",
        message: "Your field capture is still in the composer. Retry the AI draft, save it to Drafts, or switch to manual line entry.",
    }
}

export function buildPdfDeliveryIssue(kind: PdfDeliveryIssue["kind"]): PdfDeliveryIssue {
    if (kind === "sent_status") {
        return {
            kind,
            title: "PDF prepared, but status was not saved",
            message: "The customer PDF was prepared. Retry sharing to mark the estimate sent, or download the PDF and send it manually before leaving.",
        }
    }

    if (kind === "download") {
        return {
            kind,
            title: "PDF download did not finish",
            message: "The estimate is still here. Retry the PDF download, preview it, or keep editing the quote before trying again.",
        }
    }

    return {
        kind,
        title: "PDF share did not finish",
        message: "The customer PDF was built, but the share step did not complete. Retry sharing or download the PDF and send it manually.",
    }
}

export function getCustomerRevisionContextFromDraft(draft: Record<string, unknown>): CustomerRevisionContext | null {
    const rawContext = draft.revisionContext
    if (!rawContext || typeof rawContext !== "object" || Array.isArray(rawContext)) return null

    const context = rawContext as Record<string, unknown>
    const revisionContext: CustomerRevisionContext = {
        originalEstimateId: getOptionalString(context.originalEstimateId),
        originalEstimateNumber: getOptionalString(context.originalEstimateNumber),
        requestedAt: getOptionalString(context.requestedAt),
        customerName: getOptionalString(context.customerName),
        customerEmail: getOptionalString(context.customerEmail),
        note: getOptionalString(context.note),
    }

    return Object.values(revisionContext).some(Boolean) ? revisionContext : null
}

export function getDraftAttachments(draft: Record<string, unknown>): Record<string, unknown> | null {
    if (!draft.attachments || typeof draft.attachments !== "object" || Array.isArray(draft.attachments)) return null
    return draft.attachments as Record<string, unknown>
}

export function getDraftAttachmentPhotos(draft: Record<string, unknown>): string[] {
    const attachments = getDraftAttachments(draft)
    if (!attachments || !Array.isArray(attachments.photos)) return []
    return attachments.photos.filter((photo): photo is string => typeof photo === "string" && photo.trim().length > 0)
}

export function getDraftOriginalTranscript(draft: Record<string, unknown>): string {
    const attachments = getDraftAttachments(draft)
    return typeof attachments?.originalTranscript === "string" ? attachments.originalTranscript.trim() : ""
}

export function getDraftScopeAssumptionsConfirmedAt(draft: Record<string, unknown>): string | null {
    const attachments = getDraftAttachments(draft)
    if (typeof attachments?.scopeAssumptionsConfirmedAt !== "string") return null

    const confirmedAt = attachments.scopeAssumptionsConfirmedAt.trim()
    return confirmedAt ? confirmedAt : null
}

export function hasDraftLineItems(draft: Record<string, unknown>): boolean {
    if (Array.isArray(draft.items) && draft.items.length > 0) return true
    if (!Array.isArray(draft.sections)) return false

    return draft.sections.some((section) => {
        if (!section || typeof section !== "object" || Array.isArray(section)) return false
        const items = (section as Record<string, unknown>).items
        return Array.isArray(items) && items.length > 0
    })
}

export function isCaptureOnlyDraftRecord(draft: Record<string, unknown>): boolean {
    const status = typeof draft.status === "string" ? draft.status : "draft"
    if (status !== "draft") return false
    if (hasDraftLineItems(draft)) return false
    if (toSafeNumber(draft.totalAmount) > 0) return false

    const summaryNote = typeof draft.summary_note === "string" ? draft.summary_note.trim() : ""
    return Boolean(summaryNote || getDraftOriginalTranscript(draft) || getDraftAttachmentPhotos(draft).length > 0)
}

export function getCaptureResumeText(draft: Record<string, unknown>): string {
    const originalTranscript = getDraftOriginalTranscript(draft)
    if (originalTranscript) return originalTranscript

    return typeof draft.summary_note === "string" ? draft.summary_note.trim() : ""
}

export function getCaptureResumePhotoContext(draft: Record<string, unknown>): string {
    if (typeof draft.summary_note !== "string") return ""

    const match = draft.summary_note.match(/(?:^|\n)Photo context:\s*([^\n]+)/i)
    return match?.[1]?.trim() || ""
}

export function buildCaptureNarrative(notes: string, photoContext: string): string {
    const trimmedNotes = notes.trim()
    const trimmedPhotoContext = photoContext.trim()
    if (!trimmedPhotoContext) return trimmedNotes

    const photoContextLine = `Photo context: ${trimmedPhotoContext}`
    if (!trimmedNotes) return photoContextLine
    if (trimmedNotes.toLowerCase().includes(photoContextLine.toLowerCase())) return trimmedNotes

    return `${trimmedNotes}\n\n${photoContextLine}`
}

export function dataUrlToFile(dataUrl: string, index: number): File | null {
    if (typeof File === "undefined" || typeof atob === "undefined") return null

    const [header, payload] = dataUrl.split(",")
    const mimeMatch = header?.match(/^data:([^;]+);base64$/)
    if (!mimeMatch || !payload) return null

    try {
        const mimeType = mimeMatch[1] || "image/jpeg"
        const binary = atob(payload)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i)
        }
        const extension = mimeType.split("/")[1] || "jpg"
        return new File([bytes], `saved-site-photo-${index + 1}.${extension}`, {
            type: mimeType,
            lastModified: Date.now(),
        })
    } catch {
        return null
    }
}

export function formatRevisionRequestDate(value?: string): string {
    if (!value) return ""

    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ""

    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

export type Step = "input" | "transcribing" | "verifying" | "generating" | "result"

export type SourceLanguage = "auto" | "en" | "es" | "ko"

export type GenerateWorkflow = "standard" | "photo_estimate"

export type CaptureIntent = "voice" | "photos" | "type"

export type ProjectType = "residential" | "commercial"

export type ScopeGuidancePrompt = {
    id: "work" | "cost" | "site"
    label: string
    title: string
    helper: string
    template: string
}

export type UnsentCaptureDraft = {
    version: 1
    updatedAt: string
    captureIntent: CaptureIntent
    transcribedText: string
    photoContext: string
    generateWorkflow: GenerateWorkflow
    sourceLanguage: SourceLanguage
    projectType: ProjectType
    clientName: string
    clientAddress: string
    clientEmail: string
    clientPhone: string
    clientNotes: string
    clientDetailsOpen: boolean
}

export const SOURCE_LANGUAGE_OPTIONS: Array<{ value: SourceLanguage; label: string; hint: string }> = [
    { value: "auto", label: "Auto", hint: "Detect mixed site language" },
    { value: "es", label: "Spanish Beta", hint: "Best for Spanish field notes" },
    { value: "ko", label: "Korean", hint: "Translate Korean job notes" },
    { value: "en", label: "English", hint: "Clean up English shorthand" },
]

export const SOURCE_LANGUAGE_EXAMPLES: Record<SourceLanguage, string> = {
    auto: "\"Cambio la llave angular under the sink, check leak around the P-trap, then test water pressure.\"",
    es: "\"Cambio la llave angular debajo del lavamanos, arreglo la fuga en el desague y reviso la presion del agua.\"",
    ko: "\"싱크대 아래 앵글밸브 교체하고 배수 누수 잡고 수압 테스트합니다.\"",
    en: "\"Replace the angle stop under the sink, fix the drain leak, and pressure-test the line.\"",
}

export const PHOTO_ESTIMATE_PRO_TIERS = new Set(["pro", "team"])

export const UNSENT_CAPTURE_DRAFT_KEY = "snapquote_unsent_capture_draft"

export const UNSENT_CAPTURE_DRAFT_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 3

export const SCOPE_ACTION_PATTERN = /\b(replace|install|repair|fix|remove|add|test|inspect|service|clean|paint|wire|plumb|frame|patch|seal|mount|connect|diagnos(?:e|is))\b/i

export const SCOPE_MATERIAL_PATTERN = /\b(material|part|labor|hour|hr|valve|pipe|wire|fixture|panel|paint|drywall|tile|cartridge|assembly|permit|cleanup|haul|disposal|trim|shutoff|drain|breaker|outlet)\b/i

export const SCOPE_CONDITION_PATTERN = /\b(leak\w*|damage|access|under|behind|ceiling|crawl|attic|pressure|height|old|existing|photo|condition|customer|request|around|area|before|after)\b/i

export const SCOPE_GUIDANCE_PROMPTS: Record<ScopeGuidancePrompt["id"], ScopeGuidancePrompt> = {
    work: {
        id: "work",
        label: "Add work",
        title: "Work to perform",
        helper: "Name the repair, install, test, or cleanup.",
        template: "Work to perform: ",
    },
    cost: {
        id: "cost",
        label: "Add cost drivers",
        title: "Materials or labor",
        helper: "List parts, labor hours, finish level, or owner-supplied items.",
        template: "Materials/labor: ",
    },
    site: {
        id: "site",
        label: "Add site context",
        title: "Site conditions",
        helper: "Add access, location, measurements, damage, or hidden conditions.",
        template: "Site/context: ",
    },
}

export const CAPTURE_INTENT_COPY: Record<CaptureIntent, { eyebrow: string; title: string; description: string; status: string }> = {
    voice: {
        eyebrow: "Voice scope",
        title: "Record it while you are still on site.",
        description: "Start with a spoken scope, then add notes or photos before SnapQuote drafts the customer-ready estimate.",
        status: "Voice-first capture",
    },
    photos: {
        eyebrow: "Photo scope",
        title: "Attach jobsite photos before the details fade.",
        description: "Start with site shots, then add a short note so SnapQuote has the visible conditions and the trade context.",
        status: "Photo-first capture",
    },
    type: {
        eyebrow: "Typed scope",
        title: "Type the rough scope.",
        description: "Start with shorthand, customer requests, or materials. SnapQuote turns it into a professional draft.",
        status: "Typed notes capture",
    },
}

export function isShareCanceledError(error: unknown) {
    return Boolean(
        error
        && typeof error === "object"
        && "name" in error
        && (error as { name?: unknown }).name === "AbortError"
    )
}

export function scrollElementIntoBottomSafeView(
    element: Element | null,
    options: { behavior?: ScrollBehavior; block?: "start" | "center"; topInset?: number } = {}
) {
    if (!(element instanceof HTMLElement)) return

    const behavior = options.behavior ?? "smooth"
    const block = options.block ?? "start"
    const topInset = options.topInset ?? 16
    const bottomGap = 12
    const bottomNav = document.querySelector<HTMLElement>('[data-testid="bottom-navigation"]')
    const bottomNavTop = bottomNav?.getBoundingClientRect().top ?? window.innerHeight
    const targetBox = element.getBoundingClientRect()
    const availableHeight = Math.max(0, bottomNavTop - topInset - bottomGap)
    const targetTop = targetBox.top + window.scrollY
    const shouldCenter = block === "center" && targetBox.height < availableHeight
    const top = shouldCenter
        ? targetTop - topInset - (availableHeight - targetBox.height) / 2
        : targetTop - topInset

    window.scrollTo({
        top: Math.max(0, top),
        behavior,
    })
}

export function parseCaptureIntent(value: string | null): CaptureIntent | null {
    if (value === "voice" || value === "photos" || value === "type") return value
    return null
}

export function parseSourceLanguage(value: unknown): SourceLanguage {
    if (value === "auto" || value === "en" || value === "es" || value === "ko") return value
    return "auto"
}

export function parseGenerateWorkflow(value: unknown): GenerateWorkflow {
    return value === "photo_estimate" ? "photo_estimate" : "standard"
}

export function parseProjectType(value: unknown): ProjectType {
    return value === "commercial" ? "commercial" : "residential"
}

export function getRecordString(record: Record<string, unknown>, key: string): string {
    const value = record[key]
    return typeof value === "string" ? value : ""
}

export function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message || fallback
    if (error && typeof error === "object" && "message" in error) {
        const message = (error as { message?: unknown }).message
        if (typeof message === "string" && message.trim()) return message
    }
    return fallback
}

export function updateEstimateItemField(
    item: EstimateItem,
    field: keyof EstimateItem,
    value: string | number | boolean
): EstimateItem {
    if (field === "description") return { ...item, description: String(value) }
    if (field === "notes") return { ...item, notes: String(value) }
    if (field === "id") return { ...item, id: String(value) }
    if (field === "category") return { ...item, category: normalizeCategory(value) }
    if (field === "unit") return { ...item, unit: normalizeUnit(value) }
    if (field === "is_value_add") return { ...item, is_value_add: Boolean(value) }

    const numericValue = Number(value)
    if (field === "itemNumber") return { ...item, itemNumber: numericValue }
    if (field === "quantity") {
        const nextItem = { ...item, quantity: numericValue }
        return { ...nextItem, total: nextItem.quantity * nextItem.unit_price }
    }
    if (field === "unit_price") {
        // A priced line is no longer "Price TBD"; dropping the marker also lets it be learned into the price list.
        const description = numericValue > 0 ? withoutPriceTbdMarker(item.description) : item.description
        const nextItem = { ...item, description, unit_price: numericValue }
        return { ...nextItem, total: nextItem.quantity * nextItem.unit_price }
    }
    if (field === "total") return { ...item, total: numericValue }

    return item
}
