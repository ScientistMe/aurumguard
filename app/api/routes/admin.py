"""
Admin API — riservata agli utenti con is_admin=True.

GET  /api/admin/stats          — statistiche aggregate della piattaforma
GET  /api/admin/users          — lista paginata di tutti gli utenti
PATCH /api/admin/users/{id}    — cambia tier / ban / promuovi ad admin
GET  /api/admin/orders         — tutti gli ordini (paginati)
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.core.database import get_db
from app.core.tiers import Tier, TIER_PRICES
from app.models.db import Goal, Order, Referral, Subscription, SubscriptionEvent, User
from app.schemas import AdminStats, AdminUserOut, AdminUserPatch, RevenueStats, SubscriptionEventOut

logger = logging.getLogger("aurumguard.admin")
router = APIRouter()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@router.get("/stats", response_model=AdminStats)
async def get_stats(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    now = _utcnow()
    today_start  = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start   = today_start - timedelta(days=7)
    month_start  = today_start - timedelta(days=30)

    # ── Users ────────────────────────────────────────────────────────
    total_users = await db.scalar(select(func.count()).select_from(User)) or 0
    new_today   = await db.scalar(select(func.count()).select_from(User).where(User.created_at >= today_start)) or 0
    new_week    = await db.scalar(select(func.count()).select_from(User).where(User.created_at >= week_start)) or 0
    new_month   = await db.scalar(select(func.count()).select_from(User).where(User.created_at >= month_start)) or 0

    tier_rows = await db.execute(
        select(Subscription.tier, func.count()).group_by(Subscription.tier)
    )
    by_tier = {row[0]: row[1] for row in tier_rows}

    active_users   = await db.scalar(select(func.count()).select_from(User).where(User.is_active == True)) or 0
    inactive_users = total_users - active_users

    # ── Orders ───────────────────────────────────────────────────────
    total_orders = await db.scalar(select(func.count()).select_from(Order)) or 0
    orders_today = await db.scalar(select(func.count()).select_from(Order).where(Order.created_at >= today_start)) or 0

    status_rows = await db.execute(
        select(Order.status, func.count()).group_by(Order.status)
    )
    by_status = {row[0]: row[1] for row in status_rows}

    # ── Referrals ────────────────────────────────────────────────────
    total_referrals = await db.scalar(select(func.count()).select_from(Referral)) or 0
    l1_count = await db.scalar(select(func.count()).select_from(Referral).where(Referral.level == 1)) or 0
    l2_count = await db.scalar(select(func.count()).select_from(Referral).where(Referral.level == 2)) or 0
    converted = await db.scalar(select(func.count()).select_from(Referral).where(Referral.status == "converted")) or 0

    # ── Goals ────────────────────────────────────────────────────────
    total_goals     = await db.scalar(select(func.count()).select_from(Goal)) or 0
    completed_goals = await db.scalar(select(func.count()).select_from(Goal).where(Goal.is_completed == True)) or 0

    return AdminStats(
        users={
            "total": total_users,
            "active": active_users,
            "inactive": inactive_users,
            "new_today": new_today,
            "new_week": new_week,
            "new_month": new_month,
            "by_tier": by_tier,
        },
        orders={
            "total": total_orders,
            "today": orders_today,
            "by_status": by_status,
        },
        referrals={
            "total": total_referrals,
            "level1": l1_count,
            "level2": l2_count,
            "converted": converted,
        },
        goals={
            "total": total_goals,
            "completed": completed_goals,
        },
    )


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(
    limit: int = Query(default=50, le=200),
    offset: int = Query(default=0, ge=0),
    search: str = Query(default=""),
    tier_filter: str = Query(default=""),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    q = select(User).order_by(User.created_at.desc()).limit(limit).offset(offset)
    if search:
        q = q.where(User.email.ilike(f"%{search}%"))
    result = await db.execute(q)
    users = result.scalars().all()

    # Carica le subscription in batch
    user_ids = [u.id for u in users]
    subs_result = await db.execute(select(Subscription).where(Subscription.user_id.in_(user_ids)))
    subs = {s.user_id: s for s in subs_result.scalars()}

    out = []
    for u in users:
        sub = subs.get(u.id)
        tier_val = sub.tier if sub else "free"
        if tier_filter and tier_val != tier_filter:
            continue
        out.append(AdminUserOut(
            id=u.id,
            email=u.email,
            risk_profile=u.risk_profile,
            is_active=u.is_active,
            is_admin=u.is_admin,
            referral_code=u.referral_code,
            referred_by_code=u.referred_by_code,
            created_at=u.created_at,
            tier=tier_val,
            subscription_status=sub.status if sub else "none",
        ))

    return out


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def patch_user(
    user_id: str,
    payload: AdminUserPatch,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Utente non trovato")
    if user.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Non puoi modificare te stesso")

    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.is_admin is not None:
        user.is_admin = payload.is_admin

    sub = await db.scalar(select(Subscription).where(Subscription.user_id == user.id))
    if payload.tier is not None:
        if payload.tier not in (t.value for t in Tier):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tier non valido")
        import uuid as _uuid
        old_tier = sub.tier if sub else "free"
        new_tier = payload.tier
        if sub:
            sub.tier = new_tier
        else:
            db.add(Subscription(id=str(_uuid.uuid4()), user_id=user.id, tier=new_tier, status="active"))
        if old_tier != new_tier and new_tier != "free":
            tier_obj = Tier(new_tier)
            event_type = "upgrade" if TIER_PRICES.get(Tier(new_tier), 0) > TIER_PRICES.get(Tier(old_tier), 0) else "downgrade"
            db.add(SubscriptionEvent(
                id=str(_uuid.uuid4()),
                user_id=user.id,
                event_type=event_type,
                from_tier=old_tier,
                to_tier=new_tier,
                amount=TIER_PRICES.get(tier_obj, 0.0),
                currency="usd",
            ))

    await db.commit()
    await db.refresh(user)

    return AdminUserOut(
        id=user.id,
        email=user.email,
        risk_profile=user.risk_profile,
        is_active=user.is_active,
        is_admin=user.is_admin,
        referral_code=user.referral_code,
        referred_by_code=user.referred_by_code,
        created_at=user.created_at,
        tier=sub.tier if sub else "free",
        subscription_status=sub.status if sub else "none",
    )


@router.get("/orders")
async def list_all_orders(
    limit: int = Query(default=50, le=200),
    offset: int = Query(default=0, ge=0),
    status_filter: str = Query(default=""),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    q = select(Order).order_by(Order.created_at.desc()).limit(limit).offset(offset)
    if status_filter:
        q = q.where(Order.status == status_filter)
    result = await db.execute(q)
    orders = result.scalars().all()

    # Aggiungi email utente
    user_ids = list({o.user_id for o in orders})
    users_result = await db.execute(select(User.id, User.email).where(User.id.in_(user_ids)))
    user_emails = {row[0]: row[1] for row in users_result}

    return [
        {
            "id": o.id,
            "user_email": user_emails.get(o.user_id, "—"),
            "symbol": o.symbol,
            "side": o.side,
            "quantity": o.quantity,
            "estimated_price": o.estimated_price,
            "risk_status": o.risk_status,
            "status": o.status,
            "exchange": o.exchange,
            "created_at": o.created_at.isoformat(),
        }
        for o in orders
    ]


@router.get("/revenue", response_model=RevenueStats)
async def get_revenue(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    now = _utcnow()
    month_start  = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    prev_month_start = (month_start - timedelta(days=1)).replace(day=1)

    # ── Paying users & MRR ───────────────────────────────────────────
    subs_result = await db.execute(
        select(Subscription.tier, func.count()).where(Subscription.status == "active").group_by(Subscription.tier)
    )
    tier_counts: dict[str, int] = {row[0]: row[1] for row in subs_result}

    mrr = sum(TIER_PRICES.get(Tier(t), 0.0) * cnt for t, cnt in tier_counts.items())
    paying_users = sum(cnt for t, cnt in tier_counts.items() if t != "free")
    arpu = mrr / max(paying_users, 1)

    by_tier = {
        t: {
            "count": tier_counts.get(t, 0),
            "mrr": round(TIER_PRICES.get(Tier(t), 0.0) * tier_counts.get(t, 0), 2),
        }
        for t in ("free", "pro", "premium")
    }

    # ── Total & monthly revenue ──────────────────────────────────────
    total_result = await db.scalar(
        select(func.sum(SubscriptionEvent.amount)).where(SubscriptionEvent.amount > 0)
    )
    total_revenue = float(total_result or 0.0)

    # Last 12 months buckets
    monthly: list[dict] = []
    for i in range(11, -1, -1):
        bucket_start = (now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
                        - timedelta(days=i * 30))
        bucket_start = bucket_start.replace(day=1)
        if i > 0:
            bucket_end = (now.replace(day=1) - timedelta(days=(i - 1) * 30)).replace(day=1)
        else:
            bucket_end = now

        rev = await db.scalar(
            select(func.sum(SubscriptionEvent.amount)).where(
                SubscriptionEvent.created_at >= bucket_start,
                SubscriptionEvent.created_at < bucket_end,
                SubscriptionEvent.amount > 0,
            )
        )
        new_subs = await db.scalar(
            select(func.count()).select_from(SubscriptionEvent).where(
                SubscriptionEvent.created_at >= bucket_start,
                SubscriptionEvent.created_at < bucket_end,
                SubscriptionEvent.event_type == "new_subscription",
            )
        )
        upgrades = await db.scalar(
            select(func.count()).select_from(SubscriptionEvent).where(
                SubscriptionEvent.created_at >= bucket_start,
                SubscriptionEvent.created_at < bucket_end,
                SubscriptionEvent.event_type == "upgrade",
            )
        )
        monthly.append({
            "month": bucket_start.strftime("%Y-%m"),
            "label": bucket_start.strftime("%b %y"),
            "revenue": round(float(rev or 0.0), 2),
            "new_subscriptions": int(new_subs or 0),
            "upgrades": int(upgrades or 0),
        })

    # ── Growth metrics ───────────────────────────────────────────────
    rev_this_month = await db.scalar(
        select(func.sum(SubscriptionEvent.amount)).where(
            SubscriptionEvent.created_at >= month_start,
            SubscriptionEvent.amount > 0,
        )
    ) or 0.0
    rev_prev_month = await db.scalar(
        select(func.sum(SubscriptionEvent.amount)).where(
            SubscriptionEvent.created_at >= prev_month_start,
            SubscriptionEvent.created_at < month_start,
            SubscriptionEvent.amount > 0,
        )
    ) or 0.0
    mom_growth = (
        round((float(rev_this_month) - float(rev_prev_month)) / float(rev_prev_month) * 100, 1)
        if rev_prev_month > 0 else 0.0
    )
    new_this_month = await db.scalar(
        select(func.count()).select_from(SubscriptionEvent).where(
            SubscriptionEvent.created_at >= month_start,
            SubscriptionEvent.event_type == "new_subscription",
        )
    ) or 0
    churned = await db.scalar(
        select(func.count()).select_from(SubscriptionEvent).where(
            SubscriptionEvent.created_at >= month_start,
            SubscriptionEvent.event_type == "cancel",
        )
    ) or 0

    # ── Recent events ────────────────────────────────────────────────
    events_result = await db.execute(
        select(SubscriptionEvent).order_by(SubscriptionEvent.created_at.desc()).limit(20)
    )
    events = events_result.scalars().all()
    user_ids = list({e.user_id for e in events})
    users_res = await db.execute(select(User.id, User.email).where(User.id.in_(user_ids)))
    email_map = {row[0]: row[1] for row in users_res}

    recent_events = [
        SubscriptionEventOut(
            id=e.id,
            user_id=e.user_id,
            user_email=email_map.get(e.user_id, "—"),
            event_type=e.event_type,
            from_tier=e.from_tier,
            to_tier=e.to_tier,
            amount=e.amount,
            currency=e.currency,
            created_at=e.created_at,
        )
        for e in events
    ]

    return RevenueStats(
        mrr=round(mrr, 2),
        arr=round(mrr * 12, 2),
        total_revenue=round(total_revenue, 2),
        arpu=round(arpu, 2),
        paying_users=paying_users,
        by_tier=by_tier,
        monthly=monthly,
        recent_events=recent_events,
        growth={
            "mom_growth_pct": mom_growth,
            "new_this_month": int(new_this_month),
            "churned_this_month": int(churned),
            "revenue_this_month": round(float(rev_this_month), 2),
            "revenue_prev_month": round(float(rev_prev_month), 2),
        },
    )
