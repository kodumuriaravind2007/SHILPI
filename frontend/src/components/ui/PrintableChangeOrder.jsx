import { Printer, X } from 'lucide-react'
import { Logo } from './Logo'
import { formatINR, formatDateTime } from '../../utils/api'
import { getClearanceMeta } from '../StatusBadge'

export function PrintableChangeOrder({ isOpen, change, history = [], approvals = [], siteName, onClose }) {
  if (!isOpen || !change) return null
  const clearance = getClearanceMeta(change)

  return (
    <div className="fixed inset-0 z-50 bg-white overflow-y-auto">
      {/* Screen-only toolbar */}
      <div className="no-print sticky top-0 z-10 bg-[#F5F5F0] border-b border-[#E3E5DF] px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slateMuted">
          Print Preview — Digital Approval Record
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-forest-500 hover:bg-forest-600 text-white text-xs font-bold"
          >
            <Printer size={14} /> Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E3E5DF] text-charcoal text-xs font-semibold"
          >
            <X size={14} /> Close
          </button>
        </div>
      </div>

      {/* Printable document body */}
      <div className="max-w-3xl mx-auto p-6 sm:p-10 space-y-6 text-charcoal">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-forest-500">
          <Logo size="md" showTagline />
          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-wide text-slateMuted">Digital Change Order Record</p>
            <p className="text-xl font-extrabold font-display tabular-nums">
              #CO-{change.id} · Version {change.version}
            </p>
            <p className="text-xs text-slateMuted mt-0.5">
              Generated {formatDateTime(new Date().toISOString())}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#FAF9F6] border border-[#E3E5DF] rounded-lg p-4 text-xs">
          <div>
            <span className="text-slateMuted block">Project / Site</span>
            <span className="font-bold text-charcoal">{siteName || change.site_name || 'Authorized Site'}</span>
          </div>
          <div>
            <span className="text-slateMuted block">Supervisor</span>
            <span className="font-bold text-charcoal">{change.supervisor_name || 'Site Supervisor'}</span>
          </div>
          <div>
            <span className="text-slateMuted block">Homeowner</span>
            <span className="font-bold text-charcoal">{change.homeowner_name || 'Homeowner'}</span>
          </div>
          <div>
            <span className="text-slateMuted block">Work Clearance</span>
            <span className="font-bold text-charcoal">{clearance.label}</span>
          </div>
        </div>

        <div className="border border-[#E3E5DF] rounded-lg overflow-hidden">
          <div className="bg-[#F5F5F0] px-4 py-2.5 border-b border-[#E3E5DF] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide">Scope & Quoted Amount</span>
            <span className="text-xs font-semibold text-slateMuted">Status: {change.status}</span>
          </div>
          <div className="p-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs text-slateMuted block">Work Item</span>
              <span className="font-bold capitalize">{change.item}</span>
            </div>
            <div>
              <span className="text-xs text-slateMuted block">Quantity</span>
              <span className="font-bold tabular-nums">×{change.quantity}</span>
            </div>
            <div>
              <span className="text-xs text-slateMuted block">Room</span>
              <span className="font-bold capitalize">{change.room}</span>
            </div>
            <div>
              <span className="text-xs text-slateMuted block">Finish / Notes</span>
              <span className="font-bold capitalize">{change.finish || 'Standard'}</span>
            </div>
            {change.description && (
              <div className="col-span-2">
                <span className="text-xs text-slateMuted block">Description</span>
                <span className="text-xs text-charcoal">{change.description}</span>
              </div>
            )}
            <div className="col-span-2 pt-3 border-t border-[#E3E5DF] flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slateMuted">Current Version Quoted Price (v{change.version})</span>
              <span className="text-2xl font-extrabold font-display tabular-nums">
                {change.total_price > 0 ? formatINR(change.total_price) : 'Unpriced'}
              </span>
            </div>
          </div>
        </div>

        <div className="border border-[#E3E5DF] rounded-lg p-4 space-y-2 text-xs">
          <p className="font-bold uppercase tracking-wide text-slateMuted">Work Commencement Record</p>
          {change.work_started_at ? (
            <p>
              Work started on <strong>{formatDateTime(change.work_started_at)}</strong> —{' '}
              <strong>
                {change.work_started_had_approval
                  ? 'Approved by homeowner before work commenced.'
                  : 'Started WITHOUT prior homeowner approval.'}
              </strong>
            </p>
          ) : (
            <p className="text-slateMuted">Work has not been marked as started.</p>
          )}
        </div>

        <div className="border border-[#E3E5DF] rounded-lg p-4 space-y-2 text-xs">
          <p className="font-bold uppercase tracking-wide text-slateMuted">Homeowner Decision Records ({approvals.length})</p>
          {approvals.length === 0 ? (
            <p className="text-slateMuted">No homeowner approval or rejection decisions recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {approvals.map(a => (
                <div key={a.id} className="border border-[#E3E5DF] rounded p-2.5 bg-[#FAF9F6]">
                  <div className="flex justify-between font-bold">
                    <span className="capitalize">{a.approver} {a.action} v{a.version_at_decision}</span>
                    <span className="tabular-nums">{formatINR(a.total_price_at_decision)}</span>
                  </div>
                  <p className="text-slateMuted mt-0.5">
                    Server Timestamp: {formatDateTime(a.server_timestamp)} · Method: {a.approval_method || 'authenticated_account'}
                  </p>
                  {a.voice_transcript && <p className="italic mt-1">Spoken evidence: "{a.voice_transcript}"</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {history.length > 0 && (
          <div className="border border-[#E3E5DF] rounded-lg p-4 space-y-1.5 text-xs">
            <p className="font-bold uppercase tracking-wide text-slateMuted mb-2">Audit Events ({history.length})</p>
            {history.map(h => (
              <div key={h.id} className="flex justify-between gap-2 border-b border-[#E3E5DF] last:border-b-0 py-1">
                <span>
                  <strong>{h.changed_by}</strong> · {h.field_name}: {h.old_value || '—'} → {h.new_value || '—'}
                </span>
                <span className="text-slateMuted shrink-0 tabular-nums">{formatDateTime(h.created_at)}</span>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] text-slateMuted border-t border-[#E3E5DF] pt-4 leading-relaxed">
          Notice: This document is a digital approval and audit record exported from SHILPI for studio and homeowner transparency. It is not a legally certified digital signature or notarized construction contract.
        </p>
      </div>
    </div>
  )
}
