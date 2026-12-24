"use client"

import { Suspense, useState, useRef, useEffect, useCallback, useMemo } from "react"
import dynamic from "next/dynamic"
import { CheckCircle2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { CardHeader } from "@/components/ui/card"
import { FreeTierQuotaBanner } from "@/components/free-tier-quota-banner"
import { ClientLoadDialog } from "@/components/new-estimate/client-load-dialog"
import { EstimateLineItemsEditor } from "@/components/new-estimate/estimate-line-items-editor"
import {
    DemoTutorialBanner,
    PhotoEstimateAnalysisCard,
    UpsellOptionsCard,
} from "@/components/new-estimate/result-assist-panels"
import { TeamEstimateStatusCard } from "@/components/new-estimate/team-estimate-status-card"
import { useRouter, useSearchParams } from "next/navigation"
import { saveEstimate, generateEstimateNumber, getProfile, getEstimates, updateEstimate } from "@/lib/estimates-storage"
import { savePendingAudio, getUnprocessedAudio, deletePendingAudio, getPriceList, getClients, learnFromSentEstimate, type Client } from "@/lib/db"
import type { BusinessInfo, EstimateItem, EstimateSection, LocalEstimate } from "@/lib/estimates-storage"
import { countryForStateProvince } from "@/lib/profile-validation"
import { normalizeEstimateItem, normalizeEstimatePayload, toSafeNumber } from "@/lib/estimates/normalize"
import { getAllItemsFromEstimate, lineTotal } from "@/lib/estimates/math"
import { countEditedLines, enforcePriceListPricing, formatPriceListForAI, getLearnableItems, selectPriceListForAI, wasEstimateAlreadySent } from "@/lib/price-memory"
import { dismissToasts, toast } from "@/components/toast"
import { trackAnalyticsEvent } from "@/lib/analytics"
import { withAuthHeaders } from "@/lib/auth-headers"
import {
    getBillingSubscriptionStatus,
    getBillingUsageSnapshot,
    type BillingSubscriptionStatusResponse,
    type BillingUsageSnapshot,
} from "@/lib/pricing"
import { hasPdfBrandingAccess, hasPdfTemplateAccess } from "@/lib/pdf-branding"
import { copyReferralShareUrl, getReferralShareUrl } from "@/lib/referrals"
import { createDemoEstimateDraft, DUPLICATE_ESTIMATE_KEY } from "@/lib/demo-estimate"
import { sendEstimateSms } from "@/lib/send-sms"
import {
    buildPaymentLinkIssue,
    PaymentLinkCreationError,
    readPaymentLinkErrorPayload,
    type PaymentLinkIssue,
} from "@/lib/payment-link-errors"
import { consumeClientEstimatePrefill } from "@/lib/client-estimate-prefill"
import { consumeReceiptEstimatePrefill, formatReceiptEstimateNotes } from "@/lib/receipt-estimate-prefill"
import { consumeTimeEntryEstimatePrefill, formatTimeEntryEstimateNotes } from "@/lib/time-entry-estimate-prefill"
import {
    getTeamEstimateDetail,
    getTeamEstimateSession,
    mutateTeamEstimateSession,
    updateTeamEstimate,
    type TeamEstimateDetailResponse,
    type TeamEstimateSessionResponse,
} from "@/lib/team"
import { buildEstimatePdfFileName, downloadBlobAsFile } from "@/lib/estimate-pdf-file"
import {
    appendCustomerPortalLink,
    createCustomerPortalLinkForEstimate,
    getCustomerPortalEstimateUpdates,
    maybeCreateCustomerPortalLinkForEstimate,
} from "@/lib/customer-portal-client"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { useEstimateLineItems } from "@/hooks/use-estimate-line-items"
import { getScopeReadiness } from "@/lib/estimates/scope-readiness"
import { QuotaIssueCard } from "@/components/new-estimate/quota-issue-card"
import { GenerationIssueCard } from "@/components/new-estimate/generation-issue-card"
import { RevisionContextCard } from "@/components/new-estimate/revision-context-card"
import { ClientContextCard } from "@/components/new-estimate/client-context-card"
import { InputCapturePanel } from "@/components/new-estimate/input-capture-panel"
import { InputWorkflowPanel } from "@/components/new-estimate/input-workflow-panel"
import { VerifyDetailsStep } from "@/components/new-estimate/verify-details-step"
import { ResultQuickActions } from "@/components/new-estimate/result-quick-actions"
import { ScopeConfidenceCard } from "@/components/new-estimate/scope-confidence-card"
import { ResultClientCard } from "@/components/new-estimate/result-client-card"
import { PaymentLinkCard } from "@/components/new-estimate/payment-link-card"
import { HandoffActionsCard } from "@/components/new-estimate/handoff-actions-card"
import {
    type ApprovalLinkStatus,
    CAPTURE_INTENT_COPY,
    type CaptureIntent,
    type CustomerRevisionContext,
    type Estimate,
    type EstimateResumeIntent,
    type GenerateWorkflow,
    type GenerationIssue,
    PHOTO_ESTIMATE_PRO_TIERS,
    type PdfDeliveryIssue,
    type ProjectType,
    type QuotaIssue,
    type ScopeGuidancePrompt,
    type SourceLanguage,
    type Step,
    UNSENT_CAPTURE_DRAFT_KEY,
    UNSENT_CAPTURE_DRAFT_MAX_AGE_MS,
    type UnsentCaptureDraft,
    buildCaptureNarrative,
    buildGenerationIssue,
    buildPdfDeliveryIssue,
    dataUrlToFile,
    formatRevisionRequestDate,
    getCaptureResumePhotoContext,
    getCaptureResumeText,
    getCustomerRevisionContextFromDraft,
    getDraftAttachmentPhotos,
    getDraftOriginalTranscript,
    getDraftScopeAssumptionsConfirmedAt,
    getEffectiveCustomerPaymentLink,
    getErrorMessage,
    getQuotaIssue,
    getRecordString,
    isCaptureOnlyDraftRecord,
    isShareCanceledError,
    parseCaptureIntent,
    parseGenerateWorkflow,
    parseProjectType,
    parseSourceLanguage,
    scrollElementIntoBottomSafeView,
} from "@/lib/estimates/composer"


const PaymentOptionModal = dynamic(() => import("@/components/payment-option-modal").then(mod => mod.PaymentOptionModal), { ssr: false })
const PDFPreviewModal = dynamic(() => import("@/components/pdf-preview-modal").then(mod => mod.PDFPreviewModal), { ssr: false })
const EmailModal = dynamic(() => import("@/components/email-modal").then(mod => mod.EmailModal), { ssr: false })
const SmsModal = dynamic(() => import("@/components/sms-modal").then(mod => mod.SmsModal), { ssr: false })
const ExcelImportModal = dynamic(() => import("@/components/excel-import-modal").then(mod => mod.ExcelImportModal), { ssr: false })
const ReceiptScanner = dynamic(() => import("@/components/receipt-scanner").then(mod => mod.ReceiptScanner), { ssr: false })
const SignaturePad = dynamic(() => import("@/components/signature-pad").then(mod => mod.SignaturePad), { ssr: false })

function NewEstimatePageContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const [step, setStep] = useState<Step>("input")

    // Data States
    const [images, setImages] = useState<File[]>([])
    const [previewUrls, setPreviewUrls] = useState<string[]>([])
    const [transcribedText, setTranscribedText] = useState("")
    const [, setAudioBlob] = useState<Blob | null>(null)
    const [estimate, setEstimate] = useState<Estimate | null>(null)

    // Client Load State
    const [isClientModalOpen, setIsClientModalOpen] = useState(false)
    const [availableClients, setAvailableClients] = useState<Client[]>([])

    // Signature State
    const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false)

    // UI States
    const [isSaving, setIsSaving] = useState(false)
    const [isSharing, setIsSharing] = useState(false)
    const [scopeAssumptionsConfirmedAt, setScopeAssumptionsConfirmedAt] = useState<string | null>(null)
    const [isPreparingAuthRedirect, setIsPreparingAuthRedirect] = useState<EstimateResumeIntent | null>(null)
    const [authenticatedResumeIntent, setAuthenticatedResumeIntent] = useState<{
        intent: EstimateResumeIntent
        expectsDraft: boolean
    } | null>(null)
    const [taxRate, setTaxRate] = useState(13)
    const [clientName, setClientName] = useState("")
    const [clientAddress, setClientAddress] = useState("")
    const [clientEmail, setClientEmail] = useState("")
    const [clientPhone, setClientPhone] = useState("")
    const [clientNotes, setClientNotes] = useState("")
    const [revisionContext, setRevisionContext] = useState<CustomerRevisionContext | null>(null)
    const [isClientContactEditorOpen, setIsClientContactEditorOpen] = useState(false)
    const [isInputClientDetailsOpen, setIsInputClientDetailsOpen] = useState(false)
    const [isResultContactEditorOpen, setIsResultContactEditorOpen] = useState(false)
    const [isResultClientDetailsOpen, setIsResultClientDetailsOpen] = useState(false)
    const [businessProfile, setBusinessProfile] = useState<BusinessInfo | undefined>(undefined)
    const [canCreateCustomerPortalLinks, setCanCreateCustomerPortalLinks] = useState(false)
    const [isPreviewOpen, setIsPreviewOpen] = useState(false)
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)
    const [isSmsModalOpen, setIsSmsModalOpen] = useState(false)
    const [isExcelModalOpen, setIsExcelModalOpen] = useState(false)
    const [isOffline, setIsOffline] = useState(false)
    const [pendingAudioId, setPendingAudioId] = useState<string | null>(null)
    const [projectType, setProjectType] = useState<ProjectType>('residential')
    const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>("auto")
    const [generateWorkflow, setGenerateWorkflow] = useState<GenerateWorkflow>("standard")
    const [photoContext, setPhotoContext] = useState("")
    const [paymentLink, setPaymentLink] = useState<string | null>(null)
    const [paymentLinkId, setPaymentLinkId] = useState<string | null>(null)
    const [paymentLinkType, setPaymentLinkType] = useState<'full' | 'deposit' | 'custom' | null>('full')
    const [isGeneratingPaymentLink, setIsGeneratingPaymentLink] = useState(false)
    const [includePaymentLink, setIncludePaymentLink] = useState(false)
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
    const [paymentLinkIssue, setPaymentLinkIssue] = useState<PaymentLinkIssue | null>(null)
    const [isCopyingReferral, setIsCopyingReferral] = useState(false)
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
    const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false)
    const [captureIntent, setCaptureIntent] = useState<CaptureIntent | null>(() => {
        const manualMode = searchParams.get("mode") === "manual"
        return manualMode ? "type" : parseCaptureIntent(searchParams.get("capture"))
    })
    const [showDemoTutorial, setShowDemoTutorial] = useState(false)
    const [billingUsageSnapshot, setBillingUsageSnapshot] = useState<BillingUsageSnapshot | null>(null)
    const [subscription, setSubscription] = useState<BillingSubscriptionStatusResponse | null>(null)
    const [quotaIssue, setQuotaIssue] = useState<QuotaIssue | null>(null)
    const [generationIssue, setGenerationIssue] = useState<GenerationIssue | null>(null)
    const [pdfDeliveryIssue, setPdfDeliveryIssue] = useState<PdfDeliveryIssue | null>(null)
    const [teamEstimateContext, setTeamEstimateContext] = useState<TeamEstimateDetailResponse["estimate"] | null>(null)
    const [teamEstimateSession, setTeamEstimateSession] = useState<TeamEstimateSessionResponse["session"] | null>(null)
    const [teamEstimateLoading, setTeamEstimateLoading] = useState(false)
    const [teamSessionMutating, setTeamSessionMutating] = useState(false)
    const [savedCaptureDraftFingerprint, setSavedCaptureDraftFingerprint] = useState("")

    const fileInputRef = useRef<HTMLInputElement>(null)
    const notesTextareaRef = useRef<HTMLTextAreaElement>(null)
    const draftMetaRef = useRef<{ id: string; estimateNumber: string; createdAt?: string } | null>(null)
    const aiOriginalItemsRef = useRef<EstimateItem[] | null>(null)
    const handledPaymentIntentRef = useRef(false)
    const handledReferralIntentRef = useRef(false)
    const handledApprovalLinkIntentRef = useRef(false)
    const suppressPostAuthDraftToastRef = useRef(false)
    const handledClientPrefillRef = useRef(false)
    const handledReceiptPrefillRef = useRef(false)
    const handledTimeEntryPrefillRef = useRef(false)
    const hasHandledUnsentCaptureRestoreRef = useRef(false)
    const canPersistUnsentCaptureDraftRef = useRef(false)
    const resultQuickActionsRef = useRef<HTMLDivElement>(null)
    const resultClientCardRef = useRef<HTMLDivElement>(null)
    const resultClientNameInputRef = useRef<HTMLInputElement>(null)
    const resultClientEmailInputRef = useRef<HTMLInputElement>(null)
    const hasPhotoEstimateAccess = subscription ? PHOTO_ESTIMATE_PRO_TIERS.has(subscription.planTier) : false
    const activeCaptureIntent = captureIntent ?? "voice"
    const captureCopy = CAPTURE_INTENT_COPY[activeCaptureIntent]
    const canGenerateEstimate = Boolean(transcribedText.trim() || images.length > 0)
    const trimmedClientName = clientName.trim()
    const trimmedClientNotes = clientNotes.trim()
    const trimmedClientEmail = clientEmail.trim()
    const trimmedClientPhone = clientPhone.trim()
    const hasClientContext = Boolean(trimmedClientName)
    const hasEmailDeliveryContact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedClientEmail)
    const hasSmsDeliveryContact = /^\+[1-9]\d{7,14}$/.test(trimmedClientPhone)
    const hasDeliveryContact = hasEmailDeliveryContact || hasSmsDeliveryContact
    const hasAnyDeliveryContactValue = Boolean(trimmedClientEmail || trimmedClientPhone)
    const hasInvalidDeliveryContactValue = Boolean(
        (trimmedClientEmail && !hasEmailDeliveryContact) || (trimmedClientPhone && !hasSmsDeliveryContact)
    )
    const captureNarrative = buildCaptureNarrative(transcribedText, photoContext)
    const {
        scopeDetailScore,
        scopeDetailStatusLabel,
        scopeDetailStatusClassName,
        scopeDetailMessage,
        scopeDetailQuickHelper,
        scopeReadinessLabel,
        scopeGuidancePrompts,
    } = useMemo(() => getScopeReadiness({
        scopeText: transcribedText,
        photoContext,
        photoCount: images.length,
        captureIntent: activeCaptureIntent,
    }), [activeCaptureIntent, images.length, photoContext, transcribedText])
    const clientReadinessLabel = hasClientContext ? trimmedClientName : "Client later"
    const deliveryReadinessLabel = hasDeliveryContact ? "Delivery ready" : "Before sending"
    const hasInputCaptureDraftContent = Boolean(
        transcribedText.trim()
        || photoContext.trim()
        || images.length > 0
        || clientName.trim()
        || clientAddress.trim()
        || clientEmail.trim()
        || clientPhone.trim()
        || clientNotes.trim()
    )
    const inputCaptureDraftFingerprint = useMemo(() => JSON.stringify({
        captureIntent: activeCaptureIntent,
        transcribedText,
        photoContext,
        generateWorkflow,
        sourceLanguage,
        projectType,
        clientName,
        clientAddress,
        clientEmail,
        clientPhone,
        clientNotes,
        clientDetailsOpen: isInputClientDetailsOpen,
        images: images.map((image) => `${image.name}:${image.size}:${image.lastModified}`),
    }), [
        activeCaptureIntent,
        clientAddress,
        clientEmail,
        clientName,
        clientNotes,
        clientPhone,
        generateWorkflow,
        images,
        isInputClientDetailsOpen,
        photoContext,
        projectType,
        sourceLanguage,
        transcribedText,
    ])
    const shouldShowClientContactFields = hasClientContext && (!hasDeliveryContact || hasInvalidDeliveryContactValue || isClientContactEditorOpen)
    const shouldShowInputClientDetailsFields = isInputClientDetailsOpen
    const shouldShowResultDeliveryContactFields = !hasDeliveryContact || hasInvalidDeliveryContactValue || isResultContactEditorOpen
    const generateCtaLabel = hasClientContext ? `Generate for ${trimmedClientName}` : "Generate Estimate"
    const shouldShowInlineClientGenerate = hasClientContext && canGenerateEstimate && generateWorkflow === "standard"
    const clientInputContextCard = hasClientContext ? (
        <ClientContextCard
            hasDeliveryContact={hasDeliveryContact}
            trimmedClientName={trimmedClientName}
            canGenerateEstimate={canGenerateEstimate}
            shouldShowInlineClientGenerate={shouldShowInlineClientGenerate}
            handleGenerateEstimate={handleGenerateEstimate}
            generateCtaLabel={generateCtaLabel}
            clientAddress={clientAddress}
            trimmedClientEmail={trimmedClientEmail}
            hasEmailDeliveryContact={hasEmailDeliveryContact}
            trimmedClientPhone={trimmedClientPhone}
            hasSmsDeliveryContact={hasSmsDeliveryContact}
            hasInvalidDeliveryContactValue={hasInvalidDeliveryContactValue}
            isClientContactEditorOpen={isClientContactEditorOpen}
            setIsClientContactEditorOpen={setIsClientContactEditorOpen}
            hasAnyDeliveryContactValue={hasAnyDeliveryContactValue}
            shouldShowClientContactFields={shouldShowClientContactFields}
            clientEmail={clientEmail}
            setClientEmail={setClientEmail}
            clientPhone={clientPhone}
            setClientPhone={setClientPhone}
            trimmedClientNotes={trimmedClientNotes}
        />
    ) : null
    const isTeamEstimateMode = Boolean(teamEstimateContext)
    const canEditTeamEstimate = !isTeamEstimateMode || Boolean(teamEstimateSession?.canEdit)
    const activeTeamEditorLabel = teamEstimateSession?.editor?.businessName
        || teamEstimateSession?.editor?.email
        || teamEstimateSession?.editor?.userId
        || "another teammate"
    const pdfBusinessProfile = useMemo(() => {
        if (!businessProfile) return undefined

        return {
            ...businessProfile,
            logo_url: hasPdfBrandingAccess(subscription?.planTier) ? businessProfile.logo_url : "",
            estimate_template_url: hasPdfTemplateAccess(subscription?.planTier) ? businessProfile.estimate_template_url : "",
        }
    }, [businessProfile, subscription?.planTier])

    const getOrCreateDraftMeta = useCallback(() => {
        if (!draftMetaRef.current) {
            draftMetaRef.current = {
                id: crypto.randomUUID(),
                estimateNumber: generateEstimateNumber(),
            }
        }
        return draftMetaRef.current
    }, [])

    const resetDraftMeta = useCallback(() => {
        draftMetaRef.current = null
    }, [])

    const resetPaymentLinkState = useCallback(() => {
        setIncludePaymentLink(false)
        setPaymentLink(null)
        setPaymentLinkId(null)
        setPaymentLinkType(null)
        setPaymentLinkIssue(null)
    }, [])

    const replaceComposerUrl = useCallback((url: string) => {
        if (typeof window === "undefined") return
        window.history.replaceState(null, "", url)
    }, [])

    const removeIntentFromComposerUrl = useCallback(() => {
        if (typeof window === "undefined") return

        const nextUrl = new URL(window.location.href)
        nextUrl.searchParams.delete("intent")
        replaceComposerUrl(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`)
    }, [replaceComposerUrl])

    const updateCaptureIntent = useCallback((intent: CaptureIntent) => {
        setCaptureIntent(intent)
        replaceComposerUrl(`/new-estimate?capture=${intent}`)
    }, [replaceComposerUrl])

    const handleAddScopeGuidancePrompt = useCallback((prompt: ScopeGuidancePrompt) => {
        setTranscribedText((currentText) => {
            const trimmedText = currentText.trimEnd()
            return trimmedText ? `${trimmedText}\n${prompt.template}` : prompt.template
        })

        window.requestAnimationFrame(() => {
            notesTextareaRef.current?.focus()
        })
    }, [])

    const openManualEntry = useCallback(() => {
        setCaptureIntent("type")
        setStep("verifying")
        replaceComposerUrl("/new-estimate?mode=manual")
    }, [replaceComposerUrl])

    const clearUnsentCaptureDraft = useCallback(() => {
        if (typeof window === "undefined") return
        window.localStorage.removeItem(UNSENT_CAPTURE_DRAFT_KEY)
    }, [])

    const restoreUnsentCaptureDraft = useCallback((options: { requestedCaptureIntent?: CaptureIntent | null } = {}) => {
        if (typeof window === "undefined") return false

        const rawValue = window.localStorage.getItem(UNSENT_CAPTURE_DRAFT_KEY)
        if (!rawValue) return false

        try {
            const parsedValue: unknown = JSON.parse(rawValue)
            if (!parsedValue || typeof parsedValue !== "object" || Array.isArray(parsedValue)) {
                clearUnsentCaptureDraft()
                return false
            }

            const record = parsedValue as Record<string, unknown>
            if (record.version !== 1) {
                clearUnsentCaptureDraft()
                return false
            }

            const updatedAt = getRecordString(record, "updatedAt")
            const updatedAtTime = Date.parse(updatedAt)
            if (!updatedAt || Number.isNaN(updatedAtTime) || Date.now() - updatedAtTime > UNSENT_CAPTURE_DRAFT_MAX_AGE_MS) {
                clearUnsentCaptureDraft()
                return false
            }

            const restoredTranscribedText = getRecordString(record, "transcribedText")
            const restoredPhotoContext = getRecordString(record, "photoContext")
            const restoredClientName = getRecordString(record, "clientName")
            const restoredClientAddress = getRecordString(record, "clientAddress")
            const restoredClientEmail = getRecordString(record, "clientEmail")
            const restoredClientPhone = getRecordString(record, "clientPhone")
            const restoredClientNotes = getRecordString(record, "clientNotes")
            const hasRestorableDraft = Boolean(
                restoredTranscribedText.trim()
                || restoredPhotoContext.trim()
                || restoredClientName.trim()
                || restoredClientAddress.trim()
                || restoredClientEmail.trim()
                || restoredClientPhone.trim()
                || restoredClientNotes.trim()
            )

            if (!hasRestorableDraft) {
                clearUnsentCaptureDraft()
                return false
            }

            const restoredCaptureIntent = parseCaptureIntent(getRecordString(record, "captureIntent")) ?? "type"
            if (options.requestedCaptureIntent && restoredCaptureIntent !== options.requestedCaptureIntent) {
                return false
            }

            const restoredGenerateWorkflow = parseGenerateWorkflow(record.generateWorkflow)
            const restoredClientDetailsOpen = record.clientDetailsOpen === true || Boolean(
                restoredClientAddress.trim()
                || restoredClientEmail.trim()
                || restoredClientPhone.trim()
                || restoredClientNotes.trim()
            )

            setCaptureIntent(restoredCaptureIntent)
            setTranscribedText(restoredTranscribedText)
            setPhotoContext(restoredPhotoContext)
            setGenerateWorkflow(restoredGenerateWorkflow)
            setSourceLanguage(parseSourceLanguage(record.sourceLanguage))
            setProjectType(parseProjectType(record.projectType))
            setClientName(restoredClientName)
            setClientAddress(restoredClientAddress)
            setClientEmail(restoredClientEmail)
            setClientPhone(restoredClientPhone)
            setClientNotes(restoredClientNotes)
            setIsInputClientDetailsOpen(restoredClientDetailsOpen)
            setStep("input")
            toast("Recovered unsent field notes from this device.", "info")
            return true
        } catch (error) {
            console.error("Failed to restore unsent capture draft:", error)
            clearUnsentCaptureDraft()
            return false
        }
    }, [clearUnsentCaptureDraft])

    const redirectToLoginForTeamEstimate = useCallback((estimateId: string) => {
        const params = new URLSearchParams({
            next: `/new-estimate?teamEstimateId=${estimateId}`,
            intent: "team-edit",
        })
        router.push(`/login?${params.toString()}`)
    }, [router])

    const loadDraftIntoComposer = useCallback((draft: Record<string, unknown>, options?: { tutorial?: boolean; toastMessage?: string; preserveDraftMeta?: boolean }) => {
        const draftId = typeof draft.id === "string" ? draft.id : ""
        const estimateNumber = typeof draft.estimateNumber === "string" ? draft.estimateNumber : ""
        if (options?.preserveDraftMeta && draftId && estimateNumber) {
            draftMetaRef.current = {
                id: draftId,
                estimateNumber,
                createdAt: typeof draft.createdAt === "string" ? draft.createdAt : undefined,
            }
        } else {
            resetDraftMeta()
        }
        clearUnsentCaptureDraft()
        resetPaymentLinkState()
        const draftClientName = typeof draft.clientName === "string" ? draft.clientName : ""
        const draftClientAddress = typeof draft.clientAddress === "string" ? draft.clientAddress : ""
        const draftClientEmail = typeof draft.clientEmail === "string" ? draft.clientEmail : ""
        const draftClientPhone = typeof draft.clientPhone === "string" ? draft.clientPhone : ""
        const draftClientNotes = typeof draft.clientNotes === "string" ? draft.clientNotes : ""
        const draftTaxRate = typeof draft.taxRate === "number" ? draft.taxRate : 13

        if (isCaptureOnlyDraftRecord(draft)) {
            const attachmentPhotos = getDraftAttachmentPhotos(draft)
            const photoEntries = attachmentPhotos
                .map((url, index) => ({ file: dataUrlToFile(url, index), url }))
                .filter((entry): entry is { file: File; url: string } => Boolean(entry.file))
            const resumedPhotos = photoEntries.map((entry) => entry.file)
            const resumedPreviewUrls = photoEntries.map((entry) => entry.url)
            const resumedTranscript = getCaptureResumeText(draft)

            aiOriginalItemsRef.current = null
            setEstimate(null)
            setClientName(draftClientName)
            setClientAddress(draftClientAddress)
            setClientEmail(draftClientEmail)
            setClientPhone(draftClientPhone)
            setClientNotes(draftClientNotes)
            setRevisionContext(null)
            setIsClientContactEditorOpen(false)
            setIsInputClientDetailsOpen(Boolean(draftClientName || draftClientAddress || draftClientEmail || draftClientPhone || draftClientNotes))
            setIsResultContactEditorOpen(false)
            setIsResultClientDetailsOpen(false)
            setTaxRate(draftTaxRate)
            setAudioBlob(null)
            setImages(resumedPhotos)
            setPreviewUrls(resumedPreviewUrls)
            setTranscribedText(resumedTranscript)
            setGenerateWorkflow(resumedPhotos.length > 0 ? "photo_estimate" : "standard")
            setPhotoContext(getCaptureResumePhotoContext(draft))
            setCaptureIntent(resumedPhotos.length > 0 && !resumedTranscript.trim() ? "photos" : "type")
            setSourceLanguage("auto")
            setProjectType("residential")
            setScopeAssumptionsConfirmedAt(null)
            setStep("input")
            setShowDemoTutorial(false)

            toast("Field capture loaded. Generate when ready.", "success")
            return
        }

        const draftOriginalTranscript = getDraftOriginalTranscript(draft)

        aiOriginalItemsRef.current = null
        setEstimate(normalizeEstimatePayload(draft))
        setClientName(draftClientName)
        setClientAddress(draftClientAddress)
        setClientEmail(draftClientEmail)
        setClientPhone(draftClientPhone)
        setClientNotes(draftClientNotes)
        setRevisionContext(getCustomerRevisionContextFromDraft(draft))
        setIsClientContactEditorOpen(false)
        setIsInputClientDetailsOpen(false)
        setIsResultContactEditorOpen(false)
        setIsResultClientDetailsOpen(false)
        setTaxRate(draftTaxRate)
        if (typeof draft.paymentLink === "string" && draft.paymentLink.trim()) {
            setIncludePaymentLink(true)
            setPaymentLink(draft.paymentLink)
            setPaymentLinkId(typeof draft.paymentLinkId === "string" ? draft.paymentLinkId : null)
            setPaymentLinkType(
                draft.paymentLinkType === "deposit" || draft.paymentLinkType === "custom" || draft.paymentLinkType === "full"
                    ? draft.paymentLinkType
                    : "full"
            )
        }
        setAudioBlob(null)
        setImages([])
        setPreviewUrls([])
        setTranscribedText(draftOriginalTranscript)
        setGenerateWorkflow("standard")
        setPhotoContext(getCaptureResumePhotoContext(draft))
        setScopeAssumptionsConfirmedAt(getDraftScopeAssumptionsConfirmedAt(draft))
        setStep("result")
        setShowDemoTutorial(Boolean(options?.tutorial))

        if (options?.toastMessage) {
            toast(options.toastMessage, "success")
        }
    }, [clearUnsentCaptureDraft, resetDraftMeta, resetPaymentLinkState])

    const applyTeamEstimateToComposer = useCallback((detail: TeamEstimateDetailResponse["estimate"]) => {
        draftMetaRef.current = {
            id: detail.estimateId,
            estimateNumber: detail.estimateNumber,
        }
        clearUnsentCaptureDraft()
        resetPaymentLinkState()
        setTeamEstimateContext(detail)
        setRevisionContext(null)
        aiOriginalItemsRef.current = null
        setEstimate({
            items: detail.items as EstimateItem[],
            ...(detail.sections && detail.sections.length > 0 ? { sections: detail.sections as EstimateSection[] } : {}),
            summary_note: detail.summary_note,
            status: detail.status,
        })
        setClientName(detail.clientName)
        setClientAddress(detail.clientAddress)
        setClientEmail(detail.clientEmail || "")
        setClientPhone(detail.clientPhone || "")
        setClientNotes(detail.clientNotes || "")
        setIsClientContactEditorOpen(false)
        setIsInputClientDetailsOpen(false)
        setIsResultContactEditorOpen(false)
        setIsResultClientDetailsOpen(false)
        setTaxRate(detail.taxRate)
        setAudioBlob(null)
        setImages([])
        setPreviewUrls([])
        setTranscribedText("")
        setGenerateWorkflow("standard")
        setPhotoContext("")
        setScopeAssumptionsConfirmedAt(null)
        setShowDemoTutorial(false)
        setStep("result")
    }, [clearUnsentCaptureDraft, resetPaymentLinkState])

    const refreshTeamEstimateSession = useCallback(async (estimateId: string) => {
        const session = await getTeamEstimateSession(estimateId)
        setTeamEstimateSession(session.session)
        return session.session
    }, [])

    const loadTeamEstimate = useCallback(async (estimateId: string) => {
        setTeamEstimateLoading(true)
        try {
            const detail = await getTeamEstimateDetail(estimateId)
            applyTeamEstimateToComposer(detail.estimate)
            const session = await refreshTeamEstimateSession(estimateId)
            if (!session.active) {
                toast("Team estimate loaded. Claim editing when you're ready to make changes.", "info")
            }
        } catch (error: unknown) {
            const errorMessage = getErrorMessage(error, "Failed to open Team estimate.")
            if (errorMessage.toLowerCase().includes("log in required")) {
                redirectToLoginForTeamEstimate(estimateId)
                return
            }
            toast(errorMessage, "error")
        } finally {
            setTeamEstimateLoading(false)
        }
    }, [applyTeamEstimateToComposer, redirectToLoginForTeamEstimate, refreshTeamEstimateSession])

    const handleTeamSessionAction = useCallback(async (action: "claim" | "heartbeat" | "release" | "takeover") => {
        if (!teamEstimateContext) return
        setTeamSessionMutating(true)
        try {
            const result = await mutateTeamEstimateSession(teamEstimateContext.estimateId, action)
            setTeamEstimateSession(result.session)

            if (action === "claim") {
                toast("You now hold the Team editing session.", "success")
            } else if (action === "takeover") {
                toast("Team editing session taken over.", "warning")
            } else if (action === "release") {
                toast("Team editing session released.", "info")
            }
        } catch (error: unknown) {
            toast(getErrorMessage(error, "Failed to update Team editing session."), "error")
        } finally {
            setTeamSessionMutating(false)
        }
    }, [teamEstimateContext])

    const handleExitDemoTutorial = useCallback(() => {
        resetDraftMeta()
        clearUnsentCaptureDraft()
        resetPaymentLinkState()
        aiOriginalItemsRef.current = null
        setEstimate(null)
        setClientName("")
        setClientAddress("")
        setClientEmail("")
        setClientPhone("")
        setClientNotes("")
        setRevisionContext(null)
        setIsClientContactEditorOpen(false)
        setIsInputClientDetailsOpen(false)
        setIsResultContactEditorOpen(false)
        setIsResultClientDetailsOpen(false)
        setImages([])
        setPreviewUrls([])
        setTranscribedText("")
        setAudioBlob(null)
        setShowDemoTutorial(false)
        setStep("input")
        setTaxRate(businessProfile?.tax_rate ?? 13)
        replaceComposerUrl("/new-estimate")
    }, [businessProfile?.tax_rate, clearUnsentCaptureDraft, replaceComposerUrl, resetDraftMeta, resetPaymentLinkState])

    const handleDismissDemoTutorial = useCallback(() => {
        setShowDemoTutorial(false)
        replaceComposerUrl("/new-estimate")
    }, [replaceComposerUrl])

    const fileToDataUrl = (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.readAsDataURL(file)
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = (error) => reject(error)
        })
    }

    // Load business profile and check for duplicate data
    useEffect(() => {
        const tutorialMode = searchParams.get("tutorial") === "1"
        const manualMode = searchParams.get("mode") === "manual"
        const requestedCaptureIntent = parseCaptureIntent(searchParams.get("capture"))
        const draftId = searchParams.get("draftId")?.trim() || ""
        const postAuthIntent = searchParams.get("intent")?.trim() || ""
        const shouldSuppressDraftToast = Boolean(postAuthIntent) || suppressPostAuthDraftToastRef.current
        if (postAuthIntent) {
            suppressPostAuthDraftToastRef.current = true
        }
        const teamEstimateId = searchParams.get("teamEstimateId")?.trim() || ""
        const hasClientPrefill = searchParams.get("client") === "1"
        const hasReceiptPrefill = searchParams.get("receipt") === "1"
        const hasTimeEntryPrefill = searchParams.get("time") === "1"
        const markUnsentCaptureRestoreHandled = (canPersist = true) => {
            hasHandledUnsentCaptureRestoreRef.current = true
            canPersistUnsentCaptureDraftRef.current = canPersist
        }
        setShowDemoTutorial(tutorialMode)
        setCaptureIntent(manualMode ? "type" : requestedCaptureIntent)

        const profile = getProfile()
        if (profile) {
            setBusinessProfile(profile)
            setTaxRate(profile.tax_rate ?? 13)
        }

        // Check for duplicate estimate from history page
        const duplicateData = localStorage.getItem(DUPLICATE_ESTIMATE_KEY)
        if (duplicateData) {
            try {
                const data = JSON.parse(duplicateData)
                loadDraftIntoComposer(data, {
                    tutorial: tutorialMode,
                    toastMessage: tutorialMode ? undefined : "Estimate duplicated! Edit and save.",
                })
                localStorage.removeItem(DUPLICATE_ESTIMATE_KEY)
            } catch (e) {
                console.error('Failed to load duplicate data:', e)
                localStorage.removeItem(DUPLICATE_ESTIMATE_KEY)
            }
            markUnsentCaptureRestoreHandled()
            return
        }

        if (tutorialMode) {
            loadDraftIntoComposer(createDemoEstimateDraft(), {
                tutorial: true,
            })
            markUnsentCaptureRestoreHandled()
            return
        }

        if (draftId) {
            markUnsentCaptureRestoreHandled(false)
            void getEstimates().then((savedEstimates) => {
                const savedDraft = savedEstimates.find((savedEstimate) => savedEstimate.id === draftId)
                if (!savedDraft) {
                    suppressPostAuthDraftToastRef.current = false
                    toast("Saved draft was not found on this device.", "error")
                    replaceComposerUrl("/new-estimate")
                    return
                }

                loadDraftIntoComposer({ ...savedDraft }, {
                    preserveDraftMeta: true,
                    toastMessage: shouldSuppressDraftToast ? undefined : "Draft loaded. Edits will update the saved estimate.",
                })
                suppressPostAuthDraftToastRef.current = false
            }).finally(() => {
                canPersistUnsentCaptureDraftRef.current = true
            })
            return
        }

        if (hasClientPrefill) {
            if (!handledClientPrefillRef.current) {
                handledClientPrefillRef.current = true
                const prefill = consumeClientEstimatePrefill()

                if (prefill) {
                    setClientName(prefill.name)
                    setClientAddress(prefill.address || "")
                    setClientEmail(prefill.email || "")
                    setClientPhone(prefill.phone || "")
                    setClientNotes(prefill.notes || "")
                    setIsClientContactEditorOpen(false)
                    setIsInputClientDetailsOpen(false)
                    setIsResultContactEditorOpen(false)
                    setIsResultClientDetailsOpen(false)
                } else {
                    toast("Client details were not available. You can still start a quote.", "warning")
                }

                replaceComposerUrl("/new-estimate?capture=type")
            }

            markUnsentCaptureRestoreHandled()
            return
        }

        if (hasReceiptPrefill) {
            if (!handledReceiptPrefillRef.current) {
                handledReceiptPrefillRef.current = true
                const prefill = consumeReceiptEstimatePrefill()

                if (prefill) {
                    setTranscribedText(formatReceiptEstimateNotes(prefill))
                    toast("Receipt loaded. Add job context before generating.", "success")
                } else {
                    toast("Receipt details were not available. You can still start a quote.", "warning")
                }

                replaceComposerUrl("/new-estimate?capture=type")
            }

            markUnsentCaptureRestoreHandled()
            return
        }

        if (hasTimeEntryPrefill) {
            if (!handledTimeEntryPrefillRef.current) {
                handledTimeEntryPrefillRef.current = true
                const prefill = consumeTimeEntryEstimatePrefill()

                if (prefill) {
                    setTranscribedText(formatTimeEntryEstimateNotes(prefill))
                    toast("Time entry loaded. Add materials or scope before generating.", "success")
                } else {
                    toast("Time entry details were not available. You can still start a quote.", "warning")
                }

                replaceComposerUrl("/new-estimate?capture=type")
            }

            markUnsentCaptureRestoreHandled()
            return
        }

        if (manualMode) {
            setStep("verifying")
            markUnsentCaptureRestoreHandled()
            return
        }

        if (teamEstimateId) {
            markUnsentCaptureRestoreHandled(false)
            void loadTeamEstimate(teamEstimateId).finally(() => {
                canPersistUnsentCaptureDraftRef.current = true
            })
            return
        }

        if (!hasHandledUnsentCaptureRestoreRef.current) {
            restoreUnsentCaptureDraft({ requestedCaptureIntent })
            hasHandledUnsentCaptureRestoreRef.current = true
        }
        canPersistUnsentCaptureDraftRef.current = true
    }, [loadDraftIntoComposer, loadTeamEstimate, replaceComposerUrl, restoreUnsentCaptureDraft, searchParams])

    useEffect(() => {
        if (!canPersistUnsentCaptureDraftRef.current) return
        if (estimate || (step !== "input" && step !== "verifying")) return

        const draftPayload: UnsentCaptureDraft = {
            version: 1,
            updatedAt: new Date().toISOString(),
            captureIntent: activeCaptureIntent,
            transcribedText,
            photoContext,
            generateWorkflow,
            sourceLanguage,
            projectType,
            clientName,
            clientAddress,
            clientEmail,
            clientPhone,
            clientNotes,
            clientDetailsOpen: isInputClientDetailsOpen,
        }
        const hasDraftContent = Boolean(
            transcribedText.trim()
            || photoContext.trim()
            || clientName.trim()
            || clientAddress.trim()
            || clientEmail.trim()
            || clientPhone.trim()
            || clientNotes.trim()
        )

        const saveTimer = window.setTimeout(() => {
            try {
                if (!hasDraftContent || inputCaptureDraftFingerprint === savedCaptureDraftFingerprint) {
                    clearUnsentCaptureDraft()
                    return
                }

                window.localStorage.setItem(UNSENT_CAPTURE_DRAFT_KEY, JSON.stringify(draftPayload))
            } catch (error) {
                console.error("Failed to save unsent capture draft:", error)
            }
        }, 250)

        return () => window.clearTimeout(saveTimer)
    }, [
        activeCaptureIntent,
        clearUnsentCaptureDraft,
        clientAddress,
        clientEmail,
        clientName,
        clientNotes,
        clientPhone,
        estimate,
        generateWorkflow,
        inputCaptureDraftFingerprint,
        isInputClientDetailsOpen,
        photoContext,
        projectType,
        savedCaptureDraftFingerprint,
        sourceLanguage,
        step,
        transcribedText,
    ])

    useEffect(() => {
        if (step !== "input" || activeCaptureIntent !== "type") return

        const focusTimer = window.setTimeout(() => {
            notesTextareaRef.current?.focus()
        }, 0)

        return () => window.clearTimeout(focusTimer)
    }, [activeCaptureIntent, step])

    const handleLoadDemoQuote = useCallback(() => {
        loadDraftIntoComposer(createDemoEstimateDraft(), {
            tutorial: true,
        })
        replaceComposerUrl("/new-estimate?tutorial=1")
    }, [loadDraftIntoComposer, replaceComposerUrl])

    const openClientLoadDialog = useCallback(async () => {
        try {
            const clients = await getClients()
            setAvailableClients(clients)
            setIsClientModalOpen(true)
        } catch {
            toast("Saved clients could not be loaded.", "error")
        }
    }, [])

    useEffect(() => {
        if (!teamEstimateContext || !teamEstimateSession?.ownedByCaller) return

        const intervalId = window.setInterval(() => {
            void handleTeamSessionAction("heartbeat")
        }, 25_000)

        return () => window.clearInterval(intervalId)
    }, [handleTeamSessionAction, teamEstimateContext, teamEstimateSession?.ownedByCaller])

    // Offline detection and online recovery for pending audio
    useEffect(() => {
        setIsOffline(!navigator.onLine)

        const handleOnline = async () => {
            setIsOffline(false)

            // Check for pending audio to process
            try {
                const pending = await getUnprocessedAudio()
                if (pending.length > 0) {
                    const headers = await withAuthHeaders()
                    toast(`🔄 Processing ${pending.length} saved recording(s)...`, "info")

                    for (const audio of pending) {
                        try {
                            const formData = new FormData()
                            formData.append("file", audio.blob, "recording.webm")
                            formData.append("languageHint", sourceLanguage)

                            const response = await fetch("/api/transcribe", {
                                method: "POST",
                                headers,
                                body: formData,
                            })

                            if (response.status === 402) {
                                const issue = getQuotaIssue("transcribe")
                                setQuotaIssue(issue)
                                toast(issue.toastMessage, "warning")
                                continue
                            }

                            if (response.ok) {
                                const data = await response.json()
                                setQuotaIssue(null)
                                // If this page has the matching pending audio, update state
                                if (audio.id === pendingAudioId) {
                                    setTranscribedText(data.text)
                                    toast("Your recording was transcribed.", "success")
                                }
                                await deletePendingAudio(audio.id)
                            }
                        } catch (err) {
                            console.error("Failed to process pending audio:", err)
                        }
                    }
                }
            } catch (error) {
                console.error("Error processing pending audio:", error)
            }
        }

        const handleOffline = () => {
            setIsOffline(true)
        }

        window.addEventListener('online', handleOnline)
        window.addEventListener('offline', handleOffline)

        return () => {
            window.removeEventListener('online', handleOnline)
            window.removeEventListener('offline', handleOffline)
        }
    }, [pendingAudioId, sourceLanguage])

    useEffect(() => {
        if (handledPaymentIntentRef.current) return
        if (typeof window === "undefined") return
        const params = new URLSearchParams(window.location.search)
        const intent = params.get("intent")
        if (intent !== "payment-link") return
        handledPaymentIntentRef.current = true
        const expectsDraft = Boolean(params.get("draftId"))

        void (async () => {
            const headers = await withAuthHeaders()
            if (!headers.authorization) {
                toast("Sign in to continue with payment link setup.", "warning")
                return
            }

            setAuthenticatedResumeIntent({ intent: "payment-link", expectsDraft })
        })()

        removeIntentFromComposerUrl()
    }, [removeIntentFromComposerUrl])

    useEffect(() => {
        if (handledReferralIntentRef.current) return
        if (typeof window === "undefined") return
        const params = new URLSearchParams(window.location.search)
        const intent = params.get("intent")
        if (intent !== "referral-invite") return
        handledReferralIntentRef.current = true
        const expectsDraft = Boolean(params.get("draftId"))

        void (async () => {
            const headers = await withAuthHeaders()
            if (!headers.authorization) {
                toast("Sign in to unlock referral invites.", "warning")
                return
            }

            setAuthenticatedResumeIntent({ intent: "referral-invite", expectsDraft })
        })()

        removeIntentFromComposerUrl()
    }, [removeIntentFromComposerUrl])

    useEffect(() => {
        if (handledApprovalLinkIntentRef.current) return
        if (typeof window === "undefined") return
        const params = new URLSearchParams(window.location.search)
        const intent = params.get("intent")
        if (intent !== "approval-link") return
        handledApprovalLinkIntentRef.current = true
        const expectsDraft = Boolean(params.get("draftId"))

        void (async () => {
            const headers = await withAuthHeaders()
            if (!headers.authorization) {
                toast("Sign in to include customer approval links.", "warning")
                return
            }

            setCanCreateCustomerPortalLinks(true)
            setAuthenticatedResumeIntent({ intent: "approval-link", expectsDraft })
        })()

        removeIntentFromComposerUrl()
    }, [removeIntentFromComposerUrl])

    useEffect(() => {
        if (!authenticatedResumeIntent) return

        if (authenticatedResumeIntent.expectsDraft && (!estimate || step !== "result")) {
            return
        }

        if (!estimate || step !== "result") {
            setCaptureIntent("type")
            const resumeMessage = authenticatedResumeIntent.intent === "payment-link"
                ? "Login confirmed. Add job details to continue payment setup."
                : authenticatedResumeIntent.intent === "referral-invite"
                    ? "Login confirmed. Add job details to create referral invites."
                    : "Login confirmed. Add job details to include approval links."
            toast(
                resumeMessage,
                "success"
            )
            setAuthenticatedResumeIntent(null)
            return
        }

        if (authenticatedResumeIntent.intent === "payment-link") {
            toast("Login confirmed. Continue payment link setup.", "success")
            setIsPaymentModalOpen(true)
        } else if (authenticatedResumeIntent.intent === "referral-invite") {
            toast("Login confirmed. Referral invites are ready to copy.", "success")
            window.setTimeout(() => {
                document
                    .querySelector('[data-testid="handoff-actions-card"]')
                    ?.scrollIntoView({ behavior: "smooth", block: "center" })
            }, 0)
        } else {
            setCanCreateCustomerPortalLinks(true)
            toast("Login confirmed. Approval links will be included when you send.", "success")
            window.setTimeout(() => {
                document
                    .querySelector('[data-testid="result-primary-actions"]')
                    ?.scrollIntoView({ behavior: "smooth", block: "center" })
            }, 0)
        }

        setAuthenticatedResumeIntent(null)
    }, [authenticatedResumeIntent, estimate, step])

    useEffect(() => {
        let active = true

        const refreshCustomerPortalAuth = async () => {
            const headers = await withAuthHeaders()
            if (active) {
                setCanCreateCustomerPortalLinks(Boolean(headers.authorization))
            }
        }

        void refreshCustomerPortalAuth()

        return () => {
            active = false
        }
    }, [])

    useEffect(() => {
        let isCancelled = false

        const loadBillingUsageSnapshot = async () => {
            try {
                const [usageResult, subscriptionResult] = await Promise.all([
                    getBillingUsageSnapshot(),
                    getBillingSubscriptionStatus(),
                ])

                if (isCancelled) return

                setSubscription(subscriptionResult)

                if (!usageResult.authorized) {
                    setBillingUsageSnapshot(null)
                    return
                }

                const snapshot = usageResult.snapshot
                setBillingUsageSnapshot(snapshot?.planTier === "free" ? snapshot : null)
            } catch (error) {
                console.error("Failed to load free tier usage banner:", error)
                if (!isCancelled) {
                    setBillingUsageSnapshot(null)
                    setSubscription(null)
                }
            }
        }

        void loadBillingUsageSnapshot()

        return () => {
            isCancelled = true
        }
    }, [])

    useEffect(() => {
        if (generateWorkflow === "photo_estimate" && !hasPhotoEstimateAccess) {
            setGenerateWorkflow("standard")
        }
    }, [generateWorkflow, hasPhotoEstimateAccess])

    const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
        if (files.length > 0) {
            setCaptureIntent("photos")
            setImages(prev => [...prev, ...files])
            const newUrls = files.map(file => URL.createObjectURL(file))
            setPreviewUrls(prev => [...prev, ...newUrls])
        }
    }

    const handlePhotoCaptureClick = () => {
        updateCaptureIntent("photos")
        fileInputRef.current?.click()
    }

    const handleVoiceCaptureClick = () => {
        updateCaptureIntent("voice")
    }

    const handleTypeCaptureClick = () => {
        updateCaptureIntent("type")
        notesTextareaRef.current?.focus()
    }

    const handleSelectGenerateWorkflow = (nextWorkflow: GenerateWorkflow) => {
        if (nextWorkflow === "photo_estimate" && !hasPhotoEstimateAccess) {
            toast("Photo Estimate is available on Pro or Team.", "info")
            router.push("/pricing")
            return
        }

        setGenerateWorkflow(nextWorkflow)
    }

    const handleRemoveImage = (index: number) => {
        setImages(prev => prev.filter((_, i) => i !== index))
        setPreviewUrls(prev => {
            const newUrls = prev.filter((_, i) => i !== index)
            URL.revokeObjectURL(prev[index])
            return newUrls
        })
        if (fileInputRef.current) fileInputRef.current.value = ""
    }

    const handleAudioCaptured = async (blob: Blob) => {
        setAudioBlob(blob)

        // Check if offline
        if (!navigator.onLine) {
            // Save audio to IndexedDB for later processing
            try {
                const audioId = crypto.randomUUID()
                await savePendingAudio({
                    id: audioId,
                    blob: blob,
                    mimeType: 'audio/webm'
                })
                setPendingAudioId(audioId)
                toast("Offline: audio saved. Will process when online.", "info")
                setStep("verifying") // Let user type manually
            } catch (error) {
                console.error("Failed to save audio offline:", error)
                toast("Failed to save audio. Please try again.", "error")
            }
            return
        }

        // Online - process immediately
        setStep("transcribing")
        setQuotaIssue(null)

        try {
            const formData = new FormData()
            formData.append("file", blob, "recording.webm")
            formData.append("languageHint", sourceLanguage)
            const headers = await withAuthHeaders()

            const response = await fetch("/api/transcribe", {
                method: "POST",
                headers,
                body: formData,
            })

            if (response.status === 402) {
                const issue = getQuotaIssue("transcribe")
                setQuotaIssue(issue)
                throw new Error(issue.toastMessage)
            }

            if (!response.ok) throw new Error("Transcription failed")

            const data = await response.json()
            setQuotaIssue(null)
            setTranscribedText(data.text)
            setStep("verifying")
        } catch (error) {
            console.error(error)
            const message = error instanceof Error
                ? error.message
                : "Transcription failed. Please try again or type manually."
            toast(message, "error")
            setStep("verifying") // Go to verify anyway so user can type
        }
    }

    async function handleGenerateEstimate() {
        // Check network first
        if (!navigator.onLine) {
            setGenerationIssue(buildGenerationIssue("network"))
            toast("No internet connection. Please connect and try again.", "warning")
            return
        }

        if (generateWorkflow === "photo_estimate" && images.length === 0) {
            toast("Add at least one jobsite photo to run Photo Estimate.", "warning")
            return
        }

        setScopeAssumptionsConfirmedAt(null)
        setQuotaIssue(null)
        setGenerationIssue(null)
        setStep("generating")
        let generatedQuotaIssue: QuotaIssue | null = null
        try {
            const base64Images = await Promise.all(images.map(fileToDataUrl))

            // Load price list for AI
            const priceListItemsForAI = selectPriceListForAI(await getPriceList())
            const priceListForAI = formatPriceListForAI(priceListItemsForAI)
            const headers = await withAuthHeaders({ "Content-Type": "application/json" })

            const response = await fetch("/api/generate", {
                method: "POST",
                headers,
                body: JSON.stringify({
                    images: base64Images,
                    notes: captureNarrative,
                    sourceLanguage,
                    projectType,
                    workflow: generateWorkflow,
                    ...(generateWorkflow === "photo_estimate" && photoContext.trim()
                        ? { photoContext: photoContext.trim() }
                        : {}),
                    userProfile: businessProfile ? {
                        city: businessProfile.address?.split(',')[0] || undefined,
                        country: countryForStateProvince(businessProfile.state_province),
                        taxRate: businessProfile.tax_rate ?? 13,
                        businessName: businessProfile.business_name || "Our Company",
                        priceList: priceListForAI
                    } : { priceList: priceListForAI }
                }),
            })

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}))
                const status = response.status

                if (status === 429) {
                    throw new Error("Too many requests. Please wait a moment and try again.")
                } else if (status === 402) {
                    if (generateWorkflow === "photo_estimate") {
                        throw new Error("Photo Estimate requires a Pro or Team plan.")
                    }

                    const issue = getQuotaIssue("generate")
                    generatedQuotaIssue = issue
                    setQuotaIssue(issue)
                    throw new Error(issue.toastMessage)
                } else if (status === 401 || status === 403) {
                    throw new Error(
                        generateWorkflow === "photo_estimate"
                            ? "Log in with a Pro or Team account to use Photo Estimate."
                            : "API key issue. Please check your configuration."
                    )
                } else if (status >= 500) {
                    throw new Error("Server error. Please try again in a few moments.")
                } else {
                    throw new Error(errorData.error || "Failed to generate estimate.")
                }
            }

            const data = await response.json()
            clearUnsentCaptureDraft()
            setQuotaIssue(null)
            setGenerationIssue(null)
            setPdfDeliveryIssue(null)
            const generatedEstimate = enforcePriceListPricing(
                normalizeEstimatePayload(data),
                priceListItemsForAI,
                captureNarrative
            )
            aiOriginalItemsRef.current = getAllItemsFromEstimate(generatedEstimate)
            setEstimate(generatedEstimate)
            setStep("result")
        } catch (error: unknown) {
            console.error("Generate error:", error)

            // Determine error type for better messaging
            const generationErrorMessage = getErrorMessage(error, "Failed to generate estimate.")
            const isNetworkError =
                generationErrorMessage.includes("fetch") ||
                generationErrorMessage.includes("network")
            const errorMessage = isNetworkError
                ? "Network error. Check your connection and try again."
                : generationErrorMessage

            if (generatedQuotaIssue) {
                setGenerationIssue(null)
            } else {
                setGenerationIssue(buildGenerationIssue(errorMessage))
            }
            toast(errorMessage, "error")
            setStep("verifying")
        }
    }

    async function handleSaveCaptureDraft() {
        if (!hasInputCaptureDraftContent) {
            toast("Add field notes, photos, or client details before saving.", "warning")
            return
        }

        setIsSaving(true)
        try {
            const nowIso = new Date().toISOString()
            const draftMeta = getOrCreateDraftMeta()
            const attachmentPhotos = await Promise.all(images.map(fileToDataUrl))
            const summaryParts = [
                transcribedText.trim(),
                photoContext.trim()
                    ? `Photo context: ${photoContext.trim()}`
                    : "",
                !transcribedText.trim() && images.length > 0
                    ? `${images.length} jobsite photo${images.length === 1 ? "" : "s"} captured before AI draft.`
                    : "",
            ].filter(Boolean)
            const summaryNote = summaryParts.length > 0
                ? summaryParts.join("\n\n")
                : "Field notes captured before AI draft."
            const captureDraft: LocalEstimate = {
                id: draftMeta.id,
                estimateNumber: draftMeta.estimateNumber,
                type: "estimate",
                items: [],
                summary_note: summaryNote,
                clientName: clientName.trim(),
                clientEmail: trimmedClientEmail || undefined,
                clientPhone: trimmedClientPhone || undefined,
                clientAddress: clientAddress.trim(),
                clientNotes: trimmedClientNotes || undefined,
                taxRate,
                taxAmount: 0,
                totalAmount: 0,
                createdAt: draftMeta.createdAt || nowIso,
                status: "draft",
                attachments: (attachmentPhotos.length > 0 || captureNarrative)
                    ? {
                        photos: attachmentPhotos,
                        originalTranscript: captureNarrative || undefined,
                    }
                    : undefined,
                updatedAt: nowIso,
                synced: false,
            }

            await saveEstimate(captureDraft)
            setSavedCaptureDraftFingerprint(inputCaptureDraftFingerprint)
            clearUnsentCaptureDraft()
            void trackAnalyticsEvent({
                event: "draft_saved",
                estimateId: captureDraft.id,
                estimateNumber: captureDraft.estimateNumber,
                metadata: {
                    captureOnly: true,
                    hasClient: Boolean(captureDraft.clientName),
                    hasAttachments: Boolean(captureDraft.attachments),
                    scopeDetailScore,
                },
            })
            toast("Field capture saved to Drafts.", "success")
        } catch (error) {
            console.error("Failed to save field capture draft:", error)
            toast("Failed to save. Storage might be full.", "error")
        } finally {
            setIsSaving(false)
        }
    }

    const {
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
    } = useEstimateLineItems(estimate, setEstimate)

    const resultItems = useMemo(
        () => (estimate ? getAllItemsFromEstimate(estimate) : []),
        [estimate]
    )
    const resultSubtotal = useMemo(
        () => resultItems.reduce((sum, item) => sum + lineTotal(item), 0),
        [resultItems]
    )
    const resultTotal = useMemo(
        () => resultSubtotal * (1 + taxRate / 100),
        [resultSubtotal, taxRate]
    )
    const hasClientDetails = Boolean(clientName.trim())
    const lineReviewMetrics = useMemo(() => {
        const missingDescriptionCount = resultItems.filter((item) => item.description.trim().length === 0).length
        const missingPriceCount = resultItems.filter((item) => toSafeNumber(item.unit_price, 0) <= 0 || lineTotal(item) <= 0).length
        const missingQuantityCount = resultItems.filter((item) => toSafeNumber(item.quantity, 0) <= 0).length
        const emptyEstimateCount = resultItems.length === 0 ? 1 : 0
        const issueCount = missingDescriptionCount + missingPriceCount + missingQuantityCount + emptyEstimateCount

        return {
            emptyEstimateCount,
            issueCount,
            missingDescriptionCount,
            missingPriceCount,
            missingQuantityCount,
        }
    }, [resultItems])
    const hasLineReviewIssues = lineReviewMetrics.issueCount > 0
    const resultLineReadinessLabel = hasLineReviewIssues
        ? `${lineReviewMetrics.issueCount} line ${lineReviewMetrics.issueCount === 1 ? "fix" : "fixes"}`
        : `${resultItems.length} ${resultItems.length === 1 ? "line" : "lines"} ready`
    const resultLineReviewButtonLabel = lineReviewMetrics.emptyEstimateCount > 0
        ? "Add line items"
        : hasLineReviewIssues
            ? `Fix ${lineReviewMetrics.issueCount} line ${lineReviewMetrics.issueCount === 1 ? "issue" : "issues"}`
            : `Review ${resultItems.length} ${resultItems.length === 1 ? "line" : "lines"}`
    const resultLineReviewButtonShortLabel = lineReviewMetrics.emptyEstimateCount > 0
        ? "Lines"
        : hasLineReviewIssues
            ? "Fix lines"
            : "Lines"
    const shouldShowResultScopeConfidenceCard = Boolean(estimate) && canGenerateEstimate && scopeDetailScore < 3
    const confirmedScopeAssumptions = Boolean(scopeAssumptionsConfirmedAt)
    const hasConfirmedScopeAssumptions = shouldShowResultScopeConfidenceCard && confirmedScopeAssumptions
    const hasUnconfirmedResultScopeAssumptions = shouldShowResultScopeConfidenceCard && !confirmedScopeAssumptions
    const resultScopeConfidenceLabel = hasConfirmedScopeAssumptions
        ? "Confirmed"
        : scopeDetailScore >= 2
            ? "Medium confidence"
            : "Low confidence"
    const resultScopeConfidenceClassName = hasConfirmedScopeAssumptions
        ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-100"
        : scopeDetailScore >= 2
            ? "border-blue-300/25 bg-blue-500/10 text-blue-100"
            : "border-amber-300/25 bg-amber-400/10 text-amber-100"
    const resultScopeConfidenceCardClassName = hasConfirmedScopeAssumptions
        ? "rounded-lg border border-emerald-300/25 bg-emerald-500/10 p-3"
        : "rounded-lg border border-amber-300/25 bg-amber-500/10 p-3"
    const resultScopeConfidenceIconClassName = hasConfirmedScopeAssumptions
        ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-300/25 bg-emerald-300/10 text-emerald-100"
        : "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-300/10 text-amber-100"
    const resultScopeAssumptionActionLabel = hasConfirmedScopeAssumptions ? "Reviewed" : "Confirm"
    const resultScopeConfidenceHelper = hasConfirmedScopeAssumptions
        ? "Scope assumptions reviewed for customer delivery."
        : scopeDetailScore >= 2
            ? "AI had a usable scope, but one field detail is still worth confirming before sending."
            : "AI had limited field detail. Treat line items and pricing as assumptions until reviewed."
    const handleConfirmScopeAssumptions = useCallback(() => {
        dismissToasts()
        setScopeAssumptionsConfirmedAt(new Date().toISOString())
        toast("Scope assumptions confirmed for customer delivery.", "success")
    }, [])
    const requestScopeAssumptionsConfirmation = useCallback((message: string) => {
        if (!hasUnconfirmedResultScopeAssumptions) return false

        dismissToasts()
        toast(message, "warning")
        scrollElementIntoBottomSafeView(
            document.querySelector('[data-testid="result-scope-confidence-card"]'),
            { block: "center" },
        )
        return true
    }, [hasUnconfirmedResultScopeAssumptions])
    const handleOpenEmailModal = useCallback(() => {
        if (requestScopeAssumptionsConfirmation("Confirm scope assumptions before emailing this estimate.")) return

        setIsEmailModalOpen(true)
    }, [requestScopeAssumptionsConfirmation])
    const handleOpenSmsModal = useCallback(() => {
        if (requestScopeAssumptionsConfirmation("Confirm scope assumptions before texting this estimate.")) return

        setIsSmsModalOpen(true)
    }, [requestScopeAssumptionsConfirmation])
    const handleReviewSourceNotes = useCallback(() => {
        dismissToasts()
        setScopeAssumptionsConfirmedAt(null)
        setStep("input")
        window.requestAnimationFrame(() => {
            notesTextareaRef.current?.focus()
        })
    }, [])
    const sendReadinessIssues = useMemo(() => {
        const issues: string[] = []

        if (!hasClientDetails) {
            issues.push("customer")
        }

        if (!hasDeliveryContact) {
            issues.push("delivery contact")
        } else if (hasInvalidDeliveryContactValue) {
            issues.push("valid contact")
        }

        if (hasLineReviewIssues) {
            issues.push("line item review")
        }

        return issues
    }, [hasClientDetails, hasDeliveryContact, hasInvalidDeliveryContactValue, hasLineReviewIssues])
    const sendReadinessStatusLabel = sendReadinessIssues.length === 0
        ? "Ready to send"
        : `${sendReadinessIssues.length} ${sendReadinessIssues.length === 1 ? "fix" : "fixes"} before send`
    const sendReadinessHelper = sendReadinessIssues.length === 0
        ? "Customer, delivery contact, and line items are ready for the customer copy."
        : `Next: ${sendReadinessIssues[0]}.`
    const sendReadinessStatusClassName = sendReadinessIssues.length === 0
        ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-100"
        : "border-amber-300/25 bg-amber-400/10 text-amber-100"
    const handleReviewLineItems = useCallback((options: { focusGate?: boolean } = {}) => {
        dismissToasts()
        const lineEditingBlock = document.querySelector('[data-testid="line-items-editing-block"]')
        const flatLineItems = document.querySelector('[data-testid="flat-line-items-list"]')
        const firstLineItem = document.querySelector('[data-testid="line-item-row-0"]')
        const reviewSummary = document.querySelector('[data-testid="line-items-review-summary"]')
        const target = options.focusGate
            ? reviewSummary ?? lineEditingBlock ?? flatLineItems ?? firstLineItem
            : lineEditingBlock ?? flatLineItems ?? firstLineItem ?? reviewSummary
        scrollElementIntoBottomSafeView(target, { block: "center" })
    }, [])
    const handleClientDetailsQuickAction = useCallback(() => {
        dismissToasts()
        setIsResultClientDetailsOpen(true)
        window.setTimeout(() => {
            scrollElementIntoBottomSafeView(resultClientCardRef.current, { block: "start" })
            resultClientNameInputRef.current?.focus({ preventScroll: true })
        }, 0)
    }, [])
    const handleResultDeliveryContactQuickAction = useCallback(() => {
        dismissToasts()
        setIsResultClientDetailsOpen(true)
        setIsResultContactEditorOpen(true)
        window.setTimeout(() => {
            const emailInput = resultClientEmailInputRef.current
            scrollElementIntoBottomSafeView(emailInput ?? resultClientCardRef.current, { block: "center" })
            emailInput?.focus({ preventScroll: true })
        }, 0)
    }, [])
    const hasAttachedPaymentLink = includePaymentLink && Boolean(paymentLink)
    const attachedPaymentLink = hasAttachedPaymentLink ? paymentLink : null
    const effectiveCustomerPaymentLink = useMemo(
        () => getEffectiveCustomerPaymentLink(attachedPaymentLink, businessProfile),
        [attachedPaymentLink, businessProfile],
    )
    const hasApprovalPaymentFallback = Boolean(effectiveCustomerPaymentLink) && !hasAttachedPaymentLink
    const customerApprovalLinkStatus: ApprovalLinkStatus = isPreparingAuthRedirect === "approval-link"
        ? "saving"
        : isOffline
            ? "offline"
            : canCreateCustomerPortalLinks
                ? "included"
                : "signin"
    const composerShellClassName = cn(
        "mx-auto space-y-5 px-4 pb-28 pt-4",
        step === "input" ? "max-w-4xl" : step === "result" ? "max-w-2xl" : "max-w-md",
    )
    const paymentLinkHelper = isPreparingAuthRedirect === "payment-link"
        ? "Saving this estimate so payment setup can resume after sign-in."
        : isOffline
        ? "Go online to add a Stripe card payment link."
        : isGeneratingPaymentLink
            ? "Creating a secure Stripe link for this estimate."
            : hasAttachedPaymentLink
                ? "This payment link will be attached to the PDF and customer message."
                : paymentLinkIssue
                    ? paymentLinkIssue.message
                    : "Add a card payment link before sending if you want online payment."
    const paymentLinkStatusLabel = isPreparingAuthRedirect === "payment-link"
        ? "Saving"
        : hasAttachedPaymentLink
        ? "Attached"
        : isGeneratingPaymentLink
            ? "Creating"
            : isOffline
                ? "Offline"
                : paymentLinkIssue?.statusLabel || "Not attached"
    const paymentLinkStatusClassName = isPreparingAuthRedirect === "payment-link"
        ? "border-blue-300/25 bg-blue-500/10 text-blue-200"
        : hasAttachedPaymentLink
        ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
        : isGeneratingPaymentLink
            ? "border-blue-300/25 bg-blue-500/10 text-blue-200"
            : isOffline || paymentLinkIssue
                ? "border-amber-300/25 bg-amber-400/10 text-amber-200"
                : "border-white/10 bg-slate-950/60 text-slate-400"
    const paymentLinkLabel = hasAttachedPaymentLink
        ? (paymentLinkType === "deposit" ? "50% deposit" : paymentLinkType === "custom" ? "Custom amount" : "Full payment")
        : paymentLinkIssue
            ? paymentLinkIssue.title
            : "Optional before delivery"
    const paymentQuickActionLabel = isPreparingAuthRedirect === "payment-link"
        ? "Saving draft"
        : hasAttachedPaymentLink
        ? "Payment attached"
        : paymentLinkIssue
            ? "Fix payment"
            : isOffline
                ? "Payment offline"
                : isGeneratingPaymentLink
                    ? "Creating link"
                    : "Add payment"
    const paymentQuickActionShortLabel = isPreparingAuthRedirect === "payment-link"
        ? "Saving"
        : hasAttachedPaymentLink
            ? "Attached"
            : paymentLinkIssue
                ? "Fix"
                : isOffline
                    ? "Offline"
                    : isGeneratingPaymentLink
                        ? "Creating"
                        : "Payment"
    const shouldShowResultClientDetailsEditor = hasClientDetails || isResultClientDetailsOpen
    const resultClientStatusClassName = hasClientDetails
        ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
        : "border-amber-300/25 bg-amber-400/10 text-amber-200"
    const resultDeliveryStatusClassName = hasDeliveryContact
        ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
        : "border-amber-300/25 bg-amber-400/10 text-amber-200"
    const resultEmailActionLabel = trimmedClientEmail && !hasEmailDeliveryContact ? "Fix email" : "Add email"
    const resultEmailActionShortLabel = trimmedClientEmail && !hasEmailDeliveryContact ? "Fix" : "Email"
    const resultPaymentStatusClassName = hasAttachedPaymentLink
        ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
        : paymentLinkIssue || isOffline
            ? "border-amber-300/25 bg-amber-400/10 text-amber-200"
            : "border-white/10 bg-slate-950/60 text-slate-400"
    const hasHandoffScopeAssumptions = hasUnconfirmedResultScopeAssumptions
    const handoffHelper = pdfDeliveryIssue
        ? pdfDeliveryIssue.message
        : hasHandoffScopeAssumptions
        ? "Confirm scope assumptions before sharing."
        : hasAttachedPaymentLink
            ? "PDF includes payment and final line items."
            : "PDF is ready; payment and referral are optional."
    const handoffStatusLabel = pdfDeliveryIssue
        ? "Retry PDF"
        : hasHandoffScopeAssumptions ? "Scope check" : "PDF ready"
    const handoffStatusClassName = pdfDeliveryIssue || hasHandoffScopeAssumptions
        ? "border-amber-300/25 bg-amber-400/10 text-amber-100"
        : "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
    const sharePdfHelper = hasHandoffScopeAssumptions ? "Review assumptions first" : "Customer-ready estimate"
    const handoffPaymentStatusLabel = hasAttachedPaymentLink
        ? (paymentLinkType === "deposit" ? "50%" : paymentLinkType === "custom" ? "Custom" : "Full")
        : paymentLinkIssue
            ? "Needs setup"
            : "Optional"
    const handoffPaymentStatusClassName = hasAttachedPaymentLink
        ? "border-emerald-300/20 bg-emerald-400/10 text-emerald-100"
        : paymentLinkIssue
            ? "border-amber-300/25 bg-amber-400/10 text-amber-100"
            : "border-white/10 bg-slate-950/55 text-slate-300"
    const referralHandoffStatusLabel = isPreparingAuthRedirect === "referral-invite" ? "Saving" : subscription ? "Ready" : "Sign in"
    const referralButtonHelper = subscription ? "Reward link for your customer" : "Login required to copy"
    const estimatePdfFileName = buildEstimatePdfFileName({
        estimateNumber: draftMetaRef.current?.estimateNumber,
        clientName,
    })
    const revisionRequestedLabel = formatRevisionRequestDate(revisionContext?.requestedAt)
    const revisionOriginalLabel = revisionContext?.originalEstimateNumber
        ? `Original #${revisionContext.originalEstimateNumber}`
        : "Customer revision"
    const revisionCustomerLabel = revisionContext?.customerName || clientName || "Customer"

    const createEstimatePdfDocument = useCallback(async (
        options: { includePhotos?: boolean; includeSignature?: boolean } = {}
    ) => {
        if (!estimate) {
            throw new Error("Estimate data is unavailable.")
        }

        const { includePhotos = false, includeSignature = false } = options
        const { EstimatePDF } = await import("@/components/estimate-pdf")

        return (
            <EstimatePDF
                items={resultItems}
                total={resultSubtotal}
                summary={estimate.summary_note}
                taxRate={taxRate}
                client={{ name: clientName, address: clientAddress }}
                business={pdfBusinessProfile}
                paymentLink={includePaymentLink && paymentLink ? paymentLink : undefined}
                signature={includeSignature ? estimate.clientSignature : undefined}
                signedAt={includeSignature ? estimate.signedAt : undefined}
                templateUrl={pdfBusinessProfile?.estimate_template_url}
                paymentLabel={paymentLinkType === 'deposit' ? 'PAY DEPOSIT' : (paymentLinkType === 'custom' ? 'PAY AMOUNT' : 'PAY ONLINE')}
                photos={includePhotos ? previewUrls : undefined}
            />
        )
    }, [
        estimate,
        resultItems,
        resultSubtotal,
        taxRate,
        clientName,
        clientAddress,
        pdfBusinessProfile,
        includePaymentLink,
        paymentLink,
        paymentLinkType,
        previewUrls,
    ])

    const buildLocalEstimatePayload = useCallback(async (
        status: 'draft' | 'sent',
        overrides: {
            clientSignature?: string
            signedAt?: string
            customerPortalUrl?: string
            customerPortalStatus?: "shared" | "viewed" | "approved" | "change_requested"
            customerViewedAt?: string
            customerApprovedAt?: string
            customerChangeRequestedAt?: string
            customerPortalName?: string
            customerPortalEmail?: string
            customerPortalNote?: string
        } = {}
    ) => {
        if (!estimate) {
            throw new Error("Estimate data is unavailable.")
        }

        const allItems = getAllItemsFromEstimate(estimate)
        const subtotal = allItems.reduce((sum, item) => sum + lineTotal(item), 0)
        const taxAmount = subtotal * (taxRate / 100)
        const totalAmount = subtotal + taxAmount
        const draftMeta = getOrCreateDraftMeta()
        // The composer rebuilds the record from scratch; keep fields it doesn't edit.
        const storedEstimate = (await getEstimates()).find((entry) => entry.id === draftMeta.id)
        const attachmentPhotos = images.length > 0 ? await Promise.all(images.map(fileToDataUrl)) : []
        const scopeAssumptionsConfirmedAtForPayload = hasConfirmedScopeAssumptions
            ? scopeAssumptionsConfirmedAt || new Date().toISOString()
            : undefined

        const attachments = {
            photos: attachmentPhotos,
            originalTranscript: captureNarrative || undefined,
            scopeAssumptionsConfirmedAt: scopeAssumptionsConfirmedAtForPayload,
        }

        return {
            id: draftMeta.id,
            estimateNumber: draftMeta.estimateNumber,
            items: allItems,
            sections: estimate.sections,
            summary_note: estimate.summary_note,
            upsellOptions: estimate.upsellOptions && estimate.upsellOptions.length > 0 ? estimate.upsellOptions : undefined,
            clientName: clientName || "Walk-in Client",
            clientAddress: clientAddress || "N/A",
            clientEmail: trimmedClientEmail || undefined,
            clientPhone: trimmedClientPhone || undefined,
            clientNotes: trimmedClientNotes || undefined,
            taxRate,
            taxAmount,
            totalAmount,
            createdAt: teamEstimateContext?.createdAt || draftMeta.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            sentAt: status === "sent" ? (teamEstimateContext?.sentAt || new Date().toISOString()) : undefined,
            status,
            paymentCompletedAt: teamEstimateContext?.paymentCompletedAt,
            ...(storedEstimate?.amountPaid !== undefined ? { amountPaid: storedEstimate.amountPaid } : {}),
            ...(storedEstimate?.paymentStateVersion !== undefined ? { paymentStateVersion: storedEstimate.paymentStateVersion } : {}),
            ...(storedEstimate?.completion ? { completion: storedEstimate.completion } : {}),
            paymentLink: includePaymentLink && paymentLink ? paymentLink : undefined,
            paymentLinkId: includePaymentLink && paymentLinkId ? paymentLinkId : undefined,
            paymentLinkType: includePaymentLink && paymentLinkType ? paymentLinkType : undefined,
            customerPortalUrl: overrides.customerPortalUrl,
            customerPortalStatus: overrides.customerPortalStatus,
            customerViewedAt: overrides.customerViewedAt,
            customerApprovedAt: overrides.customerApprovedAt,
            customerChangeRequestedAt: overrides.customerChangeRequestedAt,
            customerPortalName: overrides.customerPortalName,
            customerPortalEmail: overrides.customerPortalEmail,
            customerPortalNote: overrides.customerPortalNote,
            revisionOfEstimateId: revisionContext?.originalEstimateId,
            revisionOfEstimateNumber: revisionContext?.originalEstimateNumber,
            revisionRequestedAt: revisionContext?.requestedAt,
            clientSignature: overrides.clientSignature ?? estimate.clientSignature,
            signedAt: overrides.signedAt ?? estimate.signedAt,
            attachments: (attachmentPhotos.length > 0 || captureNarrative || scopeAssumptionsConfirmedAtForPayload) ? attachments : undefined,
            synced: false,
        }
    }, [
        estimate,
        taxRate,
        images,
        captureNarrative,
        clientName,
        clientAddress,
        trimmedClientEmail,
        trimmedClientPhone,
        trimmedClientNotes,
        getOrCreateDraftMeta,
        includePaymentLink,
        paymentLink,
        paymentLinkId,
        paymentLinkType,
        teamEstimateContext?.createdAt,
        teamEstimateContext?.sentAt,
        teamEstimateContext?.paymentCompletedAt,
        revisionContext,
        hasConfirmedScopeAssumptions,
        scopeAssumptionsConfirmedAt,
    ])

    const prepareCustomerPortalLinkForDelivery = useCallback(async (pendingSentEstimate: LocalEstimate) => {
        const portalOptions = {
            resetCustomerDecision: true,
            paymentLinkOverride: effectiveCustomerPaymentLink,
            paymentLinkTypeOverride: attachedPaymentLink?.trim() ? (paymentLinkType || "custom") : "custom",
        } as const

        if (canCreateCustomerPortalLinks) {
            return createCustomerPortalLinkForEstimate(pendingSentEstimate, portalOptions)
        }

        return maybeCreateCustomerPortalLinkForEstimate(pendingSentEstimate, portalOptions)
    }, [
        attachedPaymentLink,
        canCreateCustomerPortalLinks,
        effectiveCustomerPaymentLink,
        paymentLinkType,
    ])

    const buildLoginNextPathWithDraft = useCallback(async () => {
        if (!estimate) return "/new-estimate"

        const localEstimate = await buildLocalEstimatePayload("draft")
        await saveEstimate(localEstimate)
        return `/new-estimate?draftId=${encodeURIComponent(localEstimate.id)}`
    }, [buildLocalEstimatePayload, estimate])

    const redirectToLoginForEstimateIntent = useCallback(async (intent: EstimateResumeIntent) => {
        setIsPreparingAuthRedirect(intent)
        let nextPath = "/new-estimate"

        try {
            nextPath = await buildLoginNextPathWithDraft()
        } catch (error) {
            console.error("Failed to save estimate before sign-in:", error)
        }

        const params = new URLSearchParams({
            next: nextPath,
            intent,
        })
        router.push(`/login?${params.toString()}`)
    }, [buildLoginNextPathWithDraft, router])

    const handleApprovalLinkSetup = useCallback(async () => {
        if (!navigator.onLine) {
            toast("Customer approval links require internet connection.", "warning")
            return
        }

        const headers = await withAuthHeaders()
        if (headers.authorization) {
            setCanCreateCustomerPortalLinks(true)
            toast("Approval links will be included when you send.", "success")
            return
        }

        setIsEmailModalOpen(false)
        setIsSmsModalOpen(false)
        await redirectToLoginForEstimateIntent("approval-link")
    }, [redirectToLoginForEstimateIntent])

    const openPaymentLinkSetup = useCallback(async () => {
        if (!navigator.onLine) {
            toast('Payment links require internet connection.', 'warning')
            return
        }

        const headers = await withAuthHeaders()
        if (!headers.authorization) {
            void redirectToLoginForEstimateIntent("payment-link")
            return
        }

        setPaymentLinkIssue(null)
        setIsPaymentModalOpen(true)
    }, [redirectToLoginForEstimateIntent])

    const handlePaymentLinkSwitch = useCallback(async () => {
        if (!includePaymentLink) {
            await openPaymentLinkSetup()
            return
        }

        resetPaymentLinkState()
    }, [includePaymentLink, openPaymentLinkSetup, resetPaymentLinkState])

    const handlePaymentLinkQuickAction = useCallback(() => {
        if (hasAttachedPaymentLink || paymentLinkIssue || isOffline || isGeneratingPaymentLink || isPreparingAuthRedirect) {
            document
                .querySelector('[data-testid="payment-link-card"]')
                ?.scrollIntoView({ behavior: "smooth", block: "center" })
            return
        }

        void openPaymentLinkSetup()
    }, [
        hasAttachedPaymentLink,
        isGeneratingPaymentLink,
        isOffline,
        isPreparingAuthRedirect,
        openPaymentLinkSetup,
        paymentLinkIssue,
    ])

    const handleReferralSignIn = useCallback(() => {
        void redirectToLoginForEstimateIntent("referral-invite")
    }, [redirectToLoginForEstimateIntent])

    const persistTeamEstimateToCloud = useCallback(async (localEstimate: Awaited<ReturnType<typeof buildLocalEstimatePayload>>) => {
        if (!teamEstimateContext) {
            return localEstimate
        }

        const result = await updateTeamEstimate(teamEstimateContext.estimateId, {
            clientName: localEstimate.clientName,
            clientAddress: localEstimate.clientAddress,
            clientEmail: localEstimate.clientEmail,
            clientPhone: localEstimate.clientPhone,
            clientNotes: localEstimate.clientNotes,
            summary_note: localEstimate.summary_note,
            status: localEstimate.status,
            taxRate: localEstimate.taxRate,
            taxAmount: localEstimate.taxAmount,
            totalAmount: localEstimate.totalAmount,
            sentAt: localEstimate.sentAt,
            items: localEstimate.items.map((item) => ({
                id: item.id,
                itemNumber: item.itemNumber,
                category: item.category,
                description: item.description,
                quantity: item.quantity,
                unit: item.unit,
                unit_price: item.unit_price,
                total: item.total,
            })),
            sections: localEstimate.sections?.map((section) => ({
                id: section.id,
                name: section.name,
                divisionCode: section.divisionCode,
                addedOnSite: section.addedOnSite,
                items: section.items.map((item) => ({
                    id: item.id,
                    itemNumber: item.itemNumber,
                    category: item.category,
                    description: item.description,
                    quantity: item.quantity,
                    unit: item.unit,
                    unit_price: item.unit_price,
                    total: item.total,
                })),
            })),
        })

        setTeamEstimateContext(result.estimate)
        return {
            ...localEstimate,
            estimateNumber: result.estimate.estimateNumber,
            createdAt: result.estimate.createdAt,
            updatedAt: result.estimate.updatedAt,
            sentAt: result.estimate.sentAt,
            paymentCompletedAt: result.estimate.paymentCompletedAt || localEstimate.paymentCompletedAt,
            synced: true,
        }
    }, [teamEstimateContext])

    const getPriceMemoryMetadata = useCallback((): Record<string, number> => {
        if (!estimate) return {}
        const sentItems = getAllItemsFromEstimate(estimate)
        const metadata: Record<string, number> = {
            priceMemoryEligibleLines: getLearnableItems(sentItems).length,
        }
        if (aiOriginalItemsRef.current) {
            metadata.editedLineCount = countEditedLines(aiOriginalItemsRef.current, sentItems)
        }
        return metadata
    }, [estimate])

    const persistCurrentEstimateAsSent = useCallback(async (
        overrides: Parameters<typeof buildLocalEstimatePayload>[1] = {}
    ) => {
        if (isTeamEstimateMode && !canEditTeamEstimate) {
            throw new Error("Claim the Team editing session before sending.")
        }

        const nextEstimate = await buildLocalEstimatePayload("sent", overrides)
        const persistedEstimate = await persistTeamEstimateToCloud(nextEstimate)
        const existing = (await getEstimates()).find((entry) => entry.id === nextEstimate.id)
        const learnPriceMemory = (sentItems: readonly EstimateItem[]) => {
            void learnFromSentEstimate(sentItems).catch((error: unknown) => {
                console.error("Price memory learning failed:", error)
            })
        }

        if (!existing) {
            await saveEstimate(persistedEstimate)
            if (revisionContext?.originalEstimateId && revisionContext.originalEstimateId !== persistedEstimate.id) {
                await updateEstimate(revisionContext.originalEstimateId, {
                    supersededByEstimateId: persistedEstimate.id,
                    supersededAt: new Date().toISOString(),
                    synced: false,
                })
            }
            learnPriceMemory(nextEstimate.items)
            return persistedEstimate
        }

        const wasAlreadySent = wasEstimateAlreadySent(existing)
        const sentAt = existing.sentAt || persistedEstimate.sentAt || new Date().toISOString()
        const nextPersistedEstimate = {
            ...persistedEstimate,
            createdAt: existing.createdAt,
            sentAt,
            status: "sent",
            synced: isTeamEstimateMode ? true : false,
        } as const
        await updateEstimate(existing.id, nextPersistedEstimate)
        if (!wasAlreadySent) {
            learnPriceMemory(nextEstimate.items)
        }

        if (revisionContext?.originalEstimateId && revisionContext.originalEstimateId !== existing.id) {
            await updateEstimate(revisionContext.originalEstimateId, {
                supersededByEstimateId: existing.id,
                supersededAt: new Date().toISOString(),
                synced: false,
            })
        }

        return { ...existing, ...nextPersistedEstimate }
    }, [buildLocalEstimatePayload, canEditTeamEstimate, isTeamEstimateMode, persistTeamEstimateToCloud, revisionContext])

    const handleSave = async () => {
        if (!estimate) return
        if (isTeamEstimateMode && !canEditTeamEstimate) {
            toast("Claim the Team editing session before saving shared changes.", "warning")
            return
        }
        setIsSaving(true)
        try {
            const localEstimate = await buildLocalEstimatePayload("draft")
            const persistedEstimate = await persistTeamEstimateToCloud(localEstimate)
            const allItems = localEstimate.items || []
            await saveEstimate(persistedEstimate)
            void trackAnalyticsEvent({
                event: "draft_saved",
                estimateId: persistedEstimate.id,
                estimateNumber: persistedEstimate.estimateNumber,
                metadata: {
                    totalAmount: persistedEstimate.totalAmount,
                    itemCount: allItems.length,
                    hasAttachments: Boolean(persistedEstimate.attachments),
                    teamEstimate: isTeamEstimateMode,
                },
            })
            toast(isTeamEstimateMode ? "Team estimate saved to shared workspace." : "Estimate saved successfully.", "success")
            setTimeout(() => router.push("/history"), 500)
        } catch (error) {
            console.error(error)
            toast("Failed to save. Storage might be full.", "error")
        } finally {
            setIsSaving(false)
        }
    }

    const handleShare = async () => {
        if (!estimate) return
        if (isTeamEstimateMode && !canEditTeamEstimate) {
            toast("Claim the Team editing session before sharing.", "warning")
            return
        }
        if (requestScopeAssumptionsConfirmation("Confirm scope assumptions before sharing this PDF.")) return

        setIsSharing(true)
        setPdfDeliveryIssue(null)
        let deliveredPdf = false
        try {
            const allItems = getAllItemsFromEstimate(estimate)
            const subtotal = allItems.reduce((sum, item) => sum + lineTotal(item), 0)
            const total = subtotal * (1 + taxRate / 100)
            const draftMeta = getOrCreateDraftMeta()
            const fileName = buildEstimatePdfFileName({
                estimateNumber: draftMeta.estimateNumber,
                clientName,
            })
            const { pdf } = await import("@react-pdf/renderer")
            const pdfDoc = await createEstimatePdfDocument({ includePhotos: true, includeSignature: true })
            const blob = await pdf(pdfDoc).toBlob()
            const file = new File([blob], fileName, { type: "application/pdf" })
            const pendingSentEstimate = await buildLocalEstimatePayload("sent")
            const portalResult = await maybeCreateCustomerPortalLinkForEstimate(pendingSentEstimate, {
                resetCustomerDecision: true,
                paymentLinkOverride: effectiveCustomerPaymentLink,
                paymentLinkTypeOverride: attachedPaymentLink?.trim() ? (paymentLinkType || "custom") : "custom",
            })
            const portalUpdates = portalResult ? getCustomerPortalEstimateUpdates(portalResult) : {}
            const shareText = appendCustomerPortalLink(
                `Estimate Total: $${total.toFixed(2)}`,
                portalResult?.shareUrl,
                "email",
            )
            if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    title: `Estimate ${draftMeta.estimateNumber}`,
                    text: shareText,
                    files: [file],
                })
                deliveredPdf = true
                await persistCurrentEstimateAsSent(portalUpdates)
                void trackAnalyticsEvent({
                    event: "quote_sent",
                    estimateId: draftMeta.id,
                    estimateNumber: draftMeta.estimateNumber,
                    channel: "share_pdf",
                    metadata: {
                        ...getPriceMemoryMetadata(),
                        fileName,
                        nativeShare: true,
                        hasPaymentLink: Boolean(effectiveCustomerPaymentLink),
                        hasCustomerPortalLink: Boolean(portalResult?.shareUrl),
                    },
                })
                if (portalResult) {
                    void trackAnalyticsEvent({
                        event: "customer_portal_link_created",
                        estimateId: draftMeta.id,
                        estimateNumber: draftMeta.estimateNumber,
                        channel: "share_pdf",
                        metadata: {
                            portalStatus: portalUpdates.customerPortalStatus,
                        },
                    })
                }
                toast(
                    portalResult
                        ? "PDF shared with approval link. Estimate marked sent."
                        : "PDF shared. Estimate marked sent.",
                    "success"
                )
                setPdfDeliveryIssue(null)
            } else {
                downloadBlobAsFile(blob, fileName)
                deliveredPdf = true
                if (portalResult?.shareUrl && navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(portalResult.shareUrl).catch(() => undefined)
                }
                await persistCurrentEstimateAsSent(portalUpdates)
                void trackAnalyticsEvent({
                    event: "quote_sent",
                    estimateId: draftMeta.id,
                    estimateNumber: draftMeta.estimateNumber,
                    channel: "share_pdf_download",
                    metadata: {
                        ...getPriceMemoryMetadata(),
                        fileName,
                        nativeShare: false,
                        hasPaymentLink: Boolean(effectiveCustomerPaymentLink),
                        hasCustomerPortalLink: Boolean(portalResult?.shareUrl),
                    },
                })
                if (portalResult) {
                    void trackAnalyticsEvent({
                        event: "customer_portal_link_created",
                        estimateId: draftMeta.id,
                        estimateNumber: draftMeta.estimateNumber,
                        channel: "share_pdf_download",
                        metadata: {
                            portalStatus: portalUpdates.customerPortalStatus,
                        },
                    })
                }
                toast(
                    portalResult
                        ? "PDF downloaded. Approval link copied and estimate marked sent."
                        : "PDF downloaded for sharing. Estimate marked sent.",
                    "success"
                )
                setPdfDeliveryIssue(null)
            }
        } catch (error) {
            if (isShareCanceledError(error)) {
                toast("Share canceled.", "info")
                return
            }
            console.error("Share failed:", error)
            setPdfDeliveryIssue(buildPdfDeliveryIssue(deliveredPdf ? "sent_status" : "share"))
            toast(
                deliveredPdf
                    ? "PDF was prepared, but saving sent status failed."
                    : "Failed to generate PDF. Please try again.",
                "error"
            )
        } finally {
            setIsSharing(false)
        }
    }

    const handleDownloadPdf = async () => {
        if (!estimate) return
        if (requestScopeAssumptionsConfirmation("Confirm scope assumptions before creating the customer PDF.")) return
        setIsDownloadingPdf(true)
        setPdfDeliveryIssue(null)
        try {
            const draftMeta = getOrCreateDraftMeta()
            const fileName = buildEstimatePdfFileName({
                estimateNumber: draftMeta.estimateNumber,
                clientName,
            })
            const { pdf } = await import("@react-pdf/renderer")
            const pdfDoc = await createEstimatePdfDocument({ includeSignature: true })

            const blob = await pdf(pdfDoc).toBlob()
            downloadBlobAsFile(blob, fileName)
            setPdfDeliveryIssue(null)
            toast(`PDF downloaded as ${fileName}.`, "success")
        } catch (error) {
            console.error("Download PDF failed:", error)
            setPdfDeliveryIssue(buildPdfDeliveryIssue("download"))
            toast("Failed to create PDF.", "error")
        } finally {
            setIsDownloadingPdf(false)
        }
    }

    const handleOpenPreview = () => {
        getOrCreateDraftMeta()
        setIsPreviewOpen(true)
    }

    const handleCopyReferralLink = async () => {
        setIsCopyingReferral(true)
        try {
            const shareUrl = await copyReferralShareUrl({ source: "estimate_result" })
            if (!shareUrl) {
                toast("Log in first to generate your referral link.", "info")
                return
            }

            const draftMeta = getOrCreateDraftMeta()
            void trackAnalyticsEvent({
                event: "referral_link_copied",
                estimateId: draftMeta.id,
                estimateNumber: draftMeta.estimateNumber,
                channel: "new_estimate_result",
            })
            toast("Referral link copied.", "success")
        } catch (error) {
            console.error("Failed to copy referral link:", error)
            toast("Failed to copy referral link.", "error")
        } finally {
            setIsCopyingReferral(false)
        }
    }

    const handleSendEstimateEmail = useCallback(async (email: string, message: string) => {
        setQuotaIssue(null)
        try {
            const { pdf } = await import("@react-pdf/renderer")
            const pdfDoc = await createEstimatePdfDocument({ includeSignature: true })
            const blob = await pdf(pdfDoc).toBlob()

            const reader = new FileReader()
            const pdfBase64 = await new Promise<string>((resolve, reject) => {
                reader.onload = () => {
                    const result = reader.result as string
                    const base64 = result.split(",")[1]
                    resolve(base64)
                }
                reader.onerror = reject
                reader.readAsDataURL(blob)
            })
            const referralUrl = await getReferralShareUrl({ source: "estimate_email" })
            const pendingSentEstimate = await buildLocalEstimatePayload("sent")
            const portalResult = await prepareCustomerPortalLinkForDelivery(pendingSentEstimate)
            const messageWithApprovalLink = appendCustomerPortalLink(message, portalResult?.shareUrl, "email")
            const headers = await withAuthHeaders({ "Content-Type": "application/json" })

            const response = await fetch("/api/send-email", {
                method: "POST",
                headers,
                body: JSON.stringify({
                    email,
                    subject: `Estimate from ${businessProfile?.business_name || "SnapQuote"}`,
                    message: messageWithApprovalLink,
                    pdfBase64,
                    businessName: businessProfile?.business_name,
                    referralUrl: referralUrl || undefined,
                })
            })

            if (!response.ok) {
                const errorData = await response.json().catch((): { error?: unknown } => ({}))
                if (response.status === 402) {
                    const issue = getQuotaIssue("send_email")
                    setQuotaIssue(issue)
                    throw new Error(issue.toastMessage)
                }
                throw new Error(typeof errorData.error === "string" ? errorData.error : "Failed to send email")
            }

            const data = await response.json()

            if (data.method === "mailto") {
                window.open(data.mailtoUrl, "_blank")
                toast("Email client opened. Please attach the PDF.", "warning")
            } else {
                const draftMeta = getOrCreateDraftMeta()
                const portalUpdates = portalResult ? getCustomerPortalEstimateUpdates(portalResult) : {}
                void trackAnalyticsEvent({
                    event: "quote_sent",
                    estimateId: draftMeta.id,
                    estimateNumber: draftMeta.estimateNumber,
                    channel: "email",
                    metadata: {
                        ...getPriceMemoryMetadata(),
                        recipient: email,
                        hasPaymentLink: Boolean(effectiveCustomerPaymentLink),
                        hasCustomerPortalLink: Boolean(portalResult?.shareUrl),
                    },
                })
                if (portalResult) {
                    void trackAnalyticsEvent({
                        event: "customer_portal_link_created",
                        estimateId: draftMeta.id,
                        estimateNumber: draftMeta.estimateNumber,
                        channel: "estimate_email",
                        metadata: {
                            portalStatus: portalUpdates.customerPortalStatus,
                        },
                    })
                }
                await persistCurrentEstimateAsSent(portalUpdates)
                setQuotaIssue(null)
                toast("Email sent with PDF attached.", "success")
            }
        } catch (error: unknown) {
            const message = getErrorMessage(error, "Failed to send. Try again.")
            throw new Error(message)
        }
    }, [
        businessProfile,
        buildLocalEstimatePayload,
        createEstimatePdfDocument,
        getPriceMemoryMetadata,
        effectiveCustomerPaymentLink,
        getOrCreateDraftMeta,
        persistCurrentEstimateAsSent,
        prepareCustomerPortalLinkForDelivery,
    ])

    const handleExcelImport = useCallback((importedItems: EstimateItem[]) => {
        const normalizedImportedItems = (importedItems || []).map((item, index) => normalizeEstimateItem(item, index))

        if (!estimate) {
            // Create new estimate with imported items
            aiOriginalItemsRef.current = null
            setEstimate({
                items: normalizedImportedItems,
                summary_note: "Imported from CSV",
            })
            setStep("verifying")
        } else {
            // Merge with existing items
            const updatedItems = [
                ...(estimate.items || []),
                ...normalizedImportedItems.map((item, idx) => ({
                    ...item,
                    itemNumber: (estimate.items?.length || 0) + idx + 1
                }))
            ]
            setEstimate(normalizeEstimatePayload({ ...estimate, items: updatedItems }))
        }
        toast(`Imported ${normalizedImportedItems.length} items from CSV.`, "success")
    }, [estimate, setEstimate, setStep])

    return (
        <div className={composerShellClassName}>
            <CardHeader className="px-0 pb-0">
                <h1 className="text-xl font-semibold text-white">
                    {step === "input" && "New Estimate"}
                    {step === "transcribing" && "Processing Audio..."}
                    {step === "verifying" && "Verify Details"}
                    {step === "generating" && "Creating Estimate..."}
                    {step === "result" && "Estimate Ready"}
                </h1>
            </CardHeader>

            {billingUsageSnapshot ? (
                <FreeTierQuotaBanner
                    used={billingUsageSnapshot.usage.generate}
                    limit={billingUsageSnapshot.limits.generate}
                    periodStart={billingUsageSnapshot.periodStart}
                />
            ) : null}

            {quotaIssue ? (
                <QuotaIssueCard
                    quotaIssue={quotaIssue}
                    setQuotaIssue={setQuotaIssue}
                />
            ) : null}

            {generationIssue ? (
                <GenerationIssueCard
                    generationIssue={generationIssue}
                    handleGenerateEstimate={handleGenerateEstimate}
                    canGenerateEstimate={canGenerateEstimate}
                    handleSaveCaptureDraft={handleSaveCaptureDraft}
                    hasInputCaptureDraftContent={hasInputCaptureDraftContent}
                    isSaving={isSaving}
                    openManualEntry={openManualEntry}
                    setGenerationIssue={setGenerationIssue}
                />
            ) : null}

            <TeamEstimateStatusCard
                activeEditorLabel={activeTeamEditorLabel}
                context={teamEstimateContext}
                isLoading={teamEstimateLoading}
                isMutating={teamSessionMutating}
                onAction={(action) => void handleTeamSessionAction(action)}
                session={teamEstimateSession}
            />

            {/* STEP 1: INPUT */}
            {step === "input" && (
                <div className="animate-in fade-in slide-in-from-bottom-4 space-y-4 md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)] md:items-start md:gap-4 md:space-y-0">
                    <InputCapturePanel
                        captureCopy={captureCopy}
                        isOffline={isOffline}
                        handleVoiceCaptureClick={handleVoiceCaptureClick}
                        activeCaptureIntent={activeCaptureIntent}
                        handlePhotoCaptureClick={handlePhotoCaptureClick}
                        fileInputRef={fileInputRef}
                        handleImageSelect={handleImageSelect}
                        handleTypeCaptureClick={handleTypeCaptureClick}
                        handleLoadDemoQuote={handleLoadDemoQuote}
                        clientInputContextCard={clientInputContextCard}
                        setCaptureIntent={setCaptureIntent}
                        handleAudioCaptured={handleAudioCaptured}
                        setAudioBlob={setAudioBlob}
                        notesTextareaRef={notesTextareaRef}
                        transcribedText={transcribedText}
                        setTranscribedText={setTranscribedText}
                        hasClientContext={hasClientContext}
                        canGenerateEstimate={canGenerateEstimate}
                        scopeDetailQuickHelper={scopeDetailQuickHelper}
                        handleGenerateEstimate={handleGenerateEstimate}
                        scopeGuidancePrompts={scopeGuidancePrompts}
                        handleAddScopeGuidancePrompt={handleAddScopeGuidancePrompt}
                        setIsInputClientDetailsOpen={setIsInputClientDetailsOpen}
                        isInputClientDetailsOpen={isInputClientDetailsOpen}
                        openClientLoadDialog={openClientLoadDialog}
                        trimmedClientName={trimmedClientName}
                        clientAddress={clientAddress}
                        shouldShowInputClientDetailsFields={shouldShowInputClientDetailsFields}
                        clientName={clientName}
                        setClientName={setClientName}
                        setClientEmail={setClientEmail}
                        setClientPhone={setClientPhone}
                        revisionContext={revisionContext}
                        setClientNotes={setClientNotes}
                        setIsClientContactEditorOpen={setIsClientContactEditorOpen}
                        setIsResultContactEditorOpen={setIsResultContactEditorOpen}
                        setIsResultClientDetailsOpen={setIsResultClientDetailsOpen}
                        setClientAddress={setClientAddress}
                        sourceLanguage={sourceLanguage}
                        projectType={projectType}
                        setSourceLanguage={setSourceLanguage}
                        setProjectType={setProjectType}
                        previewUrls={previewUrls}
                        handleRemoveImage={handleRemoveImage}
                    />

                    <InputWorkflowPanel
                        canGenerateEstimate={canGenerateEstimate}
                        scopeReadinessLabel={scopeReadinessLabel}
                        scopeDetailStatusClassName={scopeDetailStatusClassName}
                        scopeDetailStatusLabel={scopeDetailStatusLabel}
                        scopeDetailMessage={scopeDetailMessage}
                        hasClientContext={hasClientContext}
                        clientReadinessLabel={clientReadinessLabel}
                        hasDeliveryContact={hasDeliveryContact}
                        deliveryReadinessLabel={deliveryReadinessLabel}
                        handleSelectGenerateWorkflow={handleSelectGenerateWorkflow}
                        generateWorkflow={generateWorkflow}
                        hasPhotoEstimateAccess={hasPhotoEstimateAccess}
                        photoContext={photoContext}
                        setPhotoContext={setPhotoContext}
                        openManualEntry={openManualEntry}
                        shouldShowInlineClientGenerate={shouldShowInlineClientGenerate}
                        handleGenerateEstimate={handleGenerateEstimate}
                        generateCtaLabel={generateCtaLabel}
                        handleSaveCaptureDraft={handleSaveCaptureDraft}
                        hasInputCaptureDraftContent={hasInputCaptureDraftContent}
                        isSaving={isSaving}
                    />
                </div>
            )}

            {step === "transcribing" && (
                <div className="flex flex-col items-center justify-center space-y-4 py-12 animate-in fade-in">
                    <Loader2 className="h-12 w-12 animate-spin text-blue-300" />
                    <p className="text-lg font-medium text-white">Transcribing your voice...</p>
                </div>
            )}

            {step === "verifying" && (
                <VerifyDetailsStep
                    sourceLanguage={sourceLanguage}
                    notesTextareaRef={notesTextareaRef}
                    transcribedText={transcribedText}
                    setTranscribedText={setTranscribedText}
                    scopeDetailScore={scopeDetailScore}
                    scopeDetailStatusClassName={scopeDetailStatusClassName}
                    scopeDetailStatusLabel={scopeDetailStatusLabel}
                    scopeDetailMessage={scopeDetailMessage}
                    scopeGuidancePrompts={scopeGuidancePrompts}
                    handleAddScopeGuidancePrompt={handleAddScopeGuidancePrompt}
                    previewUrls={previewUrls}
                    generateWorkflow={generateWorkflow}
                    photoContext={photoContext}
                    setPhotoContext={setPhotoContext}
                    handleGenerateEstimate={handleGenerateEstimate}
                    images={images}
                    setStep={setStep}
                />
            )}

            {step === "generating" && (
                <div className="flex flex-col items-center justify-center space-y-4 py-12 animate-in fade-in">
                    <Loader2 className="h-12 w-12 animate-spin text-blue-300" />
                    <p className="text-lg font-medium text-white">AI is drafting your estimate...</p>
                    <p className="text-sm text-slate-400">Applying professional terminology</p>
                </div>
            )}

            {step === "result" && estimate && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
                    {showDemoTutorial ? (
                        <DemoTutorialBanner
                            onDismiss={handleDismissDemoTutorial}
                            onStartBlank={handleExitDemoTutorial}
                        />
                    ) : null}
                    {revisionContext ? (
                        <RevisionContextCard
                            revisionCustomerLabel={revisionCustomerLabel}
                            revisionOriginalLabel={revisionOriginalLabel}
                            revisionRequestedLabel={revisionRequestedLabel}
                            revisionContext={revisionContext}
                        />
                    ) : null}
                    <section className="field-panel overflow-hidden" data-testid="estimate-result-panel">
                        <div className="border-b border-white/10 px-4 py-4">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Ready to review</p>
                                    <h1 className="mt-1 text-2xl font-semibold leading-tight text-white" data-testid="estimate-draft-title">
                                        Estimate Draft
                                    </h1>
                                </div>
                                <div className="text-right">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Total</p>
                                    <p className="mt-1 text-2xl font-semibold text-white">
                                        ${Math.round(resultTotal).toLocaleString()}
                                    </p>
                                </div>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200"
                                    data-testid="result-generation-status"
                                >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Draft ready
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300/25 bg-blue-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-blue-200">
                                    Review before sending
                                </span>
                            </div>
                        </div>

                        <div className="space-y-4 p-4">
                            <ResultQuickActions
                                resultQuickActionsRef={resultQuickActionsRef}
                                hasClientDetails={hasClientDetails}
                                sendReadinessIssues={sendReadinessIssues}
                                sendReadinessStatusClassName={sendReadinessStatusClassName}
                                sendReadinessStatusLabel={sendReadinessStatusLabel}
                                sendReadinessHelper={sendReadinessHelper}
                                resultClientStatusClassName={resultClientStatusClassName}
                                hasLineReviewIssues={hasLineReviewIssues}
                                resultLineReadinessLabel={resultLineReadinessLabel}
                                resultDeliveryStatusClassName={resultDeliveryStatusClassName}
                                hasDeliveryContact={hasDeliveryContact}
                                resultPaymentStatusClassName={resultPaymentStatusClassName}
                                hasAttachedPaymentLink={hasAttachedPaymentLink}
                                scopeDetailScore={scopeDetailScore}
                                handleReviewLineItems={handleReviewLineItems}
                                resultLineReviewButtonShortLabel={resultLineReviewButtonShortLabel}
                                resultLineReviewButtonLabel={resultLineReviewButtonLabel}
                                handlePaymentLinkQuickAction={handlePaymentLinkQuickAction}
                                isPreparingAuthRedirect={isPreparingAuthRedirect}
                                paymentQuickActionShortLabel={paymentQuickActionShortLabel}
                                paymentQuickActionLabel={paymentQuickActionLabel}
                                hasEmailDeliveryContact={hasEmailDeliveryContact}
                                isTeamEstimateMode={isTeamEstimateMode}
                                canEditTeamEstimate={canEditTeamEstimate}
                                handleOpenEmailModal={handleOpenEmailModal}
                                handleSave={handleSave}
                                isSaving={isSaving}
                                teamEstimateLoading={teamEstimateLoading}
                                teamSessionMutating={teamSessionMutating}
                                handleResultDeliveryContactQuickAction={handleResultDeliveryContactQuickAction}
                                resultEmailActionShortLabel={resultEmailActionShortLabel}
                                resultEmailActionLabel={resultEmailActionLabel}
                                handleClientDetailsQuickAction={handleClientDetailsQuickAction}
                                handleOpenSmsModal={handleOpenSmsModal}
                                handleOpenPreview={handleOpenPreview}
                                handleDownloadPdf={handleDownloadPdf}
                                isDownloadingPdf={isDownloadingPdf}
                                estimate={estimate}
                                setIsSignatureModalOpen={setIsSignatureModalOpen}
                            />

                            {shouldShowResultScopeConfidenceCard ? (
                                <ScopeConfidenceCard
                                    resultScopeConfidenceCardClassName={resultScopeConfidenceCardClassName}
                                    resultScopeConfidenceIconClassName={resultScopeConfidenceIconClassName}
                                    hasConfirmedScopeAssumptions={hasConfirmedScopeAssumptions}
                                    resultScopeConfidenceClassName={resultScopeConfidenceClassName}
                                    resultScopeConfidenceLabel={resultScopeConfidenceLabel}
                                    resultScopeConfidenceHelper={resultScopeConfidenceHelper}
                                    scopeGuidancePrompts={scopeGuidancePrompts}
                                    resultScopeAssumptionActionLabel={resultScopeAssumptionActionLabel}
                                    handleConfirmScopeAssumptions={handleConfirmScopeAssumptions}
                                    handleReviewSourceNotes={handleReviewSourceNotes}
                                />
                            ) : null}

                            {estimate.photoAnalysis ? (
                                <PhotoEstimateAnalysisCard analysis={estimate.photoAnalysis} />
                            ) : null}
                            {/* Warnings */}
                            {estimate.warnings && estimate.warnings.length > 0 && (
                                <div className="rounded-lg border border-amber-300/25 bg-amber-400/10 p-3">
                                    <p className="flex items-center gap-2 text-sm font-medium text-amber-100">
                                        Warnings
                                    </p>
                                    <ul className="mt-1 list-inside list-disc text-sm text-amber-100/80">
                                        {estimate.warnings.map((warning: string, i: number) => (
                                            <li key={i}>{warning}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {estimate.upsellOptions ? (
                                <UpsellOptionsCard
                                    onApply={handleApplyUpsellOption}
                                    options={estimate.upsellOptions}
                                />
                            ) : null}
                            {/* Client Info */}
                            <ResultClientCard
                                resultClientCardRef={resultClientCardRef}
                                shouldShowResultClientDetailsEditor={shouldShowResultClientDetailsEditor}
                                handleClientDetailsQuickAction={handleClientDetailsQuickAction}
                                openClientLoadDialog={openClientLoadDialog}
                                resultClientNameInputRef={resultClientNameInputRef}
                                clientName={clientName}
                                setClientName={setClientName}
                                setClientEmail={setClientEmail}
                                setClientPhone={setClientPhone}
                                revisionContext={revisionContext}
                                setClientNotes={setClientNotes}
                                setIsClientContactEditorOpen={setIsClientContactEditorOpen}
                                setIsResultContactEditorOpen={setIsResultContactEditorOpen}
                                setIsResultClientDetailsOpen={setIsResultClientDetailsOpen}
                                clientAddress={clientAddress}
                                setClientAddress={setClientAddress}
                                hasDeliveryContact={hasDeliveryContact}
                                hasInvalidDeliveryContactValue={hasInvalidDeliveryContactValue}
                                isResultContactEditorOpen={isResultContactEditorOpen}
                                trimmedClientEmail={trimmedClientEmail}
                                trimmedClientPhone={trimmedClientPhone}
                                shouldShowResultDeliveryContactFields={shouldShowResultDeliveryContactFields}
                                resultClientEmailInputRef={resultClientEmailInputRef}
                                clientEmail={clientEmail}
                                clientPhone={clientPhone}
                            />

                            <div className="field-card p-3" data-testid="summary-note-card">
                                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-slate-400" htmlFor="summary-note-textarea">Summary note</label>
                                <Textarea
                                    id="summary-note-textarea"
                                    value={estimate.summary_note}
                                    onChange={(e) => handleSummaryChange(e.target.value)}
                                    className="min-h-[86px] resize-none rounded-lg border-white/10 bg-slate-950/75 text-sm leading-6 text-slate-100 placeholder:text-slate-500 focus-visible:ring-blue-500"
                                />
                            </div>

                            <EstimateLineItemsEditor
                                estimate={estimate}
                                onAddItem={handleAddItem}
                                onAddItemToSection={handleAddItemToSection}
                                onAddSection={handleAddSection}
                                onDeleteItem={handleDeleteItem}
                                onDeleteSection={handleDeleteSection}
                                onDeleteSectionItem={handleDeleteSectionItem}
                                onEditSectionName={handleEditSectionName}
                                onItemChange={handleItemChange}
                                onOpenExcelImport={() => setIsExcelModalOpen(true)}
                                onScanReceipt={() => setIsReceiptScannerOpen(true)}
                                onSectionItemChange={handleSectionItemChange}
                                onTaxRateChange={setTaxRate}
                                resultSubtotal={resultSubtotal}
                                resultTotal={resultTotal}
                                taxRate={taxRate}
                            />

                            {/* Payment Link Toggle */}
                            <PaymentLinkCard
                                paymentLinkHelper={paymentLinkHelper}
                                paymentLinkStatusClassName={paymentLinkStatusClassName}
                                paymentLinkStatusLabel={paymentLinkStatusLabel}
                                paymentLinkLabel={paymentLinkLabel}
                                includePaymentLink={includePaymentLink}
                                handlePaymentLinkSwitch={handlePaymentLinkSwitch}
                                isGeneratingPaymentLink={isGeneratingPaymentLink}
                                isOffline={isOffline}
                                isPreparingAuthRedirect={isPreparingAuthRedirect}
                                paymentLinkIssue={paymentLinkIssue}
                                hasAttachedPaymentLink={hasAttachedPaymentLink}
                                openPaymentLinkSetup={openPaymentLinkSetup}
                            />

                            {/* Payment Option Modal */}
                            {estimate && (
                                <PaymentOptionModal
                                    open={isPaymentModalOpen}
                                    onClose={() => setIsPaymentModalOpen(false)}
                                    totalAmount={resultTotal}
                                    onConfirm={async (amount: number, type: 'full' | 'deposit' | 'custom') => {
                                        setIsPaymentModalOpen(false)
                                        setIncludePaymentLink(true)
                                        setPaymentLinkType(type)
                                        setPaymentLinkIssue(null)
                                        setIsGeneratingPaymentLink(true)

                                        try {
                                            const headers = await withAuthHeaders({ 'Content-Type': 'application/json' })
                                            const response = await fetch('/api/create-payment-link', {
                                                method: 'POST',
                                                headers,
                                                body: JSON.stringify({
                                                    amount: amount,
                                                    customerName: clientName || 'Customer',
                                                    estimateNumber: getOrCreateDraftMeta().estimateNumber,
                                                    estimateId: getOrCreateDraftMeta().id,
                                                })
                                            })
                                            const data: unknown = await response.json().catch(() => ({}))

                                            if (!response.ok) {
                                                const errorDetails = readPaymentLinkErrorPayload(data)

                                                if (response.status === 401) {
                                                    toast("Session expired. Please sign in again.", "warning")
                                                    resetPaymentLinkState()
                                                    void redirectToLoginForEstimateIntent("payment-link")
                                                    return
                                                }

                                                throw new PaymentLinkCreationError(
                                                    errorDetails.message,
                                                    buildPaymentLinkIssue({
                                                        message: errorDetails.message,
                                                        code: errorDetails.code,
                                                        status: response.status,
                                                    })
                                                )
                                            }

                                            const paymentLinkData = data as { url?: unknown; id?: unknown }
                                            if (typeof paymentLinkData.url !== "string" || !paymentLinkData.url.trim()) {
                                                throw new PaymentLinkCreationError(
                                                    "Payment link response was missing a URL.",
                                                    buildPaymentLinkIssue({ message: "Payment link response was missing a URL." })
                                                )
                                            }

                                            setPaymentLink(paymentLinkData.url)
                                            setPaymentLinkId(typeof paymentLinkData.id === "string" ? paymentLinkData.id : null)
                                            const draftMeta = getOrCreateDraftMeta()
                                            void trackAnalyticsEvent({
                                                event: "payment_link_created",
                                                estimateId: draftMeta.id,
                                                estimateNumber: draftMeta.estimateNumber,
                                                channel: "stripe_payment_link",
                                                metadata: {
                                                    amount,
                                                    type,
                                                },
                                            })
                                            toast("Payment link generated.", "success")
                                        } catch (error) {
                                            if (!(error instanceof PaymentLinkCreationError)) {
                                                console.error(error)
                                            }
                                            const message = error instanceof Error ? error.message : "Failed to generate payment link"
                                            const issue = error instanceof PaymentLinkCreationError
                                                ? error.issue
                                                : buildPaymentLinkIssue({ message })
                                            resetPaymentLinkState()
                                            setPaymentLinkIssue(issue)
                                        } finally {
                                            setIsGeneratingPaymentLink(false)
                                        }
                                    }}
                                />
                            )}
                            <HandoffActionsCard
                                handoffHelper={handoffHelper}
                                handoffStatusClassName={handoffStatusClassName}
                                hasHandoffScopeAssumptions={hasHandoffScopeAssumptions}
                                handoffStatusLabel={handoffStatusLabel}
                                handoffPaymentStatusClassName={handoffPaymentStatusClassName}
                                handoffPaymentStatusLabel={handoffPaymentStatusLabel}
                                subscription={subscription}
                                referralHandoffStatusLabel={referralHandoffStatusLabel}
                                pdfDeliveryIssue={pdfDeliveryIssue}
                                handleShare={handleShare}
                                isSharing={isSharing}
                                handleDownloadPdf={handleDownloadPdf}
                                isDownloadingPdf={isDownloadingPdf}
                                handleOpenPreview={handleOpenPreview}
                                setPdfDeliveryIssue={setPdfDeliveryIssue}
                                handleReferralSignIn={handleReferralSignIn}
                                isPreparingAuthRedirect={isPreparingAuthRedirect}
                                sharePdfHelper={sharePdfHelper}
                                handleCopyReferralLink={handleCopyReferralLink}
                                isCopyingReferral={isCopyingReferral}
                                referralButtonHelper={referralButtonHelper}
                            />

                            {isPreviewOpen && (
                                <PDFPreviewModal
                                    open={isPreviewOpen}
                                    onClose={() => setIsPreviewOpen(false)}
                                    createDocument={() => createEstimatePdfDocument({ includeSignature: true })}
                                    fileName={estimatePdfFileName}
                                    clientEmail={clientEmail}
                                    clientName={clientName}
                                    clientAddress={clientAddress}
                                    businessName={businessProfile?.business_name}
                                    estimateTotal={resultTotal}
                                    estimateItems={resultItems}
                                    summaryNote={estimate?.summary_note}
                                    taxRate={taxRate}
                                    paymentLink={includePaymentLink ? paymentLink : null}
                                />
                            )}

                        </div>
                    </section>

                    <Button
                        variant="ghost"
                        className="w-full"
                        onClick={() => setStep("verifying")}
                    >
                        Back to Edit
                    </Button>
                </div>
            )}

            {isEmailModalOpen && (
                <EmailModal
                    open={isEmailModalOpen}
                    onClose={() => setIsEmailModalOpen(false)}
                    estimateTotal={resultTotal}
                    clientEmail={clientEmail}
                    paymentLink={includePaymentLink ? paymentLink : null}
                    approvalPaymentAvailable={hasApprovalPaymentFallback}
                    approvalLinkStatus={customerApprovalLinkStatus}
                    onPrepareApprovalLink={handleApprovalLinkSetup}
                    onSend={handleSendEstimateEmail}
                />
            )}

            {/* SMS Modal */}
            {isSmsModalOpen && (
                <SmsModal
                    open={isSmsModalOpen}
                    onClose={() => setIsSmsModalOpen(false)}
                    estimateTotal={resultTotal}
                    clientPhone={clientPhone}
                    paymentLink={includePaymentLink ? paymentLink : null}
                    businessName={businessProfile?.business_name}
                    approvalPaymentAvailable={hasApprovalPaymentFallback}
                    approvalLinkStatus={customerApprovalLinkStatus}
                    onPrepareApprovalLink={handleApprovalLinkSetup}
                    onSend={async (toPhoneNumber, message) => {
                        try {
                            const draftMeta = getOrCreateDraftMeta()
                            const pendingSentEstimate = await buildLocalEstimatePayload("sent")
                            const portalResult = await prepareCustomerPortalLinkForDelivery(pendingSentEstimate)
                            const messageWithApprovalLink = appendCustomerPortalLink(message, portalResult?.shareUrl, "sms")
                            const data = await sendEstimateSms({
                                toPhoneNumber,
                                message: messageWithApprovalLink,
                                estimateId: draftMeta.id,
                            })
                            const portalUpdates = portalResult ? getCustomerPortalEstimateUpdates(portalResult) : {}
                            void trackAnalyticsEvent({
                                event: "quote_sent",
                                estimateId: draftMeta.id,
                                estimateNumber: draftMeta.estimateNumber,
                                channel: "sms",
                                metadata: {
                                    ...getPriceMemoryMetadata(),
                                    creditsRemaining: data.creditsRemaining,
                                    hasPaymentLink: Boolean(effectiveCustomerPaymentLink),
                                    hasCustomerPortalLink: Boolean(portalResult?.shareUrl),
                                },
                            })
                            if (portalResult) {
                                void trackAnalyticsEvent({
                                    event: "customer_portal_link_created",
                                    estimateId: draftMeta.id,
                                    estimateNumber: draftMeta.estimateNumber,
                                    channel: "estimate_sms",
                                    metadata: {
                                        portalStatus: portalUpdates.customerPortalStatus,
                                    },
                                })
                            }
                            await persistCurrentEstimateAsSent(portalUpdates)
                            toast('SMS sent.', 'success')
                        } catch (error: unknown) {
                            const message = getErrorMessage(error, 'Failed to send. Try again.')
                            throw new Error(message)
                        }
                    }}
                />
            )}

            {/* Lazy modals mount only when opened: a chunk still loading when the signal drops would crash the whole page. */}
            {isExcelModalOpen && (
                <ExcelImportModal
                    isOpen
                    onClose={() => setIsExcelModalOpen(false)}
                    onImport={handleExcelImport}
                />
            )}

            {/* Receipt Scanner Modal */}
            {estimate && isReceiptScannerOpen && (
                <ReceiptScanner
                    isOpen
                    onClose={() => setIsReceiptScannerOpen(false)}
                    onManualEntry={openManualEntry}
                    onSuccess={handleReceiptParsed}
                />
            )}

            <ClientLoadDialog
                clients={availableClients}
                onAddClient={() => {
                    setIsClientModalOpen(false)
                    router.push('/clients')
                }}
                onOpenChange={setIsClientModalOpen}
                onSelectClient={(client) => {
                    setClientName(client.name)
                    setClientAddress(client.address || "")
                    setClientEmail(client.email || "")
                    setClientPhone(client.phone || "")
                    setClientNotes(client.notes || "")
                    setIsClientContactEditorOpen(false)
                    setIsInputClientDetailsOpen(false)
                    setIsResultContactEditorOpen(false)
                    setIsResultClientDetailsOpen(false)
                    setIsClientModalOpen(false)
                    if (step === "result") {
                        window.setTimeout(() => {
                            resultQuickActionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
                        }, 250)
                    }
                    toast(
                        step === "result"
                            ? `Loaded ${client.name}. Delivery actions are ready.`
                            : `Loaded ${client.name}.`,
                        "success"
                    )
                }}
                open={isClientModalOpen}
            />
            {/* Signature Modal */}
            <Dialog open={isSignatureModalOpen} onOpenChange={setIsSignatureModalOpen}>
                <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-2xl overflow-hidden p-0">
                    <DialogHeader>
                        <div className="border-b border-white/10 p-4 pr-16">
                            <DialogTitle>Sign Estimate</DialogTitle>
                            <DialogDescription className="mt-1">
                                Capture customer approval before marking the estimate as sent.
                            </DialogDescription>
                        </div>
                    </DialogHeader>
                    <div className="overflow-y-auto p-4">
                        <SignaturePad
                            onSave={async (signature) => {
                                if (!estimate) return
                                const signedAt = new Date().toISOString()

                                setEstimate({
                                    ...estimate,
                                    clientSignature: signature,
                                    signedAt,
                                    status: 'sent'
                                })

                                try {
                                    await persistCurrentEstimateAsSent({ clientSignature: signature, signedAt })
                                    toast("Signature captured and estimate marked sent.", "success")
                                } catch (error) {
                                    console.error("Signature save failed:", error)
                                    toast("Signature captured, but save failed. Download the PDF before leaving.", "warning")
                                }

                                setIsSignatureModalOpen(false)
                            }}
                            onCancel={() => setIsSignatureModalOpen(false)}
                        />
                    </div>
                </DialogContent>
            </Dialog>

        </div>
    )
}

export default function NewEstimatePage() {
    return (
        <Suspense fallback={<div className="field-app min-h-screen" />}>
            <NewEstimatePageContent />
        </Suspense>
    )
}
