import axios from 'axios'
import i18n from 'i18next'
import type { User, Subscription, ExchangeKey, OrderOut, OrderPreview, Goal } from '../types'

const http = axios.create({ baseURL: '/api' })

http.interceptors.request.use(cfg => {
  const token = localStorage.getItem('ag_token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  cfg.headers['Accept-Language'] = i18n.language || 'en'
  return cfg
})

http.interceptors.response.use(
  r => r,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('ag_token')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  },
)

/* ── Auth ──────────────────────────────────────────────────────── */
export const login = async (email: string, password: string): Promise<string> => {
  const form = new URLSearchParams({ username: email, password })
  const { data } = await http.post('/auth/login', form, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  })
  return data.access_token
}

export const register = async (email: string, password: string, risk_profile = 'conservative') => {
  const { data } = await http.post<User>('/auth/register', { email, password, risk_profile })
  return data
}

export const getMe = async (): Promise<User> => {
  const { data } = await http.get<User>('/auth/me')
  return data
}

/* ── Subscriptions ─────────────────────────────────────────────── */
export const getSubscription = async (): Promise<Subscription> => {
  const { data } = await http.get<Subscription>('/subscriptions/me')
  return data
}

/* ── Exchange Keys ─────────────────────────────────────────────── */
export const getKeys = async (): Promise<ExchangeKey[]> => {
  const { data } = await http.get<ExchangeKey[]>('/exchange-keys')
  return data
}

export const addKey = async (payload: {
  exchange: string; label: string; api_key: string; api_secret: string
}): Promise<ExchangeKey> => {
  const { data } = await http.post<ExchangeKey>('/exchange-keys', payload)
  return data
}

export const deleteKey = async (id: string) => {
  await http.delete(`/exchange-keys/${id}`)
}

/* ── Orders ────────────────────────────────────────────────────── */
export const getOrderAdvice = async () => {
  const { data } = await http.get('/orders/advice')
  return data
}

export const getOrders = async (limit = 20, offset = 0): Promise<OrderOut[]> => {
  const { data } = await http.get<OrderOut[]>('/orders/', { params: { limit, offset } })
  return data
}

export const prepareOrder = async (payload: {
  exchange_key_id: string; symbol: string; side: 'buy' | 'sell'; quantity: number; order_type: string
}): Promise<OrderPreview> => {
  const { data } = await http.post<OrderPreview>('/orders/prepare', payload)
  return data
}

export const confirmOrder = async (order_id: string, confirmed: boolean) => {
  const { data } = await http.post('/orders/confirm', { order_id, confirmed })
  return data
}

/* ── Signals ───────────────────────────────────────────────────── */
export const getDiscovery = async (limit = 20, vs_currency = 'usd') => {
  const { data } = await http.get('/signals/discovery', { params: { limit, vs_currency } })
  return data
}

export const getWhales = async (limit = 10, scan_top = 100) => {
  const { data } = await http.get('/signals/whales', { params: { limit, scan_top } })
  return data
}

/* ── Goals ─────────────────────────────────────────────────────── */
export const getGoals = async (): Promise<Goal[]> => {
  const { data } = await http.get<Goal[]>('/goals')
  return data
}

export const createGoal = async (payload: {
  name: string; description?: string; target_amount: number
  current_amount?: number; currency?: string; target_date?: string
}): Promise<Goal> => {
  const { data } = await http.post<Goal>('/goals', payload)
  return data
}

export const updateGoal = async (id: string, payload: Partial<{
  name: string; description: string; target_amount: number
  current_amount: number; currency: string; target_date: string; is_completed: boolean
}>): Promise<Goal> => {
  const { data } = await http.patch<Goal>(`/goals/${id}`, payload)
  return data
}

export const deleteGoal = async (id: string) => {
  await http.delete(`/goals/${id}`)
}

/* ── Admin ─────────────────────────────────────────────────────── */
export const getAdminStats = async () => {
  const { data } = await http.get('/admin/stats')
  return data
}

export const getAdminUsers = async (params?: { limit?: number; offset?: number; search?: string; tier_filter?: string }) => {
  const { data } = await http.get('/admin/users', { params })
  return data
}

export const patchAdminUser = async (id: string, payload: { tier?: string; is_active?: boolean; is_admin?: boolean }) => {
  const { data } = await http.patch(`/admin/users/${id}`, payload)
  return data
}

export const getAdminOrders = async (params?: { limit?: number; offset?: number; status_filter?: string }) => {
  const { data } = await http.get('/admin/orders', { params })
  return data
}

/* ── Suggestions ───────────────────────────────────────────────── */
export const getSuggestions = async (params?: {
  limit?: number
  min_confidence?: number
  side_filter?: string
}) => {
  const { data } = await http.get('/suggestions', { params })
  return data
}

export const getAdminRevenue = async () => {
  const { data } = await http.get('/admin/revenue')
  return data
}

/* ── Public (no auth) ──────────────────────────────────────────── */
export const getPublicPlans = async (lang = 'en') => {
  const { data } = await axios.get('/api/public/plans', { params: { lang } })
  return (data.plans ?? data) as Array<{
    id: string
    price_monthly: number
    price_annual: number
    features: string[]
    limits: Record<string, number | string>
  }>
}

/* ── Referral ──────────────────────────────────────────────────── */
export const getReferralStats = async () => {
  const { data } = await http.get('/referral/me')
  return data
}

/* ── Agent Policies ────────────────────────────────────────────────── */
export const getAgentPolicies = async () => {
  const { data } = await http.get('/agent/policies')
  return data
}

export const createAgentPolicy = async (payload: {
  name: string; symbols: string[]; side: string; max_per_trade_usd: number
  max_daily_trades: number; max_daily_loss_pct: number; mode: string
  trigger_type: string; exchange_key_id?: string
}) => {
  const { data } = await http.post('/agent/policies', payload)
  return data
}

export const updateAgentPolicy = async (id: string, payload: object) => {
  const { data } = await http.patch(`/agent/policies/${id}`, payload)
  return data
}

export const deleteAgentPolicy = async (id: string) => {
  await http.delete(`/agent/policies/${id}`)
}

export const triggerAgentRun = async (id: string) => {
  const { data } = await http.post(`/agent/policies/${id}/run`)
  return data
}

export const getAgentRuns = async (id: string) => {
  const { data } = await http.get(`/agent/policies/${id}/runs`)
  return data
}

/* ── AI Analysis ───────────────────────────────────────────────────── */
export const getLLMKeys = async () => {
  const { data } = await http.get('/ai-analysis/keys')
  return data
}

export const addLLMKey = async (payload: {
  provider: string; label: string; api_key: string; model_preference?: string
}) => {
  const { data } = await http.post('/ai-analysis/keys', payload)
  return data
}

export const deleteLLMKey = async (id: string) => {
  await http.delete(`/ai-analysis/keys/${id}`)
}

export const runAIAnalysis = async (payload: {
  symbols?: string[]; include_whales?: boolean; lang?: string
}) => {
  const { data } = await http.post('/ai-analysis/analyze', payload)
  return data
}

/* ── Billing / Providers ────────────────────────────────────────────── */
export const checkoutCrypto = async (payload: { tier: string; provider: string }) => {
  const { data } = await http.post('/billing/checkout/crypto', payload)
  return data
}

/* ── Admin Billing ──────────────────────────────────────────────────── */
export const getAdminPlanPrices = async () => {
  const { data } = await http.get('/admin/billing/plans')
  return data
}

export const updateAdminPlanPrice = async (
  tier: string,
  payload: { monthly_usd?: number; yearly_usd?: number; stripe_monthly_price_id?: string; stripe_yearly_price_id?: string }
) => {
  const { data } = await http.put(`/admin/billing/plans/${tier}`, payload)
  return data
}

export const getAdminWallets = async () => {
  const { data } = await http.get('/admin/billing/wallets')
  return data
}

export const updateAdminWallet = async (
  provider: string,
  payload: { is_enabled?: boolean; wallet_address?: string; label?: string }
) => {
  const { data } = await http.put(`/admin/billing/wallets/${provider}`, payload)
  return data
}

export const getAdminPayments = async (params?: { provider?: string; status?: string }) => {
  const { data } = await http.get('/admin/billing/payments', { params })
  return data
}

export const confirmAdminPayment = async (paymentId: string) => {
  const { data } = await http.patch(`/admin/billing/payments/${paymentId}/confirm`)
  return data
}

export const getAdminLedger = async (params?: {
  account_type?: string; provider?: string;
  from_date?: string; to_date?: string;
  skip?: number; limit?: number
}) => {
  const { data } = await http.get('/admin/billing/ledger', { params })
  return data
}

export const verifyAdminLedger = async () => {
  const { data } = await http.get('/admin/billing/ledger/verify')
  return data
}

export const exportAdminLedger = () => {
  return `${window.location.origin}/api/admin/billing/ledger/export`
}

/* ── Notifications ──────────────────────────────────────────────────── */
export const getNotifications = async () => {
  const { data } = await http.get('/notifications')
  return data
}

export const getUnreadCount = async () => {
  const { data } = await http.get('/notifications/unread-count')
  return data.count as number
}

export const markNotificationRead = async (id: string) => {
  await http.patch(`/notifications/${id}/read`)
}

export const markAllNotificationsRead = async () => {
  await http.patch('/notifications/read-all')
}

/* ── Demo ───────────────────────────────────────────────────────────── */
export const getPortfolioSummary = async () => {
  const { data } = await http.get('/portfolio/summary')
  return data
}

export const getDemoToken = async (): Promise<string> => {
  const { data } = await http.get('/demo/token')
  return data.access_token
}

export interface BacktestParams {
  coin_id: string
  strategy: 'buy_and_hold' | 'sma_crossover'
  days: number
  initial_investment: number
  fee_pct: number
  sma_short: number
  sma_long: number
  vs_currency?: string
}

export const runBacktest = async (params: BacktestParams) => {
  const { data } = await http.get('/backtest', { params: { vs_currency: 'usd', ...params } })
  return data
}

export interface NewsItem {
  id: string
  title: string
  snippet: string
  category: string
  symbol: string
  coin_name: string
  image_url: string | null
  price_usd: number
  change_24h: number
  sentiment_label: 'positive' | 'negative' | 'neutral'
  sentiment_score: number
  published_at: string
  source: string
  url: string
}

export interface NewsResponse {
  tier_limit: number | null
  count: number
  items: NewsItem[]
}

export const getNews = async (params?: {
  categories?: string
  sentiment?: string
  limit?: number
}): Promise<NewsResponse> => {
  const { data } = await http.get('/news', { params })
  return data
}

export interface TaxEvent {
  asset: string
  symbol: string
  quote_currency: string
  is_usd_quote: boolean
  trade_date: string
  disposed_qty: number
  proceeds: number
  cost_basis: number
  gain_loss: number
  is_long_term: boolean
  exchange: string
}

export interface TaxReport {
  tax_year: number
  available_years: number[]
  total_proceeds_usd: number
  total_cost_basis_usd: number
  net_gain_loss_usd: number
  short_term_usd: number
  long_term_usd: number
  total_events: number
  disclaimer: string
  events: TaxEvent[]
}

export const getTaxReport = async (year: number): Promise<TaxReport> => {
  const { data } = await http.get('/tax', { params: { year } })
  return data
}

export const exportTaxCsv = async (year: number) => {
  const resp = await http.get('/tax/export', { params: { year }, responseType: 'blob' })
  const url = window.URL.createObjectURL(resp.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `aurumguard_tax_${year}.csv`
  a.click()
  window.URL.revokeObjectURL(url)
}

/* ── Billing / Checkout ──────────────────────────────────────────── */
export interface PlanInfo {
  tier: string
  monthly_usd: number
  yearly_usd: number
}

export interface PaymentProvider {
  provider: string  // stripe | btc | eth | usdt
  label: string
}

export interface CryptoInvoice {
  payment_id: string
  provider: string
  wallet_address: string
  amount_usd: number
  amount_native: number
  currency: string
  tier: string
  note: string
}

export const getBillingPlans = async (): Promise<PlanInfo[]> => {
  const { data } = await http.get<PlanInfo[]>('/billing/plans')
  return data
}

export const getPaymentProviders = async (): Promise<PaymentProvider[]> => {
  const { data } = await http.get<PaymentProvider[]>('/billing/providers')
  return data
}

export const createStripeCheckout = async (tier: string): Promise<string> => {
  const { data } = await http.post<{ checkout_url: string }>('/billing/checkout', { tier })
  return data.checkout_url
}

export const createPayPalCheckout = async (tier: string): Promise<string> => {
  const { data } = await http.post<{ approval_url: string }>('/billing/checkout/paypal', { tier })
  return data.approval_url
}

export const createCryptoCheckout = async (tier: string, provider: string): Promise<CryptoInvoice> => {
  const { data } = await http.post<CryptoInvoice>('/billing/checkout/crypto', { tier, provider })
  return data
}

export default http
