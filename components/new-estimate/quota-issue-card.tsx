"use client"

import type { Dispatch, SetStateAction } from "react"
import NextLink from "next/link"
import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { QuotaIssue } from "@/lib/estimates/composer"

type QuotaIssueCardProps = {
    quotaIssue: QuotaIssue
    setQuotaIssue: Dispatch<SetStateAction<QuotaIssue | null>>
}

export function QuotaIssueCard({
    quotaIssue,
    setQuotaIssue,
}: QuotaIssueCardProps) {
    return (
        <section
            className="rounded-lg border border-amber-300/25 bg-amber-400/10 p-4 text-amber-50"
            data-testid="quota-upgrade-prompt"
        >
            <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-300/30 bg-amber-300/10">
                    <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="font-semibold" data-testid="quota-upgrade-title">{quotaIssue.title}</p>
                    <p className="mt-1 text-sm leading-6 text-amber-50/80" data-testid="quota-upgrade-message">
                        {quotaIssue.message}
                    </p>
                    <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                        <Button asChild size="sm" className="h-10 rounded-lg" data-testid="quota-upgrade-pricing-link">
                            <NextLink href={`/pricing?source=${quotaIssue.metric}_quota`}>
                                Open Pricing
                            </NextLink>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-10 rounded-lg border-amber-200/25 bg-slate-950/50 text-amber-50 hover:bg-slate-900 hover:text-white"
                            onClick={() => setQuotaIssue(null)}
                            data-testid="quota-upgrade-dismiss"
                        >
                            Keep editing
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    )
}
