import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Hexagon, Eye, EyeOff, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { register, login } from '../api/client'
import { useAuth } from '../contexts/AuthContext'
import { StarField } from '../components/StarField'
import LanguageSwitcher from '../components/LanguageSwitcher'

export const Register = () => {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd]   = useState(false)
  const [profile, setProfile]   = useState('conservative')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const { setToken }            = useAuth()
  const { t }                   = useTranslation()
  const navigate                = useNavigate()

  const RISK_PROFILES = [
    { value: 'conservative', label: t('auth.conservative'), desc: t('auth.conservativeDesc') },
    { value: 'moderate',     label: t('auth.moderate'),     desc: t('auth.moderateDesc') },
    { value: 'aggressive',   label: t('auth.aggressive'),   desc: t('auth.aggressiveDesc') },
  ]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(email, password, profile)
      const token = await login(email, password)
      setToken(token)
      navigate('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.detail ?? t('auth.loginError'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative bg-space-950 overflow-hidden">
      <StarField />

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-[600px] h-[600px] rounded-full border border-gold-500/5 animate-[spin_60s_linear_infinite]" />
        <div className="absolute w-[400px] h-[400px] rounded-full border border-gold-500/8 animate-[spin_40s_linear_infinite_reverse]" />
      </div>

      <div className="relative z-10 w-full max-w-md px-4">
        <div className="glass-static rounded-2xl p-8" style={{ boxShadow: '0 0 60px rgba(245,158,11,0.06), 0 20px 60px rgba(0,0,0,0.6)' }}>
          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-4 animate-float">
              <Hexagon className="w-16 h-16 text-gold-500" strokeWidth={1} />
              <span className="absolute inset-0 flex items-center justify-center text-lg font-bold text-gold-400">AG</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-100">{t('auth.register')}</h2>
            <p className="text-sm text-slate-500 mt-1">{t('auth.registerSubtitle')}</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label-xs block mb-1.5">{t('auth.email')}</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="input-dark"
                placeholder={t('auth.emailPlaceholder')}
                required autoFocus
              />
            </div>

            <div>
              <label className="label-xs block mb-1.5">{t('auth.password')}</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="input-dark pr-12"
                  placeholder={t('auth.passwordPlaceholder')}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="label-xs block mb-2">{t('auth.riskProfile')}</label>
              <div className="grid grid-cols-3 gap-2">
                {RISK_PROFILES.map(r => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setProfile(r.value)}
                    className={`rounded-lg p-2.5 text-left border transition-all duration-200 ${
                      profile === r.value
                        ? 'border-gold-500/50 bg-gold-500/10 text-gold-400'
                        : 'border-white/8 bg-space-800/50 text-slate-500 hover:border-white/15'
                    }`}
                  >
                    <p className="text-xs font-semibold">{r.label}</p>
                    <p className="text-[10px] mt-0.5 opacity-70">{r.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="text-xs text-cyber-red bg-cyber-red/10 border border-cyber-red/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-gold w-full justify-center py-3 mt-2 disabled:opacity-50"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
                  {t('common.loading')}
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4" />
                  {t('auth.signUp')}
                </span>
              )}
            </button>
          </form>

          <div className="gold-line my-6" />

          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">
              {t('auth.hasAccount')}{' '}
              <Link to="/login" className="text-gold-400 hover:text-gold-300 font-medium transition-colors">
                {t('auth.signIn')}
              </Link>
            </p>
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </div>
  )
}
