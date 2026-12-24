"use client"

import type { Dispatch, SetStateAction } from "react"
import { AlertTriangle, CheckCircle2, CreditCard, Download, Eye, FileText, Link as LinkIcon, Loader2, LogIn, RefreshCw, Share2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import type { BillingSubscriptionStatusResponse } from "@/lib/pricing"
import type { EstimateResumeIntent, PdfDeliveryIssue } from "@/lib/estimates/composer"

type HandoffActionsCardProps = {
    handoffHelper: string
    handoffStatusClassName: string
    hasHandoffScopeAssumptions: boolean
    handoffStatusLabel: string
    handoffPaymentStatusClassName: string
    handoffPaymentStatusLabel: string
    subscription: BillingSubscriptionStatusResponse | null
    referralHandoffStatusLabel: string
    pdfDeliveryIssue: PdfDeliveryIssue | null
    handleShare: () => Promise<void>
    isSharing: boolean
    handleDownloadPdf: () => Promise<void>
    isDownloadingPdf: boolean
    handleOpenPreview: () => void
    setPdfDeliveryIssue: Dispatch<SetStateAction<PdfDeliveryIssue | null>>
    handleReferralSignIn: () => void
    isPreparingAuthRedirect: EstimateResumeIntent | null
    sharePdfHelper: string
    handleCopyReferralLink: () => Promise<void>
    isCopyingReferral: boolean
    referralButtonHelper: string
}

export function HandoffActionsCard({
    handoffHelper,
    handoffStatusClassName,
    hasHandoffScopeAssumptions,
    handoffStatusLabel,
    handoffPaymentStatusClassName,
    handoffPaymentStatusLabel,
    subscription,
    referralHandoffStatusLabel,
    pdfDeliveryIssue,
    handleShare,
    isSharing,
    handleDownloadPdf,
    isDownloadingPdf,
    handleOpenPreview,
    setPdfDeliveryIssue,
    handleReferralSignIn,
    isPreparingAuthRedirect,
    sharePdfHelper,
    handleCopyReferralLink,
    isCopyingReferral,
    referralButtonHelper,
}: HandoffActionsCardProps) {
    return (
        <div className="field-card mt-3 space-y-2.5 p-2.5 sm:mt-4 sm:space-y-3 sm:p-3" data-testid="handoff-actions-card">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-300/25 bg-blue-500/10 text-blue-200 sm:h-9 sm:w-9">
                        <FileText className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">Delivery</p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-400" data-testid="handoff-actions-helper">
                            {handoffHelper}
                        </p>
                    </div>
                </div>
                <span
                    className={cn("shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold", handoffStatusClassName)}
                    data-testid="handoff-actions-status"
                >
                    {hasHandoffScopeAssumptions ? (
                        <span data-testid="handoff-scope-assumptions-status">{handoffStatusLabel}</span>
                    ) : handoffStatusLabel}
                </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-xs font-semibold" data-testid="handoff-actions-summary">
                <div className="flex h-8 items-center justify-center rounded-lg border border-emerald-300/20 bg-emerald-400/10 px-2 text-emerald-100 sm:h-9">
                    <p className="flex min-w-0 items-center gap-1" data-testid="handoff-pdf-status">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Ready</span>
                    </p>
                </div>
                <div className={`flex h-8 items-center justify-center rounded-lg border px-2 sm:h-9 ${handoffPaymentStatusClassName}`}>
                    <p className="flex min-w-0 items-center gap-1" data-testid="handoff-payment-status">
                        <CreditCard className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{handoffPaymentStatusLabel}</span>
                    </p>
                </div>
                <div className={`flex h-8 items-center justify-center rounded-lg border px-2 sm:h-9 ${subscription ? "border-emerald-300/20 bg-emerald-400/10 text-emerald-100" : "border-white/10 bg-slate-950/55 text-slate-300"}`}>
                    <p className="flex min-w-0 items-center gap-1" data-testid="handoff-referral-status">
                        <LinkIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{referralHandoffStatusLabel}</span>
                    </p>
                </div>
            </div>
            {pdfDeliveryIssue ? (
                <div
                    className="rounded-lg border border-amber-300/25 bg-amber-400/10 p-3 text-amber-50"
                    data-testid="pdf-delivery-issue"
                    role="alert"
                >
                    <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-100" />
                        <div className="min-w-0">
                            <p className="text-sm font-semibold" data-testid="pdf-delivery-issue-title">{pdfDeliveryIssue.title}</p>
                            <p className="mt-1 text-xs leading-5 text-amber-50/80" data-testid="pdf-delivery-issue-message">
                                {pdfDeliveryIssue.message}
                            </p>
                        </div>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <Button
                            type="button"
                            size="sm"
                            className="h-11 rounded-lg"
                            onClick={() => void handleShare()}
                            disabled={isSharing}
                            data-testid="pdf-delivery-retry-share-action"
                        >
                            {isSharing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                            Retry share
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-11 rounded-lg border-amber-200/25 bg-slate-950/50 text-amber-50 hover:bg-slate-900 hover:text-white"
                            onClick={() => void handleDownloadPdf()}
                            disabled={isDownloadingPdf}
                            data-testid="pdf-delivery-download-action"
                        >
                            {isDownloadingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                            Download PDF
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-11 rounded-lg border-amber-200/25 bg-slate-950/50 text-amber-50 hover:bg-slate-900 hover:text-white"
                            onClick={handleOpenPreview}
                            data-testid="pdf-delivery-preview-action"
                        >
                            <Eye className="mr-2 h-4 w-4" />
                            Preview PDF
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-11 rounded-lg text-amber-50 hover:bg-amber-400/10 hover:text-white"
                            onClick={() => setPdfDeliveryIssue(null)}
                            data-testid="pdf-delivery-dismiss-action"
                        >
                            <X className="mr-2 h-4 w-4" />
                            Keep editing
                        </Button>
                    </div>
                </div>
            ) : null}
            {!subscription ? (
                <div
                    className="flex min-h-10 items-center gap-2 rounded-lg border border-amber-300/20 bg-amber-400/10 px-2.5 py-1.5 sm:justify-between sm:py-2"
                    data-testid="handoff-referral-signin"
                >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-200" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-amber-100">Sign in to copy invites</p>
                        <p className="sr-only text-[11px] leading-4 text-amber-100/75 sm:not-sr-only sm:mt-0.5 sm:truncate">
                                We will save this draft and bring you back after sign-in.
                        </p>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        className="shrink-0 rounded-lg px-3 text-xs"
                        onClick={handleReferralSignIn}
                        disabled={Boolean(isPreparingAuthRedirect)}
                        data-testid="handoff-referral-signin-action"
                    >
                        {isPreparingAuthRedirect === "referral-invite" ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Saving draft
                            </>
                        ) : (
                            <>
                            <LogIn className="mr-2 h-4 w-4" />
                            Sign in
                            </>
                        )}
                    </Button>
                </div>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
                <Button
                    variant="outline"
                    className="h-10 justify-center rounded-lg border-blue-300/30 bg-blue-500/10 px-2.5 py-2 text-left text-blue-100 hover:bg-blue-500/20 hover:text-white sm:h-auto sm:min-h-[58px] sm:justify-start sm:px-3 sm:py-2.5"
                    onClick={handleShare}
                    disabled={isSharing}
                    data-testid="result-share-pdf-button"
                >
                    {isSharing ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Sharing...
                        </>
                    ) : (
                        <>
                            <Share2 className="mr-2 h-4 w-4 shrink-0" />
                            <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold">Share PDF</span>
                                <span className="sr-only truncate text-xs font-normal text-blue-100/70 sm:not-sr-only sm:block">
                                    {sharePdfHelper}
                                </span>
                            </span>
                        </>
                    )}
                </Button>
                <Button
                    variant="outline"
                    className="h-10 justify-center rounded-lg border-white/10 bg-slate-950/70 px-2.5 py-2 text-left text-slate-300 hover:bg-slate-900 hover:text-white sm:h-auto sm:min-h-[58px] sm:justify-start sm:px-3 sm:py-2.5"
                    onClick={handleCopyReferralLink}
                    disabled={isCopyingReferral}
                    data-testid="result-referral-link-button"
                >
                    {isCopyingReferral ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Preparing...
                        </>
                    ) : (
                        <>
                            <LinkIcon className="mr-2 h-4 w-4 shrink-0" />
                            <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold">Copy invite</span>
                                <span className="sr-only truncate text-xs font-normal text-slate-400 sm:not-sr-only sm:block">
                                    {referralButtonHelper}
                                </span>
                            </span>
                        </>
                    )}
                </Button>
            </div>
        </div>
    )
}
