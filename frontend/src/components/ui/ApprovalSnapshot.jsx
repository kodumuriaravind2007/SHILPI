import { ShieldCheck, XCircle, Mic, UserCheck } from 'lucide-react'
import { formatINR, formatDateTime } from '../../utils/api'

/**
 * Displays the exact immutable snapshot frozen inside ApprovalRecord.snapshot at decision time.
 * Never pulls from mutable current ChangeOrder fields so historical approvals stay accurate.
 */
export function ApprovalSnapshot({ approval }) {
  if (!approval) return null
  const snap = approval.snapshot || {}
  const isApproved = approval.action === 'approved'
  const hasVoiceEvidence = Boolean(approval.voice_transcript || approval.audio_proof_base64)

  return (
    <div className="rounded-xl border border-[#E8D8BD] bg-[#FBF3E4] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {isApproved ? (
            <ShieldCheck size={16} className="text-emerald-700 shrink-0" />
          ) : (
            <XCircle size={16} className="text-red-700 shrink-0" />
          )}
          <div>
            <p className="text-xs font-bold text-[#49372B] uppercase tracking-wide">
              Frozen {isApproved ? 'Approval' : 'Rejection'} Snapshot · v{approval.version_at_decision}
            </p>
            <p className="text-[11px] text-[#816D60]">
              Decided by {snap.approver_name || approval.approver || 'Homeowner'} · {formatDateTime(approval.server_timestamp)}
            </p>
          </div>
        </div>
        <span className="text-base font-extrabold font-display text-[#49372B] tabular-nums">
          {formatINR(snap.total_price ?? approval.total_price_at_decision)}
        </span>
      </div>

      {Object.keys(snap).length > 0 && (
        <div className="grid grid-cols-2 gap-2 text-xs bg-[#FFF8EA] border border-[#E8D8BD] rounded-lg p-3">
          <div>
            <span className="text-[#816D60] block text-[11px]">Item</span>
            <span className="font-semibold text-[#49372B] capitalize">{snap.item || '—'}</span>
          </div>
          <div>
            <span className="text-[#816D60] block text-[11px]">Quantity</span>
            <span className="font-semibold text-[#49372B] tabular-nums">×{snap.quantity ?? '—'}</span>
          </div>
          <div>
            <span className="text-[#816D60] block text-[11px]">Room</span>
            <span className="font-semibold text-[#49372B] capitalize">{snap.room || '—'}</span>
          </div>
          <div>
            <span className="text-[#816D60] block text-[11px]">Finish</span>
            <span className="font-semibold text-[#49372B] capitalize">{snap.finish || 'Standard'}</span>
          </div>
          {snap.specs && typeof snap.specs === 'object' && (
            <div className="col-span-2 pt-1.5 border-t border-[#E8D8BD] text-[11px] text-[#816D60] space-y-0.5">
              {snap.specs.shape && <p><strong className="text-[#49372B]">Shape:</strong> {snap.specs.shape}</p>}
              {snap.specs.wood_type && <p><strong className="text-[#49372B]">Wood:</strong> {snap.specs.wood_type}</p>}
              {snap.specs.coating && <p><strong className="text-[#49372B]">Coating:</strong> {snap.specs.coating}</p>}
              {snap.specs.metal_type && <p><strong className="text-[#49372B]">Metal:</strong> {snap.specs.metal_type}</p>}
              {snap.specs.materials_order_number && (
                <p><strong className="text-[#49372B]">Linked Materials Order:</strong> {snap.specs.materials_order_number}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Honest authorization & evidence breakdown (strictly from server fields) */}
      <div className="text-[11px] text-[#816D60] bg-[#FFF8EA] border border-[#E8D8BD] rounded-lg p-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-[#49372B]">
          <UserCheck size={13} className="text-[#6B1D2A]" />
          <span>Primary Authorization: Authenticated Homeowner Account</span>
        </div>

        {hasVoiceEvidence ? (
          <div className="space-y-1.5 pt-1 border-t border-[#E8D8BD]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 font-semibold text-[#49372B]">
                <Mic size={12} className="text-[#C07D18]" /> Optional Recorded Voice Evidence
              </span>
              {approval.voice_match_score != null && (
                <span className="px-2 py-0.5 rounded bg-[#F3E3C3] border border-[#E8D8BD] text-[10px] font-semibold text-[#49372B]">
                  Acoustic Similarity: {Math.round(approval.voice_match_score * 100)}% (demo indicator)
                </span>
              )}
            </div>
            {approval.voice_transcript && (
              <p className="italic text-[#49372B]">"{approval.voice_transcript}"</p>
            )}
            {approval.audio_proof_base64 && (
              <audio controls src={approval.audio_proof_base64} className="w-full h-8" />
            )}
          </div>
        ) : (
          <p className="text-[11px] text-[#816D60]">
            Voice recording was skipped or not attached; decision authorized by authenticated homeowner session.
          </p>
        )}
      </div>
    </div>
  )
}
