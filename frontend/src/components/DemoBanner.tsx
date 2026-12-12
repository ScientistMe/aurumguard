import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Sparkles, UserPlus, X } from 'lucide-react'
import { useState } from 'react'

export const DemoBanner = () => {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  return (
    <div className="relative flex items-center justify-center gap-3 px-6 py-2.5 bg-gradient-to-r from-gold-500/20 via-gold-400/15 to-gold-500/20 border-b border-gold-500/30 text-sm">
      <Sparkles className="w-4 h-4 text-gold-400 shrink-0" />
      <span className="text-gold-200">
        {t('demo.banner.text', 'Stai esplorando la modalità demo — i dati sono simulati.')}
      </span>
      <Link
        to="/register"
        className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-500 text-space-950 text-xs font-bold hover:bg-gold-400 transition-colors shrink-0"
      >
        <UserPlus className="w-3 h-3" />
        {t('demo.banner.cta', 'Registrati gratis')}
      </Link>
      <button
        onClick={() => setDismissed(true)}
        className="absolute right-3 text-gold-500/60 hover:text-gold-400 transition-colors"
        aria-label="Chiudi"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
