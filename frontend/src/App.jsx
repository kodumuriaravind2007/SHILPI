import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from './store/authStore'
import { trackEvent } from './utils/telemetry'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthRecoveryPages'
import SupervisorPage from './pages/SupervisorPage'
import HomeownerPage from './pages/HomeownerPage'
import DashboardPage from './pages/DashboardPage'
import AccountPage from './pages/AccountPage'
import { PrivacyPolicyPage, TermsPage } from './pages/LegalPages'
import NotFoundPage from './pages/NotFoundPage'
import { IntroSplash } from './components/ui/IntroSplash'
import { Logo } from './components/ui/Logo'

const INTRO_SESSION_KEY = 'shilpi-intro-completed'

/**
 * Seamlessly prepares the requested role's demo workspace without forcing a login wall.
 */
function RoleAutoRoute({ targetRole, preserveExisting = false, children }) {
  const { user, token, ensureRoleSession } = useAuthStore()
  const activeMatches = preserveExisting
    ? Boolean(token && user)
    : Boolean(token && user?.role === targetRole)
  const [ready, setReady] = useState(activeMatches)
  const [err, setErr] = useState('')

  useEffect(() => {
    let active = true
    const alreadyValid = preserveExisting
      ? Boolean(token && user)
      : Boolean(token && user?.role === targetRole)
    if (alreadyValid) {
      setReady(true)
      return
    }
    setReady(false)
    ensureRoleSession(targetRole)
      .then(() => {
        if (active) setReady(true)
      })
      .catch((e) => {
        if (active) setErr(e?.response?.data?.detail || 'Could not initialize workspace session')
      })
    return () => { active = false }
  }, [targetRole, preserveExisting, token, user, ensureRoleSession])

  if (err) {
    return (
      <div className="min-h-dvh bg-[#FBF3E4] flex items-center justify-center p-6">
        <div className="studio-card p-6 max-w-md w-full text-center space-y-3">
          <Logo size="md" className="mx-auto items-center" />
          <p className="text-sm font-bold text-[#6B1D2A]">{err}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#6B1D2A] text-[#FFF8EA] text-xs font-bold"
          >
            Retry Workspace
          </button>
        </div>
      </div>
    )
  }

  if (!ready || !activeMatches) {
    return (
      <div className="min-h-dvh bg-[#FBF3E4] flex items-center justify-center p-6">
        <div className="studio-card px-8 py-6 flex flex-col items-center gap-3 text-center">
          <Logo size="md" className="items-center" />
          <div className="flex items-center gap-2 text-xs font-bold text-[#6B1D2A]">
            <Loader2 size={15} className="animate-spin text-[#C07D18]" />
            <span>Preparing workspace…</span>
          </div>
        </div>
      </div>
    )
  }

  return children
}

function IntroShowcaseEntry() {
  const [introDone, setIntroDone] = useState(() => {
    try {
      const qs = new URLSearchParams(window.location.search)
      if (qs.get('skipIntro') === '1') return true
      return sessionStorage.getItem(INTRO_SESSION_KEY) === '1'
    } catch {
      return false
    }
  })

  const completeIntro = () => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1')
    } catch {}
    setIntroDone(true)
  }

  const replayIntro = () => {
    try {
      sessionStorage.removeItem(INTRO_SESSION_KEY)
    } catch {}
    setIntroDone(false)
  }

  if (!introDone) {
    return <IntroSplash onContinue={completeIntro} />
  }
  return <LoginPage onReplayIntro={replayIntro} />
}

function RouteTelemetry() {
  const location = useLocation()
  useEffect(() => {
    trackEvent('page_view', { pathname: location.pathname }, location.pathname)
  }, [location.pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <RouteTelemetry />
      <Routes>
        <Route path="/" element={<IntroShowcaseEntry />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route
          path="/supervisor"
          element={
            <RoleAutoRoute targetRole="supervisor">
              <SupervisorPage />
            </RoleAutoRoute>
          }
        />
        <Route
          path="/homeowner"
          element={
            <RoleAutoRoute targetRole="homeowner">
              <HomeownerPage />
            </RoleAutoRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <RoleAutoRoute targetRole="studio_owner">
              <DashboardPage />
            </RoleAutoRoute>
          }
        />
        <Route
          path="/account"
          element={
            <RoleAutoRoute targetRole="supervisor" preserveExisting>
              <AccountPage />
            </RoleAutoRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
