import type { LocalEstimate } from "@/lib/estimates-storage"
import { getJobName, getWonAt, isWonJob } from "@/lib/job-desk/jobs"
import { getQuoteLines } from "@/lib/job-desk/fit-budget"
import { normalizePriceKey, withoutPriceTbdMarker } from "@/lib/price-memory"

const RECENT_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

export interface SupplyLine {
    key: string       // Includes the quantity and the jobs, so a tick never carries over to more parts or a later job
    name: string
    quantity: number
    unit: string
    jobs: string[]
}

/** Won jobs that still need work, newest first. */
export function getSupplyJobs(estimates: readonly LocalEstimate[]): LocalEstimate[] {
    return estimates
        .filter((estimate) => isWonJob(estimate) && !estimate.completion)
        .filter((estimate) => getQuoteLines(estimate).some((line) => line.category === "PARTS"))
        .sort((a, b) => getWonAt(b).localeCompare(getWonAt(a)))
}

/** Old paid jobs without a completion report are probably finished, so they start unselected. */
export function isRecentlyWon(estimate: LocalEstimate, now: Date): boolean {
    return now.getTime() - new Date(getWonAt(estimate)).getTime() <= RECENT_DAYS * DAY_MS
}

export function buildSupplyList(jobs: readonly LocalEstimate[]): SupplyLine[] {
    const lines = new Map<string, SupplyLine & { jobIds: Set<string> }>()

    for (const job of jobs) {
        const jobName = getJobName(job)
        for (const item of getQuoteLines(job)) {
            const name = withoutPriceTbdMarker(item.description)
            if (item.category !== "PARTS" || !name || item.quantity <= 0) continue

            const mapKey = `${normalizePriceKey(name)}|${item.unit}`
            const line = lines.get(mapKey) ?? { key: mapKey, name, quantity: 0, unit: item.unit, jobs: [], jobIds: new Set<string>() }
            line.quantity = Math.round((line.quantity + item.quantity) * 100) / 100
            if (!line.jobs.includes(jobName)) line.jobs.push(jobName)
            line.jobIds.add(job.id)
            lines.set(mapKey, line)
        }
    }

    return [...lines.values()]
        .map(({ jobIds, ...line }) => ({ ...line, key: `${line.key}|${line.quantity}|${[...jobIds].sort().join(",")}` }))
        .sort((a, b) => a.name.localeCompare(b.name))
}

/** Plain text for a supplier or helper. Prices stay out on purpose. */
export function formatSupplyList(lines: readonly SupplyLine[]): string {
    return lines.map((line) => `[ ] ${line.quantity} ${line.unit} - ${line.name} (${line.jobs.join(", ")})`).join("\n")
}
