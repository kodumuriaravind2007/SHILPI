import clsx from 'clsx'

export function KpiCard({ icon, label, value, sub, tone = 'default', className = '' }) {
  const toneBorder =
    tone === 'warn'
      ? 'border-amber-300 bg-amber-50/40'
      : tone === 'success'
      ? 'border-emerald-200 bg-emerald-50/30'
      : tone === 'danger'
      ? 'border-red-200 bg-red-50/30'
      : 'border-[#E3E5DF] bg-white'

  return (
    <div className={clsx('rounded-xl border p-4 shadow-card', toneBorder, className)}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slateMuted">{label}</span>
        {icon && (
          <div className="w-8 h-8 rounded-lg bg-[#F5F5F0] border border-[#E3E5DF] flex items-center justify-center text-forest-500 shrink-0">
            {icon}
          </div>
        )}
      </div>
      <p className="text-2xl sm:text-3xl font-extrabold font-display text-charcoal tabular-nums tracking-tight">
        {value}
      </p>
      {sub && <p className="text-xs text-slateMuted mt-1 leading-snug">{sub}</p>}
    </div>
  )
}
