import type { LocalEstimate } from "@/lib/estimates-storage"
import { isEstimatePaidLike } from "@/lib/estimate-payment-state"

export function isWonJob(estimate: LocalEstimate): boolean {
    if (estimate.supersededByEstimateId) return false
    return isEstimatePaidLike(estimate)
        || estimate.customerPortalStatus === "approved"
        || estimate.type === "invoice"
        || Boolean(estimate.completion)
}

export function isOpenQuote(estimate: LocalEstimate): boolean {
    return !estimate.supersededByEstimateId && !isWonJob(estimate)
}

export function isFinishedJob(estimate: LocalEstimate): boolean {
    return isWonJob(estimate) && (Boolean(estimate.completion) || isEstimatePaidLike(estimate))
}

/** Best known date the customer said yes. */
export function getWonAt(estimate: LocalEstimate): string {
    return estimate.customerApprovedAt || estimate.paymentCompletedAt || estimate.updatedAt || estimate.createdAt
}

/** Best known date the work was done. */
export function getWorkedAt(estimate: LocalEstimate): string {
    return estimate.completion?.completedAt || estimate.paymentCompletedAt || getWonAt(estimate)
}

export function getJobName(estimate: LocalEstimate): string {
    return estimate.clientName?.trim() || estimate.estimateNumber
}
