import clsx from 'clsx'

export function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={clsx('studio-card text-center py-12 px-5', className)}>
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-[#F3E3C3]/70 border border-[#E8D8BD] text-[#6B1D2A] flex items-center justify-center mx-auto mb-3">
          <Icon size={22} />
        </div>
      )}
      <h3 className="font-display font-bold text-base text-[#49372B]">{title}</h3>
      {description && (
        <p className="text-xs sm:text-sm text-[#816D60] mt-1.5 max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
