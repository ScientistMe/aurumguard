import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Users, ShoppingCart, GitBranch, Target, TrendingUp,
  Search, Shield, Ban, ChevronUp, ChevronDown,
  RefreshCw, Crown, Zap, CheckCircle, XCircle,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getAdminStats, getAdminUsers, patchAdminUser, getAdminOrders } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { AdminStats, AdminUser, AdminOrder } from '../types'
import clsx from 'clsx'

const TIER_OPTS = ['free', 'pro', 'premium']
const STATUS_OPTS = ['', 'submitted', 'pending_confirmation', 'canceled', 'expired']

const tierIcon = (t: string) => {
  if (t === 'premium') return <Crown className="w-3.5 h-3.5 text-cyber-purple" />
  if (t === 'pro')     return <Zap className="w-3.5 h-3.5 text-cyber-cyan" />
  return <Shield className="w-3.5 h-3.5 text-slate-500" />
}

const tierClass: Record<string, string> = {
  free:    'bg-slate-700/40 text-slate-400 border-slate-600/30',
  pro:     'bg-cyber-cyan/10 text-cyber-cyan border-cyber-cyan/25',
  premium: 'bg-cyber-purple/10 text-cyber-purple border-cyber-purple/25',
}

/* ── Stat card ────────────────────────────────────────────────── */
const BigStat = ({
  label, value, sub, color = 'text-gold-400',
  icon: Icon,
}: {
  label: string; value: number | string; sub?: string
  color?: string; icon: LucideIcon
}) => (
  <div className="glass rounded-xl p-5 ticker-in">
    <div className="flex items-start justify-between">
      <div>
        <p className="label-xs mb-2">{label}</p>
        <p className={`text-3xl font-bold font-mono ${color}`}>{value}</p>
        {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
      </div>
      <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center">
        <Icon className={`w-5 h-5 ${color}`} strokeWidth={1.5} />
      </div>
    </div>
  </div>
)

/* ── Mini bar chart per tier ──────────────────────────────────── */
const TierBars = ({ byTier, total }: { byTier: Record<string, number>; total: number }) => (
  <div className="glass-static rounded-xl p-5">
    <p className="label-xs mb-4">Users by Tier</p>
    <div className="space-y-3">
      {TIER_OPTS.map(t => {
        const n = byTier[t] ?? 0
        const pct = total > 0 ? (n / total) * 100 : 0
        return (
          <div key={t} className="space-y-1">
            <div className="flex justify-between items-center text-xs">
              <span className="capitalize text-slate-400 flex items-center gap-1.5">
                {tierIcon(t)} {t}
              </span>
              <span className="font-mono text-slate-300">{n}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${pct}%`,
                  background: t === 'premium' ? '#8b5cf6' : t === 'pro' ? '#22d3ee' : '#475569',
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  </div>
)

/* ── Order status pills ───────────────────────────────────────── */
const StatusMap: Record<string, string> = {
  submitted:             'text-cyber-green bg-cyber-green/10 border-cyber-green/20',
  pending_confirmation:  'text-gold-400 bg-gold-500/10 border-gold-500/20',
  canceled:              'text-slate-500 bg-white/5 border-white/8',
  expired:               'text-slate-500 bg-white/5 border-white/8',
}

/* ── User row ─────────────────────────────────────────────────── */
const UserRow = ({ user, onPatch }: { user: AdminUser; onPatch: (id: string, p: object) => void }) => {
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      <tr className="border-b border-white/5 hover:bg-white/3 transition-colors cursor-pointer" onClick={() => setExpanded(e => !e)}>
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <div className={clsx('w-2 h-2 rounded-full shrink-0', user.is_active ? 'bg-cyber-green' : 'bg-cyber-red')} />
            <span className="text-sm text-slate-200 truncate max-w-[180px]">{user.email}</span>
            {user.is_admin && <Shield className="w-3.5 h-3.5 text-cyber-purple shrink-0" />}
          </div>
        </td>
        <td className="px-4 py-3">
          <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-full border capitalize flex items-center gap-1.5 w-fit', tierClass[user.tier] ?? tierClass.free)}>
            {tierIcon(user.tier)} {user.tier}
          </span>
        </td>
        <td className="px-4 py-3 text-xs text-slate-500 font-mono capitalize">{user.risk_profile}</td>
        <td className="px-4 py-3 text-xs text-slate-500 font-mono">{user.referral_code ?? '—'}</td>
        <td className="px-4 py-3 text-xs text-slate-500 font-mono">
          {new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
        </td>
        <td className="px-4 py-3">
          {expanded ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-white/5 bg-white/2">
          <td colSpan={6} className="px-6 py-4">
            <div className="flex flex-wrap gap-3 items-center">
              <span className="label-xs">Change tier:</span>
              {TIER_OPTS.map(t => (
                <button
                  key={t}
                  onClick={() => onPatch(user.id, { tier: t })}
                  className={clsx(
                    'text-xs px-3 py-1.5 rounded-lg border capitalize font-semibold transition-all duration-200',
                    user.tier === t
                      ? (tierClass[t] ?? '') + ' ring-1 ring-offset-1'
                      : 'border-white/10 text-slate-500 hover:border-white/20 hover:text-slate-300',
                  )}
                >
                  {t}
                </button>
              ))}

              <div className="gold-line w-px h-6 mx-1 bg-white/10" />

              <button
                onClick={() => onPatch(user.id, { is_active: !user.is_active })}
                className={clsx(
                  'text-xs px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-all duration-200',
                  user.is_active
                    ? 'border-cyber-red/30 text-cyber-red hover:bg-cyber-red/10'
                    : 'border-cyber-green/30 text-cyber-green hover:bg-cyber-green/10',
                )}
              >
                {user.is_active ? <><Ban className="w-3.5 h-3.5" /> Ban</> : <><CheckCircle className="w-3.5 h-3.5" /> Unban</>}
              </button>

              <button
                onClick={() => onPatch(user.id, { is_admin: !user.is_admin })}
                className={clsx(
                  'text-xs px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-all duration-200',
                  user.is_admin
                    ? 'border-cyber-purple/40 text-cyber-purple bg-cyber-purple/10'
                    : 'border-white/10 text-slate-500 hover:border-cyber-purple/30 hover:text-cyber-purple',
                )}
              >
                <Shield className="w-3.5 h-3.5" />
                {user.is_admin ? 'Revoke Admin' : 'Make Admin'}
              </button>

              {user.referred_by_code && (
                <span className="text-xs text-slate-500 ml-2">
                  Referred by: <span className="font-mono text-gold-400/70">{user.referred_by_code}</span>
                </span>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

/* ── Main component ───────────────────────────────────────────── */
export const AdminPanel = () => {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const [search, setSearch]         = useState('')
  const [tierFilter, setTierFilter] = useState('')
  const [orderStatus, setOrderStatus] = useState('')
  const [tab, setTab]               = useState<'users' | 'orders'>('users')

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } =
    useQuery<AdminStats>({ queryKey: ['admin-stats'], queryFn: getAdminStats, staleTime: 30_000 })

  const { data: users = [], isLoading: usersLoading } = useQuery<AdminUser[]>({
    queryKey: ['admin-users', search, tierFilter],
    queryFn: () => getAdminUsers({ limit: 100, search, tier_filter: tierFilter }),
    staleTime: 15_000,
  })

  const { data: orders = [], isLoading: ordersLoading } = useQuery<AdminOrder[]>({
    queryKey: ['admin-orders', orderStatus],
    queryFn: () => getAdminOrders({ limit: 100, status_filter: orderStatus }),
    enabled: tab === 'orders',
    staleTime: 15_000,
  })

  const patchMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: object }) => patchAdminUser(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] })
      qc.invalidateQueries({ queryKey: ['admin-stats'] })
    },
  })

  return (
    <Layout>
      <PageHeader
        title={t('admin.title')}
        subtitle={t('admin.overview')}
        action={
          <button onClick={() => refetchStats()} className="btn-ghost py-2">
            <RefreshCw className={clsx('w-4 h-4', statsLoading && 'animate-spin')} />
          </button>
        }
      />

      <div className="px-8 pb-8 page-enter space-y-6">
        {/* Stats row */}
        {statsLoading ? (
          <div className="flex justify-center py-8">
            <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
          </div>
        ) : stats ? (
          <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              <BigStat label="Total Users"    value={stats.users.total}     sub={`+${stats.users.new_today} today`}   icon={Users}        color="text-gold-400" />
              <BigStat label="Total Orders"   value={stats.orders.total}    sub={`${stats.orders.today} today`}       icon={ShoppingCart} color="text-cyber-cyan" />
              <BigStat label="Total Referrals" value={stats.referrals.total} sub={`${stats.referrals.converted} converted`} icon={GitBranch} color="text-cyber-green" />
              <BigStat label="Goals"          value={stats.goals.total}     sub={`${stats.goals.completed} completed`} icon={Target}      color="text-cyber-purple" />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              {/* Tier bars */}
              <TierBars byTier={stats.users.by_tier} total={stats.users.total} />

              {/* Order status */}
              <div className="glass-static rounded-xl p-5">
                <p className="label-xs mb-4">Orders by Status</p>
                <div className="space-y-2">
                  {Object.entries(stats.orders.by_status).map(([s, n]) => (
                    <div key={s} className="flex items-center justify-between">
                      <span className={clsx('text-xs px-2 py-0.5 rounded-full border capitalize', StatusMap[s] ?? StatusMap.canceled)}>
                        {s.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-sm text-slate-300">{n}</span>
                    </div>
                  ))}
                  {Object.keys(stats.orders.by_status).length === 0 && (
                    <p className="text-xs text-slate-600 text-center py-4">No orders yet</p>
                  )}
                </div>
              </div>

              {/* Referral stats */}
              <div className="glass-static rounded-xl p-5">
                <p className="label-xs mb-4">Referral Breakdown</p>
                <div className="space-y-3">
                  {[
                    { label: 'Level 1 (direct)',   value: stats.referrals.level1,    color: 'text-cyber-green' },
                    { label: 'Level 2 (indirect)', value: stats.referrals.level2,    color: 'text-cyber-cyan' },
                    { label: 'Converted',          value: stats.referrals.converted, color: 'text-gold-400' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex justify-between items-center">
                      <span className="text-xs text-slate-500">{label}</span>
                      <span className={`font-mono font-semibold ${color}`}>{value}</span>
                    </div>
                  ))}
                  <div className="gold-line mt-1" />
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-400 font-semibold">Users this month</span>
                    <span className="font-mono font-semibold text-slate-200">{stats.users.new_month}</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : null}

        {/* Tab switcher */}
        <div className="flex gap-1 p-1 bg-space-800/60 rounded-xl w-fit border border-white/8">
          {(['users', 'orders'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 capitalize',
                tab === t
                  ? 'bg-gold-500/15 text-gold-400 border border-gold-500/25'
                  : 'text-slate-500 hover:text-slate-300',
              )}
            >
              {t === 'users' ? <Users className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
              {t}
            </button>
          ))}
        </div>

        {/* Users table */}
        {tab === 'users' && (
          <div className="glass-static rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/5 flex items-center gap-3 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search by email…"
                  className="input-dark pl-9 py-2 text-sm"
                />
              </div>
              <select value={tierFilter} onChange={e => setTierFilter(e.target.value)} className="input-dark py-2 text-sm w-36">
                <option value="">All tiers</option>
                {TIER_OPTS.map(t => <option key={t} value={t} className="capitalize">{t}</option>)}
              </select>
              <span className="text-xs text-slate-500 font-mono">{users.length} users</span>
            </div>

            {usersLoading ? (
              <div className="py-12 flex justify-center">
                <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/5">
                      {['Email', 'Tier', 'Profile', 'Ref. Code', 'Joined', ''].map(h => (
                        <th key={h} className="px-4 py-3 text-left label-xs">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <UserRow
                        key={u.id}
                        user={u}
                        onPatch={(id, payload) => patchMut.mutate({ id, payload })}
                      />
                    ))}
                  </tbody>
                </table>
                {users.length === 0 && (
                  <div className="py-12 text-center text-slate-500 text-sm">No users found</div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Orders table */}
        {tab === 'orders' && (
          <div className="glass-static rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/5 flex items-center gap-3">
              <select value={orderStatus} onChange={e => setOrderStatus(e.target.value)} className="input-dark py-2 text-sm w-52">
                <option value="">All statuses</option>
                {STATUS_OPTS.filter(Boolean).map(s => (
                  <option key={s} value={s} className="capitalize">{s.replace('_', ' ')}</option>
                ))}
              </select>
              <span className="text-xs text-slate-500 font-mono">{orders.length} orders</span>
            </div>

            {ordersLoading ? (
              <div className="py-12 flex justify-center">
                <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/5">
                      {['User', 'Symbol', 'Side', 'Qty', 'Price', 'Risk', 'Status', 'Date'].map(h => (
                        <th key={h} className="px-4 py-3 text-left label-xs">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o: AdminOrder) => (
                      <tr key={o.id} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                        <td className="px-4 py-3 text-xs text-slate-400 truncate max-w-[140px]">{o.user_email}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-200">{o.symbol}</td>
                        <td className="px-4 py-3">
                          <span className={clsx('text-xs font-bold uppercase', o.side === 'buy' ? 'text-cyber-green' : 'text-cyber-red')}>
                            {o.side}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-300">{o.quantity}</td>
                        <td className="px-4 py-3 font-mono text-slate-400">
                          {o.estimated_price != null ? `$${o.estimated_price.toFixed(4)}` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className={o.risk_status === 'approved' ? 'risk-approved' : 'risk-rejected'}>
                            {o.risk_status === 'approved' ? '✓' : '✗'} {o.risk_status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={clsx('text-xs px-2 py-0.5 rounded-full border capitalize', StatusMap[o.status] ?? StatusMap.canceled)}>
                            {o.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 font-mono">
                          {new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {orders.length === 0 && (
                  <div className="py-12 text-center text-slate-500 text-sm">No orders found</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  )
}
