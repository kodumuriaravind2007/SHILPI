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
    <div className="min-h-dvh bg-[#F5F5F0] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Logo size="md" />
          <Link to="/login" className="text-xs font-semibold text-forest-600 hover:underline inline-flex items-center gap-1">
            <ArrowLeft size={13} /> Back to Sign In
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="studio-card p-6 bg-white space-y-4">
          <div>
            <h1 className="font-display font-bold text-xl text-charcoal">Create SHILPI Account</h1>
            <p className="text-xs text-slateMuted mt-0.5">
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
            <label className="block text-xs font-semibold text-charcoal mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Aarav Mehta"
              className="w-full h-11 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] px-3.5 text-sm text-charcoal"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-charcoal mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="aarav@studio.in"
              className="w-full h-11 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] px-3.5 text-sm text-charcoal"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-charcoal mb-1">Role</label>
            <select
              value={role}
              onChange={e => setRole(e.target.value)}
              className="w-full h-11 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] px-3 text-sm font-semibold text-charcoal"
            >
              <option value="studio_owner">Studio Owner</option>
              <option value="supervisor">Site Supervisor</option>
              <option value="homeowner">Homeowner</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-charcoal mb-1">Project / Site Name</label>
            <input
              type="text"
              value={studioSiteName}
              onChange={e => setStudioSiteName(e.target.value)}
              placeholder="e.g. Jubilee Hills Residence"
              className="w-full h-11 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] px-3.5 text-sm text-charcoal"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-charcoal mb-1">Password (min 8 characters)</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full h-11 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] px-3.5 pr-10 text-sm text-charcoal"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slateMuted"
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
            <UserPlus size={16} /> {loading ? 'Creating Account…' : 'Create Account'}
          </button>

          <p className="text-[11px] text-slateMuted text-center leading-relaxed">
            By registering, you agree to our{' '}
            <Link to="/terms" className="text-forest-600 underline">Terms of Service</Link> and{' '}
            <Link to="/privacy" className="text-forest-600 underline">Privacy Policy</Link>.
          </p>
        </form>
      </div>
    </div>
  )
}
