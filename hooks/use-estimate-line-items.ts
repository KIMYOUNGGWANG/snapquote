import { useCallback, type Dispatch, type SetStateAction } from "react"
import { toast } from "@/components/toast"
import { updateEstimateItemField, type Estimate, type ReceiptScanResult } from "@/lib/estimates/composer"
import { getAllItemsFromEstimate, lineTotal } from "@/lib/estimates/math"
import { normalizeEstimateItem, normalizeEstimatePayload } from "@/lib/estimates/normalize"
import type { EstimateItem, EstimateSection } from "@/lib/estimates-storage"

/** Line-item, section, receipt-import and upsell edits for the estimate open in the composer. */
export function useEstimateLineItems(
    estimate: Estimate | null,
    setEstimate: Dispatch<SetStateAction<Estimate | null>>
) {
    const handleItemChange = (index: number, field: keyof EstimateItem, value: string | number | boolean) => {
        if (!estimate) return
        const newItems = [...estimate.items]
        const item = newItems[index]
        if (!item) return
        newItems[index] = updateEstimateItemField(item, field, value)
        setEstimate({ ...estimate, items: newItems })
    }

    const handleSummaryChange = (value: string) => {
        if (!estimate) return
        setEstimate({ ...estimate, summary_note: value })
    }

    const handleAddItem = () => {
        if (!estimate) return
        const allItems = getAllItemsFromEstimate(estimate)
        const nextNumber = allItems.length + 1
        const newItem: EstimateItem = {
            id: `item-${crypto.randomUUID().slice(0, 8)}`,
            itemNumber: nextNumber,
            category: 'PARTS',
            description: "",
            quantity: 1,
            unit: 'ea',
            unit_price: 0,
            total: 0
        }
        setEstimate({ ...estimate, items: [...estimate.items, newItem] })
    }

    const handleDeleteItem = (index: number) => {
        if (!estimate) return
        const newItems = estimate.items.filter((_, i) => i !== index)
        setEstimate({ ...estimate, items: newItems })
    }

    // ========== Section Handlers ==========
    const handleAddSection = () => {
        if (!estimate) return
        const sections = estimate.sections || []
        const newSection: EstimateSection = {
            id: `section-${crypto.randomUUID().slice(0, 8)}`,
            name: `Section ${sections.length + 1}`,
            items: []
        }
        setEstimate({ ...estimate, sections: [...sections, newSection] })
    }

    const handleEditSectionName = (sectionId: string, newName: string) => {
        if (!estimate || !estimate.sections) return
        const updated = estimate.sections.map(s =>
            s.id === sectionId ? { ...s, name: newName } : s
        )
        setEstimate({ ...estimate, sections: updated })
    }

    const handleDeleteSection = (sectionId: string) => {
        if (!estimate || !estimate.sections) return
        // Move items to main items array before deleting section
        const sectionToDelete = estimate.sections.find(s => s.id === sectionId)
        const remainingSections = estimate.sections.filter(s => s.id !== sectionId)
        const itemsToMove = sectionToDelete?.items || []
        setEstimate({
            ...estimate,
            items: [...estimate.items, ...itemsToMove],
            sections: remainingSections
        })
    }

    const handleAddItemToSection = (sectionId: string) => {
        if (!estimate || !estimate.sections) return
        const allItems = getAllItemsFromEstimate(estimate)
        const nextNumber = allItems.length + 1
        const newItem: EstimateItem = {
            id: `item-${crypto.randomUUID().slice(0, 8)}`,
            itemNumber: nextNumber,
            category: 'PARTS',
            description: "",
            quantity: 1,
            unit: 'ea',
            unit_price: 0,
            total: 0
        }
        const updated = estimate.sections.map(s =>
            s.id === sectionId ? { ...s, items: [...(s.items || []), newItem] } : s
        )
        setEstimate({ ...estimate, sections: updated })
    }

    const handleSectionItemChange = (sectionId: string, itemIndex: number, field: keyof EstimateItem, value: string | number | boolean) => {
        if (!estimate || !estimate.sections) return
        const updated = estimate.sections.map(section => {
            if (section.id !== sectionId) return section
            const newItems = [...(section.items || [])]
            const item = newItems[itemIndex]
            if (!item) return section
            newItems[itemIndex] = updateEstimateItemField(item, field, value)
            return { ...section, items: newItems }
        })
        setEstimate({ ...estimate, sections: updated })
    }

    const handleDeleteSectionItem = (sectionId: string, itemIndex: number) => {
        if (!estimate || !estimate.sections) return
        const updated = estimate.sections.map(section => {
            if (section.id !== sectionId) return section
            return { ...section, items: (section.items || []).filter((_, i) => i !== itemIndex) }
        })
        setEstimate({ ...estimate, sections: updated })
    }

    const handleReceiptParsed = useCallback(({ items: parsedItems, warnings }: ReceiptScanResult) => {
        const normalizedWarnings = warnings
            .map((warning) => warning.trim())
            .filter(Boolean)

        setEstimate(prev => {
            if (!prev) return prev

            const allItems = getAllItemsFromEstimate(prev)
            const baseCount = allItems.length

            const mappedItems: EstimateItem[] = parsedItems.map((item, index) => ({
                id: item.id || `receipt-item-${crypto.randomUUID().slice(0, 8)}`,
                itemNumber: baseCount + index + 1,
                category: "PARTS",
                description: item.description || "Unknown Item",
                quantity: item.quantity || 1,
                unit: "ea",
                unit_price: item.unit_price || 0,
                total: item.total || 0,
                notes: (item.confidence_score !== undefined && item.confidence_score < 0.8)
                    ? "Need verification (Low AI Confidence)"
                    : undefined
            }))

            const mergedWarnings = Array.from(
                new Set([...(prev.warnings || []), ...normalizedWarnings])
            )

            return {
                ...prev,
                items: [...prev.items, ...mappedItems],
                warnings: mergedWarnings,
            }
        })

        if (normalizedWarnings.length > 0) {
            toast(`Review ${normalizedWarnings.length} receipt warning${normalizedWarnings.length === 1 ? "" : "s"} before sending.`, "info")
        }
    }, [setEstimate])

    const handleApplyUpsellOption = (tier: "better" | "best") => {
        if (!estimate || !estimate.upsellOptions?.length) return

        const selectedOption = estimate.upsellOptions.find((option) => option.tier === tier)
        if (!selectedOption) return

        const allItems = getAllItemsFromEstimate(estimate)
        const baseCount = allItems.length

        const addedItems = selectedOption.addedItems.map((item, index) =>
            normalizeEstimateItem(
                {
                    ...item,
                    id: `upsell-${tier}-${crypto.randomUUID().slice(0, 8)}`,
                    itemNumber: baseCount + index + 1,
                },
                baseCount + index
            )
        )

        const nextEstimate = normalizeEstimatePayload({
            ...estimate,
            items: [...(estimate.items || []), ...addedItems],
            upsellOptions: estimate.upsellOptions.filter((option) => option.tier !== tier),
        })

        setEstimate(nextEstimate)
        toast(
            `${selectedOption.tier === "better" ? "Better" : "Best"} package added (+$${addedItems
                .reduce((sum, item) => sum + lineTotal(item), 0)
                .toFixed(2)})`,
            "success"
        )
    }

    return {
        handleItemChange,
        handleSummaryChange,
        handleAddItem,
        handleDeleteItem,
        handleAddSection,
        handleEditSectionName,
        handleDeleteSection,
        handleAddItemToSection,
        handleSectionItemChange,
        handleDeleteSectionItem,
        handleReceiptParsed,
        handleApplyUpsellOption,
    }
}
