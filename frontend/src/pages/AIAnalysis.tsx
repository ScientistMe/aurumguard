import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Brain, Key, Trash2, Plus, RefreshCw, Crown,
  AlertTriangle, TrendingUp, TrendingDown, Eye, Minus,
  ChevronDown, ChevronUp, Sparkles,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { getLLMKeys, addLLMKey, deleteLLMKey, runAIAnalysis } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import { useAuth } from '../contexts/AuthContext'
import type { LLMKey, AIAnalysis, AISignal } from '../types'
import i18n from 'i18next'

/* ── Tier gate ─────────────────────────────────────────────────────── */
const TierGate = ({ tier, children }: { tier: string; children: React.ReactNode }) => {
  const { t } = useTranslation()
  const allowed = tier === 'pro' || tier === 'premium'
  if (allowed) return <>{children}</>
  return (
    <div className="glass rounded-2xl p-10 flex flex-col items-center gap-4 text-center">
      <Crown className="w-10 h-10 text-gold-400" strokeWidth={1.5} />
      <p className="text-slate-300 font-semibold">{t('aiAnalysis.proRequired')}</p>
      <p className="text-xs text-slate-500">{t('tier.featureLocked', { tier: 'PRO' })}</p>
    </div>
  )
}

/* ── Signal card ───────────────────────────────────────────────────── */
const SignalCard = ({ signal }: { signal: AISignal }) => {
  const { t } = useTranslation()
  const actionMeta: Record<string, { color: string; Icon: React.ElementType }> = {
    buy_candidate:  { color: 'text-cyber-green border-cyber-green/20 bg-cyber-green/8',  Icon: TrendingUp },
    sell_candidate: { color: 'text-cyber-red   border-cyber-red/20   bg-cyber-red/8',   Icon: TrendingDown },
    watch:          { color: 'text-gold-400    border-gold-500/20    bg-gold-500/8',    Icon: Eye },
    neutral:        { color: 'text-slate-400   border-white/10       bg-white/4',       Icon: Minus },
  }
  const meta = actionMeta[signal.action] ?? actionMeta.neutral

  return (
    <div className={clsx('rounded-xl border p-4 space-y-2', meta.color)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <meta.Icon className="w-4 h-4" strokeWidth={2} />
          <span className="font-bold font-mono text-sm">{signal.symbol}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs capitalize">{t(`aiAnalysis.actions.${signal.action}`)}</span>
          <span className="text-xs font-mono opacity-70">{Math.round(signal.confidence * 100)}%</span>
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
        <div
          className="h-full rounded-full bg-current opacity-60 transition-all"
          style={{ width: `${signal.confidence * 100}%` }}
        />
      </div>
      <p className="text-xs opacity-80 leading-relaxed">{signal.rationale}</p>
    </div>
  )
}

/* ── Key form ──────────────────────────────────────────────────────── */
const LLMKeyForm = ({ onSave, onCancel, saving }: {
  onSave: (data: { provider: string; label: string; api_key: string; model_preference: string }) => void
  onCancel: () => void
  saving: boolean
}) => {
  const { t } = useTranslation()
  const [provider, setProvider] = useState<'anthropic' | 'openai'>('anthropic')
  const [label, setLabel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSave({ provider, label, api_key: apiKey, model_preference: model })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="label-xs mb-1.5 block">{t('aiAnalysis.provider')}</label>
          <select value={provider} onChange={e => setProvider(e.target.value as 'anthropic' | 'openai')}
            className="input-dark w-full py-2 text-sm">
            <option value="anthropic">{t('aiAnalysis.anthropic')}</option>
            <option value="openai">{t('aiAnalysis.openai')}</option>
          </select>
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('aiAnalysis.label')}</label>
          <input value={label} onChange={e => setLabel(e.target.value)}
            className="input-dark w-full py-2" placeholder="My Claude Key" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="label-xs mb-1.5 block">{t('aiAnalysis.apiKey')}</label>
          <input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} required
            className="input-dark w-full py-2 font-mono" placeholder="sk-ant-..." />
        </div>
        <div>
          <label className="label-xs mb-1.5 block">{t('aiAnalysis.modelPreference')}</label>
          <input value={model} onChange={e => setModel(e.target.value)} className="input-dark w-full py-2"
            placeholder={provider === 'anthropic' ? t('aiAnalysis.anthropicModelHint') : t('aiAnalysis.openaiModelHint')} />
        </div>
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={saving}
          className="btn-primary py-2 px-5 text-sm flex items-center gap-2">
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
          {t('aiAnalysis.addKey')}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost py-2 px-4 text-sm">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}

/* ── Main page ─────────────────────────────────────────────────────── */
export const AIAnalysisPage = () => {
  const { t } = useTranslation()
  const { tier } = useAuth()
  const qc = useQueryClient()
  const [showKeyForm, setShowKeyForm] = useState(false)
  const [symbols, setSymbols] = useState('')
  const [includeWhales, setIncludeWhales] = useState(true)
  const [analysis, setAnalysis] = useState<AIAnalysis | null>(null)
  const [showRaw, setShowRaw] = useState(false)

  const { data: keys = [], isLoading: keysLoading } = useQuery<LLMKey[]>({
    queryKey: ['llm-keys'],
    queryFn: getLLMKeys,
    staleTime: 30_000,
    enabled: tier !== 'free',
  })

  const addKeyMut = useMutation({
    mutationFn: addLLMKey,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['llm-keys'] }); setShowKeyForm(false) },
  })

  const deleteKeyMut = useMutation({
    mutationFn: deleteLLMKey,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['llm-keys'] }),
  })

  const analyzeMut = useMutation({
    mutationFn: runAIAnalysis,
    onSuccess: data => setAnalysis(data),
  })

  const handleAnalyze = () => {
    const syms = symbols.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
    analyzeMut.mutate({
      symbols: syms.length > 0 ? syms : undefined,
      include_whales: includeWhales,
      lang: i18n.language?.slice(0, 2) ?? 'en',
    })
  }

  const providerBadge = (p: string) =>
    p === 'anthropic'
      ? 'text-cyber-purple bg-cyber-purple/10 border-cyber-purple/20'
      : 'text-cyber-cyan bg-cyber-cyan/10 border-cyber-cyan/20'

  return (
    <Layout>
      <PageHeader
        title={t('aiAnalysis.title')}
        subtitle={t('aiAnalysis.subtitle')}
      />

      <div className="px-8 pb-8 page-enter space-y-6">
        <TierGate tier={tier}>
          {/* Keys section */}
          <div className="glass-static rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-gold-400" strokeWidth={1.5} />
                <span className="text-sm font-semibold text-slate-200">LLM Keys</span>
              </div>
              <button onClick={() => setShowKeyForm(e => !e)} className="btn-ghost py-1.5 px-3 text-xs flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                {t('aiAnalysis.addKey')}
              </button>
            </div>

            {showKeyForm && (
              <div className="px-5 py-4 border-b border-white/5">
                <LLMKeyForm
                  onSave={addKeyMut.mutate}
                  onCancel={() => setShowKeyForm(false)}
                  saving={addKeyMut.isPending}
                />
              </div>
            )}

            {keysLoading ? (
              <div className="py-8 flex justify-center">
                <div className="w-6 h-6 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
              </div>
            ) : keys.length === 0 && !showKeyForm ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm text-slate-500">{t('aiAnalysis.noKey')}</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {keys.map(k => (
                  <div key={k.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className={clsx('text-xs px-2 py-0.5 rounded-full border capitalize', providerBadge(k.provider))}>
                        {k.provider}
                      </span>
                      <span className="text-sm text-slate-300">{k.label || '—'}</span>
                      {k.model_preference && (
                        <span className="text-xs text-slate-500 font-mono">{k.model_preference}</span>
                      )}
                    </div>
                    <button
                      onClick={() => { if (window.confirm(t('aiAnalysis.deleteKey'))) deleteKeyMut.mutate(k.id) }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-cyber-red hover:bg-cyber-red/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Analysis controls */}
          <div className="glass-static rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-gold-400" strokeWidth={1.5} />
              <span className="text-sm font-semibold text-slate-200">{t('aiAnalysis.analyze')}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label-xs mb-1.5 block">{t('aiAnalysis.symbols')}</label>
                <input
                  value={symbols}
                  onChange={e => setSymbols(e.target.value)}
                  className="input-dark w-full py-2"
                  placeholder="BTC, ETH, SOL (leave empty for top 10)"
                />
              </div>
              <div className="flex items-end gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeWhales}
                    onChange={e => setIncludeWhales(e.target.checked)}
                    className="w-4 h-4 rounded border-white/20 bg-space-800 text-gold-500"
                  />
                  <span className="text-sm text-slate-300">{t('aiAnalysis.includeWhales')}</span>
                </label>
              </div>
            </div>

            <button
              onClick={handleAnalyze}
              disabled={analyzeMut.isPending || keys.length === 0}
              className="btn-primary py-2.5 px-6 flex items-center gap-2 text-sm"
            >
              {analyzeMut.isPending ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> {t('aiAnalysis.analyzing')}</>
              ) : (
                <><Brain className="w-4 h-4" /> {t('aiAnalysis.analyze')}</>
              )}
            </button>

            {keys.length === 0 && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                {t('aiAnalysis.noKey')}
              </p>
            )}
          </div>

          {/* Results */}
          {analysis ? (
            <div className="space-y-4">
              {/* Metadata */}
              <div className="flex items-center gap-3 flex-wrap">
                <span className={clsx('text-xs px-2 py-0.5 rounded-full border capitalize', providerBadge(analysis.provider))}>
                  {analysis.provider}
                </span>
                <span className="text-xs text-slate-500 font-mono">{analysis.model}</span>
                <span className="text-xs text-slate-600">
                  {t('aiAnalysis.generatedAt')}: {new Date(analysis.generated_at).toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                {/* Analysis text */}
                <div className="xl:col-span-2 glass-static rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="label-xs">{t('aiAnalysis.analysis')}</p>
                    <button
                      onClick={() => setShowRaw(e => !e)}
                      className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1"
                    >
                      {showRaw ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      raw
                    </button>
                  </div>
                  {showRaw ? (
                    <pre className="text-xs text-slate-400 font-mono whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
                      {analysis.analysis}
                    </pre>
                  ) : (
                    <div className="prose prose-invert prose-sm max-w-none text-slate-300 leading-relaxed max-h-96 overflow-y-auto space-y-2">
                      {analysis.analysis
                        .replace(/```json[\s\S]*?```/g, '')  // rimuove il blocco JSON dalla vista
                        .split('\n')
                        .filter(l => l.trim())
                        .map((line, i) => <p key={i} className="text-sm text-slate-300">{line}</p>)
                      }
                    </div>
                  )}
                </div>

                {/* Signals */}
                <div className="glass-static rounded-2xl p-5 space-y-3">
                  <p className="label-xs">{t('aiAnalysis.signals')}</p>
                  {analysis.signals.length === 0 ? (
                    <p className="text-xs text-slate-600 py-4 text-center">No signals extracted</p>
                  ) : (
                    <div className="space-y-2">
                      {analysis.signals.map((s, i) => <SignalCard key={i} signal={s} />)}
                    </div>
                  )}
                </div>
              </div>

              {/* Disclaimer */}
              <div className="flex items-start gap-3 p-3 bg-white/3 border border-white/8 rounded-xl">
                <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-500">{t('aiAnalysis.disclaimer')}</p>
              </div>
            </div>
          ) : (
            <div className="glass rounded-2xl py-16 flex flex-col items-center gap-4 text-center">
              <Brain className="w-12 h-12 text-slate-600" strokeWidth={1} />
              <p className="text-slate-500 text-sm">{t('aiAnalysis.noAnalysis')}</p>
            </div>
          )}
        </TierGate>
      </div>
    </Layout>
  )
}
