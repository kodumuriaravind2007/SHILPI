import { useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import {
  Mic, Volume2, AlertTriangle, Loader2, Edit3,
  Check, RefreshCw, Sparkles, Keyboard, WifiOff, Layers, Play, CheckCircle2, Square
} from 'lucide-react'
import { useVoice, detectConfirmPhrase, detectChangePhrase } from '../hooks/useVoice'
import { useDraftStore } from '../store/draftStore'
import { NumPad, DropdownPad } from './NumPad'
import CarpentryConfigurator from './CarpentryConfigurator'
import { formatINR, digitByDigit, digitArray, makeRequestId } from '../utils/api'
import { trackEvent } from '../utils/telemetry'
import api from '../utils/api'

const ROOMS = [
  'guest bedroom', 'master bedroom', 'living room', 'kitchen',
  'bathroom', 'dining room', 'balcony', 'study room', 'kids room', 'pooja room'
]
const ITEMS = [
  'drawers', 'almirah', 'cupboard', 'wardrobe', 'shelves', 'tiles', 'lights',
  'ceiling fans', 'switches', 'door', 'window', 'flooring',
  'wall paint', 'false ceiling', 'bathroom fitting', 'kitchen cabinet', 'curtain rod'
]
const FINISHES = [
  'same finish', 'matte', 'glossy', 'wooden', 'white', 'laminate', 'veneer', 'natural wood'
]

const SAMPLE_STEPS = {
  en: {
    initial: 'Add two drawers in the guest bedroom, same finish',
    price: 'Aath hazaar',
    ambiguous: 'Fifteen thousand',
    confirm: 'Confirm',
  },
  hi: {
    initial: 'Guest bedroom mein do drawer lagao, same finish',
    price: 'Aath hazaar',
    ambiguous: 'Pandrah hazaar',
    confirm: 'Haan',
  },
  te: {
    initial: 'Guest bedroom lo rendu drawers pettandi, same finish',
    price: 'Ettu vela',
    ambiguous: 'Padihenu vela',
    confirm: 'Sari',
  },
  ta: {
    initial: 'Guest bedroom il irandu drawers, same finish',
    price: 'Ettu aayiram',
    ambiguous: 'Padhinainthu aayiram',
    confirm: 'Sari',
  },
}

const VOICE_STAGE = {
  IDLE: 'idle',
  ASKING_MISSING: 'asking_missing',
  AMBIGUOUS_PAIR: 'ambiguous_pair',
  UNCERTAIN_SINGLE: 'uncertain_single',
  CONFIRMING: 'confirming',
  EDITING: 'editing',
  SUBMITTED: 'submitted',
}

export default function VoiceCapture({
  language = 'en',
  isOnline = true,
  onLanguageDetected,
  onChangeCreated,
  loadedDraft = null,
  onClearLoadedDraft,
  parentChangeOrder = null,
  onClearParent,
}) {
  const { activeDraft, saveActiveDraft, clearActiveDraft, enqueueConfirmedSend, hydrated } = useDraftStore()

  const [stage, setStage] = useState(VOICE_STAGE.IDLE)
  const [clientRequestId, setClientRequestId] = useState(() => makeRequestId())
  const [fields, setFields] = useState({
    item: null, quantity: null, room: null, finish: null, total_price: null, specs: null, description: null,
  })
  const [fieldSources, setFieldSources] = useState({}) // field -> 'recognized' | 'edited' | 'confirmed'
  const [rawTranscript, setRawTranscript] = useState('')
  const [assistantPrompt, setAssistantPrompt] = useState('')
  const [readbackText, setReadbackText] = useState('')
  const [ambiguousObj, setAmbiguousObj] = useState(null) // { field, options, formatted_options, prompt, speech_text }
  const [uncertainValue, setUncertainValue] = useState(null)
  const [_fieldFails, setFieldFails] = useState({ item: 0, quantity: 0, room: 0, finish: 0, total_price: 0 })
  const [fallbackMode, setFallbackMode] = useState(null)
  const [fallbackTarget, setFallbackTarget] = useState(null)
  const [showSpecBuilder, setShowSpecBuilder] = useState(false)
  const [manualCommandText, setManualCommandText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [lastSubmittedSummary, setLastSubmittedSummary] = useState(null)

  useEffect(() => {
    if (parentChangeOrder) {
      setClientRequestId(makeRequestId())
      setFields({
        item: null,
        quantity: 1,
        room: parentChangeOrder.room || null,
        finish: parentChangeOrder.finish || null,
        total_price: null,
        specs: null,
        description: `Follow-up to #CO-${parentChangeOrder.id} (${parentChangeOrder.item})`,
      })
      setFieldSources({ room: 'edited' })
      setStage(VOICE_STAGE.EDITING)
    }
  }, [parentChangeOrder])

  const restoredActiveRef = useRef(false)

  useEffect(() => {
    if (!hydrated) return
    if (loadedDraft) {
      setClientRequestId(loadedDraft.client_request_id || makeRequestId())
      setFields({ specs: null, description: null, ...(loadedDraft.fields || {}) })
      setFieldSources({ item: 'edited', room: 'edited', total_price: 'edited', quantity: 'edited' })
      setRawTranscript(loadedDraft.rawTranscript || '')
      setStage(VOICE_STAGE.EDITING)
      onClearLoadedDraft?.()
      return
    }
    if (!restoredActiveRef.current) {
      restoredActiveRef.current = true
      if (!parentChangeOrder && activeDraft && (activeDraft.fields?.item || activeDraft.fields?.room || activeDraft.fields?.total_price)) {
        setClientRequestId(activeDraft.client_request_id || makeRequestId())
        setFields({ specs: null, description: null, ...activeDraft.fields })
        setFieldSources(activeDraft.fieldSources || {})
        setRawTranscript(activeDraft.rawTranscript || '')
        setStage(activeDraft.stage || VOICE_STAGE.EDITING)
      }
    }
  }, [hydrated, loadedDraft, activeDraft, parentChangeOrder, onClearLoadedDraft])

  useEffect(() => {
    if (!hydrated) return
    const hasAny = fields.item || fields.quantity || fields.room || fields.finish || fields.total_price || fields.specs
    if (hasAny && stage !== VOICE_STAGE.SUBMITTED) {
      saveActiveDraft({
        client_request_id: clientRequestId,
        fields,
        fieldSources,
        rawTranscript,
        stage: stage === VOICE_STAGE.CONFIRMING ? VOICE_STAGE.EDITING : stage,
        updatedAt: new Date().toISOString(),
      })
    }
  }, [fields, fieldSources, rawTranscript, stage, clientRequestId, hydrated, saveActiveDraft])

  const stageRef = useRef(stage)
  const fieldsRef = useRef(fields)
  useEffect(() => { stageRef.current = stage }, [stage])
  useEffect(() => { fieldsRef.current = fields }, [fields])

  const voice = useVoice({
    language,
    onTranscript: (text, conf) => handleTranscript(text, conf),
  })

  const {
    status, interimTranscript, isSpeaking, speechDetected, micError, noiseWarning,
    ttsUnavailableForLang, activeVoiceName, toggleListening, speak, clearErrors,
  } = voice

  const nextMissingField = (f) => {
    if (!f.item) return 'item'
    if (!f.room) return 'room'
    if (f.total_price == null || f.total_price <= 0) return 'total_price'
    return null
  }

  const promptForMissing = useCallback((f, langCode) => {
    const missing = nextMissingField(f)
    if (missing === 'total_price') {
      const qtyTxt = f.quantity === 2 ? 'two ' : f.quantity ? `${f.quantity} ` : ''
      const q =
        langCode === 'hi'
          ? `${qtyTxt}${f.item} (${f.room}) ka daam kitna hai?`
          : langCode === 'te'
          ? `${qtyTxt}${f.item} (${f.room}) dhara entha?`
          : langCode === 'ta'
          ? `${qtyTxt}${f.item} (${f.room}) vilai yevvalavu?`
          : `What is the total price for ${qtyTxt}${f.item} in the ${f.room}?`
      setAssistantPrompt(q)
      setStage(VOICE_STAGE.ASKING_MISSING)
      speak(q, langCode)
    } else if (missing === 'item') {
      const q = 'Which item should be added or changed?'
      setAssistantPrompt(q)
      setStage(VOICE_STAGE.ASKING_MISSING)
      speak(q, langCode)
    } else if (missing === 'room') {
      const q = `Which room is the ${f.item} for?`
      setAssistantPrompt(q)
      setStage(VOICE_STAGE.ASKING_MISSING)
      speak(q, langCode)
    }
  }, [speak])

  const triggerReadback = useCallback(async (f, langCode = language, ambiguityResolved = false, precomputedPreview = null) => {
    if (!f.item || !f.room || f.total_price == null || f.total_price <= 0) {
      promptForMissing(f, langCode)
      return
    }
    try {
      let data = precomputedPreview
      if (!data) {
        const r = await api.post('/voice/readback', {
          item: f.item,
          quantity: f.quantity || 1,
          room: f.room,
          finish: f.finish,
          total_price: f.total_price,
          language: langCode,
          ambiguity_resolved: ambiguityResolved,
        })
        data = r.data
      }

      if (!ambiguityResolved && (data.requires_clarification || data.ambiguous_price || data.ambiguous_quantity)) {
        const ambig = data.ambiguous_price || data.ambiguous_quantity
        setAmbiguousObj(ambig)
        setAssistantPrompt(ambig.prompt)
        setStage(VOICE_STAGE.AMBIGUOUS_PAIR)
        await speak(ambig.speech_text || ambig.prompt, langCode)
        return
      }

      setReadbackText(data.readback_text)
      setAmbiguousObj(null)
      setUncertainValue(null)
      setFieldSources(prev => ({
        ...prev,
        item: prev.item || 'confirmed',
        room: prev.room || 'confirmed',
        total_price: prev.total_price || 'confirmed',
      }))
      setAssistantPrompt('Review the read-back summary and confirm to send to homeowner')
      setStage(VOICE_STAGE.CONFIRMING)
      if (!ttsUnavailableForLang && data.speech_text) {
        await speak(data.speech_text, langCode)
      }
    } catch {
      const fallbackText = `${f.quantity || 1} ${f.item} in ${f.room}. Total ${formatINR(f.total_price)}. Price digits: ${digitByDigit(f.total_price)}.`
      setReadbackText(fallbackText)
      setStage(VOICE_STAGE.CONFIRMING)
    }
  }, [language, promptForMissing, speak, ttsUnavailableForLang])

  const resetForm = useCallback((clearStorage = true, targetStage = VOICE_STAGE.IDLE) => {
    setStage(targetStage)
    setClientRequestId(makeRequestId())
    setFields({ item: null, quantity: null, room: null, finish: null, total_price: null, specs: null, description: null })
    setFieldSources({})
    setRawTranscript('')
    setAssistantPrompt('')
    setReadbackText('')
    setAmbiguousObj(null)
    setUncertainValue(null)
    setFieldFails({ item: 0, quantity: 0, room: 0, finish: 0, total_price: 0 })
    setFallbackMode(null)
    setFallbackTarget(null)
    clearErrors()
    onClearParent?.()
    if (clearStorage) clearActiveDraft()
  }, [clearActiveDraft, clearErrors, onClearParent])

  const submitChange = useCallback(async () => {
    const f = fieldsRef.current
    if (!f.item || !f.room || f.total_price == null || f.total_price <= 0) {
      toast.error('Please complete Item, Room, and Total Price before sending.')
      return
    }
    if (ambiguousObj) {
      toast.error('Please clarify the ambiguous amount or quantity first.')
      return
    }

    const confirmedTxt = readbackText || `${f.quantity || 1} ${f.item} in ${f.room}. Total ${formatINR(f.total_price)}`
    const payload = {
      item: f.item,
      quantity: f.quantity || 1,
      room: f.room,
      finish: f.finish || null,
      total_price: Number(f.total_price),
      description: f.description || null,
      specs: f.specs || null,
      voice_transcript: rawTranscript || null,
      confirmed_text: confirmedTxt,
      client_request_id: clientRequestId,
      parent_change_order_id: parentChangeOrder?.id || null,
    }

    if (!isOnline) {
      await enqueueConfirmedSend({ ...payload, fields: f, rawTranscript, syncStatus: 'queued' })
      await clearActiveDraft()
      toast('Offline — saved in confirmed outbox. Will sync on reconnect.')
      setLastSubmittedSummary({ item: f.item, room: f.room, total_price: f.total_price, offline: true })
      resetForm(false, VOICE_STAGE.SUBMITTED)
      return
    }

    setSubmitting(true)
    let createdOrder = null
    try {
      const cr = await api.post('/changes/', payload)
      createdOrder = cr.data
      await api.post(`/changes/${cr.data.id}/send`, {
        expected_version: cr.data.version,
        confirmed_text: confirmedTxt,
      })
      await clearActiveDraft()
      trackEvent('change_order_sent', { item: f.item, room: f.room })
      toast.success('Confirmed and sent to homeowner!')
      onChangeCreated?.(cr.data)
      setLastSubmittedSummary({ id: cr.data.id, item: f.item, room: f.room, total_price: f.total_price, offline: false })
      resetForm(false, VOICE_STAGE.SUBMITTED)
    } catch (err) {
      if (!err.response) {
        await enqueueConfirmedSend({
          ...payload,
          fields: f,
          rawTranscript,
          serverChangeId: createdOrder?.id || null,
          syncStatus: createdOrder ? 'partial_created' : 'queued',
          lastError: 'Connection lost during submission',
        })
        await clearActiveDraft()
        toast('Connection dropped — saved safely in sync queue.')
        resetForm(false, VOICE_STAGE.IDLE)
      } else {
        toast.error(err.response?.data?.detail || 'Failed to send change order')
      }
    } finally {
      setSubmitting(false)
    }
  }, [ambiguousObj, clientRequestId, clearActiveDraft, enqueueConfirmedSend, isOnline, onChangeCreated, parentChangeOrder, rawTranscript, readbackText, resetForm])

  const openFallbackForField = (field) => {
    setFallbackTarget(field)
    setFallbackMode(field === 'total_price' || field === 'quantity' ? 'numpad' : 'dropdown')
  }

  const handleFieldFailure = useCallback((targetField, activeLang) => {
    setFieldFails(prev => {
      const nextCount = (prev[targetField] || 0) + 1
      if (nextCount >= 2) {
        toast(`Opening manual ${targetField === 'total_price' || targetField === 'quantity' ? 'numpad' : 'picker'} after 2 attempts.`)
        openFallbackForField(targetField)
        return { ...prev, [targetField]: 0 }
      }
      const msg =
        targetField === 'total_price'
          ? 'Could not catch the price. Please say it clearly or tap the amount box.'
          : `Could not catch the ${targetField}. Please repeat.`
      setAssistantPrompt(msg)
      speak(msg, activeLang)
      return { ...prev, [targetField]: nextCount }
    })
  }, [speak])

  const resolveAmbiguousSelection = useCallback(async (chosenValue) => {
    if (!ambiguousObj) return
    const targetField = ambiguousObj.field === 'quantity' ? 'quantity' : 'total_price'
    const updated = { ...fieldsRef.current, [targetField]: chosenValue }
    setFields(updated)
    setFieldSources(prev => ({ ...prev, [targetField]: 'confirmed' }))
    setAmbiguousObj(null)
    await triggerReadback(updated, language, true)
  }, [ambiguousObj, language, triggerReadback])

  const handleTranscript = useCallback(async (text, confidence = 0.9) => {
    const cleaned = (text || '').trim()
    if (!cleaned) return
    if (stageRef.current === VOICE_STAGE.SUBMITTED) {
      setLastSubmittedSummary(null)
    }
    setRawTranscript(prev => (prev ? `${prev} · ${cleaned}` : cleaned))
    const curStage = stageRef.current
    const curFields = fieldsRef.current

    if (curStage === VOICE_STAGE.CONFIRMING) {
      if (detectConfirmPhrase(cleaned, language)) {
        await submitChange()
        return
      }
      if (detectChangePhrase(cleaned)) {
        setStage(VOICE_STAGE.EDITING)
        setReadbackText('')
        setAssistantPrompt('Tap any field below to update details, or speak again.')
        speak('Okay, tap a field to edit.', language)
        return
      }
    }

    if (curStage === VOICE_STAGE.AMBIGUOUS_PAIR && ambiguousObj) {
      const low = cleaned.toLowerCase()
      const [optA, optB] = ambiguousObj.options
      let chosen = null
      if (low.includes('first') || low.includes('one')) chosen = optA
      else if (low.includes('second') || low.includes('two')) chosen = optB
      else {
        try {
          const r = await api.post('/voice/extract', { transcript: cleaned, language })
          const cand = ambiguousObj.field === 'quantity' ? r.data.fields?.quantity : r.data.fields?.total_price
          if (cand === optA || cand === optB) chosen = cand
        } catch {}
      }
      if (chosen != null) {
        await resolveAmbiguousSelection(chosen)
        return
      }
      speak(`Please say ${ambiguousObj.formatted_options[0]} or ${ambiguousObj.formatted_options[1]}, or tap a button.`, language)
      return
    }

    if (curStage === VOICE_STAGE.UNCERTAIN_SINGLE && uncertainValue != null) {
      if (detectConfirmPhrase(cleaned, language)) {
        const updated = { ...curFields, total_price: uncertainValue }
        setFields(updated)
        setFieldSources(prev => ({ ...prev, total_price: 'confirmed' }))
        setUncertainValue(null)
        await triggerReadback(updated, language, true)
        return
      }
      if (detectChangePhrase(cleaned)) {
        setUncertainValue(null)
        setStage(VOICE_STAGE.ASKING_MISSING)
        handleFieldFailure('total_price', language)
        return
      }
    }

    try {
      const r = await api.post('/voice/extract', { transcript: cleaned, language })
      const {
        fields: extracted,
        detected_language,
        ambiguous_price,
        ambiguous_quantity,
        requires_clarification,
        readback_preview,
      } = r.data

      const activeLang = detected_language || language
      if (detected_language && detected_language !== language) {
        onLanguageDetected?.(detected_language)
      }

      const merged = { ...curFields }
      const nextSources = { ...fieldSources }
      let changedAny = false
      for (const k of ['item', 'quantity', 'room', 'finish', 'total_price']) {
        if (extracted[k] != null) {
          merged[k] = extracted[k]
          nextSources[k] = 'recognized'
          changedAny = true
        }
      }

      const awaitedField = nextMissingField(curFields) || 'total_price'
      if (!changedAny || (curStage === VOICE_STAGE.ASKING_MISSING && awaitedField === 'total_price' && extracted.total_price == null)) {
        handleFieldFailure(awaitedField, activeLang)
        return
      }

      setFieldFails(prev => {
        const next = { ...prev }
        for (const k of Object.keys(extracted)) {
          if (extracted[k] != null) next[k] = 0
        }
        return next
      })

      if (extracted.total_price != null && confidence >= 0.4 && confidence < 0.72 && !ambiguous_price) {
        setFields({ ...merged, total_price: null })
        setFieldSources(nextSources)
        setUncertainValue(extracted.total_price)
        const q = `Did you say ${formatINR(extracted.total_price)}? Say Yes or No.`
        setAssistantPrompt(q)
        setStage(VOICE_STAGE.UNCERTAIN_SINGLE)
        speak(`Did you say ${extracted.total_price} rupees? Say yes or no.`, activeLang)
        return
      }

      setFields(merged)
      setFieldSources(nextSources)

      const ambig = ambiguous_price || ambiguous_quantity
      if (requires_clarification && ambig) {
        setAmbiguousObj(ambig)
        setAssistantPrompt(ambig.prompt)
        setStage(VOICE_STAGE.AMBIGUOUS_PAIR)
        await speak(ambig.speech_text || ambig.prompt, activeLang)
        return
      }

      const missing = nextMissingField(merged)
      if (missing) {
        promptForMissing(merged, activeLang)
      } else {
        await triggerReadback(merged, activeLang, false, readback_preview)
      }
    } catch {
      toast.error('Could not process speech. Please try again or use manual fields.')
    }
  }, [
    language, ambiguousObj, uncertainValue, submitChange, resolveAmbiguousSelection,
    triggerReadback, promptForMissing, speak, handleFieldFailure, onLanguageDetected, fieldSources
  ])

  const samples = SAMPLE_STEPS[language] || SAMPLE_STEPS.en
  const nextSample =
    stage === VOICE_STAGE.CONFIRMING
      ? { label: `Try sample: "${samples.confirm}"`, text: samples.confirm }
      : stage === VOICE_STAGE.ASKING_MISSING && !fields.total_price
      ? { label: `Try sample: "${samples.price}"`, text: samples.price }
      : { label: `Try sample: "${samples.initial}"`, text: samples.initial }

  const isListening = status === 'listening'
  const isProcessing = status === 'processing'
  const hasAnyField = fields.item || fields.quantity || fields.room || fields.finish || fields.total_price || fields.specs

  // Visual voice state pill label
  const stateLabel = isListening
    ? (speechDetected ? 'Listening · Voice detected' : 'Listening…')
    : isProcessing
    ? 'Processing speech…'
    : !isOnline
    ? 'Offline Mode'
    : micError || noiseWarning
    ? 'Attention Needed'
    : stage === VOICE_STAGE.ASKING_MISSING
    ? 'Missing Information'
    : stage === VOICE_STAGE.AMBIGUOUS_PAIR
    ? 'Clarification Required'
    : stage === VOICE_STAGE.EDITING
    ? 'Review & Edit'
    : stage === VOICE_STAGE.CONFIRMING
    ? 'Read-Back Ready'
    : stage === VOICE_STAGE.SUBMITTED
    ? 'Submitted'
    : 'Ready'

  return (
    <div className="flex flex-col gap-3.5">
      {/* Status Pill + Reply Voice + Wood/Metal Specs */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E8D8BD]">
        <div className="flex items-center gap-2">
          <span className={clsx(
            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border',
            isListening
              ? 'bg-red-50 text-red-700 border-red-200'
              : stage === VOICE_STAGE.AMBIGUOUS_PAIR || stage === VOICE_STAGE.ASKING_MISSING
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : stage === VOICE_STAGE.CONFIRMING
              ? 'bg-[#FDF3F4] text-[#6B1D2A] border-[#E8D8BD]'
              : stage === VOICE_STAGE.SUBMITTED
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-[#F3E3C3] text-[#49372B] border-[#E8D8BD]'
          )}>
            {stateLabel}
          </span>
          <button
            type="button"
            onClick={() => speak('Ready. Tell me what extra work was requested.', language)}
            disabled={isSpeaking}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#816D60] hover:text-[#6B1D2A] disabled:opacity-50"
          >
            <Play size={11} className="fill-current text-[#6B1D2A]" />
            <span className="hidden sm:inline">{activeVoiceName}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowSpecBuilder(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F3E3C3] hover:bg-[#E8D8BD] border border-[#E8D8BD] text-xs font-semibold text-[#49372B]"
        >
          <Layers size={13} className="text-[#6B1D2A]" />
          {fields.specs ? 'Edit Carpentry Specs' : '+ Carpentry Specs'}
        </button>
      </div>

      {parentChangeOrder && (
        <div className="bg-[#FDF8EB] border border-[#F0D496] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span>
            Follow-up to started <strong>#CO-{parentChangeOrder.id}</strong> ({parentChangeOrder.item})
          </span>
          <button type="button" onClick={() => resetForm(true)} className="text-[#816D60] hover:text-[#49372B] font-semibold">
            Clear link
          </button>
        </div>
      )}

      {/* Submitted Success Banner */}
      {stage === VOICE_STAGE.SUBMITTED && lastSubmittedSummary && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 size={18} className="text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-emerald-900">
                {lastSubmittedSummary.offline ? 'Confirmed & Queued Offline' : 'Sent to Homeowner for Approval'}
              </p>
              <p className="text-xs text-emerald-800 mt-0.5 capitalize">
                {lastSubmittedSummary.item} ({lastSubmittedSummary.room}) · {formatINR(lastSubmittedSummary.total_price)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setLastSubmittedSummary(null); setStage(VOICE_STAGE.IDLE) }}
            className="text-xs font-bold text-emerald-800 underline shrink-0"
          >
            New
          </button>
        </div>
      )}

      {/* Noise Warning */}
      <AnimatePresence>
        {noiseWarning && (
          <motion.div
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="bg-red-50 border border-red-200 rounded-xl p-4"
          >
            <div className="flex items-start gap-3 mb-3">
              <AlertTriangle className="text-red-700 shrink-0 mt-0.5" size={18} />
              <div>
                <p className="text-red-900 font-bold text-sm">Too noisy — please repeat</p>
                <p className="text-red-800 text-xs mt-0.5">
                  SHILPI never guesses prices in background noise. Retry or tap a field to enter directly.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { clearErrors(); toggleListening() }}
                className="tap-target rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Mic size={15} /> Retry Mic
              </button>
              <button
                type="button"
                onClick={() => { clearErrors(); openFallbackForField(nextMissingField(fields) || 'item') }}
                className="tap-target rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-[#49372B] font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <Keyboard size={15} /> Manual Keypad
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mic Error */}
      <AnimatePresence>
        {micError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-3"
          >
            <Keyboard className="text-amber-700 shrink-0" size={17} />
            <div className="flex-1">
              <p className="text-amber-900 font-semibold text-xs">{micError}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spoken Prompt Banner */}
      {(assistantPrompt || isSpeaking) && (
        <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl px-3.5 py-3 flex items-center gap-3">
          <div className={clsx(
            'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
            isSpeaking ? 'bg-[#6B1D2A] text-white' : 'bg-[#FDF3F4] text-[#6B1D2A] border border-[#E8D8BD]'
          )}>
            <Volume2 size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#6B1D2A]">
              {isSpeaking ? 'Speaking · Mic paused' : 'Clarification / Prompt'}
            </p>
            <p className="text-sm text-[#49372B] font-semibold leading-snug mt-0.5">
              {assistantPrompt}
            </p>
          </div>
        </div>
      )}

      {/* Real-time Transcript */}
      {(interimTranscript || rawTranscript) && (
        <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] uppercase tracking-wide text-[#816D60] font-bold mb-0.5">
            {interimTranscript ? 'Live Transcript…' : 'Recognized Speech'}
          </p>
          <p className="text-sm text-[#49372B] italic">
            "{interimTranscript || rawTranscript}"
          </p>
        </div>
      )}

      {/* Standardized Ambiguous Price / Quantity Clarification */}
      <AnimatePresence>
        {stage === VOICE_STAGE.AMBIGUOUS_PAIR && ambiguousObj && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="bg-amber-50 border border-amber-300 rounded-xl p-4"
          >
            <p className="text-amber-950 font-bold text-sm text-center mb-3">
              {ambiguousObj.prompt}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {ambiguousObj.options.map((val, idx) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => resolveAmbiguousSelection(val)}
                  className="tap-target rounded-xl bg-[#FFF8EA] hover:bg-[#6B1D2A] border-2 border-[#C07D18] hover:border-[#6B1D2A] text-[#49372B] hover:text-white font-extrabold text-xl tabular-nums transition-colors py-3"
                >
                  {ambiguousObj.formatted_options?.[idx] || (ambiguousObj.field === 'quantity' ? `×${val}` : formatINR(val))}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-amber-900 text-center mt-2">
              Tap the exact {ambiguousObj.field === 'quantity' ? 'quantity' : 'amount'} or say it aloud to continue
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Uncertain Single Price Confirmation */}
      <AnimatePresence>
        {stage === VOICE_STAGE.UNCERTAIN_SINGLE && uncertainValue != null && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="bg-amber-50 border border-amber-300 rounded-xl p-4"
          >
            <p className="text-amber-950 font-bold text-sm text-center mb-3">
              Did you say <span className="text-lg tabular-nums">{formatINR(uncertainValue)}</span>?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => { setUncertainValue(null); handleFieldFailure('total_price', language) }}
                className="tap-target rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-[#49372B] font-semibold text-sm"
              >
                No, repeat
              </button>
              <button
                type="button"
                onClick={() => {
                  const updated = { ...fields, total_price: uncertainValue }
                  setFields(updated)
                  setFieldSources(prev => ({ ...prev, total_price: 'confirmed' }))
                  setUncertainValue(null)
                  triggerReadback(updated, language, true)
                }}
                className="tap-target rounded-lg bg-[#6B1D2A] text-white font-bold text-sm"
              >
                Yes, {formatINR(uncertainValue)}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editable Structured Field Chips */}
      {(stage !== VOICE_STAGE.IDLE && stage !== VOICE_STAGE.SUBMITTED) || hasAnyField || micError ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <ChipField
              label="Item"
              value={fields.item}
              source={fieldSources.item}
              onEdit={() => openFallbackForField('item')}
            />
            <ChipField
              label="Quantity"
              value={fields.quantity != null ? `×${fields.quantity}` : null}
              source={fieldSources.quantity}
              onEdit={() => openFallbackForField('quantity')}
            />
            <ChipField
              label="Room"
              value={fields.room}
              source={fieldSources.room}
              onEdit={() => openFallbackForField('room')}
            />
            <ChipField
              label="Finish"
              value={fields.finish}
              source={fieldSources.finish}
              placeholder="optional"
              onEdit={() => openFallbackForField('finish')}
            />
            <ChipField
              label="Total Quoted Price"
              value={fields.total_price != null ? formatINR(fields.total_price) : null}
              source={fieldSources.total_price}
              onEdit={() => openFallbackForField('total_price')}
              fullWidth
              highlight
            />
          </div>
          {fields.specs && (
            <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg px-3 py-2 text-xs text-[#816D60] flex flex-wrap gap-x-3 gap-y-1">
              <span><strong className="text-[#49372B]">Shape:</strong> {fields.specs.shape}</span>
              <span><strong className="text-[#49372B]">Wood:</strong> {fields.specs.wood_type}</span>
              <span><strong className="text-[#49372B]">Coating:</strong> {fields.specs.coating}</span>
              <span><strong className="text-[#49372B]">Metal:</strong> {fields.specs.metal_type}</span>
            </div>
          )}
        </div>
      ) : null}

      {/* Manual Numpad / Dropdown Picker */}
      <AnimatePresence>
        {fallbackMode === 'numpad' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <NumPad
              isQuantity={fallbackTarget === 'quantity'}
              value={fallbackTarget === 'quantity' ? (fields.quantity || '') : (fields.total_price || '')}
              label={fallbackTarget === 'quantity' ? 'Enter Quantity' : 'Enter Total Price (₹)'}
              onConfirm={(val) => {
                const updated = { ...fields, [fallbackTarget]: val }
                setFields(updated)
                setFieldSources(prev => ({ ...prev, [fallbackTarget]: 'edited' }))
                setFallbackMode(null)
                setFallbackTarget(null)
                setFieldFails(prev => ({ ...prev, [fallbackTarget]: 0 }))
                setReadbackText('')
                if (updated.item && updated.room && updated.total_price > 0) {
                  triggerReadback(updated, language, true)
                } else {
                  setStage(VOICE_STAGE.EDITING)
                }
              }}
              onCancel={() => { setFallbackMode(null); setFallbackTarget(null) }}
            />
          </motion.div>
        )}
        {fallbackMode === 'dropdown' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <DropdownPad
              label={`Select ${fallbackTarget}`}
              currentValue={fields[fallbackTarget]}
              options={fallbackTarget === 'item' ? ITEMS : fallbackTarget === 'room' ? ROOMS : FINISHES}
              onSelect={(val) => {
                const updated = { ...fields, [fallbackTarget]: val }
                setFields(updated)
                setFieldSources(prev => ({ ...prev, [fallbackTarget]: 'edited' }))
                setFallbackMode(null)
                setFallbackTarget(null)
                setFieldFails(prev => ({ ...prev, [fallbackTarget]: 0 }))
                setReadbackText('')
                if (updated.item && updated.room && updated.total_price > 0) {
                  triggerReadback(updated, language, true)
                } else {
                  setStage(VOICE_STAGE.EDITING)
                }
              }}
              onCancel={() => { setFallbackMode(null); setFallbackTarget(null) }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Read-Back Confirmation Panel */}
      <AnimatePresence>
        {stage === VOICE_STAGE.CONFIRMING && readbackText && !fallbackMode && !ambiguousObj && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="bg-[#F3E3C3]/75 border border-[#C07D18]/45 rounded-xl p-4"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] text-[#6B1D2A] font-bold uppercase tracking-wide flex items-center gap-1.5">
                <Volume2 size={14} /> {isSpeaking ? 'Reading aloud…' : 'Read-Back Confirmation'}
              </span>
              {!isOnline && (
                <span className="text-[11px] text-amber-800 flex items-center gap-1 font-semibold">
                  <WifiOff size={12} /> Queued Offline
                </span>
              )}
            </div>

            {ttsUnavailableForLang && (
              <div className="bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 mb-3 text-xs text-amber-900">
                Spoken voice unavailable for this language. Please verify the text and digit sequence below.
              </div>
            )}

            <p className="text-sm text-[#49372B] leading-relaxed font-semibold mb-3">
              {readbackText}
            </p>

            <div className="bg-[#FFF8EA] border border-[#E8D8BD] rounded-lg p-3 mb-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#816D60]">Quantity ({fields.quantity || 1}):</span>
                <span className="text-[#49372B] font-semibold">{digitByDigit(fields.quantity || 1)}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#816D60]">Price digits ({formatINR(fields.total_price)}):</span>
                <div className="flex gap-1 flex-wrap justify-end">
                  {digitArray(fields.total_price).map((d, i) => (
                    <span key={i} className="w-5 h-6 rounded bg-[#F3E3C3] border border-[#C07D18]/60 text-[#49372B] font-bold flex items-center justify-center tabular-nums">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => { setStage(VOICE_STAGE.EDITING); setReadbackText('') }}
                className="tap-target rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] hover:bg-[#F3E3C3] text-[#49372B] font-semibold text-sm flex items-center justify-center gap-1.5"
              >
                <Edit3 size={15} /> Edit Details
              </button>
              <button
                type="button"
                onClick={submitChange}
                disabled={submitting || isSpeaking}
                className="tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-action disabled:opacity-50"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={17} />}
                {isOnline ? 'Confirm & Send to Homeowner' : 'Confirm (Queue Offline)'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {stage === VOICE_STAGE.EDITING && !fallbackMode && fields.item && fields.room && fields.total_price > 0 && (
        <button
          type="button"
          onClick={() => triggerReadback(fields, language, true)}
          className="tap-target w-full rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-action"
        >
          <Volume2 size={17} /> Review Read-Back & Confirm
        </button>
      )}

      {/* Primary Mic Button (Animates ONLY while actively recording) */}
      {!fallbackMode && (
        <div className="flex flex-col items-center gap-2.5 pt-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (micError) clearErrors()
                toggleListening()
              }}
              disabled={isSpeaking || isProcessing}
              aria-label={isListening ? 'Stop recording' : 'Tap to speak'}
              className={clsx(
                'relative w-20 h-20 rounded-full flex items-center justify-center transition-all active:scale-95',
                isListening
                  ? 'bg-red-700 mic-pulse text-white shadow-elevated ring-4 ring-red-200'
                  : 'bg-[#6B1D2A] hover:bg-[#521520] text-white shadow-action ring-4 ring-[#C07D18]/25',
                (isSpeaking || isProcessing) && 'opacity-55 cursor-not-allowed'
              )}
            >
              {isProcessing ? (
                <Loader2 size={28} className="animate-spin" />
              ) : isListening ? (
                <Square size={22} fill="currentColor" />
              ) : (
                <Mic size={28} />
              )}
            </button>
          </div>

          {isListening && (
            <div className="inline-flex items-end gap-1 h-5 px-3 py-1 rounded-full bg-[#F3E3C3] border border-[#E8D8BD]" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <motion.span
                  key={idx}
                  className="w-1 rounded-full bg-[#6B1D2A]"
                  animate={{ height: ['4px', `${10 + ((idx * 5) % 10)}px`, '5px'] }}
                  transition={{
                    duration: 0.65,
                    repeat: Infinity,
                    repeatType: 'reverse',
                    delay: idx * 0.08,
                  }}
                />
              ))}
            </div>
          )}

          <p className="text-sm font-bold text-[#49372B] text-center">
            {isSpeaking
              ? 'Speaking… microphone paused'
              : isListening
              ? (speechDetected ? 'Hearing speech… tap to stop' : 'Listening… speak clearly')
              : micError
              ? 'Tap mic to retry or enter manually'
              : stage === VOICE_STAGE.CONFIRMING
              ? 'Tap to say "Confirm" or "Change"'
              : 'Tap to Speak'}
          </p>

          {/* Manual Command Backup */}
          <div className="w-full flex items-center gap-2 pt-1">
            <input
              type="text"
              value={manualCommandText}
              onChange={e => setManualCommandText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && manualCommandText.trim() && !isSpeaking) {
                  e.preventDefault()
                  handleTranscript(manualCommandText.trim(), 0.96)
                  setManualCommandText('')
                }
              }}
              placeholder={
                stage === VOICE_STAGE.CONFIRMING
                  ? 'Type "confirm" or "change"…'
                  : stage === VOICE_STAGE.ASKING_MISSING
                  ? 'Type missing value (e.g. "Aath hazaar")…'
                  : 'Manual entry (e.g. "Add two drawers in guest bedroom")…'
              }
              disabled={isSpeaking}
              className="flex-1 h-10 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] px-3 text-xs text-[#49372B] placeholder:text-[#816D60]"
            />
            <button
              type="button"
              onClick={() => {
                if (!manualCommandText.trim() || isSpeaking) return
                handleTranscript(manualCommandText.trim(), 0.96)
                setManualCommandText('')
              }}
              disabled={isSpeaking || !manualCommandText.trim()}
              className="h-10 px-4 rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-bold disabled:opacity-40"
            >
              Enter
            </button>
          </div>

          {/* Secondary Demo Sample Phrase Controls */}
          <div className="w-full pt-2 border-t border-[#E8D8BD] flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleTranscript(nextSample.text, 0.96)}
              disabled={isSpeaking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3E3C3] hover:bg-[#E8D8BD] border border-[#E8D8BD] text-xs font-semibold text-[#49372B] disabled:opacity-50"
            >
              <Sparkles size={12} className="text-[#C07D18]" /> {nextSample.label}
            </button>
            {stage === VOICE_STAGE.ASKING_MISSING && !fields.total_price && (
              <button
                type="button"
                onClick={() => handleTranscript(samples.ambiguous, 0.96)}
                disabled={isSpeaking}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900"
              >
                Sample 15k / 50k Ambiguity
              </button>
            )}
            {!hasAnyField && stage === VOICE_STAGE.IDLE && (
              <button
                type="button"
                onClick={() => { setStage(VOICE_STAGE.EDITING); openFallbackForField('item') }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-semibold text-[#816D60] hover:text-[#49372B]"
              >
                <Keyboard size={12} /> Manual Entry
              </button>
            )}
          </div>
        </div>
      )}

      {(stage !== VOICE_STAGE.IDLE && stage !== VOICE_STAGE.SUBMITTED) || hasAnyField ? (
        <button
          type="button"
          onClick={() => resetForm(true)}
          className="text-xs text-[#816D60] hover:text-[#49372B] mx-auto flex items-center gap-1.5 py-1 font-medium"
        >
          <RefreshCw size={12} /> Clear Private Draft
        </button>
      ) : null}

      {/* Carpentry Spec Modal */}
      <AnimatePresence>
        {showSpecBuilder && (
          <div className="fixed inset-0 bg-[#49372B]/55 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={() => setShowSpecBuilder(false)}>
            <motion.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-4xl studio-card p-6 max-h-[92dvh] overflow-y-auto"
            >
              <h3 className="text-xl font-bold font-display text-[#49372B] mb-4">
                Attach Carpentry & Material Specifications
              </h3>
              <CarpentryConfigurator
                mode="supervisor"
                initialData={fields}
                onCancel={() => setShowSpecBuilder(false)}
                onSubmit={(cfg) => {
                  const updated = {
                    ...fields,
                    item: cfg.item,
                    quantity: cfg.quantity,
                    room: cfg.room,
                    finish: cfg.finish,
                    description: cfg.description,
                    specs: cfg.specs,
                  }
                  setFields(updated)
                  setFieldSources(prev => ({ ...prev, item: 'edited', quantity: 'edited', room: 'edited', finish: 'edited' }))
                  setShowSpecBuilder(false)
                  if (updated.total_price > 0) {
                    triggerReadback(updated, language, true)
                  } else {
                    setStage(VOICE_STAGE.EDITING)
                    toast.success('Specifications attached! Speak or enter the quoted price.')
                  }
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ChipField({ label, value, source, placeholder = 'Missing — tap to set', onEdit, fullWidth = false, highlight = false }) {
  const isMissing = !value
  const sourceBadge =
    isMissing
      ? 'Missing'
      : source === 'confirmed'
      ? 'Confirmed'
      : source === 'edited'
      ? 'Edited'
      : source === 'recognized'
      ? 'Voice'
      : null

  return (
    <button
      type="button"
      onClick={onEdit}
      className={clsx(
        'edit-chip flex flex-col justify-center gap-0.5',
        fullWidth && 'col-span-2',
        isMissing && 'border-dashed border-amber-300 bg-amber-50/40',
        !isMissing && source === 'edited' && 'border-[#C07D18] bg-[#FDF8EB]',
        !isMissing && source === 'confirmed' && 'border-[#6B1D2A]/45 bg-[#FDF3F4]',
        highlight && value && 'border-[#6B1D2A]/65 bg-[#FDF3F4]'
      )}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="text-[11px] text-[#816D60] font-bold">{label}</span>
        {sourceBadge && (
          <span className={clsx(
            'text-[10px] font-bold px-1.5 py-0.5 rounded',
            isMissing
              ? 'bg-amber-100 text-amber-800'
              : source === 'edited'
              ? 'bg-[#FDF8EB] text-[#9A6210]'
              : 'bg-[#F3E3C3] text-[#6B1D2A]'
          )}>
            {sourceBadge}
          </span>
        )}
      </div>
      <span className={clsx(
        'text-sm sm:text-base font-bold capitalize truncate w-full',
        value
          ? highlight
            ? 'text-[#6B1D2A] text-lg tabular-nums'
            : 'text-[#49372B]'
          : 'text-amber-800 italic font-medium text-xs'
      )}>
        {value || placeholder}
      </span>
    </button>
  )
}
