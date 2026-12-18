"""Tenant-scoped, aggregated simulation reports. No phone numbers or transcript text leave this module."""

import re
from datetime import date, datetime, timedelta
from collections import Counter
from decimal import Decimal
from sqlalchemy import select, func
from fastapi import HTTPException
from .db import calls, leads, appointments, usage
from .carrier import outcome
from .billing import now, minutes, IST


def sentiment(call):
    text = " ".join(x["text"] for x in call.transcript if x["by"] == "Caller")
    if not text:
        return "Unknown"
    if call.reason == "Opted out" or re.search(
        r"not interested|unhappy|frustrated|angry|complaint|नहीं चाहिए|వద్దు",
        text,
        re.I,
    ):
        return "Negative"
    if re.search(r"thank|interested|great|excellent|धन्यवाद|ధన్యవాదాలు", text, re.I):
        return "Positive"
    return "Neutral"


def group(name):
    return dict(name=name, calls=0, connected=0, minutes=Decimal(0), cost=Decimal(0))


async def report(
    db,
    org,
    start: date | None,
    end: date | None,
    agent: int | None,
    campaign: int | None,
    language: str | None,
):
    at = now()
    end = end or at.date()
    start = start or end - timedelta(days=6)
    days = (end - start).days + 1
    if not 1 <= days <= 366 or end > at.date():
        raise HTTPException(422, "Choose 1–366 days ending no later than today in IST")
    begin = datetime.combine(start, datetime.min.time(), tzinfo=IST)
    finish = begin + timedelta(days=days)
    daily = {
        (start + timedelta(days=i)).isoformat(): group(
            (start + timedelta(days=i)).isoformat()
        )
        for i in range(days)
    }
    costs = (
        select(usage.c.call_id, func.sum(usage.c.cost).label("cost"))
        .where(usage.c.org == org)
        .group_by(usage.c.call_id)
        .subquery()
    )
    q = (
        select(calls, costs.c.cost, leads.c.qualification)
        .outerjoin(costs, calls.c.id == costs.c.call_id)
        .outerjoin(leads, (calls.c.lead_id == leads.c.id) & (leads.c.org == org))
        .where(calls.c.org == org, calls.c.created >= begin, calls.c.created < finish)
    )
    if agent:
        q = q.where(calls.c.agent_id == agent)
    if campaign:
        q = q.where(calls.c.campaign_id == campaign)
    if language:
        q = q.where(calls.c.language == language)
    total = group("Total")
    agents = {}
    campaigns = {}
    languages = Counter()
    feelings = Counter()
    heat = [[0] * 24 for _ in range(7)]
    customer_ids = set()
    qualified = set()
    converted = set()
    statuses = Counter()
    live = unpriced = 0
    for row in await db.execute(q):
        stamp = row.created.astimezone(IST)
        heat[stamp.weekday()][stamp.hour] += 1
        languages[row.language] += 1
        feelings[sentiment(row)] += 1
        connected = bool(row.transcript)
        if not row.ended:
            live += 1
        statuses[outcome(row)] += 1
        if connected and row.minute_rate is None:
            unpriced += 1
        if row.lead_id and connected and row.qualification:
            customer_ids.add(row.lead_id)
            if row.qualification in ("Qualified", "Converted"):
                qualified.add(row.lead_id)
            if row.qualification == "Converted":
                converted.add(row.lead_id)
        duration = minutes(row, at)
        for item in (
            total,
            daily[stamp.date().isoformat()],
            agents.setdefault(row.agent_id, group(row.agent)),
            campaigns.setdefault(row.campaign_id, group(row.campaign or "Individual")),
        ):
            item["calls"] += 1
            item["connected"] += int(connected)
            item["minutes"] += duration
            item["cost"] += duration * (row.minute_rate or 0) + (row.cost or 0)
    meetings = (
        select(func.count())
        .select_from(appointments)
        .where(
            appointments.c.org == org,
            appointments.c.created >= begin,
            appointments.c.created < finish,
            appointments.c.status == "Scheduled",
        )
    )
    if agent or campaign or language:
        meetings = meetings.where(
            appointments.c.call_id.in_(q.with_only_columns(calls.c.id))
        )
    total.update(
        unanswered=statuses["No Answer"],
        cancelled=statuses["Cancelled"],
        failed=statuses["Failed"],
        live=live,
        unpriced=unpriced,
        qualified=len(qualified),
        converted=len(converted),
        customers=len(customer_ids),
        meetings=await db.scalar(meetings),
    )
    return dict(
        statuses=statuses,
        total=total,
        daily=list(daily.values()),
        agents=list(agents.values()),
        campaigns=list(campaigns.values()),
        heat=heat,
        languages=languages,
        sentiment=feelings,
    )
