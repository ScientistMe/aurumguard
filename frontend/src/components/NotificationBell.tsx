import { useState, useRef, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, CheckCheck, ExternalLink, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import clsx from 'clsx'
import { useNavigate } from 'react-router-dom'
import {
  getNotifications, getUnreadCount,
  markNotificationRead, markAllNotificationsRead,
} from '../api/client'
import type { Notification } from '../types'

const TYPE_COLORS: Record<string, string> = {
  subscription_activated: 'text-cyber-green',
  payment_failed:         'text-cyber-red',
  renewal_reminder:       'text-gold-400',
  btc_pending:            'text-orange-400',
  subscription_canceled:  'text-cyber-red',
  upgrade:                'text-blue-400',
}

export const NotificationBell = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const { data: count = 0 } = useQuery<number>({
    queryKey: ['notif-count'],
    queryFn: getUnreadCount,
    refetchInterval: 30_000,
  })

  const { data: notifications = [] } = useQuery<Notification[]>({
    queryKey: ['notifications'],
    queryFn: getNotifications,
    enabled: open,
  })

  const markRead = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['notif-count'] })
    },
  })

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['notif-count'] })
    },
  })

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleClick = (n: Notification) => {
    if (!n.is_read) markRead.mutate(n.id)
    if (n.action_url) {
      navigate(n.action_url)
      setOpen(false)
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="relative p-2 text-slate-400 hover:text-slate-200 transition-colors"
        aria-label="Notifiche"
      >
        <Bell className="w-5 h-5" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-cyber-red text-white text-[9px] font-bold rounded-full flex items-center justify-center">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-80 glass rounded-2xl border border-gold-500/15 shadow-2xl z-50 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <p className="text-sm font-semibold text-slate-200">{t('notifications.title')}</p>
            <div className="flex items-center gap-2">
              {count > 0 && (
                <button
                  onClick={() => markAll.mutate()}
                  className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  {t('notifications.markAllRead')}
                </button>
              )}
              <button onClick={() => setOpen(false)} className="text-slate-600 hover:text-slate-400 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="py-10 text-center text-slate-600 text-sm">
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
                {t('notifications.noNotifications')}
              </div>
            ) : (
              notifications.map(n => (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className={clsx(
                    'w-full text-left px-4 py-3 border-b border-white/5 hover:bg-white/3 transition-colors',
                    !n.is_read && 'bg-white/3',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className={clsx('w-1.5 h-1.5 rounded-full mt-1.5 shrink-0', {
                      'bg-current': !n.is_read,
                      'bg-transparent': n.is_read,
                      [TYPE_COLORS[n.type] ?? 'text-slate-400']: true,
                    })} />
                    <div className="flex-1 min-w-0">
                      <p className={clsx('text-xs font-semibold', TYPE_COLORS[n.type] ?? 'text-slate-300')}>
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{n.body}</p>
                      <p className="text-[10px] text-slate-700 mt-1">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                    {n.action_url && <ExternalLink className="w-3 h-3 text-slate-700 shrink-0 mt-0.5" />}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
