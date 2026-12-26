"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronDown, CircleDollarSign, Clock3, Link2, Receipt as ReceiptIcon, Unlink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/toast"
import { EmptyTab, formatDay, formatHours, TabIntro } from "@/components/job-desk/shared"
import { updateReceipt, updateTimeEntry, type Receipt, type TimeEntry } from "@/lib/db"
import type { LocalEstimate } from "@/lib/estimates-storage"
import { getJobName, getWonAt, isWonJob } from "@/lib/job-desk/jobs"
import { parseHourlyCost, readHourlyCost, saveHourlyCost } from "@/lib/job-desk/preferences"
import { computeJobProfit, mentionsJob, THIN_MARGIN_PCT, type JobProfitStatus } from "@/lib/job-desk/profit"
import { cn } from "@/lib/utils"

const STATUS: Record<JobProfitStatus, { label: string; tone: string }> = {
    no_costs: { label: "Add costs", tone: "border-white/10 bg-slate-950/60 text-slate-300" },
    needs_rate: { label: "Set hourly cost", tone: "border-amber-400/30 bg-amber-500/10 text-amber-200" },
    loss: { label: "Lost money", tone: "border-red-400/30 bg-red-500/10 text-red-200" },
    thin: { label: "Thin margin", tone: "border-amber-400/30 bg-amber-500/10 text-amber-200" },
    healthy: { label: "Good margin", tone: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" },
}

type CostSource =
    | { kind: "receipt"; id: string; label: string; detail: string; suggested: boolean; record: Receipt }
    | { kind: "time"; id: string; label: string; detail: string; suggested: boolean; record: TimeEntry }

type ProfitTabProps = {
    estimates: LocalEstimate[]
    receipts: Receipt[]
    timeEntries: TimeEntry[]
    formatMoney: (amount: number) => string
    onChanged: () => Promise<void>
}

export function ProfitTab({ estimates, receipts, timeEntries, formatMoney, onChanged }: ProfitTabProps) {
    const [hourlyCostInput, setHourlyCostInput] = useState("")
    const [openJobId, setOpenJobId] = useState<string | null>(null)

    useEffect(() => {
        const saved = readHourlyCost()
        if (saved !== null) setHourlyCostInput(String(saved))
    }, [])

    const hourlyCost = parseHourlyCost(hourlyCostInput)
    const jobs = estimates.filter(isWonJob).sort((a, b) => getWonAt(b).localeCompare(getWonAt(a)))
    const rows = jobs.map((job) => ({ job, profit: computeJobProfit(job, receipts, timeEntries, hourlyCost) }))
    const counted = rows.filter((row) => row.profit.profit !== null)
    const totalProfit = counted.reduce((sum, row) => sum + (row.profit.profit ?? 0), 0)

    const toSources = (job: LocalEstimate, belongs: (estimateId: string | undefined) => boolean): CostSource[] => [
        ...receipts.filter((receipt) => belongs(receipt.estimateId)).map((receipt): CostSource => ({
            kind: "receipt",
            id: receipt.id,
            label: receipt.vendor || receipt.note || "Receipt",
            detail: `${typeof receipt.amount === "number" ? formatMoney(receipt.amount) : "No amount"} - ${receipt.date}`,
            suggested: mentionsJob(`${receipt.vendor ?? ""} ${receipt.note ?? ""}`, job),
            record: receipt,
        })),
        // A running timer is left out: stopping it on the Time Tracking page rewrites the entry.
        ...timeEntries.filter((entry) => entry.endTime && belongs(entry.estimateId)).map((entry): CostSource => ({
            kind: "time",
            id: entry.id,
            label: entry.projectName || "Timer without a name",
            detail: `${formatHours(entry.duration ?? 0)} - ${entry.date}`,
            suggested: mentionsJob(entry.projectName, job),
            record: entry,
        })),
    ]

    const attach = async (source: CostSource, estimate: LocalEstimate | null) => {
        try {
            if (source.kind === "receipt") {
                await updateReceipt({ ...source.record, estimateId: estimate?.id })
            } else {
                await updateTimeEntry({ ...source.record, estimateId: estimate?.id, estimateNumber: estimate?.estimateNumber })
            }
            await onChanged()
        } catch (error) {
            console.error("Failed to change the job of a cost:", error)
            toast("Could not save that change. Try again.", "error")
        }
    }

    // Costs whose quote was deleted on this device can be attached again.
    const knownIds = new Set(estimates.map((estimate) => estimate.id))

    return (
        <div className="space-y-4" data-testid="profit-tab">
            <TabIntro title="What each job really made">
                Attach receipts and timers to a won job. Profit is the quote before tax, minus those costs.
            </TabIntro>

            <div className="field-panel flex flex-wrap items-end justify-between gap-4 p-4">
                <label className="block w-full max-w-[14rem]">
                    <span className="text-sm font-medium text-slate-200">Your cost per labor hour</span>
                    <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        placeholder="Wage plus payroll costs"
                        className="mt-2 h-11 rounded-lg border-white/10 bg-slate-950/70 text-white"
                        value={hourlyCostInput}
                        onChange={(event) => {
                            setHourlyCostInput(event.target.value)
                            saveHourlyCost(parseHourlyCost(event.target.value))
                        }}
                        data-testid="hourly-cost-input"
                    />
                </label>
                {counted.length > 0 ? (
                    <div className="sm:text-right">
                        <p className="text-sm text-slate-400">Profit on {counted.length} job{counted.length === 1 ? "" : "s"} with costs</p>
                        <p className={cn("mt-1 text-2xl font-semibold tabular-nums", totalProfit < 0 ? "text-red-200" : "text-white")} data-testid="profit-total">
                            {formatMoney(totalProfit)}
                        </p>
                    </div>
                ) : null}
            </div>

            {rows.length === 0 ? (
                <EmptyTab icon={CircleDollarSign} title="No won jobs yet" action={<Button asChild className="h-11 rounded-lg px-4"><Link href="/history">Open History</Link></Button>}>
                    A quote shows up here once the customer approves it, you mark it paid, or you turn it into an invoice.
                </EmptyTab>
            ) : (
                <ul className="space-y-3">
                    {rows.map(({ job, profit }) => {
                        const isOpen = openJobId === job.id
                        const status = STATUS[profit.status]
                        // A margin with costs still missing can only go down.
                        const isPartial = profit.missing.length > 0 && (profit.status === "healthy" || profit.status === "thin")
                        const attached = isOpen ? toSources(job, (id) => id === job.id) : []
                        const available = isOpen
                            ? toSources(job, (id) => !id || !knownIds.has(id)).sort((a, b) => Number(b.suggested) - Number(a.suggested))
                            : []

                        return (
                            <li key={job.id} className="field-card overflow-hidden" data-testid="profit-job">
                                <button
                                    type="button"
                                    className="flex w-full items-start justify-between gap-3 p-4 text-left transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400"
                                    onClick={() => setOpenJobId(isOpen ? null : job.id)}
                                    aria-expanded={isOpen}
                                >
                                    <span className="min-w-0">
                                        <span className="block break-words font-semibold text-white [overflow-wrap:anywhere]">{getJobName(job)}</span>
                                        <span className="mt-0.5 block text-xs text-slate-400">{job.estimateNumber} - {formatDay(getWonAt(job))}</span>
                                        <span className={cn("mt-2 inline-block rounded-md border px-2 py-0.5 text-xs font-semibold", status.tone)} data-testid="profit-status">
                                            {status.label}{isPartial ? " so far" : ""}
                                        </span>
                                    </span>
                                    <span className="flex shrink-0 items-start gap-2">
                                        <span className="text-right">
                                            <span className={cn("block text-lg font-semibold tabular-nums", (profit.profit ?? 0) < 0 ? "text-red-200" : "text-white")} data-testid="profit-amount">
                                                {profit.profit === null ? "--" : formatMoney(profit.profit)}
                                            </span>
                                            <span className="block text-xs text-slate-400">
                                                {profit.marginPct === null ? `of ${formatMoney(profit.revenue)}` : `${profit.marginPct}% of ${formatMoney(profit.revenue)}`}
                                            </span>
                                        </span>
                                        <ChevronDown className={cn("mt-1 h-4 w-4 text-slate-500 transition-transform", isOpen && "rotate-180")} />
                                    </span>
                                </button>

                                {isOpen ? (
                                    <div className="space-y-4 border-t border-white/10 p-4">
                                        <dl className="grid grid-cols-3 gap-3 text-sm">
                                            <div><dt className="text-slate-400">Quote</dt><dd className="mt-0.5 font-semibold tabular-nums text-white">{formatMoney(profit.revenue)}</dd></div>
                                            <div><dt className="text-slate-400">Materials</dt><dd className="mt-0.5 font-semibold tabular-nums text-white">{formatMoney(profit.materialCost)}</dd></div>
                                            <div>
                                                <dt className="text-slate-400">Labor, {formatHours(profit.laborMinutes)}</dt>
                                                <dd className="mt-0.5 font-semibold tabular-nums text-white">{profit.laborCost === null ? "No hourly cost" : formatMoney(profit.laborCost)}</dd>
                                            </div>
                                        </dl>
                                        {profit.missing.length > 0 ? (
                                            <p className="text-sm text-amber-200" data-testid="profit-missing">
                                                Not in this number yet: {profit.missing.join(", ").toLowerCase()}.
                                            </p>
                                        ) : null}
                                        {profit.status === "thin" ? (
                                            <p className="text-sm text-slate-300">Under {THIN_MARGIN_PCT}% is left for overhead like fuel, insurance and tools.</p>
                                        ) : null}

                                        <CostList title="On this job" sources={attached} empty="Nothing attached yet." action="Remove" onAction={(source) => attach(source, null)} />
                                        <CostList
                                            title="Not on any job"
                                            sources={available}
                                            empty="No loose receipts or timers. Save one from Receipts or Time Tracking and it shows up here."
                                            action="Attach"
                                            onAction={(source) => attach(source, job)}
                                        />
                                    </div>
                                ) : null}
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}

function CostList({ title, sources, empty, action, onAction }: {
    title: string
    sources: CostSource[]
    empty: string
    action: "Attach" | "Remove"
    onAction: (source: CostSource) => void
}) {
    const ActionIcon = action === "Attach" ? Link2 : Unlink

    return (
        <div>
            <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
            {sources.length === 0 ? <p className="mt-1 text-sm text-slate-400">{empty}</p> : (
                <ul className="mt-2 divide-y divide-white/10">
                    {sources.map((source) => {
                        const KindIcon = source.kind === "receipt" ? ReceiptIcon : Clock3
                        return (
                            <li key={`${source.kind}-${source.id}`} className="flex items-center justify-between gap-3 py-2" data-testid={`cost-${action.toLowerCase()}-row`}>
                                <span className="flex min-w-0 items-start gap-2">
                                    <KindIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                                    <span className="min-w-0">
                                        <span className="block break-words text-sm text-white [overflow-wrap:anywhere]">{source.label}</span>
                                        <span className="block text-xs text-slate-400">
                                            {source.detail}
                                            {action === "Attach" && source.suggested ? <span className="ml-2 font-semibold text-emerald-200">Mentions this job</span> : null}
                                        </span>
                                    </span>
                                </span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-11 shrink-0 rounded-lg border-white/10 bg-slate-950/60 px-3"
                                    onClick={() => onAction(source)}
                                    aria-label={`${action} ${source.label}`}
                                >
                                    <ActionIcon className="h-4 w-4" />
                                    {action}
                                </Button>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
