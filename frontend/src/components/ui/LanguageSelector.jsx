import clsx from 'clsx'

export const LANGUAGES = [
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'hi', short: 'हिं', label: 'हिंदी' },
  { code: 'te', short: 'తె', label: 'తెలుగు' },
  { code: 'ta', short: 'த', label: 'தமிழ்' },
]

export function LanguageSelector({ value = 'en', onChange, compact = false }) {
  return (
    <div
      role="group"
      aria-label="Language selection"
      className="inline-flex items-center gap-0.5 bg-[#F5F5F0] p-1 rounded-lg border border-[#E3E5DF]"
    >
      {LANGUAGES.map(l => {
        const active = value === l.code
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => onChange?.(l.code)}
            title={l.label}
            className={clsx(
              'px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap min-h-[34px]',
              active
                ? 'bg-forest-500 text-white shadow-sm'
                : 'text-slateMuted hover:text-charcoal hover:bg-white/60'
            )}
          >
            {compact ? l.short : `${l.short} · ${l.label}`}
          </button>
        )
      })}
    </div>
  )
}
