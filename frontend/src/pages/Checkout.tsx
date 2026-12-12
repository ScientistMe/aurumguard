import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  ChevronLeft, Check, Zap, Crown, Shield, CreditCard,
  Bitcoin, Coins, Lock, AlertTriangle, Copy, ExternalLink,
  Loader2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import {
  getBillingPlans, getPaymentProviders,
  createStripeCheckout, createPayPalCheckout, createCryptoCheckout,
  type CryptoInvoice,
} from '../api/client'

/* ── Plan metadata ─────────────────────────────────────────────── */
const PLAN_META: Record<string, {
  icon: React.ElementType
  color: string
  border: string
  glow: string
  features: string[]
}> = {
  pro: {
    icon: Zap,
    color: 'text-cyber-cyan',
    border: 'border-cyber-cyan/30',
    glow: 'shadow-[0_0_40px_rgba(34,211,238,0.08)]',
    features: [
      'Everything in Free',
      'Whale Intelligence signals',
      'Strategy Backtesting (20/day)',
      '3 Exchange API Keys',
      'AI Trade Suggestions',
      'AI Analysis (Anthropic / OpenAI)',
      'Agent — dry-run mode',
      'Tax Report (FIFO)',
      'Watchlist (50 coins)',
    ],
  },
  premium: {
    icon: Crown,
    color: 'text-cyber-purple',
    border: 'border-cyber-purple/30',
    glow: 'shadow-[0_0_40px_rgba(139,92,246,0.1)]',
    features: [
      'Everything in Pro',
      'Live Order Execution',
      'Agent — live mode',
      'Priority Signals',
      'Unlimited Exchange Keys',
      'Unlimited Backtests',
      'Unlimited Watchlist',
      'Dedicated support',
    ],
  },
}

/* ── Provider icon + label ─────────────────────────────────────── */
const PROVIDER_UI: Record<string, { icon: React.ElementType; label: string; color: string }> = {
  stripe:  { icon: CreditCard, label: 'Card (Stripe)',   color: 'text-indigo-400' },
  paypal:  { icon: CreditCard, label: 'PayPal',          color: 'text-blue-400'   },
  btc:     { icon: Bitcoin,    label: 'Bitcoin (BTC)',    color: 'text-amber-400'  },
  eth:     { icon: Coins,      label: 'Ethereum (ETH)',   color: 'text-sky-400'    },
  usdt:    { icon: Coins,      label: 'Tether (USDT)',    color: 'text-green-400'  },
}

/* ── Crypto invoice panel ──────────────────────────────────────── */
const CryptoPanel = ({ invoice }: { invoice: CryptoInvoice }) => {
  const [copied, setCopied] = useState(false)
  const copy = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="mt-4 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 space-y-4">
      <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
        <Bitcoin className="w-4 h-4" />
        Invoice created — send payment to activate your plan
      </div>

      <div>
        <p className="label-xs mb-1">Amount to send</p>
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg text-slate-100 font-bold">
            {invoice.amount_native} {invoice.currency}
          </span>
          <span className="text-xs text-slate-500">(≈ ${invoice.amount_usd.toFixed(2)} USD)</span>
        </div>
      </div>

      <div>
        <p className="label-xs mb-1">Wallet address</p>
        <button
          onClick={() => copy(invoice.wallet_address)}
          className="flex items-center gap-2 w-full text-left font-mono text-xs text-slate-300 bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 hover:border-white/20 transition group"
        >
          <span className="flex-1 truncate">{invoice.wallet_address}</span>
          {copied
            ? <Check className="w-3.5 h-3.5 text-cyber-green shrink-0" />
            : <Copy className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 shrink-0" />
          }
        </button>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 text-xs text-slate-400 space-y-1">
        <p><span className="text-slate-300 font-medium">Payment ID:</span> <span className="font-mono">{invoice.payment_id}</span></p>
        <p>{invoice.note}</p>
      </div>

      <div className="flex items-start gap-2 text-xs text-slate-500">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500/70" />
        <span>Your plan will be activated within 24 hours after the admin confirms receipt of the transaction.</span>
      </div>
    </div>
  )
}

/* ── Main page ─────────────────────────────────────────────────── */
export const Checkout = () => {
  const { tier = 'pro' } = useParams<{ tier: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()

  const [selectedProvider, setSelectedProvider] = useState<string | null>(null)
  const [invoice, setInvoice] = useState<CryptoInvoice | null>(null)

  const { data: plans = [] } = useQuery({ queryKey: ['billing-plans'], queryFn: getBillingPlans })
  const { data: providers = [] } = useQuery({ queryKey: ['billing-providers'], queryFn: getPaymentProviders })

  const plan = plans.find(p => p.tier === tier)
  const meta = PLAN_META[tier]

  const stripeCheckout = useMutation({
    mutationFn: () => createStripeCheckout(tier),
    onSuccess: (url) => { window.location.href = url },
  })

  const paypalCheckout = useMutation({
    mutationFn: () => createPayPalCheckout(tier),
    onSuccess: (url) => { window.location.href = url },
  })

  const cryptoCheckout = useMutation({
    mutationFn: (provider: string) => createCryptoCheckout(tier, provider),
    onSuccess: (inv) => setInvoice(inv),
  })

  if (!meta) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        Unknown plan. <Link to="/settings" className="ml-2 text-gold-400 hover:underline">Back to Settings</Link>
      </div>
    )
  }

  const Icon = meta.icon
  const monthlyPrice = plan?.monthly_usd ?? (tier === 'pro' ? 29 : 99)
  const isLoading = stripeCheckout.isPending || paypalCheckout.isPending || cryptoCheckout.isPending

  const handleProceed = () => {
    if (!selectedProvider) return
    if (selectedProvider === 'stripe') stripeCheckout.mutate()
    else if (selectedProvider === 'paypal') paypalCheckout.mutate()
    else cryptoCheckout.mutate(selectedProvider)
  }

  return (
    <div className="min-h-screen bg-space-950 text-slate-200">

      {/* Header bar */}
      <div className="border-b border-white/8 px-6 py-4 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300 transition"
        >
          <ChevronLeft className="w-4 h-4" />
          {t('checkout.back', 'Back')}
        </button>
        <div className="w-px h-4 bg-white/10" />
        <div className="flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-slate-600" />
          <span className="text-xs text-slate-600">{t('checkout.secure', 'Secure checkout')}</span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-10">

        {/* Title */}
        <div className="mb-8 text-center">
          <div className={clsx('inline-flex items-center gap-2.5 mb-3')}>
            <div className={clsx('w-10 h-10 rounded-xl flex items-center justify-center', meta.color, 'bg-white/5 border', meta.border)}>
              <Icon className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h1 className="text-2xl font-bold text-slate-100">
              {t('checkout.upgradeTitle', 'Upgrade to')} <span className={clsx('capitalize', meta.color)}>{tier}</span>
            </h1>
          </div>
          <p className="text-slate-500 text-sm">{t('checkout.subtitle', 'Choose your payment method and unlock all features instantly')}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* ── Left: Plan details ── */}
          <div className={clsx(
            'lg:col-span-3 glass rounded-3xl p-7 border',
            meta.border, meta.glow,
          )}>
            <div className="flex items-start justify-between mb-5">
              <div>
                <p className="label-xs mb-1">{t('checkout.planLabel', 'Plan')}</p>
                <div className="flex items-baseline gap-2">
                  <span className={clsx('text-3xl font-bold', meta.color)}>${monthlyPrice}</span>
                  <span className="text-slate-500 text-sm">{t('checkout.perMonth', '/month')}</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{t('checkout.billedMonthly', 'Billed monthly · cancel anytime')}</p>
              </div>
              <span className={clsx(
                'text-xs font-semibold px-3 py-1 rounded-full border capitalize',
                meta.color,
                'bg-white/5',
                meta.border,
              )}>
                {tier}
              </span>
            </div>

            <div className="w-full h-px bg-white/8 mb-5" />

            <p className="label-xs mb-3">{t('checkout.includes', "What's included")}</p>
            <ul className="space-y-2.5">
              {meta.features.map(f => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-slate-300">
                  <Check className={clsx('w-4 h-4 shrink-0 mt-0.5', meta.color)} strokeWidth={2.5} />
                  {f}
                </li>
              ))}
            </ul>

            <div className="mt-6 flex items-center gap-2 text-xs text-slate-600">
              <Lock className="w-3 h-3" />
              <span>{t('checkout.encrypted', 'Keys encrypted at rest · two-phase order confirmation · EU MiCA compliant')}</span>
            </div>
          </div>

          {/* ── Right: Order summary + payment ── */}
          <div className="lg:col-span-2 space-y-4">

            {/* Order summary card */}
            <div className="glass-static rounded-2xl p-5 border border-white/10">
              <p className="label-xs mb-3">{t('checkout.orderSummary', 'Order Summary')}</p>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-slate-400 capitalize">{tier} — {t('checkout.monthly', 'monthly')}</span>
                <span className="text-slate-200 font-semibold">${monthlyPrice.toFixed(2)}</span>
              </div>
              <div className="w-full h-px bg-white/8 my-3" />
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-200">{t('checkout.total', 'Total today')}</span>
                <span className={clsx('text-lg font-bold', meta.color)}>${monthlyPrice.toFixed(2)}</span>
              </div>
            </div>

            {/* Payment method */}
            <div className="glass-static rounded-2xl p-5 border border-white/10">
              <p className="label-xs mb-3">{t('checkout.paymentMethod', 'Payment Method')}</p>

              {providers.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">{t('checkout.noProviders', 'No payment methods configured — contact support')}</p>
              ) : (
                <div className="space-y-2">
                  {providers.map(({ provider, label }: { provider: string; label: string }) => {
                    const ui = PROVIDER_UI[provider] ?? { icon: CreditCard, label, color: 'text-slate-400' }
                    const PIcon = ui.icon
                    const isSelected = selectedProvider === provider
                    return (
                      <button
                        key={provider}
                        onClick={() => { setSelectedProvider(provider); setInvoice(null) }}
                        className={clsx(
                          'w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-150 text-left',
                          isSelected
                            ? clsx('border-gold-500/40 bg-gold-500/8', ui.color)
                            : 'border-white/10 hover:border-white/20 text-slate-400 hover:text-slate-200',
                        )}
                      >
                        <PIcon className={clsx('w-4 h-4 shrink-0', isSelected ? ui.color : '')} strokeWidth={1.5} />
                        <span className="text-sm font-medium flex-1">{ui.label}</span>
                        {isSelected && <Check className="w-4 h-4 text-gold-400" strokeWidth={2.5} />}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Error */}
              {(stripeCheckout.isError || cryptoCheckout.isError) && (
                <div className="mt-3 flex items-center gap-2 text-xs text-cyber-red bg-cyber-red/8 border border-cyber-red/20 rounded-lg px-3 py-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {(stripeCheckout.error as any)?.response?.data?.detail ??
                   (cryptoCheckout.error as any)?.response?.data?.detail ??
                   'Something went wrong — please try again'}
                </div>
              )}

              {/* Proceed button */}
              {!invoice && (
                <button
                  onClick={handleProceed}
                  disabled={!selectedProvider || isLoading || providers.length === 0}
                  className={clsx(
                    'mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all duration-200',
                    selectedProvider && !isLoading
                      ? clsx('border', meta.border, meta.color, 'bg-white/5 hover:bg-white/10')
                      : 'border border-white/10 text-slate-600 cursor-not-allowed',
                  )}
                >
                  {isLoading
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('checkout.processing', 'Processing…')}</>
                    : selectedProvider === 'stripe'
                      ? <><ExternalLink className="w-4 h-4" /> {t('checkout.goToStripe', 'Continue to Stripe')}</>
                      : <><Bitcoin className="w-4 h-4" /> {t('checkout.createInvoice', 'Create Crypto Invoice')}</>
                  }
                </button>
              )}

              {/* Stripe note */}
              {selectedProvider === 'stripe' && !invoice && (
                <p className="mt-2 text-center text-[11px] text-slate-600">
                  {t('checkout.stripeNote', "You'll be redirected to Stripe's secure payment page")}
                </p>
              )}
            </div>

            {/* Crypto invoice panel */}
            {invoice && <CryptoPanel invoice={invoice} />}
          </div>

        </div>
      </div>
    </div>
  )
}
