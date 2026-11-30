import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LogIn, Eye, EyeOff, HardHat, Home, BarChart3, MapPin, ArrowRight, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { Logo } from '../components/ui/Logo'
import { trackEvent } from '../utils/telemetry'

const DEMO_CREDS = [
  {
    role: 'Site Supervisor',
    sub: 'Capture extra site work by voice, confirm quotes & record work start.',
    email: 'supervisor@demo.com',
    password: 'demo1234',
    icon: HardHat,
  },
  {
    role: 'Homeowner',
    sub: 'Review priced changes, shop materials & approve exact versions.',
    email: 'homeowner@demo.com',
    password: 'demo1234',
    icon: Home,
  },
  {
    role: 'Studio Owner',
    sub: 'Track approval-before-work compliance, audit history & orders.',
    email: 'owner@demo.com',
    password: 'demo1234',
    icon: BarChart3,
  },
]

const WORKFLOW_STEPS = [
  { num: '01', title: 'Capture the change', desc: 'Supervisor records extra work & price on site in English, Hindi, Telugu, or Tamil.' },
  { num: '02', title: 'Approve the exact price', desc: 'Homeowner reviews exact scope, materials separation, and approves that version.' },
  { num: '03', title: 'Start work with clearance', desc: 'Clearance is granted only for the latest approved version; edits withdraw prior clearance.' },
]

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const { login } = useAuthStore()
  const navigate = useNavigate()

  const submit = async (e) => {
    e?.preventDefault()
    setFormError('')
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setFormError('Please enter both your email address and password.')
      return
    }
    setLoading(true)
    try {
      const data = await login(trimmedEmail, password)
      trackEvent('login_success', { role: data.role }, '/login')
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.detail || 'Incorrect email or password'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const quickLogin = async (cred) => {
    setFormError('')
    setEmail(cred.email)
    setPassword(cred.password)
    setLoading(true)
    try {
      const data = await login(cred.email, cred.password)
      trackEvent('demo_login', { role: data.role }, '/login')
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.detail || 'Demo sign-in failed'
      setFormError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#F5F5F0] flex flex-col justify-between">
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-12 flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start lg:items-center">
          {/* Left Branding & Architectural Workflow */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 space-y-6"
          >
            <Logo size="lg" showTagline />

            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold font-display tracking-tight text-charcoal leading-tight">
                Bring every site change under control.
              </h1>
              <p className="text-slateMuted text-sm sm:text-base mt-3 max-w-xl leading-relaxed">
                Capture additional work by voice, obtain exact homeowner approval, and track when work is authorized to begin.
              </p>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E3E5DF] text-xs font-semibold text-charcoal shadow-xs">
              <MapPin size={14} className="text-forest-500" />
              <span>Demo Project: Banjara Hills 3BHK</span>
            </div>

            {/* 3-Step Controlled Workflow */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              {WORKFLOW_STEPS.map(step => (
                <div key={step.num} className="studio-card p-4 bg-white">
                  <span className="text-xs font-extrabold font-display text-brass-600 tracking-wider">
                    {step.num}
                  </span>
                  <h2 className="font-display font-bold text-sm text-charcoal mt-1">
                    {step.title}
                  </h2>
                  <p className="text-xs text-slateMuted mt-1 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Architectural Control Diagram (restrained vector treatment) */}
            <div className="hidden lg:block studio-card p-5 bg-white">
              <div className="flex items-center justify-between text-xs text-slateMuted mb-3">
                <span className="font-bold text-charcoal uppercase tracking-wide">SHILPI Approval Gate</span>
                <span>Banjara Hills 3BHK · Live Audit</span>
              </div>
              <svg viewBox="0 0 620 92" fill="none" className="w-full h-auto">
                <rect x="2" y="10" width="170" height="72" rx="8" fill="#FAF9F6" stroke="#E3E5DF" strokeWidth="1.5" />
                <text x="18" y="34" fontFamily="Inter,sans-serif" fontSize="11" fontWeight="700" fill="#202925">Voice Quote</text>
                <text x="18" y="54" fontFamily="Inter,sans-serif" fontSize="12" fontWeight="800" fill="#23483A">2× Drawers · ₹8,000</text>
                <text x="18" y="70" fontFamily="Inter,sans-serif" fontSize="10" fill="#6B756F">Read-back confirmed (v1)</text>

                <path d="M178 46h34" stroke="#B58A59" strokeWidth="2" strokeLinecap="round" />
                <path d="M206 40l6 6-6 6" stroke="#B58A59" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

                <rect x="220" y="10" width="176" height="72" rx="8" fill="#F2F6F4" stroke="#9BB9AB" strokeWidth="1.5" />
                <text x="236" y="34" fontFamily="Inter,sans-serif" fontSize="11" fontWeight="700" fill="#23483A">Homeowner Approval</text>
                <text x="236" y="54" fontFamily="Inter,sans-serif" fontSize="12" fontWeight="800" fill="#202925">Exact Version Match</text>
                <text x="236" y="70" fontFamily="Inter,sans-serif" fontSize="10" fill="#6B756F">Edits withdraw clearance</text>

                <path d="M402 46h34" stroke="#23483A" strokeWidth="2" strokeLinecap="round" />
                <path d="M430 40l6 6-6 6" stroke="#23483A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

                <rect x="444" y="10" width="174" height="72" rx="8" fill="#23483A" />
                <text x="460" y="34" fontFamily="Inter,sans-serif" fontSize="11" fontWeight="700" fill="#E5CCB0">Work Clearance</text>
                <text x="460" y="54" fontFamily="Inter,sans-serif" fontSize="12" fontWeight="800" fill="#FFFFFF">Authorized to Start</text>
                <text x="460" y="70" fontFamily="Inter,sans-serif" fontSize="10" fill="#C5D7CE">Timestamped audit log</text>
              </svg>
            </div>
          </motion.div>

          {/* Right Sign-In & Demo Role Access */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
            className="lg:col-span-5 w-full max-w-md mx-auto space-y-5"
          >
            {/* Standard Email & Password Form */}
            <form onSubmit={submit} className="studio-card p-6 bg-white space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg text-charcoal">Sign in to SHILPI</h2>
                <p className="text-xs text-slateMuted mt-0.5">Use your studio workspace credentials below.</p>
              </div>

              {formError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-charcoal mb-1.5">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@studio.in"
                  className="w-full h-11 bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg px-3.5 text-sm text-charcoal placeholder:text-slateMuted focus:outline-none focus:border-forest-500 focus:ring-1 focus:ring-forest-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-charcoal">
                    Password
                  </label>
                  <Link to="/forgot-password" className="text-xs font-semibold text-forest-600 hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg px-3.5 pr-10 text-sm text-charcoal placeholder:text-slateMuted focus:outline-none focus:border-forest-500 focus:ring-1 focus:ring-forest-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slateMuted hover:text-charcoal"
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full tap-target rounded-lg bg-forest-500 hover:bg-forest-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-action disabled:opacity-50"
              >
                {loading ? 'Signing in…' : <><LogIn size={16} /> Sign In</>}
              </button>

              <p className="text-xs text-center text-slateMuted">
                New studio or homeowner?{' '}
                <Link to="/register" className="font-bold text-forest-600 hover:underline">
                  Create an account
                </Link>
              </p>
            </form>

            {/* Hackathon Demonstration Access */}
            <div className="studio-card p-5 bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-charcoal">
                  Demonstration Accounts
                </p>
                <span className="px-2 py-0.5 rounded bg-brass-50 border border-brass-200 text-[10px] font-bold text-brass-700">
                  Demo Sandbox
                </span>
              </div>
              <p className="text-[11px] text-slateMuted">
                Pre-seeded demo personas for Banjara Hills 3BHK (not real production user accounts).
              </p>

              <div className="space-y-2">
                {DEMO_CREDS.map(c => {
                  const Icon = c.icon
                  return (
                    <button
                      key={c.role}
                      type="button"
                      onClick={() => quickLogin(c)}
                      disabled={loading}
                      className="w-full tap-target rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] hover:border-forest-500 hover:bg-forest-50/50 px-3.5 py-2.5 text-left flex items-center gap-3 transition-colors disabled:opacity-50"
                    >
                      <div className="w-9 h-9 rounded-lg bg-white border border-[#E3E5DF] flex items-center justify-center text-forest-500 shrink-0">
                        <Icon size={17} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-sm text-charcoal block">{c.role}</span>
                        <span className="text-[11px] text-slateMuted block leading-snug">{c.sub}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-forest-600 shrink-0">
                        Enter Demo <ArrowRight size={13} />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-[#E3E5DF] bg-white px-4 py-3 text-xs text-slateMuted">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>SHILPI · Change Order & Materials Approval Platform</span>
          <div className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-charcoal">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-charcoal">Terms of Service</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
