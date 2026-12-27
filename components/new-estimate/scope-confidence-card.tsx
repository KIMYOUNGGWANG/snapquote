"use client"

import { AlertTriangle, CheckCircle2, ClipboardList } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { ScopeGuidancePrompt } from "@/lib/estimates/composer"

type ScopeConfidenceCardProps = {
    resultScopeConfidenceCardClassName: string
    resultScopeConfidenceIconClassName: string
    hasConfirmedScopeAssumptions: boolean
    resultScopeConfidenceClassName: string
    resultScopeConfidenceLabel: string
    resultScopeConfidenceHelper: string
    scopeGuidancePrompts: ScopeGuidancePrompt[]
    resultScopeAssumptionActionLabel: string
    handleConfirmScopeAssumptions: () => void
    handleReviewSourceNotes: () => void
}

export function ScopeConfidenceCard({
    resultScopeConfidenceCardClassName,
    resultScopeConfidenceIconClassName,
    hasConfirmedScopeAssumptions,
    resultScopeConfidenceClassName,
    resultScopeConfidenceLabel,
    resultScopeConfidenceHelper,
    scopeGuidancePrompts,
    resultScopeAssumptionActionLabel,
    handleConfirmScopeAssumptions,
    handleReviewSourceNotes,
}: ScopeConfidenceCardProps) {
    return (
        <div
            className={resultScopeConfidenceCardClassName}
            data-testid="result-scope-confidence-card"
        >
            <div className="flex items-start gap-3">
                <span className={resultScopeConfidenceIconClassName}>
                    {hasConfirmedScopeAssumptions ? (
                        <CheckCircle2 className="h-4 w-4" />
                    ) : (
                        <AlertTriangle className="h-4 w-4" />
                    )}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className={cn(
                                "text-xs font-semibold uppercase tracking-[0.16em]",
                                hasConfirmedScopeAssumptions ? "text-emerald-100/75" : "text-amber-100/75"
                            )}>
                                Estimate assumptions
                            </p>
                            <p className="mt-1 text-sm font-semibold text-white">
                                Verify before sending
                            </p>
                        </div>
                        <span
                            className={cn(
                                "shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold",
                                resultScopeConfidenceClassName
                            )}
                            data-testid="result-scope-confidence-status"
                        >
                            {resultScopeConfidenceLabel}
                        </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-300" data-testid="result-scope-confidence-helper">
                        {resultScopeConfidenceHelper}
                    </p>
                    <div className="mt-2 grid gap-1.5" data-testid="result-scope-assumption-list">
                        {scopeGuidancePrompts.map((prompt) => (
                            <div
                                key={prompt.id}
                                className="flex min-h-8 items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/45 px-2.5 py-1.5 text-xs"
                            >
                                <span className="min-w-0 truncate text-slate-300">{prompt.title}</span>
                                <span className={cn(
                                    "shrink-0 font-semibold",
                                    hasConfirmedScopeAssumptions ? "text-emerald-100" : "text-amber-100"
                                )}>
                                    {resultScopeAssumptionActionLabel}
                                </span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                        <Button
                            type="button"
                            variant={hasConfirmedScopeAssumptions ? "default" : "outline"}
                            size="sm"
                            className={cn(
                                "h-10 w-full rounded-lg sm:w-auto",
                                hasConfirmedScopeAssumptions
                                    ? "border-emerald-300/25 bg-emerald-500/20 text-emerald-50 hover:bg-emerald-500/25"
                                    : "border-amber-300/25 bg-amber-400/10 text-amber-100 hover:bg-amber-400/15 hover:text-white"
                            )}
                            onClick={handleConfirmScopeAssumptions}
                            disabled={hasConfirmedScopeAssumptions}
                            data-testid="result-confirm-scope-assumptions-button"
                        >
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            {hasConfirmedScopeAssumptions ? "Scope reviewed" : "Confirm scope"}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-10 w-full rounded-lg border-white/10 bg-slate-950/55 text-slate-100 hover:bg-slate-900 hover:text-white sm:w-auto"
                            onClick={handleReviewSourceNotes}
                            data-testid="result-edit-source-notes-button"
                        >
                            <ClipboardList className="mr-2 h-4 w-4" />
                            Edit source notes
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
}
