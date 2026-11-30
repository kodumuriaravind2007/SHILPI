import { useState, useEffect, useRef } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { Mic, Layers, IndianRupee, ShieldCheck, CheckCircle2 } from 'lucide-react'

const WORKFLOW_CARDS = [
  {
    id: 0,
    icon: Mic,
    badge: '01 · Voice Capture',
    title: 'Voice request captured',
    detail: '"Add two drawers in guest bedroom"',
    tone: 'burgundy',
  },
  {
    id: 1,
    icon: Layers,
    badge: '02 · Structured Spec',
    title: 'Change details identified',
    detail: 'Drawers · Qty ×2 · Same finish',
    tone: 'gold',
  },
  {
    id: 2,
    icon: IndianRupee,
    badge: '03 · Exact Read-Back',
    title: 'Price confirmed',
    detail: 'v1 ₹8,000 → revised v2 ₹9,000',
    tone: 'gold',
  },
  {
    id: 3,
    icon: ShieldCheck,
    badge: '04 · Audit Snapshot',
    title: 'Homeowner approved',
    detail: 'Prior v1 withdrawn · v2 locked',
    tone: 'emerald',
  },
  {
    id: 4,
    icon: CheckCircle2,
    badge: '05 · Execution Gate',
    title: 'Work cleared',
    detail: 'Started after approval · 67% (2 of 3)',
    tone: 'emerald',
  },
]

/**
 * Interactive 3D Isometric Miniature Interior Room inspired by the SHILPI House Emblem.
 * Built with CSS 3D transforms + Framer Motion (lightweight 60fps, reduced-motion compliant).
 */
export function ArchitecturalHero3D() {
  const containerRef = useRef(null)
  const [activeStep, setActiveStep] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)

  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-7, 7]), { stiffness: 120, damping: 20 })
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [5, -5]), { stiffness: 120, damping: 20 })

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(Boolean(mq?.matches))
    sync()
    mq?.addEventListener?.('change', sync)
    return () => mq?.removeEventListener?.('change', sync)
  }, [])

  useEffect(() => {
    if (reducedMotion) return
    const timer = setInterval(() => {
      setActiveStep(prev => (prev + 1) % WORKFLOW_CARDS.length)
    }, 3200)
    return () => clearInterval(timer)
  }, [reducedMotion])

  const handlePointerMove = (e) => {
    if (reducedMotion || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / rect.width - 0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5
    mouseX.set(nx)
    mouseY.set(ny)
  }

  const handlePointerLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
  }

  // Highlight active interior elements cleanly with each workflow stage
  const drawerOpen = activeStep === 0 || activeStep === 1 || activeStep === 2
  const wardrobeGlow = activeStep === 3 || activeStep === 4

  return (
    <div
      ref={containerRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="studio-card p-4 sm:p-5 bg-[#FFF8EA] border-[#E8D8BD] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E8D8BD]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6B1D2A]">
            Interactive Spatial Twin · SHILPI Approval Gate
          </span>
          <p className="text-[11px] text-[#816D60] mt-0.5">
            Hover room to inspect depth · Tap any workflow card below
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3E3C3] border border-[#E8D8BD] text-[11px] font-bold text-[#49372B]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#C07D18]" />
          Banjara Hills 3BHK
        </span>
      </div>

      {/* 3D Perspective Stage */}
      <div className="perspective-scene relative flex flex-col items-center">
        <motion.div
          style={reducedMotion ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
          className="relative w-full max-w-[440px] mx-auto py-3 px-2"
        >
          {/* Miniature Arched Room Model */}
          <div className="relative mx-auto w-[280px] sm:w-[320px] h-[250px] sm:h-[268px] flex items-end justify-center">
            {/* Soft studio elevation shadow on ivory floor */}
            <div className="absolute bottom-2 left-6 right-6 h-5 rounded-full bg-[#49372B]/15 blur-md" />

            {/* Outer Arched Architectural Wall Shell matching SHILPI logo */}
            <div
              className="relative w-[256px] sm:w-[278px] h-[242px] bg-[#FBF3E4] border-[4px] border-[#6B1D2A] shadow-card flex flex-col justify-between p-4"
              style={{
                borderRadius: '140px 140px 12px 12px',
                transform: 'translateZ(12px)',
              }}
            >
              {/* Gold top finial bead & dotted inner arch line */}
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#C07D18] border-2 border-[#FFF8EA] shadow-sm" />
              <div
                className="pointer-events-none absolute inset-2 border-2 border-dashed border-[#C07D18]/70"
                style={{ borderRadius: '132px 132px 8px 8px' }}
              />

              {/* Top Brass Pendant + Muted Sage Arched Window */}
              <div className="relative z-10 flex flex-col items-center pt-1">
                <div className="w-0.5 h-3 bg-[#6B1D2A]" />
                <div className="w-7 h-3.5 rounded-t-full bg-[#C07D18] border-2 border-[#6B1D2A] shadow-xs" />

                {/* Muted Sage Supporting Accent Window */}
                <div
                  className="mt-2 w-14 h-14 bg-[#CED6CA] border-[3px] border-[#6B1D2A] relative shadow-inner transition-colors"
                  style={{ borderRadius: '30px 30px 3px 3px' }}
                >
                  <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2.5px] bg-[#6B1D2A]" />
                  <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2.5px] bg-[#6B1D2A]" />
                  <div className="absolute -bottom-1.5 -left-1.5 -right-1.5 h-1.5 rounded-full bg-[#6B1D2A]" />
                </div>
              </div>

              {/* Interior Furniture Row: Left Double-Door Wardrobe + Right Interactive 3-Drawer Chest */}
              <div className="relative z-10 flex items-end justify-center gap-3 pb-1">
                {/* 2-Door Architectural Wardrobe */}
                <motion.div
                  animate={wardrobeGlow && !reducedMotion ? { scale: 1.03, y: -2 } : { scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 18 }}
                  className={`w-[88px] h-[106px] rounded-t-md bg-[#F3E3C3] border-[3px] border-[#6B1D2A] relative flex p-1.5 gap-1 shadow-sm ${
                    wardrobeGlow ? 'ring-2 ring-[#C07D18]' : ''
                  }`}
                >
                  {/* Crown cornice */}
                  <div className="absolute -top-2 -left-1.5 -right-1.5 h-2 rounded bg-[#6B1D2A]" />
                  <div className="flex-1 rounded-xs bg-[#FFF8EA] border border-[#6B1D2A]/40 p-1 flex flex-col items-center justify-between">
                    <div className="w-full h-7 rounded-xs border-2 border-[#C07D18]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[#6B1D2A] self-end mb-2" />
                  </div>
                  <div className="flex-1 rounded-xs bg-[#FFF8EA] border border-[#6B1D2A]/40 p-1 flex flex-col items-center justify-between">
                    <div className="w-full h-7 rounded-xs border-2 border-[#C07D18]" />
                    <div className="w-1.5 h-1.5 rounded-full bg-[#6B1D2A] self-start mb-2" />
                  </div>
                </motion.div>

                {/* 3-Drawer Interactive Chest (Active top drawers slide forward in 3D!) */}
                <div className="w-[86px] h-[78px] rounded-md bg-[#F3E3C3] border-[3px] border-[#6B1D2A] relative flex flex-col justify-between p-1 gap-1 shadow-sm">
                  {/* Top gold crest accent */}
                  <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-6 h-2 rounded-t-full bg-[#C07D18] border-2 border-[#6B1D2A]" />

                  {[0, 1, 2].map(dIdx => {
                    const slideActive = drawerOpen && dIdx < 2
                    return (
                      <motion.div
                        key={dIdx}
                        animate={
                          slideActive && !reducedMotion
                            ? { x: -4 + dIdx * 2, y: 2, scale: 1.05 }
                            : { x: 0, y: 0, scale: 1 }
                        }
                        transition={{ type: 'spring', stiffness: 200, damping: 16 }}
                        className={`flex-1 rounded-xs border border-[#6B1D2A] flex items-center justify-center ${
                          slideActive ? 'bg-[#FFF8EA] ring-1 ring-[#C07D18] shadow-md' : 'bg-[#FFF8EA]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-[#C07D18] border border-[#6B1D2A]" />
                      </motion.div>
                    )
                  })}
                </div>
              </div>

              {/* Architectural Base Plinth */}
              <div className="absolute -bottom-1.5 -left-3 -right-3 h-2 rounded-full bg-[#6B1D2A]" />
            </div>
          </div>

          {/* Active Stage Callout Highlight Banner (never overlaps or obscures text) */}
          <motion.div
            key={activeStep}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-2 mx-auto max-w-md rounded-xl bg-[#F3E3C3]/80 border border-[#C07D18]/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            {(() => {
              const card = WORKFLOW_CARDS[activeStep]
              const Icon = card.icon
              return (
                <>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#6B1D2A] text-[#FFF8EA] flex items-center justify-center shrink-0">
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6B1D2A]">
                        {card.badge}
                      </p>
                      <p className="text-xs font-bold text-[#49372B] truncate">
                        {card.title} · <span className="font-normal text-[#816D60]">{card.detail}</span>
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-[#9A6210] tabular-nums shrink-0">
                    {activeStep + 1}/5
                  </span>
                </>
              )
            })()}
          </motion.div>
        </motion.div>
      </div>

      {/* Interactive 5-Card Floating Callouts Strip (Staggered Entrance) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2 mt-3 pt-3 border-t border-[#E8D8BD]">
        {WORKFLOW_CARDS.map((card, i) => {
          const Icon = card.icon
          const selected = activeStep === i
          return (
            <motion.button
              key={card.id}
              type="button"
              onClick={() => setActiveStep(i)}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`rounded-xl p-2.5 text-left border transition-all cursor-pointer ${
                selected
                  ? 'bg-[#6B1D2A] border-[#6B1D2A] text-[#FFF8EA] shadow-action'
                  : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#49372B] hover:border-[#C07D18]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <Icon size={13} className={selected ? 'text-[#F0D496]' : 'text-[#6B1D2A]'} />
                <span className={`text-[10px] font-extrabold tabular-nums ${selected ? 'text-[#F0D496]' : 'text-[#9A6210]'}`}>
                  0{i + 1}
                </span>
              </div>
              <p className="text-[11px] font-bold leading-snug">{card.title}</p>
              <p className={`text-[10px] mt-0.5 leading-tight line-clamp-2 ${selected ? 'text-[#F3E3C3]' : 'text-[#816D60]'}`}>
                {card.detail}
              </p>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}
