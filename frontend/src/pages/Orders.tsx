import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ShoppingCart, AlertTriangle, CheckCircle, XCircle,
  ArrowUpRight, ArrowDownRight, Send, X, Brain,
  TrendingUp, TrendingDown, Minus, ShieldAlert, Eye,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getOrders, getKeys, prepareOrder, confirmOrder, getOrderAdvice } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { OrderOut, OrderPreview, ExchangeKey, OrderAdvice } from '../types'
import clsx from 'clsx'

const fmt = (n: number | null, digits = 4) =>
  n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

const StatusBadge = ({ status }: { status: string }) => {
  const map: Record<string, string> = {
    submitted:            'text-cyber-green bg-cyber-green/10 border-cyber-green/25',
    pending_confirmation: 'text-gold-400 bg-gold-500/10 border-gold-500/25',
    canceled:             'text-slate-500 bg-white/5 border-white/10',
    expired:              'text-slate-500 bg-white/5 border-white/10',
  }
  return (
    <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-full border capitalize', map[status] ?? map.canceled)}>
      {status.replace('_', ' ')}
    </span>
  )
}

const RiskBadge = ({ status }: { status: string }) => (
  <span className={status === 'approved' ? 'risk-approved' : 'risk-rejected'}>
    {status === 'approved' ? '✓ Approved' : '✗ Rejected'}
  </span>
)

const PreviewPanel = ({
  preview,
  onConfirm,
  onCancel,
  loading,
}: {
  preview: OrderPreview
  onConfirm: (confirmed: boolean) => void
  onCancel: () => void
  loading: boolean
}) => (
  <div className="glass-static rounded-2xl p-6 space-y-4 border-gold-500/20">
    <div className="flex items-center justify-between">
      <h3 className="text-sm font-semibold text-slate-200">Order Preview</h3>
      <button onClick={onCancel} className="text-slate-500 hover:text-slate-300 transition-colors">
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="space-y-2 font-mono text-sm">
      {[
        ['Symbol',   preview.symbol],
        ['Side',     <span className={preview.side === 'buy' ? 'text-cyber-green font-bold' : 'text-cyber-red font-bold'}>{preview.side.toUpperCase()}</span>],
        ['Quantity', preview.quantity],
        ['Est. Price', preview.estimated_price != null ? `$${fmt(preview.estimated_price)}` : '—'],
      ].map(([k, v]) => (
        <div key={String(k)} className="flex justify-between items-center py-1.5 border-b border-white/5">
          <span className="text-slate-500 text-xs">{k}</span>
          <span className="text-slate-200">{v}</span>
        </div>
      ))}
    </div>

    <div className="flex items-center justify-between">
      <span className="text-xs text-slate-500">Risk Assessment</span>
      <RiskBadge status={preview.risk_status} />
    </div>

    {preview.risk_reason && (
      <div className="flex items-start gap-2 text-xs text-slate-400 bg-white/5 rounded-lg p-3">
        <AlertTriangle className="w-3.5 h-3.5 text-gold-400 shrink-0 mt-0.5" />
        {preview.risk_reason}
      </div>
    )}

    {preview.risk_status === 'approved' ? (
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          onClick={() => onConfirm(false)}
          disabled={loading}
          className="btn-ghost justify-center"
        >
          <X className="w-4 h-4" /> Cancel
        </button>
        <button
          onClick={() => onConfirm(true)}
          disabled={loading}
          className="btn-gold justify-center"
        >
          {loading
            ? <span className="w-4 h-4 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
            : <><Send className="w-4 h-4" /> Confirm</>}
        </button>
      </div>
    ) : (
      <div className="text-xs text-cyber-red bg-cyber-red/10 border border-cyber-red/20 rounded-lg p-3 flex items-center gap-2">
        <XCircle className="w-4 h-4 shrink-0" />
        Order rejected by Risk Engine — cannot be executed
      </div>
    )}
  </div>
)

/* ── AI action metadata ──────────────────────────────────────── */
const ACTION_META: Record<string, { label: string; color: string; bg: string; Icon: LucideIcon }> = {
  TAKE_PROFIT: { label: 'Take Profit', color: 'text-gold-400',     bg: 'bg-gold-500/12 border-gold-500/30',       Icon: TrendingUp   },
  STOP_LOSS:   { label: 'Stop Loss',   color: 'text-cyber-red',    bg: 'bg-cyber-red/12 border-cyber-red/30',     Icon: ShieldAlert  },
  SCALE_IN:    { label: 'Scale In',    color: 'text-cyber-green',  bg: 'bg-cyber-green/12 border-cyber-green/30', Icon: TrendingUp   },
  CLOSE:       { label: 'Close',       color: 'text-cyber-purple', bg: 'bg-cyber-purple/12 border-cyber-purple/30', Icon: TrendingDown },
  WATCH:       { label: 'Watch',       color: 'text-cyber-cyan',   bg: 'bg-cyber-cyan/12 border-cyber-cyan/30',   Icon: Eye          },
  HOLD:        { label: 'Hold',        color: 'text-slate-400',    bg: 'bg-white/5 border-white/10',              Icon: Minus        },
  UNKNOWN:     { label: 'No data',     color: 'text-slate-600',    bg: 'bg-white/3 border-white/8',               Icon: Minus        },
}

const URGENCY_PULSE: Record<string, string> = {
  critical: 'animate-pulse border-cyber-red/40',
  high:     'border-cyber-red/20',
  medium:   'border-gold-500/15',
  low:      '',
}

function AiMonitor({ submittedOrderIds }: { submittedOrderIds: string[] }) {
  const [expanded, setExpanded] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['order-advice'],
    queryFn: getOrderAdvice,
    staleTime: 60_000,
    enabled: submittedOrderIds.length > 0,
  })

  const advice: OrderAdvice[] = data?.advice ?? []
  const hasUrgent = advice.some(a => a.urgency === 'critical' || a.urgency === 'high')

  if (submittedOrderIds.length === 0) return null

  return (
    <div className="glass-static rounded-2xl overflow-hidden mb-6">
      <div className="px-5 py-3.5 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-gold-400" strokeWidth={1.5} />
          <span className="text-sm font-semibold text-slate-200">AI Position Monitor</span>
          {hasUrgent && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyber-red/15 text-cyber-red border border-cyber-red/25 animate-pulse">
              ACTION NEEDED
            </span>
          )}
        </div>
        <span className="text-xs text-slate-500">{submittedOrderIds.length} open position{submittedOrderIds.length !== 1 ? 's' : ''}</span>
      </div>

      {isLoading ? (
        <div className="py-8 flex justify-center">
          <div className="w-6 h-6 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
        </div>
      ) : advice.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500">No advice available — market data may be loading</div>
      ) : (
        <div className="divide-y divide-white/5">
          {advice.map(a => {
            const meta = ACTION_META[a.action] ?? ACTION_META.UNKNOWN
            const ActionIcon = meta.Icon
            const isOpen = expanded === a.order_id
            const pnlPositive = a.pnl_pct >= 0

            return (
              <div key={a.order_id} className={clsx('transition-colors', URGENCY_PULSE[a.urgency], isOpen ? 'bg-white/3' : 'hover:bg-white/2')}>
                {/* Summary row */}
                <button
                  onClick={() => setExpanded(isOpen ? null : a.order_id)}
                  className="w-full px-5 py-3.5 flex items-center gap-4 text-left"
                >
                  {/* Symbol + side */}
                  <div className="w-24 shrink-0">
                    <p className="text-sm font-bold font-mono text-slate-100">{a.symbol.split('/')[0]}</p>
                    <p className={clsx('text-[10px] font-bold uppercase', a.side === 'buy' ? 'text-cyber-green' : 'text-cyber-red')}>
                      {a.side}
                    </p>
                  </div>

                  {/* P&L */}
                  <div className="w-24 shrink-0">
                    <p className={clsx('text-sm font-bold font-mono', pnlPositive ? 'text-cyber-green' : 'text-cyber-red')}>
                      {pnlPositive ? '+' : ''}{a.pnl_pct.toFixed(2)}%
                    </p>
                    <p className="text-[10px] text-slate-500 font-mono">
                      {pnlPositive ? '+' : ''}${Math.abs(a.pnl_usd).toFixed(2)}
                    </p>
                  </div>

                  {/* Action badge */}
                  <div className="flex-1">
                    <span className={clsx('inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border', meta.color, meta.bg)}>
                      <ActionIcon className="w-3.5 h-3.5" strokeWidth={2} />
                      {meta.label}
                    </span>
                  </div>

                  {/* Confidence */}
                  <div className="w-16 shrink-0 text-right">
                    <p className="text-xs font-mono font-semibold text-slate-300">{a.confidence}%</p>
                    <p className="text-[10px] text-slate-600">confidence</p>
                  </div>

                  {/* Expand caret */}
                  <ArrowUpRight className={clsx('w-4 h-4 text-slate-600 shrink-0 transition-transform', isOpen ? 'rotate-90' : '')} />
                </button>

                {/* Expanded rationale */}
                {isOpen && (
                  <div className="px-5 pb-4 space-y-3">
                    <div className="flex items-center gap-4 text-xs text-slate-500 font-mono">
                      <span>Entry: <span className="text-slate-300">${a.entry_price.toFixed(4)}</span></span>
                      <span>Now: <span className="text-slate-300">${a.current_price.toFixed(4)}</span></span>
                    </div>
                    <div className="bg-white/4 rounded-xl p-3 border border-white/8">
                      <p className="text-xs text-slate-400 leading-relaxed">{a.rationale}</p>
                    </div>
                    <div className="bg-amber-500/6 border border-amber-500/15 rounded-lg px-3 py-2">
                      <p className="text-[10px] text-amber-400/70">
                        Quantitative indicator only. Not investment advice. You decide.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export const Orders = () => {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const { data: orders = [], isLoading } = useQuery({ queryKey: ['orders-full'], queryFn: () => getOrders(50) })
  const { data: keys = [] }              = useQuery({ queryKey: ['keys'], queryFn: getKeys })

  const [form, setForm] = useState({
    exchange_key_id: '',
    symbol: 'BTC/USDT',
    side: 'buy' as 'buy' | 'sell',
    quantity: '',
    order_type: 'market',
  })
  const [preview, setPreview] = useState<OrderPreview | null>(null)
  const [prepError, setPrepError] = useState('')
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmMsg, setConfirmMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const prepareMut = useMutation({
    mutationFn: prepareOrder,
    onSuccess: data => { setPreview(data); setPrepError('') },
    onError: (err: any) => setPrepError(err.response?.data?.detail ?? 'Preparation failed'),
  })

  const handlePrepare = () => {
    if (!form.exchange_key_id || !form.quantity) return
    setPrepError('')
    setPreview(null)
    prepareMut.mutate({
      ...form,
      quantity: parseFloat(form.quantity),
    })
  }

  const handleConfirm = async (confirmed: boolean) => {
    if (!preview) return
    setConfirmLoading(true)
    try {
      const res = await confirmOrder(preview.order_id, confirmed)
      setConfirmMsg({ type: 'success', text: confirmed ? `Order submitted — ${res.exchange_order_id ?? ''}` : 'Order canceled' })
      setPreview(null)
      qc.invalidateQueries({ queryKey: ['orders-full'] })
    } catch (err: any) {
      setConfirmMsg({ type: 'error', text: err.response?.data?.detail ?? 'Confirm failed' })
    } finally {
      setConfirmLoading(false)
    }
  }

  const submittedIds = orders.filter((o: OrderOut) => o.status === 'submitted').map((o: OrderOut) => o.id)

  return (
    <Layout>
      <PageHeader
        title={t('orders.title')}
        subtitle={t('orders.subtitle')}
      />

      <div className="px-8 pb-8 page-enter">
        {/* AI Monitor — only renders when there are submitted orders */}
        <AiMonitor submittedOrderIds={submittedIds} />

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Order form */}
          <div className="xl:col-span-1 space-y-4">
            <div className="glass-static rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-slate-200 mb-4">New Order</h3>

              <div className="space-y-3">
                <div>
                  <label className="label-xs block mb-1.5">Exchange Key</label>
                  <select
                    value={form.exchange_key_id}
                    onChange={e => setForm(f => ({ ...f, exchange_key_id: e.target.value }))}
                    className="input-dark"
                  >
                    <option value="">Select key…</option>
                    {keys.map((k: ExchangeKey) => (
                      <option key={k.id} value={k.id}>
                        {k.exchange.charAt(0).toUpperCase() + k.exchange.slice(1)}{k.label ? ` · ${k.label}` : ''}
                      </option>
                    ))}
                  </select>
                  {keys.length === 0 && (
                    <p className="text-xs text-slate-500 mt-1">No keys — add one in Settings first</p>
                  )}
                </div>

                <div>
                  <label className="label-xs block mb-1.5">Symbol</label>
                  <input
                    type="text"
                    value={form.symbol}
                    onChange={e => setForm(f => ({ ...f, symbol: e.target.value.toUpperCase() }))}
                    className="input-dark font-mono"
                    placeholder="BTC/USDT"
                  />
                </div>

                <div>
                  <label className="label-xs block mb-1.5">Side</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['buy', 'sell'] as const).map(side => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => setForm(f => ({ ...f, side }))}
                        className={clsx(
                          'py-2.5 rounded-lg text-sm font-semibold border transition-all duration-200 uppercase tracking-wider',
                          form.side === side
                            ? side === 'buy'
                              ? 'bg-cyber-green/15 border-cyber-green/40 text-cyber-green'
                              : 'bg-cyber-red/15 border-cyber-red/40 text-cyber-red'
                            : 'bg-white/5 border-white/10 text-slate-500 hover:border-white/20',
                        )}
                      >
                        {side === 'buy'
                          ? <span className="flex items-center gap-1.5 justify-center"><ArrowUpRight className="w-4 h-4" />{side}</span>
                          : <span className="flex items-center gap-1.5 justify-center"><ArrowDownRight className="w-4 h-4" />{side}</span>}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="label-xs block mb-1.5">Quantity</label>
                  <input
                    type="number"
                    value={form.quantity}
                    onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                    className="input-dark font-mono"
                    placeholder="0.001"
                    min="0"
                    step="any"
                  />
                </div>

                <div>
                  <label className="label-xs block mb-1.5">Order Type</label>
                  <select
                    value={form.order_type}
                    onChange={e => setForm(f => ({ ...f, order_type: e.target.value }))}
                    className="input-dark"
                  >
                    <option value="market">Market</option>
                    <option value="limit">Limit</option>
                  </select>
                </div>

                {prepError && (
                  <div className="text-xs text-cyber-red bg-cyber-red/10 border border-cyber-red/20 rounded-lg px-3 py-2">
                    {prepError}
                  </div>
                )}

                {confirmMsg && (
                  <div className={clsx(
                    'text-xs rounded-lg px-3 py-2 flex items-center gap-2',
                    confirmMsg.type === 'success'
                      ? 'text-cyber-green bg-cyber-green/10 border border-cyber-green/20'
                      : 'text-cyber-red bg-cyber-red/10 border border-cyber-red/20',
                  )}>
                    {confirmMsg.type === 'success' ? <CheckCircle className="w-3.5 h-3.5 shrink-0" /> : <XCircle className="w-3.5 h-3.5 shrink-0" />}
                    {confirmMsg.text}
                  </div>
                )}

                <button
                  onClick={handlePrepare}
                  disabled={prepareMut.isPending || !form.exchange_key_id || !form.quantity}
                  className="btn-gold w-full justify-center disabled:opacity-40"
                >
                  {prepareMut.isPending
                    ? <span className="w-4 h-4 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
                    : 'Prepare Order'}
                </button>
              </div>
            </div>

            {/* Preview */}
            {preview && (
              <PreviewPanel
                preview={preview}
                onConfirm={handleConfirm}
                onCancel={() => setPreview(null)}
                loading={confirmLoading}
              />
            )}
          </div>

          {/* Orders table */}
          <div className="xl:col-span-2">
            <div className="glass-static rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-200">Order History</h3>
                <span className="text-xs text-slate-500 font-mono">{orders.length} total</span>
              </div>

              {isLoading ? (
                <div className="py-16 flex justify-center">
                  <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
                </div>
              ) : orders.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingCart className="w-10 h-10 text-slate-700 mx-auto mb-3" strokeWidth={1} />
                  <p className="text-sm text-slate-500">No orders yet — use the form to prepare your first one</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/5">
                        {['Symbol', 'Side', 'Qty', 'Price', 'Risk', 'Status', 'Date'].map(h => (
                          <th key={h} className="px-4 py-3 text-left label-xs">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map(order => (
                        <tr key={order.id} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                          <td className="px-4 py-3 font-mono font-semibold text-slate-200">{order.symbol}</td>
                          <td className="px-4 py-3">
                            <span className={clsx(
                              'text-xs font-bold uppercase',
                              order.side === 'buy' ? 'text-cyber-green' : 'text-cyber-red',
                            )}>
                              {order.side}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300">{order.quantity}</td>
                          <td className="px-4 py-3 font-mono text-slate-400">${fmt(order.estimated_price)}</td>
                          <td className="px-4 py-3"><RiskBadge status={order.risk_status} /></td>
                          <td className="px-4 py-3"><StatusBadge status={order.status} /></td>
                          <td className="px-4 py-3 text-xs text-slate-500 font-mono">
                            {new Date(order.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  )
}
