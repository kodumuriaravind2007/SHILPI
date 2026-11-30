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
      className="inline-flex items-center gap-0.5 bg-[#FBF3E4] p-1 rounded-lg border border-[#E8D8BD]"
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
                ? 'bg-[#6B1D2A] text-[#FFF8EA] shadow-sm'
                : 'text-[#816D60] hover:text-[#49372B] hover:bg-[#F3E3C3]/60'
            )}
          >
            {compact ? l.short : `${l.short} · ${l.label}`}
          </button>
        )
      })}
    </div>
  )
}
