import { useState } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, KeyRound, MailCheck, CheckCircle2, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../utils/api'
import { Logo } from '../components/ui/Logo'
import { useAuthStore } from '../store/authStore'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email.includes('@')) return setError('Enter a valid email address.')
    setLoading(true)
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() })
      setResult(res.data)
      toast.success('Reset instructions prepared')
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not initiate password reset')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBF3E4] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Logo size="md" />
          <Link to="/" className="text-xs font-semibold text-[#6B1D2A] hover:underline inline-flex items-center gap-1">
            <ArrowLeft size={13} /> Back to SHILPI
          </Link>
        </div>

        <form onSubmit={submit} className="studio-card p-6 bg-[#FFF8EA] space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound size={20} className="text-[#6B1D2A]" />
            <h1 className="font-display font-bold text-lg text-[#49372B]">Reset your password</h1>
          </div>
          <p className="text-xs text-[#816D60]">
            Enter your account email to generate a single-use password reset token.
          </p>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="bg-[#FDF3F4] border border-[#E8D8BD] rounded-lg p-3.5 text-xs space-y-2">
              <p className="font-semibold text-[#6B1D2A]">{result.message}</p>
              {result.dev_reset_token && (
                <div className="bg-[#FFF8EA] border border-[#E8D8BD] rounded p-2.5 space-y-1.5">
                  <p className="text-[11px] text-[#816D60]">
                    Local development mode (SMTP unconfigured):
                  </p>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(result.dev_reset_token)}`}
                    className="inline-block font-bold text-[#6B1D2A] underline"
                  >
                    Continue to Reset Password →
                  </Link>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Email address</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@studio.in"
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm text-[#49372B]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm disabled:opacity-50"
          >
            {loading ? 'Sending…' : 'Send Reset Instructions'}
          </button>
        </form>
      </div>
    </div>
  )
}

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const [token, setToken] = useState(params.get('token') || '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!token.trim()) return setError('Reset token is required.')
    if (newPassword.length < 8) return setError('Password must be at least 8 characters.')
    if (newPassword !== confirmPassword) return setError('Passwords do not match.')

    setLoading(true)
    try {
      await api.post('/auth/reset-password', { token: token.trim(), new_password: newPassword })
      toast.success('Password updated! Please sign in.')
      navigate('/login')
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid or expired reset token')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBF3E4] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <Logo size="md" />
        <form onSubmit={submit} className="studio-card p-6 bg-[#FFF8EA] space-y-4">
          <h1 className="font-display font-bold text-lg text-[#49372B]">Choose a New Password</h1>
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800">{error}</div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Reset Token</label>
            <input
              type="text"
              value={token}
              onChange={e => setToken(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 text-xs text-[#49372B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm text-[#49372B]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Confirm New Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm text-[#49372B]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm disabled:opacity-50"
          >
            {loading ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  )
}

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const [token, setToken] = useState(params.get('token') || '')
  const [loading, setLoading] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')
  const { markEmailVerified } = useAuthStore()

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!token.trim()) return setError('Enter verification token.')
    setLoading(true)
    try {
      await api.post('/auth/verify-email', { token: token.trim() })
      markEmailVerified()
      setVerified(true)
      toast.success('Email verified!')
    } catch (err) {
      setError(err.response?.data?.detail || 'Verification failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBF3E4] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <Logo size="md" />
        <div className="studio-card p-6 bg-[#FFF8EA] space-y-4">
          <div className="flex items-center gap-2">
            <MailCheck size={20} className="text-[#6B1D2A]" />
            <h1 className="font-display font-bold text-lg text-[#49372B]">Email Verification</h1>
          </div>
          {verified ? (
            <div className="space-y-3">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
                <CheckCircle2 size={16} /> Your email is verified.
              </div>
              <Link to="/" className="block text-center tap-target leading-[46px] rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-sm font-bold">
                Return to Workspace
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              {error && <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800">{error}</div>}
              <div>
                <label className="block text-xs font-semibold text-[#49372B] mb-1">Verification Token</label>
                <input
                  type="text"
                  value={token}
                  onChange={e => setToken(e.target.value)}
                  placeholder="Paste verification token"
                  className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-xs text-[#49372B]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-sm font-bold disabled:opacity-50"
              >
                {loading ? 'Verifying…' : 'Verify Email'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
