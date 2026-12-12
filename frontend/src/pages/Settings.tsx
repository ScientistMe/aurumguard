import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Key, Plus, Trash2, Shield, Zap, Crown, Check,
  AlertTriangle, ChevronRight, Copy, MapPin, Sparkles,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import i18n from 'i18next'
import { getKeys, addKey, deleteKey } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import { useAuth } from '../contexts/AuthContext'
import { useTour } from '../hooks/useTour'
import { useOnboarding } from '../contexts/OnboardingContext'
import { useNavigate } from 'react-router-dom'
import type { ExchangeKey } from '../types'
import clsx from 'clsx'

const EXCHANGES = [
  'binance', 'bybit', 'okx', 'kucoin',
  'kraken', 'coinbase', 'bitfinex', 'alpaca', 'ibkr',
]

const PASSPHRASE_EXCHANGES = new Set(['okx', 'kucoin'])

const exchangeColor: Record<string, string> = {
  binance:  'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',
  bybit:    'text-amber-400 bg-amber-400/10 border-amber-400/20',
  okx:      'text-sky-400 bg-sky-400/10 border-sky-400/20',
  kucoin:   'text-green-400 bg-green-400/10 border-green-400/20',
  kraken:   'text-indigo-400 bg-indigo-400/10 border-indigo-400/20',
  coinbase: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
  bitfinex: 'text-teal-400 bg-teal-400/10 border-teal-400/20',
  alpaca:   'text-cyber-green bg-cyber-green/10 border-cyber-green/20',
  ibkr:     'text-red-400 bg-red-400/10 border-red-400/20',
}

const KeyCard = ({ k, onDelete }: { k: ExchangeKey; onDelete: () => void }) => {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(k.id)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="glass rounded-xl p-4 flex items-center gap-4">
      <div className={clsx('w-10 h-10 rounded-xl flex items-center justify-center border text-xs font-bold shrink-0 capitalize', exchangeColor[k.exchange] ?? 'text-slate-400 bg-white/5 border-white/10')}>
        {k.exchange.slice(0, 3).toUpperCase()}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-200 capitalize">{k.exchange}{k.label ? ` · ${k.label}` : ''}</p>
        <button onClick={copy} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors mt-0.5">
          <span className="font-mono">{k.id.slice(0, 8)}…</span>
          {copied ? <Check className="w-3 h-3 text-cyber-green" /> : <Copy className="w-3 h-3" />}
        </button>
      </div>

      <p className="text-xs text-slate-600 font-mono shrink-0">
        {new Date(k.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
      </p>

      <button
        onClick={onDelete}
        className="p-2 rounded-lg text-slate-600 hover:text-cyber-red hover:bg-cyber-red/10 transition-all duration-200"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  )
}

const AddKeyForm = ({ onClose }: { onClose: () => void }) => {
  const qc = useQueryClient()
  const [form, setForm] = useState({ exchange: 'binance', label: '', api_key: '', api_secret: '' })
  const [error, setError] = useState('')

  const mut = useMutation({
    mutationFn: addKey,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['keys'] }); onClose() },
    onError: (err: any) => setError(err.response?.data?.detail ?? 'Failed to add key'),
  })

  const field = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    mut.mutate(form)
  }

  return (
    <div className="glass-static rounded-2xl p-5 border border-gold-500/20">
      <h4 className="text-sm font-semibold text-slate-200 mb-4">Add Exchange Key</h4>

      <div className="bg-gold-500/8 border border-gold-500/20 rounded-lg px-3 py-2.5 mb-4 flex items-start gap-2">
        <AlertTriangle className="w-3.5 h-3.5 text-gold-400 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-400">
          Grant <strong>trading only</strong> permissions — never withdrawal. AurumGuard stores keys encrypted at rest and never executes orders without your explicit confirmation.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label-xs block mb-1.5">Exchange</label>
            <select value={form.exchange} onChange={field('exchange')} className="input-dark">
              {EXCHANGES.map(e => <option key={e} value={e}>{e.toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <label className="label-xs block mb-1.5">Label (optional)</label>
            <input value={form.label} onChange={field('label')} className="input-dark" placeholder="Main account" maxLength={80} />
          </div>
        </div>
        <div>
          <label className="label-xs block mb-1.5">API Key</label>
          <input value={form.api_key} onChange={field('api_key')} required className="input-dark font-mono text-xs" placeholder="Paste your API key…" />
        </div>
        <div>
          <label className="label-xs block mb-1.5">
            API Secret
            {PASSPHRASE_EXCHANGES.has(form.exchange) && (
              <span className="ml-2 text-sky-400 font-normal normal-case">
                — for {form.exchange.toUpperCase()} use <code className="text-[10px]">&lt;secret&gt;||&lt;passphrase&gt;</code>
              </span>
            )}
          </label>
          <input
            type="password"
            value={form.api_secret}
            onChange={field('api_secret')}
            required
            className="input-dark font-mono text-xs"
            placeholder={PASSPHRASE_EXCHANGES.has(form.exchange) ? '<secret>||<passphrase>' : 'Paste your API secret…'}
          />
        </div>

        {error && <p className="text-xs text-cyber-red bg-cyber-red/10 border border-cyber-red/20 rounded-lg px-3 py-2">{error}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="btn-ghost justify-center">Cancel</button>
          <button type="submit" disabled={mut.isPending} className="btn-gold justify-center">
            {mut.isPending
              ? <span className="w-4 h-4 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
              : <><Plus className="w-4 h-4" /> Add Key</>}
          </button>
        </div>
      </form>
    </div>
  )
}

const TIER_CARDS = [
  {
    tier: 'free',
    icon: Shield,
    features: ['Crypto Discovery', 'Goal Planner', '1 Exchange Key', 'Watchlist (5 coins)'],
    color: 'text-slate-400',
    border: 'border-white/10',
  },
  {
    tier: 'pro',
    icon: Zap,
    features: ['Everything in Free', 'Whale Intelligence', 'Backtest Engine', '3 Exchange Keys', 'Dry Run Mode', 'Watchlist (50 coins)'],
    color: 'text-cyber-cyan',
    border: 'border-cyber-cyan/25',
    glow: 'shadow-[0_0_30px_rgba(34,211,238,0.06)]',
  },
  {
    tier: 'premium',
    icon: Crown,
    features: ['Everything in Pro', 'Live Order Prep', 'Priority Signals', 'Unlimited Keys', 'Unlimited Watchlist'],
    color: 'text-cyber-purple',
    border: 'border-cyber-purple/25',
    glow: 'shadow-[0_0_30px_rgba(139,92,246,0.08)]',
  },
]

export const Settings = () => {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const { user, tier } = useAuth()
  const { data: keys = [] } = useQuery({ queryKey: ['keys'], queryFn: getKeys })
  const [addingKey, setAddingKey] = useState(false)
  const { start, resetTour } = useTour()
  const { restart: restartOnboarding } = useOnboarding()
  const navigate = useNavigate()

  const handleRestartTour = () => {
    resetTour()
    start(i18n.language)
  }

  const deleteMut = useMutation({
    mutationFn: deleteKey,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['keys'] }),
  })

  return (
    <Layout>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="px-8 pb-8 page-enter space-y-8">
        {/* Account info */}
        <section>
          <p className="label-xs mb-3">Account</p>
          <div className="glass-static rounded-2xl p-5 max-w-lg">
            <div className="grid grid-cols-2 gap-4 text-sm">
              {[
                ['Email',        user?.email ?? '—'],
                ['Risk Profile', user?.risk_profile ?? '—'],
                ['Tier',         tier.toUpperCase()],
                ['Member since', user ? new Date(user.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="label-xs mb-0.5">{label}</p>
                  <p className="text-slate-200 capitalize">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Exchange Keys */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <p className="label-xs">Exchange Keys</p>
            {!addingKey && (
              <button onClick={() => setAddingKey(true)} className="btn-ghost py-1.5 text-xs">
                <Plus className="w-3.5 h-3.5" /> Add Key
              </button>
            )}
          </div>

          <div className="max-w-2xl space-y-3">
            {addingKey && <AddKeyForm onClose={() => setAddingKey(false)} />}

            {keys.length === 0 && !addingKey ? (
              <div className="glass-static rounded-xl p-8 text-center">
                <Key className="w-10 h-10 text-slate-700 mx-auto mb-3" strokeWidth={1} />
                <p className="text-sm text-slate-400">No exchange keys connected</p>
                <p className="text-xs text-slate-600 mt-1 mb-4">Connect a Binance, Kraken, Coinbase, or Alpaca key to start trading</p>
                <button onClick={() => setAddingKey(true)} className="btn-gold mx-auto">
                  <Plus className="w-4 h-4" /> Add First Key
                </button>
              </div>
            ) : (
              keys.map((k: ExchangeKey) => (
                <KeyCard key={k.id} k={k} onDelete={() => deleteMut.mutate(k.id)} />
              ))
            )}
          </div>
        </section>

        {/* Onboarding Wizard */}
        <section>
          <p className="label-xs mb-3">{t('settings.onboarding.title', 'Setup Wizard')}</p>
          <div className="glass-static rounded-2xl p-5 max-w-lg flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-200">{t('settings.onboarding.heading', 'Restart the setup wizard')}</p>
              <p className="text-xs text-slate-500 mt-0.5">{t('settings.onboarding.description', 'Walk through the platform introduction again at any time.')}</p>
            </div>
            <button
              onClick={restartOnboarding}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gold-500/30 text-gold-400 text-sm font-medium hover:bg-gold-500/10 transition-all shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              {t('onboarding.start', 'Get Started')}
            </button>
          </div>
        </section>

        {/* Guided Tour */}
        <section>
          <p className="label-xs mb-3">{t('settings.tour.title', 'Guided Tour')}</p>
          <div className="glass-static rounded-2xl p-5 max-w-lg flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-200">{t('settings.tour.heading', 'Riavvia il tour guidato')}</p>
              <p className="text-xs text-slate-500 mt-0.5">{t('settings.tour.description', 'Rivedi l\'introduzione ai componenti principali dell\'interfaccia.')}</p>
            </div>
            <button
              onClick={handleRestartTour}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gold-500/30 text-gold-400 text-sm font-medium hover:bg-gold-500/10 transition-all shrink-0"
            >
              <MapPin className="w-4 h-4" />
              {t('tour.restart', 'Restart Tour')}
            </button>
          </div>
        </section>

        {/* Subscription plans */}
        <section>
          <p className="label-xs mb-3">Subscription Plans</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl">
            {TIER_CARDS.map(({ tier: t, icon: Icon, features, color, border, glow }) => (
              <div key={t} className={clsx('glass-static rounded-2xl p-5 border transition-all duration-300', border, glow, tier === t && 'ring-1 ring-gold-500/30')}>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Icon className={clsx('w-5 h-5', color)} strokeWidth={1.5} />
                    <span className={clsx('text-sm font-bold capitalize', color)}>{t}</span>
                  </div>
                  {tier === t && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gold-500/15 text-gold-400 border border-gold-500/25">
                      Current
                    </span>
                  )}
                </div>
                <ul className="space-y-2">
                  {features.map(f => (
                    <li key={f} className="flex items-start gap-2 text-xs text-slate-400">
                      <Check className={clsx('w-3.5 h-3.5 shrink-0 mt-0.5', color)} strokeWidth={2.5} />
                      {f}
                    </li>
                  ))}
                </ul>
                {tier !== t && t !== 'free' && (
                  <button
                    onClick={() => navigate(`/checkout/${t}`)}
                    className={clsx(
                      'mt-5 w-full py-2 rounded-lg text-xs font-semibold border transition-all duration-200 flex items-center justify-center gap-1.5',
                      t === 'pro'
                        ? 'border-cyber-cyan/30 text-cyber-cyan hover:bg-cyber-cyan/10'
                        : 'border-cyber-purple/30 text-cyber-purple hover:bg-cyber-purple/10',
                    )}
                  >
                    Upgrade to {t.charAt(0).toUpperCase() + t.slice(1)} <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </Layout>
  )
}
