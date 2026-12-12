import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Gift, Copy, Check, Share2, Users, GitBranch,
  TrendingUp, Link as LinkIcon, ArrowRight,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getReferralStats } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { ReferralStats } from '../types'
import clsx from 'clsx'

const SHARE_PLATFORMS = [
  {
    label: 'Twitter / X',
    color: 'border-sky-500/30 text-sky-400 hover:bg-sky-500/10',
    fn: (link: string) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        `🚀 Join me on AurumGuard — the most powerful AI crypto trading platform. Sign up free with my link:\n${link}`
      )}`,
  },
  {
    label: 'WhatsApp',
    color: 'border-cyber-green/30 text-cyber-green hover:bg-cyber-green/10',
    fn: (link: string) =>
      `https://wa.me/?text=${encodeURIComponent(`Join me on AurumGuard AI Trading! ${link}`)}`,
  },
  {
    label: 'Telegram',
    color: 'border-cyber-cyan/30 text-cyber-cyan hover:bg-cyber-cyan/10',
    fn: (link: string) =>
      `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Join AurumGuard — AI-powered trading platform 🚀')}`,
  },
]

const levelColor: Record<number, string> = {
  1: 'text-cyber-green border-cyber-green/25 bg-cyber-green/8',
  2: 'text-cyber-cyan border-cyber-cyan/25 bg-cyber-cyan/8',
}

const statusDot: Record<string, string> = {
  signed_up: 'bg-gold-400',
  converted: 'bg-cyber-green',
}

export const Referral = () => {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const { data: stats, isLoading } = useQuery<ReferralStats>({
    queryKey: ['referral-stats'],
    queryFn: getReferralStats,
    staleTime: 30_000,
  })

  const copyLink = () => {
    if (stats?.referral_link) {
      navigator.clipboard.writeText(stats.referral_link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const conversionRate =
    stats && stats.level1_count > 0
      ? Math.round((stats.converted_count / stats.level1_count) * 100)
      : 0

  return (
    <Layout>
      <PageHeader
        title={t('referral.title')}
        subtitle={t('referral.subtitle')}
      />

      <div className="px-8 pb-8 page-enter space-y-6">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
          </div>
        ) : stats ? (
          <>
            {/* Hero card */}
            <div className="glass-static rounded-2xl p-6 border border-gold-500/15" style={{ boxShadow: '0 0 40px rgba(245,158,11,0.04)' }}>
              <div className="flex flex-col md:flex-row gap-6 items-start md:items-center">
                <div className="flex-1 space-y-4">
                  <div>
                    <p className="label-xs mb-2">Your Referral Code</p>
                    <div className="flex items-center gap-3">
                      <span className="text-4xl font-bold font-mono text-gold-400 tracking-widest animate-glow">
                        {stats.referral_code}
                      </span>
                      <button
                        onClick={copyLink}
                        className={clsx(
                          'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border font-semibold transition-all duration-200',
                          copied
                            ? 'border-cyber-green/40 text-cyber-green bg-cyber-green/10'
                            : 'border-gold-500/30 text-gold-400 hover:bg-gold-500/10',
                        )}
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? 'Copied!' : 'Copy link'}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-slate-400 bg-white/5 rounded-xl px-4 py-3 border border-white/8 max-w-lg">
                    <LinkIcon className="w-4 h-4 text-gold-400 shrink-0" />
                    <span className="font-mono text-xs truncate">{stats.referral_link}</span>
                  </div>
                </div>

                {/* Share buttons */}
                <div className="space-y-2 shrink-0">
                  <p className="label-xs">Share on</p>
                  {SHARE_PLATFORMS.map(p => (
                    <a
                      key={p.label}
                      href={p.fn(stats.referral_link)}
                      target="_blank"
                      rel="noreferrer"
                      className={clsx(
                        'flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all duration-200 w-40',
                        p.color,
                      )}
                    >
                      <Share2 className="w-4 h-4" />
                      {p.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              {[
                { label: 'Direct Referrals',   value: stats.level1_count,    sub: 'Level 1',           color: 'text-cyber-green',  icon: Users },
                { label: 'Indirect Referrals',  value: stats.level2_count,    sub: 'Level 2',           color: 'text-cyber-cyan',   icon: GitBranch },
                { label: 'Conversions',         value: stats.converted_count, sub: 'upgraded to paid',  color: 'text-gold-400',     icon: TrendingUp },
                { label: 'Conversion Rate',     value: `${conversionRate}%`,  sub: 'of level 1',        color: 'text-cyber-purple', icon: ArrowRight },
              ].map(({ label, value, sub, color, icon: Icon }) => (
                <div key={label} className="glass rounded-xl p-5 ticker-in">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="label-xs mb-2">{label}</p>
                      <p className={`text-3xl font-bold font-mono ${color}`}>{value}</p>
                      <p className="text-xs text-slate-500 mt-1">{sub}</p>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center">
                      <Icon className={`w-5 h-5 ${color}`} strokeWidth={1.5} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* How it works */}
            <div className="glass-static rounded-2xl p-5">
              <p className="label-xs mb-4">How It Works</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    step: '01',
                    title: 'Share Your Code',
                    desc: 'Send your referral link to friends via social, chat, or email.',
                    color: 'text-gold-400',
                  },
                  {
                    step: '02',
                    title: 'Friends Sign Up',
                    desc: 'When they register using your link, they appear as Level 1 referrals.',
                    color: 'text-cyber-green',
                  },
                  {
                    step: '03',
                    title: '2-Level Tracking',
                    desc: 'When your referral invites someone else, you get Level 2 credit too.',
                    color: 'text-cyber-cyan',
                  },
                ].map(({ step, title, desc, color }) => (
                  <div key={step} className="relative p-4 rounded-xl bg-white/4 border border-white/8">
                    <span className={`text-3xl font-black font-mono ${color} opacity-20 absolute top-3 right-4`}>{step}</span>
                    <p className={`text-sm font-semibold ${color} mb-1`}>{title}</p>
                    <p className="text-xs text-slate-500">{desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Referral list */}
            {stats.referrals.length > 0 ? (
              <div className="glass-static rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/5">
                  <h3 className="text-sm font-semibold text-slate-200">Your Referral Network</h3>
                </div>
                <div className="divide-y divide-white/5">
                  {stats.referrals.map(r => (
                    <div key={r.id} className="px-5 py-3 flex items-center gap-4">
                      <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-full border', levelColor[r.level])}>
                        L{r.level}
                      </span>
                      <div className={clsx('w-2 h-2 rounded-full shrink-0', statusDot[r.status] ?? 'bg-slate-600')} />
                      <span className="flex-1 text-sm text-slate-300 font-mono">{r.email}</span>
                      <span className="text-xs text-slate-500 capitalize">{r.status.replace('_', ' ')}</span>
                      <span className="text-xs text-slate-600 font-mono">
                        {new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="glass-static rounded-2xl py-16 text-center">
                <Gift className="w-12 h-12 text-slate-700 mx-auto mb-4" strokeWidth={1} />
                <p className="text-slate-400 font-semibold">No referrals yet</p>
                <p className="text-sm text-slate-600 mt-1">Share your code above to start building your network</p>
              </div>
            )}
          </>
        ) : null}
      </div>
    </Layout>
  )
}
