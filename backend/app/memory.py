"""Opt-in memory stores topic labels, never transcripts or names."""

from datetime import datetime, timedelta, timezone
from typing import Literal
import re, asyncio
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, func, delete, and_, update
from sqlalchemy.dialects.postgresql import insert
from .db import preferences as p, engine
from . import dialogue


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    language: Literal["Automatic", "Telugu", "English", "Hindi"] = "Automatic"
    tone: Literal["Automatic", "Professional", "Casual"] = "Automatic"
    days: Literal[0, 1, 7, 30] = 0
    remember_topics: bool = False


def scope(user):
    return and_(p.c.org == user.org, p.c.uid == user.uid)


async def load(db, user):
    row = (
        await db.execute(select(p).where(scope(user), p.c.expires > func.now()))
    ).first()
    return (
        dict(**row.options, expires=row.expires)
        if row
        else dict(**Preferences().model_dump(), topics=[], expires=None)
    )


async def save(db, user, data):
    if not data.days:
        await db.execute(delete(p).where(scope(user)))
    else:
        current = await load(db, user)
        values = dict(
            options=dict(
                **data.model_dump(),
                topics=current["topics"] if data.remember_topics else []
            ),
            expires=datetime.now(timezone.utc) + timedelta(days=data.days),
        )
        await db.execute(
            insert(p)
            .values(org=user.org, uid=user.uid, **values)
            .on_conflict_do_update(index_elements=["org", "uid"], set_=values)
        )
    return await load(db, user)


topics = {
    "websites": dialogue.WEBSITE,
    "deliveries": re.compile("delivery|deliveries|డెలివరీ|डिलीवरी", re.I),
    "payments": re.compile("payment|పేమెంట్|भुगतान", re.I),
    "orders": re.compile("orders?|ఆర్డర్|ऑर्डर", re.I),
}


def labels(text):
    return [name for name, pattern in topics.items() if pattern.search(text)]


async def apply(db, user, turn):
    pref = await load(db, user)
    if not pref["days"]:
        return
    if not turn.history and pref["language"] != "Automatic":
        turn.language = pref["language"]
    if pref["tone"] != "Automatic":
        turn._hints = "Preferred tone: " + pref["tone"]
    if not pref["remember_topics"]:
        return
    tags = labels(turn.text)
    if pref["topics"] and (
        set(tags) & set(pref["topics"])
        or re.search(r"previous|last time|earlier|ముందు|पिछली", turn.text, re.I)
    ):
        turn._hints += " Earlier topics only, not commitments: " + ", ".join(
            pref["topics"]
        )
    if tags:
        until = pref.pop("expires")
        pref["topics"] = list(dict.fromkeys(tags + pref["topics"]))[:3]
        await db.execute(
            update(p)
            .where(scope(user), p.c.expires == until, p.c.expires > func.now())
            .values(options=pref)
        )


def select_context(history, text):
    """Keep recent turns plus last relevant corrections, bounded for local context."""
    if len(history) <= 6:
        return history
    keywords = set(labels(text))
    earlier = [
        m
        for m in history[:-4]
        if m.role == "user"
        and (
            dialogue.NAME.fullmatch(m.content)
            or keywords.intersection(labels(m.content))
            or re.search(r"actually|correction|सुधार|కాదు", m.content, re.I)
        )
    ]
    return earlier[-2:] + history[-4:]


async def sweep():
    while True:
        await asyncio.sleep(600)
        try:
            async with engine.begin() as db:
                await db.execute(delete(p).where(p.c.expires <= func.now()))
        except Exception:
            # Reads enforce expiry independently while the database recovers.
            continue
