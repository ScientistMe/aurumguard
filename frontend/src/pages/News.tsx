import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Newspaper, TrendingUp, TrendingDown, Minus,
  RefreshCw, ExternalLink, Zap, Flame, Activity, Star,
} from 'lucide-react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { getNews } from '../api/client'
import type { NewsItem } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'

/* ── Constants ─────────────────────────────────────────────────────── */

type SentimentFilter = 'all' | 'positive' | 'negative' | 'neutral'
type CategoryFilter  = 'all' | 'ath' | 'surge' | 'correction' | 'trending' | 'volume'

const CATEGORY_LIMITS: Record<CategoryFilter, number | null> = {
  all: null,
  ath: null,
  surge: null,
  correction: null,
  trending: null,
  volume: null,
}

/* ── Category metadata ─────────────────────────────────────────────── */

const catMeta: Record<string, { label: string; Icon: React.ElementType; color: string }> = {
  ath:        { label: 'ATH',        Icon: Star,       color: 'text-gold-400 bg-gold-500/10 border-gold-500/25' },
  surge:      { label: 'Surge',      Icon: TrendingUp, color: 'text-cyber-green bg-cyber-green/10 border-cyber-green/25' },
  trending:   { label: 'Trending',   Icon: Flame,      color: 'text-cyber-cyan bg-cyber-cyan/10 border-cyber-cyan/25' },
  volume:     { label: 'Volume',     Icon: Activity,   color: 'text-cyber-purple bg-cyber-purple/10 border-cyber-purple/25' },
  correction: { label: 'Correction', Icon: TrendingDown, color: 'text-cyber-red bg-cyber-red/10 border-cyber-red/25' },
}

/* ── Sentiment badge ───────────────────────────────────────────────── */
const SentimentBadge = ({ label }: { label: string }) => {
  const map = {
    positive: { Icon: TrendingUp,   color: 'text-cyber-green border-cyber-green/20 bg-cyber-green/8' },
    negative: { Icon: TrendingDown, color: 'text-cyber-red   border-cyber-red/20   bg-cyber-red/8'   },
    neutral:  { Icon: Minus,        color: 'text-slate-400   border-white/10       bg-white/4'        },
  }
  const m = map[label as keyof typeof map] ?? map.neutral
  return (
    <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border', m.color)}>
      <m.Icon className="w-2.5 h-2.5" />
      {label}
    </span>
  )
}

/* ── Category badge ────────────────────────────────────────────────── */
const CategoryBadge = ({ cat }: { cat: string }) => {
  const m = catMeta[cat] ?? { label: cat, Icon: Zap, color: 'text-slate-400 bg-white/4 border-white/10' }
  return (
    <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border', m.color)}>
      <m.Icon className="w-2.5 h-2.5" />
      {m.label}
    </span>
  )
}

/* ── News card ─────────────────────────────────────────────────────── */
const NewsCard = ({ item }: { item: NewsItem }) => {
  const isPos = item.change_24h >= 0
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="glass-static rounded-2xl p-5 flex gap-4 hover:border-gold-500/20 border border-transparent transition-all group"
    >
      {/* Coin image */}
      <div className="shrink-0 w-10 h-10 rounded-full overflow-hidden bg-slate-800 flex items-center justify-center">
        {item.image_url
          ? <img src={item.image_url} alt={item.symbol} className="w-10 h-10 object-cover" />
          : <span className="text-xs font-bold text-slate-400">{item.symbol.slice(0, 2)}</span>
        }
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3 mb-1.5">
          <p className="text-sm font-semibold text-slate-200 leading-snug group-hover:text-gold-400 transition-colors">
            {item.title}
          </p>
          <ExternalLink className="w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5 group-hover:text-slate-400 transition-colors" />
        </div>

        <p className="text-xs text-slate-500 leading-relaxed mb-3 line-clamp-2">
          {item.snippet}
        </p>

        <div className="flex items-center gap-2 flex-wrap">
          <CategoryBadge cat={item.category} />
          <SentimentBadge label={item.sentiment_label} />
          <span className={clsx(
            'text-xs font-mono font-semibold',
            isPos ? 'text-cyber-green' : 'text-cyber-red',
          )}>
            {item.change_24h >= 0 ? '+' : ''}{item.change_24h.toFixed(1)}%
          </span>
          <span className="text-xs text-slate-600">${item.price_usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
          <span className="ml-auto text-[10px] text-slate-600">{item.source}</span>
        </div>
      </div>
    </a>
  )
}

/* ── Sentiment bar ─────────────────────────────────────────────────── */
const SentimentBar = ({ items }: { items: NewsItem[] }) => {
  const { t } = useTranslation()
  if (!items.length) return null
  const pos = items.filter(i => i.sentiment_label === 'positive').length
  const neg = items.filter(i => i.sentiment_label === 'negative').length
  const neu = items.filter(i => i.sentiment_label === 'neutral').length
  const total = items.length
  const pPct = Math.round(pos / total * 100)
  const nPct = Math.round(neg / total * 100)
  const nuPct = 100 - pPct - nPct

  return (
    <div className="glass-static rounded-2xl p-4">
      <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">{t('news.sentiment')}</p>
      <div className="flex rounded-full overflow-hidden h-2 gap-0.5">
        {pPct > 0  && <div className="bg-cyber-green transition-all" style={{ width: `${pPct}%` }} />}
        {nuPct > 0 && <div className="bg-slate-600 transition-all"   style={{ width: `${nuPct}%` }} />}
        {nPct > 0  && <div className="bg-cyber-red transition-all"   style={{ width: `${nPct}%` }} />}
      </div>
      <div className="flex items-center gap-4 mt-2 text-xs">
        <span className="flex items-center gap-1 text-cyber-green"><TrendingUp className="w-3 h-3" /> {pos} {t('news.positive')}</span>
        <span className="flex items-center gap-1 text-slate-500"><Minus className="w-3 h-3" /> {neu} {t('news.neutralLabel')}</span>
        <span className="flex items-center gap-1 text-cyber-red"><TrendingDown className="w-3 h-3" /> {neg} {t('news.negative')}</span>
      </div>
    </div>
  )
}

/* ── Main page ─────────────────────────────────────────────────────── */
export const News = () => {
  const { t } = useTranslation()
  const [sentiment, setSentiment] = useState<SentimentFilter>('all')
  const [category, setCategory] = useState<CategoryFilter>('all')

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['news'],
    queryFn: () => getNews({ limit: 50 }),
    staleTime: 5 * 60 * 1000,  // 5 min
    refetchInterval: 5 * 60 * 1000,
  })

  const allItems = data?.items ?? []

  const filtered = allItems.filter(item => {
    const sentOk = sentiment === 'all' || item.sentiment_label === sentiment
    const catOk  = category === 'all'  || item.category === category
    return sentOk && catOk
  })

  const sentimentFilters: { key: SentimentFilter; label: string }[] = [
    { key: 'all',      label: t('news.filterAll') },
    { key: 'positive', label: t('news.positive') },
    { key: 'neutral',  label: t('news.neutralLabel') },
    { key: 'negative', label: t('news.negative') },
  ]

  const categoryFilters: { key: CategoryFilter; label: string }[] = [
    { key: 'all',        label: t('news.catAll') },
    { key: 'ath',        label: t('news.catATH') },
    { key: 'surge',      label: t('news.catSurge') },
    { key: 'trending',   label: t('news.catTrending') },
    { key: 'volume',     label: t('news.catVolume') },
    { key: 'correction', label: t('news.catCorrection') },
  ]

  return (
    <Layout>
      <PageHeader
        title={t('news.title')}
        subtitle={t('news.subtitle')}
        icon={<Newspaper className="w-6 h-6 text-gold-400" strokeWidth={1.5} />}
        action={
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 border border-white/10 hover:border-white/20 transition"
          >
            <RefreshCw className={clsx('w-3.5 h-3.5', isFetching && 'animate-spin')} />
            {t('common.refresh')}
          </button>
        }
      />

      <div className="space-y-5 px-8 pb-8">

        {/* Sentiment overview bar */}
        {allItems.length > 0 && <SentimentBar items={allItems} />}

        {/* Filters row */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Sentiment filter */}
          <div className="flex gap-1.5 flex-wrap">
            {sentimentFilters.map(f => (
              <button
                key={f.key}
                onClick={() => setSentiment(f.key)}
                className={clsx(
                  'px-3 py-1 rounded-full text-xs font-medium border transition',
                  sentiment === f.key
                    ? 'bg-gold-500/15 border-gold-500/30 text-gold-400'
                    : 'border-white/10 text-slate-500 hover:text-slate-300 hover:border-white/20',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="hidden sm:block w-px bg-white/10" />

          {/* Category filter */}
          <div className="flex gap-1.5 flex-wrap">
            {categoryFilters.map(f => (
              <button
                key={f.key}
                onClick={() => setCategory(f.key)}
                className={clsx(
                  'px-3 py-1 rounded-full text-xs font-medium border transition',
                  category === f.key
                    ? 'bg-gold-500/15 border-gold-500/30 text-gold-400'
                    : 'border-white/10 text-slate-500 hover:text-slate-300 hover:border-white/20',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Feed */}
        {isFetching && !allItems.length && (
          <div className="flex items-center justify-center py-16">
            <RefreshCw className="w-6 h-6 text-slate-600 animate-spin" />
          </div>
        )}

        {!isFetching && !allItems.length && (
          <div className="glass-static rounded-2xl p-12 flex flex-col items-center gap-3 text-center">
            <Newspaper className="w-10 h-10 text-slate-700" strokeWidth={1} />
            <p className="text-slate-500 text-sm">{t('news.empty')}</p>
          </div>
        )}

        {filtered.length === 0 && allItems.length > 0 && (
          <div className="glass-static rounded-2xl p-8 flex flex-col items-center gap-2 text-center">
            <p className="text-slate-500 text-sm">{t('news.noMatch')}</p>
            <button
              onClick={() => { setSentiment('all'); setCategory('all') }}
              className="text-xs text-gold-400 hover:underline mt-1"
            >
              {t('news.clearFilters')}
            </button>
          </div>
        )}

        <div className="space-y-3">
          {filtered.map(item => (
            <NewsCard key={item.id} item={item} />
          ))}
        </div>

        {/* Disclaimer */}
        {allItems.length > 0 && (
          <p className="text-[11px] text-slate-700 text-center px-4">
            {t('news.disclaimer')}
          </p>
        )}
      </div>
    </Layout>
  )
}
