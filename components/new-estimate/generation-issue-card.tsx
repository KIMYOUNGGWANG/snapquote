"use client"

import type { Dispatch, SetStateAction } from "react"
import NextLink from "next/link"
import { AlertTriangle, FileText, Loader2, Save, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { GenerationIssue } from "@/lib/estimates/composer"

type GenerationIssueCardProps = {
    generationIssue: GenerationIssue
    handleGenerateEstimate: () => Promise<void>
    canGenerateEstimate: boolean
    handleSaveCaptureDraft: () => Promise<void>
    hasInputCaptureDraftContent: boolean
    isSaving: boolean
    openManualEntry: () => void
    setGenerationIssue: Dispatch<SetStateAction<GenerationIssue | null>>
}

export function GenerationIssueCard({
    generationIssue,
    handleGenerateEstimate,
    canGenerateEstimate,
    handleSaveCaptureDraft,
    hasInputCaptureDraftContent,
    isSaving,
    openManualEntry,
    setGenerationIssue,
}: GenerationIssueCardProps) {
    return (
        <section
            className="rounded-lg border border-blue-300/25 bg-blue-500/10 p-4 text-blue-50"
            data-testid="generation-recovery-prompt"
            role="alert"
        >
            <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-300/30 bg-blue-300/10">
                    <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="font-semibold" data-testid="generation-recovery-title">{generationIssue.title}</p>
                    <p className="mt-1 text-sm leading-6 text-blue-50/80" data-testid="generation-recovery-message">
                        {generationIssue.message}
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {generationIssue.actionHref && generationIssue.actionLabel ? (
                            <Button asChild size="sm" className="h-11 rounded-lg" data-testid="generation-recovery-primary-link">
                                <NextLink href={generationIssue.actionHref}>
                                    <Sparkles className="mr-2 h-4 w-4" />
                                    {generationIssue.actionLabel}
                                </NextLink>
                            </Button>
                        ) : null}
                        <Button
                            type="button"
                            size="sm"
                            className="h-11 rounded-lg"
                            onClick={() => void handleGenerateEstimate()}
                            disabled={!canGenerateEstimate}
                            data-testid="generation-recovery-retry-action"
                        >
                            <Sparkles className="mr-2 h-4 w-4" />
                            Try again
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-11 rounded-lg border-blue-200/25 bg-slate-950/50 text-blue-50 hover:bg-slate-900 hover:text-white"
                            onClick={() => void handleSaveCaptureDraft()}
                            disabled={!hasInputCaptureDraftContent || isSaving}
                            data-testid="generation-recovery-save-action"
                        >
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save capture
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-11 rounded-lg border-blue-200/25 bg-slate-950/50 text-blue-50 hover:bg-slate-900 hover:text-white"
                            onClick={openManualEntry}
                            data-testid="generation-recovery-manual-action"
                        >
                            <FileText className="mr-2 h-4 w-4" />
                            Manual line entry
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-11 rounded-lg text-blue-50 hover:bg-blue-400/10 hover:text-white"
                            onClick={() => setGenerationIssue(null)}
                            data-testid="generation-recovery-dismiss-action"
                        >
                            <X className="mr-2 h-4 w-4" />
                            Keep editing
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    )
}
