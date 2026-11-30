import clsx from 'clsx'

/**
 * Official SHILPI brand mark using the supplied artwork assets.
 *  - variant='full' renders the undistorted horizontal wordmark lockup
 *    (House symbol + Shilpi / शिल्पी + EVERY CHANGE, ON RECORD)
 *  - variant='symbol' renders the square architectural house symbol alone
 */
export function Logo({
  size = 'md',
  variant = 'full',
  showDescriptor = false,
  className = '',
}) {
  if (variant === 'symbol') {
    const dim =
      size === 'sm' ? 'h-9 w-9' :
      size === 'lg' ? 'h-14 w-14' :
      size === 'hero' ? 'h-20 w-20' :
      'h-11 w-11'
    return (
      <div className={clsx('inline-flex items-center justify-center shrink-0', className)}>
        <img
          src="/assets/branding/shilpi-symbol.png"
          alt="SHILPI Architectural Symbol"
          className={clsx(dim, 'object-contain select-none')}
          draggable={false}
        />
      </div>
    )
  }

  const heightCls =
    size === 'sm' ? 'h-10' :
    size === 'lg' ? 'h-16 sm:h-20' :
    size === 'hero' ? 'h-20 sm:h-24' :
    'h-12'

  return (
    <div className={clsx('inline-flex flex-col items-start', className)}>
      <img
        src="/assets/branding/shilpi-logo-full.png"
        alt="SHILPI — शिल्पी · EVERY CHANGE, ON RECORD"
        className={clsx(heightCls, 'w-auto max-w-full object-contain object-left select-none')}
        draggable={false}
      />
      {showDescriptor && (
        <span className="mt-2 inline-block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-[#816D60]">
          AI-Powered Construction Change Intelligence &amp; Approval Platform.
        </span>
      )}
    </div>
  )
}
