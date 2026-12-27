"use client"

import { useState } from "react"
import { Timer } from "lucide-react"
import { Input } from "@/components/ui/input"
import { EmptyTab, formatHours, TabIntro } from "@/components/job-desk/shared"
import type { TimeEntry } from "@/lib/db"
import type { LocalEstimate } from "@/lib/estimates-storage"
import { checkQuotedHours, MIN_JOBS_FOR_HOURS_CHECK } from "@/lib/job-desk/hours-check"
import { getJobName } from "@/lib/job-desk/jobs"
import { cn } from "@/lib/utils"

function describeFactor(factor: number): string {
    const percent = Math.round(Math.abs(factor - 1) * 100)
    if (percent === 0) return "Your jobs take the hours you quote."
    return factor > 1 ? `Your jobs take ${percent}% longer than you quote.` : `Your jobs finish ${percent}% faster than you quote.`
}

export function HoursTab({ estimates, timeEntries }: { estimates: LocalEstimate[]; timeEntries: TimeEntry[] }) {
    const [guess, setGuess] = useState("")
    const { jobs, factor } = checkQuotedHours(estimates, timeEntries)
    const guessedHours = Number(guess)
    const jobsNeeded = MIN_JOBS_FOR_HOURS_CHECK - jobs.length

    return (
        <div className="space-y-4" data-testid="hours-tab">
            <TabIntro title="Do your quoted hours hold up?">
                Compares labor hours on finished quotes with the timers you attached to them. One timer counts one person, so log each helper separately.
            </TabIntro>

            {factor === null ? (
                <EmptyTab icon={Timer} title={`${jobsNeeded} more finished job${jobsNeeded === 1 ? "" : "s"} needed`}>
                    A job counts when it is paid or has a completion report, its labor is quoted in hours or days, and a timer is attached on the Profit tab.
                </EmptyTab>
            ) : (
                <div className="field-panel p-4">
                    <p className="text-xl font-semibold text-white" data-testid="hours-verdict">{describeFactor(factor)}</p>
                    <p className="mt-1 text-sm text-slate-400">From {jobs.length} finished jobs.</p>
                    <div className="mt-4 flex flex-wrap items-end gap-4">
                        <label className="block w-full max-w-[12rem]">
                            <span className="text-sm font-medium text-slate-200">Hours you would quote</span>
                            <Input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                placeholder="8"
                                className="mt-2 h-11 rounded-lg border-white/10 bg-slate-950/70 text-white"
                                value={guess}
                                onChange={(event) => setGuess(event.target.value)}
                                data-testid="hours-guess-input"
                            />
                        </label>
                        {guessedHours > 0 && Number.isFinite(guessedHours) ? (
                            <p className="pb-2.5 text-sm text-slate-300" aria-live="polite" data-testid="hours-suggestion">
                                Past jobs suggest <span className="font-semibold text-white">{formatHours(guessedHours * factor * 60)}</span>
                            </p>
                        ) : null}
                    </div>
                </div>
            )}

            {jobs.length > 0 ? (
                <div className="field-card overflow-x-auto p-4">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-slate-400">
                                <th scope="col" className="pb-2 font-medium">Job</th>
                                <th scope="col" className="pb-2 text-right font-medium">Quoted</th>
                                <th scope="col" className="pb-2 text-right font-medium">Actual</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                            {jobs.map(({ estimate, quotedMinutes, actualMinutes }) => (
                                <tr key={estimate.id} data-testid="hours-job">
                                    <td className="break-words py-3 pr-3 text-white [overflow-wrap:anywhere]">{getJobName(estimate)}</td>
                                    <td className="whitespace-nowrap py-3 text-right tabular-nums text-slate-300">{formatHours(quotedMinutes)}</td>
                                    <td className={cn("whitespace-nowrap py-3 pl-3 text-right font-semibold tabular-nums", actualMinutes > quotedMinutes ? "text-amber-200" : "text-emerald-200")}>{formatHours(actualMinutes)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : null}
        </div>
    )
}
