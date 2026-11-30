import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import api, { clearStoredAuth, readStoredAuth } from '../utils/api'

const initialStored = readStoredAuth()

export const DEMO_ROLE_CREDENTIALS = {
  supervisor: { email: 'supervisor@demo.com', password: 'demo1234', route: '/supervisor' },
  homeowner: { email: 'homeowner@demo.com', password: 'demo1234', route: '/homeowner' },
  studio_owner: { email: 'owner@demo.com', password: 'demo1234', route: '/dashboard' },
}

const pendingRolePromises = {}

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: initialStored?.state?.user || null,
      token: initialStored?.state?.token || null,
      preferredLanguage: initialStored?.state?.preferredLanguage || initialStored?.state?.user?.language || 'en',

      login: async (email, password) => {
        const params = new URLSearchParams()
        params.append('username', email)
        params.append('password', password)
        const res = await api.post('/auth/token', params, {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        })
        const data = res.data
        const userObj = {
          id: data.user_id,
          name: data.name,
          email: data.email,
          role: data.role,
          site_id: data.site_id,
          site_name: data.site_name,
          language: data.language,
          email_verified: Boolean(data.email_verified),
          onboarding_completed: Boolean(data.onboarding_completed),
          voice_enrolled: Boolean(data.voice_enrolled),
        }
        set({
          token: data.access_token,
          user: userObj,
          preferredLanguage: get().preferredLanguage || data.language || 'en',
        })
        api.defaults.headers.common['Authorization'] = `Bearer ${data.access_token}`
        return data
      },

      ensureRoleSession: async (targetRole = 'supervisor') => {
        const current = get()
        const targetLang = current.preferredLanguage || current.user?.language || 'en'
        if (current.token && current.user?.role === targetRole) {
          api.defaults.headers.common['Authorization'] = `Bearer ${current.token}`
          if (targetLang && current.user.language !== targetLang) {
            set(state => ({ user: state.user ? { ...state.user, language: targetLang } : state.user }))
            try { await api.patch('/auth/me/language', { language: targetLang }) } catch {}
          }
          return get().user
        }
        if (pendingRolePromises[targetRole]) {
          return pendingRolePromises[targetRole]
        }
        const creds = DEMO_ROLE_CREDENTIALS[targetRole] || DEMO_ROLE_CREDENTIALS.supervisor
        pendingRolePromises[targetRole] = (async () => {
          try {
            const data = await get().login(creds.email, creds.password)
            if (targetLang && data.language !== targetLang) {
              set(state => ({
                preferredLanguage: targetLang,
                user: state.user ? { ...state.user, language: targetLang } : state.user,
              }))
              try { await api.patch('/auth/me/language', { language: targetLang }) } catch {}
            }
            return get().user || data
          } finally {
            delete pendingRolePromises[targetRole]
          }
        })()
        return pendingRolePromises[targetRole]
      },

      register: async (payload) => {
        const res = await api.post('/auth/register', payload)
        const data = res.data
        const userObj = {
          id: data.user_id,
          name: data.name,
          email: data.email,
          role: data.role,
          site_id: data.site_id,
          site_name: data.site_name,
          language: data.language,
          email_verified: Boolean(data.email_verified),
          onboarding_completed: Boolean(data.onboarding_completed),
          voice_enrolled: Boolean(data.voice_enrolled),
        }
        set({ token: data.access_token, user: userObj })
        api.defaults.headers.common['Authorization'] = `Bearer ${data.access_token}`
        return data
      },

      refreshMe: async () => {
        try {
          const res = await api.get('/auth/me')
          const d = res.data
          set({
            user: {
              id: d.id,
              name: d.name,
              email: d.email,
              role: d.role,
              site_id: d.site_id,
              site_name: d.site_name,
              language: d.language,
              email_verified: Boolean(d.email_verified),
              onboarding_completed: Boolean(d.onboarding_completed),
              voice_enrolled: Boolean(d.voice_enrolled),
              voice_enrollment_phrase: d.voice_enrollment_phrase,
            },
          })
          return d
        } catch {
          return null
        }
      },

      logout: () => {
        delete api.defaults.headers.common['Authorization']
        clearStoredAuth()
        set({ user: null, token: null })
      },

      markVoiceEnrolled: (phrase) => {
        set(state => ({
          user: state.user
            ? { ...state.user, voice_enrolled: true, voice_enrollment_phrase: phrase }
            : state.user
        }))
      },

      markEmailVerified: () => {
        set(state => ({
          user: state.user ? { ...state.user, email_verified: true } : state.user
        }))
      },

      completeOnboarding: async (completed = true) => {
        set(state => ({
          user: state.user ? { ...state.user, onboarding_completed: completed } : state.user
        }))
        try {
          await api.patch('/auth/me/onboarding', { completed })
        } catch {}
      },

      setLanguage: async (lang) => {
        set(state => ({
          preferredLanguage: lang,
          user: state.user ? { ...state.user, language: lang } : state.user,
        }))
        if (get().token) {
          try {
            await api.patch('/auth/me/language', { language: lang })
          } catch {}
        }
      },

      initAuth: () => {
        const { token } = get()
        if (token) {
          api.defaults.headers.common['Authorization'] = `Bearer ${token}`
        }
      },
    }),
    {
      name: 'shilpi-auth',
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        preferredLanguage: state.preferredLanguage,
      }),
    }
  )
)
