"""Workspace calendar and internal review queue. No external transport."""

import re
from datetime import datetime, timedelta, timezone
from typing import Literal
from fastapi import HTTPException
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    AwareDatetime,
    HttpUrl,
    TypeAdapter,
    field_validator,
)
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.dialects.postgresql import insert
from .dialogue import DECLINE
from .db import (
    appointments as meetings,
    follow_ups as tasks,
    users,
    members,
    leads,
    suppressed,
)
from hashlib import sha256

IST = timezone(timedelta(hours=5, minutes=30))


def now():
    return datetime.now(IST)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Customer(Input):
    qualification: Literal[
        "New", "Interested", "Qualified", "Not interested", "Converted"
    ]
    preferred_channel: Literal["Phone", "Email", "WhatsApp"]


class Assignment(Input):
    lead_id: int
    employee: int
    title: str = Field(min_length=1, max_length=120)


class Appointment(Assignment):
    starts: AwareDatetime
    minutes: int = Field(ge=5, le=480)
    reminder: int = Field(ge=0, le=10080)
    link: str = Field(default="", max_length=500)
    revision: int = Field(default=0, ge=0)

    @field_validator("link")
    @classmethod
    def valid_link(cls, value):
        if not value:
            return ""
        url = TypeAdapter(HttpUrl).validate_python(value)
        if url.scheme != "https" or url.username or url.password:
            raise ValueError("Use an HTTPS meeting link without credentials")
        return str(url)


class FollowUp(Assignment):
    due: AwareDatetime
    channel: Literal["Phone", "Email", "WhatsApp"]
    message: str = Field(min_length=1, max_length=1000)


class Decision(Input):
    action: Literal["Approve", "Complete", "Cancel"]


async def eligible(db, org, lead_id, employee):
    item = (
        await db.execute(
            select(leads)
            .where(leads.c.org == org, leads.c.id == lead_id)
            .with_for_update()
        )
    ).first()
    if not item:
        raise HTTPException(404, "Lead unavailable")
    if item.opted_out or await db.scalar(
        select(suppressed.c.org).where(
            suppressed.c.org == org,
            suppressed.c.fingerprint
            == sha256(f"{org}:{item.phone}".encode()).hexdigest(),
        )
    ):
        raise HTTPException(409, "Opt-out blocks new activity")
    if not await db.scalar(
        select(members.c.uid).where(
            members.c.org == org, members.c.uid == employee, members.c.role != "Viewer"
        )
    ):
        raise HTTPException(422, "Select an active workspace employee")
    return item


async def board(db, org):
    async def rows(q):
        return (await db.execute(q)).mappings().all()

    return dict(
        employees=await rows(
            select(users.c.id, users.c.name)
            .join(members)
            .where(members.c.org == org, members.c.role != "Viewer")
        ),
        customers=await rows(
            select(
                leads.c.id,
                leads.c.name,
                func.right(leads.c.phone, 4).label("suffix"),
                leads.c.qualification,
                leads.c.preferred_channel,
                leads.c.opted_out,
            )
            .where(leads.c.org == org)
            .order_by(leads.c.name)
        ),
        meetings=await rows(
            select(meetings).where(meetings.c.org == org).order_by(meetings.c.starts)
        ),
        tasks=await rows(select(tasks).where(tasks.c.org == org).order_by(tasks.c.due)),
    )


async def cancel_pending(db, org, condition):
    await db.execute(
        tasks.update()
        .where(
            tasks.c.org == org, condition, tasks.c.status.in_(["Review", "Approved"])
        )
        .values(status="Cancelled")
    )


async def plan(db, org, data, key=None, call_id=None):
    customer = await eligible(db, org, data.lead_id, data.employee)
    if data.starts <= now():
        raise HTTPException(422, "Choose a future appointment")
    values = data.model_dump(exclude={"minutes"})
    values.update(
        ends=data.starts + timedelta(minutes=data.minutes),
        status="Scheduled",
        revision=data.revision + 1,
    )
    if key is None:
        if data.revision:
            raise HTTPException(409, "Invalid revision")
        q = meetings.insert().values(org=org, call_id=call_id, **values)
    else:
        q = (
            meetings.update()
            .where(
                meetings.c.id == key,
                meetings.c.org == org,
                meetings.c.lead_id == customer.id,
                meetings.c.revision == data.revision,
                meetings.c.status == "Scheduled",
            )
            .values(**values)
        )
    try:
        async with db.begin_nested():
            result = await db.scalar(q.returning(meetings.c.id))
            if not result:
                raise HTTPException(
                    409, "Meeting changed or cancelled. Refresh the calendar."
                )
            await cancel_pending(db, org, tasks.c.appointment_id == result)
            when = data.starts.astimezone(IST).strftime("%d %b %Y, %H:%M IST")
            await db.execute(
                tasks.insert().values(
                    org=org,
                    appointment_id=result,
                    employee=data.employee,
                    lead_id=customer.id,
                    title="Meeting confirmation",
                    channel=customer.preferred_channel,
                    due=now(),
                    message=f"Hello {customer.name}, your meeting for {data.title} is scheduled for {when}. {data.link}".strip(),
                    status="Review",
                )
            )
    except IntegrityError as exc:
        if getattr(exc.orig, "sqlstate", None) == "23P01":
            raise HTTPException(
                409, "That time overlaps another meeting for this employee or customer."
            ) from exc
        raise
    return {"id": result}


async def cancel_meeting(db, org, key):
    changed = await db.scalar(
        meetings.update()
        .where(
            meetings.c.org == org,
            meetings.c.id == key,
            meetings.c.status == "Scheduled",
        )
        .values(status="Cancelled", revision=meetings.c.revision + 1)
        .returning(meetings.c.id)
    )
    if not changed:
        raise HTTPException(404, "Active meeting unavailable")
    await cancel_pending(db, org, tasks.c.appointment_id == key)


async def follow(db, org, data):
    customer = await eligible(db, org, data.lead_id, data.employee)
    if customer.qualification == "Not interested":
        raise HTTPException(409, "Review this lead’s interest before scheduling")
    if data.due < now() - timedelta(minutes=1):
        raise HTTPException(422, "Choose a future time")
    await db.execute(
        tasks.insert().values(org=org, status="Review", **data.model_dump())
    )


async def decide(db, org, key, action):
    item = (
        await db.execute(select(tasks).where(tasks.c.org == org, tasks.c.id == key))
    ).first()
    if not item:
        raise HTTPException(404, "Task unavailable")
    if action != "Cancel":
        await eligible(db, org, item.lead_id, item.employee)
        if item.appointment_id and not await db.scalar(
            select(meetings.c.id).where(
                meetings.c.org == org,
                meetings.c.id == item.appointment_id,
                meetings.c.status == "Scheduled",
                meetings.c.starts > now(),
            )
        ):
            raise HTTPException(409, "This meeting has passed or was cancelled")
    valid = {
        "Approve": ["Review"],
        "Complete": ["Approved"],
        "Cancel": ["Review", "Approved"],
    }
    target = {"Approve": "Approved", "Complete": "Completed", "Cancel": "Cancelled"}
    if not await db.scalar(
        tasks.update()
        .where(tasks.c.org == org, tasks.c.id == key, tasks.c.status.in_(valid[action]))
        .values(status=target[action])
        .returning(tasks.c.id)
    ):
        raise HTTPException(409, "Task changed. Refresh the queue.")


def requested_time(text):
    match = re.search(
        r"\b(today|tomorrow|\d{4}-\d\d-\d\d)\s+(?:at\s+)?(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b",
        text.lower(),
    )
    if not match:
        return None
    day, hour, minute, period = match.groups()
    h = int(hour)
    if period:
        if not 1 <= h <= 12:
            return None
        h = h % 12 + 12 * (period == "pm")
    elif h <= 12 and not minute:
        return None
    try:
        date = (
            datetime.fromisoformat(day).date()
            if "-" in day
            else (now() + timedelta(days=day == "tomorrow")).date()
        )
        result = datetime(
            date.year, date.month, date.day, h, int(minute or 0), tzinfo=IST
        )
        return result if result > now() else None
    except ValueError:
        return None


async def outcome(db, user, call, item, text):
    """Interpret only explicit lead-linked test requests. Never infer outreach consent."""
    if not item or item.opted_out:
        return None
    org = user.org

    async def qualify(value):
        await db.execute(
            leads.update()
            .where(leads.c.org == org, leads.c.id == item.id)
            .values(qualification=value)
        )

    if DECLINE.search(text):
        await qualify("Not interested")
        await cancel_pending(db, org, tasks.c.lead_id == item.id)
        return "Understood. I’ve closed the pending follow-ups for this simulation."
    wants_booking = re.fullmatch(
        r"(?:please )?(?:book|schedule) (?:a |an )?(?:meeting|appointment|demo) (?:today|tomorrow|\d{4}-\d\d-\d\d) (?:at )?\d{1,2}(?::\d\d)?\s*(?:am|pm)?(?: ist)?[.!]?",
        text,
        re.I,
    )
    callback = bool(
        re.match(
            r"^(?:please )?(?:call me back|call me |callback|ring me|कॉल करें|కాల్ చేయండి)",
            text,
            re.I,
        )
    )
    interested = bool(
        re.search(
            r"\b(i am interested|i'm interested|i’m interested|interested in|i want a demo)\b|मुझे रुचि है|ఆసక్తి ఉంది",
            text,
            re.I,
        )
    )
    if not (callback or interested or wants_booking):
        return None
    if re.search(r"\b(not|never|don't|cancel|unless|if)\b", text, re.I):
        return None
    requested = requested_time(text)
    if wants_booking:
        if not requested:
            return "Please specify a future date and time in IST."
        try:
            await plan(
                db,
                org,
                Appointment(
                    employee=user.uid,
                    lead_id=item.id,
                    title="Demo meeting",
                    starts=requested,
                    minutes=30,
                    reminder=15,
                ),
                call_id=call.id,
            )
        except HTTPException:
            return "I couldn’t reserve that slot. Please choose another time or ask for a team member."
        await qualify("Qualified")
        await cancel_pending(db, org, tasks.c.call_id == call.id)
        return (
            "The workspace calendar reserved a 30-minute demo for "
            + requested.strftime("%d %B at %H:%M IST")
            + ". No external invitation was sent."
        )
    if callback and (
        not requested
        or not re.fullmatch(
            r"(?:please )?(?:call me back|call me|callback|ring me) (?:today|tomorrow|\d{4}-\d\d-\d\d) (?:at )?\d{1,2}(?::\d\d)?\s*(?:am|pm)?(?: ist)?[.!]?",
            text,
            re.I,
        )
    ):

        return "Please say a date and time, for example, call me back tomorrow at 3 PM IST."
    if item.qualification not in ("Qualified", "Converted"):
        await qualify("Interested")
    channel = (
        "Phone"
        if callback
        else (
            "WhatsApp"
            if re.search("whatsapp", text, re.I)
            else "Email" if re.search("email", text, re.I) else item.preferred_channel
        )
    )
    values = dict(
        employee=user.uid,
        lead_id=item.id,
        title="Requested callback" if callback else "Interested lead",
        channel=channel,
        due=requested or now() + timedelta(days=1),
        message=f"Hello {item.name}, following up on your enquiry. How can our team help?",
        status="Review",
    )
    changed = await db.scalar(
        insert(tasks)
        .values(org=org, call_id=call.id, **values)
        .on_conflict_do_update(
            index_elements=[tasks.c.org, tasks.c.call_id],
            set_=values,
            where=tasks.c.status.in_(["Review", "Approved"]),
        )
        .returning(tasks.c.id)
    )
    if changed is None:
        return "There is already a closed task for this call. Would you like to speak with a team member?"
    return (
        "I’ve noted your request for internal review. No message or call has been sent."
    )


async def alerts(db, user):
    timestamp = now()
    reminders = await db.scalar(
        select(func.count())
        .select_from(meetings)
        .where(
            meetings.c.org == user.org,
            meetings.c.employee == user.uid,
            meetings.c.status == "Scheduled",
            meetings.c.reminder > 0,
            meetings.c.starts > timestamp,
            func.extract("epoch", meetings.c.starts) - timestamp.timestamp()
            <= meetings.c.reminder * 60,
        )
    )
    due = await db.scalar(
        select(func.count())
        .select_from(tasks)
        .where(
            tasks.c.org == user.org,
            tasks.c.employee == user.uid,
            tasks.c.due <= timestamp,
            tasks.c.status.in_(["Review", "Approved"]),
        )
    )
    return {"meetings": reminders, "tasks": due}
