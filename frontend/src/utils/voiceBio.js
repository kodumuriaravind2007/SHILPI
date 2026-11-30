/**
 * Acoustic voiceprint extraction (24-dim spectral/pitch signature via Web Audio API)
 * + Zero-latency local ASR pre-extraction so voice UI updates instantaneously.
 */

const PHONETIC_FIXES = [
  [/\bart\s+hazaa?r\b/gi, 'aath hazaar'],
  [/\bat\s+hazard\b/gi, 'aath hazaar'],
  [/\baat\s+hazard\b/gi, 'aath hazaar'],
  [/\baath\s+hazard\b/gi, 'aath hazaar'],
  [/\b8\s+hazard\b/gi, '8000'],
  [/\b8\s+hazar\b/gi, '8000'],
  [/\ba2\s+vela\b/gi, 'ettu vela'],
  [/\b8\s+vella\b/gi, 'ettu vela'],
  [/\bettu\s+vella\b/gi, 'ettu vela'],
  [/\b8\s+ayiram\b/gi, 'ettu aayiram'],
  [/\balmera\b/gi, 'almirah'],
  [/\balmira\b/gi, 'almirah'],
  [/\bcup\s+board\b/gi, 'cupboard'],
  [/\bkabard\b/gi, 'cupboard'],
  [/\bguess\s+bedroom\b/gi, 'guest bedroom'],
  [/\bbest\s+bedroom\b/gi, 'guest bedroom'],
  [/\bdraw\s+ers\b/gi, 'drawers'],
  [/\bdrows\b/gi, 'drawers'],
  [/\bsame\s+polish\b/gi, 'same finish'],
]

export function normalizeAsrText(raw) {
  let t = (raw || '').trim()
  for (const [rx, repl] of PHONETIC_FIXES) {
    t = t.replace(rx, repl)
  }
  return t
}

// 16 logarithmically spaced voice frequencies covering male/female F0 (100-260Hz) and F1-F3 formants (300-4100Hz)
const VOICE_FREQ_BANDS_HZ = [
  110, 145, 190, 245, 315, 410, 530, 690,
  890, 1150, 1480, 1910, 2460, 3170, 3600, 4100,
]

function _goertzelMagnitude(samples, start, len, freqHz, sampleRate) {
  if (freqHz >= sampleRate * 0.45) return 0
  const k = Math.round((len * freqHz) / sampleRate)
  const omega = (2 * Math.PI * k) / len
  const coeff = 2 * Math.cos(omega)
  let s1 = 0
  let s2 = 0
  for (let i = 0; i < len; i++) {
    // Hann window reduces spectral leakage
    const win = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (len - 1)))
    const s0 = samples[start + i] * win + coeff * s1 - s2
    s2 = s1
    s1 = s0
  }
  const power = Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2)
  return Math.sqrt(power) / len
}

/**
 * Analyze an audio Blob for real human voice activity and extract a 24-dim
 * L2-normalized acoustic voiceprint. Never fabricates a voiceprint from silence.
 */
export async function analyzeVoiceBlob(blob) {
  const empty = (reason = 'no_audio') => ({
    signature: null,
    hasSpeech: false,
    activeFrames: 0,
    peakRms: 0,
    avgRms: 0,
    durationSec: 0,
    reason,
  })

  if (!blob || blob.size < 400) return empty('audio_too_short')

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return empty('audio_api_unsupported')

    const ctx = new AudioCtx()
    let audioBuffer
    try {
      const arrayBuffer = await blob.arrayBuffer()
      audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0))
    } finally {
      await ctx.close().catch(() => {})
    }

    const channel = audioBuffer.getChannelData(0)
    const sampleRate = audioBuffer.sampleRate || 48000
    const durationSec = Number((audioBuffer.duration || channel.length / sampleRate).toFixed(2))

    if (!channel || channel.length < 512 || durationSec < 0.25) {
      return { ...empty('recording_too_short'), durationSec }
    }

    const frameSize = 1024
    const hopSize = 512
    const bandTotals = new Array(16).fill(0)
    let activeFrames = 0
    let totalFrames = 0
    let peakRms = 0
    let sumActiveRms = 0
    let sumZcr = 0
    let sumLowHighRatio = 0
    let sumSlope = 0
    let sumCentroids = 0

    for (let start = 0; start + frameSize <= channel.length; start += hopSize) {
      totalFrames++
      let energy = 0
      let zcr = 0
      for (let i = 0; i < frameSize; i++) {
        const s = channel[start + i]
        energy += s * s
        if (i > 0 && ((s >= 0 && channel[start + i - 1] < 0) || (s < 0 && channel[start + i - 1] >= 0))) {
          zcr++
        }
      }
      const rms = Math.sqrt(energy / frameSize)
      if (rms > peakRms) peakRms = rms
      if (rms < 0.011) continue // Skip silence and steady mic hiss

      activeFrames++
      sumActiveRms += rms
      sumZcr += zcr / frameSize

      let lowEnergy = 0
      let highEnergy = 0
      let weightedFreq = 0
      let magSum = 0

      for (let b = 0; b < 16; b++) {
        const mag = _goertzelMagnitude(channel, start, frameSize, VOICE_FREQ_BANDS_HZ[b], sampleRate)
        const logMag = Math.log1p(mag * 45)
        bandTotals[b] += logMag
        if (b < 5) lowEnergy += logMag
        else highEnergy += logMag
        weightedFreq += b * logMag
        magSum += logMag
      }

      sumLowHighRatio += lowEnergy / Math.max(0.05, highEnergy)
      sumSlope += Math.abs(channel[start] - channel[start + frameSize - 1])
      sumCentroids += (weightedFreq / Math.max(0.05, magSum)) / 15
    }

    const avgRms = activeFrames > 0 ? sumActiveRms / activeFrames : 0
    // Require genuine voiced energy (>= 6 frames ~64ms+ and clear peak RMS >= 0.015)
    if (activeFrames < 6 || peakRms < 0.015) {
      return {
        signature: null,
        hasSpeech: false,
        activeFrames,
        peakRms: Number(peakRms.toFixed(4)),
        avgRms: Number(avgRms.toFixed(4)),
        durationSec,
        reason: 'silent_or_too_quiet',
      }
    }

    const meanBands = bandTotals.map(v => v / activeFrames)
    const bandMean = meanBands.reduce((a, b) => a + b, 0) / 16
    // Keep relative spectral contour + gentle positive baseline so same-speaker stays >0.80 while distinct profiles diverge
    const features = new Array(24).fill(0)
    for (let b = 0; b < 16; b++) {
      features[b] = (meanBands[b] - bandMean) * 1.35 + meanBands[b] * 0.25
    }
    const voicedRatio = activeFrames / Math.max(1, totalFrames)
    features[16] = (sumZcr / activeFrames) * 8
    features[17] = Math.min(2, (sumLowHighRatio / activeFrames) * 0.4)
    features[18] = (sumCentroids / activeFrames) * 1.4
    features[19] = Math.min(2, peakRms * 5)
    features[20] = Math.min(2, avgRms * 8)
    features[21] = Math.min(2, (peakRms / Math.max(0.005, avgRms)) * 0.25)
    features[22] = voicedRatio * 1.1
    features[23] = Math.min(2, (sumSlope / activeFrames) * 5)

    const norm = Math.sqrt(features.reduce((acc, v) => acc + v * v, 0)) || 1
    const signature = features.map(v => Number((v / norm).toFixed(6)))

    return {
      signature,
      hasSpeech: true,
      activeFrames,
      peakRms: Number(peakRms.toFixed(4)),
      avgRms: Number(avgRms.toFixed(4)),
      durationSec,
      reason: null,
    }
  } catch {
    return empty('decode_failed')
  }
}

/**
 * Extract a 24-dimension L2-normalized acoustic voiceprint from a recorded audio Blob.
 * Returns null if the recording is silent or invalid.
 */
export async function extractVoiceprintFromBlob(blob) {
  const analysis = await analyzeVoiceBlob(blob)
  return analysis.hasSpeech ? analysis.signature : null
}

/**
 * Real-time microphone RMS volume monitor using Web Audio AnalyserNode.
 * Calls onLevel({ level: 0..100, hasVoiceActivity: boolean, peak: 0..100 }) ~16fps.
 */
export function createMicLevelMonitor(stream, onLevel) {
  if (!stream) return () => {}
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return () => {}

  let stopped = false
  let rafId = null
  let peakHold = 0
  let ctx = null

  try {
    ctx = new AudioCtx()
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    const source = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = 0.5
    source.connect(analyser)

    const data = new Uint8Array(analyser.frequencyBinCount)
    let lastEmit = 0

    const tick = (now) => {
      if (stopped) return
      if (now - lastEmit >= 55) {
        lastEmit = now
        analyser.getByteTimeDomainData(data)
        let sumSq = 0
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128
          sumSq += norm * norm
        }
        const rms = Math.sqrt(sumSq / data.length)
        const level = Math.min(100, Math.round(rms * 380))
        if (level > peakHold) peakHold = level
        onLevel?.({
          level,
          hasVoiceActivity: rms >= 0.011,
          peak: peakHold,
        })
      }
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
  } catch {
    // Ignore hardware analyser failures cleanly
  }

  return () => {
    stopped = true
    if (rafId) cancelAnimationFrame(rafId)
    try {
      ctx?.close().catch(() => {})
    } catch {}
  }
}

export function blobToBase64(blob) {
  return new Promise((resolve) => {
    if (!blob) return resolve(null)
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(blob)
  })
}
