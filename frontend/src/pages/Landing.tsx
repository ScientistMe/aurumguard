import { useState, useEffect, useRef, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { motion, useInView, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getPublicPlans, getDemoToken } from '../api/client'
import LanguageSwitcher from '../components/LanguageSwitcher'
import { useAuth } from '../contexts/AuthContext'

/* ─── Mouse parallax cursor glow ────────────────────────────────── */
function CursorGlow() {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 60, damping: 20 })
  const sy = useSpring(y, { stiffness: 60, damping: 20 })

  useEffect(() => {
    const move = (e: MouseEvent) => { x.set(e.clientX); y.set(e.clientY) }
    window.addEventListener('mousemove', move)
    return () => window.removeEventListener('mousemove', move)
  }, [x, y])

  return (
    <motion.div
      className="pointer-events-none fixed top-0 left-0 z-0"
      style={{
        x: useTransform(sx, v => v - 200),
        y: useTransform(sy, v => v - 200),
        width: 400,
        height: 400,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(212,175,55,0.12) 0%, transparent 70%)',
        filter: 'blur(20px)',
      }}
    />
  )
}

/* ─── 3D Tilt card ───────────────────────────────────────────────── */
function TiltCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const srx = useSpring(rx, { stiffness: 200, damping: 30 })
  const sry = useSpring(ry, { stiffness: 200, damping: 30 })

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const cx = (e.clientX - rect.left) / rect.width - 0.5
    const cy = (e.clientY - rect.top) / rect.height - 0.5
    ry.set(cx * 18)
    rx.set(-cy * 18)
  }
  const onLeave = () => { rx.set(0); ry.set(0) }

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{ rotateX: srx, rotateY: sry, transformStyle: 'preserve-3d', perspective: 800 }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/* ─── Animated counter ───────────────────────────────────────────── */
function Counter({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [count, setCount] = useState(0)
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-80px' })

  useEffect(() => {
    if (!inView) return
    const duration = 1800
    const start = Date.now()
    const tick = () => {
      const elapsed = Date.now() - start
      const progress = Math.min(elapsed / duration, 1)
      const ease = 1 - Math.pow(1 - progress, 3)
      setCount(Math.round(ease * target))
      if (progress < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, [inView, target])

  return <span ref={ref}>{count.toLocaleString()}{suffix}</span>
}

/* ─── Scroll-reveal wrapper ──────────────────────────────────────── */
function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-60px' })
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/* ─── Parallax layers hero bg ────────────────────────────────────── */
function HeroParallax() {
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const smx = useSpring(mx, { stiffness: 30, damping: 25 })
  const smy = useSpring(my, { stiffness: 30, damping: 25 })

  const move = useCallback((e: MouseEvent) => {
    mx.set((e.clientX / window.innerWidth - 0.5) * 30)
    my.set((e.clientY / window.innerHeight - 0.5) * 20)
  }, [mx, my])

  useEffect(() => {
    window.addEventListener('mousemove', move)
    return () => window.removeEventListener('mousemove', move)
  }, [move])

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Stars layer 1 — slow */}
      <motion.div
        style={{ x: useTransform(smx, v => v * 0.3), y: useTransform(smy, v => v * 0.3) }}
        className="absolute inset-0"
      >
        {Array.from({ length: 60 }).map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-white"
            style={{
              width: Math.random() * 2 + 1,
              height: Math.random() * 2 + 1,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              opacity: Math.random() * 0.5 + 0.2,
            }}
          />
        ))}
      </motion.div>
      {/* Stars layer 2 — fast */}
      <motion.div
        style={{ x: useTransform(smx, v => v * 0.8), y: useTransform(smy, v => v * 0.8) }}
        className="absolute inset-0"
      >
        {Array.from({ length: 30 }).map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-yellow-300"
            style={{
              width: Math.random() * 3 + 1,
              height: Math.random() * 3 + 1,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              opacity: Math.random() * 0.4 + 0.1,
            }}
          />
        ))}
      </motion.div>
      {/* Orbit ring 1 */}
      <motion.div
        style={{ x: useTransform(smx, v => v * 0.5), y: useTransform(smy, v => v * 0.5) }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <div className="w-[600px] h-[600px] rounded-full border border-yellow-500/10 animate-[spin_30s_linear_infinite]" />
      </motion.div>
      {/* Orbit ring 2 */}
      <motion.div
        style={{ x: useTransform(smx, v => v * 0.2), y: useTransform(smy, v => v * 0.2) }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <div className="w-[900px] h-[900px] rounded-full border border-yellow-500/5 animate-[spin_50s_linear_infinite_reverse]" />
      </motion.div>
      {/* Gold glow blob */}
      <motion.div
        style={{
          x: useTransform(smx, v => v * 1.2),
          y: useTransform(smy, v => v * 1.2),
          background: 'radial-gradient(circle, rgba(212,175,55,0.15) 0%, transparent 70%)',
          filter: 'blur(40px)',
        }}
        className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full"
      />
    </div>
  )
}

/* ─── Navbar ─────────────────────────────────────────────────────── */
function Navbar() {
  const { t } = useTranslation()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const scrollTo = (id: string) => {
    setMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <motion.nav
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5 }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? 'bg-gray-950/90 backdrop-blur-md border-b border-white/5 shadow-xl' : 'bg-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-2 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-gray-950 font-black text-sm">A</div>
          <span className="font-bold text-white text-lg tracking-tight">AurumGuard</span>
        </div>

        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-8">
          {(['features','pricing','affiliate'] as const).map(k => (
            <button key={k} onClick={() => scrollTo(k)} className="text-gray-400 hover:text-white text-sm transition-colors">
              {t(`landing.nav.${k}`)}
            </button>
          ))}
        </div>

        {/* Right side */}
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link to="/login" className="hidden md:block text-gray-400 hover:text-white text-sm transition-colors">
            {t('landing.nav.login')}
          </Link>
          <Link
            to="/register"
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-yellow-500 to-yellow-400 text-gray-950 font-semibold text-sm hover:from-yellow-400 hover:to-yellow-300 transition-all shadow-lg shadow-yellow-500/20"
          >
            {t('landing.nav.cta')}
          </Link>
          {/* Mobile menu toggle */}
          <button className="md:hidden text-gray-400 hover:text-white p-1" onClick={() => setMenuOpen(v => !v)}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {menuOpen ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="md:hidden bg-gray-950/95 border-t border-white/5 px-6 pb-4"
        >
          {(['features','pricing','affiliate'] as const).map(k => (
            <button key={k} onClick={() => scrollTo(k)} className="block w-full text-left py-3 text-gray-300 hover:text-white text-sm border-b border-white/5">
              {t(`landing.nav.${k}`)}
            </button>
          ))}
          <Link to="/login" className="block py-3 text-gray-300 hover:text-white text-sm">
            {t('landing.nav.login')}
          </Link>
        </motion.div>
      )}
    </motion.nav>
  )
}

/* ─── Features data ──────────────────────────────────────────────── */
const FEATURE_ICONS = [
  /* whale */ <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>,
  /* ai */    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>,
  /* order */ <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>,
  /* disc */  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>,
  /* goal */  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
  /* back */  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" /></svg>,
]

/* ─── Plan card ──────────────────────────────────────────────────── */
interface PlanData {
  id: string
  price_monthly: number
  price_annual: number
  features: string[]
  limits: Record<string, number | string>
}

function PlanCard({ plan, annual, popular }: { plan: PlanData; annual: boolean; popular: boolean }) {
  const { t } = useTranslation()
  const price = annual ? plan.price_annual : plan.price_monthly
  const suffix = annual ? t('landing.pricing.perYear') : t('landing.pricing.perMonth')
  const isFree = plan.id === 'free'

  return (
    <TiltCard className={`relative rounded-2xl p-px ${popular ? 'bg-gradient-to-b from-yellow-400 to-yellow-600' : 'bg-white/10'}`}>
      {popular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-950 text-xs font-bold uppercase tracking-wide whitespace-nowrap">
          {t('landing.pricing.popular')}
        </div>
      )}
      <div className={`rounded-2xl h-full p-6 flex flex-col ${popular ? 'bg-gray-900' : 'bg-gray-900/80'}`}>
        <div className="mb-4">
          <div className="text-sm font-semibold uppercase tracking-widest text-yellow-400 mb-1">{plan.id}</div>
          <div className="flex items-end gap-1">
            {isFree ? (
              <span className="text-4xl font-black text-white">{t('landing.pricing.free')}</span>
            ) : (
              <>
                <span className="text-4xl font-black text-white">${price}</span>
                <span className="text-gray-400 text-sm mb-1">{suffix}</span>
              </>
            )}
          </div>
          {!isFree && annual && (
            <div className="text-xs text-green-400 mt-1">{t('landing.pricing.saveLabel')}</div>
          )}
        </div>

        <ul className="flex-1 space-y-2 mb-6">
          {plan.features.map((f, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
              <svg className="w-4 h-4 text-yellow-400 mt-0.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              {f}
            </li>
          ))}
        </ul>

        <Link
          to="/register"
          className={`w-full py-3 rounded-xl font-semibold text-sm text-center transition-all ${
            popular
              ? 'bg-gradient-to-r from-yellow-500 to-yellow-400 text-gray-950 hover:from-yellow-400 hover:to-yellow-300 shadow-lg shadow-yellow-500/30'
              : 'bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          {isFree ? t('landing.pricing.ctaFree') : t('landing.pricing.cta')}
        </Link>
      </div>
    </TiltCard>
  )
}

/* ─── Main Landing page ──────────────────────────────────────────── */
export function Landing() {
  const { t, i18n } = useTranslation()
  const [annual, setAnnual] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const { setToken } = useAuth()
  const navigate = useNavigate()

  const handleTryDemo = async () => {
    setDemoLoading(true)
    try {
      const token = await getDemoToken()
      setToken(token)
      navigate('/dashboard')
    } catch {
      setDemoLoading(false)
    }
  }

  const { data: plans } = useQuery({
    queryKey: ['publicPlans', i18n.language],
    queryFn: () => getPublicPlans(i18n.language.slice(0, 2)),
    staleTime: 5 * 60_000,
  })

  return (
    <div className="relative min-h-screen bg-gray-950 text-white overflow-x-hidden">
      <CursorGlow />
      <Navbar />

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-6 pt-24 pb-16">
        <HeroParallax />
        <div className="relative z-10 text-center max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 text-sm font-medium mb-8"
          >
            <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
            {t('landing.hero.badge')}
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="text-5xl md:text-7xl font-black leading-[1.05] tracking-tight mb-6"
          >
            <span className="text-white">{t('landing.hero.headline1')}</span>
            <br />
            <span className="bg-gradient-to-r from-yellow-400 via-yellow-300 to-yellow-500 bg-clip-text text-transparent">
              {t('landing.hero.headline2')}
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="text-gray-400 text-lg md:text-xl max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            {t('landing.hero.sub')}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-8"
          >
            <Link
              to="/register"
              className="px-8 py-4 rounded-xl bg-gradient-to-r from-yellow-500 to-yellow-400 text-gray-950 font-bold text-lg hover:from-yellow-400 hover:to-yellow-300 transition-all shadow-xl shadow-yellow-500/30 hover:shadow-yellow-400/40 hover:-translate-y-0.5"
            >
              {t('landing.hero.cta1')}
            </Link>
            <button
              onClick={handleTryDemo}
              disabled={demoLoading}
              className="flex items-center gap-2 px-8 py-4 rounded-xl border border-yellow-500/40 text-yellow-400 font-semibold text-lg hover:bg-yellow-500/10 transition-all disabled:opacity-60"
            >
              {demoLoading ? (
                <span className="w-5 h-5 rounded-full border-2 border-yellow-400/30 border-t-yellow-400 animate-spin" />
              ) : (
                <span>✦</span>
              )}
              {t('landing.hero.ctaDemo', 'Prova la Demo')}
            </button>
            <button
              onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-8 py-4 rounded-xl border border-white/20 text-white font-semibold text-lg hover:bg-white/5 transition-all"
            >
              {t('landing.hero.cta2')} →
            </button>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="text-gray-500 text-sm"
          >
            {t('landing.hero.trustLine')}
          </motion.p>
        </div>

        {/* Scroll arrow */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce"
        >
          <svg className="w-6 h-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </motion.div>
      </section>

      {/* ── Stats row ────────────────────────────────────────────── */}
      <section className="relative z-10 py-16 border-y border-white/5 bg-gray-900/30">
        <div className="max-w-5xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {[
            { value: 12400, suffix: '+', label: t('landing.stats.users') },
            { value: 3800,  suffix: '+', label: t('landing.stats.signals') },
            { value: 87,    suffix: '%', label: t('landing.stats.accuracy') },
            { value: 99.9,  suffix: '%', label: t('landing.stats.uptime') },
          ].map((s, i) => (
            <Reveal key={i} delay={i * 0.1}>
              <div className="text-4xl font-black text-white mb-1">
                <Counter target={s.value} suffix={s.suffix} />
              </div>
              <div className="text-gray-400 text-sm">{s.label}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Features ─────────────────────────────────────────────── */}
      <section id="features" className="relative z-10 py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <Reveal className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-black mb-4">{t('landing.features.title')}</h2>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">{t('landing.features.sub')}</p>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Reveal key={i} delay={i * 0.07}>
                <TiltCard className="h-full">
                  <div className="h-full p-6 rounded-2xl border border-white/8 bg-gray-900/60 hover:border-yellow-500/30 transition-colors group">
                    <div className="w-12 h-12 rounded-xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center text-yellow-400 mb-4 group-hover:bg-yellow-500/20 transition-colors">
                      {FEATURE_ICONS[i]}
                    </div>
                    <h3 className="font-bold text-white mb-2">{t(`landing.features.f${i + 1}t`)}</h3>
                    <p className="text-gray-400 text-sm leading-relaxed">{t(`landing.features.f${i + 1}d`)}</p>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ─────────────────────────────────────────── */}
      <section className="relative z-10 py-24 px-6 bg-gradient-to-b from-transparent to-gray-900/40">
        <div className="max-w-4xl mx-auto">
          <Reveal className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-black mb-4">{t('landing.how.title')}</h2>
          </Reveal>
          <div className="relative">
            <div className="hidden md:block absolute left-8 top-8 bottom-8 w-px bg-gradient-to-b from-yellow-500/50 via-yellow-500/20 to-transparent" />
            {[1, 2, 3].map((n, i) => (
              <Reveal key={n} delay={i * 0.15} className="md:pl-20 mb-10 relative">
                <div className="hidden md:flex absolute left-0 top-0 w-16 h-16 rounded-full bg-gray-900 border-2 border-yellow-500/40 items-center justify-center text-yellow-400 font-black text-lg">
                  {n}
                </div>
                <div className="p-6 rounded-2xl border border-white/8 bg-gray-900/60 hover:border-yellow-500/20 transition-colors">
                  <h3 className="font-bold text-white text-lg mb-2">{t(`landing.how.s${n}t`)}</h3>
                  <p className="text-gray-400 leading-relaxed">{t(`landing.how.s${n}d`)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ──────────────────────────────────────────────── */}
      <section id="pricing" className="relative z-10 py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <Reveal className="text-center mb-12">
            <h2 className="text-3xl md:text-5xl font-black mb-4">{t('landing.pricing.title')}</h2>
            <p className="text-gray-400 text-lg max-w-xl mx-auto mb-8">{t('landing.pricing.sub')}</p>
            {/* Toggle */}
            <div className="inline-flex items-center gap-3 bg-gray-900 border border-white/10 rounded-full p-1">
              <button
                onClick={() => setAnnual(false)}
                className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${!annual ? 'bg-yellow-500 text-gray-950' : 'text-gray-400 hover:text-white'}`}
              >
                {t('landing.pricing.monthly')}
              </button>
              <button
                onClick={() => setAnnual(true)}
                className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${annual ? 'bg-yellow-500 text-gray-950' : 'text-gray-400 hover:text-white'}`}
              >
                {t('landing.pricing.annual')}
                <span className="ml-2 text-xs bg-green-500 text-white rounded-full px-2 py-0.5">{t('landing.pricing.saveLabel')}</span>
              </button>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-3 gap-6 items-start">
            {plans
              ? plans.map((plan, i) => (
                  <Reveal key={plan.id} delay={i * 0.1}>
                    <PlanCard plan={plan} annual={annual} popular={plan.id === 'pro'} />
                  </Reveal>
                ))
              : /* skeleton */ Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="rounded-2xl bg-gray-900/60 border border-white/8 p-6 animate-pulse h-80" />
                ))}
          </div>
        </div>
      </section>

      {/* ── Affiliate ────────────────────────────────────────────── */}
      <section id="affiliate" className="relative z-10 py-24 px-6 bg-gradient-to-b from-transparent to-gray-900/60">
        <div className="max-w-5xl mx-auto">
          <Reveal className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-green-500/30 bg-green-500/10 text-green-400 text-sm font-medium mb-6">
              {t('landing.affiliate.badge')}
            </div>
            <h2 className="text-3xl md:text-5xl font-black mb-4">{t('landing.affiliate.title')}</h2>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">{t('landing.affiliate.sub')}</p>
          </Reveal>

          <div className="grid md:grid-cols-2 gap-6 mb-12">
            {[1, 2].map(n => (
              <Reveal key={n} delay={(n - 1) * 0.1}>
                <TiltCard>
                  <div className="p-6 rounded-2xl border border-white/8 bg-gray-900/60 hover:border-green-500/30 transition-colors h-full">
                    <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 font-black text-lg mb-4">
                      {n}
                    </div>
                    <h3 className="font-bold text-white text-lg mb-2">{t(`landing.affiliate.l${n}t`)}</h3>
                    <p className="text-gray-400 leading-relaxed">{t(`landing.affiliate.l${n}d`)}</p>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4 mb-10">
              {[1, 2, 3, 4].map(n => (
                <div key={n} className="flex items-center gap-3 p-4 rounded-xl bg-gray-900/60 border border-white/8">
                  <svg className="w-5 h-5 text-green-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  <span className="text-sm text-gray-300">{t(`landing.affiliate.b${n}`)}</span>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal className="text-center">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-gradient-to-r from-green-500 to-emerald-400 text-white font-bold text-lg hover:from-green-400 hover:to-emerald-300 transition-all shadow-xl shadow-green-500/20"
            >
              {t('landing.affiliate.cta')}
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
            <p className="text-gray-500 text-sm mt-4">{t('landing.affiliate.disclaimer')}</p>
          </Reveal>
        </div>
      </section>

      {/* ── Final CTA ─────────────────────────────────────────────── */}
      <section className="relative z-10 py-32 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-[600px] h-[600px] rounded-full" style={{ background: 'radial-gradient(circle, rgba(212,175,55,0.08) 0%, transparent 70%)' }} />
          </div>
          <Reveal>
            <h2 className="text-4xl md:text-6xl font-black mb-6">{t('landing.finalCta.title')}</h2>
            <p className="text-gray-400 text-xl mb-10">{t('landing.finalCta.sub')}</p>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-10 py-5 rounded-2xl bg-gradient-to-r from-yellow-500 to-yellow-400 text-gray-950 font-black text-xl hover:from-yellow-400 hover:to-yellow-300 transition-all shadow-2xl shadow-yellow-500/30 hover:shadow-yellow-400/40 hover:-translate-y-1"
            >
              {t('landing.finalCta.cta')}
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </Link>
            <div className="mt-6">
              <Link to="/login" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">
                {t('landing.finalCta.login')}
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-white/5 py-12 px-6 bg-gray-950">
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-gray-950 font-black text-xs">A</div>
                <span className="font-bold text-white">AurumGuard</span>
              </div>
              <p className="text-gray-500 text-sm leading-relaxed">{t('landing.footer.disclaimer')}</p>
            </div>
            <div>
              <div className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-4">{t('landing.footer.product')}</div>
              {(['features', 'pricing', 'affiliate'] as const).map(k => (
                <button key={k} onClick={() => document.getElementById(k)?.scrollIntoView({ behavior: 'smooth' })}
                  className="block text-gray-500 hover:text-gray-300 text-sm mb-2 transition-colors">
                  {t(`landing.nav.${k}`)}
                </button>
              ))}
            </div>
            <div>
              <div className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-4">{t('landing.footer.company')}</div>
              <Link to="/register" className="block text-gray-500 hover:text-gray-300 text-sm mb-2 transition-colors">{t('landing.nav.cta')}</Link>
              <Link to="/login"    className="block text-gray-500 hover:text-gray-300 text-sm mb-2 transition-colors">{t('landing.nav.login')}</Link>
            </div>
            <div>
              <div className="text-gray-400 text-sm font-semibold uppercase tracking-wider mb-4">{t('landing.footer.legal')}</div>
              <a href="#" className="block text-gray-500 hover:text-gray-300 text-sm mb-2 transition-colors">{t('landing.footer.privacy')}</a>
              <a href="#" className="block text-gray-500 hover:text-gray-300 text-sm mb-2 transition-colors">{t('landing.footer.terms')}</a>
            </div>
          </div>
          <div className="border-t border-white/5 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4">
            <span className="text-gray-600 text-sm">© {new Date().getFullYear()} AurumGuard. All rights reserved.</span>
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
  )
}
