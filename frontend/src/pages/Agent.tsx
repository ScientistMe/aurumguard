import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bot, Play, Trash2, Plus, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle, XCircle, Clock,
  Zap, Crown, Activity, RefreshCw, ToggleLeft, ToggleRight,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import {
  getAgentPolicies, createAgentPolicy, updateAgentPolicy,
  deleteAgentPolicy, triggerAgentRun, getAgentRuns, getKeys,
} from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import { useAuth } from '../contexts/AuthContext'
import type { AgentPolicy, AgentRun, ExchangeKey } from '../types'

/* ── Tier gate helper ──────────────────────────────────────────────── */
const TierGate = ({ tier, required, children }: { tier: string; required: string; children: React.ReactNode }) => {
  const { t } = useTranslation()
  const order = ['free', 'pro', 'premium']
  if (order.indexOf(tier) >= order.indexOf(required)) return <>{children}</>
  return (
    <div className="glass rounded-2xl p-10 flex flex-col items-center gap-4 text-center">
      <Crown className="w-10 h-10 text-gold-400" strokeWidth={1.5} />
      <p className="text-slate-300 font-semibold">{t('agent.proRequired')}</p>
      <p className="text-xs text-slate-500">{t('tier.featureLocked', { tier: required.toUpperCase() })}</p>
    </div>
  )
}

/* ── Status badge ──────────────────────────────────────────────────── */
const RunStatusBadge = ({ status }: { status: string }) => {
  const cls = {
    running:   'text-gold-400 bg-gold-500/10 border-gold-500/20',
    completed: 'text-cyber-green bg-cyber-green/10 border-cyber-green/20',
    failed:    'text-cyber-red bg-cyber-red/10 border-cyber-red/20',
  }[status] ?? 'text-slate-400 bg-white/5 border-white/10'

  const Icon = { running: Clock, completed: CheckCircle, failed: XCircle }[status] ?? Clock

  return (
    <span className={clsx('text-xs px-2 py-0.5 rounded-full border flex items-center gap-1.5 w-fit', cls)}>
      <Icon className="w-3 h-3" />
      {status}
    </span>
  )
}

/* ── Mode badge ────────────────────────────────────────────────────── */
const ModeBadge = ({ mode }: { mode: string }) =>
  mode === 'live'
    ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyber-red/20 text-cyber-red border border-cyber-red/30">LIVE</span>
    : <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyber-cyan/10 text-cyber-cyan border border-cyber-cyan/20">SIM</span>

/* ── Policy Form ───────────────────────────────────────────────────── */
interface PolicyFormProps {
  initial?: Partial<AgentPolicy>
  exchangeKeys: ExchangeKey[]
  tier: string
  onSave: (data: object) => void
  onCancel: () => void
  saving: boolean
}

const PolicyForm = ({ initial, exchangeKeys, tier, onSave, onCancel, saving }: PolicyFormProps) => {
  const { t } = useTranslation()
  const [name, setName] = useState(initial?.name ?? '')
  const [symbols, setSymbols] = useState((initial?.symbols ?? []).join(', '))
  const [side, setSide] = useState<'buy' | 'sell' | 'both'>(initial?.side ?? 'both')
  const [maxTrade, setMaxTrade] = useState(initial?.max_per_trade_usd ?? 100)
  const [maxDaily, setMaxDaily] = useState(initial?.max_daily_trades ?? 5)
  const [maxLoss, setMaxLoss] = useState(initial?.max_daily_loss_pct ?? 2)
  const [mode, setMode] = useState<'dry_run' | 'live'>(initial?.mode ?? 'dry_run')
  const [trigger, setTrigger] = useState<'manual' | 'hourly' | 'daily'>(initial?.trigger_type ?? 'manual')
  const [keyId, setKeyId] = useState(initial?.exchange_key_id ?? '')

  const canLive = tier === 'premium'

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const syms = symbols.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
    onSave({
      name, symbols: syms, side,
      max_per_trade_usd: maxTrade, max_daily_trades: maxDaily, max_daily_loss_pct: maxLoss,
      mode, trigger_type: trigger,
      exchange_key_id: keyId || null,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.policyName')}</label>
          <input value={name} onChange={e => setName(e.target.value)} required
            className="input-dark w-full py-2" placeholder="My BTC Agent" />
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.symbols')}</label>
          <input value={symbols} onChange={e => setSymbols(e.target.value)}
            className="input-dark w-full py-2" placeholder="BTC, ETH, SOL" />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.side')}</label>
          <select value={side} onChange={e => setSide(e.target.value as 'buy' | 'sell' | 'both')} className="input-dark w-full py-2 text-sm">
            <option value="buy">{t('agent.buy')}</option>
            <option value="sell">{t('agent.sell')}</option>
            <option value="both">{t('agent.both')}</option>
          </select>
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.maxPerTrade')}</label>
          <input type="number" value={maxTrade} onChange={e => setMaxTrade(+e.target.value)} min={1}
            className="input-dark w-full py-2" />
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.maxDailyTrades')}</label>
          <input type="number" value={maxDaily} onChange={e => setMaxDaily(+e.target.value)} min={1} max={50}
            className="input-dark w-full py-2" />
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.maxDailyLoss')}</label>
          <input type="number" value={maxLoss} onChange={e => setMaxLoss(+e.target.value)} min={0.1} max={100} step={0.1}
            className="input-dark w-full py-2" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.mode')}</label>
          <select value={mode} onChange={e => setMode(e.target.value as 'dry_run' | 'live')} className="input-dark w-full py-2 text-sm">
            <option value="dry_run">{t('agent.dryRun')}</option>
            <option value="live" disabled={!canLive}>{t('agent.live')}{!canLive ? ' 🔒' : ''}</option>
          </select>
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.trigger')}</label>
          <select value={trigger} onChange={e => setTrigger(e.target.value as 'manual' | 'hourly' | 'daily')} className="input-dark w-full py-2 text-sm">
            <option value="manual">{t('agent.manual')}</option>
            <option value="hourly">{t('agent.hourly')}</option>
            <option value="daily">{t('agent.daily')}</option>
          </select>
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('agent.exchangeKey')}</label>
          <select value={keyId} onChange={e => setKeyId(e.target.value)} className="input-dark w-full py-2 text-sm">
            <option value="">{t('agent.noKey')}</option>
            {exchangeKeys.map(k => (
              <option key={k.id} value={k.id}>{k.exchange} — {k.label || k.id.slice(0, 8)}</option>
            ))}
          </select>
        </div>
      </div>

      {mode === 'live' && (
        <div className="flex items-start gap-3 p-3 bg-cyber-red/8 border border-cyber-red/20 rounded-xl">
          <AlertTriangle className="w-4 h-4 text-cyber-red shrink-0 mt-0.5" />
          <p className="text-xs text-cyber-red/80">{t('agent.modeWarning')}</p>
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button type="submit" disabled={saving}
          className="btn-primary py-2 px-5 text-sm flex items-center gap-2">
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {initial?.id ? t('agent.update') : t('agent.create')}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost py-2 px-4 text-sm">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}

/* ── Run Row ───────────────────────────────────────────────────────── */
const RunRow = ({ run }: { run: AgentRun }) => {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      <tr
        className="border-b border-white/5 hover:bg-white/3 cursor-pointer transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        <td className="px-4 py-3 text-xs text-slate-500 font-mono">
          {new Date(run.started_at).toLocaleString()}
        </td>
        <td className="px-4 py-3"><ModeBadge mode={run.mode} /></td>
        <td className="px-4 py-3"><RunStatusBadge status={run.status} /></td>
        <td className="px-4 py-3 font-mono text-sm text-slate-300">
          {run.trades_executed}/{run.trades_attempted}
        </td>
        <td className="px-4 py-3">
          {expanded ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
        </td>
      </tr>
      {expanded && run.log.length > 0 && (
        <tr className="border-b border-white/5 bg-space-900/60">
          <td colSpan={5} className="px-4 py-3">
            <div className="max-h-48 overflow-y-auto space-y-1">
              {run.log.map((entry, i) => (
                <div key={i} className={clsx(
                  'text-xs font-mono px-2 py-0.5 rounded',
                  entry.level === 'error' ? 'text-cyber-red' :
                  entry.level === 'warn'  ? 'text-gold-400' : 'text-slate-400'
                )}>
                  <span className="text-slate-600 mr-2">{new Date(entry.ts).toLocaleTimeString()}</span>
                  {entry.msg}
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

/* ── Policy Card ───────────────────────────────────────────────────── */
const PolicyCard = ({
  policy, exchangeKeys, tier, onDelete, onUpdate, onRun,
}: {
  policy: AgentPolicy
  exchangeKeys: ExchangeKey[]
  tier: string
  onDelete: () => void
  onUpdate: (data: object) => void
  onRun: () => void
}) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [showRuns, setShowRuns] = useState(false)

  const { data: runs = [] } = useQuery<AgentRun[]>({
    queryKey: ['agent-runs', policy.id],
    queryFn: () => getAgentRuns(policy.id),
    enabled: showRuns,
    staleTime: 10_000,
  })

  return (
    <div className="glass-static rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Bot className={clsx('w-5 h-5 shrink-0', policy.is_active ? 'text-cyber-green' : 'text-slate-500')} strokeWidth={1.5} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-semibold text-slate-200 truncate">{policy.name}</p>
              <ModeBadge mode={policy.mode} />
              {policy.is_active && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyber-green/15 text-cyber-green border border-cyber-green/20">
                  ON
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              {policy.symbols.slice(0, 5).map(s => (
                <span key={s} className="text-[10px] font-mono bg-white/6 text-slate-400 px-1.5 py-0.5 rounded">{s}</span>
              ))}
              {policy.symbols.length > 5 && (
                <span className="text-[10px] text-slate-600">+{policy.symbols.length - 5}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onUpdate({ is_active: !policy.is_active })}
            title={policy.is_active ? t('agent.deactivate') : t('agent.activate')}
            className="p-1.5 rounded-lg hover:bg-white/8 transition-colors"
          >
            {policy.is_active
              ? <ToggleRight className="w-5 h-5 text-cyber-green" />
              : <ToggleLeft className="w-5 h-5 text-slate-500" />}
          </button>
          <button
            onClick={onRun}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-cyber-cyan/25 text-cyber-cyan hover:bg-cyber-cyan/10 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {t('agent.runNow')}
          </button>
          <button onClick={() => setEditing(e => !e)} className="p-1.5 rounded-lg hover:bg-white/8 transition-colors text-slate-400">
            {editing ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button onClick={onDelete} className="p-1.5 rounded-lg hover:bg-cyber-red/10 text-slate-500 hover:text-cyber-red transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Params summary */}
      <div className="px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-white/5">
        {[
          { label: t('orders.side'), value: policy.side },
          { label: t('agent.maxPerTrade'), value: `$${policy.max_per_trade_usd}` },
          { label: t('agent.maxDailyTrades'), value: policy.max_daily_trades },
          { label: t('agent.maxDailyLoss'), value: `${policy.max_daily_loss_pct}%` },
        ].map(({ label, value }) => (
          <div key={label}>
            <p className="label-xs">{label}</p>
            <p className="font-mono text-slate-200 mt-0.5">{value}</p>
          </div>
        ))}
      </div>

      {/* Edit form */}
      {editing && (
        <div className="px-5 py-4 border-b border-white/5">
          <PolicyForm
            initial={policy}
            exchangeKeys={exchangeKeys}
            tier={tier}
            onSave={data => { onUpdate(data); setEditing(false) }}
            onCancel={() => setEditing(false)}
            saving={false}
          />
        </div>
      )}

      {/* Runs section */}
      <div className="px-5 py-3">
        <button
          onClick={() => setShowRuns(e => !e)}
          className="flex items-center gap-2 text-xs text-slate-500 hover:text-slate-300 transition-colors"
        >
          <Activity className="w-3.5 h-3.5" />
          {t('agent.runHistory')}
          {showRuns ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showRuns && (
          <div className="mt-3">
            {runs.length === 0 ? (
              <p className="text-xs text-slate-600 py-4 text-center">{t('agent.noRuns')}</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/5">
                    {[t('common.date'), t('agent.mode'), t('common.status'), 'Trades', ''].map(h => (
                      <th key={h} className="px-4 py-2 text-left label-xs">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {runs.map(r => <RunRow key={r.id} run={r} />)}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Main page ─────────────────────────────────────────────────────── */
export const Agent = () => {
  const { t } = useTranslation()
  const { tier } = useAuth()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [runningId, setRunningId] = useState<string | null>(null)

  const { data: policies = [], isLoading } = useQuery<AgentPolicy[]>({
    queryKey: ['agent-policies'],
    queryFn: getAgentPolicies,
    staleTime: 15_000,
    enabled: tier !== 'free',
  })

  const { data: keys = [] } = useQuery<ExchangeKey[]>({
    queryKey: ['exchange-keys'],
    queryFn: getKeys,
    staleTime: 60_000,
  })

  const createMut = useMutation({
    mutationFn: createAgentPolicy,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['agent-policies'] }); setShowForm(false) },
  })

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: object }) => updateAgentPolicy(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agent-policies'] }),
  })

  const deleteMut = useMutation({
    mutationFn: deleteAgentPolicy,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agent-policies'] }),
  })

  const runMut = useMutation({
    mutationFn: triggerAgentRun,
    onSuccess: (_data, id) => {
      setRunningId(null)
      qc.invalidateQueries({ queryKey: ['agent-runs', id] })
    },
    onError: () => setRunningId(null),
  })

  const handleRun = (id: string) => {
    setRunningId(id)
    runMut.mutate(id)
  }

  return (
    <Layout>
      <PageHeader
        title={t('agent.title')}
        subtitle={t('agent.subtitle')}
        action={
          tier !== 'free' && (
            <button onClick={() => setShowForm(e => !e)} className="btn-primary py-2 px-4 flex items-center gap-2 text-sm">
              <Plus className="w-4 h-4" />
              {t('agent.newPolicy')}
            </button>
          )
        }
      />

      <div className="px-8 pb-8 page-enter space-y-5">
        <TierGate tier={tier} required="pro">
          {/* Create form */}
          {showForm && (
            <div className="glass-static rounded-2xl p-5">
              <p className="font-semibold text-slate-200 mb-4">{t('agent.newPolicy')}</p>
              <PolicyForm
                exchangeKeys={keys}
                tier={tier}
                onSave={data => createMut.mutate(data as Parameters<typeof createAgentPolicy>[0])}
                onCancel={() => setShowForm(false)}
                saving={createMut.isPending}
              />
            </div>
          )}

          {/* Policy list */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
            </div>
          ) : policies.length === 0 ? (
            <div className="glass rounded-2xl py-16 flex flex-col items-center gap-4 text-center">
              <Bot className="w-12 h-12 text-slate-600" strokeWidth={1.5} />
              <p className="text-slate-400">{t('agent.noPolicies')}</p>
              <button onClick={() => setShowForm(true)} className="btn-primary py-2 px-5 text-sm flex items-center gap-2">
                <Plus className="w-4 h-4" /> {t('agent.newPolicy')}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {policies.map(p => (
                <div key={p.id} className="relative">
                  {runningId === p.id && (
                    <div className="absolute inset-0 rounded-2xl bg-black/40 flex items-center justify-center z-10">
                      <div className="flex items-center gap-3 text-cyber-cyan">
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        <span className="text-sm font-semibold">Running…</span>
                      </div>
                    </div>
                  )}
                  <PolicyCard
                    policy={p}
                    exchangeKeys={keys}
                    tier={tier}
                    onDelete={() => deleteMut.mutate(p.id)}
                    onUpdate={data => updateMut.mutate({ id: p.id, data })}
                    onRun={() => handleRun(p.id)}
                  />
                </div>
              ))}
            </div>
          )}
        </TierGate>
      </div>
    </Layout>
  )
}
