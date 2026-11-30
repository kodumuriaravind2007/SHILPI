import clsx from 'clsx'
import { ShieldCheck, ShieldAlert, Clock, XCircle, RefreshCw, FileEdit, WifiOff, Send, PlayCircle } from 'lucide-react'

const STATUS_CONFIG = {
  draft: { label: 'Draft', cls: 'badge-draft', icon: FileEdit },
  requested: { label: 'Quote Requested', cls: 'badge-requested', icon: Send },
  awaiting_approval: { label: 'Awaiting Approval', cls: 'badge-awaiting', icon: Clock },
  approved: { label: 'Approved', cls: 'badge-approved', icon: ShieldCheck },
  reapproval_needed: { label: 'Re-approval Needed', cls: 'badge-reapproval', icon: RefreshCw },
  rejected: { label: 'Rejected', cls: 'badge-rejected', icon: XCircle },
  queued: { label: 'Queued Offline', cls: 'badge-queued', icon: WifiOff },
}

export function StatusBadge({ status, requestedByRole, totalPrice, className }) {
  const effectiveStatus =
    status === 'draft' && requestedByRole === 'homeowner' && (!totalPrice || totalPrice === 0)
      ? 'requested'
      : status
  const cfg = STATUS_CONFIG[effectiveStatus] || { label: effectiveStatus, cls: 'badge-draft', icon: Clock }
  const Icon = cfg.icon
  return (
    <span className={clsx(
      'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap',
      cfg.cls, className
    )}>
      <Icon size={12} className="shrink-0" />
      <span>{cfg.label}</span>
    </span>
  )
}

export function getClearanceMeta(change) {
  const isStarted = Boolean(change?.work_started_at)
  if (isStarted && change?.work_started_had_approval === true) {
    return {
      key: 'started_approved',
      label: 'Work started with approval',
      detail: 'Homeowner approved this exact scope & price before work began.',
      tone: 'emerald',
      icon: PlayCircle,
    }
  }
  if (isStarted && change?.work_started_had_approval === false) {
    return {
      key: 'started_unapproved',
      label: 'Work started without approval',
      detail: 'Site work began before homeowner authorization was recorded.',
      tone: 'red',
      icon: ShieldAlert,
    }
  }
  if (change?.status === 'approved') {
    return {
      key: 'approved_cleared',
      label: 'Approved and cleared',
      detail: 'Cleared for work to begin at the approved price.',
      tone: 'emerald',
      icon: ShieldCheck,
    }
  }
  if (change?.status === 'reapproval_needed') {
    return {
      key: 'clearance_withdrawn',
      label: 'Clearance withdrawn',
      detail: 'Previous approval was withdrawn due to a scope or price change.',
      tone: 'orange',
      icon: RefreshCw,
    }
  }
  if (change?.status === 'rejected') {
    return {
      key: 'rejected',
      label: 'Rejected — not cleared',
      detail: 'Homeowner rejected this request. Do not proceed.',
      tone: 'red',
      icon: XCircle,
    }
  }
  return {
    key: 'awaiting',
    label: 'Awaiting homeowner approval',
    detail: 'Not cleared to start until homeowner confirms this exact version.',
    tone: 'amber',
    icon: Clock,
  }
}

export function ClearanceBadge({ change }) {
  const meta = getClearanceMeta(change)
  const Icon = meta.icon
  const colorMap = {
    emerald: 'text-emerald-700',
    red: 'text-red-700',
    orange: 'text-orange-700',
    amber: 'text-amber-700',
  }
  return (
    <span className={clsx('inline-flex items-center gap-1 text-xs font-semibold', colorMap[meta.tone])}>
      <Icon size={13} className="shrink-0" />
      <span>{meta.label}</span>
    </span>
  )
}

export function ClearancePanel({ change }) {
  const meta = getClearanceMeta(change)
  const Icon = meta.icon
  const boxMap = {
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    red: 'bg-red-50 border-red-200 text-red-900',
    orange: 'bg-orange-50 border-orange-200 text-orange-900',
    amber: 'bg-amber-50 border-amber-200 text-amber-900',
  }
  return (
    <div className={clsx('rounded-lg border p-3.5 flex items-start gap-3', boxMap[meta.tone])}>
      <Icon size={18} className="shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide">Work Clearance Status</p>
        <p className="text-sm font-bold mt-0.5">{meta.label}</p>
        <p className="text-xs opacity-90 mt-0.5 leading-snug">{meta.detail}</p>
      </div>
    </div>
  )
}
