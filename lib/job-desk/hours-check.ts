import type { TimeEntry } from "@/lib/db"
import type { LocalEstimate } from "@/lib/estimates-storage"
import { getQuoteLines } from "@/lib/job-desk/fit-budget"
import { isFinishedJob } from "@/lib/job-desk/jobs"

export const MIN_JOBS_FOR_HOURS_CHECK = 3
const MINUTES_PER_UNIT: Partial<Record<string, number>> = { hr: 60, day: 480 }

export interface HoursCheckJob {
    estimate: LocalEstimate
    quotedMinutes: number
    actualMinutes: number
}

export interface HoursCheck {
    jobs: HoursCheckJob[]
    factor: number | null   // Actual / quoted. null until enough finished jobs can be compared
}

/** Quoted labor time, or null when any labor line is a lump sum and cannot be compared with a timer. */
function getQuotedMinutes(estimate: LocalEstimate): number | null {
    const laborLines = getQuoteLines(estimate).filter((line) => line.category === "LABOR" && line.quantity > 0)
    let minutes = 0
    for (const line of laborLines) {
        const minutesPerUnit = MINUTES_PER_UNIT[line.unit]
        if (!minutesPerUnit) return null
        minutes += line.quantity * minutesPerUnit
    }
    return minutes > 0 ? minutes : null
}

export function checkQuotedHours(
    estimates: readonly LocalEstimate[],
    timeEntries: readonly TimeEntry[],
): HoursCheck {
    const jobs = estimates.filter(isFinishedJob).flatMap((estimate) => {
        const quotedMinutes = getQuotedMinutes(estimate)
        const actualMinutes = timeEntries
            .filter((entry) => entry.estimateId === estimate.id && entry.endTime)
            .reduce((sum, entry) => sum + (entry.duration ?? 0), 0)
        return quotedMinutes !== null && actualMinutes > 0 ? [{ estimate, quotedMinutes, actualMinutes }] : []
    })

    if (jobs.length < MIN_JOBS_FOR_HOURS_CHECK) return { jobs, factor: null }

    const quoted = jobs.reduce((sum, job) => sum + job.quotedMinutes, 0)
    const actual = jobs.reduce((sum, job) => sum + job.actualMinutes, 0)
    return { jobs, factor: Math.round((actual / quoted) * 100) / 100 }
}
