import { X } from 'lucide-react'
import { useEffect } from 'react'

export function DetailDrawer({ isOpen, onClose, title, subtitle, headerBadge, children, footer }) {
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-40 bg-charcoal/50 backdrop-blur-xs flex items-end md:items-stretch md:justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full md:max-w-xl bg-white border-t md:border-t-0 md:border-l border-[#E3E5DF] rounded-t-2xl md:rounded-none shadow-elevated flex flex-col max-h-[92dvh] md:max-h-full md:h-full"
      >
        <div className="px-5 py-4 border-b border-[#E3E5DF] flex items-start justify-between gap-3 shrink-0 bg-white rounded-t-2xl md:rounded-none">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-bold text-lg text-charcoal capitalize truncate">{title}</h3>
              {headerBadge}
            </div>
            {subtitle && <p className="text-xs text-slateMuted mt-0.5 capitalize">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-2 rounded-lg text-slateMuted hover:text-charcoal hover:bg-[#F5F5F0]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {children}
        </div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E3E5DF] bg-[#FAF9F6] shrink-0 safe-bottom">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
