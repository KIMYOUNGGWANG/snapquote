"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Copy, FileText, Lock, LockOpen, Scissors } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/components/toast"
import { copyText, EmptyTab, TabIntro } from "@/components/job-desk/shared"
import { buildRevisionContext, storeDuplicateEstimate } from "@/lib/estimates/duplicate"
import type { LocalEstimate } from "@/lib/estimates-storage"
import { lineTotal } from "@/lib/estimates/math"
import { isOpenCustomerChangeRequest } from "@/lib/customer-revisions"
import { buildBudgetMessage, getDefaultKeptIds, getQuoteLines, removeLines, suggestCuts, totalWithTax } from "@/lib/job-desk/fit-budget"
import { getJobName, isOpenQuote } from "@/lib/job-desk/jobs"
import { cn } from "@/lib/utils"

type BudgetTabProps = {
    estimates: LocalEstimate[]
    formatMoney: (amount: number) => string
}

export function BudgetTab({ estimates, formatMoney }: BudgetTabProps) {
    const router = useRouter()
    const quotes = useMemo(() => estimates.filter((estimate) => isOpenQuote(estimate) && getQuoteLines(estimate).length > 1), [estimates])
    const [quoteId, setQuoteId] = useState("")
    const [budgetInput, setBudgetInput] = useState("")
    const [cutIds, setCutIds] = useState<ReadonlySet<string>>(new Set())
    // null until the contractor changes a lock on this quote
    const [chosenKeptIds, setChosenKeptIds] = useState<ReadonlySet<string> | null>(null)

    const quote = quotes.find((estimate) => estimate.id === quoteId) ?? quotes[0]
    if (!quote) {
        return (
            <EmptyTab icon={Scissors} title="No open quotes to trim" action={<Button asChild className="h-11 rounded-lg px-4"><Link href="/new-estimate">Start a quote</Link></Button>}>
                Quotes with two or more lines show up here until the customer approves or pays.
            </EmptyTab>
        )
    }

    const lines = getQuoteLines(quote)
    const keptIds = chosenKeptIds ?? getDefaultKeptIds(lines)
    const hasLockedLabor = lines.some((line) => line.category === "LABOR" && keptIds.has(line.id))
    const budget = Number(budgetInput)
    const hasBudget = budgetInput.trim() !== "" && Number.isFinite(budget) && budget > 0
    const oldTotal = totalWithTax(lines, quote.taxRate)
    const keptLines = lines.filter((line) => !cutIds.has(line.id))
    const cutLines = lines.filter((line) => cutIds.has(line.id))
    const newTotal = totalWithTax(keptLines, quote.taxRate)
    const unpricedCount = keptLines.filter((line) => lineTotal(line) === 0 && !line.is_value_add).length
    const canUseResult = cutLines.length > 0 && keptLines.length > 0

    const selectQuote = (id: string) => {
        setQuoteId(id)
        setCutIds(new Set())
        setChosenKeptIds(null)
    }

    const toggleCut = (id: string) => {
        const next = new Set(cutIds)
        if (!next.delete(id)) next.add(id)
        setCutIds(next)
    }

    const toggleKept = (id: string) => {
        const next = new Set(keptIds)
        if (!next.delete(id)) {
            next.add(id)
            const remainingCuts = new Set(cutIds)
            remainingCuts.delete(id)
            setCutIds(remainingCuts)
        }
        setChosenKeptIds(next)
    }

    const handleSuggest = () => {
        const cuts = suggestCuts(lines, quote.taxRate, budget, keptIds)
        if (cuts === null || cuts.length === lines.length) {
            toast("The lines you keep already cost more than this budget. Unlock a line or raise the budget.", "warning")
            return
        }
        setCutIds(new Set(cuts))
        if (cuts.length === 0) toast("This quote already fits the budget.", "success")
    }

    const handleOpenTrimmed = () => {
        storeDuplicateEstimate(quote, {
            ...removeLines(quote, cutIds),
            ...(isOpenCustomerChangeRequest(quote) ? { revisionContext: buildRevisionContext(quote) } : {}),
        })
        router.push("/new-estimate")
    }

    return (
        <div className="space-y-4" data-testid="budget-tab">
            <TabIntro title="Fit the customer's budget">
                Take work out instead of taking a pay cut. A straight discount leaves you doing the same job for less.
            </TabIntro>

            <div className="field-panel grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
                <div className="min-w-0">
                    <span className="text-sm font-medium text-slate-200" id="budget-quote-label">Quote</span>
                    <Select value={quote.id} onValueChange={selectQuote}>
                        <SelectTrigger className="mt-2 border-white/10 bg-slate-950/70 text-white" aria-labelledby="budget-quote-label" data-testid="budget-quote-select">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {quotes.map((estimate) => (
                                <SelectItem key={estimate.id} value={estimate.id}>{getJobName(estimate)} - {estimate.estimateNumber}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <label className="block">
                    <span className="text-sm font-medium text-slate-200">Budget with tax</span>
                    <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        placeholder={String(Math.round(oldTotal * 0.8))}
                        className="mt-2 h-11 rounded-lg border-white/10 bg-slate-950/70 text-white"
                        value={budgetInput}
                        onChange={(event) => setBudgetInput(event.target.value)}
                        data-testid="budget-input"
                    />
                </label>
                <Button type="button" className="h-11 rounded-lg px-4" disabled={!hasBudget} onClick={handleSuggest} data-testid="budget-suggest">
                    <Scissors className="h-4 w-4" />
                    Suggest cuts
                </Button>
            </div>

            <div className="field-card p-4">
                <p className="text-sm text-slate-400">
                    Uncheck work to leave out. Lock a line that has to stay.
                    {hasLockedLabor ? " Labor starts locked: unlock it to take out hours for the work you cut." : ""}
                </p>
                <ul className="mt-2 divide-y divide-white/10">
                    {lines.map((line, index) => {
                        const isCut = cutIds.has(line.id)
                        const isKept = keptIds.has(line.id)
                        return (
                            <li key={`${line.id}-${index}`} className="flex items-center gap-2" data-testid="budget-line">
                                <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
                                    <input
                                        type="checkbox"
                                        className="h-5 w-5 shrink-0 accent-blue-600"
                                        checked={!isCut}
                                        disabled={isKept}
                                        onChange={() => toggleCut(line.id)}
                                    />
                                    <span className={cn("min-w-0 flex-1 break-words text-sm [overflow-wrap:anywhere]", isCut ? "text-slate-500 line-through" : "text-white")}>{line.description}</span>
                                    <span className={cn("shrink-0 text-sm font-semibold tabular-nums", isCut ? "text-slate-500 line-through" : "text-white")}>{formatMoney(lineTotal(line))}</span>
                                </label>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className={cn("h-11 w-11 shrink-0 rounded-lg", isKept ? "text-blue-200" : "text-slate-500")}
                                    onClick={() => toggleKept(line.id)}
                                    aria-pressed={isKept}
                                    aria-label={`Always keep ${line.description}`}
                                >
                                    {isKept ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
                                </Button>
                            </li>
                        )
                    })}
                </ul>

                <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-white/10 pt-4">
                    <div aria-live="polite">
                        <p className="text-sm text-slate-400">Total with {quote.taxRate}% tax</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-white" data-testid="budget-new-total">{formatMoney(newTotal)}</p>
                        {cutLines.length > 0 ? <p className="text-sm text-slate-400">Was {formatMoney(oldTotal)}</p> : null}
                        {unpricedCount > 0 ? (
                            <p className="mt-1 text-sm font-semibold text-amber-200" data-testid="budget-unpriced">
                                {unpricedCount} line{unpricedCount === 1 ? " has" : "s have"} no price yet, so the real total is higher.
                            </p>
                        ) : null}
                        {hasBudget && (unpricedCount === 0 || newTotal > budget) ? (
                            <p className={cn("mt-1 text-sm font-semibold", newTotal <= budget ? "text-emerald-200" : "text-amber-200")} data-testid="budget-fit">
                                {newTotal <= budget ? "Fits the budget" : `${formatMoney(newTotal - budget)} over budget`}
                            </p>
                        ) : null}
                    </div>
                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                        <Button
                            type="button"
                            variant="outline"
                            className="h-11 rounded-lg border-white/10 bg-slate-950/60 px-3"
                            disabled={!canUseResult}
                            onClick={() => copyText(buildBudgetMessage({ clientName: quote.clientName, cutLines, newTotal: formatMoney(newTotal) }), "Message copied.")}
                            data-testid="budget-copy"
                        >
                            <Copy className="h-4 w-4" />
                            Copy message
                        </Button>
                        <Button type="button" className="h-11 rounded-lg px-3" disabled={!canUseResult} onClick={handleOpenTrimmed} data-testid="budget-open">
                            <FileText className="h-4 w-4" />
                            Open new quote
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
}
