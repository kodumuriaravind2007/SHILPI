import { formatINR, formatDateTime } from '../../utils/api'
import { StatusBadge, ClearanceBadge } from '../StatusBadge'
import { Home, Paintbrush, Clock, ChevronRight, Package } from 'lucide-react'

export function ChangeOrderCard({ change, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left studio-card p-4 transition-all duration-150 hover:border-[#6B1D2A] hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D2A] group"
    >
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-[11px] font-bold text-[#816D60] tabular-nums">
              #CO-{change.id}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#F3E3C3] border border-[#E8D8BD] text-[11px] font-bold text-[#49372B] tabular-nums">
              v{change.version}
            </span>
            {change.linked_materials_order_number && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FDF8EB] border border-[#F0D496] text-[#76490A] text-[11px] font-semibold">
                <Package size={10} className="text-[#C07D18]" /> {change.linked_materials_order_number}
              </span>
            )}
          </div>
          <h4 className="font-display font-bold text-base text-[#49372B] capitalize leading-snug">
            {change.item}
            <span className="ml-1.5 text-xs font-semibold text-[#816D60] tabular-nums">×{change.quantity}</span>
          </h4>
        </div>
        <StatusBadge
          status={change.status}
          requestedByRole={change.requested_by_role}
          totalPrice={change.total_price}
        />
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#816D60] mb-3">
        <span className="inline-flex items-center gap-1 capitalize">
          <Home size={12} className="text-[#6B1D2A]" /> {change.room}
        </span>
        {change.finish && (
          <span className="inline-flex items-center gap-1 capitalize truncate max-w-[200px]">
            <Paintbrush size={12} className="text-[#C07D18]" /> {change.finish}
          </span>
        )}
        {change.updated_at && (
          <span className="inline-flex items-center gap-1">
            <Clock size={12} /> {formatDateTime(change.updated_at)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between pt-2.5 border-t border-[#E8D8BD]">
        <span className="text-lg font-extrabold font-display text-[#49372B] tabular-nums">
          {change.total_price > 0 ? formatINR(change.total_price) : 'Quote pending'}
        </span>
        <div className="flex items-center gap-1.5">
          <ClearanceBadge change={change} />
          <ChevronRight size={15} className="text-[#816D60] group-hover:text-[#6B1D2A] group-hover:translate-x-0.5 transition-all" />
        </div>
      </div>
    </button>
  )
}
