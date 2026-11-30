import clsx from 'clsx'

export function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={clsx('studio-card text-center py-12 px-5', className)}>
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-[#F5F5F0] border border-[#E3E5DF] text-slateMuted flex items-center justify-center mx-auto mb-3">
          <Icon size={22} />
        </div>
      )}
      <h3 className="font-display font-bold text-base text-charcoal">{title}</h3>
      {description && (
        <p className="text-xs sm:text-sm text-slateMuted mt-1.5 max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
