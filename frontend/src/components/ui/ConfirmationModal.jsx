import { AlertTriangle, X, Loader2 } from 'lucide-react'
import { motion } from 'framer-motion'
import clsx from 'clsx'

export function ConfirmationModal({
  isOpen,
  title,
  description,
  details = null,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary', // primary | danger | warning
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null

  const confirmCls =
    variant === 'danger'
      ? 'bg-red-700 hover:bg-red-800 text-white'
      : variant === 'warning'
      ? 'bg-amber-700 hover:bg-amber-800 text-white'
      : 'bg-[#6B1D2A] hover:bg-[#521520] text-[#FFF8EA] shadow-action'

  return (
    <div
      className="fixed inset-0 z-50 bg-[#49372B]/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md bg-[#FFF8EA] border border-[#E8D8BD] rounded-t-2xl sm:rounded-xl p-5 sm:p-6 shadow-elevated safe-bottom"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-start gap-2.5">
            {variant !== 'primary' && (
              <div className={clsx(
                'w-9 h-9 rounded-lg flex items-center justify-center shrink-0',
                variant === 'danger' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
              )}>
                <AlertTriangle size={18} />
              </div>
            )}
            <h3 className="font-display font-bold text-lg text-[#49372B] leading-snug">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#816D60] hover:text-[#49372B] hover:bg-[#F3E3C3]"
          >
            <X size={18} />
          </button>
        </div>

        {description && (
          <p className="text-sm text-[#816D60] leading-relaxed mb-4">{description}</p>
        )}

        {details && (
          <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-3.5 mb-4 text-xs text-[#49372B] space-y-1.5">
            {details}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="tap-target rounded-lg bg-[#FFF8EA] hover:bg-[#F3E3C3] border border-[#E8D8BD] text-[#49372B] font-semibold text-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={clsx(
              'tap-target rounded-lg font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50',
              confirmCls
            )}
          >
            {loading && <Loader2 size={15} className="animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </motion.div>
    </div>
  )
}
