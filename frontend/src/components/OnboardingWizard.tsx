import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  X, ChevronRight, ChevronLeft, Hexagon, Key, Eye,
  Sparkles, Shield, FlaskConical, PieChart, Newspaper,
  FileText, Bot, CheckCircle2, ArrowRight, Lock, Zap,
} from 'lucide-react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { useOnboarding } from '../contexts/OnboardingContext'

/* ── Step definitions ──────────────────────────────────────────────── */
const TOTAL_STEPS = 4

/* ── Step 1: Welcome ───────────────────────────────────────────────── */
const StepWelcome = () => {
  const { t } = useTranslation()
  const features = [
    { Icon: PieChart,      label: t('onboarding.feat.portfolio') },
    { Icon: Eye,           label: t('onboarding.feat.watchlist') },
    { Icon: FlaskConical,  label: t('onboarding.feat.backtest') },
    { Icon: Sparkles,      label: t('onboarding.feat.aiAnalysis') },
    { Icon: Newspaper,     label: t('onboarding.feat.news') },
    { Icon: FileText,      label: t('onboarding.feat.tax') },
  ]
  return (
    <div className="text-center">
      {/* Logo */}
      <div className="relative inline-flex items-center justify-center mb-6">
        <div className="w-20 h-20 rounded-2xl bg-gold-500/10 border border-gold-500/25 flex items-center justify-center">
          <Hexagon className="w-10 h-10 text-gold-500" strokeWidth={1.5} />
        </div>
        <span className="absolute text-[10px] font-bold text-gold-400 tracking-wide">AG</span>
      </div>

      <h2 className="text-2xl font-bold text-slate-100 mb-2">{t('onboarding.welcome.title')}</h2>
      <p className="text-slate-400 text-sm mb-6 max-w-sm mx-auto leading-relaxed">
        {t('onboarding.welcome.description')}
      </p>

      <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto">
        {features.map(({ Icon, label }) => (
          <div key={label} className="glass-static rounded-xl p-2.5 flex flex-col items-center gap-1">
            <Icon className="w-4 h-4 text-gold-400" strokeWidth={1.5} />
            <span className="text-[10px] text-slate-400 text-center leading-tight">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Step 2: Connect Exchange ──────────────────────────────────────── */
const StepExchange = () => {
  const { t } = useTranslation()
  const items = [
    { Icon: Lock,   text: t('onboarding.exchange.point1') },
    { Icon: Shield, text: t('onboarding.exchange.point2') },
    { Icon: Zap,    text: t('onboarding.exchange.point3') },
  ]
  return (
    <div>
      <div className="w-14 h-14 rounded-2xl bg-cyber-cyan/10 border border-cyber-cyan/25 flex items-center justify-center mb-5 mx-auto">
        <Key className="w-7 h-7 text-cyber-cyan" strokeWidth={1.5} />
      </div>
      <h2 className="text-xl font-bold text-slate-100 mb-2 text-center">{t('onboarding.exchange.title')}</h2>
      <p className="text-slate-400 text-sm mb-5 text-center leading-relaxed">{t('onboarding.exchange.description')}</p>

      <div className="space-y-3 mb-4">
        {items.map(({ Icon, text }) => (
          <div key={text} className="flex items-start gap-3 glass-static rounded-xl p-3">
            <Icon className="w-4 h-4 text-cyber-cyan shrink-0 mt-0.5" strokeWidth={1.5} />
            <p className="text-xs text-slate-300">{text}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 justify-center text-xs text-slate-500 mt-3">
        {['Binance', 'Bybit', 'OKX', 'KuCoin', 'Kraken', 'Coinbase', 'Bitfinex', 'Alpaca', 'IBKR'].map(e => (
          <span key={e} className="px-2 py-0.5 rounded-full border border-white/10 text-slate-400">{e}</span>
        ))}
      </div>
    </div>
  )
}

/* ── Step 3: Watchlist ─────────────────────────────────────────────── */
const StepWatchlist = () => {
  const { t } = useTranslation()
  const items = [
    t('onboarding.watchlist.point1'),
    t('onboarding.watchlist.point2'),
    t('onboarding.watchlist.point3'),
  ]
  return (
    <div className="text-center">
      <div className="w-14 h-14 rounded-2xl bg-cyber-green/10 border border-cyber-green/25 flex items-center justify-center mb-5 mx-auto">
        <Eye className="w-7 h-7 text-cyber-green" strokeWidth={1.5} />
      </div>
      <h2 className="text-xl font-bold text-slate-100 mb-2">{t('onboarding.watchlist.title')}</h2>
      <p className="text-slate-400 text-sm mb-5 leading-relaxed">{t('onboarding.watchlist.description')}</p>

      <div className="space-y-2.5 text-left max-w-xs mx-auto">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-3 glass-static rounded-xl p-3">
            <CheckCircle2 className="w-4 h-4 text-cyber-green shrink-0" strokeWidth={1.5} />
            <p className="text-xs text-slate-300">{item}</p>
          </div>
        ))}
      </div>

      {/* Demo price alert mockup */}
      <div className="mt-4 glass-static rounded-2xl p-3 max-w-xs mx-auto border border-gold-500/15">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-gold-500/15 flex items-center justify-center">
              <span className="text-[10px] font-bold text-gold-400">BTC</span>
            </div>
            <span className="text-xs font-semibold text-slate-200">Bitcoin</span>
          </div>
          <span className="text-xs font-mono text-cyber-green">$64,200</span>
        </div>
        <div className="flex items-center gap-2 bg-cyber-green/8 border border-cyber-green/20 rounded-lg px-2 py-1">
          <span className="text-[10px] text-cyber-green">↑ {t('onboarding.watchlist.alertLabel')}: $70,000</span>
        </div>
      </div>
    </div>
  )
}

/* ── Step 4: Ready ─────────────────────────────────────────────────── */
const StepReady = () => {
  const { t } = useTranslation()
  const sections = [
    { Icon: PieChart,     label: t('onboarding.feat.portfolio'),  color: 'text-gold-400',        bg: 'bg-gold-500/10' },
    { Icon: FlaskConical, label: t('onboarding.feat.backtest'),   color: 'text-cyber-purple',    bg: 'bg-cyber-purple/10' },
    { Icon: Bot,          label: t('onboarding.feat.agent'),      color: 'text-cyber-cyan',      bg: 'bg-cyber-cyan/10' },
    { Icon: Sparkles,     label: t('onboarding.feat.aiAnalysis'), color: 'text-cyber-pink',      bg: 'bg-cyber-pink/10' },
    { Icon: Newspaper,    label: t('onboarding.feat.news'),       color: 'text-cyber-green',     bg: 'bg-cyber-green/10' },
    { Icon: FileText,     label: t('onboarding.feat.tax'),        color: 'text-slate-300',       bg: 'bg-white/5' },
  ]
  return (
    <div className="text-center">
      <div className="w-16 h-16 rounded-2xl bg-gold-500/10 border border-gold-500/25 flex items-center justify-center mb-4 mx-auto">
        <CheckCircle2 className="w-8 h-8 text-gold-400" strokeWidth={1.5} />
      </div>
      <h2 className="text-2xl font-bold text-slate-100 mb-2">{t('onboarding.ready.title')}</h2>
      <p className="text-slate-400 text-sm mb-5 leading-relaxed">{t('onboarding.ready.description')}</p>

      <div className="grid grid-cols-3 gap-2 max-w-xs mx-auto">
        {sections.map(({ Icon, label, color, bg }) => (
          <div key={label} className={clsx('rounded-xl p-3 flex flex-col items-center gap-1.5', bg)}>
            <Icon className={clsx('w-5 h-5', color)} strokeWidth={1.5} />
            <span className="text-[10px] text-slate-300 text-center leading-tight font-medium">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Wizard ────────────────────────────────────────────────────────── */
const AUTH_PATHS = ['/login', '/register']

export const OnboardingWizard = () => {
  const { t } = useTranslation()
  const { isOpen, complete } = useOnboarding()
  const navigate = useNavigate()
  const location = useLocation()
  const [step, setStep] = useState(0)

  if (!isOpen || AUTH_PATHS.includes(location.pathname)) return null

  const steps = [
    { component: <StepWelcome />, nextLabel: t('onboarding.start') },
    {
      component: <StepExchange />,
      nextLabel: t('onboarding.goToSettings'),
      onNext: () => { complete(); navigate('/settings') },
      altNextLabel: t('onboarding.skip'),
    },
    {
      component: <StepWatchlist />,
      nextLabel: t('onboarding.goToWatchlist'),
      onNext: () => { complete(); navigate('/watchlist') },
      altNextLabel: t('onboarding.skip'),
    },
    { component: <StepReady />, nextLabel: t('onboarding.goToDashboard') },
  ]

  const current = steps[step]

  const handleNext = () => {
    if (current.onNext) {
      current.onNext()
    } else if (step < TOTAL_STEPS - 1) {
      setStep(s => s + 1)
    } else {
      complete()
      navigate('/dashboard')
    }
  }

  const handleAltNext = () => {
    if (step < TOTAL_STEPS - 1) setStep(s => s + 1)
    else complete()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md glass rounded-3xl p-8 border border-gold-500/20 shadow-2xl">

        {/* Close button */}
        <button
          onClick={complete}
          className="absolute top-4 right-4 text-slate-600 hover:text-slate-300 transition"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Progress bar */}
        <div className="flex gap-1.5 mb-8">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <div
              key={i}
              className={clsx(
                'h-1 flex-1 rounded-full transition-all duration-300',
                i <= step ? 'bg-gold-500' : 'bg-white/10',
              )}
            />
          ))}
        </div>

        {/* Step content */}
        <div className="min-h-[320px] flex flex-col justify-center">
          {current.component}
        </div>

        {/* Step indicator */}
        <div className="flex justify-center gap-1.5 my-5">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <button
              key={i}
              onClick={() => setStep(i)}
              className={clsx(
                'rounded-full transition-all duration-200',
                i === step ? 'w-5 h-1.5 bg-gold-500' : 'w-1.5 h-1.5 bg-white/20 hover:bg-white/40',
              )}
            />
          ))}
        </div>

        {/* Navigation */}
        <div className="flex items-center gap-3">
          {step > 0 && (
            <button
              onClick={() => setStep(s => s - 1)}
              className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-300 border border-white/10 hover:border-white/20 transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              {t('onboarding.back')}
            </button>
          )}

          <div className="flex-1" />

          {/* Alt "skip this step" button */}
          {current.altNextLabel && (
            <button
              onClick={handleAltNext}
              className="text-xs text-slate-600 hover:text-slate-400 transition"
            >
              {current.altNextLabel}
            </button>
          )}

          {/* Main next/finish button */}
          <button
            onClick={handleNext}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gold-500/15 border border-gold-500/30 text-gold-400 text-sm font-semibold hover:bg-gold-500/22 transition"
          >
            {current.nextLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
