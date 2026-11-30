import { CheckCircle, Edit3, Send, PlayCircle, ShieldAlert, XCircle, Camera } from 'lucide-react'
import { formatINR, formatDateTime } from '../../utils/api'

export function VersionTimeline({ change, history = [], approvals = [] }) {
  const events = []

  if (change?.created_at) {
    events.push({
      id: 'created',
      ts: change.created_at,
      icon: Edit3,
      tone: 'neutral',
      title: `Created (v1)`,
      detail: `${change.quantity}× ${change.item} in ${change.room}${change.total_price > 0 ? ` · ${formatINR(change.total_price)}` : ''}`,
    })
  }

  for (const h of history) {
    const isPrice = h.field_name === 'total_price'
    const isStatus = h.field_name === 'status'
    const isStart = h.field_name === 'work_started'
    const isSent = h.field_name === 'sent_for_approval'
    const isApproval = h.field_name === 'approval'
    const isEvidence = h.field_name === 'evidence_added'

    if (isApproval || isStart) continue // rendered cleanly from approvals & work_started_at

    if (isSent) {
      events.push({
        id: `h-${h.id}`,
        ts: h.created_at,
        icon: Send,
        tone: 'amber',
        title: `Supervisor confirmed & sent to homeowner`,
        detail: `${h.new_value || ''} · by ${h.changed_by || 'Supervisor'}`,
      })
    } else if (isStatus && h.new_value === 'reapproval_needed') {
      events.push({
        id: `h-${h.id}`,
        ts: h.created_at,
        icon: ShieldAlert,
        tone: 'orange',
        title: `Previous approval withdrawn`,
        detail: `Status changed from ${h.old_value} → reapproval_needed`,
      })
    } else if (isEvidence) {
      events.push({
        id: `h-${h.id}`,
        ts: h.created_at,
        icon: Camera,
        tone: 'neutral',
        title: `Site evidence attached`,
        detail: `${h.new_value} · by ${h.changed_by || 'User'}`,
      })
    } else {
      const oldTxt = isPrice && h.old_value != null ? formatINR(h.old_value) : (h.old_value || '—')
      const newTxt = isPrice && h.new_value != null ? formatINR(h.new_value) : (h.new_value || '—')
      events.push({
        id: `h-${h.id}`,
        ts: h.created_at,
        icon: Edit3,
        tone: 'brass',
        title: `${h.field_name.replace('_', ' ')} revised`,
        detail: `${oldTxt} → ${newTxt} · by ${h.changed_by || 'Supervisor'}`,
      })
    }
  }

  for (const a of approvals) {
    const approved = a.action === 'approved'
    events.push({
      id: `a-${a.id}`,
      ts: a.server_timestamp,
      icon: approved ? CheckCircle : XCircle,
      tone: approved ? 'emerald' : 'red',
      title: `Homeowner ${a.action} v${a.version_at_decision} (${formatINR(a.total_price_at_decision)})`,
      detail: `${a.approver || 'Homeowner'}${a.voice_transcript ? ` · "${a.voice_transcript}"` : ''}`,
    })
  }

  if (change?.work_started_at) {
    events.push({
      id: 'started',
      ts: change.work_started_at,
      icon: PlayCircle,
      tone: change.work_started_had_approval ? 'emerald' : 'red',
      title: change.work_started_had_approval
        ? 'Work started with prior approval'
        : 'Work started WITHOUT prior approval',
      detail: change.work_started_had_approval
        ? `Cleared on v${change.approved_version || change.version}`
        : 'Override recorded permanently on site log',
    })
  }

  events.sort((a, b) => new Date(a.ts) - new Date(b.ts))

  const dotCls = {
    neutral: 'bg-[#F3E3C3] text-[#49372B] border-[#E8D8BD]',
    brass: 'bg-[#FDF8EB] text-[#9A6210] border-[#F0D496]',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    orange: 'bg-orange-50 text-orange-800 border-orange-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    red: 'bg-red-50 text-red-700 border-red-200',
  }

  if (!events.length) return null

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-bold uppercase tracking-wide text-[#816D60]">
        Version & Audit Timeline
      </h4>
      <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-[#E8D8BD]">
        {events.map((ev) => {
          const Icon = ev.icon
          return (
            <div key={ev.id} className="relative">
              <span className={`absolute -left-6 top-0.5 w-6 h-6 rounded-full border flex items-center justify-center ${dotCls[ev.tone] || dotCls.neutral}`}>
                <Icon size={12} />
              </span>
              <p className="text-xs font-bold text-[#49372B] capitalize leading-snug">{ev.title}</p>
              {ev.detail && <p className="text-xs text-[#816D60] mt-0.5 leading-snug">{ev.detail}</p>}
              <p className="text-[11px] text-[#816D60] mt-0.5 tabular-nums">{formatDateTime(ev.ts)}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
