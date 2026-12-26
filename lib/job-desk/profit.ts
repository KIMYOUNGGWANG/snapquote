import type { Receipt, TimeEntry } from "@/lib/db"
import { toCents } from "@/lib/estimates/balance"
import type { LocalEstimate } from "@/lib/estimates-storage"

export const THIN_MARGIN_PCT = 20

export type JobProfitStatus = "no_costs" | "needs_rate" | "loss" | "thin" | "healthy"

export interface JobProfit {
    revenue: number            // Before tax: collected tax is not income
    materialCost: number
    laborMinutes: number
    laborCost: number | null   // null: hours are logged but no hourly cost is set
    profit: number | null
    marginPct: number | null
    status: JobProfitStatus
    missing: string[]          // Costs that are not in the number yet
}

function sumCents(amounts: readonly number[]): number {
    return amounts.reduce((sum, amount) => sum + toCents(amount), 0)
}

function getStatus(profitCents: number, revenueCents: number): JobProfitStatus {
    if (profitCents < 0) return "loss"
    return profitCents * 100 < revenueCents * THIN_MARGIN_PCT ? "thin" : "healthy"
}

export function computeJobProfit(
    estimate: LocalEstimate,
    receipts: readonly Receipt[],
    timeEntries: readonly TimeEntry[],
    hourlyCost: number | null,
): JobProfit {
    const jobReceipts = receipts.filter((receipt) => receipt.estimateId === estimate.id)
    const jobEntries = timeEntries.filter((entry) => entry.estimateId === estimate.id && entry.endTime)
    const unpricedReceipts = jobReceipts.filter((receipt) => typeof receipt.amount !== "number").length

    const revenueCents = toCents(estimate.totalAmount) - toCents(estimate.taxAmount || 0)
    const materialCents = sumCents(jobReceipts.map((receipt) => receipt.amount ?? 0))
    const laborMinutes = jobEntries.reduce((sum, entry) => sum + (entry.duration ?? 0), 0)

    const missing: string[] = []
    if (jobReceipts.length === 0) missing.push("No receipts attached")
    if (unpricedReceipts > 0) missing.push(`${unpricedReceipts} receipt${unpricedReceipts === 1 ? "" : "s"} without an amount`)
    if (jobEntries.length === 0) missing.push("No hours attached")

    const base = { revenue: revenueCents / 100, materialCost: materialCents / 100, laborMinutes, missing }
    if (jobReceipts.length === 0 && jobEntries.length === 0) {
        return { ...base, laborCost: 0, profit: null, marginPct: null, status: "no_costs" }
    }
    if (laborMinutes > 0 && hourlyCost === null) {
        return { ...base, laborCost: null, profit: null, marginPct: null, status: "needs_rate" }
    }

    const laborCents = Math.round((laborMinutes / 60) * toCents(hourlyCost ?? 0))
    const profitCents = revenueCents - materialCents - laborCents
    return {
        ...base,
        laborCost: laborCents / 100,
        profit: profitCents / 100,
        marginPct: revenueCents > 0 ? Math.round((profitCents / revenueCents) * 100) : null,
        status: getStatus(profitCents, revenueCents),
    }
}

/** True when a receipt note or timer name mentions this customer or quote number. */
export function mentionsJob(text: string | undefined, estimate: LocalEstimate): boolean {
    const haystack = text?.toLowerCase() ?? ""
    const clientName = estimate.clientName?.trim().toLowerCase() ?? ""
    return (clientName.length >= 3 && haystack.includes(clientName))
        || (estimate.estimateNumber.length > 0 && haystack.includes(estimate.estimateNumber.toLowerCase()))
}
