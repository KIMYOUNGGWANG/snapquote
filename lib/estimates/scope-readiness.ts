import {
    SCOPE_ACTION_PATTERN,
    SCOPE_CONDITION_PATTERN,
    SCOPE_GUIDANCE_PROMPTS,
    SCOPE_MATERIAL_PATTERN,
    type CaptureIntent,
    type ScopeGuidancePrompt,
} from "@/lib/estimates/composer"

export type ScopeReadiness = {
    scopeDetailScore: number
    scopeDetailStatusLabel: string
    scopeDetailStatusClassName: string
    scopeDetailMessage: string
    scopeDetailQuickHelper: string
    scopeReadinessLabel: string
    scopeGuidancePrompts: ScopeGuidancePrompt[]
}

function getMissingDetailLabel(input: { hasWorkAction: boolean; hasMaterialOrLabor: boolean; hasSiteContext: boolean }): string {
    if (!input.hasWorkAction) return "work to perform"
    if (!input.hasMaterialOrLabor) return "materials or labor"
    if (!input.hasSiteContext) return "site context"
    return "Ready for AI draft"
}

/** Rates how much an AI draft can rely on the captured scope: work, cost drivers, and site context score one point each. */
export function getScopeReadiness(input: {
    scopeText: string
    photoContext: string
    photoCount: number
    captureIntent: CaptureIntent
}): ScopeReadiness {
    const { captureIntent } = input
    const combinedScopeText = [input.scopeText.trim(), input.photoContext.trim()].filter(Boolean).join(" ")
    const scopeWordCount = combinedScopeText ? combinedScopeText.split(/\s+/).filter(Boolean).length : 0
    const hasPhotoScope = input.photoCount > 0
    const canGenerate = Boolean(input.scopeText.trim() || hasPhotoScope)

    const hasWorkAction = SCOPE_ACTION_PATTERN.test(combinedScopeText) || combinedScopeText.length >= 40
    const hasMaterialOrLabor = SCOPE_MATERIAL_PATTERN.test(combinedScopeText) || scopeWordCount >= 12 || hasPhotoScope
    const hasSiteContext = SCOPE_CONDITION_PATTERN.test(combinedScopeText) || scopeWordCount >= 18 || hasPhotoScope
    const scopeDetailScore = [hasWorkAction, hasMaterialOrLabor, hasSiteContext].filter(Boolean).length
    const isComplete = scopeDetailScore >= 3

    if (!canGenerate) {
        return {
            scopeDetailScore,
            scopeDetailStatusLabel: "Needs scope",
            scopeDetailStatusClassName: "text-amber-200",
            scopeDetailMessage: isComplete
                ? "Ready for AI draft."
                : captureIntent === "photos" ? "Add photos or rough notes" : "Start with the work requested",
            scopeDetailQuickHelper: "Type notes.",
            scopeReadinessLabel: captureIntent === "photos"
                ? "Add photos or notes"
                : captureIntent === "type" ? "Add rough scope" : "Record or type scope",
            scopeGuidancePrompts: [],
        }
    }

    if (isComplete) {
        return {
            scopeDetailScore,
            scopeDetailStatusLabel: "Quote-ready scope",
            scopeDetailStatusClassName: "text-emerald-200",
            scopeDetailMessage: "Ready for AI draft.",
            scopeDetailQuickHelper: "Ready.",
            scopeReadinessLabel: "Scope ready",
            scopeGuidancePrompts: [],
        }
    }

    const scopeGuidancePrompts: ScopeGuidancePrompt[] = []
    if (!hasWorkAction) scopeGuidancePrompts.push(SCOPE_GUIDANCE_PROMPTS.work)
    if (!hasMaterialOrLabor) scopeGuidancePrompts.push(SCOPE_GUIDANCE_PROMPTS.cost)
    if (!hasSiteContext) scopeGuidancePrompts.push(SCOPE_GUIDANCE_PROMPTS.site)

    return {
        scopeDetailScore,
        scopeDetailStatusLabel: scopeDetailScore >= 2 ? "Good start" : "Thin scope",
        scopeDetailStatusClassName: scopeDetailScore >= 2 ? "text-blue-200" : "text-amber-200",
        scopeDetailMessage: `Add ${getMissingDetailLabel({ hasWorkAction, hasMaterialOrLabor, hasSiteContext })} for a cleaner draft.`,
        scopeDetailQuickHelper: !hasWorkAction ? "Add work." : !hasMaterialOrLabor ? "Add cost." : "Add site.",
        scopeReadinessLabel: "Scope ready",
        scopeGuidancePrompts: scopeGuidancePrompts.slice(0, 2),
    }
}
