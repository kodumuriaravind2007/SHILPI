import axios from 'axios'

const AUTH_STORAGE_KEY = 'shilpi-auth'
const LEGACY_AUTH_STORAGE_KEYS = ['scopesign-auth', 'sitesign-auth']

export function readStoredAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (raw) return JSON.parse(raw)
    for (const k of LEGACY_AUTH_STORAGE_KEYS) {
      const legacy = localStorage.getItem(k)
      if (legacy) {
        localStorage.setItem(AUTH_STORAGE_KEY, legacy)
        return JSON.parse(legacy)
      }
    }
  } catch {}
  return {}
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    for (const k of LEGACY_AUTH_STORAGE_KEYS) {
      localStorage.removeItem(k)
    }
  } catch {}
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
})

// Attach token from storage on each request
api.interceptors.request.use((config) => {
  try {
    const authData = readStoredAuth()
    const token = authData?.state?.token
    if (token && !config.headers['Authorization']) {
      config.headers['Authorization'] = `Bearer ${token}`
    }
  } catch {}
  return config
})

// Handle 401 globally (skip redirect loop on public auth pages)
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const path = window.location.pathname
    const isPublic = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/privacy', '/terms'].some(p => path.startsWith(p))
    if (err.response?.status === 401 && !isPublic) {
      clearStoredAuth()
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

// Indian currency formatter (e.g. ₹1,25,000)
export function formatINR(amount) {
  if (amount == null || Number.isNaN(Number(amount))) return '—'
  const num = Number(amount)
  const roundedPaise = Math.round(num * 100)
  const sign = roundedPaise < 0 ? '-' : ''
  const absPaise = Math.abs(roundedPaise)
  const rupees = Math.floor(absPaise / 100)
  const remPaise = absPaise % 100
  const s = String(rupees)
  let grouped
  if (s.length <= 3) {
    grouped = s
  } else {
    grouped = s.slice(-3)
    let rem = s.slice(0, -3)
    while (rem.length > 0) {
      grouped = rem.slice(-2) + ',' + grouped
      rem = rem.slice(0, -2)
    }
  }
  if (remPaise > 0) {
    return `${sign}₹${grouped}.${String(remPaise).padStart(2, '0')}`
  }
  return `${sign}₹${grouped}`
}

export function formatINRPaise(paise) {
  if (paise == null || Number.isNaN(Number(paise))) return '—'
  return formatINR(Number(paise) / 100)
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(iso)
  }
}

export function digitByDigit(value) {
  if (value == null || Number.isNaN(Number(value))) return ''
  const words = {
    '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four',
    '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine',
  }
  return String(Math.round(Number(value)))
    .split('')
    .filter(d => words[d])
    .map(d => words[d])
    .join(', ')
}

export function digitArray(value) {
  if (value == null || Number.isNaN(Number(value))) return []
  return String(Math.round(Number(value))).split('').filter(d => /\d/.test(d))
}

export function makeRequestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}
