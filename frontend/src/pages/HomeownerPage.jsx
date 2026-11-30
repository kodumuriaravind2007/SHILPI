import { useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle, XCircle, Bell, AlertTriangle, Hammer, Mic,
  ShoppingBag, History, Package, Printer, Eye
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { useWebSocket } from '../hooks/useWebSocket'
import { AppShell } from '../components/ui/AppShell'
import { StatusBadge, ClearanceBadge, ClearancePanel } from '../components/StatusBadge'
import { DetailDrawer } from '../components/ui/DetailDrawer'
import { ApprovalSnapshot } from '../components/ui/ApprovalSnapshot'
import { VersionTimeline } from '../components/ui/VersionTimeline'
import { PrintableChangeOrder } from '../components/ui/PrintableChangeOrder'
import { EvidencePanel } from '../components/ui/EvidencePanel'
import { ConfirmationModal } from '../components/ui/ConfirmationModal'
import { OnboardingBanner } from '../components/ui/OnboardingBanner'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton'
import CarpentryConfigurator from '../components/CarpentryConfigurator'
import MaterialsShop from '../components/MaterialsShop'
import { VoiceEnrollmentModal, TwoStepApprovalModal } from '../components/VoiceVerificationModals'
import { formatINR } from '../utils/api'
import { trackEvent } from '../utils/telemetry'
import api from '../utils/api'

const LABELS = {
  en: {
    welcome: 'Welcome',
    subtitle: 'Review exact project quotes, shop materials, and approve authorized work.',
    navReview: 'Needs Review',
    navShop: 'Materials Shop',
    navRequests: 'My Requests',
    navHistory: 'Approval History',
    pending: 'Awaiting Your Approval',
    revising: 'Being Revised by Supervisor',
    approve: 'Approve',
    reject: 'Reject',
    viewDetails: 'View Details',
    site: 'Project',
    room: 'Room',
    item: 'Work Item',
    qty: 'Quantity',
    finish: 'Finish',
    total: 'Total Quoted Price',
    reapprovalMsg: 'Your previous approval no longer applies to this revised request. Waiting for supervisor confirmation.',
    emptyTitle: 'Nothing waiting for your review',
    emptySub: 'Supervisor change-order quotes will appear here. You can also shop materials or request custom carpentry.',
  },
  hi: {
    welcome: 'स्वागत है',
    subtitle: 'सटीक कोट देखें, मटेरियल खरीदें और काम की स्वीकृति दें।',
    navReview: 'स्वीकृति बाकी',
    navShop: 'मटेरियल शॉप',
    navRequests: 'मेरे अनुरोध',
    navHistory: 'स्वीकृति इतिहास',
    pending: 'आपकी स्वीकृति की प्रतीक्षा',
    revising: 'सुपरवाइज़र द्वारा अपडेट जारी',
    approve: 'स्वीकार करें',
    reject: 'अस्वीकार करें',
    viewDetails: 'विवरण देखें',
    site: 'प्रोजेक्ट',
    room: 'कमरा',
    item: 'काम',
    qty: 'मात्रा',
    finish: 'फिनिश',
    total: 'कुल कीमत',
    reapprovalMsg: 'आपकी पिछली स्वीकृति इस संशोधित अनुरोध पर लागू नहीं होती। सुपरवाइज़र पुष्टि की प्रतीक्षा है।',
    emptyTitle: 'कोई लंबित स्वीकृति नहीं',
    emptySub: 'सुपरवाइज़र द्वारा भेजे गए कोट यहाँ दिखेंगे। आप मटेरियल शॉप या कस्टम फर्नीचर देख सकते हैं।',
  },
  te: {
    welcome: 'స్వాగతం',
    subtitle: 'ఖచ్చితమైన ధరలను సమీక్షించి, మెటీరియల్స్ కొనుగోలు చేసి ఆమోదించండి.',
    navReview: 'ఆమోదం అవసరం',
    navShop: 'మెటీరియల్స్ షాప్',
    navRequests: 'నా అభ్యర్థనలు',
    navHistory: 'ఆమోద చరిత్ర',
    pending: 'మీ ఆమోదం కోసం వేచి ఉంది',
    revising: 'సూపర్‌వైజర్ మార్పు చేస్తున్నారు',
    approve: 'ఆమోదించు',
    reject: 'తిరస్కరించు',
    viewDetails: 'వివరాలు చూడండి',
    site: 'ప్రాజెక్ట్',
    room: 'గది',
    item: 'పని',
    qty: 'పరిమాణం',
    finish: 'ఫినిష్',
    total: 'మొత్తం ధర',
    reapprovalMsg: 'సవరించిన ఈ అభ్యర్థనకు మీ మునుపటి ఆమోదం వర్తించదు.',
    emptyTitle: 'పెండింగ్ ఆమోదాలు లేవు',
    emptySub: 'సూపర్‌వైజర్ పంపిన కోట్‌లు ఇక్కడ కనిపిస్తాయి.',
  },
  ta: {
    welcome: 'வணக்கம்',
    subtitle: 'மதிப்பீடுகளைப் பார்த்து, பொருட்களை வாங்கி ஒப்புதல் அளியுங்கள்.',
    navReview: 'ஒப்புதல் தேவை',
    navShop: 'பொருட்கள் கடை',
    navRequests: 'என் கோரிக்கைகள்',
    navHistory: 'ஒப்புதல் வரலாறு',
    pending: 'உங்கள் ஒப்புதலுக்காக காத்திருக்கிறது',
    revising: 'மேற்பார்வையாளர் திருத்துகிறார்',
    approve: 'அங்கீகரி',
    reject: 'நிராகரி',
    viewDetails: 'விவரங்கள்',
    site: 'திட்டம்',
    room: 'அறை',
    item: 'வேலை',
    qty: 'அளவு',
    finish: 'பினிஷ்',
    total: 'மொத்த விலை',
    reapprovalMsg: 'திருத்தப்பட்ட இந்த கோரிக்கைக்கு உங்கள் முந்தைய ஒப்புதல் பொருந்தாது.',
    emptyTitle: 'நிலுவை ஒப்புதல்கள் இல்லை',
    emptySub: 'மேற்பார்வையாளர் அனுப்பும் மதிப்பீடுகள் இங்கே தோன்றும்.',
  },
}

export default function HomeownerPage() {
  const { user, preferredLanguage, logout, setLanguage, markVoiceEnrolled, completeOnboarding } = useAuthStore()
  const lang = user?.language || preferredLanguage || 'en'
  const L = LABELS[lang] || LABELS.en

  const switchLang = async (code) => {
    await setLanguage(code)
    const msg = { en: 'Language updated to English', hi: 'भाषा हिंदी में बदली गई', te: 'భాష తెలుగులోకి మార్చబడింది', ta: 'மொழி தமிழுக்கு மாற்றப்பட்டது' }
    toast.success(msg[code] || 'Language updated')
  }

  const [activeNav, setActiveNav] = useState('needs_review')
  const [showEnrollModal, setShowEnrollModal] = useState(false)
  const [approvingTarget, setApprovingTarget] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [selectedChange, setSelectedChange] = useState(null)
  const [historyData, setHistoryData] = useState([])
  const [approvalsData, setApprovalsData] = useState([])
  const [printableOrder, setPrintableOrder] = useState(null)
  const [showGuide, setShowGuide] = useState(() => Boolean(user && !user.onboarding_completed))
  const qc = useQueryClient()

  const { data: sites = [] } = useQuery({
    queryKey: ['authorized-sites'],
    queryFn: () => api.get('/dashboard/sites').then(r => r.data),
  })
  const activeSite = sites.find(s => s.id === user?.site_id) || sites[0] || null
  const siteId = activeSite?.id || user?.site_id
  const siteName = activeSite?.name || user?.site_name || 'Authorized Site'
  const siteAddress = activeSite?.address || ''

  const { data: changes = [], isLoading } = useQuery({
    queryKey: ['hw-changes', siteId],
    queryFn: () => api.get(`/changes/site/${siteId}`).then(r => r.data),
    enabled: !!siteId,
    refetchInterval: 10000,
  })

  useWebSocket(siteId, useCallback((msg) => {
    if (['change_sent', 'change_updated', 'change_approved', 'change_rejected', 'work_started'].includes(msg.type)) {
      qc.invalidateQueries({ queryKey: ['hw-changes', siteId] })
      if (msg.type === 'change_sent') {
        toast('Supervisor sent a quote ready for your review!')
      } else if (msg.type === 'change_updated' && msg.change?.status === 'reapproval_needed') {
        toast('A request was updated — previous approval withdrawn.')
      }
      if (selectedChange && msg.change?.id === selectedChange.id) {
        setSelectedChange(msg.change)
      }
    }
  }, [qc, siteId, selectedChange]))

  const rejectMutation = useMutation({
    mutationFn: (c) =>
      api.post(`/changes/${c.id}/reject`, {
        expected_version: c.version,
        expected_total_price: c.total_price,
      }),
    onSuccess: (_, c) => {
      trackEvent('change_rejected', { change_id: c.id, version: c.version })
      toast('Request rejected')
      qc.invalidateQueries({ queryKey: ['hw-changes', siteId] })
      setRejectTarget(null)
      setSelectedChange(null)
    },
    onError: (err) => {
      toast.error(err.response?.data?.detail || 'Could not reject request')
      setRejectTarget(null)
      qc.invalidateQueries({ queryKey: ['hw-changes', siteId] })
    },
  })

  const customRequestMutation = useMutation({
    mutationFn: (payload) => api.post('/changes/custom-request', payload),
    onSuccess: () => {
      toast.success('Custom request sent to your site supervisor to quote!')
      qc.invalidateQueries({ queryKey: ['hw-changes', siteId] })
      setActiveNav('my_requests')
    },
    onError: (err) => toast.error(err.response?.data?.detail || 'Could not submit request'),
  })

  const openDetail = async (c) => {
    setSelectedChange(c)
    try {
      const [h, a] = await Promise.all([
        api.get(`/changes/${c.id}/history`),
        api.get(`/changes/${c.id}/approvals`),
      ])
      setHistoryData(h.data || [])
      setApprovalsData(a.data || [])
    } catch {
      setHistoryData([])
      setApprovalsData([])
    }
  }

  const pending = changes.filter(c => c.status === 'awaiting_approval')
  const revising = changes.filter(c => c.status === 'reapproval_needed')
  const myRequests = changes.filter(c => c.requested_by_role === 'homeowner')
  const pastDecisions = changes.filter(c => c.status === 'approved' || c.status === 'rejected')

  const navItems = [
    { id: 'needs_review', label: L.navReview, shortLabel: 'Review', icon: Bell, badge: pending.length },
    { id: 'materials_shop', label: L.navShop, shortLabel: 'Shop', icon: ShoppingBag },
    { id: 'my_requests', label: L.navRequests, shortLabel: 'Requests', icon: Hammer, badge: myRequests.filter(r => r.status === 'draft').length },
    { id: 'history', label: L.navHistory, shortLabel: 'History', icon: History },
  ]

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
        <button
          type="button"
          onClick={() => setShowEnrollModal(true)}
          className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${
            user?.voice_enrolled
              ? 'bg-[#FDF3F4] border-[#E8D8BD] text-[#6B1D2A]'
              : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#816D60] hover:text-[#49372B]'
          }`}
        >
          <Mic size={12} />
          {user?.voice_enrolled ? 'Voice Sample Saved' : 'Optional Voice Sample'}
        </button>
      }
    >
      <OnboardingBanner
        role="homeowner"
        visible={showGuide}
        onDismiss={() => { setShowGuide(false); completeOnboarding(true) }}
      />

      {/* Portal Header */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#49372B] tracking-tight">
            {L.welcome}, {user?.name}
          </h1>
          <p className="text-xs sm:text-sm text-[#816D60] mt-0.5">{L.subtitle}</p>
        </div>
        {activeNav !== 'materials_shop' && (
          <button
            type="button"
            onClick={() => setActiveNav('materials_shop')}
            className="self-start sm:self-auto px-4 py-2 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-action"
          >
            <ShoppingBag size={14} /> Open {L.navShop}
          </button>
        )}
      </div>

      {/* ================= TAB 1: NEEDS REVIEW ================= */}
      {activeNav === 'needs_review' && (
        <div className="space-y-6">
          {isLoading ? (
            <LoadingSkeleton count={3} />
          ) : (
            <>
              {pending.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <Bell size={15} className="text-amber-700" />
                    <h2 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                      {L.pending} ({pending.length})
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {pending.map(c => {
                      const isInstallOrder = Boolean(c.linked_materials_order_number || c.specs?.installation_only)
                      const matNum = c.linked_materials_order_number || c.specs?.materials_order_number
                      const matTotal = c.specs?.materials_total ?? c.linked_materials_total
                      return (
                        <motion.div
                          key={`${c.id}-v${c.version}`}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="studio-card border-[#C07D18]/75 bg-[#FFF8EA] p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[11px] font-bold text-[#816D60] uppercase tracking-wide">
                                    Change Order #CO-{c.id}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-[#F3E3C3] border border-[#E8D8BD] text-[11px] font-bold text-[#49372B] tabular-nums">
                                    v{c.version}
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-[#6B1D2A] capitalize mt-1">{c.room}</p>
                                <h3 className="font-display font-bold text-lg text-[#49372B] capitalize leading-snug">
                                  {c.item}
                                </h3>
                              </div>
                              <StatusBadge status={c.status} />
                            </div>

                            {c.version > 1 && (
                              <div className="bg-orange-50 border border-orange-200 rounded-lg p-2.5 text-xs text-orange-950 font-semibold">
                                Revised v{c.version} — Your previous approval no longer applies to this revised request.
                              </div>
                            )}

                            {isInstallOrder && (
                              <div className="bg-[#FDF8EB] border border-[#F0D496] rounded-lg p-2.5 text-xs space-y-1">
                                <p className="font-bold text-[#49372B] flex items-center gap-1.5">
                                  <Package size={13} className="text-[#C07D18]" />
                                  Materials Ordered Separately ({matNum})
                                </p>
                                <p className="text-[11px] text-[#816D60]">
                                  Materials ({formatINR(matTotal)}) already ordered. Quote below is for installation labour only.
                                </p>
                              </div>
                            )}

                            <div className="grid grid-cols-2 gap-2 text-xs bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg p-3">
                              <div>
                                <span className="text-[#816D60] block text-[11px]">{L.qty}</span>
                                <span className="font-bold text-[#49372B] tabular-nums">×{c.quantity}</span>
                              </div>
                              <div>
                                <span className="text-[#816D60] block text-[11px]">{L.finish}</span>
                                <span className="font-bold text-[#49372B] capitalize">{c.finish || 'Standard'}</span>
                              </div>
                            </div>

                            <div className="pt-1">
                              <span className="text-xs text-[#816D60] block">
                                {isInstallOrder ? 'Additional Labour / Installation Quote' : L.total}
                              </span>
                              <span className="text-3xl font-extrabold font-display text-[#49372B] tabular-nums">
                                {formatINR(c.total_price)}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-2 pt-2 border-t border-[#E8D8BD]">
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => setRejectTarget(c)}
                                className="tap-target rounded-lg bg-[#FFF8EA] hover:bg-red-50 border border-red-200 text-red-700 font-bold text-xs flex items-center justify-center gap-1.5"
                              >
                                <XCircle size={15} /> {L.reject}
                              </button>
                              <button
                                type="button"
                                onClick={() => setApprovingTarget(c)}
                                className="tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-action"
                              >
                                <CheckCircle size={15} /> {L.approve}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => openDetail(c)}
                              className="w-full py-1.5 text-xs font-semibold text-[#816D60] hover:text-[#49372B] flex items-center justify-center gap-1"
                            >
                              <Eye size={13} /> {L.viewDetails} & History
                            </button>
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                </section>
              )}

              {revising.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <AlertTriangle size={15} className="text-orange-700" />
                    <h2 className="text-xs font-bold text-orange-900 uppercase tracking-wide">
                      {L.revising} ({revising.length})
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {revising.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openDetail(c)}
                        className="w-full text-left studio-card border-orange-300 bg-[#FFF8EA] p-4 space-y-2 hover:border-orange-400"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-bold text-[#816D60]">#CO-{c.id} · v{c.version}</span>
                            <h3 className="font-bold text-[#49372B] capitalize">{c.item}</h3>
                            <p className="text-xs text-[#816D60] capitalize">{c.room} · ×{c.quantity}</p>
                          </div>
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="text-xs text-orange-900 leading-snug">{L.reapprovalMsg}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {pending.length === 0 && revising.length === 0 && (
                <EmptyState
                  icon={CheckCircle}
                  title={L.emptyTitle}
                  description={L.emptySub}
                  action={
                    <button
                      type="button"
                      onClick={() => setActiveNav('materials_shop')}
                      className="px-4 py-2.5 rounded-lg bg-[#6B1D2A] text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ShoppingBag size={14} /> Open {L.navShop}
                    </button>
                  }
                />
              )}
            </>
          )}
        </div>
      )}

      {/* ================= TAB 2: MATERIALS SHOP ================= */}
      {activeNav === 'materials_shop' && (
        <MaterialsShop
          siteId={siteId}
          siteName={siteName}
          siteAddress={siteAddress}
          language={lang}
          onInstallationRequested={() => {
            qc.invalidateQueries({ queryKey: ['hw-changes', siteId] })
            setActiveNav('my_requests')
          }}
        />
      )}

      {/* ================= TAB 3: CUSTOM WORK REQUESTS ================= */}
      {activeNav === 'my_requests' && (
        <div className="space-y-6">
          {myRequests.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#816D60]">
                Your Custom & Installation Requests ({myRequests.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {myRequests.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openDetail(c)}
                    className="w-full text-left studio-card bg-[#FFF8EA] p-4 space-y-2 hover:border-[#C07D18]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-[#816D60]">#CO-{c.id} · v{c.version}</span>
                        <h3 className="font-bold text-[#49372B] capitalize">{c.item}</h3>
                        <p className="text-xs text-[#816D60] capitalize">{c.room} · ×{c.quantity}</p>
                      </div>
                      <StatusBadge status={c.status} requestedByRole={c.requested_by_role} totalPrice={c.total_price} />
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E8D8BD] text-xs">
                      <span className="font-bold text-[#49372B] tabular-nums">
                        {c.total_price > 0 ? formatINR(c.total_price) : 'Waiting for supervisor quote'}
                      </span>
                      <ClearanceBadge change={c} />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="studio-card p-5 sm:p-6 bg-[#FFF8EA]">
            <div className="mb-5 pb-4 border-b border-[#E8D8BD]">
              <h2 className="text-lg font-bold font-display text-[#49372B]">
                Request Custom Carpentry Work
              </h2>
              <p className="text-xs text-[#816D60] mt-1">
                Configure custom woodwork specs and request an itemized supervisor quote. You approve the final quote before any work begins.
              </p>
            </div>
            <CarpentryConfigurator
              mode="homeowner"
              submitting={customRequestMutation.isPending}
              onSubmit={(payload) => customRequestMutation.mutate(payload)}
            />
          </div>
        </div>
      )}

      {/* ================= TAB 4: APPROVAL HISTORY ================= */}
      {activeNav === 'history' && (
        pastDecisions.length === 0 ? (
          <EmptyState
            icon={History}
            title="No approval decisions yet"
            description="Your approved and rejected change orders with frozen approval snapshots will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pastDecisions.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => openDetail(c)}
                className="w-full text-left studio-card bg-[#FFF8EA] p-4 space-y-2.5 hover:border-[#C07D18]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-[#816D60]">#CO-{c.id} · v{c.version}</span>
                    <h3 className="font-bold text-base text-[#49372B] capitalize">{c.item}</h3>
                    <p className="text-xs text-[#816D60] capitalize">{c.room} · ×{c.quantity}</p>
                  </div>
                  <span className="text-lg font-extrabold font-display text-[#49372B] tabular-nums">
                    {formatINR(c.approved_total_price ?? c.total_price)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#E8D8BD]">
                  <StatusBadge status={c.status} />
                  <ClearanceBadge change={c} />
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {/* Detail Drawer (Document-style Homeowner Review + Version Diff + Snapshot) */}
      <DetailDrawer
        isOpen={Boolean(selectedChange)}
        onClose={() => setSelectedChange(null)}
        title={selectedChange ? selectedChange.item : ''}
        subtitle={selectedChange ? `#CO-${selectedChange.id} · Version ${selectedChange.version} · ${siteName}` : ''}
        footer={selectedChange && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPrintableOrder(selectedChange)}
              className="px-3.5 py-2 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B] inline-flex items-center gap-1.5"
            >
              <Printer size={14} /> Print Record
            </button>
            <button
              type="button"
              onClick={() => setSelectedChange(null)}
              className="px-5 py-2 rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-bold"
            >
              Close
            </button>
          </div>
        )}
      >
        {selectedChange && (
          <div className="space-y-4">
            <ClearancePanel change={selectedChange} />

            {/* Version Comparison when revised */}
            {(selectedChange.status === 'reapproval_needed' || (selectedChange.version > 1 && approvalsData.length > 0)) && (
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-2 text-xs">
                <p className="font-bold text-orange-950">
                  Revision Comparison — Your previous approval no longer applies
                </p>
                {approvalsData.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="bg-[#FFF8EA] border border-orange-200 rounded-lg p-2.5">
                      <span className="text-[11px] text-[#816D60] block">Previous v{approvalsData[approvalsData.length - 1].version_at_decision}</span>
                      <span className="font-bold text-[#49372B] tabular-nums text-sm">
                        {formatINR(approvalsData[approvalsData.length - 1].total_price_at_decision)}
                      </span>
                    </div>
                    <div className="bg-[#FFF8EA] border border-[#6B1D2A] rounded-lg p-2.5">
                      <span className="text-[11px] text-[#816D60] block">Revised v{selectedChange.version}</span>
                      <span className="font-extrabold text-[#6B1D2A] tabular-nums text-sm">
                        {formatINR(selectedChange.total_price)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Linked Materials Order Breakdown (Never Double Charged) */}
            {(selectedChange.linked_materials_order_number || selectedChange.specs?.installation_only) && (
              <div className="bg-[#FDF8EB] border border-[#F0D496] rounded-xl p-4 space-y-2 text-xs">
                <p className="font-bold text-[#49372B] flex items-center gap-1.5">
                  <Package size={14} className="text-[#C07D18]" />
                  Materials Already Ordered ({selectedChange.linked_materials_order_number || selectedChange.specs?.materials_order_number})
                </p>
                <p className="text-[#816D60]">
                  Materials Paid/Ordered Separately: <strong className="text-[#49372B]">{formatINR(selectedChange.specs?.materials_total ?? selectedChange.linked_materials_total)}</strong>.
                  The quoted amount below covers <strong>installation & carpentry labour only</strong>.
                </p>
                {Array.isArray(selectedChange.specs?.ordered_materials) && (
                  <ul className="bg-[#FFF8EA] border border-[#F0D496] rounded-lg p-2.5 space-y-1">
                    {selectedChange.specs.ordered_materials.map((m, i) => (
                      <li key={i} className="flex justify-between">
                        <span>{m.quantity}× {m.product_name}</span>
                        <span className="tabular-nums text-[#816D60]">{formatINR((m.line_total_paise || 0) / 100)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Document Scope Details */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <DetailField label={L.site} value={siteName} />
              <DetailField label={L.room} value={selectedChange.room} />
              <DetailField label={L.qty} value={`×${selectedChange.quantity}`} />
              <DetailField label={L.finish} value={selectedChange.finish || 'Standard'} />
              <DetailField
                label={selectedChange.specs?.installation_only ? 'Labour / Installation Quote' : L.total}
                value={selectedChange.total_price > 0 ? formatINR(selectedChange.total_price) : 'Waiting for supervisor price'}
                highlight
                full
              />
            </div>

            {selectedChange.status === 'awaiting_approval' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setRejectTarget(selectedChange)}
                  className="tap-target rounded-lg bg-[#FFF8EA] border border-red-200 hover:bg-red-50 text-red-700 font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <XCircle size={16} /> {L.reject}
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectedChange(null); setApprovingTarget(selectedChange) }}
                  className="tap-target rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-action"
                >
                  <CheckCircle size={16} /> {L.approve}
                </button>
              </div>
            )}

            {approvalsData.map(a => (
              <ApprovalSnapshot key={a.id} approval={a} />
            ))}

            <EvidencePanel changeId={selectedChange.id} canUpload={false} currentVersion={selectedChange.version} />

            <VersionTimeline change={selectedChange} history={historyData} approvals={approvalsData} />
          </div>
        )}
      </DetailDrawer>

      {/* Reject Confirmation Dialog */}
      <ConfirmationModal
        isOpen={Boolean(rejectTarget)}
        variant="danger"
        title="Reject this change order?"
        description="Rejecting tells the site supervisor NOT to perform this work. You can review or request a revised quote later."
        details={rejectTarget && (
          <p className="font-semibold capitalize">
            #CO-{rejectTarget.id} (v{rejectTarget.version}) — {rejectTarget.quantity}× {rejectTarget.item} ({rejectTarget.room}) · {formatINR(rejectTarget.total_price)}
          </p>
        )}
        confirmLabel={`Reject ${rejectTarget ? formatINR(rejectTarget.total_price) : ''}`}
        loading={rejectMutation.isPending}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => rejectMutation.mutate(rejectTarget)}
      />

      <VoiceEnrollmentModal
        isOpen={showEnrollModal}
        userName={user?.name}
        language={lang}
        onEnrolled={(phrase) => {
          markVoiceEnrolled(phrase)
          setShowEnrollModal(false)
        }}
        onSkip={() => setShowEnrollModal(false)}
      />

      {approvingTarget && (
        <TwoStepApprovalModal
          key={`${approvingTarget.id}-v${approvingTarget.version}`}
          change={approvingTarget}
          language={lang}
          voiceEnrolled={Boolean(user?.voice_enrolled)}
          onClose={() => setApprovingTarget(null)}
          onApproved={(updated) => {
            trackEvent('change_approved', { change_id: updated.id, version: updated.version })
            setApprovingTarget(null)
            qc.invalidateQueries({ queryKey: ['hw-changes', siteId] })
          }}
        />
      )}

      <PrintableChangeOrder
        isOpen={Boolean(printableOrder)}
        change={printableOrder}
        history={historyData}
        approvals={approvalsData}
        siteName={siteName}
        onClose={() => setPrintableOrder(null)}
      />
    </AppShell>
  )
}

function DetailField({ label, value, highlight = false, full = false }) {
  return (
    <div className={`bg-[#FBF3E4] border border-[#E8D8BD] rounded-lg px-3.5 py-2.5 ${full ? 'col-span-2' : ''}`}>
      <p className="text-[11px] font-semibold text-[#816D60]">{label}</p>
      <p className={`font-bold capitalize mt-0.5 ${highlight ? 'text-[#49372B] text-xl tabular-nums' : 'text-[#49372B] text-sm'}`}>
        {value}
      </p>
    </div>
  )
}
