"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Copy, ShoppingCart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { copyText, EmptyTab, formatDay, TabIntro } from "@/components/job-desk/shared"
import type { LocalEstimate } from "@/lib/estimates-storage"
import { getJobName, getWonAt } from "@/lib/job-desk/jobs"
import { readTickedSupplies, saveTickedSupplies } from "@/lib/job-desk/preferences"
import { buildSupplyList, formatSupplyList, getSupplyJobs, isRecentlyWon } from "@/lib/job-desk/supply-run"
import { cn } from "@/lib/utils"

export function SuppliesTab({ estimates }: { estimates: LocalEstimate[] }) {
    const jobs = useMemo(() => getSupplyJobs(estimates), [estimates])
    // Only the contractor's own changes are kept here; everything else follows the 30-day default.
    const [jobChoices, setJobChoices] = useState<Record<string, boolean>>({})
    const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())

    useEffect(() => setTicked(readTickedSupplies()), [])

    if (jobs.length === 0) {
        return (
            <EmptyTab icon={ShoppingCart} title="Nothing to buy yet" action={<Button asChild className="h-11 rounded-lg px-4"><Link href="/history">Open History</Link></Button>}>
                Parts from approved or paid jobs collect here until you finish the job&apos;s completion report.
            </EmptyTab>
        )
    }

    const now = new Date()
    const isSelected = (job: LocalEstimate) => jobChoices[job.id] ?? isRecentlyWon(job, now)
    const lines = buildSupplyList(jobs.filter(isSelected))
    const openLines = lines.filter((line) => !ticked.has(line.key))

    const toggleTicked = (key: string) => {
        const next = new Set(ticked)
        if (!next.delete(key)) next.add(key)
        setTicked(next)
        saveTickedSupplies(next)
    }

    return (
        <div className="space-y-4" data-testid="supplies-tab">
            <TabIntro title="One supply run for every job">
                Parts from the jobs you pick, with matching items added up. Prices stay off the list so you can hand it to a helper.
            </TabIntro>

            <fieldset className="field-panel p-4">
                <legend className="sr-only">Jobs to shop for</legend>
                <ul className="divide-y divide-white/10">
                    {jobs.map((job) => (
                        <li key={job.id}>
                            <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                                <input
                                    type="checkbox"
                                    className="h-5 w-5 shrink-0 accent-blue-600"
                                    checked={isSelected(job)}
                                    onChange={(event) => setJobChoices({ ...jobChoices, [job.id]: event.target.checked })}
                                />
                                <span className="min-w-0 flex-1 break-words text-sm font-medium text-white [overflow-wrap:anywhere]">{getJobName(job)}</span>
                                <span className="shrink-0 text-xs text-slate-400">{formatDay(getWonAt(job))}</span>
                            </label>
                        </li>
                    ))}
                </ul>
            </fieldset>

            <div className="field-card p-4">
                <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-white" data-testid="supplies-count" aria-live="polite">{openLines.length} of {lines.length} left to buy</p>
                    <Button
                        type="button"
                        variant="outline"
                        className="h-11 rounded-lg border-white/10 bg-slate-950/60 px-3"
                        disabled={openLines.length === 0}
                        onClick={() => copyText(formatSupplyList(openLines), "Supply list copied.")}
                        data-testid="supplies-copy"
                    >
                        <Copy className="h-4 w-4" />
                        Copy list
                    </Button>
                </div>
                {lines.length === 0 ? <p className="mt-3 text-sm text-slate-400">Pick a job above to see its parts.</p> : (
                    <ul className="mt-2 divide-y divide-white/10">
                        {lines.map((line) => {
                            const isTicked = ticked.has(line.key)
                            return (
                                <li key={line.key} data-testid="supply-line">
                                    <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                                        <input type="checkbox" className="h-5 w-5 shrink-0 accent-blue-600" checked={isTicked} onChange={() => toggleTicked(line.key)} />
                                        <span className={cn("min-w-0 flex-1", isTicked && "opacity-50")}>
                                            <span className={cn("block break-words text-sm text-white [overflow-wrap:anywhere]", isTicked && "line-through")}>{line.name}</span>
                                            <span className="block break-words text-xs text-slate-400">{line.jobs.join(", ")}</span>
                                        </span>
                                        <span className={cn("shrink-0 text-sm font-semibold tabular-nums text-white", isTicked && "opacity-50")}>{line.quantity} {line.unit}</span>
                                    </label>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </div>
        </div>
    )
}
