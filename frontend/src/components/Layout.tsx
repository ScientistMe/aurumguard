import { type ReactNode, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { StarField } from './StarField'
import { NotificationBell } from './NotificationBell'
import { DemoBanner } from './DemoBanner'
import { useAuth } from '../contexts/AuthContext'
import { useTour } from '../hooks/useTour'
import i18n from 'i18next'

export const Layout = ({ children }: { children: ReactNode }) => {
  const { user, loading, isDemo } = useAuth()
  const { start, hasSeenTour } = useTour()

  // Auto-start tour on first visit
  useEffect(() => {
    if (!user || loading) return
    if (hasSeenTour()) return
    // Small delay so the DOM is ready
    const timer = setTimeout(() => start(i18n.language), 800)
    return () => clearTimeout(timer)
  }, [user, loading])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-space-950">
        <StarField />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-2 border-gold-500/30 border-t-gold-500 animate-spin" />
          <p className="text-slate-500 text-sm font-mono">initializing…</p>
        </div>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  return (
    <div className="min-h-screen flex flex-col bg-space-950 relative">
      <StarField />
      {isDemo && <DemoBanner />}
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <main className="flex-1 flex flex-col min-h-screen overflow-auto z-10 relative">
          {children}
        </main>
      </div>
    </div>
  )
}

interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
  live?: boolean
  icon?: ReactNode
}

export const PageHeader = ({ title, subtitle, action, live, icon }: PageHeaderProps) => (
  <div className="flex items-center justify-between px-8 pt-8 pb-4">
    <div className="flex items-start gap-3">
      {icon && <div className="mt-0.5">{icon}</div>}
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">{title}</h1>
          {live && (
            <span className="flex items-center gap-1.5 text-xs text-cyber-cyan font-mono">
              <span className="status-dot-green" />
              LIVE
            </span>
          )}
        </div>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    <div className="flex items-center gap-2">
      <NotificationBell />
      {action && <div>{action}</div>}
    </div>
  </div>
)
