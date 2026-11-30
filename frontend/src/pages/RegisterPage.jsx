import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus, AlertCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { Logo } from '../components/ui/Logo'
import { trackEvent } from '../utils/telemetry'

export default function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [studioSiteName, setStudioSiteName] = useState('')
  const [role, setRole] = useState('studio_owner')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { register } = useAuthStore()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (name.trim().length < 2) return setError('Please enter your full name (at least 2 characters).')
    if (!email.includes('@')) return setError('Please enter a valid email address.')
    if (password.length < 8) return setError('Password must be at least 8 characters long.')

    setLoading(true)
    try {
      const data = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        studio_site_name: studioSiteName.trim() || undefined,
      })
      trackEvent('user_registered', { role: data.role }, '/register')
      if (data.dev_verification_token) {
        toast.success('Account created! Verify your email in Account Settings.')
      } else {
        toast.success('Account created! Check your email for verification instructions.')
      }
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.detail || 'Registration failed'
      setError(typeof msg === 'string' ? msg : 'Please check your input fields.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#FBF3E4] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Logo size="md" />
          <Link to="/" className="text-xs font-semibold text-[#6B1D2A] hover:underline inline-flex items-center gap-1">
            <ArrowLeft size={13} /> Back to SHILPI
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="studio-card p-6 bg-[#FFF8EA] space-y-4">
          <div>
            <h1 className="font-display font-bold text-xl text-[#49372B]">Create SHILPI Account</h1>
            <p className="text-xs text-[#816D60] mt-0.5">
              Provisions an isolated workspace project separated from demo sites.
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Aarav Mehta"
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm text-[#49372B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="aarav@studio.in"
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm text-[#49372B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Role</label>
            <select
              value={role}
              onChange={e => setRole(e.target.value)}
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3 text-sm font-semibold text-[#49372B]"
            >
              <option value="studio_owner">Studio Owner</option>
              <option value="supervisor">Site Supervisor</option>
              <option value="homeowner">Homeowner</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Project / Site Name</label>
            <input
              type="text"
              value={studioSiteName}
              onChange={e => setStudioSiteName(e.target.value)}
              placeholder="e.g. Jubilee Hills Residence"
              className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 text-sm text-[#49372B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#49372B] mb-1">Password (min 8 characters)</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full h-11 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-3.5 pr-10 text-sm text-[#49372B]"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#816D60]"
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-action disabled:opacity-50"
          >
            <UserPlus size={16} /> {loading ? 'Creating Account…' : 'Create Account'}
          </button>

          <p className="text-[11px] text-[#816D60] text-center leading-relaxed">
            By registering, you agree to our{' '}
            <Link to="/terms" className="text-[#6B1D2A] underline">Terms of Service</Link> and{' '}
            <Link to="/privacy" className="text-[#6B1D2A] underline">Privacy Policy</Link>.
          </p>
        </form>
      </div>
    </div>
  )
}
