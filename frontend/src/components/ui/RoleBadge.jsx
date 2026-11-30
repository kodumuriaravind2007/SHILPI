import { HardHat, Home, BarChart3 } from 'lucide-react'
import clsx from 'clsx'

const ROLE_META = {
  supervisor: {
    label: 'Site Supervisor',
    short: 'Supervisor',
    icon: HardHat,
    cls: 'bg-[#F3E3C3]/70 text-[#76490A] border-[#E8D8BD]',
  },
  homeowner: {
    label: 'Homeowner',
    short: 'Homeowner',
    icon: Home,
    cls: 'bg-[#FDF3F4] text-[#6B1D2A] border-[#F2C5CC]',
  },
  studio_owner: {
    label: 'Studio Owner',
    short: 'Studio Owner',
    icon: BarChart3,
    cls: 'bg-[#CED6CA]/45 text-[#49372B] border-[#E8D8BD]',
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
