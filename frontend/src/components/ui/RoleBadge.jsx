import { HardHat, Home, BarChart3 } from 'lucide-react'
import clsx from 'clsx'

const ROLE_META = {
  supervisor: {
    label: 'Site Supervisor',
    short: 'Supervisor',
    icon: HardHat,
    cls: 'bg-[#FAF5EE] text-[#7D5A34] border-[#E5CCB0]',
  },
  homeowner: {
    label: 'Homeowner',
    short: 'Homeowner',
    icon: Home,
    cls: 'bg-forest-50 text-forest-700 border-forest-200',
  },
  studio_owner: {
    label: 'Studio Owner',
    short: 'Studio Owner',
    icon: BarChart3,
    cls: 'bg-neutral-100 text-charcoal border-[#E3E5DF]',
  },
}

export function RoleBadge({ role, compact = false, className = '' }) {
  const meta = ROLE_META[role] || ROLE_META.homeowner
  const Icon = meta.icon
  return (
    <span className={clsx(
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold',
      meta.cls,
      className
    )}>
      <Icon size={13} className="shrink-0" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  )
}
