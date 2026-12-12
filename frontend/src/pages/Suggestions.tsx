import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  Brain, TrendingUp, TrendingDown, Zap, Activity, Shield,
  AlertTriangle, ChevronRight, X, RefreshCw, Filter,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getSuggestions, getKeys, prepareOrder, confirmOrder } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { TradeSuggestion, ExchangeKey } from '../types'
import clsx from 'clsx'

/* ── helpers ─────────────────────────────────────────────────── */
const fmtPrice = (n: number) =>
  n >= 1000
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
    : n >= 1
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 }).format(n)
    : `$${n.toFixed(6)}`

const SOURCE_META: Record<string, { label: string; Icon: LucideIcon; color: string }> = {
  discovery: { label: 'Discovery',  Icon: TrendingUp, color: 'text-cyber-cyan'   },
  whale:     { label: 'Whale',      Icon: Activity,   color: 'text-cyber-purple' },
  combined:  { label: 'Combined',   Icon: Zap,        color: 'text-gold-400'     },
}

const RISK_META: Record<string, { label: string; color: string; Icon: LucideIcon }> = {
  low:    { label: 'Low Risk',    color: 'text-cyber-green',  Icon: Shield        },
  medium: { label: 'Med Risk',    color: 'text-gold-400',     Icon: AlertTriangle },
  high:   { label: 'High Risk',   color: 'text-cyber-red',    Icon: AlertTriangle },
}

function ConfidenceBar({ value }: { value: number }) {
  const color = value >= 80 ? 'bg-cyber-green' : value >= 65 ? 'bg-gold-500' : 'bg-cyber-cyan'
  return (
    <div className="flex items-center gap-2">
      <span className={clsx('text-2xl font-bold font-mono', value >= 80 ? 'text-cyber-green' : value >= 65 ? 'text-gold-400' : 'text-cyber-cyan')}>
        {value}%
      </span>
      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
        <div className={clsx('h-full rounded-full transition-all duration-700', color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

/* ── Order modal ─────────────────────────────────────────────── */
interface OrderModalProps {
  suggestion: TradeSuggestion
  keys: ExchangeKey[]
  onClose: () => void
}

function OrderModal({ suggestion, keys, onClose }: OrderModalProps) {
  const [keyId, setKeyId] = useState(keys[0]?.id ?? '')
  const [qty, setQty] = useState(String(suggestion.suggested_qty))
  const [preview, setPreview] = useState<null | {
    order_id: string; risk_status: string; risk_reason: string
    estimated_price: number | null; quantity: number
  }>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')

  const prepareMut = useMutation({
    mutationFn: () => prepareOrder({
      exchange_key_id: keyId,
      symbol: suggestion.symbol + '/USDT',
      side: suggestion.side,
      quantity: parseFloat(qty) || suggestion.suggested_qty,
      order_type: 'market',
    }),
    onSuccess: (data) => { setPreview(data); setError('') },
    onError: (e: Error) => setError(e.message),
  })

  const confirmMut = useMutation({
    mutationFn: () => confirmOrder(preview!.order_id, true),
    onSuccess: () => setConfirmed(true),
    onError: (e: Error) => setError(e.message),
  })

  if (keys.length === 0)
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="glass-static rounded-2xl p-8 max-w-sm w-full text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-gold-400 mx-auto" strokeWidth={1.5} />
          <p className="text-slate-200 font-semibold">No exchange keys configured</p>
          <p className="text-sm text-slate-400">Add an exchange API key in Settings before placing orders.</p>
          <button onClick={onClose} className="btn-gold w-full">Go to Settings</button>
        </div>
      </div>
    )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="glass-static rounded-2xl p-6 max-w-md w-full space-y-5 border border-white/10">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className={clsx(
                'text-xs font-bold px-2 py-0.5 rounded-md uppercase tracking-wider',
                suggestion.side === 'buy' ? 'bg-cyber-green/15 text-cyber-green' : 'bg-cyber-red/15 text-cyber-red'
              )}>
                {suggestion.side}
              </span>
              <span className="text-lg font-bold text-slate-100">{suggestion.symbol}</span>
              <span className="text-sm text-slate-500">/ USDT</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">{suggestion.name} · {fmtPrice(suggestion.current_price)}</p>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmed ? (
          /* Success */
          <div className="text-center py-6 space-y-3">
            <div className="w-14 h-14 rounded-full bg-cyber-green/15 flex items-center justify-center mx-auto">
              <Shield className="w-7 h-7 text-cyber-green" strokeWidth={1.5} />
            </div>
            <p className="text-cyber-green font-semibold">Order submitted</p>
            <p className="text-xs text-slate-400">The order has been sent to the exchange. Monitor it in the Orders page.</p>
            <button onClick={onClose} className="btn-gold mt-4">Done</button>
          </div>
        ) : !preview ? (
          /* Step 1 — configure */
          <>
            <div className="space-y-3">
              <div>
                <label className="label-xs mb-1.5">Exchange Key</label>
                <select
                  value={keyId}
                  onChange={e => setKeyId(e.target.value)}
                  className="input-dark w-full"
                >
                  {keys.map(k => (
                    <option key={k.id} value={k.id}>{k.exchange} — {k.label || k.id.slice(0, 8)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-xs mb-1.5">
                  Quantity ({suggestion.symbol})
                  <span className="text-slate-500 ml-2 normal-case">~${(parseFloat(qty) * suggestion.current_price).toFixed(2)} USD</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={qty}
                  onChange={e => setQty(e.target.value)}
                  className="input-dark w-full font-mono"
                />
              </div>
            </div>

            <div className="bg-white/4 rounded-xl p-3 border border-white/8 text-xs text-slate-400 space-y-1">
              <p className="font-semibold text-slate-300">AI Rationale</p>
              <p>{suggestion.rationale}</p>
            </div>

            {error && <p className="text-cyber-red text-xs">{error}</p>}

            <div className="flex gap-3">
              <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
              <button
                onClick={() => prepareMut.mutate()}
                disabled={!keyId || !qty || prepareMut.isPending}
                className="btn-gold flex-1 flex items-center justify-center gap-2"
              >
                {prepareMut.isPending ? (
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : null}
                Run Risk Check
              </button>
            </div>
          </>
        ) : (
          /* Step 2 — confirm */
          <>
            <div className={clsx(
              'rounded-xl p-4 border text-sm space-y-2',
              preview.risk_status === 'approved'
                ? 'bg-cyber-green/8 border-cyber-green/20'
                : 'bg-cyber-red/8 border-cyber-red/20'
            )}>
              <div className="flex items-center gap-2 font-semibold">
                {preview.risk_status === 'approved' ? (
                  <Shield className="w-4 h-4 text-cyber-green" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-cyber-red" />
                )}
                <span className={preview.risk_status === 'approved' ? 'text-cyber-green' : 'text-cyber-red'}>
                  Risk check: {preview.risk_status}
                </span>
              </div>
              <p className="text-xs text-slate-400">{preview.risk_reason}</p>
              {preview.estimated_price && (
                <p className="text-xs text-slate-400">
                  Est. price: <span className="font-mono text-slate-200">{fmtPrice(preview.estimated_price)}</span>
                  {' '}· qty: <span className="font-mono text-slate-200">{preview.quantity}</span>
                </p>
              )}
            </div>

            <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl p-3 text-xs text-amber-300">
              <strong>Disclaimer:</strong> This is a quantitative signal, not investment advice. You are solely responsible for this order.
            </div>

            {error && <p className="text-cyber-red text-xs">{error}</p>}

            <div className="flex gap-3">
              <button onClick={() => setPreview(null)} className="btn-ghost flex-1">Back</button>
              <button
                onClick={() => confirmMut.mutate()}
                disabled={preview.risk_status !== 'approved' || confirmMut.isPending}
                className={clsx(
                  'flex-1 flex items-center justify-center gap-2 font-semibold text-sm px-4 py-2.5 rounded-xl transition-all',
                  preview.risk_status === 'approved'
                    ? 'btn-gold'
                    : 'bg-white/5 text-slate-500 cursor-not-allowed'
                )}
              >
                {confirmMut.isPending ? (
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : null}
                Confirm Order
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/* ── Suggestion card ─────────────────────────────────────────── */
function SuggestionCard({
  s,
  onAct,
}: {
  s: TradeSuggestion
  onAct: (s: TradeSuggestion) => void
}) {
  const srcMeta = SOURCE_META[s.signal_source]
  const riskMeta = RISK_META[s.risk_level]
  const SrcIcon = srcMeta.Icon
  const RiskIcon = riskMeta.Icon

  return (
    <div className="glass rounded-xl p-5 flex flex-col gap-4 ticker-in hover:border-white/15 transition-colors border border-white/5">
      {/* Top row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={clsx(
              'text-xs font-bold px-2 py-0.5 rounded-md uppercase tracking-wider',
              s.side === 'buy' ? 'bg-cyber-green/15 text-cyber-green' : 'bg-cyber-red/15 text-cyber-red'
            )}>
              {s.side}
            </span>
            <span className="text-base font-bold text-slate-100 font-mono">{s.symbol}</span>
            {s.market_cap_rank && (
              <span className="text-[10px] text-slate-600 border border-white/10 px-1.5 py-0.5 rounded">
                #{s.market_cap_rank}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{s.name}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-mono font-semibold text-slate-200">{fmtPrice(s.current_price)}</p>
          <p className={clsx('text-xs font-mono', s.price_change_pct_24h >= 0 ? 'text-cyber-green' : 'text-cyber-red')}>
            {s.price_change_pct_24h >= 0 ? '+' : ''}{s.price_change_pct_24h.toFixed(2)}%
          </p>
        </div>
      </div>

      {/* Confidence */}
      <div>
        <p className="label-xs mb-1.5">AI Confidence</p>
        <ConfidenceBar value={s.confidence} />
      </div>

      {/* Source + Risk tags */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className={clsx('flex items-center gap-1 text-[10px] font-semibold border rounded-full px-2 py-0.5', srcMeta.color, 'border-current/25 bg-current/8')}>
          <SrcIcon className="w-3 h-3" strokeWidth={1.5} />
          {srcMeta.label}
        </span>
        <span className={clsx('flex items-center gap-1 text-[10px] font-semibold border rounded-full px-2 py-0.5', riskMeta.color, 'border-current/25 bg-current/8')}>
          <RiskIcon className="w-3 h-3" strokeWidth={1.5} />
          {riskMeta.label}
        </span>
      </div>

      {/* Rationale */}
      <p className="text-xs text-slate-500 leading-relaxed line-clamp-3">{s.rationale}</p>

      {/* CTA */}
      <button
        onClick={() => onAct(s)}
        className="mt-auto flex items-center justify-center gap-2 w-full py-2.5 rounded-xl font-semibold text-sm
          bg-gold-500/10 border border-gold-500/25 text-gold-400
          hover:bg-gold-500/20 hover:border-gold-500/40 transition-all duration-200"
      >
        Act on this suggestion
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  )
}

/* ── Main page ───────────────────────────────────────────────── */
export const Suggestions = () => {
  const { t } = useTranslation()
  const [sideFilter, setSideFilter] = useState<'' | 'buy' | 'sell'>('')
  const [activeSuggestion, setActiveSuggestion] = useState<TradeSuggestion | null>(null)

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['suggestions', sideFilter],
    queryFn: () => getSuggestions({ limit: 12, side_filter: sideFilter }),
    staleTime: 60_000,
  })

  const { data: keysData } = useQuery<ExchangeKey[]>({
    queryKey: ['exchange-keys'],
    queryFn: getKeys,
    staleTime: 120_000,
  })

  const suggestions: TradeSuggestion[] = data?.suggestions ?? []
  const keys: ExchangeKey[] = keysData ?? []

  return (
    <Layout>
      <PageHeader
        title={t('suggestions.title')}
        subtitle={t('suggestions.subtitle')}
      />

      <div className="px-8 pb-8 page-enter space-y-6">
        {/* Disclaimer banner */}
        <div className="flex items-start gap-3 bg-amber-500/6 border border-amber-500/15 rounded-xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" strokeWidth={1.5} />
          <p className="text-xs text-amber-300/80">
            {data?.disclaimer ?? 'Suggestions are quantitative indicators, not investment advice. Always confirm before placing any order.'}
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500" />
            {(['', 'buy', 'sell'] as const).map(f => (
              <button
                key={f}
                onClick={() => setSideFilter(f)}
                className={clsx(
                  'text-xs px-3 py-1.5 rounded-lg font-medium border transition-all',
                  sideFilter === f
                    ? f === 'buy'
                      ? 'bg-cyber-green/15 text-cyber-green border-cyber-green/30'
                      : f === 'sell'
                      ? 'bg-cyber-red/15 text-cyber-red border-cyber-red/30'
                      : 'bg-white/10 text-slate-200 border-white/20'
                    : 'text-slate-500 border-white/10 hover:border-white/20 hover:text-slate-300',
                )}
              >
                {f === '' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            <RefreshCw className={clsx('w-3.5 h-3.5', isFetching && 'animate-spin')} />
            Refresh
          </button>
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
          </div>
        ) : suggestions.length === 0 ? (
          <div className="glass-static rounded-2xl py-20 text-center">
            <Brain className="w-14 h-14 text-slate-700 mx-auto mb-4" strokeWidth={1} />
            <p className="text-slate-400 font-semibold">No suggestions available</p>
            <p className="text-sm text-slate-600 mt-1">Market signals below confidence threshold — check back soon</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suggestions.map(s => (
              <SuggestionCard key={s.id} s={s} onAct={setActiveSuggestion} />
            ))}
          </div>
        )}
      </div>

      {activeSuggestion && (
        <OrderModal
          suggestion={activeSuggestion}
          keys={keys}
          onClose={() => setActiveSuggestion(null)}
        />
      )}
    </Layout>
  )
}
