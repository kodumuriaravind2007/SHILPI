import api from './api'

export function trackEvent(eventName, metadata = {}, path = null) {
  try {
    const targetPath = path || (typeof window !== 'undefined' ? window.location.pathname : '/')
    api.post('/telemetry/event', {
      event_name: eventName,
      path: targetPath,
      metadata,
    }).catch(() => {})
  } catch {}
}

export function reportClientError(message, stackTrace = null, path = null) {
  try {
    const targetPath = path || (typeof window !== 'undefined' ? window.location.pathname : '/')
    api.post('/telemetry/error', {
      message: String(message || 'Unknown frontend error').slice(0, 1000),
      path: targetPath,
      stack_trace: stackTrace ? String(stackTrace).slice(0, 4000) : null,
      severity: 'error',
    }).catch(() => {})
  } catch {}
}

let _installed = false
export function installGlobalErrorHandlers() {
  if (_installed || typeof window === 'undefined') return
  _installed = true
  window.addEventListener('error', (event) => {
    reportClientError(event.message || 'Uncaught window error', event.error?.stack)
  })
  window.addEventListener('unhandledrejection', (event) => {
    const msg = event.reason?.message || String(event.reason || 'Unhandled promise rejection')
    reportClientError(msg, event.reason?.stack)
  })
}
