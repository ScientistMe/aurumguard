import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Radar, TrendingUp, TrendingDown, Activity, AlertTriangle,
  ArrowUpRight, ArrowDownRight, Waves, RefreshCw,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getDiscovery, getWhales } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { CoinCandidate, WhaleSignal } from '../types'
import clsx from 'clsx'

const fmtMoney = (n: number) => {
  if (n >= 1e9)  return `$${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6)  return `$${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3)  return `$${(n / 1e3).toFixed(1)}K`
  return `$${n.toFixed(2)}`
}

const ScoreBar = ({ score, size = 'md' }: { score: number; size?: 'sm' | 'md' }) => (
  <div className={clsx('flex items-center gap-2', size === 'sm' ? 'w-24' : 'w-32')}>
    <div className="flex-1 h-1.5 rounded-full bg-white/8 overflow-hidden">
      <div
        className="h-full rounded-full score-bar-fill"
        style={{
          width: `${score * 100}%`,
          background: `linear-gradient(90deg, #d97706, #f59e0b ${score * 80}%, #fcd34d)`,
          boxShadow: `0 0 ${score * 8}px rgba(245,158,11,${score * 0.6})`,
        }}
      />
    </div>
    <span className="text-xs font-mono text-gold-400 w-7 text-right">{(score * 100).toFixed(0)}</span>
  </div>
)

const CoinCard = ({ coin, rank }: { coin: CoinCandidate; rank: number }) => {
  const up = coin.price_change_pct_24h >= 0
  return (
    <div className="glass rounded-xl p-4 flex flex-col gap-3 ticker-in">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold-500/10 border border-gold-500/20 flex items-center justify-center shrink-0">
            <span className="text-xs font-bold text-gold-400">{coin.symbol.slice(0,3).toUpperCase()}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-200">{coin.name}</p>
            <p className="text-xs text-slate-500 font-mono uppercase">{coin.symbol}</p>
          </div>
        </div>
        <span className="text-xs text-slate-600 font-mono">#{rank}</span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <p className="label-xs mb-0.5">Price</p>
          <p className="font-mono text-slate-200">${coin.current_price.toLocaleString()}</p>
        </div>
        <div>
          <p className="label-xs mb-0.5">24h Change</p>
          <p className={clsx('font-mono font-semibold flex items-center gap-0.5', up ? 'text-cyber-green' : 'text-cyber-red')}>
            {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {Math.abs(coin.price_change_pct_24h).toFixed(2)}%
          </p>
        </div>
        <div>
          <p className="label-xs mb-0.5">Market Cap</p>
          <p className="font-mono text-slate-400">{fmtMoney(coin.market_cap)}</p>
        </div>
        <div>
          <p className="label-xs mb-0.5">Vol 24h</p>
          <p className="font-mono text-slate-400">{fmtMoney(coin.volume_24h)}</p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="label-xs">Composite Score</p>
        </div>
        <ScoreBar score={coin.score} size="md" />
      </div>

      {coin.score_breakdown && Object.keys(coin.score_breakdown).length > 0 && (
        <div className="border-t border-white/5 pt-2 grid grid-cols-3 gap-1">
          {Object.entries(coin.score_breakdown).slice(0, 3).map(([k, v]) => (
            <div key={k} className="text-center">
              <p className="text-[10px] text-slate-600 capitalize truncate">{k.replace(/_/g, ' ')}</p>
              <p className="text-xs font-mono text-gold-400/80">{(v * 100).toFixed(0)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const WhaleCard = ({ signal }: { signal: WhaleSignal }) => {
  const up = signal.price_change_pct_24h >= 0
  const typeColor: Record<string, string> = {
    volume_spike:  'text-cyber-cyan border-cyber-cyan/30 bg-cyber-cyan/10',
    whale_buy:     'text-cyber-green border-cyber-green/30 bg-cyber-green/10',
    whale_sell:    'text-cyber-red border-cyber-red/30 bg-cyber-red/10',
    accumulation:  'text-cyber-purple border-cyber-purple/30 bg-cyber-purple/10',
  }

  return (
    <div className="glass rounded-xl p-4 space-y-3 ticker-in">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyber-cyan/8 border border-cyber-cyan/20 flex items-center justify-center shrink-0">
            <Waves className="w-4 h-4 text-cyber-cyan" strokeWidth={1.5} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-200">{signal.name}</p>
            <p className="text-xs text-slate-500 font-mono">{signal.symbol.toUpperCase()}</p>
          </div>
        </div>
        <span className={clsx('text-[10px] font-semibold px-2 py-0.5 rounded-full border', typeColor[signal.signal_type] ?? 'text-slate-400 border-white/10')}>
          {signal.signal_type.replace('_', ' ').toUpperCase()}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <p className="label-xs mb-0.5">Price</p>
          <p className="font-mono text-slate-200">${signal.estimated_price.toLocaleString()}</p>
        </div>
        <div>
          <p className="label-xs mb-0.5">24h</p>
          <p className={clsx('font-mono flex items-center gap-0.5', up ? 'text-cyber-green' : 'text-cyber-red')}>
            {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {Math.abs(signal.price_change_pct_24h).toFixed(2)}%
          </p>
        </div>
        <div>
          <p className="label-xs mb-0.5">Anomaly</p>
          <p className="font-mono text-cyber-cyan">{signal.anomaly_score.toFixed(1)}x</p>
        </div>
      </div>

      {signal.notes && (
        <p className="text-xs text-slate-500 bg-white/4 rounded-lg px-3 py-2 border border-white/5">
          {signal.notes}
        </p>
      )}
    </div>
  )
}

export const Signals = () => {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'discovery' | 'whales'>('discovery')
  const [currency, setCurrency] = useState('usd')
  const [limit, setLimit] = useState(20)

  const discovery = useQuery({
    queryKey: ['discovery', limit, currency],
    queryFn:  () => getDiscovery(limit, currency),
    enabled:  tab === 'discovery',
    staleTime: 60_000,
  })

  const whales = useQuery({
    queryKey: ['whales', limit],
    queryFn:  () => getWhales(limit, 200),
    enabled:  tab === 'whales',
    staleTime: 60_000,
  })

  const coins: CoinCandidate[]   = discovery.data?.candidates ?? []
  const whaleSigs: WhaleSignal[] = whales.data?.signals      ?? []
  const loading = tab === 'discovery' ? discovery.isFetching : whales.isFetching

  return (
    <Layout>
      <PageHeader
        title={t('signals.title')}
        subtitle={t('signals.subtitle')}
        live
        action={
          <div className="flex items-center gap-2">
            <select
              value={currency}
              onChange={e => setCurrency(e.target.value)}
              className="input-dark py-2 text-xs w-24"
            >
              {['usd', 'eur', 'btc'].map(c => (
                <option key={c} value={c}>{c.toUpperCase()}</option>
              ))}
            </select>
            <select
              value={limit}
              onChange={e => setLimit(Number(e.target.value))}
              className="input-dark py-2 text-xs w-20"
            >
              {[10, 20, 50].map(n => (
                <option key={n} value={n}>{n} coins</option>
              ))}
            </select>
            <button
              onClick={() => tab === 'discovery' ? discovery.refetch() : whales.refetch()}
              className="btn-ghost py-2"
            >
              <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
            </button>
          </div>
        }
      />

      <div className="px-8 pb-8 page-enter space-y-5">
        {/* Disclaimer */}
        <div className="flex items-start gap-2 text-xs text-slate-500 bg-white/4 rounded-xl px-4 py-3 border border-white/8">
          <AlertTriangle className="w-3.5 h-3.5 text-gold-500 shrink-0 mt-0.5" />
          <span>
            {tab === 'discovery'
              ? 'Scores based on public market data (CoinGecko). Not investment advice. No guarantee of returns.'
              : 'Signals based on anomalous volume vs market median. A whale signal alone is not an operational recommendation.'}
          </span>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-space-800/60 rounded-xl w-fit border border-white/8">
          {([
            { key: 'discovery', label: 'Discovery', icon: TrendingUp },
            { key: 'whales',    label: 'Whale Intelligence', icon: Activity },
          ] as const).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200',
                tab === key
                  ? 'bg-gold-500/15 text-gold-400 border border-gold-500/25'
                  : 'text-slate-500 hover:text-slate-300',
              )}
            >
              <Icon className="w-4 h-4" strokeWidth={1.5} />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        {loading && (
          <div className="flex items-center gap-3 text-sm text-slate-500">
            <div className="w-5 h-5 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
            Scanning markets…
          </div>
        )}

        {tab === 'discovery' && !discovery.isLoading && (
          <>
            {discovery.isError ? (
              <div className="text-sm text-cyber-red flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                {String((discovery.error as any)?.response?.data?.detail ?? 'Feature not available on your tier')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                {coins.map((c, i) => <CoinCard key={c.id} coin={c} rank={i + 1} />)}
              </div>
            )}
          </>
        )}

        {tab === 'whales' && !whales.isLoading && (
          <>
            {whales.isError ? (
              <div className="text-sm text-cyber-red flex items-center gap-2">
                Feature requires Pro tier or higher
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                {whaleSigs.map(s => <WhaleCard key={s.id} signal={s} />)}
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  )
}

// local import for XCircle
const XCircle = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10" />
    <line x1="15" y1="9" x2="9" y2="15" />
    <line x1="9" y1="9" x2="15" y2="15" />
  </svg>
)
