import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  FileText, TrendingUp, TrendingDown, Download,
  Crown, Info, ChevronDown,
} from 'lucide-react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { getTaxReport, exportTaxCsv } from '../api/client'
import type { TaxEvent } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import { useAuth } from '../contexts/AuthContext'

/* ── Tier gate ─────────────────────────────────────────────────────── */
const TierGate = ({ tier, children }: { tier: string; children: React.ReactNode }) => {
  const { t } = useTranslation()
  if (tier === 'pro' || tier === 'premium') return <>{children}</>
  return (
    <div className="glass rounded-2xl p-10 flex flex-col items-center gap-4 text-center">
      <Crown className="w-10 h-10 text-gold-400" strokeWidth={1.5} />
      <p className="text-slate-300 font-semibold">{t('tax.proRequired')}</p>
      <p className="text-xs text-slate-500">{t('tier.featureLocked', { tier: 'PRO' })}</p>
    </div>
  )
}

/* ── KPI card ──────────────────────────────────────────────────────── */
interface KpiProps { label: string; value: string; sub?: string; positive?: boolean; neutral?: boolean }
const KpiCard = ({ label, value, sub, positive, neutral }: KpiProps) => (
  <div className="glass-static rounded-2xl p-5">
    <p className="text-xs text-slate-500 uppercase tracking-wider mb-2">{label}</p>
    <p className={clsx(
      'text-2xl font-bold',
      neutral ? 'text-slate-200' : positive ? 'text-cyber-green' : 'text-cyber-red',
    )}>{value}</p>
    {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
  </div>
)

/* ── Helpers ───────────────────────────────────────────────────────── */
const fmt$ = (n: number) =>
  (n >= 0 ? '+' : '') +
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n)

const fmtQty = (n: number) => n.toFixed(6).replace(/\.?0+$/, '')

/* ── Event row ─────────────────────────────────────────────────────── */
const EventRow = ({ e, t }: { e: TaxEvent; t: (k: string) => string }) => {
  const isGain = e.gain_loss >= 0
  return (
    <tr className="border-b border-white/5 last:border-0 hover:bg-white/2 transition">
      <td className="py-3 pr-3 text-xs text-slate-400">{new Date(e.trade_date).toLocaleDateString()}</td>
      <td className="py-3 pr-3">
        <span className="font-semibold text-slate-200 text-sm">{e.asset}</span>
        <span className="text-xs text-slate-600 ml-1">{e.symbol}</span>
      </td>
      <td className="py-3 pr-3 text-xs text-slate-400 font-mono">{fmtQty(e.disposed_qty)}</td>
      <td className="py-3 pr-3 text-xs text-slate-300 font-mono">
        {e.is_usd_quote
          ? `$${e.proceeds.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
          : `${e.proceeds.toFixed(4)} ${e.quote_currency}`}
      </td>
      <td className="py-3 pr-3 text-xs text-slate-400 font-mono">
        {e.is_usd_quote
          ? `$${e.cost_basis.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
          : `${e.cost_basis.toFixed(4)} ${e.quote_currency}`}
      </td>
      <td className={clsx('py-3 pr-3 text-sm font-bold font-mono', isGain ? 'text-cyber-green' : 'text-cyber-red')}>
        {e.is_usd_quote
          ? fmt$(e.gain_loss)
          : `${e.gain_loss >= 0 ? '+' : ''}${e.gain_loss.toFixed(4)} ${e.quote_currency}`}
      </td>
      <td className="py-3 pr-3">
        <span className={clsx(
          'px-2 py-0.5 rounded-full text-[10px] font-medium border',
          e.is_long_term
            ? 'text-cyber-cyan bg-cyber-cyan/8 border-cyber-cyan/20'
            : 'text-gold-400 bg-gold-500/8 border-gold-500/20',
        )}>
          {e.is_long_term ? t('tax.longTerm') : t('tax.shortTerm')}
        </span>
      </td>
      <td className="py-3 text-xs text-slate-600 capitalize">{e.exchange}</td>
    </tr>
  )
}

/* ── Main page ─────────────────────────────────────────────────────── */
export const Tax = () => {
  const { t } = useTranslation()
  const { tier } = useAuth()
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [exporting, setExporting] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ['tax', year],
    queryFn: () => getTaxReport(year),
    staleTime: 5 * 60 * 1000,
    enabled: tier === 'pro' || tier === 'premium',
  })

  const handleExport = async () => {
    setExporting(true)
    try { await exportTaxCsv(year) } finally { setExporting(false) }
  }

  const availableYears = data?.available_years ?? [currentYear]
  const isNet = (data?.net_gain_loss_usd ?? 0) >= 0

  return (
    <Layout>
      <PageHeader
        title={t('tax.title')}
        subtitle={t('tax.subtitle')}
        icon={<FileText className="w-6 h-6 text-gold-400" strokeWidth={1.5} />}
        action={
          data && data.total_events > 0 ? (
            <button
              onClick={handleExport}
              disabled={exporting}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gold-500/10 border border-gold-500/30 text-gold-400 text-sm font-medium hover:bg-gold-500/15 transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {exporting ? t('common.loading') : t('tax.exportCsv')}
            </button>
          ) : undefined
        }
      />

      <TierGate tier={tier}>
        <div className="space-y-6 px-8 pb-8">

          {/* Year selector */}
          <div className="flex items-center gap-3">
            <p className="text-xs text-slate-500">{t('tax.taxYear')}</p>
            <div className="relative">
              <select
                value={year}
                onChange={e => setYear(Number(e.target.value))}
                className="appearance-none bg-slate-800/60 border border-white/10 rounded-lg px-3 py-1.5 pr-8 text-sm text-slate-200 focus:outline-none focus:border-gold-500/50 cursor-pointer"
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
            </div>
          </div>

          {isLoading && (
            <div className="flex items-center justify-center py-16 text-slate-600 text-sm">
              {t('common.loading')}
            </div>
          )}

          {error && (
            <div className="glass-static rounded-2xl p-6 text-cyber-red text-sm text-center">
              {t('tax.error')}
            </div>
          )}

          {data && (
            <>
              {/* KPI cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                  label={t('tax.netGainLoss')}
                  value={fmt$(data.net_gain_loss_usd)}
                  sub={t('tax.usdEquivPairs')}
                  positive={isNet}
                />
                <KpiCard
                  label={t('tax.shortTerm')}
                  value={fmt$(data.short_term_usd)}
                  sub={t('tax.heldUnder365')}
                  positive={data.short_term_usd >= 0}
                />
                <KpiCard
                  label={t('tax.longTerm')}
                  value={fmt$(data.long_term_usd)}
                  sub={t('tax.heldOver365')}
                  positive={data.long_term_usd >= 0}
                />
                <KpiCard
                  label={t('tax.events')}
                  value={String(data.total_events)}
                  sub={`${t('tax.proceeds')}: $${data.total_proceeds_usd.toLocaleString('en-US', { maximumFractionDigits: 0 })}`}
                  neutral
                />
              </div>

              {/* Events table */}
              {data.events.length > 0 ? (
                <div className="glass-static rounded-2xl p-6 overflow-x-auto">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-4">{t('tax.disposals')}</p>
                  <table className="w-full text-sm min-w-[700px]">
                    <thead>
                      <tr className="border-b border-white/5">
                        {[
                          t('tax.colDate'), t('tax.colAsset'), t('tax.colQty'),
                          t('tax.colProceeds'), t('tax.colCostBasis'),
                          t('tax.colGainLoss'), t('tax.colTerm'), t('tax.colExchange'),
                        ].map(h => (
                          <th key={h} className="text-left text-xs text-slate-500 pb-3 pr-3 font-medium uppercase tracking-wide">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.events.map((e, i) => (
                        <EventRow key={i} e={e} t={t} />
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="glass-static rounded-2xl p-12 flex flex-col items-center gap-3 text-center">
                  <FileText className="w-10 h-10 text-slate-700" strokeWidth={1} />
                  <p className="text-slate-500 text-sm">{t('tax.noEvents')}</p>
                  <p className="text-slate-600 text-xs">{t('tax.noEventsSub')}</p>
                </div>
              )}

              {/* Disclaimer */}
              <div className="flex items-start gap-2 text-xs text-slate-600 px-1">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.5} />
                <p>{data.disclaimer}</p>
              </div>
            </>
          )}
        </div>
      </TierGate>
    </Layout>
  )
}
