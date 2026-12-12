import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CreditCard, Bitcoin, Wallet, BookOpen, ShieldCheck, ShieldAlert,
  Download, CheckCircle, Clock, XCircle, RefreshCw, Edit2, Save, X,
  ToggleLeft, ToggleRight, ExternalLink,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import {
  getAdminPlanPrices, updateAdminPlanPrice,
  getAdminWallets, updateAdminWallet,
  getAdminPayments, confirmAdminPayment,
  getAdminLedger, verifyAdminLedger, exportAdminLedger,
} from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { PlanPrice, WalletConfig, Payment, LedgerEntry } from '../types'

type Tab = 'plans' | 'wallets' | 'payments' | 'ledger'

const PROVIDER_ICONS: Record<string, string> = {
  stripe: '💳',
  paypal: '🅿️',
  btc: '₿',
  eth: 'Ξ',
  usdt: '💵',
}

const STATUS_STYLES: Record<string, string> = {
  pending:   'text-gold-400 bg-gold-500/10 border-gold-500/20',
  completed: 'text-cyber-green bg-cyber-green/10 border-cyber-green/20',
  failed:    'text-cyber-red bg-cyber-red/10 border-cyber-red/20',
  refunded:  'text-slate-400 bg-white/5 border-white/10',
}

/* ── Plan Price Row ────────────────────────────────────────────────── */
const PlanRow = ({ plan, onSave }: { plan: PlanPrice; onSave: (t: string, d: object) => void }) => {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [monthly, setMonthly] = useState(String(plan.monthly_usd))
  const [yearly, setYearly] = useState(plan.yearly_usd != null ? String(plan.yearly_usd) : '')
  const [stripeM, setStripeM] = useState(plan.stripe_monthly_price_id ?? '')
  const [stripeY, setStripeY] = useState(plan.stripe_yearly_price_id ?? '')
  const isFree = plan.tier === 'free'

  const save = () => {
    onSave(plan.tier, {
      monthly_usd: parseFloat(monthly) || 0,
      yearly_usd: yearly ? parseFloat(yearly) : null,
      stripe_monthly_price_id: stripeM || null,
      stripe_yearly_price_id: stripeY || null,
    })
    setEditing(false)
  }

  return (
    <tr className="border-t border-white/5">
      <td className="py-3 px-4">
        <span className={clsx('text-xs font-bold px-2 py-0.5 rounded uppercase', {
          'text-slate-400 bg-white/5': plan.tier === 'free',
          'text-blue-400 bg-blue-500/10': plan.tier === 'pro',
          'text-gold-400 bg-gold-500/10': plan.tier === 'premium',
        })}>
          {plan.tier}
        </span>
      </td>
      {editing ? (
        <>
          <td className="py-2 px-4">
            <input
              type="number" min="0" step="0.01" disabled={isFree}
              value={monthly} onChange={e => setMonthly(e.target.value)}
              className="input-field w-28 text-sm"
            />
          </td>
          <td className="py-2 px-4">
            <input
              type="number" min="0" step="0.01"
              value={yearly} onChange={e => setYearly(e.target.value)}
              placeholder="—"
              className="input-field w-28 text-sm"
            />
          </td>
          <td className="py-2 px-4">
            <input
              value={stripeM} onChange={e => setStripeM(e.target.value)}
              placeholder="price_..."
              className="input-field w-40 text-sm font-mono"
            />
          </td>
          <td className="py-2 px-4">
            <input
              value={stripeY} onChange={e => setStripeY(e.target.value)}
              placeholder="price_..."
              className="input-field w-40 text-sm font-mono"
            />
          </td>
          <td className="py-2 px-4">
            <div className="flex gap-2">
              <button onClick={save} className="btn-primary text-xs py-1 px-2"><Save className="w-3 h-3" /></button>
              <button onClick={() => setEditing(false)} className="btn-ghost text-xs py-1 px-2"><X className="w-3 h-3" /></button>
            </div>
          </td>
        </>
      ) : (
        <>
          <td className="py-3 px-4 text-slate-200">${plan.monthly_usd.toFixed(2)}</td>
          <td className="py-3 px-4 text-slate-400">{plan.yearly_usd != null ? `$${plan.yearly_usd.toFixed(2)}` : '—'}</td>
          <td className="py-3 px-4 text-slate-500 font-mono text-xs">{plan.stripe_monthly_price_id || '—'}</td>
          <td className="py-3 px-4 text-slate-500 font-mono text-xs">{plan.stripe_yearly_price_id || '—'}</td>
          <td className="py-3 px-4">
            {!isFree && (
              <button onClick={() => setEditing(true)} className="btn-ghost text-xs py-1 px-2">
                <Edit2 className="w-3 h-3" />
              </button>
            )}
          </td>
        </>
      )}
    </tr>
  )
}

/* ── Wallet Card ───────────────────────────────────────────────────── */
const WalletCard = ({ wallet, onSave }: { wallet: WalletConfig; onSave: (p: string, d: object) => void }) => {
  const [editing, setEditing] = useState(false)
  const [address, setAddress] = useState(wallet.wallet_address ?? '')
  const [label, setLabel] = useState(wallet.label)
  const [enabled, setEnabled] = useState(wallet.is_enabled)

  const save = () => {
    onSave(wallet.provider, { is_enabled: enabled, wallet_address: address || null, label })
    setEditing(false)
  }

  const isCrypto = ['btc', 'eth', 'usdt'].includes(wallet.provider)

  return (
    <div className={clsx('glass rounded-xl p-4 border transition-all', {
      'border-cyber-green/30': wallet.is_enabled,
      'border-white/5': !wallet.is_enabled,
    })}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-2xl">{PROVIDER_ICONS[wallet.provider] ?? '💳'}</span>
          {editing ? (
            <input value={label} onChange={e => setLabel(e.target.value)} className="input-field text-sm w-48" />
          ) : (
            <div>
              <p className="text-sm font-semibold text-slate-200">{wallet.label || wallet.provider}</p>
              <p className="text-xs text-slate-500 uppercase">{wallet.provider}</p>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setEnabled(!enabled); }}
            className="text-slate-400 hover:text-slate-200 transition-colors"
            title={enabled ? 'Disabilita' : 'Abilita'}
          >
            {enabled
              ? <ToggleRight className="w-6 h-6 text-cyber-green" />
              : <ToggleLeft className="w-6 h-6 text-slate-600" />}
          </button>
        </div>
      </div>

      {isCrypto && (
        <div className="mt-3">
          {editing ? (
            <input
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="Indirizzo wallet…"
              className="input-field text-xs font-mono w-full"
            />
          ) : (
            <p className="text-xs font-mono text-slate-500 truncate">
              {wallet.wallet_address || <span className="text-slate-700 italic">Nessun indirizzo configurato</span>}
            </p>
          )}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        {editing ? (
          <>
            <button onClick={save} className="btn-primary text-xs py-1 px-3 flex items-center gap-1">
              <Save className="w-3 h-3" /> Salva
            </button>
            <button onClick={() => { setEditing(false); setEnabled(wallet.is_enabled); }} className="btn-ghost text-xs py-1 px-3">
              <X className="w-3 h-3" />
            </button>
          </>
        ) : (
          <button onClick={() => setEditing(true)} className="btn-ghost text-xs py-1 px-3 flex items-center gap-1">
            <Edit2 className="w-3 h-3" /> Modifica
          </button>
        )}
      </div>
    </div>
  )
}

/* ── Main Page ─────────────────────────────────────────────────────── */
export const AdminBilling = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('plans')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [ledgerType, setLedgerType] = useState('')
  const [verifyResult, setVerifyResult] = useState<{ is_valid: boolean; total_entries: number; violations: object[] } | null>(null)

  // Plans
  const { data: plans = [] } = useQuery<PlanPrice[]>({ queryKey: ['admin-plans'], queryFn: getAdminPlanPrices })
  const savePlan = useMutation({
    mutationFn: ({ tier, data }: { tier: string; data: object }) => updateAdminPlanPrice(tier, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-plans'] }),
  })

  // Wallets
  const { data: wallets = [] } = useQuery<WalletConfig[]>({ queryKey: ['admin-wallets'], queryFn: getAdminWallets })
  const saveWallet = useMutation({
    mutationFn: ({ provider, data }: { provider: string; data: object }) => updateAdminWallet(provider, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-wallets'] }),
  })

  // Payments
  const { data: payments = [], refetch: refetchPayments } = useQuery<Payment[]>({
    queryKey: ['admin-payments', paymentFilter, statusFilter],
    queryFn: () => getAdminPayments({
      provider: paymentFilter || undefined,
      status: statusFilter || undefined,
    }),
  })
  const confirmPayment = useMutation({
    mutationFn: confirmAdminPayment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-payments'] }),
  })

  // Ledger
  const { data: ledger = [], refetch: refetchLedger } = useQuery<LedgerEntry[]>({
    queryKey: ['admin-ledger', ledgerType],
    queryFn: () => getAdminLedger({ account_type: ledgerType || undefined, limit: 200 }),
  })

  const handleVerify = async () => {
    const res = await verifyAdminLedger()
    setVerifyResult(res)
  }

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'plans',    label: t('adminBilling.tabs.plans'),    icon: <CreditCard className="w-4 h-4" /> },
    { key: 'wallets',  label: t('adminBilling.tabs.wallets'),  icon: <Wallet className="w-4 h-4" /> },
    { key: 'payments', label: t('adminBilling.tabs.payments'), icon: <Bitcoin className="w-4 h-4" /> },
    { key: 'ledger',   label: t('adminBilling.tabs.ledger'),   icon: <BookOpen className="w-4 h-4" /> },
  ]

  return (
    <Layout>
      <PageHeader
        title={t('adminBilling.title')}
        subtitle="Prezzi, provider di pagamento, libro mastro e audit"
        icon={<CreditCard className="w-6 h-6 text-gold-400" />}
      />
      <div className="px-8 pb-8 space-y-6 page-enter">
        {/* Tabs */}
        <div className="flex gap-1 glass rounded-xl p-1 w-fit">
          {tabs.map(({ key, label, icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                tab === key
                  ? 'bg-gold-500/15 text-gold-400 border border-gold-500/25'
                  : 'text-slate-400 hover:text-slate-200',
              )}
            >
              {icon}{label}
            </button>
          ))}
        </div>

        {/* ── Plans ── */}
        {tab === 'plans' && (
          <div className="glass rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-white/10">
                  <tr>
                    {[t('adminBilling.plans.tier'), t('adminBilling.plans.monthly'), t('adminBilling.plans.yearly'),
                      t('adminBilling.plans.stripeMonthly'), t('adminBilling.plans.stripeYearly'), ''].map(h => (
                      <th key={h} className="text-left py-3 px-4 text-slate-500 font-medium text-xs uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plans.map(p => (
                    <PlanRow
                      key={p.id}
                      plan={p}
                      onSave={(tier, data) => savePlan.mutate({ tier, data })}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-600 px-4 py-3">{t('adminBilling.plans.free')}</p>
          </div>
        )}

        {/* ── Wallets ── */}
        {tab === 'wallets' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500">{t('adminBilling.wallets.cryptoNote')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wallets.map(w => (
                <WalletCard
                  key={w.id}
                  wallet={w}
                  onSave={(provider, data) => saveWallet.mutate({ provider, data })}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── Payments ── */}
        {tab === 'payments' && (
          <div className="space-y-4">
            <div className="flex gap-3">
              <select
                value={paymentFilter}
                onChange={e => setPaymentFilter(e.target.value)}
                className="input-field text-sm w-44"
              >
                <option value="">{t('adminBilling.payments.filterAll')}</option>
                {['stripe','paypal','btc','eth','usdt'].map(p => (
                  <option key={p} value={p}>{p.toUpperCase()}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="input-field text-sm w-44"
              >
                <option value="">{t('adminBilling.payments.filterStatus')}</option>
                {['pending','completed','failed','refunded'].map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <button onClick={() => refetchPayments()} className="btn-ghost text-xs py-2 px-3">
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="glass rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="border-b border-white/10">
                  <tr>
                    {[t('adminBilling.payments.provider'), t('adminBilling.payments.tier'),
                      t('adminBilling.payments.amount'), t('adminBilling.payments.status'),
                      t('adminBilling.payments.date'), ''].map(h => (
                      <th key={h} className="text-left py-3 px-4 text-slate-500 font-medium text-xs uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 && (
                    <tr><td colSpan={6} className="py-10 text-center text-slate-600">{t('adminBilling.payments.noPayments')}</td></tr>
                  )}
                  {payments.map(pay => (
                    <tr key={pay.id} className="border-t border-white/5">
                      <td className="py-3 px-4">
                        <span className="text-lg">{PROVIDER_ICONS[pay.provider] ?? '💳'}</span>
                        <span className="ml-2 text-slate-300 text-xs uppercase">{pay.provider}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs font-bold text-gold-400 uppercase">{pay.tier}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-200">
                        ${pay.amount_usd.toFixed(2)}
                        {pay.amount_native && (
                          <span className="ml-1 text-xs text-slate-500">
                            ({pay.amount_native.toFixed(6)} {pay.currency.toUpperCase()})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={clsx('text-xs px-2 py-0.5 rounded-full border', STATUS_STYLES[pay.status])}>
                          {pay.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-xs">
                        {new Date(pay.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        {pay.status === 'pending' && (
                          <button
                            onClick={() => {
                              if (confirm(t('adminBilling.payments.confirmDialog')))
                                confirmPayment.mutate(pay.id)
                            }}
                            className="btn-primary text-xs py-1 px-3 flex items-center gap-1"
                          >
                            <CheckCircle className="w-3 h-3" />
                            {t('adminBilling.payments.confirm')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── Ledger ── */}
        {tab === 'ledger' && (
          <div className="space-y-4">
            <div className="flex gap-3 flex-wrap">
              <select
                value={ledgerType}
                onChange={e => setLedgerType(e.target.value)}
                className="input-field text-sm w-44"
              >
                <option value="">Tutti i tipi</option>
                {['revenue','refund','fee','tax_provision','chargeback','adjustment'].map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <button onClick={handleVerify} className="btn-ghost text-xs py-2 px-4 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                {t('adminBilling.ledger.verify')}
              </button>
              <a
                href={exportAdminLedger()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost text-xs py-2 px-4 flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                {t('adminBilling.ledger.export')}
              </a>
            </div>

            {/* Verify result */}
            {verifyResult && (
              <div className={clsx('rounded-xl p-4 border flex items-start gap-3', {
                'bg-cyber-green/10 border-cyber-green/30 text-cyber-green': verifyResult.is_valid,
                'bg-cyber-red/10 border-cyber-red/30 text-cyber-red': !verifyResult.is_valid,
              })}>
                {verifyResult.is_valid
                  ? <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
                  : <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />}
                <div>
                  <p className="font-semibold text-sm">
                    {verifyResult.is_valid ? t('adminBilling.ledger.chainValid') : t('adminBilling.ledger.chainInvalid')}
                  </p>
                  <p className="text-xs opacity-70 mt-0.5">
                    {verifyResult.total_entries} voci totali
                    {!verifyResult.is_valid && ` — ${verifyResult.violations.length} ${t('adminBilling.ledger.violations')}`}
                  </p>
                </div>
              </div>
            )}

            <div className="glass rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-white/10">
                    <tr>
                      {[t('adminBilling.ledger.entryNumber'), t('adminBilling.ledger.date'),
                        t('adminBilling.ledger.type'), t('adminBilling.ledger.debit'),
                        t('adminBilling.ledger.credit'), t('adminBilling.ledger.provider'),
                        t('adminBilling.ledger.description'), t('adminBilling.ledger.hash')].map(h => (
                        <th key={h} className="text-left py-3 px-3 text-slate-500 font-medium uppercase whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.length === 0 && (
                      <tr><td colSpan={8} className="py-10 text-center text-slate-600">{t('adminBilling.ledger.noEntries')}</td></tr>
                    )}
                    {ledger.map(entry => (
                      <tr key={entry.id} className="border-t border-white/5 hover:bg-white/2">
                        <td className="py-2.5 px-3 text-slate-500 font-mono">#{entry.entry_number}</td>
                        <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                          {new Date(entry.entry_date).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={clsx('px-1.5 py-0.5 rounded text-[10px] font-bold uppercase', {
                            'text-cyber-green bg-cyber-green/10': entry.account_type === 'revenue',
                            'text-cyber-red bg-cyber-red/10': entry.account_type === 'refund' || entry.account_type === 'chargeback',
                            'text-slate-400 bg-white/5': !['revenue','refund','chargeback'].includes(entry.account_type),
                          })}>
                            {entry.account_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-cyber-red font-mono">
                          {entry.debit_usd > 0 ? `$${entry.debit_usd.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-cyber-green font-mono">
                          {entry.credit_usd > 0 ? `$${entry.credit_usd.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 uppercase text-[10px]">{entry.provider || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-400 max-w-xs truncate">{entry.description}</td>
                        <td className="py-2.5 px-3 font-mono text-[9px] text-slate-700 max-w-[120px] truncate" title={entry.entry_hash}>
                          {entry.entry_hash.slice(0, 12)}…
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
