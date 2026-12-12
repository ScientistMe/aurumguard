import { useQuery } from '@tanstack/react-query'
import {
  DollarSign, TrendingUp, Users, BarChart3,
  ArrowUpRight, ArrowDownRight, Minus, Zap, Crown, Star,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getAdminRevenue } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { RevenueStats, SubscriptionEvent } from '../types'
import clsx from 'clsx'

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n)

const fmtDec = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)

const EVENT_META: Record<string, { label: string; color: string; bg: string }> = {
  new_subscription: { label: 'New',       color: 'text-cyber-green',  bg: 'bg-cyber-green/10 border-cyber-green/25' },
  renewal:          { label: 'Renewal',   color: 'text-cyber-cyan',   bg: 'bg-cyber-cyan/10 border-cyber-cyan/25' },
  upgrade:          { label: 'Upgrade',   color: 'text-gold-400',     bg: 'bg-gold-500/10 border-gold-500/25' },
  downgrade:        { label: 'Downgrade', color: 'text-slate-400',    bg: 'bg-white/5 border-white/10' },
  cancel:           { label: 'Cancel',    color: 'text-cyber-red',    bg: 'bg-cyber-red/10 border-cyber-red/25' },
  reactivate:       { label: 'Return',    color: 'text-cyber-purple', bg: 'bg-cyber-purple/10 border-cyber-purple/25' },
}

const TIER_ICON: Record<string, LucideIcon> = {
  free: Star, pro: Zap, premium: Crown,
}

const TIER_COLOR: Record<string, string> = {
  free: 'text-slate-400', pro: 'text-cyber-cyan', premium: 'text-gold-400',
}

/* ── Revenue bar chart ─────────────────────────────────────────── */
function RevenueChart({ data }: { data: RevenueStats['monthly'] }) {
  const max = Math.max(...data.map(d => d.revenue), 1)
  const now = new Date().toISOString().slice(0, 7)

  return (
    <div className="glass-static rounded-2xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">Monthly Revenue</h3>
          <p className="text-xs text-slate-500 mt-0.5">Last 12 months</p>
        </div>
        <BarChart3 className="w-5 h-5 text-slate-600" strokeWidth={1.5} />
      </div>

      <div className="flex items-end gap-1.5 h-40">
        {data.map(d => {
          const pct = (d.revenue / max) * 100
          const isCurrent = d.month === now
          return (
            <div key={d.month} className="flex-1 flex flex-col items-center gap-1 group">
              <div className="w-full relative flex flex-col justify-end" style={{ height: '128px' }}>
                {d.revenue > 0 && (
                  <div className="absolute bottom-0 left-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity text-center">
                    <span className="text-[10px] font-mono text-gold-400 bg-black/60 px-1 py-0.5 rounded">
                      {fmt(d.revenue)}
                    </span>
                  </div>
                )}
                <div
                  className={clsx(
                    'w-full rounded-t-sm transition-all duration-500',
                    isCurrent
                      ? 'bg-gold-500/70 group-hover:bg-gold-500'
                      : 'bg-white/15 group-hover:bg-white/25',
                  )}
                  style={{ height: `${Math.max(pct, d.revenue > 0 ? 4 : 1)}%` }}
                />
              </div>
              <span className={clsx('text-[9px] font-mono', isCurrent ? 'text-gold-400' : 'text-slate-600')}>
                {d.label}
              </span>
            </div>
          )
        })}
      </div>

      {/* Upgrade / new sub markers */}
      <div className="flex items-center gap-4 mt-4 pt-4 border-t border-white/5">
        <span className="flex items-center gap-1.5 text-xs text-cyber-green">
          <span className="w-2 h-2 rounded-full bg-cyber-green" />
          New subscriptions
        </span>
        <span className="flex items-center gap-1.5 text-xs text-gold-400">
          <span className="w-2 h-2 rounded-full bg-gold-400" />
          Upgrades
        </span>
      </div>
    </div>
  )
}

/* ── Tier breakdown ────────────────────────────────────────────── */
function TierBreakdown({ byTier, totalMrr }: { byTier: RevenueStats['by_tier']; totalMrr: number }) {
  const tiers = ['premium', 'pro', 'free'] as const
  return (
    <div className="glass-static rounded-2xl p-6">
      <h3 className="text-sm font-semibold text-slate-200 mb-5">Revenue by Plan</h3>
      <div className="space-y-4">
        {tiers.map(t => {
          const d = byTier[t] ?? { count: 0, mrr: 0 }
          const pct = totalMrr > 0 ? (d.mrr / totalMrr) * 100 : 0
          const Icon = TIER_ICON[t]
          return (
            <div key={t}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <Icon className={clsx('w-4 h-4', TIER_COLOR[t])} strokeWidth={1.5} />
                  <span className={clsx('text-sm font-semibold capitalize', TIER_COLOR[t])}>{t}</span>
                  <span className="text-xs text-slate-500">{d.count} users</span>
                </div>
                <span className="text-sm font-mono font-semibold text-slate-200">{fmt(d.mrr)}/mo</span>
              </div>
              <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div
                  className={clsx(
                    'h-full rounded-full transition-all duration-700',
                    t === 'premium' ? 'bg-gold-500' : t === 'pro' ? 'bg-cyber-cyan' : 'bg-white/10',
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ── Recent events table ───────────────────────────────────────── */
function EventsTable({ events }: { events: SubscriptionEvent[] }) {
  if (events.length === 0)
    return (
      <div className="glass-static rounded-2xl py-12 text-center">
        <p className="text-slate-500 text-sm">No transactions yet</p>
      </div>
    )

  return (
    <div className="glass-static rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Recent Transactions</h3>
        <span className="text-xs text-slate-500">{events.length} events</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-white/5 text-slate-500">
              <th className="text-left px-5 py-3 font-medium">User</th>
              <th className="text-left px-4 py-3 font-medium">Event</th>
              <th className="text-left px-4 py-3 font-medium">Plan</th>
              <th className="text-right px-4 py-3 font-medium">Amount</th>
              <th className="text-right px-5 py-3 font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {events.map(e => {
              const meta = EVENT_META[e.event_type] ?? { label: e.event_type, color: 'text-slate-400', bg: 'bg-white/5 border-white/10' }
              return (
                <tr key={e.id} className="hover:bg-white/3 transition-colors">
                  <td className="px-5 py-3 font-mono text-slate-300 max-w-[180px] truncate">{e.user_email}</td>
                  <td className="px-4 py-3">
                    <span className={clsx('text-[10px] font-semibold px-2 py-0.5 rounded-full border', meta.bg, meta.color)}>
                      {meta.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {e.from_tier && (
                        <>
                          <span className={clsx('capitalize text-slate-500', TIER_COLOR[e.from_tier])}>{e.from_tier}</span>
                          <span className="text-slate-600">→</span>
                        </>
                      )}
                      <span className={clsx('capitalize font-medium', TIER_COLOR[e.to_tier])}>{e.to_tier}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-cyber-green">
                    {e.amount > 0 ? `+${fmtDec(e.amount)}` : '—'}
                  </td>
                  <td className="px-5 py-3 text-right text-slate-500 font-mono">
                    {new Date(e.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ── Main page ─────────────────────────────────────────────────── */
export const Revenue = () => {
  const { t } = useTranslation()
  const { data, isLoading } = useQuery<RevenueStats>({
    queryKey: ['admin-revenue'],
    queryFn: getAdminRevenue,
    staleTime: 30_000,
  })

  if (isLoading || !data)
    return (
      <Layout>
        <PageHeader title={t('revenue.title')} subtitle={t('revenue.mrrDesc')} />
        <div className="flex justify-center py-24">
          <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
        </div>
      </Layout>
    )

  const g = data.growth
  const growthPositive = g.mom_growth_pct > 0
  const GrowthIcon = g.mom_growth_pct > 0 ? ArrowUpRight : g.mom_growth_pct < 0 ? ArrowDownRight : Minus

  const kpis = [
    {
      label: 'MRR',
      value: fmt(data.mrr),
      sub: 'Monthly recurring',
      color: 'text-gold-400',
      icon: DollarSign as LucideIcon,
      glow: 'shadow-[0_0_20px_rgba(245,158,11,0.12)]',
    },
    {
      label: 'ARR',
      value: fmt(data.arr),
      sub: 'Annual run rate',
      color: 'text-cyber-cyan',
      icon: TrendingUp as LucideIcon,
      glow: '',
    },
    {
      label: 'Total Revenue',
      value: fmt(data.total_revenue),
      sub: 'All time',
      color: 'text-cyber-green',
      icon: BarChart3 as LucideIcon,
      glow: '',
    },
    {
      label: 'Paying Users',
      value: data.paying_users,
      sub: 'Pro + Premium',
      color: 'text-cyber-purple',
      icon: Users as LucideIcon,
      glow: '',
    },
    {
      label: 'ARPU',
      value: fmtDec(data.arpu),
      sub: 'Per paying user/mo',
      color: 'text-gold-400',
      icon: DollarSign as LucideIcon,
      glow: '',
    },
    {
      label: 'MoM Growth',
      value: `${g.mom_growth_pct > 0 ? '+' : ''}${g.mom_growth_pct}%`,
      sub: 'vs previous month',
      color: growthPositive ? 'text-cyber-green' : g.mom_growth_pct < 0 ? 'text-cyber-red' : 'text-slate-400',
      icon: GrowthIcon as LucideIcon,
      glow: '',
    },
  ]

  return (
    <Layout>
      <PageHeader
        title={t('revenue.title')}
        subtitle={`${t('revenue.mrr')} ${fmt(data.mrr)} · ${t('revenue.arr')} ${fmt(data.arr)}`}
      />

      <div className="px-8 pb-8 page-enter space-y-6">
        {/* KPI grid */}
        <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
          {kpis.map(({ label, value, sub, color, icon: Icon, glow }) => (
            <div key={label} className={clsx('glass rounded-xl p-5 ticker-in border border-white/5', glow)}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="label-xs mb-2">{label}</p>
                  <p className={clsx('text-3xl font-bold font-mono', color)}>{value}</p>
                  <p className="text-xs text-slate-500 mt-1">{sub}</p>
                </div>
                <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center">
                  <Icon className={clsx('w-5 h-5', color)} strokeWidth={1.5} />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* This month summary */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Revenue this month', value: fmt(g.revenue_this_month), color: 'text-gold-400' },
            { label: 'New subscriptions',  value: g.new_this_month,           color: 'text-cyber-green' },
            { label: 'Churned',            value: g.churned_this_month,        color: g.churned_this_month > 0 ? 'text-cyber-red' : 'text-slate-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="glass-static rounded-xl p-4 text-center">
              <p className="label-xs mb-1">{label}</p>
              <p className={clsx('text-2xl font-bold font-mono', color)}>{value}</p>
            </div>
          ))}
        </div>

        {/* Chart + Tier breakdown */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-2">
            <RevenueChart data={data.monthly} />
          </div>
          <TierBreakdown byTier={data.by_tier} totalMrr={data.mrr} />
        </div>

        {/* Transactions */}
        <EventsTable events={data.recent_events} />
      </div>
    </Layout>
  )
}
