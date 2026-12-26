import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { toast } from "@/components/toast"

export function formatHours(minutes: number): string {
    const rounded = Math.round(minutes)
    const hours = Math.floor(rounded / 60)
    const rest = rounded % 60
    if (hours === 0) return `${rest}m`
    return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`
}

export function formatDay(value: string): string {
    return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export async function copyText(text: string, successMessage: string) {
    try {
        await navigator.clipboard.writeText(text)
        toast(successMessage, "success")
    } catch {
        toast("Could not copy. Select the text and copy it by hand.", "error")
    }
}

export function TabIntro({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            <p className="mt-1 max-w-prose text-sm leading-6 text-slate-400">{children}</p>
        </div>
    )
}

export function EmptyTab({ icon: Icon, title, children, action }: {
    icon: LucideIcon
    title: string
    children: ReactNode
    action?: ReactNode
}) {
    return (
        <div className="field-panel flex flex-col items-center px-5 py-10 text-center" data-testid="job-desk-empty">
            <Icon className="h-10 w-10 text-slate-500" />
            <p className="mt-4 font-semibold text-white">{title}</p>
            <p className="mt-1 max-w-sm text-sm leading-6 text-slate-400">{children}</p>
            {action ? <div className="mt-5">{action}</div> : null}
        </div>
    )
}
