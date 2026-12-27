"use client"

import type { Dispatch, SetStateAction, RefObject } from "react"
import { cn } from "@/lib/utils"
import { Mail, Phone, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { CustomerRevisionContext } from "@/lib/estimates/composer"

type ResultClientCardProps = {
    resultClientCardRef: RefObject<HTMLDivElement>
    shouldShowResultClientDetailsEditor: boolean
    handleClientDetailsQuickAction: () => void
    openClientLoadDialog: () => Promise<void>
    resultClientNameInputRef: RefObject<HTMLInputElement>
    clientName: string
    setClientName: Dispatch<SetStateAction<string>>
    setClientEmail: Dispatch<SetStateAction<string>>
    setClientPhone: Dispatch<SetStateAction<string>>
    revisionContext: CustomerRevisionContext | null
    setClientNotes: Dispatch<SetStateAction<string>>
    setIsClientContactEditorOpen: Dispatch<SetStateAction<boolean>>
    setIsResultContactEditorOpen: Dispatch<SetStateAction<boolean>>
    setIsResultClientDetailsOpen: Dispatch<SetStateAction<boolean>>
    clientAddress: string
    setClientAddress: Dispatch<SetStateAction<string>>
    hasDeliveryContact: boolean
    hasInvalidDeliveryContactValue: boolean
    isResultContactEditorOpen: boolean
    trimmedClientEmail: string
    trimmedClientPhone: string
    shouldShowResultDeliveryContactFields: boolean
    resultClientEmailInputRef: RefObject<HTMLInputElement>
    clientEmail: string
    clientPhone: string
}

export function ResultClientCard({
    resultClientCardRef,
    shouldShowResultClientDetailsEditor,
    handleClientDetailsQuickAction,
    openClientLoadDialog,
    resultClientNameInputRef,
    clientName,
    setClientName,
    setClientEmail,
    setClientPhone,
    revisionContext,
    setClientNotes,
    setIsClientContactEditorOpen,
    setIsResultContactEditorOpen,
    setIsResultClientDetailsOpen,
    clientAddress,
    setClientAddress,
    hasDeliveryContact,
    hasInvalidDeliveryContactValue,
    isResultContactEditorOpen,
    trimmedClientEmail,
    trimmedClientPhone,
    shouldShowResultDeliveryContactFields,
    resultClientEmailInputRef,
    clientEmail,
    clientPhone,
}: ResultClientCardProps) {
    return (
        <div
            ref={resultClientCardRef}
            className={cn(
                "field-card scroll-mt-24 scroll-mb-28",
                shouldShowResultClientDetailsEditor ? "grid gap-2 p-3 sm:grid-cols-2" : "p-2.5"
            )}
            data-testid="result-client-details-card"
        >
            {!shouldShowResultClientDetailsEditor ? (
                <div
                    className="flex items-center justify-between gap-3"
                    data-testid="result-client-details-collapsed"
                >
                    <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/20 bg-amber-400/10 text-amber-100">
                            <Users className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">Customer needed</p>
                            <p className="truncate text-xs text-slate-400">Add name, email, or phone.</p>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                        <Button
                            type="button"
                            size="sm"
                            className="h-11 min-w-11 rounded-lg px-3 text-xs"
                            onClick={handleClientDetailsQuickAction}
                            data-testid="result-client-details-inline-add"
                        >
                            Add
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-11 min-w-11 rounded-lg px-3 text-xs text-blue-300 hover:bg-blue-500/10"
                            onClick={openClientLoadDialog}
                            data-testid="result-load-client-button"
                        >
                            Load
                        </Button>
                    </div>
                </div>
            ) : (
                <>
                    <div>
                        <div className="mb-1 flex items-center justify-between">
                            <label className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Client</label>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="px-3 text-[11px] text-blue-300 hover:bg-blue-500/10"
                                onClick={openClientLoadDialog}
                                data-testid="result-load-client-button"
                            >
                                <Users className="h-3 w-3 mr-1" /> Load
                            </Button>
                        </div>
                        <Input
                            ref={resultClientNameInputRef}
                            value={clientName}
                            onChange={(e) => {
                                setClientName(e.target.value)
                                setClientEmail("")
                                setClientPhone("")
                                if (!revisionContext) setClientNotes("")
                                setIsClientContactEditorOpen(false)
                                setIsResultContactEditorOpen(false)
                                setIsResultClientDetailsOpen(true)
                            }}
                            placeholder="Enter client name"
                            aria-label="Client name"
                            className="mt-1 h-11 rounded-lg border-white/10 bg-slate-950/75 text-sm text-white placeholder:text-slate-500"
                            data-testid="result-client-name-input"
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Address</label>
                        <Input
                            value={clientAddress}
                            onChange={(e) => setClientAddress(e.target.value)}
                            placeholder="Enter client address"
                            aria-label="Client address"
                            className="mt-1 h-11 rounded-lg border-white/10 bg-slate-950/75 text-sm text-white placeholder:text-slate-500"
                            data-testid="result-client-address-input"
                        />
                    </div>
                    {hasDeliveryContact && !hasInvalidDeliveryContactValue && !isResultContactEditorOpen ? (
                        <div
                            className="sm:col-span-2 flex flex-col gap-2 rounded-lg border border-blue-300/15 bg-blue-500/10 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                            data-testid="result-client-delivery-summary"
                        >
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-100/75">
                                    Delivery contact
                                </p>
                                <div className="mt-1 flex min-w-0 flex-wrap gap-1.5 text-[11px] font-medium text-blue-50">
                                    {trimmedClientEmail ? (
                                        <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-blue-200/15 bg-slate-950/45 px-2 py-1">
                                            <Mail className="h-3 w-3 shrink-0 text-blue-200" />
                                            <span className="min-w-0 truncate">{trimmedClientEmail}</span>
                                        </span>
                                    ) : null}
                                    {trimmedClientPhone ? (
                                        <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-blue-200/15 bg-slate-950/45 px-2 py-1">
                                            <Phone className="h-3 w-3 shrink-0 text-blue-200" />
                                            <span className="min-w-0 truncate">{trimmedClientPhone}</span>
                                        </span>
                                    ) : null}
                                </div>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="shrink-0 self-start rounded-lg border border-blue-300/20 bg-blue-500/10 px-3 text-xs font-semibold text-blue-100 hover:bg-blue-500/15 sm:self-center"
                                onClick={() => setIsResultContactEditorOpen(true)}
                                data-testid="result-edit-delivery-contact-button"
                            >
                                <Mail className="mr-1 h-3 w-3" />
                                Edit contact
                            </Button>
                        </div>
                    ) : null}
                    {shouldShowResultDeliveryContactFields ? (
                        <>
                            <div>
                                <label className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Delivery email</label>
                                <Input
                                    ref={resultClientEmailInputRef}
                                    type="email"
                                    value={clientEmail}
                                    onChange={(event) => {
                                        setIsResultContactEditorOpen(true)
                                        setClientEmail(event.target.value)
                                    }}
                                    placeholder="Email for PDF"
                                    aria-label="Delivery email"
                                    className="mt-1 h-11 rounded-lg border-white/10 bg-slate-950/75 text-sm text-white placeholder:text-slate-500"
                                    data-testid="result-client-email-input"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">SMS phone</label>
                                <Input
                                    type="tel"
                                    value={clientPhone}
                                    onChange={(event) => {
                                        setIsResultContactEditorOpen(true)
                                        setClientPhone(event.target.value)
                                    }}
                                    placeholder="Phone for SMS"
                                    aria-label="SMS phone"
                                    className="mt-1 h-11 rounded-lg border-white/10 bg-slate-950/75 text-sm text-white placeholder:text-slate-500"
                                    data-testid="result-client-phone-input"
                                />
                            </div>
                        </>
                    ) : null}
                </>
            )}
        </div>
    )
}
