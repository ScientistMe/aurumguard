import { useNavigate } from 'react-router-dom'
import { XCircle, ArrowLeft, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export const BillingCancel = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-space-950 flex items-center justify-center p-4">
      <div className="glass rounded-3xl p-10 border border-white/10 max-w-sm w-full text-center">
        <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-5">
          <XCircle className="w-8 h-8 text-slate-500" strokeWidth={1.5} />
        </div>

        <h1 className="text-xl font-bold text-slate-100 mb-2">
          {t('billing.cancelTitle', 'Payment Cancelled')}
        </h1>
        <p className="text-slate-400 text-sm leading-relaxed mb-6">
          {t('billing.cancelBody', 'No charge was made. You can try again whenever you\'re ready.')}
        </p>

        <div className="space-y-2">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-gold-500/10 border border-gold-500/25 text-gold-400 text-sm font-semibold hover:bg-gold-500/15 transition"
          >
            <RotateCcw className="w-4 h-4" />
            {t('billing.tryAgain', 'Try Again')}
          </button>
          <button
            onClick={() => navigate('/settings')}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-white/10 text-slate-500 text-sm hover:text-slate-300 hover:border-white/20 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('billing.backToSettings', 'Back to Settings')}
          </button>
        </div>
      </div>
    </div>
  )
}
