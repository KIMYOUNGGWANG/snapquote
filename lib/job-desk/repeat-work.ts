import type { LocalEstimate } from "@/lib/estimates-storage"
import { getQuoteLines } from "@/lib/job-desk/fit-budget"
import { getWorkedAt, isFinishedJob } from "@/lib/job-desk/jobs"

const LOOKAHEAD_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

interface RepeatRule {
    id: string
    pattern: RegExp
    subject: string
    service: string
    months: number
}

// Common service intervals. The screen tells the contractor to adjust to the equipment and local rules.
const REPEAT_RULES: readonly RepeatRule[] = [
    { id: "water-heater", pattern: /water heater/i, subject: "water heater", service: "water heater flush and check", months: 12 },
    { id: "hvac", pattern: /\b(furnace|air condition(er|ing)|hvac|heat pump|mini[- ]split|ac unit)\b/i, subject: "heating and cooling system", service: "seasonal tune-up", months: 12 },
    { id: "gutters", pattern: /\bgutters?\b/i, subject: "gutters", service: "gutter cleaning", months: 6 },
    { id: "dryer-vent", pattern: /dryer vent/i, subject: "dryer vent", service: "dryer vent cleaning", months: 12 },
    { id: "sump-pump", pattern: /sump pump/i, subject: "sump pump", service: "sump pump test", months: 12 },
    { id: "backflow", pattern: /\bbackflow\b/i, subject: "backflow preventer", service: "backflow test", months: 12 },
    { id: "drain", pattern: /\b(clean|clear|snake|jet|auger)\w*\b.*\b(drain|sewer)|\b(drain|sewer)\b.*\b(clean|clear|snak|jet|auger)/i, subject: "drain line", service: "preventive drain cleaning", months: 12 },
    { id: "deck", pattern: /\b(stain|seal)\w*\b.*\b(deck|fence)\b|\b(deck|fence)\b.*\b(stain|seal)/i, subject: "deck or fence", service: "reseal", months: 24 },
]

export interface RepeatWork {
    key: string
    estimate: LocalEstimate
    subject: string
    service: string
    workedAt: string
    dueAt: string
    overdue: boolean
}

export function addMonths(date: Date, months: number): Date {
    const result = new Date(date)
    const day = result.getUTCDate()
    result.setUTCDate(1)
    result.setUTCMonth(result.getUTCMonth() + months)
    const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate()
    result.setUTCDate(Math.min(day, lastDay))
    return result
}

export function findRepeatWork(
    estimates: readonly LocalEstimate[],
    dismissedKeys: ReadonlySet<string>,
    now: Date,
): RepeatWork[] {
    // One row per customer and service: a later job resets the clock.
    const latest = new Map<string, RepeatWork>()

    for (const estimate of estimates) {
        const client = estimate.clientName?.trim().toLowerCase()
        const workedAt = getWorkedAt(estimate)
        if (!client || !isFinishedJob(estimate) || Number.isNaN(new Date(workedAt).getTime())) continue

        const scope = getQuoteLines(estimate).map((line) => line.description)
        for (const rule of REPEAT_RULES) {
            if (!scope.some((description) => rule.pattern.test(description))) continue

            const clientKey = `${client}|${rule.id}`
            const known = latest.get(clientKey)
            if (known && known.workedAt >= workedAt) continue

            const dueAt = addMonths(new Date(workedAt), rule.months)
            latest.set(clientKey, {
                key: `${estimate.id}:${rule.id}`,
                estimate,
                subject: rule.subject,
                service: rule.service,
                workedAt,
                dueAt: dueAt.toISOString(),
                overdue: dueAt.getTime() < now.getTime(),
            })
        }
    }

    const horizon = now.getTime() + LOOKAHEAD_DAYS * DAY_MS
    return [...latest.values()]
        .filter((work) => new Date(work.dueAt).getTime() <= horizon && !dismissedKeys.has(work.key))
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
}

export function buildRepeatMessage(work: RepeatWork, businessName: string | undefined): string {
    const month = new Date(work.workedAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    const sender = businessName?.trim() ? `, this is ${businessName.trim()}` : ""
    return `Hi ${work.estimate.clientName.trim()}${sender}. We worked on your ${work.subject} in ${month}, so it is about time for a ${work.service}. Would you like me to put you on the schedule?`
}
