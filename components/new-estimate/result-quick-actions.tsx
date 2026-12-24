"use client"

import type { Dispatch, SetStateAction, RefObject } from "react"
import { cn } from "@/lib/utils"
import { AlertTriangle, CheckCircle2, CreditCard, Download, Eye, FileText, Loader2, Mail, MessageSquare, PenTool, Save, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { EstimateDraft } from "@/lib/estimates/normalize"
import type { EstimateResumeIntent } from "@/lib/estimates/composer"

type ResultQuickActionsProps = {
    resultQuickActionsRef: RefObject<HTMLDivElement>
    hasClientDetails: boolean
    sendReadinessIssues: string[]
    sendReadinessStatusClassName: string
    sendReadinessStatusLabel: string
    sendReadinessHelper: string
    resultClientStatusClassName: string
    hasLineReviewIssues: boolean
    resultLineReadinessLabel: string
    resultDeliveryStatusClassName: string
    hasDeliveryContact: boolean
    resultPaymentStatusClassName: string
    hasAttachedPaymentLink: boolean
    scopeDetailScore: number
    handleReviewLineItems: (options?: { focusGate?: boolean }) => void
    resultLineReviewButtonShortLabel: string
    resultLineReviewButtonLabel: string
    handlePaymentLinkQuickAction: () => void
    isPreparingAuthRedirect: EstimateResumeIntent | null
    paymentQuickActionShortLabel: string
    paymentQuickActionLabel: string
    hasEmailDeliveryContact: boolean
    isTeamEstimateMode: boolean
    canEditTeamEstimate: boolean
    handleOpenEmailModal: () => void
    handleSave: () => Promise<void>
    isSaving: boolean
    teamEstimateLoading: boolean
    teamSessionMutating: boolean
    handleResultDeliveryContactQuickAction: () => void
    resultEmailActionShortLabel: string
    resultEmailActionLabel: string
    handleClientDetailsQuickAction: () => void
    handleOpenSmsModal: () => void
    handleOpenPreview: () => void
    handleDownloadPdf: () => Promise<void>
    isDownloadingPdf: boolean
    estimate: EstimateDraft
    setIsSignatureModalOpen: Dispatch<SetStateAction<boolean>>
}

export function ResultQuickActions({
    resultQuickActionsRef,
    hasClientDetails,
    sendReadinessIssues,
    sendReadinessStatusClassName,
    sendReadinessStatusLabel,
    sendReadinessHelper,
    resultClientStatusClassName,
    hasLineReviewIssues,
    resultLineReadinessLabel,
    resultDeliveryStatusClassName,
    hasDeliveryContact,
    resultPaymentStatusClassName,
    hasAttachedPaymentLink,
    scopeDetailScore,
    handleReviewLineItems,
    resultLineReviewButtonShortLabel,
    resultLineReviewButtonLabel,
    handlePaymentLinkQuickAction,
    isPreparingAuthRedirect,
    paymentQuickActionShortLabel,
    paymentQuickActionLabel,
    hasEmailDeliveryContact,
    isTeamEstimateMode,
    canEditTeamEstimate,
    handleOpenEmailModal,
    handleSave,
    isSaving,
    teamEstimateLoading,
    teamSessionMutating,
    handleResultDeliveryContactQuickAction,
    resultEmailActionShortLabel,
    resultEmailActionLabel,
    handleClientDetailsQuickAction,
    handleOpenSmsModal,
    handleOpenPreview,
    handleDownloadPdf,
    isDownloadingPdf,
    estimate,
    setIsSignatureModalOpen,
}: ResultQuickActionsProps) {
    return (
        <div
            ref={resultQuickActionsRef}
            className="field-card space-y-2.5 p-2.5 sm:space-y-3 sm:p-3"
            data-testid="result-quick-actions"
        >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Finalize</p>
                    <p className="mt-1 text-sm font-semibold leading-5 text-white">
                        {hasClientDetails
                            ? sendReadinessIssues.length === 0
                                ? "Review the essentials, then send the customer copy."
                                : "Clear the remaining send checks before delivery."
                            : "Add customer details, then send the quote."}
                    </p>
                    <div
                        className={cn(
                            "mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold",
                            sendReadinessStatusClassName
                        )}
                        data-testid="result-send-readiness-status"
                    >
                        {sendReadinessIssues.length === 0 ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="min-w-0 truncate">{sendReadinessStatusLabel}</span>
                    </div>
                    <p className="mt-1 hidden truncate text-xs text-slate-400 sm:block" data-testid="result-send-readiness-helper">
                        {sendReadinessHelper}
                    </p>
                </div>
                <div className="sr-only flex-wrap gap-1 text-[10px] font-semibold sm:not-sr-only sm:flex" data-testid="result-readiness-strip">
                    <span className={cn("rounded-md border px-1.5 py-0.5", resultClientStatusClassName)}>
                        {hasClientDetails ? "Client ready" : "Client needed"}
                    </span>
                    <span className={cn(
                        "rounded-md border px-1.5 py-0.5",
                        hasLineReviewIssues
                            ? "border-amber-300/25 bg-amber-400/10 text-amber-200"
                            : "border-blue-300/25 bg-blue-500/10 text-blue-200"
                    )}>
                        {resultLineReadinessLabel}
                    </span>
                    <span className={cn("rounded-md border px-1.5 py-0.5", resultDeliveryStatusClassName)}>
                        {hasDeliveryContact ? "Contact ready" : "Contact needed"}
                    </span>
                    <span className={cn("rounded-md border px-1.5 py-0.5", resultPaymentStatusClassName)}>
                        {hasAttachedPaymentLink ? "Payment ready" : "Payment optional"}
                    </span>
                    <span className={cn(
                        "rounded-md border px-1.5 py-0.5",
                        scopeDetailScore >= 3
                            ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-100"
                            : "border-amber-300/25 bg-amber-400/10 text-amber-100"
                    )}>
                        {scopeDetailScore >= 3 ? "Scope checked" : "Scope check"}
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2" data-testid="result-readiness-actions">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11 justify-center rounded-lg border-blue-300/30 bg-blue-500/10 px-2 text-xs font-semibold text-blue-100 hover:bg-blue-500/20 hover:text-white sm:justify-start sm:px-3"
                    onClick={() => handleReviewLineItems()}
                    data-testid="result-review-lines-button"
                >
                    <FileText className="mr-2 h-4 w-4" />
                    <span className="min-w-0 truncate sm:hidden">{resultLineReviewButtonShortLabel}</span>
                    <span className="hidden min-w-0 truncate sm:inline">{resultLineReviewButtonLabel}</span>
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11 justify-center rounded-lg border-emerald-300/25 bg-emerald-500/10 px-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/20 hover:text-white sm:justify-start sm:px-3"
                    onClick={handlePaymentLinkQuickAction}
                    disabled={Boolean(isPreparingAuthRedirect)}
                    data-testid="result-payment-link-button"
                >
                    {isPreparingAuthRedirect === "payment-link" ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <CreditCard className="mr-2 h-4 w-4" />
                    )}
                    <span className="min-w-0 truncate sm:hidden">{paymentQuickActionShortLabel}</span>
                    <span className="hidden min-w-0 truncate sm:inline">{paymentQuickActionLabel}</span>
                </Button>
            </div>
            <div className="grid grid-cols-2 gap-2" data-testid="result-primary-actions">
                {hasClientDetails && hasEmailDeliveryContact ? (
                    <>
                        {hasLineReviewIssues ? (
                            <Button
                                size="sm"
                                className="h-10 min-w-0 justify-center overflow-hidden rounded-lg px-2 text-sm font-semibold sm:h-11 sm:justify-start"
                                onClick={() => handleReviewLineItems({ focusGate: true })}
                                disabled={isTeamEstimateMode && !canEditTeamEstimate}
                                aria-label="Fix line items before sending"
                                data-testid="result-fix-lines-before-send-button"
                            >
                                <FileText className="mr-2 h-4 w-4 shrink-0" />
                                <span className="min-w-0 truncate">Fix lines</span>
                            </Button>
                        ) : (
                            <Button
                                size="sm"
                                className="h-10 min-w-0 justify-center overflow-hidden rounded-lg px-2 text-sm font-semibold sm:h-11 sm:justify-start"
                                onClick={handleOpenEmailModal}
                                disabled={isTeamEstimateMode && !canEditTeamEstimate}
                                aria-label="Send to Customer"
                                data-testid="result-quick-send-button"
                            >
                                <Mail className="mr-2 h-4 w-4 shrink-0" />
                                <span className="min-w-0 truncate sm:hidden">Email</span>
                                <span className="hidden min-w-0 truncate sm:inline">Send to Customer</span>
                            </Button>
                        )}
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-10 min-w-0 justify-center overflow-hidden rounded-lg border-blue-300/30 bg-blue-500/10 px-2 text-sm font-semibold text-blue-100 hover:bg-blue-500/20 hover:text-white sm:h-11 sm:justify-start"
                            onClick={handleSave}
                            disabled={isSaving || teamEstimateLoading || teamSessionMutating || !canEditTeamEstimate}
                            aria-label={isSaving ? "Saving estimate" : "Save Estimate"}
                            data-testid="result-quick-save-button"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
                                    <span className="min-w-0 truncate">Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Save className="mr-2 h-4 w-4 shrink-0" />
                                    <span className="min-w-0 truncate sm:hidden" data-testid="result-quick-save-label">Save</span>
                                    <span className="hidden min-w-0 truncate sm:inline">Save Estimate</span>
                                </>
                            )}
                            </Button>
                    </>
                ) : hasClientDetails ? (
                    <>
                        <Button
                            size="sm"
                            className="h-10 min-w-0 justify-center overflow-hidden rounded-lg px-2 text-sm font-semibold sm:h-11 sm:justify-start"
                            onClick={handleResultDeliveryContactQuickAction}
                            disabled={isTeamEstimateMode && !canEditTeamEstimate}
                            data-testid="result-add-contact-button"
                        >
                            <Mail className="mr-2 h-4 w-4 shrink-0" />
                            <span className="min-w-0 truncate sm:hidden">{resultEmailActionShortLabel}</span>
                            <span className="hidden min-w-0 truncate sm:inline">{resultEmailActionLabel}</span>
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-10 min-w-0 justify-center overflow-hidden rounded-lg border-blue-300/30 bg-blue-500/10 px-2 text-sm font-semibold text-blue-100 hover:bg-blue-500/20 hover:text-white sm:h-11 sm:justify-start"
                            onClick={handleSave}
                            disabled={isSaving || teamEstimateLoading || teamSessionMutating || !canEditTeamEstimate}
                            aria-label={isSaving ? "Saving estimate" : "Save Estimate"}
                            data-testid="result-quick-save-button"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
                                    <span className="min-w-0 truncate">Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Save className="mr-2 h-4 w-4 shrink-0" />
                                    <span className="min-w-0 truncate sm:hidden" data-testid="result-quick-save-label">Save</span>
                                    <span className="hidden min-w-0 truncate sm:inline">Save Estimate</span>
                                </>
                            )}
                        </Button>
                    </>
                ) : (
                    <>
                        <Button
                            size="sm"
                            className="h-10 min-w-0 justify-center overflow-hidden rounded-lg px-2 text-sm font-semibold sm:h-11"
                            onClick={handleSave}
                            disabled={isSaving || teamEstimateLoading || teamSessionMutating || !canEditTeamEstimate}
                            aria-label={isSaving ? "Saving estimate" : "Save Estimate"}
                            data-testid="result-quick-save-button"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save className="mr-2 h-4 w-4" />
                                    <span className="min-w-0 truncate sm:hidden" data-testid="result-quick-save-label">Save</span>
                                    <span className="hidden min-w-0 truncate sm:inline">Save Estimate</span>
                                </>
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-10 min-w-0 justify-center overflow-hidden rounded-lg border-blue-300/30 bg-blue-500/10 px-2 text-sm font-semibold text-blue-100 hover:bg-blue-500/20 hover:text-white sm:h-11"
                            onClick={handleClientDetailsQuickAction}
                            disabled={isTeamEstimateMode && !canEditTeamEstimate}
                            data-testid="result-client-details-button"
                        >
                            <Users className="mr-2 h-4 w-4" />
                            Add customer
                        </Button>
                    </>
                )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="result-secondary-actions">
                <Button
                    variant="outline"
                    size="sm"
                    className="h-11 min-w-0 justify-start overflow-hidden rounded-lg border-white/10 bg-slate-950/70 px-3 text-sm text-white hover:bg-slate-900"
                    onClick={handleOpenSmsModal}
                    disabled={isTeamEstimateMode && !canEditTeamEstimate}
                    aria-label="Send via SMS"
                    title="Send via SMS"
                    data-testid="result-quick-sms-button"
                >
                    <MessageSquare className="mr-2 h-4 w-4 shrink-0" />
                    <span className="min-w-0 truncate sm:hidden" data-testid="result-quick-sms-label">Text</span>
                    <span className="hidden min-w-0 truncate sm:inline">Text quote</span>
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    className="h-11 min-w-0 justify-start overflow-hidden rounded-lg border-white/10 bg-slate-950/70 px-3 text-sm text-white hover:bg-slate-900"
                    onClick={handleOpenPreview}
                    aria-label="Preview"
                    title="Preview"
                    data-testid="result-quick-preview-button"
                >
                    <Eye className="mr-2 h-4 w-4 shrink-0" />
                    <span className="min-w-0 truncate sm:hidden" data-testid="result-quick-preview-label">View</span>
                    <span className="hidden min-w-0 truncate sm:inline">Preview</span>
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    className="h-11 min-w-0 justify-start overflow-hidden rounded-lg border-white/10 bg-slate-950/70 px-3 text-sm text-white hover:bg-slate-900"
                    onClick={handleDownloadPdf}
                    disabled={isDownloadingPdf}
                    aria-label={isDownloadingPdf ? "Creating PDF" : "Download PDF"}
                    title={isDownloadingPdf ? "Creating PDF" : "Download PDF"}
                    data-testid="result-quick-pdf-button"
                >
                    {isDownloadingPdf ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
                            <span className="min-w-0 truncate" data-testid="result-quick-pdf-label">PDF</span>
                        </>
                    ) : (
                        <>
                            <Download className="mr-2 h-4 w-4 shrink-0" />
                            <span className="min-w-0 truncate sm:hidden" data-testid="result-quick-pdf-label">PDF</span>
                            <span className="hidden min-w-0 truncate sm:inline">Download</span>
                        </>
                    )}
                </Button>
                <Button
                    variant={estimate.clientSignature ? "default" : "outline"}
                    size="sm"
                    className={cn(
                        "h-11 min-w-0 justify-start overflow-hidden rounded-lg px-3 text-sm hover:text-white",
                        estimate.clientSignature
                            ? "border-emerald-300/25 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/20"
                            : "border-white/10 bg-slate-950/70 text-white hover:bg-slate-900"
                    )}
                    onClick={() => setIsSignatureModalOpen(true)}
                    aria-label={estimate.clientSignature ? "Signature Added" : "Sign & Accept"}
                    title={estimate.clientSignature ? "Signature Added" : "Sign & Accept"}
                    data-testid="result-quick-sign-button"
                >
                    <PenTool className="mr-2 h-4 w-4 shrink-0" />
                    <span className="min-w-0 truncate" data-testid="result-quick-sign-label">
                        {estimate.clientSignature ? "Signed" : "Sign"}
                    </span>
                </Button>
            </div>
        </div>
    )
}
