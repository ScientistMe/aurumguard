import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, ShoppingCart, Radar, Target,
  Settings, LogOut, Hexagon, ChevronRight, Shield, Gift, DollarSign, Brain, Bot, Sparkles, CreditCard, PieChart, Eye, FlaskConical, Newspaper, FileText,
} from 'lucide-react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import LanguageSwitcher from './LanguageSwitcher'

const tierClass: Record<string, string> = {
  free:    'badge-tier-free',
  pro:     'badge-tier-pro',
  premium: 'badge-tier-premium',
}

export const Sidebar = () => {
  const { user, tier, isAdmin, logout } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()

  const nav = [
    { to: '/dashboard',    icon: LayoutDashboard, label: t('nav.dashboard'),  tiers: null,                tourId: 'tour-dashboard' },
    { to: '/portfolio',    icon: PieChart,        label: t('nav.portfolio'),  tiers: null,                tourId: 'tour-portfolio' },
    { to: '/watchlist',    icon: Eye,             label: t('nav.watchlist'),  tiers: null,                tourId: null },
    { to: '/backtest',     icon: FlaskConical,    label: t('nav.backtest'),   tiers: ['pro', 'premium'],  tourId: null },
    { to: '/news',         icon: Newspaper,       label: t('nav.news'),       tiers: null,                tourId: null },
    { to: '/tax',          icon: FileText,        label: t('nav.tax'),        tiers: ['pro', 'premium'],  tourId: null },
    { to: '/suggestions',  icon: Brain,           label: t('nav.aiSuggest'),  tiers: null,                tourId: null },
    { to: '/orders',       icon: ShoppingCart,    label: t('nav.orders'),     tiers: null,                tourId: 'tour-orders' },
    { to: '/signals',      icon: Radar,           label: t('nav.signals'),    tiers: null,                tourId: 'tour-signals' },
    { to: '/goals',        icon: Target,          label: t('nav.goals'),      tiers: null,                tourId: null },
    { to: '/agent',        icon: Bot,             label: t('nav.agent'),      tiers: ['pro', 'premium'],  tourId: 'tour-agent' },
    { to: '/ai-analysis',  icon: Sparkles,        label: t('nav.aiAnalysis'), tiers: ['pro', 'premium'],  tourId: 'tour-ai-analysis' },
    { to: '/referral',     icon: Gift,            label: t('nav.referral'),   tiers: null,                tourId: null },
  ]

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <aside className="flex flex-col w-60 shrink-0 h-screen glass-static border-r border-gold-500/10 z-10 relative">
      {/* Logo */}
      <div id="tour-logo" className="flex items-center gap-3 px-5 py-6 border-b border-gold-500/10">
        <div className="relative">
          <Hexagon className="w-9 h-9 text-gold-500" strokeWidth={1.5} />
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-gold-400 tracking-wide">
            AG
          </span>
        </div>
        <div>
          <p className="text-sm font-bold text-gold-400 tracking-wider">AurumGuard</p>
          <p className="text-[10px] text-slate-500 uppercase tracking-widest">AI Trading</p>
        </div>
      </div>

      {/* Navigation */}
      <nav id="tour-nav" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {nav.map(({ to, icon: Icon, label, tiers, tourId }) => {
          const locked = tiers !== null && !tiers.includes(tier)
          return (
            <NavLink
              key={to}
              id={tourId ?? undefined}
              to={to}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group',
                  isActive
                    ? 'bg-gold-500/12 text-gold-400 border border-gold-500/25'
                    : locked
                    ? 'text-slate-600 border border-transparent cursor-default pointer-events-none'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={clsx('w-4 h-4 transition-colors',
                      isActive ? 'text-gold-400' :
                      locked ? 'text-slate-700' :
                      'text-slate-500 group-hover:text-slate-300'
                    )}
                    strokeWidth={isActive ? 2 : 1.5}
                  />
                  <span>{label}</span>
                  {locked && <span className="ml-auto text-[10px] text-slate-700">PRO</span>}
                  {isActive && !locked && <ChevronRight className="w-3.5 h-3.5 ml-auto text-gold-500/60" />}
                </>
              )}
            </NavLink>
          )
        })}

        <div className="gold-line my-3" />

        {isAdmin && (
          <NavLink
            to="/revenue"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group',
                isActive
                  ? 'bg-cyber-green/12 text-cyber-green border border-cyber-green/25'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent',
              )
            }
          >
            {({ isActive }) => (
              <>
                <DollarSign className={clsx('w-4 h-4', isActive ? 'text-cyber-green' : 'text-slate-500')} strokeWidth={1.5} />
                <span>{t('nav.revenue')}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto text-cyber-green/60" />}
              </>
            )}
          </NavLink>
        )}

        {isAdmin && (
          <NavLink
            to="/admin/billing"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group',
                isActive
                  ? 'bg-gold-500/12 text-gold-400 border border-gold-500/25'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent',
              )
            }
          >
            {({ isActive }) => (
              <>
                <CreditCard className={clsx('w-4 h-4', isActive ? 'text-gold-400' : 'text-slate-500')} strokeWidth={1.5} />
                <span>{t('nav.adminBilling')}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto text-gold-500/60" />}
              </>
            )}
          </NavLink>
        )}

        {isAdmin && (
          <NavLink
            to="/admin"
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group',
                isActive
                  ? 'bg-cyber-purple/12 text-cyber-purple border border-cyber-purple/25'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Shield className={clsx('w-4 h-4', isActive ? 'text-cyber-purple' : 'text-slate-500')} strokeWidth={1.5} />
                <span>{t('nav.admin')}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto text-cyber-purple/60" />}
              </>
            )}
          </NavLink>
        )}

        <NavLink
          to="/settings"
          className={({ isActive }) =>
            clsx(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group',
              isActive
                ? 'bg-gold-500/12 text-gold-400 border border-gold-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent',
            )
          }
        >
          {({ isActive }) => (
            <>
              <Settings className={clsx('w-4 h-4', isActive ? 'text-gold-400' : 'text-slate-500')} strokeWidth={1.5} />
              <span>{t('nav.settings')}</span>
            </>
          )}
        </NavLink>
      </nav>

      {/* User card */}
      <div className="p-3 border-t border-gold-500/10">
        <div className="glass rounded-xl p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200 truncate">{user?.email ?? '—'}</p>
              <p className="text-[10px] text-slate-500 mt-0.5 capitalize">{user?.risk_profile ?? ''} profile</p>
            </div>
            <span id="tour-tier" className={clsx('shrink-0 capitalize', tierClass[tier] ?? 'badge-tier-free')}>
              {t(`tier.${tier}`)}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 text-xs text-slate-500 hover:text-cyber-red transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t('nav.logout')}
            </button>
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </aside>
  )
}
