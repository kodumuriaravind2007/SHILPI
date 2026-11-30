import { Wifi, WifiOff, RefreshCw } from 'lucide-react'
import clsx from 'clsx'

export function OfflineIndicator({ isOnline = true, pendingCount = 0, syncing = false, lastSyncAt = null, onSync }) {
  return (
    <div className="flex items-center gap-2">
      <span className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold',
        isOnline
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-amber-50 text-amber-800 border-amber-300'
      )}>
        {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
        <span>{isOnline ? 'Online' : 'Offline'}</span>
      </span>

      {pendingCount > 0 && isOnline && onSync && (
        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#6B1D2A] hover:bg-[#521520] text-[#FFF8EA] text-xs font-semibold disabled:opacity-60"
        >
          <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
          <span>{syncing ? 'Syncing…' : `Sync (${pendingCount})`}</span>
        </button>
      )}

      {lastSyncAt && (
        <span className="hidden xl:inline text-[11px] text-[#816D60]">
          Synced {new Date(lastSyncAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
    </div>
  )
}
