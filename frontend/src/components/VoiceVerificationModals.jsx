import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import {
  Mic, ShieldCheck, CheckCircle, AlertTriangle, X, Volume2, RotateCcw, Square, UserCheck, Package
} from 'lucide-react'
import api, { formatINR } from '../utils/api'
import { analyzeVoiceBlob, createMicLevelMonitor, blobToBase64, normalizeAsrText } from '../utils/voiceBio'
import { useVoice } from '../hooks/useVoice'

function MicLevelBars({ level = 0, active = false, hasVoice = false }) {
  const bars = [0.35, 0.55, 0.78, 0.95, 1.0, 0.92, 0.74, 0.52, 0.34]
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex items-end justify-center gap-1 h-7 px-3 py-1 rounded-full bg-[#F5F5F0] border border-[#E3E5DF]">
        {bars.map((mult, idx) => {
          const h = active ? Math.max(4, Math.min(20, Math.round((level / 100) * 20 * mult + (level > 4 ? 3 : 0)))) : 4
          return (
            <span
              key={idx}
              style={{ height: `${h}px` }}
              className={clsx(
                'w-1 rounded-full transition-all duration-75',
                !active ? 'bg-[#C8CDC8]' : hasVoice ? 'bg-emerald-600' : 'bg-forest-500'
              )}
            />
          )
        })}
      </div>
      {active && (
        <span className={clsx('text-[11px] font-semibold', hasVoice ? 'text-emerald-700' : 'text-slateMuted')}>
          {hasVoice ? 'Voice signal detected' : 'Listening… speak clearly into microphone'}
        </span>
      )}
    </div>
  )
}

function getSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return undefined
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  return candidates.find(t => MediaRecorder.isTypeSupported?.(t))
}

export function VoiceEnrollmentModal({ isOpen, userName, language = 'en', onEnrolled, onSkip }) {
  const [consentChecked, setConsentChecked] = useState(false)
  const [recording, setRecording] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [spokenText, setSpokenText] = useState('')
  const [micLevel, setMicLevel] = useState(0)
  const [voiceHeard, setVoiceHeard] = useState(false)
  const [error, setError] = useState(null)

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const stopMonitorRef = useRef(null)
  const chunksRef = useRef([])
  const recRef = useRef(null)
  const spokenRef = useRef('')
  const { speak, cancelSpeech } = useVoice({ language })

  const samplePhrase = `My name is ${userName || 'Priya Sharma'} and I approve scope changes from my SHILPI account`

  const cleanupCapture = useCallback(() => {
    try { stopMonitorRef.current?.() } catch {}
    stopMonitorRef.current = null
    try { recRef.current?.stop() } catch {}
    recRef.current = null
    if (mediaRecorderRef.current?.state === 'recording') {
      try { mediaRecorderRef.current.stop() } catch {}
    }
    try { streamRef.current?.getTracks().forEach(t => t.stop()) } catch {}
    streamRef.current = null
    setMicLevel(0)
  }, [])

  useEffect(() => {
    if (isOpen) {
      setError(null)
      setSpokenText('')
      spokenRef.current = ''
      setRecording(false)
      setProcessing(false)
      setVoiceHeard(false)
      setConsentChecked(false)
    } else {
      cleanupCapture()
      cancelSpeech()
    }
    return cleanupCapture
  }, [isOpen, cleanupCapture, cancelSpeech])

  if (!isOpen) return null

  const startEnrollment = async () => {
    if (!consentChecked) {
      setError('Please check the microphone recording consent box before recording.')
      return
    }
    setError(null)
    setSpokenText('')
    spokenRef.current = ''
    setVoiceHeard(false)
    cancelSpeech()

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser does not support audio recording. You can skip optional voice evidence and still approve via your authenticated account.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      streamRef.current = stream
      const mimeType = getSupportedAudioMime()
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = mr
      chunksRef.current = []

      stopMonitorRef.current = createMicLevelMonitor(stream, ({ level, hasVoiceActivity }) => {
        setMicLevel(level)
        if (hasVoiceActivity) setVoiceHeard(true)
      })

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
      if (SpeechRecognition) {
        const rec = new SpeechRecognition()
        recRef.current = rec
        rec.lang = 'en-IN'
        rec.interimResults = true
        rec.continuous = true
        rec.onresult = (e) => {
          let txt = ''
          for (let i = 0; i < e.results.length; i++) txt += ' ' + e.results[i][0].transcript
          const norm = normalizeAsrText(txt.trim())
          spokenRef.current = norm
          setSpokenText(norm)
        }
        rec.onerror = () => {}
        try { rec.start() } catch {}
      }

      mr.onstop = async () => {
        try { stopMonitorRef.current?.() } catch {}
        stopMonitorRef.current = null
        try { stream.getTracks().forEach(t => t.stop()) } catch {}
        streamRef.current = null
        if (recRef.current) { try { recRef.current.stop() } catch {} }
        recRef.current = null
        setRecording(false)
        setMicLevel(0)
        setProcessing(true)

        try {
          const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' })
          const analysis = await analyzeVoiceBlob(blob)
          if (!analysis.hasSpeech || !analysis.signature) {
            setError('No clear speech detected (microphone muted or too quiet). Please speak clearly or skip.')
            return
          }

          await api.post('/auth/voice-enroll', {
            voice_signature: analysis.signature,
            phrase: spokenRef.current || `[Audio Sample ${analysis.durationSec}s] ${samplePhrase}`,
            consent_given: true,
          })
          toast.success(`Optional voice reference saved (${analysis.durationSec}s)`)
          onEnrolled?.(spokenRef.current || samplePhrase)
        } catch (err) {
          setError(err.response?.data?.detail || 'Could not save voice sample. Please try again.')
        } finally {
          setProcessing(false)
        }
      }

      mr.start(250)
      setRecording(true)
    } catch (err) {
      cleanupCapture()
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError('Microphone permission denied. You can still approve all change orders securely via your authenticated account.')
      } else {
        setError('Could not access microphone. You can skip optional voice evidence.')
      }
    }
  }

  const stopEnrollment = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
  }

  return (
    <div className="fixed inset-0 bg-charcoal/55 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={onSkip}>
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md studio-card p-6"
      >
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-forest-50 border border-forest-200 flex items-center justify-center text-forest-500">
              <Mic size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold font-display text-charcoal">Optional Voice Reference</h3>
              <p className="text-xs text-slateMuted">For attaching spoken confirmation evidence</p>
            </div>
          </div>
          {onSkip && (
            <button type="button" onClick={onSkip} aria-label="Close" className="text-slateMuted hover:text-charcoal p-1">
              <X size={18} />
            </button>
          )}
        </div>

        <p className="text-xs text-slateMuted leading-relaxed mb-3">
          Your signed-in SHILPI account is always your primary approval authorization. Optionally, you may record a short voice sample to store spoken confirmation audio alongside approvals and compute a basic acoustic similarity indicator (not a production biometric identity guarantee).
        </p>

        <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FAF9F6] border border-[#E3E5DF] mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={e => setConsentChecked(e.target.checked)}
            className="mt-0.5 rounded border-[#E3E5DF] text-forest-500 focus:ring-forest-500"
          />
          <span className="text-xs text-charcoal leading-snug">
            I consent to SHILPI recording my microphone audio and saving it as optional approval evidence.
          </span>
        </label>

        <div className="bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg p-3.5 mb-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] uppercase tracking-wide font-bold text-forest-700">Sample sentence</span>
            <button
              type="button"
              onClick={() => speak(`Please say: ${samplePhrase}`, 'en')}
              className="text-xs text-forest-600 flex items-center gap-1 font-semibold"
            >
              <Volume2 size={13} /> Listen
            </button>
          </div>
          <p className="text-sm font-bold text-charcoal">"{samplePhrase}"</p>
          {spokenText && (
            <p className="text-xs text-emerald-700 mt-2 font-medium">Heard: "{spokenText}"</p>
          )}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-xs text-red-800 flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col items-center gap-3">
          <MicLevelBars level={micLevel} active={recording} hasVoice={voiceHeard} />
          <button
            type="button"
            onClick={recording ? stopEnrollment : startEnrollment}
            disabled={processing || !consentChecked}
            className={clsx(
              'w-16 h-16 rounded-full flex items-center justify-center text-white transition-colors shadow-sm disabled:opacity-45',
              recording ? 'bg-red-700 mic-pulse' : 'bg-forest-500 hover:bg-forest-600'
            )}
          >
            {recording ? <Square size={20} fill="currentColor" /> : <Mic size={24} />}
          </button>
          <p className="text-xs font-semibold text-charcoal text-center">
            {processing
              ? 'Analyzing audio sample…'
              : recording
              ? 'Recording… tap Stop when finished'
              : consentChecked
              ? 'Tap microphone & read aloud'
              : 'Check consent box above to enable microphone'}
          </p>
        </div>

        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="w-full mt-4 text-xs text-slateMuted hover:text-charcoal py-1.5 font-semibold"
          >
            Skip — Use standard account approvals only
          </button>
        )}
      </motion.div>
    </div>
  )
}

export function TwoStepApprovalModal({ change, language = 'en', voiceEnrolled = false, onClose, onApproved }) {
  const [step, setStep] = useState(1)
  const [consentChecked, setConsentChecked] = useState(false)
  const [recording, setRecording] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [spokenPhrase, setSpokenPhrase] = useState('')
  const [micLevel, setMicLevel] = useState(0)
  const [voiceHeard, setVoiceHeard] = useState(false)
  const [pendingProof, setPendingProof] = useState(null)
  const [error, setError] = useState(null)

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const stopMonitorRef = useRef(null)
  const chunksRef = useRef([])
  const recRef = useRef(null)
  const spokenRef = useRef('')

  const { speak, cancelSpeech } = useVoice({ language })

  const revokePreview = useCallback((proof) => {
    if (proof?.previewUrl) {
      try { URL.revokeObjectURL(proof.previewUrl) } catch {}
    }
  }, [])

  const cleanupCapture = useCallback(() => {
    try { stopMonitorRef.current?.() } catch {}
    stopMonitorRef.current = null
    try { recRef.current?.stop() } catch {}
    recRef.current = null
    if (mediaRecorderRef.current?.state === 'recording') {
      try { mediaRecorderRef.current.stop() } catch {}
    }
    try { streamRef.current?.getTracks().forEach(t => t.stop()) } catch {}
    streamRef.current = null
    setMicLevel(0)
  }, [])

  useEffect(() => {
    setStep(1)
    setConsentChecked(false)
    setRecording(false)
    setSubmitting(false)
    setSpokenPhrase('')
    spokenRef.current = ''
    setVoiceHeard(false)
    setError(null)
    setPendingProof(prev => {
      revokePreview(prev)
      return null
    })
    return () => {
      cleanupCapture()
      cancelSpeech()
    }
  }, [change?.id, cleanupCapture, cancelSpeech, revokePreview])

  if (!change) return null

  const metalName = change.specs?.metal_type
  const requiredPhrase = metalName
    ? `I want to buy this with ${metalName}`
    : `I approve this work for ${Math.round(change.total_price)} rupees`

  const submitFinalApproval = async ({ transcript = null, voiceSig = null, audioB64 = null, declinedVoice = false }) => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await api.post(`/changes/${change.id}/approve`, {
        expected_version: change.version,
        expected_total_price: change.total_price,
        step1_confirmed: true,
        voice_consent_given: Boolean(audioB64 || transcript),
        voice_evidence_declined: declinedVoice,
        voice_transcript: transcript,
        voice_signature: voiceSig,
        audio_proof_base64: audioB64,
      })
      toast.success(declinedVoice ? 'Approved via your authenticated account!' : 'Approved with recorded spoken evidence!')
      onApproved?.(res.data)
    } catch (err) {
      const msg = err.response?.data?.detail || 'Approval failed'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const startVoiceProof = async () => {
    if (!consentChecked) {
      setError('Please confirm microphone recording consent first, or choose "Approve without Voice Recording".')
      return
    }
    setError(null)
    setSpokenPhrase('')
    spokenRef.current = ''
    setVoiceHeard(false)
    setPendingProof(prev => { revokePreview(prev); return null })
    cancelSpeech()

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this browser. Use "Approve without Voice Recording" below.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      streamRef.current = stream
      const mimeType = getSupportedAudioMime()
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = mr
      chunksRef.current = []

      stopMonitorRef.current = createMicLevelMonitor(stream, ({ level, hasVoiceActivity }) => {
        setMicLevel(level)
        if (hasVoiceActivity) setVoiceHeard(true)
      })

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
      if (SpeechRecognition) {
        const rec = new SpeechRecognition()
        recRef.current = rec
        rec.lang = 'en-IN'
        rec.interimResults = true
        rec.continuous = true
        rec.onresult = (e) => {
          let txt = ''
          for (let i = 0; i < e.results.length; i++) txt += ' ' + e.results[i][0].transcript
          const norm = normalizeAsrText(txt.trim())
          spokenRef.current = norm
          setSpokenPhrase(norm)
        }
        rec.onerror = () => {}
        try { rec.start() } catch {}
      }

      mr.onstop = async () => {
        try { stopMonitorRef.current?.() } catch {}
        stopMonitorRef.current = null
        try { stream.getTracks().forEach(t => t.stop()) } catch {}
        streamRef.current = null
        if (recRef.current) { try { recRef.current.stop() } catch {} }
        recRef.current = null
        setRecording(false)
        setMicLevel(0)

        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' })
        const [analysis, b64] = await Promise.all([
          analyzeVoiceBlob(blob),
          blobToBase64(blob),
        ])

        if (!analysis.hasSpeech || !analysis.signature) {
          setError('No clear voice detected. Speak clearly closer to the mic, or approve directly with your account.')
          return
        }

        const capturedText = spokenRef.current.trim()
        if (capturedText) {
          await submitFinalApproval({
            transcript: capturedText,
            voiceSig: analysis.signature,
            audioB64: b64,
            declinedVoice: false,
          })
        } else {
          const previewUrl = URL.createObjectURL(blob)
          setPendingProof({
            previewUrl,
            audioB64: b64,
            signature: analysis.signature,
            durationSec: analysis.durationSec,
          })
        }
      }

      mr.start(250)
      setRecording(true)
    } catch (err) {
      cleanupCapture()
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError('Microphone permission denied. You can approve safely without voice recording below.')
      } else {
        setError('Microphone unavailable. You can approve safely without voice recording below.')
      }
    }
  }

  const stopVoiceProof = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
  }

  const linkedMaterialsTotal = change.specs?.materials_total
  const linkedOrderNum = change.linked_materials_order_number || change.specs?.materials_order_number

  return (
    <div className="fixed inset-0 bg-charcoal/55 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg studio-card p-5 sm:p-6 max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <span className="px-2.5 py-0.5 rounded bg-forest-50 border border-forest-200 text-forest-700 text-[11px] font-bold">
              Confirmation · Step {step} of 2 · v{change.version}
            </span>
            <h3 className="text-lg sm:text-xl font-bold font-display text-charcoal mt-2">
              {step === 1
                ? `You are approving this exact work for ${formatINR(change.total_price)}.`
                : 'Optional Recorded Voice Evidence'}
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-slateMuted hover:text-charcoal rounded-lg hover:bg-[#F5F5F0]">
            <X size={18} />
          </button>
        </div>

        {/* Exact Version Summary */}
        <div className="bg-[#FAF9F6] border border-[#E3E5DF] rounded-xl p-4 mb-4 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-slateMuted">#CO-{change.id} · Version {change.version}</span>
              <p className="font-bold text-charcoal capitalize text-base">
                {change.quantity}× {change.item} ({change.room})
              </p>
              {change.finish && <p className="text-xs text-slateMuted capitalize mt-0.5">Finish: {change.finish}</p>}
            </div>
            <span className="text-2xl font-extrabold font-display text-charcoal tabular-nums shrink-0">
              {formatINR(change.total_price)}
            </span>
          </div>

          {linkedOrderNum && (
            <div className="bg-brass-50 border border-brass-200 rounded-lg p-2.5 text-xs text-charcoal flex items-start gap-2">
              <Package size={14} className="text-brass-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Installation / Labour Quote Only</p>
                <p className="text-[11px] text-slateMuted">
                  Materials in order <strong>{linkedOrderNum}</strong>
                  {linkedMaterialsTotal != null ? ` (${formatINR(linkedMaterialsTotal)})` : ''} were ordered separately and are NOT billed again here.
                </p>
              </div>
            </div>
          )}

          {change.version > 1 && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg px-3 py-2 text-xs text-orange-900 font-semibold">
              Your previous approval does not apply to this revised v{change.version} request.
            </div>
          )}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-xs text-red-800 flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div key="step1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <p className="text-xs text-slateMuted leading-relaxed">
                Confirming authorizes work for this exact scope and price (<strong>{formatINR(change.total_price)}</strong>, version {change.version}) under your authenticated homeowner session.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="tap-target rounded-lg bg-white border border-[#E3E5DF] hover:bg-[#F5F5F0] text-charcoal font-semibold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="tap-target rounded-lg bg-forest-500 hover:bg-forest-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-action"
                >
                  <CheckCircle size={17} /> Continue to Confirm →
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="step2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              {/* Primary direct authenticated authorization */}
              <div className="border border-forest-200 bg-forest-50/60 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <UserCheck size={18} className="text-forest-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-charcoal">
                      Authorize via Authenticated Homeowner Account
                    </p>
                    <p className="text-[11px] text-slateMuted mt-0.5">
                      Primary authorization tied to your signed-in account, exact version v{change.version}, and {formatINR(change.total_price)}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => submitFinalApproval({ declinedVoice: true })}
                  disabled={submitting || recording}
                  className="tap-target w-full rounded-lg bg-forest-500 hover:bg-forest-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-action disabled:opacity-50"
                >
                  <ShieldCheck size={17} />
                  {submitting ? 'Submitting approval…' : `Approve ${formatINR(change.total_price)} Now`}
                </button>
              </div>

              {/* Optional voice evidence section with explicit consent */}
              <div className="border border-[#E3E5DF] bg-[#FAF9F6] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-charcoal">
                    Optional: Attach Spoken Confirmation Evidence
                  </p>
                  <button
                    type="button"
                    onClick={() => speak(`Please say: ${requiredPhrase}`, 'en')}
                    className="text-xs font-semibold text-forest-600 flex items-center gap-1"
                  >
                    <Volume2 size={13} /> Listen
                  </button>
                </div>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={e => setConsentChecked(e.target.checked)}
                    className="mt-0.5 rounded border-[#E3E5DF] text-forest-500 focus:ring-forest-500"
                  />
                  <span className="text-[11px] text-slateMuted leading-snug">
                    I consent to recording microphone audio as optional spoken evidence. {voiceEnrolled ? '(Acoustic similarity indicator will compare against your saved reference sample.)' : ''}
                  </span>
                </label>

                <div className="bg-white border border-[#E3E5DF] rounded-lg p-3">
                  <p className="text-xs font-bold text-charcoal">Say: "{requiredPhrase}"</p>
                  {spokenPhrase && (
                    <p className="text-xs text-emerald-700 mt-1 font-medium">Captured: "{spokenPhrase}"</p>
                  )}
                </div>

                {pendingProof ? (
                  <div className="bg-white border border-[#E3E5DF] rounded-lg p-3 space-y-2.5">
                    <p className="text-xs font-bold text-emerald-700">
                      Audio recorded ({pendingProof.durationSec}s). Browser speech-to-text was unavailable; preview below and submit:
                    </p>
                    <audio controls src={pendingProof.previewUrl} className="w-full h-9" />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingProof(prev => { revokePreview(prev); return null })
                          startVoiceProof()
                        }}
                        disabled={submitting}
                        className="tap-target rounded-lg bg-white border border-[#E3E5DF] text-charcoal font-semibold text-xs flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw size={14} /> Re-record
                      </button>
                      <button
                        type="button"
                        onClick={() => submitFinalApproval({
                          transcript: `[Audio-Recorded ${pendingProof.durationSec}s] ${requiredPhrase}`,
                          voiceSig: pendingProof.signature,
                          audioB64: pendingProof.audioB64,
                          declinedVoice: false,
                        })}
                        disabled={submitting}
                        className="tap-target rounded-lg bg-forest-500 hover:bg-forest-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle size={14} /> Submit with Audio
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 pt-1">
                    <MicLevelBars level={micLevel} active={recording} hasVoice={voiceHeard} />
                    <button
                      type="button"
                      onClick={recording ? stopVoiceProof : startVoiceProof}
                      disabled={submitting || !consentChecked}
                      className={clsx(
                        'w-14 h-14 rounded-full flex items-center justify-center text-white transition-colors disabled:opacity-40',
                        recording ? 'bg-red-700 mic-pulse' : 'bg-charcoal hover:bg-forest-600'
                      )}
                    >
                      {recording ? <Square size={18} fill="currentColor" /> : <Mic size={22} />}
                    </button>
                    <p className="text-[11px] font-semibold text-slateMuted text-center">
                      {recording
                        ? 'Recording… tap Stop to submit with voice evidence'
                        : consentChecked
                        ? 'Tap mic to record spoken confirmation'
                        : 'Check consent above to enable optional mic recording'}
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
