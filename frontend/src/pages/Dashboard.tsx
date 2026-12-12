import { useQuery } from '@tanstack/react-query'
import {
  ShoppingCart, Key, Target, TrendingUp,
  ArrowUpRight, ArrowDownRight, Clock, CheckCircle, XCircle,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getOrders, getKeys, getGoals, getDiscovery } from '../api/client'
import { useAuth } from '../contexts/AuthContext'
import { Layout, PageHeader } from '../components/Layout'
import type { OrderOut, Goal, CoinCandidate } from '../types'
import clsx from 'clsx'

const fmt = (n: number | null, digits = 2) =>
  n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

const statusIcon = (status: string) => {
  if (status === 'submitted')            return <CheckCircle className="w-3.5 h-3.5 text-cyber-green" />
  if (status === 'canceled' || status === 'expired') return <XCircle className="w-3.5 h-3.5 text-cyber-red" />
  return <Clock className="w-3.5 h-3.5 text-gold-400 animate-pulse" />
}

const OrderRow = ({ order }: { order: OrderOut }) => (
  <div className="flex items-center gap-3 py-3 border-b border-white/5 last:border-0 group">
    <div className={clsx(
      'w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0',
      order.side === 'buy' ? 'bg-cyber-green/10 text-cyber-green' : 'bg-cyber-red/10 text-cyber-red',
    )}>
      {order.side === 'buy' ? '↑' : '↓'}
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-sm font-semibold text-slate-200 font-mono">{order.symbol}</p>
      <p className="text-xs text-slate-500">{order.exchange} · {order.quantity} × ${fmt(order.estimated_price)}</p>
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {statusIcon(order.status)}
      <span className={clsx(
        'text-xs font-mono capitalize',
        order.status === 'submitted' ? 'text-cyber-green' :
        order.status === 'pending_confirmation' ? 'text-gold-400' : 'text-slate-500',
      )}>
        {order.status.replace('_', ' ')}
      </span>
    </div>
  </div>
)

const GoalMini = ({ goal }: { goal: Goal }) => {
  const r = 20, c = 2 * Math.PI * r
  const offset = c - (goal.progress_pct / 100) * c

  return (
    <div className="glass rounded-xl p-4 flex items-center gap-4">
      <div className="relative shrink-0">
        <svg width={52} height={52} className="-rotate-90">
          <circle cx={26} cy={26} r={r} fill="none" stroke="rgba(245,158,11,0.1)" strokeWidth={4} />
          <circle
            cx={26} cy={26} r={r}
            fill="none"
            stroke={goal.is_completed ? '#10b981' : '#f59e0b'}
            strokeWidth={4}
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="ring-progress"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-gold-400 rotate-90" style={{ rotate: '0deg', transform: 'none' }}>
          {Math.round(goal.progress_pct)}%
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-200 truncate">{goal.name}</p>
        <p className="text-xs text-slate-500 font-mono mt-0.5">
          {fmt(goal.current_amount)} / {fmt(goal.target_amount)} {goal.currency.toUpperCase()}
        </p>
      </div>
    </div>
  )
}

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  icon: LucideIcon
  color?: string
}

const StatCard = ({ label, value, sub, icon: Icon, color = 'text-gold-400' }: StatCardProps) => (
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

const ScoreBar = ({ score }: { score: number }) => (
  <div className="flex items-center gap-2 w-full">
    <div className="flex-1 h-1.5 rounded-full bg-white/8 overflow-hidden">
      <div
        className="h-full rounded-full score-bar-fill"
        style={{
          width: `${score * 100}%`,
          background: `linear-gradient(90deg, #d97706, #f59e0b ${score * 80}%, #fcd34d)`,
        }}
      />
    </div>
    <span className="text-xs font-mono text-gold-400 w-8 text-right">{(score * 100).toFixed(0)}</span>
  </div>
)

export const Dashboard = () => {
  const { user, tier } = useAuth()
  const { t } = useTranslation()

  const { data: orders = [] }   = useQuery({ queryKey: ['orders'],    queryFn: () => getOrders(5) })
  const { data: keys = [] }     = useQuery({ queryKey: ['keys'],      queryFn: getKeys })
  const { data: goals = [] }    = useQuery({ queryKey: ['goals'],     queryFn: getGoals })
  const { data: discovery }     = useQuery({
    queryKey: ['discovery-mini'],
    queryFn: () => getDiscovery(5),
    enabled: tier !== 'free' || true,
  })

  const activeOrders = orders.filter(o => o.status === 'pending_confirmation').length
  const coins: CoinCandidate[] = discovery?.candidates ?? []

  return (
    <Layout>
      <PageHeader
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle')}
        live
      />

      <div className="px-8 pb-8 space-y-6 page-enter">
        {/* Stats row */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label={t('dashboard.totalOrders')}
            value={activeOrders}
            sub={t('dashboard.submittedOrders')}
            icon={ShoppingCart}
            color="text-gold-400"
          />
          <StatCard
            label={t('dashboard.exchangeKeys')}
            value={keys.length}
            sub={t('dashboard.exchangeKeys')}
            icon={Key}
            color="text-cyber-cyan"
          />
          <StatCard
            label={t('dashboard.activeGoals')}
            value={goals.length}
            sub={`${goals.filter(g => g.is_completed).length} ${t('goals.completed').toLowerCase()}`}
            icon={Target}
            color="text-cyber-green"
          />
          <StatCard
            label={t('settings.currentPlan')}
            value={tier.toUpperCase()}
            sub={t('settings.plans')}
            icon={TrendingUp}
            color={tier === 'premium' ? 'text-cyber-purple' : tier === 'pro' ? 'text-cyber-cyan' : 'text-slate-400'}
          />
        </div>

        {/* Middle row */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Recent Orders */}
          <div className="glass-static rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-300">{t('dashboard.recentOrders')}</h3>
              <Link to="/orders" className="text-xs text-gold-500 hover:text-gold-300 transition-colors flex items-center gap-1">
                {t('dashboard.viewAll')} <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
            {orders.length === 0 ? (
              <div className="py-8 text-center">
                <ShoppingCart className="w-8 h-8 text-slate-600 mx-auto mb-2" strokeWidth={1} />
                <p className="text-sm text-slate-500">{t('dashboard.noOrders')}</p>
              </div>
            ) : (
              orders.map(o => <OrderRow key={o.id} order={o} />)
            )}
          </div>

          {/* Top signals */}
          <div className="glass-static rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-300">{t('dashboard.topSignals')}</h3>
              <Link to="/signals" className="text-xs text-gold-500 hover:text-gold-300 transition-colors flex items-center gap-1">
                {t('signals.title')} <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
            {coins.length === 0 ? (
              <div className="py-8 text-center">
                <TrendingUp className="w-8 h-8 text-slate-600 mx-auto mb-2" strokeWidth={1} />
                <p className="text-sm text-slate-500">{t('common.loading')}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {coins.slice(0, 5).map((c, i) => (
                  <div key={c.id} className="flex items-center gap-3">
                    <span className="text-xs text-slate-600 font-mono w-4">{i + 1}</span>
                    <div className="w-7 h-7 rounded-lg bg-gold-500/10 flex items-center justify-center shrink-0">
                      <span className="text-[10px] font-bold text-gold-400">{c.symbol.slice(0,3).toUpperCase()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-slate-300">{c.name}</span>
                        <span className={clsx(
                          'text-xs font-mono flex items-center gap-0.5',
                          c.price_change_pct_24h >= 0 ? 'text-cyber-green' : 'text-cyber-red',
                        )}>
                          {c.price_change_pct_24h >= 0
                            ? <ArrowUpRight className="w-3 h-3" />
                            : <ArrowDownRight className="w-3 h-3" />}
                          {Math.abs(c.price_change_pct_24h).toFixed(2)}%
                        </span>
                      </div>
                      <ScoreBar score={c.score} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Goals row */}
        {goals.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-300">{t('goals.title')}</h3>
              <Link to="/goals" className="text-xs text-gold-500 hover:text-gold-300 transition-colors flex items-center gap-1">
                {t('common.edit')} <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {goals.slice(0, 3).map(g => <GoalMini key={g.id} goal={g} />)}
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
