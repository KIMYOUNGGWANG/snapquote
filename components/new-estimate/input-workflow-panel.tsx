"use client"

import type { Dispatch, SetStateAction } from "react"
import { cn } from "@/lib/utils"
import { ArrowRight, ClipboardList, FileText, Loader2, Mail, Save, SlidersHorizontal, Users } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import type { GenerateWorkflow } from "@/lib/estimates/composer"

type InputWorkflowPanelProps = {
    canGenerateEstimate: boolean
    scopeReadinessLabel: string
    scopeDetailStatusClassName: string
    scopeDetailStatusLabel: string
    scopeDetailMessage: string
    hasClientContext: boolean
    clientReadinessLabel: string
    hasDeliveryContact: boolean
    deliveryReadinessLabel: string
    handleSelectGenerateWorkflow: (nextWorkflow: GenerateWorkflow) => void
    generateWorkflow: GenerateWorkflow
    hasPhotoEstimateAccess: boolean
    photoContext: string
    setPhotoContext: Dispatch<SetStateAction<string>>
    openManualEntry: () => void
    shouldShowInlineClientGenerate: boolean
    handleGenerateEstimate: () => Promise<void>
    generateCtaLabel: string
    handleSaveCaptureDraft: () => Promise<void>
    hasInputCaptureDraftContent: boolean
    isSaving: boolean
}

export function InputWorkflowPanel({
    canGenerateEstimate,
    scopeReadinessLabel,
    scopeDetailStatusClassName,
    scopeDetailStatusLabel,
    scopeDetailMessage,
    hasClientContext,
    clientReadinessLabel,
    hasDeliveryContact,
    deliveryReadinessLabel,
    handleSelectGenerateWorkflow,
    generateWorkflow,
    hasPhotoEstimateAccess,
    photoContext,
    setPhotoContext,
    openManualEntry,
    shouldShowInlineClientGenerate,
    handleGenerateEstimate,
    generateCtaLabel,
    handleSaveCaptureDraft,
    hasInputCaptureDraftContent,
    isSaving,
}: InputWorkflowPanelProps) {
    return (
        <section className="field-panel p-4 md:sticky md:top-4" data-testid="input-workflow-panel">
            <div className="mb-3 rounded-lg border border-blue-300/20 bg-blue-500/10 p-3" data-testid="input-readiness-card">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-100/80">Job readiness</p>
                        <p className="mt-1 text-sm font-semibold leading-5 text-white">
                            {canGenerateEstimate ? "Ready to draft a quote." : "Capture the scope first."}
                        </p>
                    </div>
                    <span
                        className={cn(
                            "shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold",
                            canGenerateEstimate
                                ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
                                : "border-amber-300/25 bg-amber-400/10 text-amber-200"
                        )}
                        data-testid="input-readiness-scope-status"
                    >
                        {scopeReadinessLabel}
                    </span>
                </div>
                <div className="mt-3 grid gap-2 text-xs font-semibold">
                    <div className="flex min-h-9 items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/55 px-2.5">
                        <span className="inline-flex min-w-0 items-center gap-2 text-slate-400">
                            <ClipboardList className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                            Scope
                        </span>
                        <span className={cn("truncate", canGenerateEstimate ? "text-emerald-200" : "text-amber-200")}>
                            {scopeReadinessLabel}
                        </span>
                    </div>
                    <div className="flex min-h-9 items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/55 px-2.5">
                        <span className="inline-flex min-w-0 items-center gap-2 text-slate-400">
                            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                            Details
                        </span>
                        <span className={cn("truncate", scopeDetailStatusClassName)} data-testid="input-scope-detail-status">
                            {scopeDetailStatusLabel}
                        </span>
                    </div>
                    <p className="rounded-lg border border-blue-300/15 bg-slate-950/45 px-2.5 py-2 text-xs leading-5 text-slate-300" data-testid="input-scope-next-detail">
                        {scopeDetailMessage}
                    </p>
                    <div className="flex min-h-9 items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/55 px-2.5">
                        <span className="inline-flex min-w-0 items-center gap-2 text-slate-400">
                            <Users className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                            Client
                        </span>
                        <span className={cn("truncate", hasClientContext ? "text-emerald-200" : "text-slate-300")} data-testid="input-readiness-client-status">
                            {clientReadinessLabel}
                        </span>
                    </div>
                    <div className="flex min-h-9 items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/55 px-2.5">
                        <span className="inline-flex min-w-0 items-center gap-2 text-slate-400">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                            Delivery
                        </span>
                        <span className={cn("truncate", hasDeliveryContact ? "text-emerald-200" : "text-slate-300")} data-testid="input-readiness-delivery-status">
                            {deliveryReadinessLabel}
                        </span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    onClick={() => handleSelectGenerateWorkflow("standard")}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                        generateWorkflow === "standard"
                            ? "border-blue-400/40 bg-blue-600/20"
                            : "border-white/10 bg-slate-950/60 hover:bg-slate-900"
                    }`}
                >
                    <p className="text-sm font-semibold text-white">Standard Draft</p>
                    <p className="mt-1 text-xs leading-4 text-slate-400">Voice, text, and photos into a quote.</p>
                </button>
                <button
                    type="button"
                    onClick={() => handleSelectGenerateWorkflow("photo_estimate")}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                        generateWorkflow === "photo_estimate"
                            ? "border-blue-400/40 bg-blue-600/20"
                            : "border-white/10 bg-slate-950/60 hover:bg-slate-900"
                    }`}
                >
                    <p className="text-sm font-semibold text-white">Photo Estimate</p>
                    <p className="mt-1 text-xs leading-4 text-slate-400">{hasPhotoEstimateAccess ? "Analyze visible conditions." : "Pro feature."}</p>
                </button>
            </div>

            {generateWorkflow === "photo_estimate" ? (
                <div className="mt-3 space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Photo context</label>
                    <Textarea
                        value={photoContext}
                        onChange={(event) => setPhotoContext(event.target.value)}
                        className="min-h-[88px] rounded-lg border-white/10 bg-slate-950/75 text-white placeholder:text-slate-500"
                        placeholder="Room, finish level, access issues, customer expectations..."
                        data-testid="photo-context-input"
                    />
                </div>
             ) : null}

             <button
                 type="button"
                 className="mt-3 flex w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/55 px-3 py-2.5 text-left text-sm text-slate-300 transition hover:border-blue-300/25 hover:bg-blue-500/10 hover:text-white"
                 onClick={openManualEntry}
                 data-testid="skip-to-manual-entry"
             >
                 <span className="min-w-0">
                     <span className="block font-semibold">Manual line entry</span>
                     <span className="block truncate text-xs text-slate-500">Build the quote yourself from line items.</span>
                 </span>
                 <FileText className="h-4 w-4 shrink-0 text-blue-200" />
             </button>

             {!shouldShowInlineClientGenerate ? (
                 <div className="mt-4 space-y-2">
                     <Button
                         size="lg"
                         className="h-12 w-full min-w-0 rounded-lg px-4 text-base font-semibold"
                         onClick={handleGenerateEstimate}
                         disabled={!canGenerateEstimate}
                         data-testid="generate-estimate-button"
                     >
                         <span className="min-w-0 truncate">{canGenerateEstimate ? generateCtaLabel : "Add scope first"}</span>
                         <ArrowRight className="ml-2 h-5 w-5 shrink-0" />
                     </Button>
                     {!canGenerateEstimate ? (
                         <p className="text-center text-xs leading-5 text-slate-500">
                             Add rough notes, record voice, or attach photos to generate.
                         </p>
                     ) : null}
                 </div>
             ) : null}

             <Button
                 type="button"
                 variant="outline"
                 className="mt-3 h-11 w-full justify-between rounded-lg border-white/10 bg-slate-950/55 px-3 text-sm font-semibold text-slate-200 hover:border-blue-300/25 hover:bg-blue-500/10 hover:text-white"
                 onClick={handleSaveCaptureDraft}
                 disabled={!hasInputCaptureDraftContent || isSaving}
                 data-testid="input-save-capture-draft-button"
             >
                 <span className="inline-flex min-w-0 items-center gap-2">
                     {isSaving ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Save className="h-4 w-4 shrink-0" />}
                     <span className="truncate">{isSaving ? "Saving capture" : "Save capture"}</span>
                 </span>
                 <ArrowRight className="h-4 w-4 shrink-0 text-blue-200" />
             </Button>

         </section>
    )
}
