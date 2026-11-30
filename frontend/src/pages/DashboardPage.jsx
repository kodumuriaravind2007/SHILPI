import { useState, useCallback, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  TrendingUp, Clock, BarChart3, IndianRupee, RefreshCw,
  ShieldCheck, ShieldAlert, ListChecks, Package, Activity, Printer,
  Search, PlayCircle, Database, Download, RotateCcw
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'
import { useWebSocket } from '../hooks/useWebSocket'
import { AppShell } from '../components/ui/AppShell'
import { KpiCard } from '../components/ui/KpiCard'
import { StatusBadge, ClearanceBadge, ClearancePanel } from '../components/StatusBadge'
import { DetailDrawer } from '../components/ui/DetailDrawer'
import { ApprovalSnapshot } from '../components/ui/ApprovalSnapshot'
import { VersionTimeline } from '../components/ui/VersionTimeline'
import { PrintableChangeOrder } from '../components/ui/PrintableChangeOrder'
import { EvidencePanel } from '../components/ui/EvidencePanel'
import { OnboardingBanner } from '../components/ui/OnboardingBanner'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton'
import { formatINR, formatDateTime } from '../utils/api'
import { DASHBOARD_I18N } from '../utils/i18n'
import api from '../utils/api'

const DEMO_PRICING = [
  { label: 'One Site', price: '₹3,000', period: '/month', note: 'Single active residential or studio project', highlight: false },
  { label: 'Up to Three Sites', price: '₹6,000', period: '/month', note: 'Multi-site visibility, approvals & materials orders', highlight: true },
]

export default function DashboardPage() {
  const { user, preferredLanguage, setLanguage, logout, completeOnboarding } = useAuthStore()
  const lang = user?.language || preferredLanguage || 'en'
  const T = DASHBOARD_I18N[lang] || DASHBOARD_I18N.en
  const switchLang = async (code) => {
    if (code === lang) return
    await setLanguage(code)
    toast.success(DASHBOARD_I18N[code]?.languageUpdated || 'Language updated')
  }
  const [activeNav, setActiveNav] = useState('overview')
  const [selectedSiteId, setSelectedSiteId] = useState(null)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [historyItems, setHistoryItems] = useState([])
  const [approvalItems, setApprovalItems] = useState([])
  const [printableOrder, setPrintableOrder] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showGuide, setShowGuide] = useState(() => Boolean(user && !user.onboarding_completed))
  const [editingPriceMap, setEditingPriceMap] = useState({})
  const qc = useQueryClient()

  // Authorized sites from backend (never hardcoded!)
  const { data: sites = [], isLoading: sitesLoading } = useQuery({
    queryKey: ['authorized-sites'],
    queryFn: () => api.get('/dashboard/sites').then(r => r.data),
  })

  useEffect(() => {
    if (sites.length > 0 && !selectedSiteId) {
      setSelectedSiteId(sites[0].id)
    }
  }, [sites, selectedSiteId])

  const activeSite = sites.find(s => s.id === selectedSiteId) || sites[0] || null
  const siteId = activeSite?.id
  const siteName = activeSite?.name || 'Authorized Site'

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats', siteId],
    queryFn: () => api.get(`/dashboard/stats?site_id=${siteId}`).then(r => r.data),
    enabled: Boolean(siteId && user?.role === 'studio_owner'),
    refetchInterval: 15000,
  })

  const { data: changes = [], isLoading: changesLoading } = useQuery({
    queryKey: ['changes', siteId],
    queryFn: () => api.get(`/changes/site/${siteId}`).then(r => r.data),
    enabled: Boolean(siteId && user?.role === 'studio_owner'),
    refetchInterval: 15000,
  })

  const { data: activity = [], isLoading: activityLoading } = useQuery({
    queryKey: ['site-activity', siteId],
    queryFn: () => api.get(`/dashboard/activity?site_id=${siteId}`).then(r => r.data),
    enabled: Boolean(siteId && user?.role === 'studio_owner'),
    refetchInterval: 15000,
  })

  const { data: matOrders = [], isLoading: matOrdersLoading } = useQuery({
    queryKey: ['owner-materials-orders', siteId],
    queryFn: () => api.get(`/materials/orders?site_id=${siteId}`).then(r => r.data),
    enabled: Boolean(siteId && user?.role === 'studio_owner'),
    refetchInterval: 15000,
  })

  const { data: catalogData } = useQuery({
    queryKey: ['owner-materials-products', siteId],
    queryFn: () => api.get(`/materials/products?site_id=${siteId}`).then(r => r.data),
    enabled: !!siteId && activeNav === 'materials',
  })

  const { data: backupsData, refetch: refetchBackups } = useQuery({
    queryKey: ['admin-backups'],
    queryFn: () => api.get('/admin/backups').then(r => r.data),
    enabled: activeNav === 'reports',
  })

  const { data: telemetryData } = useQuery({
    queryKey: ['telemetry-summary'],
    queryFn: () => api.get('/telemetry/summary').then(r => r.data),
    enabled: activeNav === 'reports',
  })

  useWebSocket(siteId, useCallback(() => {
    qc.invalidateQueries({ queryKey: ['dashboard-stats', siteId] })
    qc.invalidateQueries({ queryKey: ['changes', siteId] })
    qc.invalidateQueries({ queryKey: ['site-activity', siteId] })
    qc.invalidateQueries({ queryKey: ['owner-materials-orders', siteId] })
  }, [qc, siteId]))

  const openOrder = async (c) => {
    setSelectedOrder(c)
    try {
      const [h, a] = await Promise.all([
        api.get(`/changes/${c.id}/history`),
        api.get(`/changes/${c.id}/approvals`),
      ])
      setHistoryItems(h.data || [])
      setApprovalItems(a.data || [])
    } catch {
      setHistoryItems([])
      setApprovalItems([])
    }
  }

  const handleUpdateProduct = async (prod, patch) => {
    try {
      await api.patch(`/materials/products/${prod.id}`, { site_id: siteId, ...patch })
      toast.success(`Updated ${prod.name}`)
      qc.invalidateQueries({ queryKey: ['owner-materials-products', siteId] })
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Update failed')
    }
  }

  const handleResetCatalogue = async () => {
    try {
      await api.post(`/materials/reset-demo-catalogue?site_id=${siteId}`)
      toast.success('Demo materials catalogue reset to defaults')
      qc.invalidateQueries({ queryKey: ['owner-materials-products', siteId] })
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Reset failed')
    }
  }

  const handleCreateBackup = async () => {
    try {
      const res = await api.post('/admin/backups')
      toast.success(`Backup created: ${res.data.backup.filename}`)
      refetchBackups()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Backup failed')
    }
  }

  const handleDownloadBackup = async (filename) => {
    try {
      const res = await api.get(`/admin/backups/${filename}/download`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      toast.error('Could not download backup')
    }
  }

  const pct = stats?.approved_before_start_pct ?? 0
  const startedCount = stats?.started_extras ?? 0
  const circumference = 2 * Math.PI * 42

  const filteredChanges = changes.filter(c => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      const hay = `${c.id} ${c.item} ${c.room} ${c.finish || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const navItems = [
    { id: 'overview', label: T.navOverview, shortLabel: T.navOverviewShort, icon: BarChart3 },
    { id: 'approvals', label: T.navOrders, shortLabel: T.navOrdersShort, icon: ListChecks, badge: stats?.pending_approvals || 0 },
    { id: 'materials', label: T.navMaterials, shortLabel: T.navMaterialsShort, icon: Package, badge: matOrders.length },
    { id: 'reports', label: T.navReports, shortLabel: T.navReportsShort, icon: Activity },
  ]

  return (
    <AppShell
      user={user}
      siteName={siteName}
      sites={sites}
      selectedSiteId={siteId}
      onSelectSite={setSelectedSiteId}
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
          onClick={() => { qc.invalidateQueries(); toast.success('Refreshed live studio data') }}
          aria-label="Refresh"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD] text-xs font-semibold text-[#49372B] hover:bg-[#F3E3C3]"
        >
          <RefreshCw size={13} /> {T.refresh}
        </button>
      }
    >
      <OnboardingBanner
        role="studio_owner"
        visible={showGuide}
        onDismiss={() => { setShowGuide(false); completeOnboarding(true) }}
      />

      {/* Dashboard Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-[#49372B] tracking-tight">
            {T.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#816D60] mt-0.5">
            {T.subtitle}
          </p>
        </div>
        {sitesLoading ? null : !siteId ? (
          <span className="text-xs text-red-700 font-semibold">No authorized studio sites assigned</span>
        ) : (
          <div className="text-xs text-[#816D60]">
            {T.activeSitePrefix} <strong className="text-[#49372B]">{siteName}</strong>
          </div>
        )}
      </div>

      {/* ================= VIEW 1: OVERVIEW ================= */}
      {activeNav === 'overview' && (
        <div className="space-y-6">
          {/* 4 Primary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              icon={<ListChecks size={17} />}
              label={T.kpiTotal}
              value={statsLoading ? '—' : stats?.total_extras ?? 0}
              sub={`${formatINR(stats?.total_value ?? 0)}`}
            />
            <KpiCard
              icon={<Clock size={17} />}
              label={T.kpiPending}
              value={statsLoading ? '—' : stats?.pending_approvals ?? 0}
              sub={T.kpiPendingSub}
              tone={(stats?.pending_approvals ?? 0) > 0 ? 'warn' : 'default'}
            />
            <KpiCard
              icon={<PlayCircle size={17} />}
              label={T.kpiStarted}
              value={statsLoading ? '—' : startedCount}
              sub={`${formatINR(stats?.approved_value ?? 0)}`}
            />
            <KpiCard
              icon={<TrendingUp size={17} />}
              label={T.kpiApprovedPct}
              value={statsLoading ? '—' : startedCount === 0 ? '—' : `${pct}%`}
              sub={startedCount === 0 ? T.noWorkStarted : `${stats?.approved_before_start_count ?? 0} of ${startedCount} started extras`}
              tone={startedCount === 0 ? 'default' : pct >= 80 ? 'success' : pct >= 50 ? 'warn' : 'danger'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Prominent Compliance Visualization + Pipeline */}
            <div className="lg:col-span-5 space-y-5">
              <section className="studio-card p-5 bg-[#FFF8EA]">
                <h2 className="text-xs font-bold text-[#816D60] uppercase tracking-wide mb-4 flex items-center gap-1.5">
                  <TrendingUp size={14} className="text-[#6B1D2A]" /> {T.ringTitle}
                </h2>

                <div className="flex items-center gap-5">
                  <div className="relative shrink-0">
                    <svg width="112" height="112" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="#E8D8BD" strokeWidth="10" />
                      <motion.circle
                        cx="50" cy="50" r="42"
                        fill="none"
                        stroke={startedCount === 0 ? '#A89789' : pct >= 80 ? '#15803D' : pct >= 50 ? '#C07D18' : '#B91C1C'}
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        initial={{ strokeDashoffset: circumference }}
                        animate={{ strokeDashoffset: startedCount === 0 ? circumference : circumference * (1 - pct / 100) }}
                        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                        transform="rotate(-90 50 50)"
                      />
                      <text x="50" y="55" textAnchor="middle" fill="#49372B" fontSize="22" fontWeight="800" fontFamily="Plus Jakarta Sans">
                        {statsLoading ? '…' : startedCount === 0 ? '—' : `${pct}%`}
                      </text>
                    </svg>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-lg font-extrabold font-display text-[#49372B] leading-snug">
                      {statsLoading ? 'Loading…' : stats?.pct_label || 'No work started yet.'}
                    </p>
                    {startedCount > 0 ? (
                      <div className="mt-3 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#816D60]">{T.approvedBeforeStart}</span>
                          <span className="font-bold text-emerald-700 tabular-nums">{stats?.approved_before_start_count}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#816D60]">{T.startedWithoutApproval}</span>
                          <span className="font-bold text-red-700 tabular-nums">{stats?.started_without_approval_count}</span>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-[#E8D8BD]">
                          <span className="text-[#816D60]">{T.materialsOrdersPlaced}</span>
                          <span className="font-bold text-[#49372B] tabular-nums">{stats?.materials_orders_count ?? 0}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#816D60] mt-1.5">
                        Compliance calculates once site work starts on at least one change order. Materials purchases alone do not affect this metric.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Change Order Pipeline */}
              <section className="studio-card p-5 bg-[#FFF8EA] space-y-3">
                <h2 className="text-xs font-bold text-[#816D60] uppercase tracking-wide">
                  {T.pipelineTitle}
                </h2>
                <div className="space-y-2 text-xs">
                  {[
                    { key: 'awaiting_approval', label: 'Awaiting Homeowner Approval', color: 'bg-amber-500' },
                    { key: 'approved', label: 'Approved & Cleared', color: 'bg-emerald-600' },
                    { key: 'reapproval_needed', label: 'Re-approval Required', color: 'bg-orange-600' },
                    { key: 'rejected', label: 'Rejected', color: 'bg-red-600' },
                  ].map(row => {
                    const count = stats?.by_status?.[row.key] ?? 0
                    const total = Math.max(1, stats?.total_extras ?? 1)
                    const widthPct = Math.round((count / total) * 100)
                    return (
                      <div key={row.key} className="space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span className="text-[#49372B]">{row.label}</span>
                          <span className="tabular-nums text-[#49372B]">{count}</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F3E3C3] overflow-hidden">
                          <div className={`h-full rounded-full ${row.color}`} style={{ width: `${widthPct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Demo Plan Pricing */}
              <section className="studio-card p-5 bg-[#FFF8EA]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold text-[#49372B] uppercase tracking-wide flex items-center gap-1.5">
                    <IndianRupee size={14} className="text-[#6B1D2A]" /> {T.pricingTitle}
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-[#FDF8EB] border border-[#F0D496] text-[10px] font-bold text-[#9A6210]">
                    Demo Plan Pricing
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {DEMO_PRICING.map(p => (
                    <div
                      key={p.label}
                      className={`rounded-xl p-3.5 border ${
                        p.highlight ? 'bg-[#FDF3F4] border-[#C07D18]' : 'bg-[#FBF3E4] border-[#E8D8BD]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#49372B]">{p.label}</p>
                      <p className="text-2xl font-extrabold font-display mt-1 text-[#49372B] tabular-nums">
                        {p.price}
                      </p>
                      <p className="text-[11px] text-[#816D60]">{p.period}</p>
                      <p className="text-[11px] text-[#816D60] mt-1.5 leading-snug">{p.note}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right Column: Recent Change Orders Table + Recent Activity */}
            <div className="lg:col-span-7 space-y-5">
              <ChangeOrdersLedger
                title={T.ledgerTitle}
                changes={filteredChanges}
                isLoading={changesLoading}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                onOpenOrder={openOrder}
              />

              <section className="studio-card p-5 bg-[#FFF8EA] space-y-3">
                <h2 className="text-xs font-bold text-[#816D60] uppercase tracking-wide">
                  {T.recentActivity}
                </h2>
                {activityLoading ? (
                  <LoadingSkeleton count={3} heightClass="h-12" gridClass="space-y-2" />
                ) : activity.length === 0 ? (
                  <p className="text-xs text-[#816D60]">No recorded site events yet.</p>
                ) : (
                  <div className="divide-y divide-[#E8D8BD]">
                    {activity.slice(0, 8).map(ev => (
                      <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div>
                          <p className="font-bold text-[#49372B]">{ev.title}</p>
                          <p className="text-[#816D60]">{ev.detail} · {ev.actor}</p>
                        </div>
                        <span className="text-[11px] text-[#816D60] shrink-0 tabular-nums">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* ================= VIEW 2: CHANGE ORDERS ================= */}
      {activeNav === 'approvals' && (
        <ChangeOrdersLedger
          title={T.ledgerTitle}
          changes={filteredChanges}
          isLoading={changesLoading}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          onOpenOrder={openOrder}
        />
      )}

      {/* ================= VIEW 3: MATERIALS ORDERS & CATALOGUE ================= */}
      {activeNav === 'materials' && (
        <div className="space-y-6">
          <section className="studio-card p-5 bg-[#FFF8EA] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-[#49372B]">
                  Homeowner Materials Orders — {siteName} ({matOrders.length})
                </h2>
                <p className="text-xs text-[#816D60]">
                  Order numbers and itemized receipts match what the homeowner sees. Installation requests create linked change orders separately.
                </p>
              </div>
            </div>

            {matOrdersLoading ? (
              <LoadingSkeleton count={2} />
            ) : matOrders.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No materials orders placed yet"
                description="When the homeowner places an order in the Materials Shop, it appears here immediately."
              />
            ) : (
              <div className="space-y-3">
                {matOrders.map(ord => (
                  <div key={ord.id} className="border border-[#E8D8BD] rounded-xl p-4 bg-[#FBF3E4] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-extrabold tabular-nums">
                            {ord.order_number}
                          </span>
                          <span className="text-sm font-bold text-[#49372B]">
                            {ord.wardrobe_name || ord.room || 'Materials Order'}
                          </span>
                        </div>
                        <p className="text-xs text-[#816D60] mt-0.5">
                          {ord.homeowner_name} · {formatDateTime(ord.created_at)} · {ord.payment_label}
                        </p>
                      </div>
                      <span className="text-lg font-extrabold font-display text-[#49372B] tabular-nums">
                        {formatINR(ord.total)}
                      </span>
                    </div>

                    <div className="bg-[#FFF8EA] border border-[#E8D8BD] rounded-lg divide-y divide-[#E8D8BD] text-xs">
                      {ord.items?.map(it => (
                        <div key={it.id} className="px-3 py-2 flex justify-between gap-2">
                          <span>{it.quantity}× {it.product_name} ({it.selling_unit})</span>
                          <span className="font-semibold tabular-nums">{formatINR(it.line_total)}</span>
                        </div>
                      ))}
                    </div>

                    {ord.linked_change_order_id && (
                      <p className="text-xs font-semibold text-[#6B1D2A]">
                        Linked Installation Quote: #CO-{ord.linked_change_order_id} ({ord.linked_change_order_status})
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Studio Owner Catalogue Price & Stock Controls */}
          <section className="studio-card p-5 bg-[#FFF8EA] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-[#49372B]">
                  Studio Demo Catalogue Prices & Stock
                </h2>
                <p className="text-xs text-[#816D60]">
                  Update demo material prices or stock availability for {siteName}, or reset back to demo defaults.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetCatalogue}
                className="px-3 py-2 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] hover:bg-[#F3E3C3] text-xs font-bold text-[#49372B] inline-flex items-center gap-1.5"
              >
                <RotateCcw size={13} /> Reset Demo Catalogue
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E8D8BD] text-[#816D60] uppercase">
                    <th className="py-2 pr-3">Material</th>
                    <th className="py-2 pr-3">Unit</th>
                    <th className="py-2 pr-3">Price (₹)</th>
                    <th className="py-2 pr-3">Stock</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8D8BD]">
                  {(catalogData?.products || []).map(p => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#49372B]">{p.name}</td>
                      <td className="py-2.5 pr-3 text-[#816D60]">{p.selling_unit}</td>
                      <td className="py-2.5 pr-3">
                        <input
                          type="number"
                          min="1"
                          value={editingPriceMap[p.id] ?? p.price}
                          onChange={e => setEditingPriceMap(prev => ({ ...prev, [p.id]: e.target.value }))}
                          className="w-24 h-8 rounded border border-[#E8D8BD] px-2 text-xs font-bold tabular-nums"
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          p.in_stock ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
                        }`}>
                          {p.in_stock ? `In Stock (${p.stock_qty})` : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleUpdateProduct(p, { price_rupees: Number(editingPriceMap[p.id] ?? p.price) })}
                          className="px-2.5 py-1 rounded bg-[#6B1D2A] hover:bg-[#521520] text-white font-semibold"
                        >
                          Save ₹
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateProduct(p, { in_stock: !p.in_stock, stock_qty: !p.in_stock ? 25 : 0 })}
                          className="px-2.5 py-1 rounded border border-[#E8D8BD] bg-[#FFF8EA] font-semibold text-[#49372B]"
                        >
                          {p.in_stock ? 'Mark OOS' : 'Restock'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= VIEW 4: ACTIVITY, BACKUPS & DIAGNOSTICS ================= */}
      {activeNav === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 studio-card p-5 bg-[#FFF8EA] space-y-3">
            <h2 className="font-display font-bold text-base text-[#49372B]">
              Full Site Activity Log ({activity.length})
            </h2>
            {activityLoading ? (
              <LoadingSkeleton count={4} heightClass="h-12" gridClass="space-y-2" />
            ) : activity.length === 0 ? (
              <p className="text-xs text-[#816D60]">No events recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E8D8BD]">
                {activity.map(ev => (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-[#49372B]">{ev.title}</p>
                      <p className="text-[#816D60]">{ev.detail} · {ev.actor}</p>
                    </div>
                    <span className="text-[11px] text-[#816D60] shrink-0 tabular-nums">
                      {formatDateTime(ev.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            {/* Database Backups */}
            <section className="studio-card p-5 bg-[#FFF8EA] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-[#49372B] flex items-center gap-1.5">
                  <Database size={15} className="text-[#6B1D2A]" /> SQLite Database Backups
                </h2>
                <button
                  type="button"
                  onClick={handleCreateBackup}
                  className="px-3 py-1.5 rounded-lg bg-[#6B1D2A] hover:bg-[#521520] text-white text-xs font-bold"
                >
                  Create Backup
                </button>
              </div>
              <div className="space-y-2">
                {(backupsData?.backups || []).length === 0 ? (
                  <p className="text-xs text-[#816D60]">No backup snapshots created yet.</p>
                ) : (
                  backupsData.backups.map(b => (
                    <div key={b.filename} className="p-2.5 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[#49372B] truncate">{b.filename}</p>
                        <p className="text-[11px] text-[#816D60]">
                          {Math.round(b.size_bytes / 1024)} KB · {formatDateTime(b.created_at)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadBackup(b.filename)}
                        className="px-2.5 py-1.5 rounded bg-[#FFF8EA] border border-[#E8D8BD] text-[#49372B] font-semibold inline-flex items-center gap-1"
                      >
                        <Download size={12} /> Download
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Real Telemetry & Error Health */}
            <section className="studio-card p-5 bg-[#FFF8EA] space-y-3">
              <h2 className="font-display font-bold text-sm text-[#49372B]">
                Recorded Telemetry & Error Log
              </h2>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD]">
                  <span className="text-[#816D60] block">Tracked Events</span>
                  <span className="text-xl font-extrabold font-display tabular-nums">
                    {telemetryData?.total_events ?? 0}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-[#FBF3E4] border border-[#E8D8BD]">
                  <span className="text-[#816D60] block">Logged Errors</span>
                  <span className="text-xl font-extrabold font-display tabular-nums">
                    {telemetryData?.total_errors ?? 0}
                  </span>
                </div>
              </div>
              {telemetryData?.recent_errors?.length > 0 && (
                <div className="space-y-1.5 text-xs max-h-40 overflow-y-auto">
                  {telemetryData.recent_errors.map(err => (
                    <div key={err.id} className="p-2 rounded bg-red-50 border border-red-200 text-red-900">
                      <span className="font-bold">[{err.source}]</span> {err.message}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      <DetailDrawer
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? selectedOrder.item : ''}
        subtitle={selectedOrder ? `#CO-${selectedOrder.id} · ${selectedOrder.room} · ×${selectedOrder.quantity} · v${selectedOrder.version}` : ''}
        footer={selectedOrder && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPrintableOrder(selectedOrder)}
              className="px-3.5 py-2 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B] inline-flex items-center gap-1.5"
            >
              <Printer size={14} /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="px-5 py-2 rounded-lg bg-[#49372B] hover:bg-[#521520] text-white text-xs font-bold"
            >
              Close
            </button>
          </div>
        )}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-[#FBF3E4] border border-[#E8D8BD] rounded-xl p-3.5">
              <StatusBadge status={selectedOrder.status} />
              <span className="text-xl font-extrabold font-display text-[#49372B] tabular-nums">
                {formatINR(selectedOrder.total_price)}
              </span>
            </div>

            <ClearancePanel change={selectedOrder} />

            {selectedOrder.work_started_at && (
              <div className={`rounded-lg p-3 text-xs flex items-center gap-2 border ${
                selectedOrder.work_started_had_approval
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-red-50 text-red-900 border-red-200'
              }`}>
                {selectedOrder.work_started_had_approval ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
                <span>
                  {selectedOrder.work_started_had_approval
                    ? `Approved before work commenced (${formatDateTime(selectedOrder.work_started_at)})`
                    : `Work started WITHOUT prior homeowner approval (${formatDateTime(selectedOrder.work_started_at)})`}
                </span>
              </div>
            )}

            {approvalItems.map(a => (
              <ApprovalSnapshot key={a.id} approval={a} />
            ))}

            <EvidencePanel changeId={selectedOrder.id} canUpload={false} currentVersion={selectedOrder.version} />

            <VersionTimeline change={selectedOrder} history={historyItems} approvals={approvalItems} />
          </div>
        )}
      </DetailDrawer>

      <PrintableChangeOrder
        isOpen={Boolean(printableOrder)}
        change={printableOrder}
        history={historyItems}
        approvals={approvalItems}
        siteName={siteName}
        onClose={() => setPrintableOrder(null)}
      />
    </AppShell>
  )
}

function ChangeOrdersLedger({ title = 'Change Orders Ledger', changes, isLoading, searchQuery, setSearchQuery, statusFilter, setStatusFilter, onOpenOrder }) {
  return (
    <section className="studio-card p-5 bg-[#FFF8EA] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <h2 className="text-xs font-bold text-[#816D60] uppercase tracking-wide">
          {title} ({changes.length})
        </h2>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-48">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#816D60]" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filter items..."
              className="w-full h-8 pl-7 pr-2.5 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] text-xs text-[#49372B]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] px-2 text-xs font-semibold text-[#49372B]"
          >
            <option value="all">All Statuses</option>
            <option value="awaiting_approval">Awaiting Approval</option>
            <option value="approved">Approved</option>
            <option value="reapproval_needed">Re-approval Needed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton count={3} heightClass="h-16" gridClass="space-y-2.5" />
      ) : changes.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No change orders match"
          description="Confirmed change orders for this site will appear here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E8D8BD] text-[#816D60] uppercase">
                <th className="py-2 pr-3">ID</th>
                <th className="py-2 pr-3">Work Item</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Clearance</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8D8BD]">
              {changes.map(c => (
                <tr
                  key={c.id}
                  onClick={() => onOpenOrder(c)}
                  className="hover:bg-[#FBF3E4] cursor-pointer transition-colors"
                >
                  <td className="py-3 pr-3 font-bold text-[#816D60] tabular-nums">
                    #CO-{c.id} <span className="text-[10px]">v{c.version}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="font-bold text-[#49372B] capitalize block">{c.item}</span>
                    <span className="text-[11px] text-[#816D60] capitalize">{c.room} · ×{c.quantity}</span>
                  </td>
                  <td className="py-3 pr-3"><StatusBadge status={c.status} /></td>
                  <td className="py-3 pr-3"><ClearanceBadge change={c} /></td>
                  <td className="py-3 text-right font-extrabold font-display text-sm text-[#49372B] tabular-nums">
                    {formatINR(c.total_price)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
