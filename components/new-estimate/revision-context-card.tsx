"use client"

import { MessageSquare } from "lucide-react"
import type { CustomerRevisionContext } from "@/lib/estimates/composer"

type RevisionContextCardProps = {
    revisionCustomerLabel: string
    revisionOriginalLabel: string
    revisionRequestedLabel: string
    revisionContext: CustomerRevisionContext
}

export function RevisionContextCard({
    revisionCustomerLabel,
    revisionOriginalLabel,
    revisionRequestedLabel,
    revisionContext,
}: RevisionContextCardProps) {
    return (
        <section
            className="field-card border-amber-300/25 bg-amber-500/10 p-3 sm:p-4"
            data-testid="customer-revision-context"
        >
            <div className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-300/10 text-amber-100">
                    <MessageSquare className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-100/75">
                                Revision request
                            </p>
                            <p className="mt-1 truncate text-sm font-semibold text-white" data-testid="customer-revision-customer">
                                {revisionCustomerLabel}
                            </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                            <span className="rounded-md border border-amber-300/20 bg-slate-950/40 px-2 py-1 text-[10px] font-semibold text-amber-100">
                                {revisionOriginalLabel}
                            </span>
                            {revisionRequestedLabel ? (
                                <span className="rounded-md border border-amber-300/20 bg-slate-950/40 px-2 py-1 text-[10px] font-semibold text-amber-100">
                                    {revisionRequestedLabel}
                                </span>
                            ) : null}
                        </div>
                    </div>
                    <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-300" data-testid="customer-revision-note">
                        {revisionContext.note || "Customer asked for changes. Review the copied scope before sending this version."}
                    </p>
                </div>
            </div>
        </section>
    )
}
