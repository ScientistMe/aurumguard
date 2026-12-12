import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'

export const BillingSuccess = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()

  // Invalidate subscription so tier resolves correctly on next page
  useEffect(() => {
    qc.invalidateQueries({ queryKey: ['me'] })
    qc.invalidateQueries({ queryKey: ['subscription'] })
  }, [qc])

  return (
    <div className="min-h-screen bg-space-950 flex items-center justify-center p-4">
      <div className="glass rounded-3xl p-10 border border-cyber-green/25 max-w-sm w-full text-center shadow-[0_0_60px_rgba(34,197,94,0.08)]">
        <div className="w-16 h-16 rounded-2xl bg-cyber-green/10 border border-cyber-green/25 flex items-center justify-center mx-auto mb-5">
          <CheckCircle2 className="w-8 h-8 text-cyber-green" strokeWidth={1.5} />
        </div>

        <h1 className="text-2xl font-bold text-slate-100 mb-2">
          {t('billing.successTitle', 'Payment Successful!')}
        </h1>
        <p className="text-slate-400 text-sm leading-relaxed mb-6">
          {t('billing.successBody', 'Your subscription has been activated. Welcome to the next level.')}
        </p>

        <button
          onClick={() => navigate('/dashboard')}
          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-cyber-green/10 border border-cyber-green/30 text-cyber-green font-semibold hover:bg-cyber-green/15 transition"
        >
          {t('billing.goToDashboard', 'Go to Dashboard')}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
