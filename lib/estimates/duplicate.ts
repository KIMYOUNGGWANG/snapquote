import { DUPLICATE_ESTIMATE_KEY } from "@/lib/demo-estimate"
import type { LocalEstimate } from "@/lib/estimates-storage"

interface RevisionContextInput {
    originalEstimateId: string
    originalEstimateNumber: string
    requestedAt?: string
    customerName?: string
    customerEmail?: string
    note?: string
}

type DuplicateOverrides = Partial<Pick<LocalEstimate, "items" | "sections" | "clientNotes">> & {
    revisionContext?: RevisionContextInput
}

/** Links the copy to the quote the customer asked to change, so saving it retires the original. */
export function buildRevisionContext(estimate: LocalEstimate): RevisionContextInput {
    return {
        originalEstimateId: estimate.id,
        originalEstimateNumber: estimate.estimateNumber,
        requestedAt: estimate.customerChangeRequestedAt,
        customerName: estimate.customerPortalName || estimate.clientName,
        customerEmail: estimate.customerPortalEmail || estimate.clientEmail,
        note: estimate.customerPortalNote?.trim() || undefined,
    }
}

/** Hands a copy of the quote to /new-estimate, which reads it once on load. The original is not changed. */
export function storeDuplicateEstimate(estimate: LocalEstimate, overrides: DuplicateOverrides = {}) {
    localStorage.setItem(DUPLICATE_ESTIMATE_KEY, JSON.stringify({
        items: estimate.items,
        sections: estimate.sections,
        summary_note: estimate.summary_note,
        payment_terms: estimate.payment_terms,
        closing_note: estimate.closing_note,
        clientName: estimate.clientName,
        clientAddress: estimate.clientAddress,
        clientEmail: estimate.clientEmail,
        clientPhone: estimate.clientPhone,
        clientNotes: estimate.clientNotes,
        taxRate: estimate.taxRate,
        ...overrides,
    }))
}
