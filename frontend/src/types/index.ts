export type Tier = 'free' | 'pro' | 'premium'

export interface User {
  id: string
  email: string
  risk_profile: string
  is_admin: boolean
  referral_code: string | null
  created_at: string
}

export interface AdminUser {
  id: string
  email: string
  risk_profile: string
  is_active: boolean
  is_admin: boolean
  referral_code: string | null
  referred_by_code: string | null
  created_at: string
  tier: string
  subscription_status: string
}

export interface AdminStats {
  users: {
    total: number
    active: number
    inactive: number
    new_today: number
    new_week: number
    new_month: number
    by_tier: Record<string, number>
  }
  orders: {
    total: number
    today: number
    by_status: Record<string, number>
  }
  referrals: {
    total: number
    level1: number
    level2: number
    converted: number
  }
  goals: {
    total: number
    completed: number
  }
}

export interface AdminOrder {
  id: string
  user_email: string
  symbol: string
  side: string
  quantity: number
  estimated_price: number | null
  risk_status: string
  status: string
  exchange: string
  created_at: string
}

export interface OrderAdvice {
  order_id: string
  symbol: string
  side: 'buy' | 'sell'
  action: 'TAKE_PROFIT' | 'STOP_LOSS' | 'SCALE_IN' | 'CLOSE' | 'WATCH' | 'HOLD' | 'UNKNOWN'
  confidence: number
  urgency: 'critical' | 'high' | 'medium' | 'low'
  rationale: string
  entry_price: number
  current_price: number
  pnl_pct: number
  pnl_usd: number
}

export interface TradeSuggestion {
  id: string
  symbol: string
  name: string
  side: 'buy' | 'sell'
  signal_source: 'discovery' | 'whale' | 'combined'
  confidence: number
  risk_level: 'low' | 'medium' | 'high'
  current_price: number
  suggested_qty: number
  suggested_value_usd: number
  rationale: string
  score_breakdown: Record<string, number>
  market_cap_rank: number | null
  price_change_pct_24h: number
}

export interface SubscriptionEvent {
  id: string
  user_id: string
  user_email: string
  event_type: string
  from_tier: string | null
  to_tier: string
  amount: number
  currency: string
  created_at: string
}

export interface RevenueStats {
  mrr: number
  arr: number
  total_revenue: number
  arpu: number
  paying_users: number
  by_tier: Record<string, { count: number; mrr: number }>
  monthly: {
    month: string
    label: string
    revenue: number
    new_subscriptions: number
    upgrades: number
  }[]
  recent_events: SubscriptionEvent[]
  growth: {
    mom_growth_pct: number
    new_this_month: number
    churned_this_month: number
    revenue_this_month: number
    revenue_prev_month: number
  }
}

export interface ReferralStats {
  referral_code: string
  referral_link: string
  level1_count: number
  level2_count: number
  converted_count: number
  referrals: {
    id: string
    level: number
    status: string
    email: string
    created_at: string
  }[]
}

export interface Subscription {
  tier: Tier
  status: string
  current_period_end: string | null
}

export interface ExchangeKey {
  id: string
  exchange: string
  label: string
  created_at: string
}

export interface OrderOut {
  id: string
  symbol: string
  side: 'buy' | 'sell'
  quantity: number
  order_type: string
  estimated_price: number | null
  risk_status: string
  risk_reason: string
  status: string
  exchange: string
  exchange_order_id: string | null
  exchange_status: string | null
  executed_qty: number | null
  expires_at: string
  created_at: string
}

export interface OrderPreview {
  order_id: string
  symbol: string
  side: string
  quantity: number
  estimated_price: number | null
  risk_status: string
  risk_reason: string
  requires_confirmation: boolean
}

export interface CoinCandidate {
  id: string
  symbol: string
  name: string
  current_price: number
  market_cap: number
  market_cap_rank: number
  price_change_pct_24h: number
  volume_24h: number
  score: number
  score_breakdown: Record<string, number>
}

export interface WhaleSignal {
  id: string
  symbol: string
  name: string
  signal_type: string
  price_change_pct_24h: number
  volume_24h: number
  market_cap: number
  turnover_ratio: number
  anomaly_score: number
  estimated_price: number
  notes: string
  market_cap_rank: number
}

export interface Goal {
  id: string
  name: string
  description: string | null
  target_amount: number
  current_amount: number
  currency: string
  target_date: string | null
  is_completed: boolean
  progress_pct: number
  created_at: string
  updated_at: string
}

export interface AgentPolicy {
  id: string
  name: string
  symbols: string[]
  side: 'buy' | 'sell' | 'both'
  max_per_trade_usd: number
  max_daily_trades: number
  max_daily_loss_pct: number
  is_active: boolean
  mode: 'dry_run' | 'live'
  trigger_type: 'manual' | 'hourly' | 'daily'
  exchange_key_id: string | null
  created_at: string
  updated_at: string
}

export interface AgentRunEntry {
  ts: string
  level: 'info' | 'warn' | 'error'
  msg: string
}

export interface AgentRun {
  id: string
  policy_id: string
  mode: 'dry_run' | 'live'
  trades_attempted: number
  trades_executed: number
  total_pnl_usd: number
  status: 'running' | 'completed' | 'failed'
  log: AgentRunEntry[]
  started_at: string
  completed_at: string | null
}

export interface LLMKey {
  id: string
  provider: 'anthropic' | 'openai'
  label: string
  model_preference: string
  created_at: string
}

export interface AISignal {
  symbol: string
  action: 'watch' | 'buy_candidate' | 'sell_candidate' | 'neutral'
  rationale: string
  confidence: number
}

export interface AIAnalysis {
  provider: string
  model: string
  analysis: string
  signals: AISignal[]
  generated_at: string
}

export interface Payment {
  id: string
  user_id: string
  provider: string
  provider_payment_id: string | null
  amount_usd: number
  amount_native: number | null
  currency: string
  tier: string
  status: 'pending' | 'completed' | 'failed' | 'refunded'
  created_at: string
  completed_at: string | null
}

export interface LedgerEntry {
  id: string
  entry_number: number
  entry_date: string
  account_type: string
  debit_usd: number
  credit_usd: number
  currency: string
  description: string
  user_id: string | null
  payment_id: string | null
  provider: string
  provider_reference: string
  previous_hash: string
  entry_hash: string
  created_at: string
}

export interface PlanPrice {
  id: string
  tier: string
  monthly_usd: number
  yearly_usd: number | null
  stripe_monthly_price_id: string | null
  stripe_yearly_price_id: string | null
  updated_at: string
}

export interface WalletConfig {
  id: string
  provider: string
  is_enabled: boolean
  wallet_address: string | null
  label: string
  updated_at: string
}

export interface Notification {
  id: string
  user_id: string
  type: string
  title: string
  body: string
  is_read: boolean
  action_url: string | null
  created_at: string
}

export interface CryptoCheckoutResponse {
  payment_id: string
  provider: string
  wallet_address: string
  amount_usd: number
  amount_native: number
  currency: string
  tier: string
  note: string
}

export interface PaymentProvider {
  provider: string
  label: string
}
