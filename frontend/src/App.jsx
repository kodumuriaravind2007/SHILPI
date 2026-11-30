import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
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

function ProtectedRoute({ children, allowedRoles }) {
  const { user, token } = useAuthStore()
  if (!token || !user) return <Navigate to="/login" replace />
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />
  }
  return children
}

function RoleRouter() {
  const { user, token } = useAuthStore()
  if (!token || !user) return <Navigate to="/login" replace />
  if (user.role === 'supervisor') return <Navigate to="/supervisor" replace />
  if (user.role === 'homeowner') return <Navigate to="/homeowner" replace />
  if (user.role === 'studio_owner') return <Navigate to="/dashboard" replace />
  return <Navigate to="/login" replace />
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
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/" element={<RoleRouter />} />
        <Route
          path="/supervisor"
          element={
            <ProtectedRoute allowedRoles={['supervisor']}>
              <SupervisorPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/homeowner"
          element={
            <ProtectedRoute allowedRoles={['homeowner']}>
              <HomeownerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['studio_owner']}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <AccountPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
