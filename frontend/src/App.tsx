import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { OnboardingProvider } from './contexts/OnboardingContext'
import { OnboardingWizard } from './components/OnboardingWizard'
import { Login }        from './pages/Login'
import { Register }     from './pages/Register'
import { Landing }      from './pages/Landing'
import { Dashboard }    from './pages/Dashboard'
import { Orders }       from './pages/Orders'
import { Signals }      from './pages/Signals'
import { Goals }        from './pages/Goals'
import { Settings }     from './pages/Settings'
import { AdminPanel }   from './pages/AdminPanel'
import { Referral }     from './pages/Referral'
import { Revenue }      from './pages/Revenue'
import { Suggestions }  from './pages/Suggestions'
import { Agent }        from './pages/Agent'
import { AIAnalysisPage } from './pages/AIAnalysis'
import { AdminBilling } from './pages/AdminBilling'
import { Portfolio }   from './pages/Portfolio'
import { Watchlist }   from './pages/Watchlist'
import { Backtest }    from './pages/Backtest'
import { News }       from './pages/News'
import { Tax }        from './pages/Tax'
import { Checkout }   from './pages/Checkout'
import { BillingSuccess } from './pages/BillingSuccess'
import { BillingCancel }  from './pages/BillingCancel'

const AdminRoute = ({ element }: { element: JSX.Element }) => {
  const { isAdmin, loading } = useAuth()
  if (loading) return null
  return isAdmin ? element : <Navigate to="/dashboard" replace />
}

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <BrowserRouter>
          <OnboardingProvider>
          <OnboardingWizard />
          <Routes>
            <Route path="/"          element={<Landing />}   />
            <Route path="/login"     element={<Login />}     />
            <Route path="/register"  element={<Register />}  />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/orders"    element={<Orders />}    />
            <Route path="/signals"   element={<Signals />}   />
            <Route path="/goals"     element={<Goals />}     />
            <Route path="/settings"  element={<Settings />}   />
            <Route path="/suggestions"  element={<Suggestions />} />
            <Route path="/agent"        element={<Agent />} />
            <Route path="/ai-analysis"  element={<AIAnalysisPage />} />
            <Route path="/admin"          element={<AdminRoute element={<AdminPanel />} />} />
            <Route path="/admin/billing" element={<AdminRoute element={<AdminBilling />} />} />
            <Route path="/revenue"       element={<AdminRoute element={<Revenue />} />} />
            <Route path="/portfolio" element={<Portfolio />}  />
            <Route path="/watchlist" element={<Watchlist />}  />
            <Route path="/backtest"  element={<Backtest />}   />
            <Route path="/news"      element={<News />}       />
            <Route path="/tax"       element={<Tax />}        />
            <Route path="/checkout/:tier"   element={<Checkout />}        />
            <Route path="/billing/success"  element={<BillingSuccess />}  />
            <Route path="/billing/cancel"   element={<BillingCancel />}   />
            <Route path="/referral"  element={<Referral />}   />
            <Route path="*"          element={<Navigate to="/" replace />} />
          </Routes>
          </OnboardingProvider>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
