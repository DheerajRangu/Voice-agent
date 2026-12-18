"""INR scenario pricing. This module cannot charge a customer."""

import math
from decimal import Decimal
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert
from .carrier import finish_expression
from .db import (
    subscriptions as plans,
    usage as events,
    calls,
    campaigns,
    organizations,
    engine,
    versions,
    chunks,
)

IST = timezone(timedelta(hours=5, minutes=30))
Amount = Annotated[Decimal, Field(ge=0, le=10000000, decimal_places=6)]


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    plan: Literal["Local", "Team", "Business"] = "Local"
    daily: Amount | None = None
    monthly: Amount | None = None
    minutes: Amount = Decimal(0)
    recognition: Amount = Decimal(0)
    synthesis: Amount = Decimal(0)
    input_tokens: Amount = Decimal(0)
    output_tokens: Amount = Decimal(0)
    embeddings: Amount = Decimal(0)
    messages: Amount = Decimal(0)
    storage: Amount = Decimal(0)
    infrastructure: Amount = Decimal(0)
    expected_minutes: Decimal = Field(
        default=Decimal(2), ge=Decimal("0.1"), le=15, decimal_places=2
    )
    fee: Amount = Decimal(0)


def now():
    return datetime.now(IST)


def decimal(value):
    return Decimal(str(value))


def price(settings):
    return settings.expected_minutes * settings.minutes


def budget(details, strict=False):
    raw = details.get("Budget")
    if raw is None:
        return None
    if not raw.isascii() or not raw.isdigit() or len(raw) > 9:
        if strict:
            raise ValueError("Invalid campaign budget")
        return Decimal(0)  # Block legacy malformed budgets until corrected.
    return Decimal(raw)


async def settings(db, org):
    raw = await db.scalar(select(plans.c.settings).where(plans.c.org == org))
    return Settings.model_validate(raw or {})


async def lock(db, org):
    await db.execute(
        select(organizations.c.id).where(organizations.c.id == org).with_for_update()
    )


async def configure(db, org, data):
    await lock(db, org)
    values = dict(plan=data.plan, settings=data.model_dump(mode="json"), updated=now())
    await db.execute(
        insert(plans)
        .values(org=org, **values)
        .on_conflict_do_update(index_elements=[plans.c.org], set_=values)
    )
    await enforce(db, org, data)


async def record(db, org, call_id=None, **amounts):
    cfg = await settings(db, org)
    rows = []
    for metric, qty in amounts.items():
        if not qty:
            continue
        units = decimal(qty).quantize(Decimal("0.000001"))
        rate = getattr(cfg, metric)
        rows.append(
            dict(
                org=org,
                call_id=call_id,
                metric=metric,
                units=units,
                rate=rate,
                cost=units * rate,
            )
        )
    if rows:
        await db.execute(events.insert(), rows)
        if any(row["cost"] for row in rows):
            await enforce(db, org, cfg)


async def meter(org, call_id=None, **amounts):
    async with engine.begin() as db:
        await record(db, org, call_id, **amounts)


class MeteredModel:
    """Early-stopped streams have no final provider usage. Approximate text tokens."""

    def __init__(self, model, org, call_id=None):
        self.model = model
        self.org = org
        self.call_id = call_id

    async def stream(self, messages):
        from contextlib import aclosing

        size = 0
        try:
            async with aclosing(self.model.stream(messages)) as stream:
                async for token in stream:
                    size += len(token)
                    yield token
        finally:
            if size:
                await meter(
                    self.org,
                    self.call_id,
                    input_tokens=math.ceil(
                        sum(len(m["content"]) for m in messages) / 4
                    ),
                    output_tokens=math.ceil(size / 4),
                )


def minutes(call, at):
    if not call.transcript:
        return Decimal(0)
    connected = datetime.fromisoformat(call.transcript[0]["at"])
    stop = min(call.ended or at, call.created + timedelta(minutes=15))
    return max(Decimal(0), decimal((stop - connected).total_seconds()) / 60)


async def totals(db, org):
    at = now()
    today = at.replace(hour=0, minute=0, second=0, microsecond=0)
    first = today.replace(day=1)
    day = month = Decimal(0)
    per = {}
    active = 0
    # Costs are attributed to the call start date, including late usage events.
    costs = (
        select(events.c.call_id, func.sum(events.c.cost).label("cost"))
        .where(events.c.org == org, events.c.call_id.is_not(None))
        .group_by(events.c.call_id)
        .subquery()
    )
    q = (
        select(
            calls.c.created,
            calls.c.ended,
            calls.c.transcript,
            calls.c.minute_rate,
            calls.c.campaign_id,
            costs.c.cost,
        )
        .outerjoin(costs, costs.c.call_id == calls.c.id)
        .where(calls.c.org == org)
    )
    for row in await db.execute(q):
        cost = minutes(row, at) * (row.minute_rate or 0) + (row.cost or 0)
        if row.created >= first:
            month += cost
        if row.created >= today:
            day += cost
        if row.campaign_id:
            per[row.campaign_id] = per.get(row.campaign_id, 0) + cost
            if not row.ended:
                active += 1
    for row in await db.execute(
        select(events.c.created, events.c.cost).where(
            events.c.org == org, events.c.call_id.is_(None), events.c.created >= first
        )
    ):
        month += row.cost
        if row.created >= today:
            day += row.cost
    return day, month, per, active


async def enforce(db, org, cfg=None, launch=None):
    cfg = cfg or await settings(db, org)
    q = select(campaigns).where(
        campaigns.c.org == org, campaigns.c.status.in_(["Active", "Scheduled"])
    )
    targets = (await db.execute(q)).all()
    if not targets:
        return None
    day, month, per, active = await totals(db, org)
    blocked = None
    for camp in targets:
        entering = camp.id == launch
        provision = price(cfg) * (active + 1) if entering else 0
        reason = None
        for label, total, limit, extra in [
            ("Daily", day, cfg.daily, provision),
            ("Monthly", month, cfg.monthly, provision),
            (
                "Campaign",
                per.get(camp.id, 0),
                budget(camp.details),
                price(cfg) if entering else 0,
            ),
        ]:
            if limit is not None and (total >= limit or total + extra > limit):
                reason = f"{label} simulation limit reached or insufficient for another sample"
                break
        if reason:
            if entering:
                blocked = reason
            await db.execute(
                campaigns.update()
                .where(
                    campaigns.c.org == org,
                    campaigns.c.id == camp.id,
                    campaigns.c.status.in_(["Scheduled", "Active"]),
                )
                .values(status="Paused")
            )
            await db.execute(
                calls.update()
                .where(
                    calls.c.org == org,
                    calls.c.campaign_id == camp.id,
                    calls.c.ended.is_(None),
                )
                .values(
                    ended=now(),
                    status=finish_expression(calls),
                    reason=reason,
                    revision=calls.c.revision + 1,
                )
            )
    return blocked


async def overview(db, org):
    cfg = await settings(db, org)
    day, month, per, _ = await totals(db, org)
    start = now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    usage = {
        m: dict(units=0, cost=0)
        for m in (
            "minutes",
            "recognition",
            "synthesis",
            "input_tokens",
            "output_tokens",
            "embeddings",
            "messages",
        )
    }
    for row in await db.execute(
        select(
            events.c.metric,
            func.sum(events.c.units).label("units"),
            func.sum(events.c.cost).label("cost"),
        )
        .outerjoin(calls, (events.c.call_id == calls.c.id) & (calls.c.org == org))
        .where(
            events.c.org == org,
            func.coalesce(calls.c.created, events.c.created) >= start,
        )
        .group_by(events.c.metric)
    ):
        usage[row.metric] = dict(units=row.units, cost=row.cost)
    at = now()
    for row in await db.execute(
        select(calls).where(calls.c.org == org, calls.c.created >= start)
    ):
        n = minutes(row, at)
        usage["minutes"]["units"] += n
        usage["minutes"]["cost"] += n * (row.minute_rate or 0)
    size = 0
    for table in (versions, chunks, calls):
        size += (
            await db.scalar(
                select(func.sum(func.pg_column_size(table.table_valued()))).where(
                    table.c.org == org
                )
            )
            or 0
        )
    storage = decimal(size) / 1000000
    fixed = cfg.fee + cfg.infrastructure + storage * cfg.storage
    groups = [
        dict(
            id=r.id,
            name=r.name,
            status=r.status,
            spent=per.get(r.id, 0),
            limit=budget(r.details),
        )
        for r in await db.execute(
            select(campaigns)
            .where(campaigns.c.org == org)
            .order_by(campaigns.c.id.desc())
        )
    ]
    return dict(
        settings=cfg.model_dump(mode="json"),
        usage=usage,
        day=day,
        month=month,
        storageMB=storage,
        fixed=fixed,
        campaigns=groups,
        estimate=price(cfg),
    )
