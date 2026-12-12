import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Target, Plus, Trash2, CheckCircle2, Edit3, X, Check,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getGoals, createGoal, updateGoal, deleteGoal } from '../api/client'
import { Layout, PageHeader } from '../components/Layout'
import type { Goal } from '../types'
import clsx from 'clsx'

const fmt = (n: number, digits = 2) =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

const CURRENCIES = ['usd', 'eur', 'btc', 'eth']

const ProgressRing = ({
  pct,
  size = 80,
  stroke = 6,
  completed,
}: {
  pct: number; size?: number; stroke?: number; completed?: boolean
}) => {
  const r = (size - stroke * 2) / 2
  const c = 2 * Math.PI * r
  const offset = c - (Math.min(pct, 100) / 100) * c
  const cx = size / 2

  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle
        cx={cx} cy={cx} r={r}
        fill="none"
        stroke={completed ? '#10b981' : '#f59e0b'}
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="ring-progress"
        style={{ filter: `drop-shadow(0 0 ${stroke}px ${completed ? 'rgba(16,185,129,0.5)' : 'rgba(245,158,11,0.4)'})` }}
      />
    </svg>
  )
}

const GoalCard = ({
  goal,
  onEdit,
  onDelete,
  onToggleComplete,
}: {
  goal: Goal
  onEdit: (g: Goal) => void
  onDelete: (id: string) => void
  onToggleComplete: (id: string, completed: boolean) => void
}) => {
  const daysLeft = goal.target_date
    ? Math.ceil((new Date(goal.target_date).getTime() - Date.now()) / 86400000)
    : null

  return (
    <div className={clsx(
      'glass rounded-2xl p-5 flex flex-col gap-4 ticker-in',
      goal.is_completed && 'opacity-75',
    )}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-200 truncate">{goal.name}</p>
          {goal.description && <p className="text-xs text-slate-500 mt-0.5 truncate">{goal.description}</p>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onToggleComplete(goal.id, !goal.is_completed)}
            className={clsx(
              'p-1.5 rounded-lg transition-all duration-200',
              goal.is_completed ? 'text-cyber-green hover:text-slate-400' : 'text-slate-600 hover:text-cyber-green',
            )}
            title={goal.is_completed ? 'Mark incomplete' : 'Mark complete'}
          >
            <CheckCircle2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => onEdit(goal)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-gold-400 transition-colors"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => onDelete(goal.id)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-cyber-red transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress ring + numbers */}
      <div className="flex items-center gap-5">
        <div className="relative shrink-0">
          <ProgressRing pct={goal.progress_pct} completed={goal.is_completed} />
          <div className="absolute inset-0 flex items-center justify-center" style={{ transform: 'rotate(90deg) translateZ(0)' }}>
            <div style={{ transform: 'rotate(-90deg)' }} className="text-center">
              <p className="text-base font-bold text-gold-400 font-mono leading-none">
                {Math.round(goal.progress_pct)}%
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">Current</span>
            <span className="font-mono text-slate-200">{fmt(goal.current_amount)} {goal.currency.toUpperCase()}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">Target</span>
            <span className="font-mono text-gold-400">{fmt(goal.target_amount)} {goal.currency.toUpperCase()}</span>
          </div>
          {daysLeft !== null && (
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Deadline</span>
              <span className={clsx('font-mono', daysLeft < 0 ? 'text-cyber-red' : daysLeft < 30 ? 'text-gold-400' : 'text-slate-400')}>
                {daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
        <div
          className="h-full rounded-full score-bar-fill"
          style={{
            width: `${goal.progress_pct}%`,
            background: goal.is_completed
              ? 'linear-gradient(90deg, #059669, #10b981)'
              : 'linear-gradient(90deg, #d97706, #f59e0b, #fcd34d)',
            boxShadow: `0 0 8px ${goal.is_completed ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.3)'}`,
          }}
        />
      </div>
    </div>
  )
}

interface GoalForm {
  name: string
  description: string
  target_amount: string
  current_amount: string
  currency: string
  target_date: string
}

const EMPTY_FORM: GoalForm = {
  name: '', description: '', target_amount: '', current_amount: '0', currency: 'usd', target_date: '',
}

const GoalModal = ({
  initial,
  onSave,
  onClose,
}: {
  initial?: Partial<GoalForm>
  onSave: (f: GoalForm) => Promise<void>
  onClose: () => void
}) => {
  const [form, setForm] = useState<GoalForm>({ ...EMPTY_FORM, ...initial })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const field = (k: keyof GoalForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await onSave(form)
      onClose()
    } catch (err: any) {
      setError(err.response?.data?.detail ?? 'Failed to save goal')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="absolute inset-0 bg-space-950/80 backdrop-blur-sm" />
      <div className="relative w-full max-w-md glass-static rounded-2xl p-6 space-y-4" style={{ boxShadow: '0 0 60px rgba(0,0,0,0.8)' }}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">{initial?.name ? 'Edit Goal' : 'New Goal'}</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label-xs block mb-1.5">Name *</label>
            <input value={form.name} onChange={field('name')} required className="input-dark" placeholder="e.g. Buy 1 BTC" />
          </div>
          <div>
            <label className="label-xs block mb-1.5">Description</label>
            <textarea value={form.description} onChange={field('description')} className="input-dark h-16 resize-none" placeholder="Optional notes…" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-xs block mb-1.5">Target Amount *</label>
              <input type="number" value={form.target_amount} onChange={field('target_amount')} required min="0" step="any" className="input-dark font-mono" placeholder="100000" />
            </div>
            <div>
              <label className="label-xs block mb-1.5">Current Amount</label>
              <input type="number" value={form.current_amount} onChange={field('current_amount')} min="0" step="any" className="input-dark font-mono" placeholder="0" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-xs block mb-1.5">Currency</label>
              <select value={form.currency} onChange={field('currency')} className="input-dark">
                {CURRENCIES.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
              </select>
            </div>
            <div>
              <label className="label-xs block mb-1.5">Target Date</label>
              <input type="date" value={form.target_date} onChange={field('target_date')} className="input-dark" />
            </div>
          </div>

          {error && <p className="text-xs text-cyber-red bg-cyber-red/10 border border-cyber-red/20 rounded-lg px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-ghost justify-center">Cancel</button>
            <button type="submit" disabled={loading} className="btn-gold justify-center">
              {loading
                ? <span className="w-4 h-4 border-2 border-space-950/30 border-t-space-950 rounded-full animate-spin" />
                : <><Check className="w-4 h-4" /> Save</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export const Goals = () => {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const { data: goals = [], isLoading } = useQuery({ queryKey: ['goals'], queryFn: getGoals })

  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; goal?: Goal } | null>(null)

  const createMut = useMutation({
    mutationFn: (f: GoalForm) => createGoal({
      name: f.name,
      description: f.description || undefined,
      target_amount: parseFloat(f.target_amount),
      current_amount: parseFloat(f.current_amount) || 0,
      currency: f.currency,
      target_date: f.target_date || undefined,
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, f }: { id: string; f: GoalForm }) => updateGoal(id, {
      name: f.name,
      description: f.description || undefined,
      target_amount: parseFloat(f.target_amount),
      current_amount: parseFloat(f.current_amount) || 0,
      currency: f.currency,
      target_date: f.target_date || undefined,
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  })

  const deleteMut = useMutation({
    mutationFn: deleteGoal,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  })

  const toggleComplete = async (id: string, is_completed: boolean) => {
    await updateGoal(id, { is_completed })
    qc.invalidateQueries({ queryKey: ['goals'] })
  }

  const activeGoals    = goals.filter(g => !g.is_completed)
  const completedGoals = goals.filter(g => g.is_completed)

  return (
    <Layout>
      <PageHeader
        title={t('goals.title')}
        subtitle={`${activeGoals.length} ${t('goals.active').toLowerCase()} · ${completedGoals.length} ${t('goals.completed').toLowerCase()}`}
        action={
          <button onClick={() => setModal({ mode: 'create' })} className="btn-gold">
            <Plus className="w-4 h-4" /> {t('goals.newGoal')}
          </button>
        }
      />

      <div className="px-8 pb-8 page-enter">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-2 border-gold-500/20 border-t-gold-500 rounded-full animate-spin" />
          </div>
        ) : goals.length === 0 ? (
          <div className="py-20 text-center">
            <Target className="w-12 h-12 text-slate-700 mx-auto mb-4" strokeWidth={1} />
            <p className="text-slate-400 font-semibold">No goals yet</p>
            <p className="text-sm text-slate-600 mt-1 mb-6">Set a financial target and track your progress</p>
            <button onClick={() => setModal({ mode: 'create' })} className="btn-gold mx-auto">
              <Plus className="w-4 h-4" /> Create First Goal
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {activeGoals.length > 0 && (
              <div>
                <p className="label-xs mb-3">Active</p>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {activeGoals.map(g => (
                    <GoalCard
                      key={g.id}
                      goal={g}
                      onEdit={goal => setModal({ mode: 'edit', goal })}
                      onDelete={id => deleteMut.mutate(id)}
                      onToggleComplete={toggleComplete}
                    />
                  ))}
                </div>
              </div>
            )}

            {completedGoals.length > 0 && (
              <div>
                <p className="label-xs mb-3">Completed</p>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {completedGoals.map(g => (
                    <GoalCard
                      key={g.id}
                      goal={g}
                      onEdit={goal => setModal({ mode: 'edit', goal })}
                      onDelete={id => deleteMut.mutate(id)}
                      onToggleComplete={toggleComplete}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {modal && (
        <GoalModal
          initial={modal.goal ? {
            name: modal.goal.name,
            description: modal.goal.description ?? '',
            target_amount: String(modal.goal.target_amount),
            current_amount: String(modal.goal.current_amount),
            currency: modal.goal.currency,
            target_date: modal.goal.target_date?.split('T')[0] ?? '',
          } : undefined}
          onSave={async f => {
            if (modal.mode === 'create') await createMut.mutateAsync(f)
            else if (modal.goal) await updateMut.mutateAsync({ id: modal.goal.id, f })
          }}
          onClose={() => setModal(null)}
        />
      )}
    </Layout>
  )
}
