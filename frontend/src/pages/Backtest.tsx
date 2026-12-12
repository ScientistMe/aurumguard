import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  FlaskConical, TrendingUp, TrendingDown, Activity,
  ArrowUpRight, ArrowDownRight, Crown, RefreshCw, Info,
} from 'lucide-react'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, ReferenceLine,
} from 'recharts'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { runBacktest } from '../api/client'
import type { BacktestParams } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import { useAuth } from '../contexts/AuthContext'

/* ── Constants ─────────────────────────────────────────────────────── */

const COINS = [
  { id: 'bitcoin',       label: 'Bitcoin (BTC)' },
  { id: 'ethereum',      label: 'Ethereum (ETH)' },
  { id: 'solana',        label: 'Solana (SOL)' },
  { id: 'binancecoin',   label: 'BNB (BNB)' },
  { id: 'ripple',        label: 'XRP (XRP)' },
  { id: 'cardano',       label: 'Cardano (ADA)' },
  { id: 'dogecoin',      label: 'Dogecoin (DOGE)' },
  { id: 'chainlink',     label: 'Chainlink (LINK)' },
  { id: 'avalanche-2',   label: 'Avalanche (AVAX)' },
  { id: 'polkadot',      label: 'Polkadot (DOT)' },
]

const DEFAULT_FORM: BacktestParams = {
  coin_id: 'bitcoin',
  strategy: 'buy_and_hold',
  days: 90,
  initial_investment: 1000,
  fee_pct: 0.1,
  sma_short: 7,
  sma_long: 25,
}

/* ── Types ─────────────────────────────────────────────────────────── */

interface Trade {
  action: 'buy' | 'sell'
  timestamp_ms: number
  price: number
  quantity: number
  value: number
}

interface BacktestResult {
  strategy: string
  coin_id: string
  days: number
  initial_investment: number
  final_value: number
  total_return_pct: number
  max_drawdown_pct: number
  sharpe: number
  n_trades: number
  fee_pct: number
  trades: Trade[]
  disclaimer: string
}

interface EquityPoint {
  date: string
  equity: number
}

/* ── Helpers ───────────────────────────────────────────────────────── */

function buildEquityPoints(trades: Trade[], initial: number, final: number): EquityPoint[] {
  if (!trades.length) return []

  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString('en', { month: 'short', day: 'numeric' })

  const points: EquityPoint[] = [{ date: fmt(trades[0].timestamp_ms), equity: initial }]

  let inPosition = false

  for (const t of trades) {
    if (t.action === 'buy') {
      inPosition = true
    } else {
      inPosition = false
      points.push({ date: fmt(t.timestamp_ms), equity: t.value })
    }
  }

  // Close open position using final_value
  if (inPosition) {
    const last = trades[trades.length - 1]
    points.push({ date: fmt(last.timestamp_ms) + '*', equity: final })
  }

  return points
}

const fmt$ = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n)

const fmtPct = (n: number, decimals = 2) => `${n >= 0 ? '+' : ''}${n.toFixed(decimals)}%`

/* ── Tier gate ─────────────────────────────────────────────────────── */
const TierGate = ({ tier, children }: { tier: string; children: React.ReactNode }) => {
  const { t } = useTranslation()
  if (tier === 'pro' || tier === 'premium') return <>{children}</>
  return (
    <div className="glass rounded-2xl p-10 flex flex-col items-center gap-4 text-center">
      <Crown className="w-10 h-10 text-gold-400" strokeWidth={1.5} />
      <p className="text-slate-300 font-semibold">{t('backtest.proRequired')}</p>
      <p className="text-xs text-slate-500">{t('tier.featureLocked', { tier: 'PRO' })}</p>
    </div>
  )
}

/* ── Metric card ───────────────────────────────────────────────────── */
interface MetricProps {
  label: string
  value: string
  sub?: string
  positive?: boolean
  neutral?: boolean
  icon: React.ElementType
}
const MetricCard = ({ label, value, sub, positive, neutral, icon: Icon }: MetricProps) => (
  <div className="glass-static rounded-2xl p-5">
    <div className="flex items-center gap-2 mb-2">
      <Icon className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
      <p className="text-xs text-slate-500 uppercase tracking-wider">{label}</p>
    </div>
    <p className={clsx(
      'text-2xl font-bold',
      neutral ? 'text-slate-200'
        : positive ? 'text-cyber-green'
        : 'text-cyber-red',
    )}>{value}</p>
    {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
  </div>
)

/* ── Custom tooltip ────────────────────────────────────────────────── */
const EquityTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="glass-static rounded-xl px-3 py-2 text-xs">
      <p className="text-slate-400 mb-1">{label}</p>
      <p className="text-gold-400 font-semibold">{fmt$(payload[0].value)}</p>
    </div>
  )
}

/* ── Main component ────────────────────────────────────────────────── */
export const Backtest = () => {
  const { t } = useTranslation()
  const { tier } = useAuth()
  const [form, setForm] = useState<BacktestParams>(DEFAULT_FORM)
  const [result, setResult] = useState<BacktestResult | null>(null)

  const mutation = useMutation({
    mutationFn: runBacktest,
    onSuccess: (data) => setResult(data),
  })

  const set = <K extends keyof BacktestParams>(key: K, val: BacktestParams[K]) =>
    setForm(f => ({ ...f, [key]: val }))

  const handleRun = () => mutation.mutate(form)

  const equityPoints = result
    ? buildEquityPoints(result.trades, result.initial_investment, result.final_value)
    : []

  const isPositive = (result?.total_return_pct ?? 0) >= 0
  const equityColor = isPositive ? '#22c55e' : '#ef4444'

  return (
    <Layout>
      <PageHeader
        title={t('backtest.title')}
        subtitle={t('backtest.subtitle')}
        icon={<FlaskConical className="w-6 h-6 text-gold-400" strokeWidth={1.5} />}
      />

      <TierGate tier={tier}>
        <div className="space-y-6">

          {/* Config card */}
          <div className="glass-static rounded-2xl p-6">
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-4">{t('backtest.config')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

              {/* Coin */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-500">{t('backtest.coin')}</label>
                <select
                  value={form.coin_id}
                  onChange={e => set('coin_id', e.target.value)}
                  className="bg-slate-800/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50"
                >
                  {COINS.map(c => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>

              {/* Strategy */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-500">{t('backtest.strategy')}</label>
                <select
                  value={form.strategy}
                  onChange={e => set('strategy', e.target.value as BacktestParams['strategy'])}
                  className="bg-slate-800/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50"
                >
                  <option value="buy_and_hold">{t('backtest.strategyBuyHold')}</option>
                  <option value="sma_crossover">{t('backtest.strategySMA')}</option>
                </select>
              </div>

              {/* Days */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-500">
                  {t('backtest.days')}: <span className="text-gold-400">{form.days}d</span>
                </label>
                <input
                  type="range" min={7} max={365} step={1}
                  value={form.days}
                  onChange={e => set('days', Number(e.target.value))}
                  className="w-full accent-gold-500 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>7d</span><span>180d</span><span>365d</span>
                </div>
              </div>

              {/* Initial investment */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-500">{t('backtest.investment')} (USD)</label>
                <input
                  type="number" min={1} step={100}
                  value={form.initial_investment}
                  onChange={e => set('initial_investment', Number(e.target.value))}
                  className="bg-slate-800/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50"
                />
              </div>

              {/* Fee */}
              <div className="flex flex-col gap-1">
                <label className="text-xs text-slate-500">{t('backtest.fee')} (%)</label>
                <input
                  type="number" min={0} max={5} step={0.05}
                  value={form.fee_pct}
                  onChange={e => set('fee_pct', Number(e.target.value))}
                  className="bg-slate-800/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50"
                />
              </div>

              {/* SMA params (only for SMA strategy) */}
              {form.strategy === 'sma_crossover' && (
                <>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-500">{t('backtest.smaShort')} (days)</label>
                    <input
                      type="number" min={2} max={50}
                      value={form.sma_short}
                      onChange={e => set('sma_short', Number(e.target.value))}
                      className="bg-slate-800/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-500">{t('backtest.smaLong')} (days)</label>
                    <input
                      type="number" min={3} max={200}
                      value={form.sma_long}
                      onChange={e => set('sma_long', Number(e.target.value))}
                      className="bg-slate-800/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                onClick={handleRun}
                disabled={mutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gold-500/15 border border-gold-500/30 text-gold-400 text-sm font-semibold hover:bg-gold-500/20 transition disabled:opacity-50"
              >
                {mutation.isPending
                  ? <RefreshCw className="w-4 h-4 animate-spin" />
                  : <FlaskConical className="w-4 h-4" />
                }
                {mutation.isPending ? t('backtest.running') : t('backtest.run')}
              </button>

              {mutation.isError && (
                <p className="text-xs text-cyber-red">
                  {(mutation.error as any)?.response?.data?.detail ?? t('common.error')}
                </p>
              )}
            </div>
          </div>

          {/* Results */}
          {result && (
            <>
              {/* KPI cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                  icon={isPositive ? TrendingUp : TrendingDown}
                  label={t('backtest.totalReturn')}
                  value={fmtPct(result.total_return_pct)}
                  sub={`${fmt$(result.initial_investment)} → ${fmt$(result.final_value)}`}
                  positive={isPositive}
                />
                <MetricCard
                  icon={TrendingDown}
                  label={t('backtest.maxDrawdown')}
                  value={`-${result.max_drawdown_pct.toFixed(2)}%`}
                  sub={t('backtest.fromPeak')}
                  positive={result.max_drawdown_pct < 10}
                />
                <MetricCard
                  icon={Activity}
                  label={t('backtest.sharpe')}
                  value={result.sharpe.toFixed(2)}
                  sub={t('backtest.annualized')}
                  neutral
                />
                <MetricCard
                  icon={ArrowUpRight}
                  label={t('backtest.trades')}
                  value={String(result.n_trades)}
                  sub={`${t('backtest.fee')}: ${result.fee_pct}%`}
                  neutral
                />
              </div>

              {/* Equity curve */}
              {equityPoints.length >= 2 && (
                <div className="glass-static rounded-2xl p-6">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-4">{t('backtest.equityCurve')}</p>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={equityPoints} margin={{ top: 4, right: 16, bottom: 4, left: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false} tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        axisLine={false} tickLine={false}
                        tickFormatter={v => `$${(v / 1000).toFixed(1)}k`}
                        domain={['auto', 'auto']}
                      />
                      <Tooltip content={<EquityTooltip />} />
                      <ReferenceLine
                        y={result.initial_investment}
                        stroke="rgba(255,255,255,0.15)"
                        strokeDasharray="4 4"
                        label={{ value: t('backtest.breakeven'), fill: '#64748b', fontSize: 10 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="equity"
                        stroke={equityColor}
                        strokeWidth={2}
                        dot={{ fill: equityColor, r: 4, strokeWidth: 0 }}
                        activeDot={{ r: 6, fill: equityColor }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Trades table */}
              <div className="glass-static rounded-2xl p-6">
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-4">{t('backtest.tradeLog')}</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/5">
                        {['#', t('backtest.colAction'), t('backtest.colDate'), t('backtest.colPrice'), t('backtest.colQty'), t('backtest.colValue')].map(h => (
                          <th key={h} className="text-left text-xs text-slate-500 pb-3 pr-4 font-medium uppercase tracking-wide">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.trades.map((trade, i) => (
                        <tr key={i} className="border-b border-white/5 last:border-0">
                          <td className="py-3 pr-4 text-slate-600 text-xs">{i + 1}</td>
                          <td className="py-3 pr-4">
                            <span className={clsx(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
                              trade.action === 'buy'
                                ? 'bg-cyber-green/10 text-cyber-green border border-cyber-green/20'
                                : 'bg-cyber-red/10 text-cyber-red border border-cyber-red/20',
                            )}>
                              {trade.action === 'buy'
                                ? <ArrowUpRight className="w-3 h-3" />
                                : <ArrowDownRight className="w-3 h-3" />}
                              {trade.action.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-slate-400 text-xs">
                            {new Date(trade.timestamp_ms).toLocaleDateString()}
                          </td>
                          <td className="py-3 pr-4 text-slate-200 font-mono text-xs">{fmt$(trade.price)}</td>
                          <td className="py-3 pr-4 text-slate-400 font-mono text-xs">{trade.quantity.toFixed(6)}</td>
                          <td className={clsx(
                            'py-3 font-mono text-xs font-semibold',
                            trade.action === 'sell' && i > 0
                              ? trade.value >= result.trades[i - 1]?.value
                                ? 'text-cyber-green'
                                : 'text-cyber-red'
                              : 'text-slate-300',
                          )}>
                            {fmt$(trade.value)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Disclaimer */}
              <div className="flex items-start gap-2 text-xs text-slate-600 px-1">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.5} />
                <p>{result.disclaimer}</p>
              </div>
            </>
          )}

          {!result && !mutation.isPending && (
            <div className="glass-static rounded-2xl p-12 flex flex-col items-center gap-3 text-center">
              <FlaskConical className="w-10 h-10 text-slate-700" strokeWidth={1} />
              <p className="text-slate-500 text-sm">{t('backtest.empty')}</p>
              <p className="text-slate-600 text-xs">{t('backtest.emptySub')}</p>
            </div>
          )}

        </div>
      </TierGate>
    </Layout>
  )
}
