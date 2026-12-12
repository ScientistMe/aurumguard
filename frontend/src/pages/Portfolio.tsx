import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import {
  Wallet, TrendingUp, AlertCircle, RefreshCw, ExternalLink,
} from 'lucide-react'
import clsx from 'clsx'
import { Layout, PageHeader } from '../components/Layout'
import { getPortfolioSummary } from '../api/client'

// ── Types ─────────────────────────────────────────────────────────────────────
interface PortfolioAsset {
  asset: string
  quantity: number
  usd_value: number
  usd_price: number
  allocation_pct: number
  exchanges: string[]
}

interface ExchangeHolding {
  exchange: string
  status: string
  error: string | null
  total_usd: number
  assets: PortfolioAsset[]
}

interface PortfolioData {
  total_usd: number
  assets: PortfolioAsset[]
  by_exchange: ExchangeHolding[]
  prices_usd: Record<string, number>
  is_demo: boolean
}

// ── Palette ───────────────────────────────────────────────────────────────────
const CHART_COLORS = [
  '#d4af37', '#22d3ee', '#a78bfa', '#34d399', '#f87171',
  '#fb923c', '#818cf8', '#e879f9', '#94a3b8',
]

const EXCHANGE_BADGE: Record<string, string> = {
  binance:  'bg-yellow-500/15 text-yellow-400 border-yellow-500/25',
  kraken:   'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
  coinbase: 'bg-blue-500/15  text-blue-400  border-blue-500/25',
  alpaca:   'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n)

const fmtQty = (n: number) =>
  n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 4 })
          : n.toLocaleString('en-US', { maximumFractionDigits: 8 })

// ── Sub-components ────────────────────────────────────────────────────────────

const StatCard = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="glass-static rounded-2xl p-5">
    <p className="label-xs mb-1">{label}</p>
    <p className="text-2xl font-bold text-slate-100">{value}</p>
    {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
  </div>
)

const AssetRow = ({ a, index }: { a: PortfolioAsset; index: number }) => (
  <tr className="border-b border-white/5 hover:bg-white/2 transition-colors">
    <td className="py-3 px-4">
      <div className="flex items-center gap-3">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
        />
        <span className="font-mono font-bold text-slate-200 text-sm">{a.asset}</span>
      </div>
    </td>
    <td className="py-3 px-4 text-right text-sm text-slate-300 font-mono">{fmtQty(a.quantity)}</td>
    <td className="py-3 px-4 text-right text-sm text-slate-400">{fmt(a.usd_price)}</td>
    <td className="py-3 px-4 text-right text-sm font-semibold text-slate-100">{fmt(a.usd_value)}</td>
    <td className="py-3 px-4">
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-white/8 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{
              width: `${a.allocation_pct}%`,
              background: CHART_COLORS[index % CHART_COLORS.length],
            }}
          />
        </div>
        <span className="text-xs text-slate-400 w-10 text-right">{a.allocation_pct.toFixed(1)}%</span>
      </div>
    </td>
    <td className="py-3 px-4">
      <div className="flex flex-wrap gap-1">
        {a.exchanges.map(ex => (
          <span
            key={ex}
            className={clsx('px-1.5 py-0.5 rounded text-[10px] font-semibold border capitalize', EXCHANGE_BADGE[ex] ?? 'bg-white/10 text-slate-400 border-white/10')}
          >
            {ex}
          </span>
        ))}
      </div>
    </td>
  </tr>
)

const ExchangeCard = ({ h, index }: { h: ExchangeHolding; index: number }) => {
  const { t } = useTranslation()
  return (
    <div className={clsx('glass-static rounded-2xl p-5', h.status === 'error' && 'border border-cyber-red/20')}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span
            className={clsx(
              'w-2 h-2 rounded-full',
              h.status === 'ok' ? 'bg-cyber-green' : 'bg-cyber-red',
            )}
          />
          <span className="font-semibold text-slate-200 capitalize">{h.exchange}</span>
        </div>
        <span className="text-sm font-bold text-slate-100">{fmt(h.total_usd)}</span>
      </div>

      {h.status === 'error' ? (
        <div className="flex items-start gap-2 text-xs text-cyber-red bg-cyber-red/10 rounded-lg px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{h.error ?? t('portfolio.exchangeError')}</span>
        </div>
      ) : (
        <div className="space-y-2">
          {h.assets.map((a, i) => (
            <div key={a.asset} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                />
                <span className="font-mono text-slate-300">{a.asset}</span>
                <span className="text-slate-600 text-xs">{fmtQty(a.quantity)}</span>
              </div>
              <span className="text-slate-400">{fmt(a.usd_value)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Custom donut tooltip ──────────────────────────────────────────────────────
const DonutTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="glass-static rounded-xl px-3 py-2 text-sm border border-gold-500/20">
      <p className="font-bold text-slate-100">{d.asset}</p>
      <p className="text-slate-400">{fmt(d.usd_value)}</p>
      <p className="text-slate-500">{d.allocation_pct.toFixed(1)}%</p>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export const Portfolio = () => {
  const { t } = useTranslation()

  const { data, isLoading, isError, refetch, isFetching } = useQuery<PortfolioData>({
    queryKey: ['portfolio'],
    queryFn: getPortfolioSummary,
    staleTime: 2 * 60_000,
    retry: 1,
  })

  const topAssets = data?.assets.slice(0, 8) ?? []
  const chartData = topAssets.map(a => ({ ...a, name: a.asset }))

  return (
    <Layout>
      <PageHeader
        title={t('portfolio.title', 'Portfolio')}
        subtitle={t('portfolio.subtitle', 'Visione aggregata di tutti i tuoi exchange')}
        icon={<Wallet className="w-5 h-5 text-gold-400" />}
        action={
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="btn-ghost py-1.5 text-xs"
          >
            <RefreshCw className={clsx('w-3.5 h-3.5', isFetching && 'animate-spin')} />
            {t('portfolio.refresh', 'Aggiorna')}
          </button>
        }
      />

      <div className="px-8 pb-8 page-enter space-y-8">
        {/* Demo badge */}
        {data?.is_demo && (
          <div className="flex items-center gap-2 text-xs text-gold-400 bg-gold-500/10 border border-gold-500/20 rounded-lg px-3 py-2 w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-gold-400 animate-pulse" />
            {t('portfolio.demoData', 'Dati simulati — account demo')}
          </div>
        )}

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-24">
            <div className="w-10 h-10 rounded-full border-2 border-gold-500/20 border-t-gold-500 animate-spin" />
          </div>
        )}

        {/* Error */}
        {isError && !isLoading && (
          <div className="glass-static rounded-2xl p-8 text-center">
            <AlertCircle className="w-10 h-10 text-cyber-red mx-auto mb-3" strokeWidth={1} />
            <p className="text-slate-300 font-semibold">{t('portfolio.error', 'Impossibile caricare il portfolio')}</p>
            <p className="text-slate-500 text-sm mt-1">{t('portfolio.errorSub', 'Verifica le chiavi exchange nelle Impostazioni')}</p>
            <button onClick={() => refetch()} className="btn-gold mx-auto mt-4">
              <RefreshCw className="w-4 h-4" /> {t('portfolio.retry', 'Riprova')}
            </button>
          </div>
        )}

        {data && !isLoading && (
          <>
            {/* Stats row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard
                label={t('portfolio.totalValue', 'Valore Totale')}
                value={fmt(data.total_usd)}
              />
              <StatCard
                label={t('portfolio.assets', 'Asset')}
                value={String(data.assets.length)}
                sub={t('portfolio.acrossExchanges', `su ${data.by_exchange.filter(e => e.status === 'ok').length} exchange`)}
              />
              <StatCard
                label={t('portfolio.topAsset', 'Asset Principale')}
                value={data.assets[0]?.asset ?? '—'}
                sub={data.assets[0] ? `${data.assets[0].allocation_pct.toFixed(1)}% del portfolio` : undefined}
              />
              <StatCard
                label={t('portfolio.exchanges', 'Exchange Connessi')}
                value={String(data.by_exchange.length)}
                sub={data.by_exchange.filter(e => e.status === 'error').length > 0
                  ? t('portfolio.someErrors', 'Alcuni con errori')
                  : t('portfolio.allOnline', 'Tutti online')}
              />
            </div>

            {/* Chart + table */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Donut chart */}
              <div className="glass-static rounded-2xl p-5 flex flex-col">
                <p className="label-xs mb-4">{t('portfolio.allocation', 'Allocazione')}</p>
                {chartData.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={chartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                          dataKey="usd_value"
                        >
                          {chartData.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="transparent" />
                          ))}
                        </Pie>
                        <Tooltip content={<DonutTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    {/* Legend */}
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2">
                      {chartData.map((d, i) => (
                        <div key={d.asset} className="flex items-center gap-1.5 text-xs">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                          <span className="text-slate-400">{d.asset}</span>
                          <span className="text-slate-600 ml-auto">{d.allocation_pct.toFixed(0)}%</span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-slate-600 text-sm">
                    {t('portfolio.noAssets', 'Nessun asset')}
                  </div>
                )}
              </div>

              {/* Asset table */}
              <div className="lg:col-span-2 glass-static rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/5">
                  <p className="label-xs">{t('portfolio.holdings', 'Asset in Portafoglio')}</p>
                </div>
                {data.assets.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[11px] text-slate-500 uppercase tracking-wide border-b border-white/5">
                          <th className="py-2 px-4">{t('portfolio.col.asset', 'Asset')}</th>
                          <th className="py-2 px-4 text-right">{t('portfolio.col.qty', 'Quantità')}</th>
                          <th className="py-2 px-4 text-right">{t('portfolio.col.price', 'Prezzo')}</th>
                          <th className="py-2 px-4 text-right">{t('portfolio.col.value', 'Valore USD')}</th>
                          <th className="py-2 px-4">{t('portfolio.col.alloc', 'Alloc.')}</th>
                          <th className="py-2 px-4">{t('portfolio.col.exchange', 'Exchange')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.assets.map((a, i) => (
                          <AssetRow key={a.asset} a={a} index={i} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Wallet className="w-10 h-10 text-slate-700 mb-3" strokeWidth={1} />
                    <p className="text-sm text-slate-400">{t('portfolio.noKeys', 'Nessuna chiave exchange configurata')}</p>
                    <p className="text-xs text-slate-600 mt-1">{t('portfolio.noKeysSub', 'Aggiungi una chiave API nelle Impostazioni per vedere i tuoi asset')}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Per-exchange breakdown */}
            <section>
              <p className="label-xs mb-3">{t('portfolio.byExchange', 'Per Exchange')}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {data.by_exchange.map((h, i) => (
                  <ExchangeCard key={h.exchange} h={h} index={i} />
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </Layout>
  )
}
