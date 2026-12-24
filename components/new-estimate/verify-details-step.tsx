"use client"

import type { Dispatch, SetStateAction, RefObject } from "react"
import Image from "next/image"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ArrowRight } from "lucide-react"
import type { GenerateWorkflow, ScopeGuidancePrompt, SourceLanguage, Step } from "@/lib/estimates/composer"

type VerifyDetailsStepProps = {
    sourceLanguage: SourceLanguage
    notesTextareaRef: RefObject<HTMLTextAreaElement>
    transcribedText: string
    setTranscribedText: Dispatch<SetStateAction<string>>
    scopeDetailScore: number
    scopeDetailStatusClassName: string
    scopeDetailStatusLabel: string
    scopeDetailMessage: string
    scopeGuidancePrompts: ScopeGuidancePrompt[]
    handleAddScopeGuidancePrompt: (prompt: ScopeGuidancePrompt) => void
    previewUrls: string[]
    generateWorkflow: GenerateWorkflow
    photoContext: string
    setPhotoContext: Dispatch<SetStateAction<string>>
    handleGenerateEstimate: () => Promise<void>
    images: File[]
    setStep: Dispatch<SetStateAction<Step>>
}

export function VerifyDetailsStep({
    sourceLanguage,
    notesTextareaRef,
    transcribedText,
    setTranscribedText,
    scopeDetailScore,
    scopeDetailStatusClassName,
    scopeDetailStatusLabel,
    scopeDetailMessage,
    scopeGuidancePrompts,
    handleAddScopeGuidancePrompt,
    previewUrls,
    generateWorkflow,
    photoContext,
    setPhotoContext,
    handleGenerateEstimate,
    images,
    setStep,
}: VerifyDetailsStepProps) {
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-200">Job Description</label>
                    <span className="text-xs text-slate-400">
                        {sourceLanguage === "es" ? "Spanish beta to English" : sourceLanguage === "ko" ? "Korean to English" : "Edit if needed"}
                    </span>
                </div>
                <Textarea
                    ref={notesTextareaRef}
                    value={transcribedText}
                    onChange={(e) => setTranscribedText(e.target.value)}
                    className="min-h-[150px] text-lg p-4 leading-relaxed"
                    placeholder="Describe the job here..."
                    data-testid="job-description-input"
                />
            </div>

            <div className="rounded-lg border border-blue-300/20 bg-blue-500/10 p-3" data-testid="verify-scope-readiness-card">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-100/80">Scope quality</p>
                        <p className="mt-1 text-sm font-semibold leading-5 text-white">
                            {scopeDetailScore >= 3 ? "Ready to draft." : "Add one more detail before generating."}
                        </p>
                    </div>
                    <span
                        className={cn(
                            "shrink-0 rounded-lg border border-white/10 bg-slate-950/55 px-2 py-1 text-[11px] font-semibold",
                            scopeDetailStatusClassName
                        )}
                        data-testid="verify-scope-detail-status"
                    >
                        {scopeDetailStatusLabel}
                    </span>
                </div>
                <p className="mt-3 rounded-lg border border-blue-300/15 bg-slate-950/45 px-2.5 py-2 text-xs leading-5 text-slate-300" data-testid="verify-scope-next-detail">
                    {scopeDetailMessage}
                </p>
                {scopeGuidancePrompts.length > 0 ? (
                    <div className="mt-3 grid gap-2" data-testid="verify-scope-guidance-card">
                        {scopeGuidancePrompts.map((prompt) => (
                            <button
                                key={prompt.id}
                                type="button"
                                className="min-h-11 rounded-lg border border-white/10 bg-slate-950/55 px-3 py-2 text-left transition hover:border-blue-300/25 hover:bg-blue-500/10"
                                onClick={() => handleAddScopeGuidancePrompt(prompt)}
                                data-testid={`verify-scope-guidance-prompt-${prompt.id}`}
                            >
                                <span className="flex items-center justify-between gap-3">
                                    <span className="min-w-0">
                                        <span className="block text-xs font-semibold text-white">{prompt.title}</span>
                                        <span className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-slate-400">{prompt.helper}</span>
                                    </span>
                                    <span className="shrink-0 rounded-md bg-blue-300/10 px-2 py-1 text-[10px] font-semibold text-blue-100">
                                        {prompt.label}
                                    </span>
                                </span>
                            </button>
                        ))}
                    </div>
                ) : null}
            </div>

            {previewUrls.length > 0 && (
                <div className="space-y-2">
                    <label className="text-sm font-medium">Attached Photos ({previewUrls.length})</label>
                    <div className="flex gap-2 overflow-x-auto pb-2">
                        {previewUrls.map((url, index) => (
                            <div key={index} className="relative h-16 w-16 flex-shrink-0">
                                <Image src={url} alt="" fill className="object-cover rounded-md" />
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {generateWorkflow === "photo_estimate" ? (
                <div className="field-card space-y-3 p-4">
                    <div className="space-y-1">
                        <p className="text-sm font-semibold text-white">Photo Estimate review</p>
                        <p className="text-xs leading-5 text-slate-400">
                            AI will return visible observations, suggested scope bullets, and likely materials. Hidden conditions should still be verified before sending.
                        </p>
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-medium text-slate-400">Extra context for the photos</label>
                        <Textarea
                            value={photoContext}
                            onChange={(e) => setPhotoContext(e.target.value)}
                            className="min-h-[88px] border-white/10 bg-slate-950/70 text-white placeholder:text-slate-500"
                            placeholder="Add room, finish level, trade, or customer expectations before generating"
                            data-testid="photo-context-input"
                        />
                    </div>
                </div>
            ) : null}

            <Button
                size="lg"
                className="w-full h-14 text-lg font-semibold"
                onClick={handleGenerateEstimate}
                disabled={!transcribedText.trim() && images.length === 0}
                data-testid="generate-estimate-button"
            >
                Generate Estimate
                <ArrowRight className="ml-2 h-5 w-5" />
            </Button>

            <Button
                variant="ghost"
                className="w-full"
                onClick={() => setStep("input")}
            >
                Back to Recording
            </Button>
        </div>
    )
}
