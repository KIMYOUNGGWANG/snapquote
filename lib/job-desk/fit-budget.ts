import type { EstimateItem, LocalEstimate } from "@/lib/estimates-storage"
import { toCents } from "@/lib/estimates/balance"
import { getAllItemsFromEstimate, lineTotal } from "@/lib/estimates/math"

type QuoteScope = Pick<LocalEstimate, "items" | "sections">

export function getQuoteLines(estimate: LocalEstimate): EstimateItem[] {
    return getAllItemsFromEstimate({
        items: estimate.items,
        sections: estimate.sections,
        summary_note: estimate.summary_note,
    })
}

export function totalWithTax(lines: readonly EstimateItem[], taxRate: number): number {
    const subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0)
    return toCents(subtotal * (1 + (taxRate || 0) / 100)) / 100
}

/**
 * Labor starts locked: one labor line often covers several parts, and cutting it while the work stays is a free job.
 * A quote that is all labor has nothing else to cut, so nothing is locked there.
 */
export function getDefaultKeptIds(lines: readonly EstimateItem[]): Set<string> {
    const laborLines = lines.filter((line) => line.category === "LABOR")
    return new Set(laborLines.length === lines.length ? [] : laborLines.map((line) => line.id))
}

/**
 * Picks lines to take out so the taxed total fits the budget, cutting as few lines as it can.
 * Returns null when the kept lines alone cost more than the budget.
 */
export function suggestCuts(
    lines: readonly EstimateItem[],
    taxRate: number,
    budget: number,
    keptIds: ReadonlySet<string>,
): string[] | null {
    const fits = (cut: ReadonlySet<string>) =>
        toCents(totalWithTax(lines.filter((line) => !cut.has(line.id)), taxRate)) <= toCents(budget)
    const cut = new Set<string>()
    const candidates = lines
        .filter((line) => !keptIds.has(line.id) && lineTotal(line) > 0)
        .sort((a, b) => lineTotal(a) - lineTotal(b))

    while (!fits(cut)) {
        const remaining = candidates.filter((line) => !cut.has(line.id))
        if (remaining.length === 0) return null
        // The smallest line that closes the gap alone, otherwise the largest one.
        const next = remaining.find((line) => fits(new Set([...cut, line.id]))) ?? remaining[remaining.length - 1]
        cut.add(next.id)
    }

    // The last cut can make an earlier one unnecessary.
    for (const id of [...cut]) {
        const without = new Set([...cut].filter((cutId) => cutId !== id))
        if (fits(without)) cut.delete(id)
    }
    return [...cut]
}

/** The quote's own items and sections with the cut lines removed. */
export function removeLines(estimate: LocalEstimate, cutIds: ReadonlySet<string>): QuoteScope {
    const keep = (item: EstimateItem) => !cutIds.has(item.id)
    return {
        items: estimate.items.filter(keep),
        sections: estimate.sections
            ?.map((section) => ({ ...section, items: section.items.filter(keep) }))
            .filter((section) => section.items.length > 0),
    }
}

export function buildBudgetMessage(input: {
    clientName: string
    cutLines: readonly EstimateItem[]
    newTotal: string
}): string {
    const cuts = input.cutLines.map((line) => `- ${line.description}`).join("\n")
    return `Hi ${input.clientName.trim() || "there"}, I can bring the total to ${input.newTotal} including tax by leaving these out for now:\n${cuts}\n\nEverything else stays as quoted, and we can add these back later. Want me to send the updated estimate?`
}
