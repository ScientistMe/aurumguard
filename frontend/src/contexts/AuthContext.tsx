import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getMe, getSubscription } from '../api/client'
import type { User, Subscription, Tier } from '../types'

const DEMO_EMAIL = 'demo@aurumguard.com'

interface AuthState {
  user: User | null
  subscription: Subscription | null
  tier: Tier
  isAdmin: boolean
  isDemo: boolean
  loading: boolean
  setToken: (token: string, demo?: boolean) => void
  logout: () => void
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState>(null!)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [loading, setLoading] = useState(true)

  const tier: Tier = subscription?.tier ?? 'free'
  const isAdmin = user?.is_admin ?? false
  const isDemo = user?.email === DEMO_EMAIL

  const load = async () => {
    try {
      const u = await getMe()
      setUser(u)
      try {
        const s = await getSubscription()
        setSubscription(s)
      } catch {
        setSubscription(null)
      }
    } catch {
      localStorage.removeItem('ag_token')
      setUser(null)
      setSubscription(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (localStorage.getItem('ag_token')) load()
    else setLoading(false)
  }, [])

  const setToken = (token: string) => {
    localStorage.setItem('ag_token', token)
    setLoading(true)
    load()
  }

  const logout = () => {
    localStorage.removeItem('ag_token')
    localStorage.removeItem('ag_tour_seen')
    setUser(null)
    setSubscription(null)
  }

  return (
    <AuthContext.Provider value={{ user, subscription, tier, isAdmin, isDemo, loading, setToken, logout, refresh: load }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
