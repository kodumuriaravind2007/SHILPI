import { useState, useCallback, useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import {
  Play, Edit3, Check, RefreshCw, ShieldAlert, Volume2, CloudUpload,
  Trash2, XCircle, CheckCircle, Mic, FileText, PlusCircle, ListChecks,
  WifiOff, ClipboardList, Package, Lock, Printer, Search, ArrowRight
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { useDraftStore } from '../store/draftStore'
import { useWebSocket } from '../hooks/useWebSocket'
import { useVoice } from '../hooks/useVoice'
import VoiceCapture from '../components/VoiceCapture'
import { AppShell } from '../components/ui/AppShell'
import { OfflineIndicator } from '../components/ui/OfflineIndicator'
import { ChangeOrderCard } from '../components/ui/ChangeOrderCard'
import { StatusBadge, ClearancePanel } from '../components/StatusBadge'
import { DetailDrawer } from '../components/ui/DetailDrawer'
import { ApprovalSnapshot } from '../components/ui/ApprovalSnapshot'
import { VersionTimeline } from '../components/ui/VersionTimeline'
import { PrintableChangeOrder } from '../components/ui/PrintableChangeOrder'
import { EvidencePanel } from '../components/ui/EvidencePanel'
import { ConfirmationModal } from '../components/ui/ConfirmationModal'
import { OnboardingBanner } from '../components/ui/OnboardingBanner'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton'
import { NumPad, DropdownPad } from '../components/NumPad'
import { formatINR, digitByDigit, formatDateTime } from '../utils/api'
import { trackEvent } from '../utils/telemetry'
import { SUPERVISOR_I18N } from '../utils/i18n'
import api from '../utils/api'

const ROOMS = ['guest bedroom', 'master bedroom', 'living room', 'kitchen', 'bathroom', 'dining room', 'balcony', 'study room', 'kids room', 'pooja room']
const ITEMS = ['drawers', 'almirah', 'cupboard', 'wardrobe', 'shelves', 'tiles', 'lights', 'ceiling fans', 'switches', 'door', 'window', 'flooring', 'wall paint', 'false ceiling', 'bathroom fitting', 'kitchen cabinet', 'curtain rod']
const FINISHES = ['same finish', 'matte', 'glossy', 'wooden', 'white', 'laminate', 'veneer', 'natural wood']

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'awaiting_approval', label: 'Awaiting Approval' },
  { id: 'approved', label: 'Approved' },
  { id: 'reapproval_needed', label: 'Re-approval Needed' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'started', label: 'Started' },
]

export default function SupervisorPage() {
  const { user, preferredLanguage, logout, setLanguage, completeOnboarding } = useAuthStore()
  const {
    activeDraft, offlineQueue, hydrate, removeFromQueue, cancelQueuedSend,
    updateQueueItem, lastSyncAt, markSyncedTimestamp, clearActiveDraft
  } = useDraftStore()
  const lang = user?.language || preferredLanguage || 'en'
  const T = SUPERVISOR_I18N[lang] || SUPERVISOR_I18N.en

  const [activeNav, setActiveNav] = useState('workspace')
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const syncingLockRef = useRef(false)
  const [loadedDraft, setLoadedDraft] = useState(null)
  const [followUpParent, setFollowUpParent] = useState(null)
  const [showGuide, setShowGuide] = useState(() => Boolean(user && !user.onboarding_completed))

  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedChange, setSelectedChange] = useState(null)
  const [detailHistory, setDetailHistory] = useState([])
  const [detailApprovals, setDetailApprovals] = useState([])
  const [editFieldTarget, setEditFieldTarget] = useState(null)
  const [showWorkWarning, setShowWorkWarning] = useState(false)
  const [startingWork, setStartingWork] = useState(false)
  const [sendingRevision, setSendingRevision] = useState(false)
  const [quoteAmbiguous, setQuoteAmbiguous] = useState(null)
  const [quoteManualText, setQuoteManualText] = useState('')
  const [printableOrder, setPrintableOrder] = useState(null)
  const [deleteQueueTarget, setDeleteQueueTarget] = useState(null)

  const qc = useQueryClient()
  const { speak, isSpeaking } = useVoice({ language: lang })
  const handleFieldPatchRef = useRef(null)

  const { data: sites = [] } = useQuery({
    queryKey: ['authorized-sites'],
    queryFn: () => api.get('/dashboard/sites').then(r => r.data),
  })
  const activeSite = sites.find(s => s.id === user?.site_id) || sites[0] || null
  const siteId = activeSite?.id || user?.site_id
  const siteName = activeSite?.name || user?.site_name || 'Authorized Site'

  const handleVoicePriceTranscript = useCallback(async (text) => {
    if (!text) return
    try {
      const r = await api.post('/voice/extract', { transcript: text, language: lang })
      const p = r.data?.fields?.total_price
      if (r.data?.ambiguous_price) {
        setQuoteAmbiguous(r.data.ambiguous_price)
        speak(r.data.ambiguous_price.speech_text || r.data.ambiguous_price.prompt, lang)
        return
      }
      if (p && p > 0) {
        setQuoteAmbiguous(null)
        await handleFieldPatchRef.current?.('total_price', p)
      } else {
        toast.error(`Heard "${text}" — please say an amount like "forty-five thousand" or tap digits below.`)
      }
    } catch {
      toast.error('Could not parse price from speech.')
    }
  }, [lang, speak])

  const quoteVoice = useVoice({
    language: lang,
    onTranscript: handleVoicePriceTranscript,
  })

  useEffect(() => {
    hydrate()
  }, [hydrate])

  const syncOfflineQueue = useCallback(async (targetId = null) => {
    if (syncingLockRef.current || !navigator.onLine) return
    const queue = useDraftStore.getState().offlineQueue
    const targets = targetId ? queue.filter(q => q.client_request_id === targetId) : queue
    if (!targets.length) return

    syncingLockRef.current = true
    setSyncing(true)
    let sentCount = 0

    for (const item of targets) {
      if (!item.confirmed) continue
      await updateQueueItem(item.client_request_id, {
        syncStatus: 'syncing',
        lastError: null,
        lastAttemptAt: new Date().toISOString(),
      })

      let serverOrderId = item.serverChangeId || null
      let serverVersion = 1
      try {
        if (!serverOrderId) {
          const cr = await api.post('/changes/', {
            item: item.item,
            quantity: item.quantity,
            room: item.room,
            finish: item.finish,
            total_price: item.total_price,
            description: item.description || null,
            specs: item.specs || null,
            voice_transcript: item.voice_transcript,
            confirmed_text: item.confirmed_text,
            client_request_id: item.client_request_id,
            parent_change_order_id: item.parent_change_order_id || null,
          })
          serverOrderId = cr.data.id
          serverVersion = cr.data.version
          await updateQueueItem(item.client_request_id, {
            serverChangeId: serverOrderId,
            syncStatus: 'partial_created',
          })
        }

        await api.post(`/changes/${serverOrderId}/send`, {
          expected_version: serverVersion,
          confirmed_text: item.confirmed_text,
        })
        await removeFromQueue(item.client_request_id)
        sentCount++
      } catch (err) {
        const msg = err.response?.data?.detail || 'Network unreachable — will retry when connected'
        await updateQueueItem(item.client_request_id, {
          syncStatus: 'failed',
          lastError: typeof msg === 'string' ? msg : JSON.stringify(msg),
          retryCount: (item.retryCount || 0) + 1,
          serverChangeId: serverOrderId,
        })
        toast.error(`Sync failed for ${item.item}: ${typeof msg === 'string' ? msg : 'Check connection'}`)
      }
    }

    syncingLockRef.current = false
    setSyncing(false)
    if (sentCount > 0) {
      markSyncedTimestamp()
      toast.success(`Synced ${sentCount} confirmed item${sentCount > 1 ? 's' : ''}!`)
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
    }
  }, [markSyncedTimestamp, qc, removeFromQueue, siteId, updateQueueItem])

  useEffect(() => {
    const on = () => { setIsOnline(true); syncOfflineQueue() }
    const off = () => setIsOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [syncOfflineQueue])

  const { data: changes = [], isLoading } = useQuery({
    queryKey: ['changes', siteId],
    queryFn: () => api.get(`/changes/site/${siteId}`).then(r => r.data),
    enabled: !!siteId,
    refetchInterval: 15000,
  })

  useWebSocket(siteId, useCallback((msg) => {
    if (['change_created', 'change_sent', 'change_updated', 'change_approved', 'change_rejected', 'work_started', 'custom_request_created', 'materials_order_placed'].includes(msg.type)) {
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
      if (msg.type === 'custom_request_created') {
        toast('New homeowner quote request received!')
      } else if (msg.type === 'materials_order_placed') {
        toast(`Homeowner placed materials order ${msg.order?.order_number || ''}`)
      }
      if (selectedChange && msg.change?.id === selectedChange.id) {
        setSelectedChange(msg.change)
      }
    }
  }, [qc, siteId, selectedChange]))

  const refreshDetailAudit = async (changeId) => {
    try {
      const [hRes, aRes] = await Promise.all([
        api.get(`/changes/${changeId}/history`),
        api.get(`/changes/${changeId}/approvals`),
      ])
      setDetailHistory(hRes.data || [])
      setDetailApprovals(aRes.data || [])
    } catch {
      setDetailHistory([])
      setDetailApprovals([])
    }
  }

  const openDetail = async (change, startAtPrice = false) => {
    setSelectedChange(change)
    setEditFieldTarget(startAtPrice ? 'total_price' : null)
    setShowWorkWarning(false)
    setQuoteAmbiguous(null)
    await refreshDetailAudit(change.id)
  }

  const handleDeclineRequest = async (change) => {
    try {
      await api.post(`/changes/${change.id}/decline-request`, {
        reason: 'Not feasible on site',
      })
      toast('Client request declined.')
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
      if (selectedChange?.id === change.id) setSelectedChange(null)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not decline request')
    }
  }

  const handleFieldPatch = async (field, newValue) => {
    if (!selectedChange) return
    try {
      const res = await api.patch(`/changes/${selectedChange.id}`, {
        expected_version: selectedChange.version,
        [field]: newValue,
      })
      const updated = res.data
      setSelectedChange(updated)
      setEditFieldTarget(null)
      setQuoteAmbiguous(null)
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
      await refreshDetailAudit(updated.id)

      if (updated.status === 'reapproval_needed' || (updated.status === 'draft' && field === 'total_price' && updated.total_price > 0)) {
        if (updated.status === 'reapproval_needed') {
          toast('Prior clearance withdrawn — confirm revision before sending to homeowner.')
        } else {
          toast.success('Price set! Verify read-back and Confirm & Send.')
        }
        const readback = await api.post('/voice/readback', {
          item: updated.item,
          quantity: updated.quantity,
          room: updated.room,
          finish: updated.finish,
          total_price: updated.total_price,
          language: lang,
          ambiguity_resolved: true,
        })
        if (readback.data.speech_text) {
          speak(readback.data.speech_text, lang)
        }
      } else if (updated.total_price > 0) {
        toast.success(`Updated to v${updated.version}! Confirm read-back to send.`)
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Update failed')
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
    }
  }
  handleFieldPatchRef.current = handleFieldPatch

  const downloadApprovalProof = (change, approval) => {
    const lines = [
      '====================================================',
      'SHILPI DIGITAL CHANGE ORDER APPROVAL RECORD',
      '====================================================',
      `Site:              ${siteName}`,
      `Order ID:          #CO-${change.id} (v${approval.version_at_decision})`,
      `Work Item:         ${change.quantity}x ${change.item}`,
      `Room:              ${change.room}`,
      `Finish:            ${change.finish || 'Standard'}`,
      `Approved Price:    ${formatINR(approval.total_price_at_decision)}`,
      `Action:            ${approval.action.toUpperCase()}`,
      `Homeowner:         ${approval.approver}`,
      `Auth Method:       ${approval.approval_method || 'authenticated_account'}`,
      ...(approval.voice_transcript ? [`Spoken Evidence:   "${approval.voice_transcript}"`] : []),
      ...(approval.voice_match_score != null ? [`Acoustic Score:    ${Math.round(approval.voice_match_score * 100)}% (demo indicator)`] : []),
      `Server Timestamp:  ${approval.server_timestamp}`,
      `Started Cleared?:  ${change.work_started_had_approval === false ? 'NO (Work started BEFORE approval)' : 'YES (Approved before work began)'}`,
      '====================================================',
      'Note: Digital approval record (not a legally certified e-signature).',
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `shilpi-record-CO-${change.id}-v${approval.version_at_decision}.txt`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const confirmAndSendRevision = async () => {
    if (!selectedChange || selectedChange.total_price <= 0) {
      toast.error('Set a valid price before sending.')
      return
    }
    setSendingRevision(true)
    try {
      const rb = await api.post('/voice/readback', {
        item: selectedChange.item,
        quantity: selectedChange.quantity,
        room: selectedChange.room,
        finish: selectedChange.finish,
        total_price: selectedChange.total_price,
        language: lang,
        ambiguity_resolved: true,
      })
      const confirmedText = rb.data.readback_text || `${selectedChange.quantity} ${selectedChange.item} in ${selectedChange.room}. Total ${formatINR(selectedChange.total_price)}`
      const res = await api.post(`/changes/${selectedChange.id}/send`, {
        expected_version: selectedChange.version,
        confirmed_text: confirmedText,
      })
      setSelectedChange(res.data)
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
      await refreshDetailAudit(res.data.id)
      trackEvent('revision_sent', { change_id: res.data.id, version: res.data.version })
      toast.success('Revision confirmed and sent to homeowner!')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not send')
    } finally {
      setSendingRevision(false)
    }
  }

  const handleStartWork = async (force = false) => {
    if (!selectedChange) return
    if (selectedChange.status !== 'approved' && !force) {
      setShowWorkWarning(true)
      return
    }
    setStartingWork(true)
    try {
      const res = await api.post(`/changes/${selectedChange.id}/start-work`, {
        expected_version: selectedChange.version,
        force,
      })
      setSelectedChange(res.data)
      setShowWorkWarning(false)
      qc.invalidateQueries({ queryKey: ['changes', siteId] })
      await refreshDetailAudit(res.data.id)
      trackEvent('work_started', { change_id: res.data.id, had_approval: res.data.work_started_had_approval })
      toast.success(force ? 'Recorded: work started WITHOUT prior approval' : 'Work started with verified clearance!')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to record work start')
    } finally {
      setStartingWork(false)
    }
  }

  const handleEditQueuedItem = async (queuedItem) => {
    const cancelled = await cancelQueuedSend(queuedItem.client_request_id)
    if (cancelled) {
      setLoadedDraft({
        client_request_id: cancelled.client_request_id,
        fields: cancelled.fields || {
          item: cancelled.item,
          quantity: cancelled.quantity,
          room: cancelled.room,
          finish: cancelled.finish,
          total_price: cancelled.total_price,
          specs: cancelled.specs,
          description: cancelled.description,
        },
        rawTranscript: cancelled.rawTranscript || cancelled.voice_transcript || '',
      })
      setActiveNav('workspace')
      toast('Pending send cancelled — edit and confirm again.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const switchLang = async (code) => {
    if (code === lang) return
    await setLanguage(code)
    toast.success(SUPERVISOR_I18N[code]?.languageUpdated || 'Language updated')
  }

  const clientRequests = changes.filter(c => c.requested_by_role === 'homeowner' && c.status === 'draft')
  const siteOrders = changes.filter(c => !(c.requested_by_role === 'homeowner' && c.status === 'draft'))
  const filteredOrders = siteOrders.filter(c => {
    if (statusFilter === 'started' && !c.work_started_at) return false
    if (statusFilter !== 'all' && statusFilter !== 'started' && c.status !== statusFilter) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      const hay = `${c.id} ${c.item} ${c.room} ${c.finish || ''} ${c.linked_materials_order_number || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const navItems = [
    { id: 'workspace', label: T.navWorkspace, shortLabel: T.navWorkspaceShort, icon: PlusCircle },
    { id: 'orders', label: T.navOrders, shortLabel: T.navOrdersShort, icon: ListChecks, badge: siteOrders.length },
    { id: 'requests', label: T.navRequests, shortLabel: T.navRequestsShort, icon: ClipboardList, badge: clientRequests.length },
    { id: 'drafts', label: T.navDrafts, shortLabel: T.navDraftsShort, icon: WifiOff, badge: offlineQueue.length },
  ]

  const isStartedLocked = Boolean(selectedChange?.work_started_at)

  return (
    <AppShell
      user={user}
      siteName={siteName}
      sites={sites}
      selectedSiteId={siteId}
      navItems={navItems}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      language={lang}
      onChangeLanguage={switchLang}
      onOpenGuide={() => setShowGuide(true)}
      onLogout={logout}
      headerRight={
        <OfflineIndicator
          isOnline={isOnline}
          pendingCount={offlineQueue.length}
          syncing={syncing}
          lastSyncAt={lastSyncAt}
          onSync={() => syncOfflineQueue()}
        />
      }
    >
      <OnboardingBanner
        role="supervisor"
        visible={showGuide}
        onDismiss={() => { setShowGuide(false); completeOnboarding(true) }}
      />

      {/* Page Heading */}
      <div className="mb-5 studio-card p-4 sm:p-5 bg-[#FFF8EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#F3E3C3] border border-[#E8D8BD] text-[10px] font-bold uppercase tracking-wider text-[#6B1D2A]">
              {siteName || 'Banjara Hills 3BHK'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
              {T.badgeActive}
            </span>
          </div>
          <h1 className="font-display font-extrabold text-2xl text-[#49372B] tracking-tight">
            {T.pageTitle}
          </h1>
          <p className="text-xs sm:text-sm text-[#816D60] mt-0.5">
            {T.pageSub} <strong className="text-[#49372B]">{user?.name || 'Site Supervisor'}</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => qc.invalidateQueries({ queryKey: ['changes', siteId] })}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B] transition-colors shrink-0"
        >
          <RefreshCw size={13} /> {T.refreshLedger}
        </button>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: New Change Order Voice Capture */}
        {(activeNav === 'workspace' || activeNav === 'drafts') && (
          <div className={clsx('space-y-5', activeNav === 'drafts' ? 'lg:col-span-5' : 'lg:col-span-5 lg:sticky lg:top-20')}>
            {activeNav === 'workspace' && (
              <section className="studio-card p-5 bg-[#FFF8EA]">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#49372B]">
                      {T.newOrderHeading}
                    </h2>
                    <p className="text-xs text-[#816D60]">{T.newOrderSub}</p>
                  </div>
                </div>
                <VoiceCapture
                  language={lang}
                  isOnline={isOnline}
                  loadedDraft={loadedDraft}
                  onClearLoadedDraft={() => setLoadedDraft(null)}
                  parentChangeOrder={followUpParent}
                  onClearParent={() => setFollowUpParent(null)}
                  onLanguageDetected={(detected) => {
                    if (detected && detected !== lang) setLanguage(detected).catch(() => {})
                  }}
                  onChangeCreated={() => qc.invalidateQueries({ queryKey: ['changes', siteId] })}
                />
              </section>
            )}

            {/* Offline Queue & Private Drafts Panel */}
            {(offlineQueue.length > 0 || activeDraft || activeNav === 'drafts') && (
              <section className="studio-card p-4 bg-[#FFF8EA] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <WifiOff size={15} className="text-[#6B1D2A]" />
                    <h2 className="text-xs font-bold uppercase tracking-wide text-[#49372B]">
                      Offline Sync & Local Drafts
                    </h2>
                  </div>
                  {offlineQueue.length > 0 && isOnline && (
                    <button
                      type="button"
                      onClick={() => syncOfflineQueue()}
                      disabled={syncing}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold disabled:opacity-50"
                    >
                      <CloudUpload size={13} /> {syncing ? 'Syncing…' : 'Sync All'}
                    </button>
                  )}
                </div>

                {/* Unconfirmed Private Draft (visually separated from confirmed queue) */}
                {activeDraft && activeDraft.fields && (activeDraft.fields.item || activeDraft.fields.room || activeDraft.fields.total_price) && (
                  <div className="bg-[#FBF3E4] border border-dashed border-[#E8D8BD] rounded-lg p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#816D60] uppercase">Unconfirmed Private Draft</span>
                      <span className="px-2 py-0.5 rounded bg-neutral-100 border border-neutral-300 text-[10px] font-bold text-neutral-700">
                        Device Only
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#49372B] capitalize">
                      {activeDraft.fields.item || 'Draft item'} · {activeDraft.fields.room || 'No room'}
                      {activeDraft.fields.total_price ? ` · ${formatINR(activeDraft.fields.total_price)}` : ''}
                    </p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveNav('workspace')}
                        className="text-xs font-semibold text-[#6B1D2A] hover:underline"
                      >
                        Resume editing
                      </button>
                      <button
                        type="button"
                        onClick={() => clearActiveDraft()}
                        className="text-xs font-semibold text-red-700 hover:underline"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}

                {/* Confirmed Queued Submissions */}
                {offlineQueue.length === 0 ? (
                  <p className="text-xs text-[#816D60]">No confirmed items waiting in the sync queue.</p>
                ) : (
                  <div className="space-y-2.5">
                    {offlineQueue.map(q => (
                      <div key={q.client_request_id} className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-bold text-sm text-[#49372B] capitalize">{q.item}</span>
                            <span className="text-xs text-[#816D60] ml-1.5">×{q.quantity} · {q.room}</span>
                            <p className="text-[11px] text-[#816D60] mt-0.5">
                              Modified {formatDateTime(q.queuedAt)}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            q.syncStatus === 'failed'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : q.syncStatus === 'partial_created'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-[#FDF3F4] text-[#6B1D2A] border border-[#E8D8BD]'
                          }`}>
                            {q.syncStatus === 'partial_created' ? 'Partial — Retry Send' : q.syncStatus || 'Queued'}
                          </span>
                        </div>

                        {q.lastError && (
                          <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                            {q.lastError}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="font-bold text-[#49372B] tabular-nums">{formatINR(q.total_price)}</span>
                          <div className="flex items-center gap-1.5">
                            {isOnline && (
                              <button
                                type="button"
                                onClick={() => syncOfflineQueue(q.client_request_id)}
                                disabled={syncing}
                                className="px-2.5 py-1.5 rounded-lg bg-[#6B1D2A] text-white text-xs font-semibold"
                              >
                                Retry
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleEditQueuedItem(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-xs font-semibold text-[#49372B]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteQueueTarget(q)}
                              aria-label="Delete queued item"
                              className="p-1.5 rounded-lg text-red-700 hover:bg-red-50"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* Right Column: Client Quote Requests + Recent Change Orders */}
        <div className={clsx('space-y-6', (activeNav === 'orders' || activeNav === 'requests') ? 'lg:col-span-12' : 'lg:col-span-7')}>
          {/* Client Build & Materials Installation Requests */}
          {(activeNav === 'workspace' || activeNav === 'requests') && (
            clientRequests.length > 0 ? (
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold text-[#9A6210] uppercase tracking-wide">
                    Incoming Client Requests ({clientRequests.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-3">
                  {clientRequests.map(req => {
                    const isInstallLink = Boolean(req.linked_materials_order_number || req.specs?.installation_only)
                    return (
                      <div key={req.id} className="studio-card border-[#F0D496] p-4 flex flex-col sm:flex-row gap-4 bg-[#FFF8EA]">
                        {req.specs?.photo_url && (
                          <img
                            src={req.specs.photo_url}
                            alt={req.item}
                            className="w-full sm:w-28 h-28 rounded-lg object-cover border border-[#E8D8BD] shrink-0 bg-[#F3E3C3]"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-[#816D60]">#CO-{req.id}</span>
                                {isInstallLink && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FDF8EB] border border-[#F0D496] text-[#9A6210] text-[11px] font-bold">
                                    <Package size={11} /> Linked to {req.linked_materials_order_number || req.specs?.materials_order_number}
                                  </span>
                                )}
                              </div>
                              <h3 className="font-display font-bold text-base text-[#49372B] capitalize mt-0.5">
                                {req.quantity}× {req.item} ({req.room})
                              </h3>
                              <p className="text-xs text-[#816D60] mt-0.5">
                                Requested by {req.homeowner_name || 'Homeowner'}
                              </p>
                            </div>
                            <StatusBadge
                              status={req.status}
                              requestedByRole={req.requested_by_role}
                              totalPrice={req.total_price}
                            />
                          </div>

                          {isInstallLink && Array.isArray(req.specs?.ordered_materials) && (
                            <div className="mt-2.5 bg-[#FDF8EB] border border-[#F0D496] rounded-lg p-3 text-xs space-y-1.5">
                              <p className="font-bold text-[#49372B]">
                                Materials Already Ordered Separately ({formatINR(req.specs.materials_total)}) — Quote Installation / Labour Only:
                              </p>
                              <ul className="space-y-0.5 text-[#816D60]">
                                {req.specs.ordered_materials.map((m, idx) => (
                                  <li key={idx}>• {m.quantity}× {m.product_name} ({m.selling_unit})</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {!isInstallLink && req.specs && (
                            <div className="mt-2.5 bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-2.5 text-xs text-[#816D60] grid grid-cols-2 gap-1">
                              {req.specs.shape && <span><strong className="text-[#49372B]">Shape:</strong> {req.specs.shape}</span>}
                              {req.specs.wood_type && <span><strong className="text-[#49372B]">Wood:</strong> {req.specs.wood_type}</span>}
                              {req.specs.coating && <span><strong className="text-[#49372B]">Coating:</strong> {req.specs.coating}</span>}
                              {req.specs.metal_type && <span><strong className="text-[#49372B]">Metal:</strong> {req.specs.metal_type}</span>}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 mt-3">
                            <button
                              type="button"
                              onClick={() => openDetail(req, true)}
                              className="px-4 py-2 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold flex items-center gap-1.5"
                            >
                              <CheckCircle size={14} /> {isInstallLink ? 'Set Installation Quote' : 'Accept & Set Price'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeclineRequest(req)}
                              className="px-4 py-2 rounded-lg bg-[#FFF8EA] hover:bg-red-50 border border-[#E8D8BD] text-red-700 text-xs font-semibold flex items-center gap-1.5"
                            >
                              <XCircle size={14} /> Decline
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ) : activeNav === 'requests' ? (
              <EmptyState
                icon={ClipboardList}
                title="No pending homeowner requests"
                description="Custom carpentry builds and materials installation quote requests from the homeowner will appear here."
              />
            ) : null
          )}

          {/* Recent Change Orders */}
          {(activeNav === 'workspace' || activeNav === 'orders') && (
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <h2 className="text-xs font-bold text-[#816D60] uppercase tracking-wide">
                  {T.ordersLedgerHeading} ({filteredOrders.length})
                </h2>
                <div className="relative w-full sm:w-56">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#816D60]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder={T.searchPlaceholder}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] text-xs text-[#49372B] placeholder:text-[#816D60]"
                  />
                </div>
              </div>

              {/* Status Filter Pills */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {STATUS_FILTERS.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      statusFilter === f.id
                        ? 'bg-[#6B1D2A] border-[#6B1D2A] text-white'
                        : 'bg-[#FFF8EA] border-[#E8D8BD] text-[#816D60] hover:text-[#49372B]'
                    }`}
                  >
                    {T.filters?.[f.id] || f.label}
                  </button>
                ))}
              </div>

              {isLoading ? (
                <LoadingSkeleton count={4} />
              ) : filteredOrders.length === 0 ? (
                <EmptyState
                  icon={ListChecks}
                  title="No matching change orders"
                  description="Tap the microphone on the left to capture a new site change order, or clear your status filter."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredOrders.map(c => (
                    <ChangeOrderCard key={c.id} change={c} onClick={() => openDetail(c, false)} />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Change Order Detail & Edit Drawer */}
      <DetailDrawer
        isOpen={Boolean(selectedChange)}
        onClose={() => setSelectedChange(null)}
        title={selectedChange ? `${selectedChange.item}` : ''}
        subtitle={selectedChange ? `#CO-${selectedChange.id} · ${selectedChange.room} · ×${selectedChange.quantity}` : ''}
        headerBadge={selectedChange && (
          <span className="px-2 py-0.5 rounded bg-[#F3E3C3] border border-[#E8D8BD] text-xs font-bold tabular-nums">
            v{selectedChange.version}
          </span>
        )}
        footer={selectedChange && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPrintableOrder(selectedChange)}
              className="px-3.5 py-2.5 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B] inline-flex items-center gap-1.5"
            >
              <Printer size={14} /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={() => setSelectedChange(null)}
              className="px-5 py-2.5 rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-bold"
            >
              Done
            </button>
          </div>
        )}
      >
        {selectedChange && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <StatusBadge
                status={selectedChange.status}
                requestedByRole={selectedChange.requested_by_role}
                totalPrice={selectedChange.total_price}
              />
              <span className="text-xs text-[#816D60]">
                Updated {formatDateTime(selectedChange.updated_at)}
              </span>
            </div>

            <ClearancePanel change={selectedChange} />

            {/* Linked Materials Separation Notice */}
            {(selectedChange.linked_materials_order_number || selectedChange.specs?.installation_only) && (
              <div className="bg-[#FDF8EB] border border-[#F0D496] rounded-lg p-3.5 text-xs space-y-1.5">
                <p className="font-bold text-[#49372B] flex items-center gap-1.5">
                  <Package size={14} className="text-[#C07D18]" />
                  Linked Materials Order: {selectedChange.linked_materials_order_number || selectedChange.specs?.materials_order_number}
                </p>
                <p className="text-[#816D60]">
                  Materials ordered separately ({formatINR(selectedChange.specs?.materials_total || selectedChange.linked_materials_total)}). Enter installation & carpentry labour cost only so the homeowner is never billed twice.
                </p>
              </div>
            )}

            {/* Started Record Immutability Lock */}
            {isStartedLocked && (
              <div className="bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-3.5 space-y-2">
                <div className="flex items-start gap-2 text-xs text-[#49372B]">
                  <Lock size={15} className="text-[#6B1D2A] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Work Already Started — Record Locked</p>
                    <p className="text-[#816D60] mt-0.5">
                      Started at {formatDateTime(selectedChange.work_started_at)}. Scope and price are immutable for audit integrity.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFollowUpParent(selectedChange)
                    setSelectedChange(null)
                    setActiveNav('workspace')
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6B1D2A] text-white text-xs font-bold"
                >
                  Create Follow-up Change Order <ArrowRight size={13} />
                </button>
              </div>
            )}

            {/* Editable Fields (blocked if started) */}
            {!isStartedLocked && !editFieldTarget && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#816D60] mb-2 flex items-center gap-1.5">
                  <Edit3 size={12} /> Tap any field to revise (increments version & requires fresh approval)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <SheetChip label="Item" value={selectedChange.item} onClick={() => setEditFieldTarget('item')} />
                  <SheetChip label="Quantity" value={`×${selectedChange.quantity}`} onClick={() => setEditFieldTarget('quantity')} />
                  <SheetChip label="Room" value={selectedChange.room} onClick={() => setEditFieldTarget('room')} />
                  <SheetChip label="Finish" value={selectedChange.finish || '—'} onClick={() => setEditFieldTarget('finish')} />
                  <SheetChip
                    label={selectedChange.specs?.installation_only ? 'Installation / Labour Quote' : 'Total Price'}
                    value={selectedChange.total_price > 0 ? formatINR(selectedChange.total_price) : 'Tap to set ₹ quote'}
                    highlight
                    full
                    onClick={() => setEditFieldTarget('total_price')}
                  />
                </div>
              </div>
            )}

            {/* Inline Field Editors */}
            {!isStartedLocked && editFieldTarget && (editFieldTarget === 'total_price' || editFieldTarget === 'quantity') && (
              <div className="space-y-3">
                {editFieldTarget === 'total_price' && (
                  <div className="bg-[#FDF8EB] border border-[#F0D496] rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#49372B]">
                        Voice Quote (e.g. "Aath hazaar" / "45000")
                      </span>
                      <button
                        type="button"
                        onClick={quoteVoice.toggleListening}
                        disabled={quoteVoice.isSpeaking}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 text-white ${
                          quoteVoice.status === 'listening' ? 'bg-red-700 mic-pulse' : 'bg-[#6B1D2A] hover:bg-[#521520]'
                        }`}
                      >
                        <Mic size={13} />
                        {quoteVoice.status === 'listening' ? 'Listening…' : 'Speak Price'}
                      </button>
                    </div>

                    {quoteVoice.interimTranscript && (
                      <p className="text-xs italic text-[#49372B]">Hearing: "{quoteVoice.interimTranscript}"</p>
                    )}

                    {quoteAmbiguous && (
                      <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-2">
                        <p className="text-xs font-bold text-amber-950">{quoteAmbiguous.prompt}</p>
                        <div className="grid grid-cols-2 gap-2">
                          {quoteAmbiguous.options.map((opt, idx) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleFieldPatch('total_price', opt)}
                              className="py-2 rounded-lg bg-[#FFF8EA] hover:bg-[#6B1D2A] border border-amber-300 text-[#49372B] hover:text-white text-sm font-extrabold tabular-nums transition-colors"
                            >
                              {quoteAmbiguous.formatted_options?.[idx] || formatINR(opt)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={quoteManualText}
                        onChange={e => setQuoteManualText(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && quoteManualText.trim()) {
                            handleVoicePriceTranscript(quoteManualText)
                            setQuoteManualText('')
                          }
                        }}
                        placeholder='Or type "aath hazaar" / "9000"'
                        className="flex-1 bg-[#FFF8EA] border border-[#E8D8BD] rounded-lg px-2.5 py-1.5 text-xs text-[#49372B]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!quoteManualText.trim()) return
                          handleVoicePriceTranscript(quoteManualText)
                          setQuoteManualText('')
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-semibold"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}

                <NumPad
                  isQuantity={editFieldTarget === 'quantity'}
                  value={selectedChange[editFieldTarget]}
                  label={editFieldTarget === 'quantity' ? 'Revise Quantity' : 'Set / Revise Total Price (₹)'}
                  onConfirm={(val) => handleFieldPatch(editFieldTarget, val)}
                  onCancel={() => { setEditFieldTarget(null); setQuoteAmbiguous(null) }}
                />
              </div>
            )}

            {!isStartedLocked && editFieldTarget && (editFieldTarget === 'item' || editFieldTarget === 'room' || editFieldTarget === 'finish') && (
              <DropdownPad
                label={`Revise ${editFieldTarget}`}
                currentValue={selectedChange[editFieldTarget]}
                options={editFieldTarget === 'item' ? ITEMS : editFieldTarget === 'room' ? ROOMS : FINISHES}
                onSelect={(val) => handleFieldPatch(editFieldTarget, val)}
                onCancel={() => setEditFieldTarget(null)}
              />
            )}

            {/* Confirm & Send Read-Back Panel */}
            {!isStartedLocked && (selectedChange.status === 'reapproval_needed' || selectedChange.status === 'draft') && selectedChange.total_price > 0 && !editFieldTarget && (
              <div className="bg-[#F3E3C3]/75 border border-[#C07D18]/45 rounded-xl p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wide text-[#6B1D2A] flex items-center gap-1.5">
                  <Volume2 size={14} /> Confirm Exact Read-Back Before Sending (v{selectedChange.version})
                </p>
                <p className="text-xs text-[#49372B] leading-relaxed">
                  {selectedChange.quantity}× {selectedChange.item} in {selectedChange.room}
                  {selectedChange.finish ? `, ${selectedChange.finish}` : ''}. Total:{' '}
                  <strong>{formatINR(selectedChange.total_price)}</strong>{' '}
                  (Price digits: {digitByDigit(selectedChange.total_price)}).
                </p>
                <button
                  type="button"
                  onClick={confirmAndSendRevision}
                  disabled={sendingRevision || isSpeaking}
                  className="tap-target w-full rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-action disabled:opacity-50"
                >
                  <Check size={17} /> {sendingRevision ? '…' : T.confirmAndSend}
                </button>
              </div>
            )}

            {/* Work Commencement Control */}
            {!selectedChange.work_started_at && !editFieldTarget && selectedChange.total_price > 0 && (
              <div>
                {showWorkWarning ? (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert size={20} className="text-red-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-red-900">Warning: Not Cleared to Start</p>
                        <p className="text-xs text-red-800 mt-1 leading-relaxed">
                          Homeowner approval has NOT been granted for v{selectedChange.version} ({formatINR(selectedChange.total_price)}). Recording work start now will permanently flag this order as started without prior approval.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowWorkWarning(false)}
                        className="tap-target rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] text-[#49372B] font-semibold text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartWork(true)}
                        disabled={startingWork}
                        className="tap-target rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold text-xs px-2"
                      >
                        {startingWork ? 'Recording…' : 'Override: Record Unapproved Start'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStartWork(false)}
                    disabled={startingWork}
                    className={`tap-target w-full rounded-lg font-bold text-sm flex items-center justify-center gap-2 ${
                      selectedChange.status === 'approved'
                        ? 'bg-[#6B1D2A] hover:bg-[#521520] text-white shadow-action'
                        : 'bg-[#FBF3E4] border border-[#E8D8BD] text-[#49372B] hover:bg-[#F3E3C3]'
                    }`}
                  >
                    <Play size={16} />
                    {selectedChange.status === 'approved' ? T.markStartedCleared : T.markStarted}
                  </button>
                )}
              </div>
            )}

            {/* Approval Snapshots */}
            {detailApprovals.map(apr => (
              <div key={apr.id} className="space-y-2">
                <ApprovalSnapshot approval={apr} />
                <button
                  type="button"
                  onClick={() => downloadApprovalProof(selectedChange, apr)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF8EA] border border-[#E8D8BD] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B]"
                >
                  <FileText size={13} /> Download Digital Record (.txt)
                </button>
              </div>
            ))}

            {/* Authenticated Site Evidence */}
            <EvidencePanel
              changeId={selectedChange.id}
              canUpload={!isStartedLocked}
              currentVersion={selectedChange.version}
            />

            {/* Vertical Version Comparison Timeline */}
            <VersionTimeline
              change={selectedChange}
              history={detailHistory}
              approvals={detailApprovals}
            />
          </div>
        )}
      </DetailDrawer>

      {/* Delete Queued Offline Item Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(deleteQueueTarget)}
        variant="danger"
        title="Remove queued submission?"
        description="This confirmed change order has not been sent to the server yet. Removing it discards it permanently from this device."
        details={deleteQueueTarget && (
          <p className="font-semibold capitalize">
            {deleteQueueTarget.quantity}× {deleteQueueTarget.item} ({deleteQueueTarget.room}) — {formatINR(deleteQueueTarget.total_price)}
          </p>
        )}
        confirmLabel="Remove from Queue"
        onCancel={() => setDeleteQueueTarget(null)}
        onConfirm={async () => {
          await removeFromQueue(deleteQueueTarget.client_request_id)
          setDeleteQueueTarget(null)
          toast('Removed from offline queue')
        }}
      />

      <PrintableChangeOrder
        isOpen={Boolean(printableOrder)}
        change={printableOrder}
        history={detailHistory}
        approvals={detailApprovals}
        siteName={siteName}
        onClose={() => setPrintableOrder(null)}
      />
    </AppShell>
  )
}

function SheetChip({ label, value, onClick, highlight = false, full = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`bg-[#FBF3E4] hover:bg-[#FDF3F4]/60 border border-[#E8D8BD] hover:border-[#C07D18] rounded-lg px-3.5 py-2.5 text-left transition-colors ${
        full ? 'col-span-2' : ''
      }`}
    >
      <span className="block text-[11px] text-[#816D60] font-semibold">{label}</span>
      <span className={`block text-sm font-bold capitalize mt-0.5 ${
        highlight ? 'text-[#6B1D2A] text-lg tabular-nums' : 'text-[#49372B]'
      }`}>
        {value}
      </span>
    </button>
  )
}
