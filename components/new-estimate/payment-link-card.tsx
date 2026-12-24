"use client"

import NextLink from "next/link"
import { AlertTriangle, CreditCard } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PaymentLinkIssue } from "@/lib/payment-link-errors"
import type { EstimateResumeIntent } from "@/lib/estimates/composer"

type PaymentLinkCardProps = {
    paymentLinkHelper: string
    paymentLinkStatusClassName: string
    paymentLinkStatusLabel: string
    paymentLinkLabel: string
    includePaymentLink: boolean
    handlePaymentLinkSwitch: () => Promise<void>
    isGeneratingPaymentLink: boolean
    isOffline: boolean
    isPreparingAuthRedirect: EstimateResumeIntent | null
    paymentLinkIssue: PaymentLinkIssue | null
    hasAttachedPaymentLink: boolean
    openPaymentLinkSetup: () => Promise<void>
}

export function PaymentLinkCard({
    paymentLinkHelper,
    paymentLinkStatusClassName,
    paymentLinkStatusLabel,
    paymentLinkLabel,
    includePaymentLink,
    handlePaymentLinkSwitch,
    isGeneratingPaymentLink,
    isOffline,
    isPreparingAuthRedirect,
    paymentLinkIssue,
    hasAttachedPaymentLink,
    openPaymentLinkSetup,
}: PaymentLinkCardProps) {
    return (
        <div className="field-card mt-3 space-y-2 p-2 sm:mt-4 sm:space-y-3 sm:p-3" data-testid="payment-link-card">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-300/25 bg-blue-500/10 text-blue-200 sm:h-9 sm:w-9">
                        <CreditCard className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">Customer payment</p>
                        <p className="mt-0.5 overflow-hidden break-words text-xs leading-5 text-slate-400 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [overflow-wrap:anywhere]" data-testid="payment-link-helper">
                            {paymentLinkHelper}
                        </p>
                    </div>
                </div>
                <span
                    className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold ${paymentLinkStatusClassName}`}
                    data-testid="payment-link-status"
                >
                    {paymentLinkStatusLabel}
                </span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/55 px-3 py-1.5">
                <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Payment link</p>
                    <p className="mt-0.5 break-words text-sm text-slate-200 [overflow-wrap:anywhere]" data-testid="payment-link-label">
                        {paymentLinkLabel}
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={includePaymentLink}
                    aria-label={includePaymentLink ? "Remove payment link" : "Add payment link"}
                    data-testid="payment-link-switch"
                    onClick={() => void handlePaymentLinkSwitch()}
                    disabled={isGeneratingPaymentLink || isOffline || Boolean(isPreparingAuthRedirect)}
                    className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-full transition-colors ${includePaymentLink ? "bg-blue-500" : "bg-slate-700"
                        } ${isGeneratingPaymentLink || isOffline || isPreparingAuthRedirect ? "opacity-50" : ""}`}
                >
                    <span
                        className={`inline-block h-8 w-8 transform rounded-full bg-white transition-transform ${includePaymentLink ? "translate-x-7" : "translate-x-1.5"
                            }`}
                    />
                </button>
            </div>
            {paymentLinkIssue && !hasAttachedPaymentLink ? (
                <div
                    className="flex flex-col gap-3 rounded-lg border border-amber-300/20 bg-amber-400/10 p-3 sm:flex-row sm:items-center sm:justify-between"
                    data-testid="payment-link-issue"
                    role="alert"
                >
                    <div className="flex min-w-0 gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
                        <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-amber-100 [overflow-wrap:anywhere]" data-testid="payment-link-issue-title">{paymentLinkIssue.title}</p>
                            <p className="mt-1 break-words text-xs leading-5 text-amber-100/75 [overflow-wrap:anywhere]" data-testid="payment-link-issue-message">{paymentLinkIssue.message}</p>
                        </div>
                    </div>
                    <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:shrink-0" data-testid="payment-link-issue-actions">
                        {paymentLinkIssue.actionHref && paymentLinkIssue.actionLabel ? (
                            <Button asChild size="sm" className="h-11 w-full rounded-lg sm:w-auto" data-testid="payment-link-profile-action">
                                <NextLink href={paymentLinkIssue.actionHref}>
                                    {paymentLinkIssue.actionLabel}
                                </NextLink>
                            </Button>
                        ) : null}
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-11 w-full rounded-lg border-amber-300/20 bg-slate-950/70 text-amber-100 hover:bg-amber-400/10 sm:w-auto"
                            onClick={() => void openPaymentLinkSetup()}
                            disabled={isGeneratingPaymentLink || isOffline || Boolean(isPreparingAuthRedirect)}
                            data-testid="payment-link-retry-action"
                        >
                            Retry
                        </Button>
                    </div>
                </div>
            ) : null}
        </div>
    )
}
