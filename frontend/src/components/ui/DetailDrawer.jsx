import { X } from 'lucide-react'
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export function DetailDrawer({ isOpen, onClose, title, subtitle, headerBadge, children, footer }) {
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-40 bg-[#49372B]/55 backdrop-blur-xs flex items-end md:items-stretch md:justify-end"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ x: 24, opacity: 0.9 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={e => e.stopPropagation()}
            className="w-full md:max-w-xl bg-[#FFF8EA] border-t md:border-t-0 md:border-l border-[#E8D8BD] rounded-t-2xl md:rounded-none shadow-elevated flex flex-col max-h-[92dvh] md:max-h-full md:h-full"
          >
            <div className="px-5 py-4 border-b border-[#E8D8BD] flex items-start justify-between gap-3 shrink-0 bg-[#FFF8EA] rounded-t-2xl md:rounded-none">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display font-bold text-lg text-[#49372B] capitalize truncate">{title}</h3>
                  {headerBadge}
                </div>
                {subtitle && <p className="text-xs text-[#816D60] mt-0.5 capitalize">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close details"
                className="p-2 rounded-lg text-[#816D60] hover:text-[#49372B] hover:bg-[#F3E3C3]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {children}
            </div>

            {footer && (
              <div className="px-5 py-3.5 border-t border-[#E8D8BD] bg-[#FBF3E4] shrink-0 safe-bottom">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
