import clsx from 'clsx'

export function Logo({ size = 'md', showTagline = false, light = false, className = '' }) {
  const iconSize = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9'
  const titleSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg'

  return (
    <div className={clsx('inline-flex items-center gap-2.5', className)}>
      <div className={clsx(iconSize, 'rounded-lg bg-forest-500 flex items-center justify-center shrink-0 shadow-sm border border-forest-600')}>
        <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6">
          <path
            d="M11 8.5h9.5L25 13v13.5a1.5 1.5 0 0 1-1.5 1.5h-12.5A1.5 1.5 0 0 1 9.5 26.5V10A1.5 1.5 0 0 1 11 8.5Z"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M20 8.5V13h4.5" stroke="#B58A59" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13.5 19l2.4 2.4 5.6-5.6" stroke="#B58A59" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="min-w-0">
        <span className={clsx(
          'font-display font-extrabold tracking-[0.06em] block leading-none',
          titleSize,
          light ? 'text-white' : 'text-charcoal'
        )}>
          SHILPI
        </span>
        {showTagline && (
          <span className={clsx(
            'text-[11px] font-medium block mt-1',
            light ? 'text-forest-100' : 'text-slateMuted'
          )}>
            Every change. Priced. Approved. Recorded.
          </span>
        )}
      </div>
    </div>
  )
}
