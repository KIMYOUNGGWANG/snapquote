"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { CalendarClock, Copy, FileText, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/toast"
import { copyText, EmptyTab, formatDay, TabIntro } from "@/components/job-desk/shared"
import { saveClientEstimatePrefill } from "@/lib/client-estimate-prefill"
import type { LocalEstimate } from "@/lib/estimates-storage"
import { readDismissedRepeat, saveDismissedRepeat } from "@/lib/job-desk/preferences"
import { buildRepeatMessage, findRepeatWork, type RepeatWork } from "@/lib/job-desk/repeat-work"

export function RepeatTab({ estimates, businessName }: { estimates: LocalEstimate[]; businessName: string | undefined }) {
    const router = useRouter()
    const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set())

    useEffect(() => setDismissed(readDismissedRepeat()), [])

    const due = findRepeatWork(estimates, dismissed, new Date())

    const handleDismiss = (key: string) => {
        const next = new Set(dismissed).add(key)
        setDismissed(next)
        saveDismissedRepeat(next)
    }

    const handleQuote = (work: RepeatWork) => {
        const didStoreClient = saveClientEstimatePrefill({
            name: work.estimate.clientName,
            address: work.estimate.clientAddress,
            phone: work.estimate.clientPhone,
            email: work.estimate.clientEmail,
            notes: `Due for ${work.service}. Last job: ${work.estimate.estimateNumber}, ${formatDay(work.workedAt)}.`,
        })
        if (!didStoreClient) {
            toast("Client could not be loaded for a quote.", "error")
            return
        }
        router.push("/new-estimate?capture=type&client=1")
    }

    return (
        <div className="space-y-4" data-testid="repeat-tab">
            <TabIntro title="Past customers due for a visit">
                Based on common service intervals for work you finished. Check the equipment manual and local rules before you promise a date. Nothing is sent for you.
            </TabIntro>

            {due.length === 0 ? (
                <EmptyTab icon={CalendarClock} title="Nobody is due in the next 30 days">
                    Finished jobs with water heaters, heating and cooling, gutters, dryer vents, sump pumps, backflow, drains, or deck sealing come back here on schedule.
                </EmptyTab>
            ) : (
                <ul className="space-y-3">
                    {due.map((work) => {
                        const message = buildRepeatMessage(work, businessName)
                        return (
                            <li key={work.key} className="field-card p-4" data-testid="repeat-item">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="break-words font-semibold text-white [overflow-wrap:anywhere]">{work.estimate.clientName}</p>
                                        <p className="mt-0.5 text-sm text-slate-300 first-letter:uppercase">{work.service}</p>
                                        <p className={work.overdue ? "mt-1 text-xs font-semibold text-amber-200" : "mt-1 text-xs text-slate-400"}>
                                            {work.overdue ? "Was due" : "Due"} {formatDay(work.dueAt)}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 shrink-0 rounded-lg text-slate-400"
                                        onClick={() => handleDismiss(work.key)}
                                        aria-label={`Hide ${work.service} for ${work.estimate.clientName}`}
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
                                <p className="mt-3 rounded-lg border border-white/10 bg-slate-950/60 p-3 text-sm leading-6 text-slate-300">{message}</p>
                                <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
                                    <Button type="button" variant="outline" className="h-11 rounded-lg border-white/10 bg-slate-950/60 px-3" onClick={() => copyText(message, "Message copied.")}>
                                        <Copy className="h-4 w-4" />
                                        Copy message
                                    </Button>
                                    <Button type="button" className="h-11 rounded-lg px-3" onClick={() => handleQuote(work)}>
                                        <FileText className="h-4 w-4" />
                                        Start quote
                                    </Button>
                                </div>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
