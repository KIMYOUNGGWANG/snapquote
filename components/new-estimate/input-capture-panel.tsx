"use client"

import type { Dispatch, SetStateAction, RefObject, ChangeEvent, ReactNode } from "react"
import NextLink from "next/link"
import Image from "next/image"
import { cn } from "@/lib/utils"
import { ArrowRight, Camera, FileText, MapPin, Mic, PenTool, SlidersHorizontal, Sparkles, Users, X } from "lucide-react"
import { AudioRecorder } from "@/components/audio-recorder"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { type CaptureIntent, type CustomerRevisionContext, type ProjectType, SOURCE_LANGUAGE_EXAMPLES, SOURCE_LANGUAGE_OPTIONS, type ScopeGuidancePrompt, type SourceLanguage } from "@/lib/estimates/composer"

type InputCapturePanelProps = {
    captureCopy: { eyebrow: string; title: string; description: string; status: string }
    isOffline: boolean
    handleVoiceCaptureClick: () => void
    activeCaptureIntent: CaptureIntent
    handlePhotoCaptureClick: () => void
    fileInputRef: RefObject<HTMLInputElement>
    handleImageSelect: (e: ChangeEvent<HTMLInputElement>) => void
    handleTypeCaptureClick: () => void
    handleLoadDemoQuote: () => void
    clientInputContextCard: ReactNode
    setCaptureIntent: Dispatch<SetStateAction<CaptureIntent | null>>
    handleAudioCaptured: (blob: Blob) => Promise<void>
    setAudioBlob: Dispatch<SetStateAction<Blob | null>>
    notesTextareaRef: RefObject<HTMLTextAreaElement>
    transcribedText: string
    setTranscribedText: Dispatch<SetStateAction<string>>
    hasClientContext: boolean
    canGenerateEstimate: boolean
    scopeDetailQuickHelper: string
    handleGenerateEstimate: () => Promise<void>
    scopeGuidancePrompts: ScopeGuidancePrompt[]
    handleAddScopeGuidancePrompt: (prompt: ScopeGuidancePrompt) => void
    setIsInputClientDetailsOpen: Dispatch<SetStateAction<boolean>>
    isInputClientDetailsOpen: boolean
    openClientLoadDialog: () => Promise<void>
    trimmedClientName: string
    clientAddress: string
    shouldShowInputClientDetailsFields: boolean
    clientName: string
    setClientName: Dispatch<SetStateAction<string>>
    setClientEmail: Dispatch<SetStateAction<string>>
    setClientPhone: Dispatch<SetStateAction<string>>
    revisionContext: CustomerRevisionContext | null
    setClientNotes: Dispatch<SetStateAction<string>>
    setIsClientContactEditorOpen: Dispatch<SetStateAction<boolean>>
    setIsResultContactEditorOpen: Dispatch<SetStateAction<boolean>>
    setIsResultClientDetailsOpen: Dispatch<SetStateAction<boolean>>
    setClientAddress: Dispatch<SetStateAction<string>>
    sourceLanguage: SourceLanguage
    projectType: ProjectType
    setSourceLanguage: Dispatch<SetStateAction<SourceLanguage>>
    setProjectType: Dispatch<SetStateAction<ProjectType>>
    previewUrls: string[]
    handleRemoveImage: (index: number) => void
}

export function InputCapturePanel({
    captureCopy,
    isOffline,
    handleVoiceCaptureClick,
    activeCaptureIntent,
    handlePhotoCaptureClick,
    fileInputRef,
    handleImageSelect,
    handleTypeCaptureClick,
    handleLoadDemoQuote,
    clientInputContextCard,
    setCaptureIntent,
    handleAudioCaptured,
    setAudioBlob,
    notesTextareaRef,
    transcribedText,
    setTranscribedText,
    hasClientContext,
    canGenerateEstimate,
    scopeDetailQuickHelper,
    handleGenerateEstimate,
    scopeGuidancePrompts,
    handleAddScopeGuidancePrompt,
    setIsInputClientDetailsOpen,
    isInputClientDetailsOpen,
    openClientLoadDialog,
    trimmedClientName,
    clientAddress,
    shouldShowInputClientDetailsFields,
    clientName,
    setClientName,
    setClientEmail,
    setClientPhone,
    revisionContext,
    setClientNotes,
    setIsClientContactEditorOpen,
    setIsResultContactEditorOpen,
    setIsResultClientDetailsOpen,
    setClientAddress,
    sourceLanguage,
    projectType,
    setSourceLanguage,
    setProjectType,
    previewUrls,
    handleRemoveImage,
}: InputCapturePanelProps) {
    return (
        <section className="field-panel overflow-hidden" data-testid="input-capture-panel">
            <div className="border-b border-white/10 px-4 py-3 sm:py-4">
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{captureCopy.eyebrow}</p>
                        <h2 className="mt-1 text-xl font-semibold leading-tight text-white sm:text-2xl">{captureCopy.title}</h2>
                    </div>
                    <span className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${isOffline ? "border-amber-300/30 bg-amber-400/10 text-amber-200" : "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"}`}>
                        {isOffline ? "Offline" : "Online"}
                    </span>
                </div>
                <p className="mt-2 text-sm leading-5 text-slate-300 sm:leading-6">
                    {captureCopy.description}
                </p>
                <span className="sr-only" data-testid="capture-intent-status">
                    {captureCopy.status}
                </span>
            </div>

            <div className="space-y-2.5 p-3 sm:space-y-4 sm:p-4">
                <div className="grid grid-cols-4 gap-2" data-testid="capture-switcher">
                    <button
                        type="button"
                        onClick={handleVoiceCaptureClick}
                        aria-pressed={activeCaptureIntent === "voice"}
                        className={cn(
                            "field-action min-h-11 gap-1 py-2 text-[11px] sm:min-h-12",
                            activeCaptureIntent === "voice" && "field-action-primary"
                        )}
                        data-testid="voice-capture-action"
                    >
                        <Mic className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                        <span>Voice</span>
                    </button>
                    <button
                        type="button"
                        onClick={handlePhotoCaptureClick}
                        aria-pressed={activeCaptureIntent === "photos"}
                        className={cn(
                            "field-action min-h-11 gap-1 py-2 text-[11px] sm:min-h-12",
                            activeCaptureIntent === "photos" && "field-action-primary"
                        )}
                        data-testid="photo-capture-action"
                    >
                        <Camera className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                        <span>Photos</span>
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            ref={fileInputRef}
                            onChange={handleImageSelect}
                            suppressHydrationWarning
                        />
                    </button>
                    <button
                        type="button"
                        onClick={handleTypeCaptureClick}
                        aria-pressed={activeCaptureIntent === "type"}
                        className={cn(
                            "field-action min-h-11 gap-1 py-2 text-[11px] sm:min-h-12",
                            activeCaptureIntent === "type" && "field-action-primary"
                        )}
                        data-testid="type-capture-action"
                    >
                        <FileText className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                        <span>Type</span>
                    </button>
                    <NextLink
                        href="/new-estimate?tutorial=1"
                        className="field-action min-h-11 gap-1 py-2 text-[11px] sm:min-h-12"
                        data-testid="load-demo-quote-button"
                        onClick={(event) => {
                            event.preventDefault()
                            handleLoadDemoQuote()
                        }}
                    >
                        <Sparkles className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                        <span>Demo</span>
                    </NextLink>
                </div>

                {clientInputContextCard}

                {activeCaptureIntent === "voice" ? (
                    <AudioRecorder
                        className="rounded-lg ring-2 ring-blue-400/40 ring-offset-2 ring-offset-slate-950"
                        onAudioCaptured={(audioBlob) => {
                            setCaptureIntent("voice")
                            handleAudioCaptured(audioBlob)
                        }}
                        onAudioRemoved={() => setAudioBlob(null)}
                    />
                ) : null}

                <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                        Rough job notes
                    </label>
                    <Textarea
                        ref={notesTextareaRef}
                        value={transcribedText}
                        onChange={(event) => setTranscribedText(event.target.value)}
                        className="min-h-[96px] rounded-lg border-white/10 bg-slate-950/75 text-base text-white placeholder:text-slate-500 focus-visible:ring-blue-500 sm:min-h-[112px]"
                        placeholder="Example: replace angle stop under sink, fix P-trap leak, test water pressure, include cleanup..."
                        data-testid="job-description-input"
                    />
                    {!hasClientContext && (activeCaptureIntent === "type" || canGenerateEstimate) ? (
                        <div
                            className={cn(
                                "flex items-center justify-between gap-3 rounded-lg border p-2.5",
                                canGenerateEstimate
                                    ? "border-blue-300/25 bg-blue-500/10"
                                    : "border-white/10 bg-slate-950/60"
                            )}
                            data-testid={canGenerateEstimate ? "quick-generate-ready-state" : "quick-generate-empty-state"}
                        >
                            {canGenerateEstimate ? (
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-blue-100">Scope ready</p>
                                    <p className="truncate text-[11px] text-slate-400" data-testid="quick-generate-scope-helper">{scopeDetailQuickHelper}</p>
                                </div>
                            ) : (
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-200">Add rough scope</p>
                                    <p className="truncate text-[11px] text-slate-500">Type a few job notes first.</p>
                                </div>
                            )}
                            {canGenerateEstimate ? (
                                <Button
                                    type="button"
                                    size="sm"
                                    className="h-10 shrink-0 rounded-lg px-3 text-sm font-semibold"
                                    onClick={handleGenerateEstimate}
                                    data-testid="quick-generate-button"
                                >
                                    Generate
                                    <ArrowRight className="ml-1.5 h-4 w-4" />
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    size="sm"
                                    className="h-10 shrink-0 rounded-lg px-3 text-sm font-semibold"
                                    disabled
                                    data-testid="quick-generate-disabled-button"
                                >
                                    Generate
                                </Button>
                            )}
                        </div>
                    ) : null}
                    {scopeGuidancePrompts.length > 0 ? (
                        <div className="rounded-lg border border-amber-300/20 bg-amber-500/10 p-3" data-testid="scope-guidance-card">
                            <div className="flex items-start gap-2">
                                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-100" />
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-amber-50">Sharpen AI draft</p>
                                    <p className="mt-1 text-[11px] leading-4 text-slate-300" data-testid="scope-guidance-summary">
                                        Add the missing detail now while you are still looking at the job.
                                    </p>
                                </div>
                            </div>
                            <div className="mt-2 grid gap-2">
                                {scopeGuidancePrompts.map((prompt) => (
                                    <button
                                        key={prompt.id}
                                        type="button"
                                        className="min-h-11 rounded-lg border border-white/10 bg-slate-950/55 px-3 py-2 text-left transition hover:border-amber-200/30 hover:bg-amber-400/10"
                                        onClick={() => handleAddScopeGuidancePrompt(prompt)}
                                        data-testid={`scope-guidance-prompt-${prompt.id}`}
                                    >
                                        <span className="flex items-center justify-between gap-3">
                                            <span className="min-w-0">
                                                <span className="block text-xs font-semibold text-white">{prompt.title}</span>
                                                <span className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-slate-400">{prompt.helper}</span>
                                            </span>
                                            <span className="shrink-0 rounded-md bg-amber-300/10 px-2 py-1 text-[10px] font-semibold text-amber-100">
                                                {prompt.label}
                                            </span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>

                <div className="space-y-2" data-testid="input-client-details-section">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Client</span>
                        <div className="flex items-center gap-1.5">
                            {hasClientContext ? (
                                <button
                                    type="button"
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
                                    onClick={() => setIsInputClientDetailsOpen((isOpen) => !isOpen)}
                                    data-testid="input-edit-client-details-button"
                                >
                                    <PenTool className="h-4 w-4" />
                                    <span>{isInputClientDetailsOpen ? "Hide details" : "Edit details"}</span>
                                </button>
                            ) : null}
                            {!hasClientContext ? (
                                <button
                                    type="button"
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
                                    onClick={() => setIsInputClientDetailsOpen((isOpen) => !isOpen)}
                                    data-testid="input-add-client-details-button"
                                >
                                    <PenTool className="h-4 w-4" />
                                    <span>{isInputClientDetailsOpen ? "Hide" : "Add"}</span>
                                </button>
                            ) : null}
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-11 min-h-11 rounded-lg px-3 text-xs text-blue-300 hover:bg-blue-500/10"
                                onClick={openClientLoadDialog}
                                data-testid="input-load-client-button"
                            >
                                <Users className="mr-1 h-4 w-4" />
                                {hasClientContext ? "Change" : "Load"}
                            </Button>
                        </div>
                    </div>
                    {!hasClientContext && !isInputClientDetailsOpen ? (
                        <button
                            type="button"
                                className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-left transition hover:border-blue-300/25 hover:bg-blue-500/10"
                            onClick={() => setIsInputClientDetailsOpen(true)}
                            data-testid="input-client-details-collapsed"
                        >
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold text-white">Customer later</span>
                                <span className="block truncate text-xs leading-4 text-slate-400" data-testid="input-client-details-collapsed-description">
                                    Add details before sending.
                                </span>
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-blue-200" />
                        </button>
                    ) : null}
                    {hasClientContext && !isInputClientDetailsOpen ? (
                        <div
                            className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-300"
                            data-testid="input-client-details-summary"
                        >
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                            <div className="min-w-0">
                                <p className="truncate font-semibold text-white">{trimmedClientName}</p>
                                <p className="truncate text-slate-400">
                                    {clientAddress.trim() || "No job address yet"}
                                </p>
                            </div>
                        </div>
                    ) : null}
                    {shouldShowInputClientDetailsFields ? (
                        <div className="grid gap-2 sm:grid-cols-2" data-testid="input-client-details-fields">
                            <Input
                                value={clientName}
                                onChange={(event) => {
                                    setIsInputClientDetailsOpen(true)
                                    setClientName(event.target.value)
                                    setClientEmail("")
                                    setClientPhone("")
                                    if (!revisionContext) setClientNotes("")
                                    setIsClientContactEditorOpen(false)
                                    setIsResultContactEditorOpen(false)
                                    setIsResultClientDetailsOpen(false)
                                }}
                                placeholder="Client name"
                                className="rounded-lg border-white/10 bg-slate-950/75 text-white placeholder:text-slate-500"
                            />
                            <Input
                                value={clientAddress}
                                onChange={(event) => setClientAddress(event.target.value)}
                                placeholder="Job address"
                                className="rounded-lg border-white/10 bg-slate-950/75 text-white placeholder:text-slate-500"
                            />
                        </div>
                    ) : null}
                </div>

                <details
                    className="!mt-48 rounded-lg border border-white/10 bg-slate-950/60 px-3 sm:!mt-0"
                    data-testid="input-capture-settings"
                >
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-200 [&::-webkit-details-marker]:hidden" data-testid="input-capture-settings-summary">
                        <span className="inline-flex min-w-0 items-center gap-2">
                            <SlidersHorizontal className="h-4 w-4 shrink-0 text-blue-200" />
                            <span>Capture settings</span>
                        </span>
                        <span className="shrink-0 text-xs font-medium text-slate-500">
                            {SOURCE_LANGUAGE_OPTIONS.find((option) => option.value === sourceLanguage)?.label.replace(" Beta", "") || "Auto"} · {projectType === "residential" ? "Residential" : "Commercial"}
                        </span>
                    </summary>
                    <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-950/80 p-1">
                            {SOURCE_LANGUAGE_OPTIONS.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => setSourceLanguage(option.value)}
                                    className={`min-h-11 rounded-md px-2 text-xs font-semibold transition-colors ${
                                        sourceLanguage === option.value
                                            ? "bg-blue-600 text-white"
                                            : "text-slate-400 hover:bg-white/5 hover:text-white"
                                    }`}
                                    title={option.hint}
                                >
                                    {option.label.replace(" Beta", "")}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setProjectType("residential")}
                                className={`min-h-11 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                                    projectType === "residential"
                                        ? "border-blue-400/40 bg-blue-600/20 text-white"
                                        : "border-white/10 bg-slate-950/60 text-slate-400"
                                }`}
                            >
                                Residential
                            </button>
                            <button
                                type="button"
                                onClick={() => setProjectType("commercial")}
                                className={`min-h-11 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                                    projectType === "commercial"
                                        ? "border-blue-400/40 bg-blue-600/20 text-white"
                                        : "border-white/10 bg-slate-950/60 text-slate-400"
                                }`}
                            >
                                Commercial
                            </button>
                        </div>

                        <p className="text-xs leading-5 text-slate-400">
                            Try: {SOURCE_LANGUAGE_EXAMPLES[sourceLanguage]}
                        </p>
                    </div>
                </details>

                {previewUrls.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                        {previewUrls.map((url, index) => (
                            <div key={url} className="relative aspect-square">
                                <Image
                                    src={url}
                                    alt={`Site photo ${index + 1}`}
                                    fill
                                    className="rounded-lg object-cover"
                                />
                                <Button
                                    variant="destructive"
                                    size="icon"
                                    className="absolute right-1 top-1 rounded-lg border border-white/20 bg-red-600/90 text-white shadow-lg hover:bg-red-500"
                                    onClick={(event) => {
                                        event.stopPropagation()
                                        handleRemoveImage(index)
                                    }}
                                    aria-label={`Remove site photo ${index + 1}`}
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
