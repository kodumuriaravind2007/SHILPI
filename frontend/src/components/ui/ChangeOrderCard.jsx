import { formatINR, formatDateTime } from '../../utils/api'
import { StatusBadge, ClearanceBadge } from '../StatusBadge'
import { Home, Paintbrush, Clock, ChevronRight, Package } from 'lucide-react'

export function ChangeOrderCard({ change, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left studio-card p-4 transition-colors duration-150 hover:border-forest-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 group"
    >
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-[11px] font-bold text-slateMuted tabular-nums">
              #CO-{change.id}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#F5F5F0] border border-[#E3E5DF] text-[11px] font-bold text-charcoal tabular-nums">
              v{change.version}
            </span>
            {change.linked_materials_order_number && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-brass-50 border border-brass-200 text-brass-700 text-[11px] font-semibold">
                <Package size={10} /> {change.linked_materials_order_number}
              </span>
            )}
          </div>
          <h4 className="font-display font-bold text-base text-charcoal capitalize leading-snug">
            {change.item}
            <span className="ml-1.5 text-xs font-semibold text-slateMuted tabular-nums">×{change.quantity}</span>
          </h4>
        </div>
        <StatusBadge
          status={change.status}
          requestedByRole={change.requested_by_role}
          totalPrice={change.total_price}
        />
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slateMuted mb-3">
        <span className="inline-flex items-center gap-1 capitalize">
          <Home size={12} /> {change.room}
        </span>
        {change.finish && (
          <span className="inline-flex items-center gap-1 capitalize truncate max-w-[200px]">
            <Paintbrush size={12} /> {change.finish}
          </span>
        )}
        {change.updated_at && (
          <span className="inline-flex items-center gap-1">
            <Clock size={12} /> {formatDateTime(change.updated_at)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between pt-2.5 border-t border-[#E3E5DF]">
        <span className="text-lg font-extrabold font-display text-charcoal tabular-nums">
          {change.total_price > 0 ? formatINR(change.total_price) : 'Quote pending'}
        </span>
        <div className="flex items-center gap-1.5">
          <ClearanceBadge change={change} />
          <ChevronRight size={15} className="text-slateMuted group-hover:text-forest-500 transition-colors" />
        </div>
      </div>
    </button>
  )
}
