import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, KeyRound, Trash2, CheckCircle2,
  AlertTriangle, Mic, MailCheck
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { Logo } from '../components/ui/Logo'
import { RoleBadge } from '../components/ui/RoleBadge'
import { ConfirmationModal } from '../components/ui/ConfirmationModal'
import api from '../utils/api'

export default function AccountPage() {
  const { user, logout, refreshMe, markEmailVerified, completeOnboarding } = useAuthStore()
  const navigate = useNavigate()

  const [voiceStatus, setVoiceStatus] = useState(null)
  const [verifyTokenInput, setVerifyTokenInput] = useState('')
  const [devTokenNotice, setDevTokenNotice] = useState('')
  const [verifying, setVerifying] = useState(false)

  const [curPw, setCurPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [changingPw, setChangingPw] = useState(false)

  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [delPw, setDelPw] = useState('')
  const [delConfirmText, setDelConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    refreshMe()
    api.get('/voice/status').then(r => setVoiceStatus(r.data)).catch(() => {})
  }, [refreshMe])

  const handleResendVerify = async () => {
    try {
      const res = await api.post('/auth/resend-verification')
      if (res.data.dev_verification_token) {
        setDevTokenNotice(res.data.dev_verification_token)
        setVerifyTokenInput(res.data.dev_verification_token)
      }
      toast.success('Verification token ready')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not generate token')
    }
  }

  const handleVerifyNow = async (e) => {
    e.preventDefault()
    if (!verifyTokenInput.trim()) return toast.error('Enter verification token')
    setVerifying(true)
    try {
      await api.post('/auth/verify-email', { token: verifyTokenInput.trim() })
      markEmailVerified()
      setDevTokenNotice('')
      toast.success('Email verified!')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Invalid verification token')
    } finally {
      setVerifying(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (newPw.length < 8) return toast.error('New password must be at least 8 characters')
    setChangingPw(true)
    try {
      await api.post('/auth/change-password', { current_password: curPw, new_password: newPw })
      setCurPw('')
      setNewPw('')
      toast.success('Password updated!')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update password')
    } finally {
      setChangingPw(false)
    }
  }

  const handleDeleteAccount = async () => {
    if (delConfirmText.trim() !== 'DELETE') return toast.error('Type DELETE to confirm')
    if (!delPw) return toast.error('Enter your password')
    setDeleting(true)
    try {
      await api.delete('/auth/me', {
        data: { current_password: delPw, confirmation_text: delConfirmText.trim() },
      })
      toast.success('Account deleted')
      logout()
      navigate('/login')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not delete account')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBF3E4] py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Logo size="md" />
          <Link to="/" className="px-3.5 py-2 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-bold text-[#49372B] inline-flex items-center gap-1.5">
            <ArrowLeft size={14} /> Back to Workspace
          </Link>
        </div>

        {/* Profile & Verification Card */}
        <section className="studio-card p-6 bg-[#FFF8EA] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display font-bold text-xl text-[#49372B]">{user?.name}</h1>
              <p className="text-xs text-[#816D60] mt-0.5">{user?.email}</p>
            </div>
            <RoleBadge role={user?.role} />
          </div>

          <div className="border-t border-[#E8D8BD] pt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <MailCheck size={16} className={user?.email_verified ? 'text-emerald-700' : 'text-amber-700'} />
              <span className="font-semibold text-[#49372B]">
                Email Verification:{' '}
                <strong className={user?.email_verified ? 'text-emerald-700' : 'text-amber-700'}>
                  {user?.email_verified ? 'Verified' : 'Unverified'}
                </strong>
              </span>
            </div>
            {!user?.email_verified && (
              <button
                type="button"
                onClick={handleResendVerify}
                className="px-3 py-1.5 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold"
              >
                Generate Verification Token
              </button>
            )}
          </div>

          {!user?.email_verified && (
            <form onSubmit={handleVerifyNow} className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-3.5 space-y-2.5">
              {devTokenNotice && (
                <p className="text-[11px] text-[#6B1D2A] font-semibold">
                  Dev mode verification token pre-filled below.
                </p>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={verifyTokenInput}
                  onChange={e => setVerifyTokenInput(e.target.value)}
                  placeholder="Enter verification token"
                  className="flex-1 h-9 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={verifying}
                  className="px-4 h-9 rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-bold"
                >
                  {verifying ? 'Verifying…' : 'Verify'}
                </button>
              </div>
            </form>
          )}

          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { completeOnboarding(false); toast.success('Quick Guide re-enabled in workspace') }}
              className="px-3 py-1.5 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] text-xs font-semibold text-[#49372B]"
            >
              Show Workspace Onboarding Guide Again
            </button>
          </div>
        </section>

        {/* Speech & Integration Status (Keys never exposed to browser) */}
        <section className="studio-card p-6 bg-[#FFF8EA] space-y-3">
          <div className="flex items-center gap-2">
            <Mic size={16} className="text-[#6B1D2A]" />
            <h2 className="font-display font-bold text-base text-[#49372B]">Speech & Server Integration Status</h2>
          </div>
          <p className="text-xs text-[#816D60]">
            External speech API keys remain strictly on the backend server and are never shipped in frontend bundles.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD]">
              <span className="text-[#816D60] block">Server Deepgram STT</span>
              <span className="font-bold text-[#49372B]">
                {voiceStatus?.deepgram ? 'Configured' : 'Key not set · Browser Web Speech Fallback'}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD]">
              <span className="text-[#816D60] block">OpenAI TTS</span>
              <span className="font-bold text-[#49372B]">
                {voiceStatus?.openai_tts ? 'Configured' : 'Key not set · Neural / Browser TTS Fallback'}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD]">
              <span className="text-[#816D60] block">Neural Voice Fallback</span>
              <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle2 size={13} /> Active
              </span>
            </div>
          </div>
        </section>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="studio-card p-6 bg-[#FFF8EA] space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound size={16} className="text-[#6B1D2A]" />
            <h2 className="font-display font-bold text-base text-[#49372B]">Change Password</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#49372B] mb-1">Current Password</label>
              <input
                type="password"
                value={curPw}
                onChange={e => setCurPw(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#49372B] mb-1">New Password (min 8 chars)</label>
              <input
                type="password"
                value={newPw}
                onChange={e => setNewPw(e.target.value)}
                className="w-full h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={changingPw}
            className="px-4 py-2 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold disabled:opacity-50"
          >
            {changingPw ? 'Saving…' : 'Update Password'}
          </button>
        </form>

        {/* Advanced Account Deactivation */}
        <details className="studio-card p-5 bg-[#FFF8EA] border-[#E8D8BD] group">
          <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-bold text-[#816D60] hover:text-[#49372B]">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle size={15} className="text-[#C07D18]" /> Advanced Account Controls
            </span>
            <span className="text-[11px] font-semibold">Expand</span>
          </summary>
          <div className="pt-4 mt-3 border-t border-[#E8D8BD] space-y-3">
            <p className="text-xs text-[#816D60] leading-relaxed">
              Deactivates your login and anonymizes personal profile data while preserving immutable project change-order audit trails as required for studio compliance.
            </p>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Trash2 size={14} /> Delete My Account
            </button>
          </div>
        </details>
      </div>

      <ConfirmationModal
        isOpen={showDeleteModal}
        variant="danger"
        title="Permanently delete your account?"
        description="You will be signed out immediately and cannot recover this login."
        details={
          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-bold text-[#49372B] mb-1">Current Password</label>
              <input
                type="password"
                value={delPw}
                onChange={e => setDelPw(e.target.value)}
                className="w-full h-9 rounded border border-[#E8D8BD] bg-[#FFF8EA] px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#49372B] mb-1">Type DELETE to confirm</label>
              <input
                type="text"
                value={delConfirmText}
                onChange={e => setDelConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full h-9 rounded border border-[#E8D8BD] bg-[#FFF8EA] px-2.5 text-xs"
              />
            </div>
          </div>
        }
        confirmLabel="Delete Account"
        loading={deleting}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteAccount}
      />
    </div>
  )
}
