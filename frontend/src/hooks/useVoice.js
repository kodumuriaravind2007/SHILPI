/**
 * useVoice — Accepts ANY user's speech (male or female) with low latency,
 * and ensures the AI's spoken replies ALWAYS use a warm female voice
 * (server-side Neerja/Swara/Shruti/Pallavi neural voice, or female browser fallback).
 */
import { useState, useRef, useCallback, useEffect } from 'react'
import api from '../utils/api'
import { normalizeAsrText } from '../utils/voiceBio'

const CONFIRM_WORDS = {
  en: ['confirm', 'confirmed', 'yes', 'yeah', 'ok', 'okay', 'send', 'go ahead', 'want to buy'],
  hi: ['haan', 'ha', 'confirm', 'theek hai', 'bhejo', 'sahi hai', 'हाँ'],
  te: ['avunu', 'sari', 'confirm', 'pampinchu', 'అవును', 'సరి'],
  ta: ['aamam', 'sari', 'confirm', 'anuppu', 'ஆமாம்', 'சரி'],
}
const CHANGE_WORDS = [
  'change', 'edit', 'modify', 'no', 'nope', 'nahi', 'नहीं',
  'illai', 'இல்லை', 'kaadu', 'కాదు', 'wrong', 'galat', 'maathu', 'repeat'
]

export function detectConfirmPhrase(text, lang = 'en') {
  const low = (text || '').toLowerCase()
  const words = [...(CONFIRM_WORDS[lang] || []), ...CONFIRM_WORDS.en, ...CONFIRM_WORDS.hi, ...CONFIRM_WORDS.te, ...CONFIRM_WORDS.ta]
  return words.some(w => new RegExp(`(^|\\s)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$|[.,!?])`, 'i').test(low))
}

export function detectChangePhrase(text) {
  const low = (text || '').toLowerCase()
  return CHANGE_WORDS.some(w => new RegExp(`(^|\\s)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$|[.,!?])`, 'i').test(low))
}

const FEMALE_PRIORITY = [
  'neerja', 'swara', 'shruti', 'vani', 'pallavi', 'heera', 'kalpana',
  'google uk english female', 'google हिन्दी', 'google telugu', 'google tamil',
  'aria', 'jenny', 'emma', 'sonia', 'libby', 'samantha', 'karen', 'victoria',
  'zira', 'hazel', 'susan', 'female', 'natural'
]
const MALE_PENALTY = ['david', 'mark', 'ravi', 'prabhat', 'hemant', 'rishi', 'daniel', 'george', 'male', 'man']

function pickBestFemaleVoice(voices, targetLang) {
  if (!voices || !voices.length) return null
  let best = null
  let bestScore = -999
  for (const v of voices) {
    const name = (v.name || '').toLowerCase()
    const vlang = (v.lang || '').toLowerCase()
    let score = 0
    if (vlang === `${targetLang}-in` || vlang === targetLang) score += 45
    else if (vlang.startsWith(targetLang)) score += 30
    else if (vlang.startsWith('en-in')) score += 18
    else if (vlang.startsWith('en')) score += 10
    for (let i = 0; i < FEMALE_PRIORITY.length; i++) {
      if (name.includes(FEMALE_PRIORITY[i])) score += (FEMALE_PRIORITY.length - i) * 3 + 30
    }
    for (const m of MALE_PENALTY) {
      if (name.includes(m)) score -= 80
    }
    if (score > bestScore) {
      bestScore = score
      best = v
    }
  }
  return best
}

const NEURAL_LABELS = {
  en: 'Neerja (Female Voice)',
  hi: 'Swara (Hindi Female Voice)',
  te: 'Shruti (Telugu Female Voice)',
  ta: 'Pallavi (Tamil Female Voice)',
}

export function useVoice({ onTranscript, onConfirm, onChange, language = 'en' }) {
  const [status, setStatus] = useState('idle') // idle | listening | processing | speaking | error
  const [transcript, setTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [micError, setMicError] = useState(null)
  const [voiceServices, setVoiceServices] = useState({ deepgram: false, openai_tts: false, female_neural_tts: true })
  const [noiseWarning, setNoiseWarning] = useState(false)
  const [availableVoices, setAvailableVoices] = useState([])
  const [activeVoiceName, setActiveVoiceName] = useState(NEURAL_LABELS.en)
  const [speechDetected, setSpeechDetected] = useState(false)

  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const recognitionRef = useRef(null)
  const silenceTimerRef = useRef(null)
  const isSpeakingRef = useRef(false)
  const statusRef = useRef('idle')
  const handledFinalRef = useRef(false)
  const soundDetectedRef = useRef(false)
  const activeAudioRef = useRef(null)

  const callbacksRef = useRef({ onTranscript, onConfirm, onChange })
  useEffect(() => {
    callbacksRef.current = { onTranscript, onConfirm, onChange }
  }, [onTranscript, onConfirm, onChange])

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    api.get('/voice/status').then(r => setVoiceServices(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return
    const loadVoices = () => {
      setAvailableVoices(window.speechSynthesis.getVoices() || [])
    }
    loadVoices()
    window.speechSynthesis.onvoiceschanged = loadVoices
    return () => {
      if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = null
    }
  }, [])

  useEffect(() => {
    if (voiceServices.openai_tts) {
      setActiveVoiceName('Nova (Female Voice)')
    } else if (voiceServices.female_neural_tts) {
      setActiveVoiceName(NEURAL_LABELS[language] || NEURAL_LABELS.en)
    } else {
      const v = pickBestFemaleVoice(availableVoices, language)
      if (v) setActiveVoiceName(v.name)
    }
  }, [availableVoices, language, voiceServices])

  const hasExactLangVoice = availableVoices.some(v =>
    v.lang.toLowerCase().startsWith(language.toLowerCase())
  )
  const ttsUnavailableForLang = !voiceServices.openai_tts && !voiceServices.female_neural_tts && (
    typeof window === 'undefined' ||
    !window.speechSynthesis ||
    (availableVoices.length > 0 && !hasExactLangVoice)
  )

  const stopListening = useCallback(() => {
    clearTimeout(silenceTimerRef.current)
    if (mediaRecorderRef.current?.state === 'recording') {
      try { mediaRecorderRef.current.stop() } catch {}
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop() } catch {}
      recognitionRef.current = null
    }
    if (statusRef.current === 'listening') {
      setStatus('idle')
    }
  }, [])

  // ── AI Reply Voice (Female Neural TTS first, then browser Female fallback) ──
  const speak = useCallback(async (text, lang = language) => {
    if (!text) return

    stopListening()
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause()
        activeAudioRef.current.src = ''
      } catch {}
      activeAudioRef.current = null
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel() } catch {}
    }

    isSpeakingRef.current = true
    setIsSpeaking(true)
    setStatus('speaking')

    // 1) Server Female Neural TTS (OpenAI Nova or Edge Neural Neerja/Swara/Shruti/Pallavi)
    if (voiceServices.openai_tts || voiceServices.female_neural_tts !== false) {
      try {
        const r = await api.post('/voice/synthesize', { text, language: lang })
        if (r.data.audio_base64) {
          if (r.data.voice_name) setActiveVoiceName(r.data.voice_name)
          const audio = new Audio(`data:audio/mp3;base64,${r.data.audio_base64}`)
          activeAudioRef.current = audio
          await new Promise((resolve) => {
            audio.onended = resolve
            audio.onerror = resolve
            audio.play().catch(resolve)
          })
          if (activeAudioRef.current === audio) activeAudioRef.current = null
          await new Promise(r => setTimeout(r, 260))
          isSpeakingRef.current = false
          setIsSpeaking(false)
          setStatus('idle')
          return
        }
      } catch {}
    }

    // 2) Browser SpeechSynthesis Female fallback
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      isSpeakingRef.current = false
      setIsSpeaking(false)
      setStatus('idle')
      return
    }

    await new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel()
        const utter = new SpeechSynthesisUtterance(text)
        const langCode = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN' }[lang] || 'en-IN'
        const currentVoices = window.speechSynthesis.getVoices() || availableVoices
        const voice = pickBestFemaleVoice(currentVoices, lang)
        if (voice) utter.voice = voice
        utter.lang = langCode
        utter.rate = 1.0
        utter.pitch = 1.1
        utter.volume = 1.0

        let settled = false
        const done = () => {
          if (settled) return
          settled = true
          setTimeout(() => {
            isSpeakingRef.current = false
            setIsSpeaking(false)
            setStatus('idle')
            resolve()
          }, 150)
        }

        utter.onend = done
        utter.onerror = done
        setTimeout(done, Math.min(18000, Math.max(3500, text.length * 85)))
        window.speechSynthesis.speak(utter)
      } catch {
        isSpeakingRef.current = false
        setIsSpeaking(false)
        setStatus('idle')
        resolve()
      }
    })
  }, [language, voiceServices, stopListening, availableVoices])

  // ── User Voice Input (Any speaker — fast silence auto-commit) ─────────────
  const startWebSpeech = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setMicError('Speech recognition is unavailable in this browser. Use the quick chips & numpad below.')
      setStatus('error')
      return
    }
    if (isSpeakingRef.current) return

    try {
      const rec = new SpeechRecognition()
      recognitionRef.current = rec
      handledFinalRef.current = false
      rec.continuous = true
      rec.interimResults = true
      rec.maxAlternatives = 3

      const langMap = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN' }
      rec.lang = langMap[language] || 'en-IN'

      let latestInterim = ''

      const commitUtterance = (rawText, conf = 0.88) => {
        if (handledFinalRef.current || isSpeakingRef.current) return
        const cleaned = normalizeAsrText(rawText)
        if (!cleaned) return
        handledFinalRef.current = true
        clearTimeout(silenceTimerRef.current)
        try { rec.stop() } catch {}
        recognitionRef.current = null
        setInterimTranscript('')
        setTranscript(cleaned)

        if (conf < 0.4) {
          setNoiseWarning(true)
          setStatus('error')
          speak('Too noisy, please repeat.', 'en')
          return
        }
        setNoiseWarning(false)
        setStatus('processing')
        callbacksRef.current.onTranscript?.(cleaned, conf)
        setTimeout(() => {
          if (!isSpeakingRef.current) setStatus('idle')
        }, 120)
      }

      rec.onstart = () => {
        soundDetectedRef.current = false
        setSpeechDetected(false)
        setMicError(null)
        setNoiseWarning(false)
        setStatus('listening')
      }

      rec.onsoundstart = () => {
        soundDetectedRef.current = true
      }

      rec.onspeechstart = () => {
        soundDetectedRef.current = true
        setSpeechDetected(true)
      }

      rec.onend = () => {
        clearTimeout(silenceTimerRef.current)
        recognitionRef.current = null
        setSpeechDetected(false)
        if (!handledFinalRef.current && latestInterim.trim()) {
          commitUtterance(latestInterim, 0.85)
        } else if (statusRef.current === 'listening') {
          setStatus('idle')
        }
      }

      rec.onresult = (e) => {
        if (isSpeakingRef.current || handledFinalRef.current) return
        let interim = ''
        let final = ''
        let finalConf = 0.88

        for (let i = e.resultIndex; i < e.results.length; i++) {
          const alt = e.results[i][0]
          if (e.results[i].isFinal) {
            final += ' ' + alt.transcript
            finalConf = typeof alt.confidence === 'number' && alt.confidence > 0 ? alt.confidence : 0.88
          } else {
            interim += ' ' + alt.transcript
          }
        }

        if (interim.trim()) {
          latestInterim = interim.trim()
          setInterimTranscript(normalizeAsrText(latestInterim))
          clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = setTimeout(() => {
            if (!handledFinalRef.current && latestInterim.trim()) {
              commitUtterance(latestInterim, 0.85)
            }
          }, 1400)
        }

        if (final.trim()) {
          commitUtterance(final, finalConf)
        }
      }

      rec.onerror = (e) => {
        clearTimeout(silenceTimerRef.current)
        recognitionRef.current = null
        setSpeechDetected(false)
        if (e.error === 'not-allowed' || e.error === 'permission-denied' || e.error === 'service-not-allowed') {
          setMicError('Microphone access denied. Allow mic permission in browser settings or type below.')
          setStatus('error')
        } else if (e.error === 'audio-capture') {
          setMicError('No microphone detected or it is busy in another app. Type below instead.')
          setStatus('error')
        } else if (e.error === 'network') {
          setMicError('Browser speech server is offline/blocked. Type your command below or switch to Chrome.')
          setStatus('error')
        } else if (e.error === 'no-speech') {
          if (!handledFinalRef.current) {
            if (soundDetectedRef.current) {
              setNoiseWarning(true)
              setStatus('error')
              speak('Too noisy, please repeat.', 'en')
            } else {
              setMicError('No speech heard — tap the mic closer to talk, or type below.')
              setStatus('idle')
            }
          }
        } else if (e.error !== 'aborted') {
          setNoiseWarning(true)
          setStatus('error')
        }
      }

      rec.start()
    } catch {
      setMicError('Could not start microphone. Use manual controls below.')
      setStatus('error')
    }
  }, [language, speak])

  const startDeepgram = useCallback(async () => {
    if (isSpeakingRef.current) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream, { mimeType: 'audio/webm' })
      mediaRecorderRef.current = mr
      chunksRef.current = []

      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        if (isSpeakingRef.current) return
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        const fd = new FormData()
        fd.append('audio', blob, 'audio.webm')
        fd.append('language', language)

        setStatus('processing')
        try {
          const r = await api.post('/voice/transcribe', fd, {
            headers: { 'Content-Type': 'multipart/form-data' }
          })
          const { transcript: t, confidence, error } = r.data
          if (error || !t || confidence < 0.4) {
            setNoiseWarning(true)
            setStatus('error')
            speak('Too noisy, please repeat.', 'en')
            return
          }
          const cleaned = normalizeAsrText(t)
          setTranscript(cleaned)
          setNoiseWarning(false)
          callbacksRef.current.onTranscript?.(cleaned, confidence)
          setStatus('idle')
        } catch {
          setNoiseWarning(true)
          setStatus('error')
        }
      }

      mr.start(750)
      setMicError(null)
      setNoiseWarning(false)
      setStatus('listening')
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMicError('Microphone access denied. Use manual controls below.')
      } else {
        setMicError('Microphone unavailable: ' + err.message)
      }
      setStatus('error')
    }
  }, [language, speak])

  const startListening = useCallback(() => {
    if (isSpeakingRef.current) return
    setNoiseWarning(false)
    setInterimTranscript('')
    if (voiceServices.deepgram) {
      startDeepgram()
    } else {
      startWebSpeech()
    }
  }, [voiceServices.deepgram, startDeepgram, startWebSpeech])

  const toggleListening = useCallback(() => {
    if (isSpeakingRef.current) return
    if (statusRef.current === 'listening') {
      stopListening()
    } else {
      startListening()
    }
  }, [startListening, stopListening])

  const cancelSpeech = useCallback(() => {
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause()
        activeAudioRef.current.src = ''
      } catch {}
      activeAudioRef.current = null
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    isSpeakingRef.current = false
    setIsSpeaking(false)
    setStatus('idle')
  }, [])

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition || voiceServices.deepgram)

  return {
    status,
    transcript,
    interimTranscript,
    isSpeaking,
    speechDetected,
    speechSupported,
    micError,
    noiseWarning,
    voiceServices,
    ttsUnavailableForLang,
    activeVoiceName,
    startListening,
    stopListening,
    toggleListening,
    speak,
    cancelSpeech,
    clearErrors: () => { setMicError(null); setNoiseWarning(false); setStatus('idle') },
  }
}
