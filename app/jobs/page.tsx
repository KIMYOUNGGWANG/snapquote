"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react"
import { BudgetTab } from "@/components/job-desk/budget-tab"
import { HoursTab } from "@/components/job-desk/hours-tab"
import { ProfitTab } from "@/components/job-desk/profit-tab"
import { RepeatTab } from "@/components/job-desk/repeat-tab"
import { SuppliesTab } from "@/components/job-desk/supplies-tab"
import { Button } from "@/components/ui/button"
import { formatPortalCurrency } from "@/lib/customer-portal-payment"
import { getReceipts, getTimeEntries, type Receipt, type TimeEntry } from "@/lib/db"
import { getEstimates, getProfile, type LocalEstimate } from "@/lib/estimates-storage"
import { subscribeOfflineQueueChanged } from "@/lib/offline-events"
import { countryForStateProvince } from "@/lib/profile-validation"
import { cn } from "@/lib/utils"

const TABS = [
    { id: "profit", label: "Profit" },
    { id: "budget", label: "Budget" },
    { id: "supplies", label: "Supplies" },
    { id: "repeat", label: "Repeat" },
    { id: "hours", label: "Hours" },
] as const

type JobDeskData = {
    estimates: LocalEstimate[]
    receipts: Receipt[]
    timeEntries: TimeEntry[]
    businessName: string | undefined
    currency: "USD" | "CAD"
}

async function loadJobDeskData(): Promise<JobDeskData> {
    const [estimates, receipts, timeEntries] = await Promise.all([getEstimates(), getReceipts(), getTimeEntries()])
    const profile = getProfile()
    return {
        estimates,
        receipts,
        timeEntries,
        businessName: profile?.business_name,
        currency: countryForStateProvince(profile?.state_province) === "Canada" ? "CAD" : "USD",
    }
}

function JobDesk() {
    const requestedTab = useSearchParams().get("tab")
    const activeTab = TABS.find((tab) => tab.id === requestedTab)?.id ?? "profit"
    const [data, setData] = useState<JobDeskData | null>(null)
    const [loadFailed, setLoadFailed] = useState(false)

    const reload = useCallback(async () => {
        try {
            setData(await loadJobDeskData())
            setLoadFailed(false)
        } catch (error) {
            console.error("Failed to load job desk data:", error)
            setLoadFailed(true)
        }
    }, [])

    useEffect(() => {
        void reload()
        return subscribeOfflineQueueChanged(() => void reload())
    }, [reload])

    const formatMoney = (amount: number) => formatPortalCurrency(amount, data?.currency)

    return (
        <>
            {/* replaceState instead of a route change: tabs keep working with no signal. */}
            <nav className="grid grid-cols-5 gap-1 rounded-lg border border-white/10 bg-slate-950/60 p-1" aria-label="Job desk sections">
                {TABS.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        aria-current={activeTab === tab.id ? "page" : undefined}
                        className={cn(
                            "min-h-11 rounded-md text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:text-sm",
                            activeTab === tab.id ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                        )}
                        onClick={() => window.history.replaceState(null, "", `/jobs?tab=${tab.id}`)}
                        data-testid={`job-desk-tab-${tab.id}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            {loadFailed ? (
                <div className="field-panel flex flex-col items-center px-5 py-10 text-center" role="alert">
                    <AlertCircle className="h-10 w-10 text-amber-200" />
                    <p className="mt-4 font-semibold text-white">Jobs could not be read from this device</p>
                    <Button type="button" className="mt-5 h-11 rounded-lg px-4" onClick={() => void reload()}>Try again</Button>
                </div>
            ) : !data ? (
                <JobDeskLoading />
            ) : (
                <>
                    {activeTab === "profit" ? <ProfitTab {...data} formatMoney={formatMoney} onChanged={reload} /> : null}
                    {activeTab === "budget" ? <BudgetTab estimates={data.estimates} formatMoney={formatMoney} /> : null}
                    {activeTab === "supplies" ? <SuppliesTab estimates={data.estimates} /> : null}
                    {activeTab === "repeat" ? <RepeatTab estimates={data.estimates} businessName={data.businessName} /> : null}
                    {activeTab === "hours" ? <HoursTab estimates={data.estimates} timeEntries={data.timeEntries} /> : null}
                </>
            )}
        </>
    )
}

function JobDeskLoading() {
    return (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading jobs
        </p>
    )
}

export default function JobsPage() {
    return (
        <div className="field-app min-h-screen px-4 pb-28 pt-5 text-white">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4" data-testid="job-desk">
                <header className="flex items-center gap-3">
                    <Button asChild variant="ghost" size="icon" className="h-11 w-11 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white">
                        <Link href="/" aria-label="Back to home"><ArrowLeft className="h-5 w-5" /></Link>
                    </Button>
                    <h1 className="text-2xl font-semibold tracking-tight">Job Desk</h1>
                </header>
                <Suspense fallback={<JobDeskLoading />}>
                    <JobDesk />
                </Suspense>
            </div>
        </div>
    )
}
