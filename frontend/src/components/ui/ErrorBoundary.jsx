import React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { reportClientError } from '../../utils/telemetry'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' }
  }

  componentDidCatch(error, errorInfo) {
    reportClientError(
      error?.message || 'React ErrorBoundary caught error',
      `${error?.stack || ''}\n${errorInfo?.componentStack || ''}`
    )
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF3E4] flex items-center justify-center p-6">
          <div className="max-w-md w-full studio-card p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mx-auto">
              <AlertTriangle size={22} />
            </div>
            <h1 className="font-display font-bold text-lg text-[#49372B]">Something went wrong</h1>
            <p className="text-xs text-[#816D60]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="tap-target px-4 py-2 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw size={14} /> Reload Workspace
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
