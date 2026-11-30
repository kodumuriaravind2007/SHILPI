import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MapPin, Settings, Menu, X, HelpCircle, HardHat, Home, BarChart3, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { Logo } from './Logo'
import { RoleBadge } from './RoleBadge'
import { LanguageSelector } from './LanguageSelector'
import { useAuthStore } from '../../store/authStore'
import { SHELL_I18N } from '../../utils/i18n'

const QUICK_ROLES = [
  { id: 'supervisor', label: 'Supervisor', route: '/supervisor', icon: HardHat },
  { id: 'homeowner', label: 'Homeowner', route: '/homeowner', icon: Home },
  { id: 'studio_owner', label: 'Studio Owner', route: '/dashboard', icon: BarChart3 },
]

/**
 * Unified SHILPI Application Shell:
 *  - Soft Cream (#FFF8EA) sidebar & topbar over Warm Ivory (#FBF3E4) canvas
 *  - Official SHILPI artwork Logo (full horizontal in sidebar, cropped symbol on mobile)
 *  - Instant 1-Click Judge Role Switcher (Supervisor / Homeowner / Studio Owner)
 */
export function AppShell({
  user,
  siteName,
  sites = [],
  selectedSiteId,
  onSelectSite,
  navItems = [],
  activeNav,
  onSelectNav,
  language,
  onChangeLanguage,
  headerRight = null,
  onOpenGuide,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [switchingRole, setSwitchingRole] = useState(null)
  const { ensureRoleSession, preferredLanguage } = useAuthStore()
  const activeLang = language || preferredLanguage || 'en'
  const T = SHELL_I18N[activeLang] || SHELL_I18N.en
  const navigate = useNavigate()

  const handleNavClick = (id) => {
    onSelectNav?.(id)
    setMobileMenuOpen(false)
  }

  const handleSwitchRole = async (roleObj) => {
    if (user?.role === roleObj.id) {
      setMobileMenuOpen(false)
      return
    }
    setSwitchingRole(roleObj.id)
    try {
      await ensureRoleSession(roleObj.id)
      setMobileMenuOpen(false)
      navigate(roleObj.route)
    } finally {
      setSwitchingRole(null)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[#FBF3E4] text-[#49372B]">
      {/* Desktop Left Sidebar (260px) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-[260px] lg:shrink-0 bg-[#FFF8EA] border-r border-[#E8D8BD] sticky top-0 h-dvh">
        <div className="px-5 py-4 border-b border-[#E8D8BD]">
          <Link to="/" aria-label="Return to SHILPI Overview" className="block">
            <Logo size="md" />
          </Link>
        </div>

        {/* Project / Site block */}
        <div className="px-4 py-3 border-b border-[#E8D8BD] bg-[#F3E3C3]/45">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#816D60] mb-1">{T.activeSite}</p>
          {sites.length > 1 && onSelectSite ? (
            <select
              value={selectedSiteId || ''}
              onChange={e => onSelectSite(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] px-2.5 text-xs font-bold text-[#49372B] focus:outline-none focus:border-[#6B1D2A]"
            >
              {sites.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          ) : (
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#49372B]">
              <MapPin size={14} className="text-[#6B1D2A] shrink-0" />
              <span className="truncate">{siteName || user?.site_name || 'Banjara Hills 3BHK'}</span>
            </div>
          )}
        </div>

        {/* Navigation items */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {navItems.map(item => {
            const Icon = item.icon
            const active = activeNav === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={clsx(
                  'w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition-all text-left relative',
                  active
                    ? 'bg-[#6B1D2A] text-[#FFF8EA] shadow-action'
                    : 'text-[#49372B] hover:bg-[#F3E3C3]/60'
                )}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#C07D18]" />
                )}
                <span className="flex items-center gap-2.5 min-w-0">
                  {Icon && <Icon size={16} className={clsx('shrink-0', active ? 'text-[#F0D496]' : 'text-[#6B1D2A]')} />}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge != null && item.badge > 0 && (
                  <span className={clsx(
                    'px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums',
                    active ? 'bg-[#FFF8EA]/20 text-[#FFF8EA]' : 'bg-[#F3E3C3] text-[#76490A] border border-[#E8D8BD]'
                  )}>
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Bottom Persona & Utility Links */}
        <div className="p-4 border-t border-[#E8D8BD] space-y-2.5 bg-[#F3E3C3]/35">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#49372B] truncate">{user?.name}</p>
            <RoleBadge role={user?.role} compact className="mt-1" />
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B]"
              >
                <HelpCircle size={13} className="text-[#6B1D2A]" /> {T.guide}
              </button>
            )}
            <Link
              to="/account"
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8D8BD] bg-[#FFF8EA] hover:bg-[#F3E3C3] text-xs font-semibold text-[#49372B]"
            >
              <Settings size={13} className="text-[#6B1D2A]" /> {T.settings}
            </Link>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#816D60] pt-1">
            <Link to="/" className="hover:text-[#6B1D2A] font-semibold inline-flex items-center gap-1">
              <Sparkles size={11} className="text-[#C07D18]" /> {T.hub}
            </Link>
            <div className="flex items-center gap-2.5">
              <Link to="/privacy" className="hover:text-[#49372B]">{T.privacy}</Link>
              <Link to="/terms" className="hover:text-[#49372B]">{T.terms}</Link>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 bg-[#FFF8EA] border-b border-[#E8D8BD] px-4 lg:px-8 py-2.5 safe-top">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            {/* Mobile Symbol + Project */}
            <div className="flex items-center gap-2.5 min-w-0 lg:hidden">
              <Link to="/" aria-label="SHILPI Overview">
                <Logo size="sm" variant="symbol" />
              </Link>
              <div className="min-w-0 border-l border-[#E8D8BD] pl-2.5">
                <p className="text-xs font-bold text-[#49372B] truncate">
                  {siteName || user?.site_name || 'SHILPI'}
                </p>
                <p className="text-[11px] text-[#816D60] truncate">{user?.name}</p>
              </div>
            </div>

            {/* Desktop Project + 1-Click Role Switcher */}
            <div className="hidden lg:flex items-center gap-3 min-w-0">
              <div
                role="group"
                aria-label="Switch Role Workspace"
                className="inline-flex items-center gap-1 bg-[#FBF3E4] p-1 rounded-xl border border-[#E8D8BD]"
              >
                {QUICK_ROLES.map(r => {
                  const Icon = r.icon
                  const isCurrent = user?.role === r.id
                  const busy = switchingRole === r.id
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={Boolean(switchingRole)}
                      onClick={() => handleSwitchRole(r)}
                      className={clsx(
                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap',
                        isCurrent
                          ? 'bg-[#6B1D2A] text-[#FFF8EA] shadow-xs'
                          : 'text-[#816D60] hover:text-[#49372B] hover:bg-[#FFF8EA]'
                      )}
                    >
                      <Icon size={13} className={isCurrent ? 'text-[#F0D496]' : 'text-[#6B1D2A]'} />
                      <span>{busy ? '…' : (T.roles?.[r.id] || r.label)}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerRight}
              {onChangeLanguage && (
                <div className="hidden sm:block">
                  <LanguageSelector value={activeLang} onChange={onChangeLanguage} compact />
                </div>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(v => !v)}
                aria-label="Open workspace menu"
                className="lg:hidden p-2 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] text-[#49372B]"
              >
                {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {/* Always-accessible compact Mobile Language Strip */}
          {onChangeLanguage && (
            <div className="sm:hidden mt-2 pt-2 border-t border-[#E8D8BD] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#816D60]">{T.language}</span>
              <LanguageSelector value={activeLang} onChange={onChangeLanguage} compact />
            </div>
          )}

          {/* Mobile Drawer Menu */}
          {mobileMenuOpen && (
            <div className="lg:hidden mt-2.5 pt-3 border-t border-[#E8D8BD] space-y-3 pb-1">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#816D60] mb-1.5">
                  {T.switchRole}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_ROLES.map(r => {
                    const Icon = r.icon
                    const isCurrent = user?.role === r.id
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleSwitchRole(r)}
                        className={clsx(
                          'h-10 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1',
                          isCurrent
                            ? 'bg-[#6B1D2A] border-[#6B1D2A] text-[#FFF8EA]'
                            : 'bg-[#FBF3E4] border-[#E8D8BD] text-[#49372B]'
                        )}
                      >
                        <Icon size={12} /> {(T.roles?.[r.id] || r.label).split(' ')[0]}
                      </button>
                    )
                  })}
                </div>
              </div>

              {onChangeLanguage && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#816D60]">{T.language}</span>
                  <LanguageSelector value={activeLang} onChange={onChangeLanguage} compact />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); onOpenGuide() }}
                    className="h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] text-xs font-semibold text-[#49372B] flex items-center justify-center gap-1.5"
                  >
                    <HelpCircle size={14} className="text-[#6B1D2A]" /> {T.quickGuide}
                  </button>
                )}
                <Link
                  to="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-10 rounded-lg border border-[#E8D8BD] bg-[#FBF3E4] text-xs font-semibold text-[#49372B] flex items-center justify-center gap-1.5"
                >
                  <Settings size={14} className="text-[#6B1D2A]" /> {T.settings}
                </Link>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 text-[#816D60]">
                <Link to="/" onClick={() => setMobileMenuOpen(false)} className="font-bold text-[#6B1D2A] inline-flex items-center gap-1">
                  <Sparkles size={12} className="text-[#C07D18]" /> {T.archHub}
                </Link>
                <div className="flex gap-3">
                  <Link to="/privacy" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#49372B]">{T.privacy}</Link>
                  <Link to="/terms" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#49372B]">{T.terms}</Link>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-8 py-5 pb-24 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        {navItems.length > 0 && (
          <nav
            aria-label="Mobile navigation"
            className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFF8EA] border-t border-[#E8D8BD] px-2 py-1.5 safe-bottom"
          >
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(4, navItems.length)}, minmax(0, 1fr))` }}>
              {navItems.slice(0, 4).map(item => {
                const Icon = item.icon
                const active = activeNav === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={clsx(
                      'relative flex flex-col items-center justify-center py-1.5 px-1 rounded-lg text-[11px] font-semibold min-h-[48px] transition-colors',
                      active ? 'text-[#6B1D2A] bg-[#F3E3C3]/80 font-bold' : 'text-[#816D60]'
                    )}
                  >
                    {Icon && <Icon size={18} className="mb-0.5" />}
                    <span className="truncate max-w-full">{item.shortLabel || item.label}</span>
                    {item.badge != null && item.badge > 0 && (
                      <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#C07D18] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}
