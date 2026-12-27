const HOURLY_COST_KEY = "snapquote_job_desk_hourly_cost"
const TICKED_SUPPLIES_KEY = "snapquote_job_desk_ticked_supplies"
const DISMISSED_REPEAT_KEY = "snapquote_job_desk_dismissed_repeat"

export function parseHourlyCost(value: string | null): number | null {
    if (!value?.trim()) return null
    const cost = Number(value)
    return Number.isFinite(cost) && cost > 0 ? cost : null
}

function parseKeys(value: string | null): Set<string> {
    if (!value) return new Set()
    try {
        const parsed: unknown = JSON.parse(value)
        return new Set(Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string") : [])
    } catch {
        // Hand-edited or truncated storage: start with nothing ticked.
        return new Set()
    }
}

export const readHourlyCost = () => parseHourlyCost(localStorage.getItem(HOURLY_COST_KEY))
export const readTickedSupplies = () => parseKeys(localStorage.getItem(TICKED_SUPPLIES_KEY))
export const readDismissedRepeat = () => parseKeys(localStorage.getItem(DISMISSED_REPEAT_KEY))

export function saveHourlyCost(cost: number | null) {
    if (cost === null) localStorage.removeItem(HOURLY_COST_KEY)
    else localStorage.setItem(HOURLY_COST_KEY, String(cost))
}

export function saveTickedSupplies(keys: ReadonlySet<string>) {
    localStorage.setItem(TICKED_SUPPLIES_KEY, JSON.stringify([...keys]))
}

export function saveDismissedRepeat(keys: ReadonlySet<string>) {
    localStorage.setItem(DISMISSED_REPEAT_KEY, JSON.stringify([...keys]))
}
