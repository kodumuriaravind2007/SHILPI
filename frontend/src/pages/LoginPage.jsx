import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  HardHat, Home, BarChart3, MapPin, ArrowRight, Globe2,
  PlayCircle, ShieldCheck, Loader2, CheckCircle2
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { Logo } from '../components/ui/Logo'
import { ArchitecturalHero3D } from '../components/ui/ArchitecturalHero3D'
import { trackEvent } from '../utils/telemetry'

const ROLE_CARDS = [
  {
    roleKey: 'supervisor',
    title: 'Site Supervisor',
    persona: 'Ravi Kumar · Site Lead',
    desc: 'Capture site extras by voice in 4 languages, clarify ambiguous numbers, confirm exact read-backs, sync offline drafts, and mark cleared work starts.',
    highlights: ['Voice & Manual Capture', 'Read-Back Confirmation', 'Work-Start Gate'],
    icon: HardHat,
    route: '/supervisor',
  },
  {
    roleKey: 'homeowner',
    title: 'Homeowner',
    persona: 'Priya Sharma · Residence Owner',
    desc: 'Inspect itemized change quotes & frozen approval history, approve/reject exact versions, configure custom carpentry, and shop studio materials.',
    highlights: ['Exact Version Approval', 'Materials & Wardrobe Shop', 'Printable Record'],
    icon: Home,
    route: '/homeowner',
  },
  {
    roleKey: 'studio_owner',
    title: 'Studio Owner',
    persona: 'Ananya Reddy · Principal Architect',
    desc: 'Monitor Approved Before Work Began compliance live, inspect ledger & immutable snapshots, manage materials pricing/stock, and export backups.',
    highlights: ['Live Compliance KPIs', 'Chronological Ledger', 'Catalogue & Backups'],
    icon: BarChart3,
    route: '/dashboard',
  },
]

const WORKFLOW_STEPS = [
  { num: '01', title: 'Capture the change', desc: 'Supervisor logs site extras by voice in English, Hindi, Telugu, or Tamil with mandatory digit confirmation.' },
  { num: '02', title: 'Approve exact version', desc: 'Homeowner reviews scope, material separation, and price; any edit withdraws prior approval automatically.' },
  { num: '03', title: 'Clear work commencement', desc: 'Work clearance authorizes the latest approved snapshot and updates studio compliance in real time.' },
]

const LANG_TAGS = [
  { code: 'EN', label: 'English' },
  { code: 'हिं', label: 'हिंदी' },
  { code: 'తె', label: 'తెలుగు' },
  { code: 'த', label: 'தமிழ்' },
]

/**
 * Login-free Hackathon Showcase & Direct Role Launch Hub.
 * Auto-authenticates demo roles seamlessly behind the scenes so judges
 * never face a login barrier while all backend RBAC/API protections stay intact.
 */
export default function LoginPage({ onReplayIntro }) {
  const { ensureRoleSession } = useAuthStore()
  const navigate = useNavigate()
  const [enteringRole, setEnteringRole] = useState(null)

  const handleEnterRole = async (card) => {
    setEnteringRole(card.roleKey)
    try {
      await ensureRoleSession(card.roleKey)
      trackEvent('judge_role_enter', { role: card.roleKey }, '/')
      navigate(card.route)
    } catch (err) {
      toast.error(err.response?.data?.detail || `Could not open ${card.title} workspace`)
    } finally {
      setEnteringRole(null)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBF3E4] text-[#49372B] flex flex-col justify-between">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
          {/* Left Visual Showcase + 3D Architectural Scene */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Logo size="lg" showDescriptor />
              {onReplayIntro && (
                <button
                  type="button"
                  onClick={onReplayIntro}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF8EA] hover:bg-[#F3E3C3] border border-[#E8D8BD] text-xs font-semibold text-[#49372B] transition-colors"
                >
                  <PlayCircle size={14} className="text-[#6B1D2A]" /> Replay Intro
                </button>
              )}
            </div>

            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold font-display tracking-tight text-[#49372B] leading-tight">
                Bring Every Site Change Under Control.
              </h1>
              <p className="text-[#816D60] text-sm sm:text-base mt-2.5 max-w-2xl leading-relaxed">
                Voice-first construction change-order pricing, exact version homeowner approvals, and execution clearance for Indian interior-design studios.
              </p>
            </div>

            {/* Project & Multilingual Indicators */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-bold text-[#49372B] shadow-xs">
                <MapPin size={13} className="text-[#6B1D2A]" />
                Demo Residence: Banjara Hills 3BHK
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-semibold text-[#816D60]">
                <Globe2 size={13} className="text-[#C07D18]" />
                {LANG_TAGS.map(l => `${l.code} · ${l.label}`).join(' · ')}
              </span>
            </div>

            {/* Interactive 3D Miniature Room + 5 Workflow Callouts */}
            <ArchitecturalHero3D />

            {/* 3-Step Controlled Workflow */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {WORKFLOW_STEPS.map(step => (
                <div key={step.num} className="studio-card p-4 bg-[#FFF8EA]">
                  <span className="text-xs font-extrabold font-display text-[#9A6210] tracking-wider">
                    {step.num}
                  </span>
                  <h2 className="font-display font-bold text-sm text-[#49372B] mt-1">
                    {step.title}
                  </h2>
                  <p className="text-xs text-[#816D60] mt-1 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Panel: Direct Login-Free Hackathon Role Hub */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="lg:col-span-5 w-full space-y-4 lg:sticky lg:top-8"
          >
            <div className="studio-card p-5 sm:p-6 bg-[#FFF8EA] border-[#E8D8BD] space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E8D8BD]">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F3E3C3] border border-[#C07D18]/40 text-[10px] font-extrabold uppercase tracking-wider text-[#6B1D2A] mb-1.5">
                    <ShieldCheck size={11} className="text-[#C07D18]" /> Open Evaluation Mode
                  </span>
                  <h2 className="font-display font-extrabold text-xl text-[#49372B]">
                    Choose a Role Workspace
                  </h2>
                  <p className="text-xs text-[#816D60] mt-0.5">
                    No sign-in needed — click any role below to inspect the live workflow or switch roles anytime from the header.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {ROLE_CARDS.map((card, idx) => {
                  const Icon = card.icon
                  const isBusy = enteringRole === card.roleKey
                  return (
                    <motion.button
                      key={card.roleKey}
                      type="button"
                      disabled={Boolean(enteringRole)}
                      onClick={() => handleEnterRole(card)}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.15 }}
                      className="w-full text-left rounded-xl border border-[#E8D8BD] bg-[#FBF3E4]/70 hover:bg-[#FFF8EA] hover:border-[#6B1D2A] p-4 shadow-xs hover:shadow-card transition-all disabled:opacity-60 cursor-pointer group"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                            idx === 0
                              ? 'bg-[#6B1D2A] text-[#FFF8EA] border-[#6B1D2A]'
                              : idx === 1
                              ? 'bg-[#F3E3C3] text-[#6B1D2A] border-[#C07D18]/50'
                              : 'bg-[#49372B] text-[#FFF8EA] border-[#49372B]'
                          }`}>
                            <Icon size={20} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display font-extrabold text-base text-[#49372B] group-hover:text-[#6B1D2A] transition-colors">
                              {card.title}
                            </h3>
                            <p className="text-[11px] font-semibold text-[#816D60]">
                              {card.persona}
                            </p>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#6B1D2A] group-hover:bg-[#521520] text-[#FFF8EA] text-xs font-bold shrink-0 shadow-xs">
                          {isBusy ? (
                            <><Loader2 size={13} className="animate-spin" /> Opening</>
                          ) : (
                            <>Open <ArrowRight size={13} /></>
                          )}
                        </span>
                      </div>

                      <p className="text-xs text-[#49372B]/85 mt-2.5 leading-relaxed">
                        {card.desc}
                      </p>

                      <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2.5 border-t border-[#E8D8BD]">
                        {card.highlights.map(h => (
                          <span
                            key={h}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF8EA] border border-[#E8D8BD] text-[10px] font-semibold text-[#49372B]"
                          >
                            <CheckCircle2 size={10} className="text-[#C07D18]" /> {h}
                          </span>
                        ))}
                      </div>
                    </motion.button>
                  )
                })}
              </div>

              {/* Guided Hackathon Demo Sequence Summary */}
              <div className="rounded-xl bg-[#F3E3C3]/75 border border-[#E8D8BD] p-3.5 text-xs space-y-1.5">
                <p className="font-extrabold text-[#6B1D2A] uppercase tracking-wide text-[11px]">
                  Live Demo Walkthrough (₹8,000 → ₹9,000)
                </p>
                <p className="text-[#49372B] leading-relaxed">
                  1. Enter <strong>Site Supervisor</strong> & capture <em>2 drawers in guest bedroom (₹8,000)</em> →
                  2. Switch to <strong>Homeowner</strong> & approve →
                  3. Back as Supervisor, revise to <strong>₹9,000</strong> (withdraws approval) →
                  4. Homeowner approves v2 & Supervisor marks <strong>Work Started</strong> →
                  5. <strong>Studio Owner</strong> rises live from <strong>50% to 67%</strong>.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-[#E8D8BD] bg-[#FFF8EA] px-4 py-3 text-xs text-[#816D60]">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>SHILPI · Every Change, On Record · Construction Change Intelligence Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-[#49372B] font-medium">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-[#49372B] font-medium">Terms of Service</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
