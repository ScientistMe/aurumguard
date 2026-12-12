import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bell, BellOff, Plus, Trash2, Eye, TrendingUp, TrendingDown,
  AlertTriangle, ChevronDown, ChevronUp, X, Check,
} from 'lucide-react'
import clsx from 'clsx'
import { Layout, PageHeader } from '../components/Layout'
import http from '../api/client'

// ── Types ─────────────────────────────────────────────────────────────────────
interface AlertData {
  id: string
  symbol: string
  condition: 'above' | 'below'
  target_price: number
  is_active: boolean
  is_triggered: boolean
  triggered_at: string | null
  triggered_price: number | null
  note: string | null
  created_at: string
}

interface WatchlistItemData {
  id: string
  symbol: string
  nickname: string | null
  added_at: string
  current_price: number | null
  alerts: AlertData[]
}

// ── API helpers ───────────────────────────────────────────────────────────────
const api = {
  list: () => http.get('/watchlist').then(r => r.data as WatchlistItemData[]),
  add: (body: { symbol: string; nickname?: string }) =>
    http.post('/watchlist', body).then(r => r.data as WatchlistItemData),
  remove: (id: string) => http.delete(`/watchlist/${id}`),
  createAlert: (itemId: string, body: { condition: string; target_price: number; note?: string }) =>
    http.post(`/watchlist/${itemId}/alerts`, body).then(r => r.data as AlertData),
  updateAlert: (itemId: string, alertId: string, body: { is_active?: boolean }) =>
    http.patch(`/watchlist/${itemId}/alerts/${alertId}`, body).then(r => r.data as AlertData),
  deleteAlert: (itemId: string, alertId: string) =>
    http.delete(`/watchlist/${itemId}/alerts/${alertId}`),
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n >= 1 ? 2 : 6 }).format(n)

const pct = (current: number | null, target: number) => {
  if (!current) return null
  return ((target - current) / current * 100)
}

// ── Add coin form ─────────────────────────────────────────────────────────────
const AddCoinForm = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [symbol, setSymbol] = useState('')
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState('')

  const mut = useMutation({
    mutationFn: () => api.add({ symbol: symbol.trim().toUpperCase(), nickname: nickname || undefined }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['watchlist'] }); onClose() },
    onError: (e: any) => setError(e.response?.data?.detail ?? t('watchlist.addError')),
  })

  return (
    <div className="glass-static rounded-2xl p-5 border border-gold-500/20 max-w-sm">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-slate-200">{t('watchlist.addCoin')}</p>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><X className="w-4 h-4" /></button>
      </div>
      <div className="space-y-3">
        <div>
          <label className="label-xs block mb-1">{t('watchlist.symbol')}</label>
          <input
            value={symbol}
            onChange={e => setSymbol(e.target.value.toUpperCase())}
            className="input-dark uppercase font-mono"
            placeholder="BTC"
            maxLength={20}
          />
        </div>
        <div>
          <label className="label-xs block mb-1">{t('watchlist.nickname')} ({t('common.optional', 'opzionale')})</label>
          <input
            value={nickname}
            onChange={e => setNickname(e.target.value)}
            className="input-dark"
            placeholder="Es. Bitcoin principale"
            maxLength={80}
          />
        </div>
        {error && <p className="text-xs text-cyber-red">{error}</p>}
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-ghost flex-1 justify-center text-xs py-2">{t('common.cancel')}</button>
          <button
            onClick={() => mut.mutate()}
            disabled={!symbol || mut.isPending}
            className="btn-gold flex-1 justify-center text-xs py-2"
          >
            {mut.isPending
              ? <span className="w-4 h-4 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
              : <><Plus className="w-3.5 h-3.5" /> {t('watchlist.add')}</>}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Add alert form ────────────────────────────────────────────────────────────
const AddAlertForm = ({ item, onClose }: { item: WatchlistItemData; onClose: () => void }) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [condition, setCondition] = useState<'above' | 'below'>('above')
  const [target, setTarget] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const mut = useMutation({
    mutationFn: () => api.createAlert(item.id, {
      condition,
      target_price: parseFloat(target),
      note: note || undefined,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['watchlist'] }); onClose() },
    onError: (e: any) => setError(e.response?.data?.detail ?? t('watchlist.alertError')),
  })

  return (
    <div className="glass-static rounded-xl p-4 border border-gold-500/15 mt-2">
      <p className="text-xs font-semibold text-slate-300 mb-3">{t('watchlist.newAlert')} — {item.symbol}</p>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <div>
          <label className="label-xs block mb-1">{t('watchlist.condition')}</label>
          <select value={condition} onChange={e => setCondition(e.target.value as 'above' | 'below')} className="input-dark text-xs">
            <option value="above">↑ {t('watchlist.above')}</option>
            <option value="below">↓ {t('watchlist.below')}</option>
          </select>
        </div>
        <div>
          <label className="label-xs block mb-1">{t('watchlist.targetPrice')}</label>
          <input
            type="number"
            value={target}
            onChange={e => setTarget(e.target.value)}
            className="input-dark text-xs font-mono"
            placeholder={item.current_price ? String(Math.round(item.current_price)) : '0'}
            min="0"
            step="any"
          />
        </div>
      </div>
      <input
        value={note}
        onChange={e => setNote(e.target.value)}
        className="input-dark text-xs w-full mb-2"
        placeholder={t('watchlist.notePlaceholder', 'Nota opzionale…')}
        maxLength={255}
      />
      {error && <p className="text-xs text-cyber-red mb-2">{error}</p>}
      <div className="flex gap-2">
        <button onClick={onClose} className="btn-ghost flex-1 justify-center text-xs py-1.5">{t('common.cancel')}</button>
        <button
          onClick={() => mut.mutate()}
          disabled={!target || isNaN(parseFloat(target)) || mut.isPending}
          className="btn-gold flex-1 justify-center text-xs py-1.5"
        >
          {mut.isPending
            ? <span className="w-3.5 h-3.5 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
            : <><Bell className="w-3 h-3" /> {t('watchlist.setAlert')}</>}
        </button>
      </div>
    </div>
  )
}

// ── Alert row ─────────────────────────────────────────────────────────────────
const AlertRow = ({ alert, itemId }: { alert: AlertData; itemId: string }) => {
  const { t } = useTranslation()
  const qc = useQueryClient()

  const toggle = useMutation({
    mutationFn: () => api.updateAlert(itemId, alert.id, { is_active: !alert.is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watchlist'] }),
  })
  const del = useMutation({
    mutationFn: () => api.deleteAlert(itemId, alert.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watchlist'] }),
  })

  return (
    <div className={clsx(
      'flex items-center gap-2 px-3 py-2 rounded-lg text-xs border',
      alert.is_triggered
        ? 'bg-cyber-green/8 border-cyber-green/20'
        : alert.is_active
        ? 'bg-white/3 border-white/8'
        : 'bg-white/1 border-white/4 opacity-50',
    )}>
      <span className={clsx(
        'font-semibold',
        alert.condition === 'above' ? 'text-cyber-green' : 'text-cyber-red',
      )}>
        {alert.condition === 'above' ? '↑' : '↓'} {fmt(alert.target_price)}
      </span>
      {alert.note && <span className="text-slate-500 truncate flex-1">{alert.note}</span>}
      {alert.is_triggered && (
        <span className="flex items-center gap-1 text-cyber-green">
          <Check className="w-3 h-3" /> {t('watchlist.triggered')}
        </span>
      )}
      <div className="ml-auto flex items-center gap-1">
        <button
          onClick={() => toggle.mutate()}
          disabled={toggle.isPending}
          className="p-1 rounded text-slate-500 hover:text-slate-300 transition-colors"
          title={alert.is_active ? t('watchlist.disable') : t('watchlist.enable')}
        >
          {alert.is_active ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
        </button>
        <button
          onClick={() => del.mutate()}
          disabled={del.isPending}
          className="p-1 rounded text-slate-500 hover:text-cyber-red transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

// ── Watchlist card ────────────────────────────────────────────────────────────
const WatchlistCard = ({ item }: { item: WatchlistItemData }) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [expanded, setExpanded] = useState(false)
  const [addingAlert, setAddingAlert] = useState(false)

  const del = useMutation({
    mutationFn: () => api.remove(item.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watchlist'] }),
  })

  const activeAlerts = item.alerts.filter(a => a.is_active && !a.is_triggered).length
  const triggeredAlerts = item.alerts.filter(a => a.is_triggered).length

  return (
    <div className="glass-static rounded-2xl border border-white/5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="w-10 h-10 rounded-xl bg-gold-500/10 border border-gold-500/20 flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-gold-400">{item.symbol.slice(0, 3)}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-slate-200">{item.symbol}</p>
          {item.nickname && <p className="text-xs text-slate-500 truncate">{item.nickname}</p>}
        </div>
        {item.current_price !== null && (
          <p className="text-sm font-mono font-semibold text-slate-100">{fmt(item.current_price)}</p>
        )}
        <div className="flex items-center gap-1.5">
          {triggeredAlerts > 0 && (
            <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-cyber-green/15 text-cyber-green border border-cyber-green/25">
              <Check className="w-2.5 h-2.5" /> {triggeredAlerts}
            </span>
          )}
          {activeAlerts > 0 && (
            <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-gold-500/15 text-gold-400 border border-gold-500/25">
              <Bell className="w-2.5 h-2.5" /> {activeAlerts}
            </span>
          )}
          <button
            onClick={() => setExpanded(e => !e)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-all"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            onClick={() => del.mutate()}
            disabled={del.isPending}
            className="p-1.5 rounded-lg text-slate-600 hover:text-cyber-red hover:bg-cyber-red/10 transition-all"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expanded: alerts + add alert */}
      {expanded && (
        <div className="px-5 pb-4 border-t border-white/5 pt-3 space-y-2">
          {item.alerts.length === 0 && !addingAlert && (
            <p className="text-xs text-slate-600">{t('watchlist.noAlerts')}</p>
          )}
          {item.alerts.map(alert => (
            <AlertRow key={alert.id} alert={alert} itemId={item.id} />
          ))}
          {addingAlert && <AddAlertForm item={item} onClose={() => setAddingAlert(false)} />}
          {!addingAlert && (
            <button
              onClick={() => setAddingAlert(true)}
              className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-gold-400 transition-colors mt-1"
            >
              <Plus className="w-3.5 h-3.5" /> {t('watchlist.addAlert')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export const Watchlist = () => {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)

  const { data: items = [], isLoading } = useQuery<WatchlistItemData[]>({
    queryKey: ['watchlist'],
    queryFn: api.list,
    refetchInterval: 60_000,
    staleTime: 30_000,
  })

  const totalAlerts = items.reduce((n, i) => n + i.alerts.filter(a => a.is_active).length, 0)
  const triggered = items.reduce((n, i) => n + i.alerts.filter(a => a.is_triggered).length, 0)

  return (
    <Layout>
      <PageHeader
        title={t('watchlist.title')}
        subtitle={t('watchlist.subtitle')}
        icon={<Eye className="w-5 h-5 text-gold-400" />}
        action={
          !adding ? (
            <button onClick={() => setAdding(true)} className="btn-gold py-1.5 text-xs">
              <Plus className="w-3.5 h-3.5" /> {t('watchlist.addCoin')}
            </button>
          ) : undefined
        }
      />

      <div className="px-8 pb-8 page-enter space-y-6">
        {/* Stats row */}
        {items.length > 0 && (
          <div className="flex flex-wrap gap-4">
            <div className="glass-static rounded-xl px-4 py-3 flex items-center gap-3">
              <Eye className="w-4 h-4 text-gold-400" />
              <div>
                <p className="text-xs text-slate-500">{t('watchlist.watching')}</p>
                <p className="text-lg font-bold text-slate-100">{items.length}</p>
              </div>
            </div>
            <div className="glass-static rounded-xl px-4 py-3 flex items-center gap-3">
              <Bell className="w-4 h-4 text-cyber-cyan" />
              <div>
                <p className="text-xs text-slate-500">{t('watchlist.activeAlerts')}</p>
                <p className="text-lg font-bold text-slate-100">{totalAlerts}</p>
              </div>
            </div>
            {triggered > 0 && (
              <div className="glass-static rounded-xl px-4 py-3 flex items-center gap-3">
                <Check className="w-4 h-4 text-cyber-green" />
                <div>
                  <p className="text-xs text-slate-500">{t('watchlist.triggered')}</p>
                  <p className="text-lg font-bold text-cyber-green">{triggered}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Add form */}
        {adding && <AddCoinForm onClose={() => setAdding(false)} />}

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 rounded-full border-2 border-gold-500/20 border-t-gold-500 animate-spin" />
          </div>
        )}

        {/* Empty state */}
        {!isLoading && items.length === 0 && !adding && (
          <div className="glass-static rounded-2xl p-10 text-center">
            <Eye className="w-12 h-12 text-slate-700 mx-auto mb-4" strokeWidth={1} />
            <p className="text-slate-300 font-semibold">{t('watchlist.empty')}</p>
            <p className="text-slate-500 text-sm mt-1 mb-5">{t('watchlist.emptySub')}</p>
            <button onClick={() => setAdding(true)} className="btn-gold mx-auto">
              <Plus className="w-4 h-4" /> {t('watchlist.addFirst')}
            </button>
          </div>
        )}

        {/* Cards grid */}
        {items.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {items.map(item => (
              <WatchlistCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </Layout>
  )
}
