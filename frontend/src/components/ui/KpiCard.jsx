import clsx from 'clsx'
import { motion } from 'framer-motion'

export function KpiCard({ icon, label, value, sub, tone = 'default', className = '' }) {
  const toneBorder =
    tone === 'warn'
      ? 'border-amber-300 bg-amber-50/60'
      : tone === 'success'
      ? 'border-emerald-300 bg-emerald-50/50'
      : tone === 'danger'
      ? 'border-red-300 bg-red-50/50'
      : 'border-[#E8D8BD] bg-[#FFF8EA]'

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={clsx('rounded-xl border p-4 shadow-card hover:shadow-elevated transition-shadow', toneBorder, className)}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-[#816D60]">{label}</span>
        {icon && (
          <div className="w-8 h-8 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD] flex items-center justify-center text-[#6B1D2A] shrink-0">
            {icon}
          </div>
        )}
      </div>
      <p className="text-2xl sm:text-3xl font-extrabold font-display text-[#49372B] tabular-nums tracking-tight">
        {value}
      </p>
      {sub && <p className="text-xs text-[#816D60] mt-1 leading-snug">{sub}</p>}
    </motion.div>
  )
}
