"use client"

import type { Dispatch, SetStateAction } from "react"
import { cn } from "@/lib/utils"
import { AlertTriangle, ArrowRight, ClipboardList, Mail, MapPin, Phone, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type ClientContextCardProps = {
    hasDeliveryContact: boolean
    trimmedClientName: string
    canGenerateEstimate: boolean
    shouldShowInlineClientGenerate: boolean
    handleGenerateEstimate: () => Promise<void>
    generateCtaLabel: string
    clientAddress: string
    trimmedClientEmail: string
    hasEmailDeliveryContact: boolean
    trimmedClientPhone: string
    hasSmsDeliveryContact: boolean
    hasInvalidDeliveryContactValue: boolean
    isClientContactEditorOpen: boolean
    setIsClientContactEditorOpen: Dispatch<SetStateAction<boolean>>
    hasAnyDeliveryContactValue: boolean
    shouldShowClientContactFields: boolean
    clientEmail: string
    setClientEmail: Dispatch<SetStateAction<string>>
    clientPhone: string
    setClientPhone: Dispatch<SetStateAction<string>>
    trimmedClientNotes: string
}

export function ClientContextCard({
    hasDeliveryContact,
    trimmedClientName,
    canGenerateEstimate,
    shouldShowInlineClientGenerate,
    handleGenerateEstimate,
    generateCtaLabel,
    clientAddress,
    trimmedClientEmail,
    hasEmailDeliveryContact,
    trimmedClientPhone,
    hasSmsDeliveryContact,
    hasInvalidDeliveryContactValue,
    isClientContactEditorOpen,
    setIsClientContactEditorOpen,
    hasAnyDeliveryContactValue,
    shouldShowClientContactFields,
    clientEmail,
    setClientEmail,
    clientPhone,
    setClientPhone,
    trimmedClientNotes,
}: ClientContextCardProps) {
    return (
        <div
            className={cn(
                "rounded-lg border p-3",
                hasDeliveryContact
                    ? "border-emerald-300/25 bg-emerald-400/10"
                    : "border-amber-300/25 bg-amber-400/10"
            )}
            data-testid="input-client-context-card"
        >
            <div className="flex items-start gap-3">
                <div
                    className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
                        hasDeliveryContact
                            ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100"
                            : "border-amber-300/30 bg-amber-400/10 text-amber-100"
                    )}
                >
                    <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-white">
                            {trimmedClientName}
                        </p>
                        <span
                            className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                hasDeliveryContact
                                    ? "bg-emerald-300/15 text-emerald-100"
                                    : "bg-amber-300/15 text-amber-100"
                            )}
                        >
                            {hasDeliveryContact ? "Delivery ready" : "Needs contact"}
                        </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-slate-300">
                        {canGenerateEstimate ? "Scope is ready. Generate the customer draft next." : "Add rough scope next, then generate the customer draft."}
                    </p>
                    {shouldShowInlineClientGenerate ? (
                        <Button
                            type="button"
                            size="sm"
                            className="mt-3 h-10 w-full min-w-0 justify-between overflow-hidden rounded-lg px-3 text-sm font-semibold sm:w-auto sm:max-w-full"
                            onClick={handleGenerateEstimate}
                            data-testid="input-client-generate-button"
                        >
                            <span className="min-w-0 truncate">{generateCtaLabel}</span>
                            <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" />
                        </Button>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-300">
                        {clientAddress.trim() ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950/60 px-2 py-1">
                                <MapPin className="h-3 w-3 text-blue-200" />
                                Address ready
                            </span>
                        ) : null}
                        {trimmedClientEmail ? (
                            <span className={cn(
                                "inline-flex items-center gap-1 rounded-lg border px-2 py-1",
                                hasEmailDeliveryContact
                                    ? "border-white/10 bg-slate-950/60"
                                    : "border-amber-300/20 bg-amber-400/10 text-amber-100"
                            )}>
                                <Mail className={cn("h-3 w-3", hasEmailDeliveryContact ? "text-blue-200" : "text-amber-200")} />
                                {hasEmailDeliveryContact ? "Email ready" : "Check email"}
                            </span>
                        ) : null}
                        {trimmedClientPhone ? (
                            <span className={cn(
                                "inline-flex items-center gap-1 rounded-lg border px-2 py-1",
                                hasSmsDeliveryContact
                                    ? "border-white/10 bg-slate-950/60"
                                    : "border-amber-300/20 bg-amber-400/10 text-amber-100"
                            )}>
                                <Phone className={cn("h-3 w-3", hasSmsDeliveryContact ? "text-blue-200" : "text-amber-200")} />
                                {hasSmsDeliveryContact ? "SMS ready" : "Check phone"}
                            </span>
                        ) : null}
                        {hasDeliveryContact && !hasInvalidDeliveryContactValue && !isClientContactEditorOpen ? (
                            <button
                                type="button"
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-300/20 bg-blue-400/10 px-2 py-1 text-blue-100 transition hover:border-blue-200/35 hover:bg-blue-400/15"
                                onClick={() => setIsClientContactEditorOpen(true)}
                                data-testid="input-client-edit-contact-button"
                            >
                                <Mail className="h-3 w-3" />
                                Edit contact
                            </button>
                        ) : null}
                        {!hasDeliveryContact ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300/20 bg-slate-950/60 px-2 py-1 text-amber-100">
                                <AlertTriangle className="h-3 w-3" />
                                {hasAnyDeliveryContactValue ? "Fix email or phone before sending" : "Add email or phone before sending"}
                            </span>
                        ) : null}
                    </div>
                    {shouldShowClientContactFields ? (
                        <div
                            className="mt-2 rounded-lg border border-white/10 bg-slate-950/55 p-2"
                            aria-label="Delivery contact"
                            data-testid="input-client-delivery-contact-fields"
                        >
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <Input
                                    type="email"
                                    value={clientEmail}
                                    onChange={(event) => {
                                        setIsClientContactEditorOpen(true)
                                        setClientEmail(event.target.value)
                                    }}
                                    placeholder="Email for PDF"
                                    aria-label="Client delivery email"
                                    className="h-11 min-w-0 rounded-lg border-white/10 bg-slate-950/75 text-sm text-white placeholder:text-slate-500"
                                    data-testid="input-client-email-input"
                                />
                                <Input
                                    type="tel"
                                    value={clientPhone}
                                    onChange={(event) => {
                                        setIsClientContactEditorOpen(true)
                                        setClientPhone(event.target.value)
                                    }}
                                    placeholder="SMS phone"
                                    aria-label="Client SMS phone"
                                    className="h-11 min-w-0 rounded-lg border-white/10 bg-slate-950/75 text-sm text-white placeholder:text-slate-500"
                                    data-testid="input-client-phone-input"
                                />
                            </div>
                        </div>
                    ) : null}
                    {trimmedClientNotes ? (
                        <div
                            className={cn(
                                "mt-2 rounded-lg border border-white/10 bg-slate-950/55 text-[11px] leading-4 text-slate-300",
                                isClientContactEditorOpen ? "px-2.5 py-0.5" : "px-2.5 py-1.5"
                            )}
                            aria-label={`Site note: ${trimmedClientNotes}`}
                            data-testid="input-client-site-notes"
                        >
                            {isClientContactEditorOpen ? (
                                <p className="truncate">
                                    <span className="font-semibold text-slate-500">Site:</span> {trimmedClientNotes}
                                </p>
                            ) : (
                                <>
                                    <p className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                        <ClipboardList className="h-3 w-3" />
                                        Site note
                                    </p>
                                    <p className="overflow-hidden break-words [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]">
                                        {trimmedClientNotes}
                                    </p>
                                </>
                            )}
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    )
}
