import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LogOut, MapPin, Settings, Menu, X, HelpCircle } from 'lucide-react'
import clsx from 'clsx'
import { Logo } from './Logo'
import { RoleBadge } from './RoleBadge'
import { LanguageSelector } from './LanguageSelector'

/**
 * Unified SHILPI application shell:
 *  - Desktop (>=1024px): 252px left sidebar + sticky top bar + max-w-7xl workspace
 *  - Mobile (<1024px): compact top bar + bottom navigation bar + slide-out menu for secondary items
 *  - Zero dead links: every nav item routes cleanly to activeSection or a real route.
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
  onLogout,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleNavClick = (id) => {
    onSelectNav?.(id)
    setMobileMenuOpen(false)
  }

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[#F5F5F0] text-charcoal">
      {/* Desktop Left Sidebar (252px) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 bg-white border-r border-[#E3E5DF] sticky top-0 h-dvh">
        <div className="p-5 border-b border-[#E3E5DF]">
          <Logo size="md" showTagline />
        </div>

        {/* Project / Site block */}
        <div className="px-4 py-3.5 border-b border-[#E3E5DF] bg-[#FAF9F6]">
          <p className="text-[11px] font-semibold text-slateMuted mb-1">Active Project</p>
          {sites.length > 1 && onSelectSite ? (
            <select
              value={selectedSiteId || ''}
              onChange={e => onSelectSite(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-[#E3E5DF] bg-white px-2.5 text-xs font-bold text-charcoal"
            >
              {sites.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          ) : (
            <div className="flex items-center gap-1.5 text-sm font-bold text-charcoal">
              <MapPin size={14} className="text-forest-500 shrink-0" />
              <span className="truncate">{siteName || user?.site_name || 'Authorized Site'}</span>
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
                  'w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors text-left',
                  active
                    ? 'bg-forest-500 text-white shadow-sm'
                    : 'text-charcoal hover:bg-[#F5F5F0]'
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {Icon && <Icon size={16} className="shrink-0" />}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge != null && item.badge > 0 && (
                  <span className={clsx(
                    'px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums',
                    active ? 'bg-white/20 text-white' : 'bg-brass-100 text-brass-700'
                  )}>
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Bottom Profile & Utility Links */}
        <div className="p-4 border-t border-[#E3E5DF] space-y-2.5 bg-[#FAF9F6]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-charcoal truncate">{user?.name}</p>
              <RoleBadge role={user?.role} compact className="mt-1" />
            </div>
          </div>

          <div className="flex items-center gap-1.5 pt-1">
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E5DF] bg-white hover:bg-[#F5F5F0] text-xs font-semibold text-charcoal"
              >
                <HelpCircle size={13} /> Guide
              </button>
            )}
            <Link
              to="/account"
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E5DF] bg-white hover:bg-[#F5F5F0] text-xs font-semibold text-charcoal"
            >
              <Settings size={13} /> Account
            </Link>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-[#E3E5DF] bg-white hover:bg-red-50 hover:text-red-700 text-slateMuted"
            >
              <LogOut size={15} />
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slateMuted pt-1">
            <Link to="/privacy" className="hover:text-charcoal">Privacy</Link>
            <Link to="/terms" className="hover:text-charcoal">Terms</Link>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-[#E3E5DF] px-4 lg:px-8 py-2.5 safe-top">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            {/* Mobile Brand + Project */}
            <div className="flex items-center gap-2.5 min-w-0 lg:hidden">
              <Logo size="sm" />
              <div className="min-w-0 border-l border-[#E3E5DF] pl-2.5">
                <p className="text-xs font-bold text-charcoal truncate">
                  {siteName || user?.site_name || 'SHILPI'}
                </p>
                <p className="text-[11px] text-slateMuted truncate">{user?.name}</p>
              </div>
            </div>

            {/* Desktop Project + Role context */}
            <div className="hidden lg:flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slateMuted">
                <MapPin size={13} className="text-forest-500" />
                <strong className="text-charcoal">{siteName || user?.site_name || 'Authorized Site'}</strong>
              </span>
              <RoleBadge role={user?.role} />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerRight}
              {onChangeLanguage && (
                <div className="hidden sm:block">
                  <LanguageSelector value={language} onChange={onChangeLanguage} compact />
                </div>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(v => !v)}
                aria-label="Open workspace menu"
                className="lg:hidden p-2 rounded-lg border border-[#E3E5DF] bg-[#F5F5F0] text-charcoal"
              >
                {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer Menu */}
          {mobileMenuOpen && (
            <div className="lg:hidden mt-2.5 pt-3 border-t border-[#E3E5DF] space-y-3 pb-1">
              {onChangeLanguage && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slateMuted">Language</span>
                  <LanguageSelector value={language} onChange={onChangeLanguage} compact />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); onOpenGuide() }}
                    className="h-10 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] text-xs font-semibold text-charcoal flex items-center justify-center gap-1.5"
                  >
                    <HelpCircle size={14} /> Quick Guide
                  </button>
                )}
                <Link
                  to="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-10 rounded-lg border border-[#E3E5DF] bg-[#FAF9F6] text-xs font-semibold text-charcoal flex items-center justify-center gap-1.5"
                >
                  <Settings size={14} /> Account Settings
                </Link>
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <div className="flex gap-3 text-slateMuted">
                  <Link to="/privacy" onClick={() => setMobileMenuOpen(false)} className="hover:text-charcoal">Privacy</Link>
                  <Link to="/terms" onClick={() => setMobileMenuOpen(false)} className="hover:text-charcoal">Terms</Link>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-bold"
                >
                  <LogOut size={13} /> Sign Out
                </button>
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
            className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E3E5DF] px-2 py-1.5 safe-bottom"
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
                      active ? 'text-forest-500 bg-forest-50' : 'text-slateMuted'
                    )}
                  >
                    {Icon && <Icon size={18} className="mb-0.5" />}
                    <span className="truncate max-w-full">{item.shortLabel || item.label}</span>
                    {item.badge != null && item.badge > 0 && (
                      <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-brass-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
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
