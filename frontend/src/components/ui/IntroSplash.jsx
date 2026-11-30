import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Volume2, VolumeX, ArrowRight, Play, Sparkles } from 'lucide-react'

/**
 * Full-screen SHILPI Intro Experience:
 *  - Plays the official SHILPI brand intro video first on a matching #FBF3E4 ivory canvas
 *  - Smoothly reveals the crisp architectural house hotspot + "Click here to continue"
 *    positioned directly on/below the house illustration once the house settles (or video ends)
 *  - Clicking the house illustration or "Click here to continue" enters SHILPI
 */
export function IntroSplash({ onContinue }) {
  const videoRef = useRef(null)
  const [muted, setMuted] = useState(true)
  const [videoEnded, setVideoEnded] = useState(false)
  const [houseReady, setHouseReady] = useState(false)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)

  useEffect(() => {
    const vid = videoRef.current
    if (!vid) return
    vid.currentTime = 0
    const playAttempt = vid.play()
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        setAutoplayBlocked(true)
        setHouseReady(true)
      })
    }
    // Safety fallback timer in case browser stalls video events
    const fallbackTimer = setTimeout(() => setHouseReady(true), 10800)
    return () => clearTimeout(fallbackTimer)
  }, [])

  const handleTimeUpdate = () => {
    const v = videoRef.current
    if (!v) return
    if (!houseReady && v.currentTime >= 7.1) {
      setHouseReady(true)
    }
  }

  const handleEnded = () => {
    setVideoEnded(true)
    setHouseReady(true)
  }

  const toggleMute = () => {
    const v = videoRef.current
    if (!v) return
    v.muted = !muted
    setMuted(!muted)
  }

  const handlePlayFallback = () => {
    const v = videoRef.current
    if (!v) return
    setAutoplayBlocked(false)
    v.play().catch(() => {})
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
      className="fixed inset-0 z-50 bg-[#FBF3E4] flex flex-col items-center justify-center p-3 sm:p-6 overflow-hidden select-none"
    >
      {/* Top minimalist utility bar */}
      <div className="w-full max-w-5xl flex items-center justify-between gap-3 mb-2 sm:mb-3 z-20">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8EA] border border-[#E8D8BD] text-[11px] font-bold tracking-wider uppercase text-[#6B1D2A]">
          <Sparkles size={12} className="text-[#C07D18]" />
          SHILPI · Every Change, On Record
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute intro audio' : 'Mute intro audio'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF8EA] hover:bg-[#F3E3C3] border border-[#E8D8BD] text-xs font-semibold text-[#49372B] transition-colors"
          >
            {muted ? <VolumeX size={14} className="text-[#816D60]" /> : <Volume2 size={14} className="text-[#6B1D2A]" />}
            <span className="hidden sm:inline">{muted ? 'Sound Off' : 'Sound On'}</span>
          </button>

          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFF8EA] hover:bg-[#F3E3C3] border border-[#E8D8BD] text-xs font-semibold text-[#816D60] hover:text-[#49372B] transition-colors"
          >
            Skip Intro <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* Main Intro Stage matching exact 16:9 / 1920x1120 artwork aspect */}
      <div className="relative w-full max-w-5xl aspect-video rounded-2xl overflow-hidden bg-[#FBF3E4] border border-[#E8D8BD] shadow-elevated">
        <video
          ref={videoRef}
          src="/assets/branding/shilpi-intro.mp4"
          autoPlay
          muted={muted}
          playsInline
          preload="auto"
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded}
          className={`w-full h-full object-contain bg-[#FBF3E4] transition-opacity duration-500 ${
            videoEnded ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Crisp high-resolution final frame when video ends */}
        <img
          src="/assets/branding/shilpi-logo.png"
          alt="SHILPI Architectural Emblem — Click house to continue"
          className={`absolute inset-0 w-full h-full object-contain bg-[#FBF3E4] transition-opacity duration-500 pointer-events-none ${
            videoEnded || autoplayBlocked ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Browser autoplay fallback play button */}
        {autoplayBlocked && !videoEnded && (
          <button
            type="button"
            onClick={handlePlayFallback}
            className="absolute top-4 left-4 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1D2A] text-[#FFF8EA] text-xs font-bold shadow-action"
          >
            <Play size={13} fill="currentColor" /> Play Intro Video
          </button>
        )}

        {/* Interactive Clickable House Hotspot + "Click here to continue" right below the house */}
        <AnimatePresence>
          {houseReady && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45 }}
              className="absolute inset-0 z-20 pointer-events-none"
            >
              {/* Exact clickable bounding area over the House symbol */}
              <button
                type="button"
                onClick={onContinue}
                aria-label="Click on the house illustration to enter SHILPI"
                className="pointer-events-auto group absolute cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C07D18] rounded-3xl transition-transform duration-300 hover:scale-[1.02]"
                style={{
                  left: '14.5%',
                  top: '17%',
                  width: '31%',
                  height: '63%',
                }}
              >
                <span className="absolute inset-0 rounded-3xl border-2 border-[#C07D18]/45 group-hover:border-[#6B1D2A] group-hover:bg-[#C07D18]/5 transition-all shadow-[0_0_25px_rgba(192,125,24,0.16)]" />
                <span className="sr-only">Enter SHILPI</span>
              </button>

              {/* Prominent "Click here to continue" pill directly below the house */}
              <div
                className="pointer-events-auto absolute flex justify-center"
                style={{
                  left: '10%',
                  width: '40%',
                  top: '81.5%',
                }}
              >
                <motion.button
                  type="button"
                  onClick={onContinue}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.98 }}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-[#6B1D2A] hover:bg-[#521520] text-[#FFF8EA] border border-[#C07D18] text-xs sm:text-sm font-bold shadow-action whitespace-nowrap cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-[#C07D18] animate-pulse" />
                  <span>Click here to continue</span>
                  <ArrowRight size={14} className="text-[#F0D496]" />
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Concise caption below player */}
      <p className="mt-3 text-center text-xs text-[#816D60] font-medium">
        {houseReady
          ? 'Click directly on the SHILPI architectural house above or tap “Click here to continue”.'
          : 'Playing SHILPI architectural introduction…'}
      </p>
    </motion.div>
  )
}
