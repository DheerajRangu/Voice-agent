"""Local test calls only. No carrier endpoint, credentials or dialable destination."""

from typing import Protocol, Literal
from datetime import datetime, timezone, timedelta
from hashlib import sha256
from . import engines, native, memory, adaptive
import asyncio
import json
import os
import re
import time
from urllib.parse import urlsplit
from fastapi import HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update, delete, func, and_
from sqlalchemy.dialects.postgresql import insert
from .db import (
    calls as c,
    leads,
    agents,
    campaigns,
    consents,
    suppressed,
    sessions,
    members,
    organizations,
    engine,
    audit,
)
from . import realtime, carrier, billing, voice, knowledge, media, automation


class TelephonyProvider(Protocol):
    def connect(self, *, direction: str, alias: str) -> str: ...


class LocalProvider:
    def connect(self, *, direction, alias):
        if direction not in ("Inbound", "Outbound") or not alias.startswith("sim-"):
            raise ValueError()
        return "Ringing"


provider: TelephonyProvider = LocalProvider()


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid")
    direction: Literal["Inbound", "Outbound"]
    agent_id: int
    staged: bool = False
    lead_id: int | None = None
    campaign_id: int | None = None


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal[
        "answer",
        "handover",
        "accept",
        "end",
        "interrupt",
        "operator",
        "fail",
        "busy",
        "reject",
        "timeout",
    ]
    text: str = Field(default="", max_length=600)


def now():
    return datetime.now(timezone.utc)


def fingerprint(org, phone):
    return sha256(f"{org}:{phone}".encode()).hexdigest()


def entry(by, text, **extra):
    return dict(by=by, text=text, at=now().isoformat(), **extra)


def live(org):
    return and_(c.c.org == org, c.c.ended.is_(None))


async def row(db, query):
    result = (await db.execute(query)).mappings().first()
    if not result:
        raise HTTPException(404, "Record unavailable")
    return result


async def lead(db, org, key):
    return await row(
        db, select(leads).where(leads.c.org == org, leads.c.id == key).with_for_update()
    )


async def eligible(db, item):
    fp = fingerprint(item.org, item.phone)
    if item.opted_out or await db.scalar(
        select(suppressed.c.org).where(
            suppressed.c.org == item.org, suppressed.c.fingerprint == fp
        )
    ):
        raise HTTPException(409, "Opt-out blocks this simulation")
    return fp


async def grant(db, user, key):
    item = await lead(db, user.org, key)
    fp = await eligible(db, item)
    await db.execute(
        delete(consents).where(consents.c.org == user.org, consents.c.lead_id == key)
    )
    await db.execute(
        consents.insert().values(
            org=user.org,
            author=user.uid,
            lead_id=key,
            fingerprint=fp,
            expires=now() + timedelta(minutes=10),
        )
    )
    return {"simulation_only": True}


async def close_calls(db, org, condition, reason):
    await db.execute(
        c.update()
        .where(live(org), condition)
        .values(
            status=carrier.finish_expression(c),
            ended=now(),
            reason=reason,
            revision=c.c.revision + 1,
        )
    )


async def revoke(db, item, suppress):
    await db.execute(
        delete(consents).where(
            consents.c.org == item.org, consents.c.lead_id == item.id
        )
    )
    await automation.cancel_pending(db, item.org, automation.tasks.c.lead_id == item.id)
    if suppress:
        await db.execute(
            insert(suppressed)
            .values(org=item.org, fingerprint=fingerprint(item.org, item.phone))
            .on_conflict_do_nothing()
        )
        await db.execute(
            leads.update()
            .where(leads.c.org == item.org, leads.c.id == item.id)
            .values(opted_out=True)
        )
    await close_calls(
        db,
        item.org,
        c.c.lead_id == item.id,
        "Opted out" if suppress else "Lead changed",
    )


async def sweep(db, org):
    for before, after, delay in [
        ("Queued", "Dialling", 0.75),
        ("Dialling", "Ringing", 1.5),
    ]:
        await db.execute(
            c.update()
            .where(
                live(org),
                c.c.status == before,
                c.c.created <= now() - timedelta(seconds=delay),
            )
            .values(status=carrier.advance(before, after), revision=c.c.revision + 1)
        )
    await close_calls(
        db, org, c.c.created < now() - timedelta(minutes=15), "Session expired"
    )
    await db.execute(
        c.update()
        .where(
            live(org),
            c.c.status == "Ringing",
            c.c.created < now() - timedelta(seconds=90),
        )
        .values(
            status="No Answer",
            ended=now(),
            reason="No answer",
            revision=c.c.revision + 1,
        )
    )


async def start(db, user, data):
    org = user.org
    await row(
        db, select(organizations).where(organizations.c.id == org).with_for_update()
    )
    await sweep(db, org)
    if await db.scalar(select(func.count()).select_from(c).where(live(org))) >= 4:
        raise HTTPException(409, "End a simulation before starting another")
    agent = await row(
        db, select(agents).where(agents.c.org == org, agents.c.id == data.agent_id)
    )
    values = dict(
        org=org,
        agent_id=agent.id,
        agent=agent.name,
        direction=data.direction,
        language=agent.language,
        reason="",
        minute_rate=(await billing.settings(db, org)).minutes,
        transcript=[],
        revision=1,
        campaign="",
        customer="Sample caller",
        masked="•••• 0000",
    )
    if data.direction == "Inbound":
        if data.lead_id is not None or data.campaign_id is not None:
            raise HTTPException(422, "Inbound tests use a fictional caller")
    elif (data.campaign_id is None) == (data.lead_id is None):
        raise HTTPException(422, "Choose one simulation audience")
    elif data.campaign_id is not None:
        camp = await row(
            db,
            select(campaigns)
            .where(campaigns.c.org == org, campaigns.c.id == data.campaign_id)
            .with_for_update(),
        )
        if (
            camp.agent_id != agent.id
            or camp.status not in ("Scheduled", "Active")
            or camp.details.get("List") != "Sample group"
        ):
            raise HTTPException(409, "Campaign unavailable")
        if await db.scalar(select(c.c.id).where(live(org), c.c.campaign_id == camp.id)):
            raise HTTPException(409, "Campaign already has an active simulation")
        sample = 1 + await db.scalar(
            select(func.count())
            .select_from(c)
            .where(c.c.org == org, c.c.campaign_id == camp.id)
        )
        if sample > camp.count:
            raise HTTPException(409, "Sample group completed")
        values.update(
            campaign_id=camp.id,
            campaign=camp.name,
            sample=sample,
            customer=f"Sample contact {sample}",
            masked=f"•••• {sample:04d}",
            language=(
                camp.details.get("Language")
                if camp.details.get("Language") in voice.LANGUAGES
                else agent.language
            ),
        )
        await db.execute(
            campaigns.update()
            .where(campaigns.c.org == org, campaigns.c.id == camp.id)
            .values(status="Active")
        )
    else:
        item = await lead(db, org, data.lead_id)
        fp = await eligible(db, item)
        used = await db.scalar(
            delete(consents)
            .where(
                consents.c.org == org,
                consents.c.lead_id == item.id,
                consents.c.author == user.uid,
                consents.c.fingerprint == fp,
                consents.c.expires > func.now(),
            )
            .returning(consents.c.lead_id)
        )
        if not used:
            raise HTTPException(
                409, "A fresh single-use simulation permission is required"
            )
        if await db.scalar(
            select(c.c.id).where(
                c.c.org == org,
                c.c.lead_id == item.id,
                c.c.created > now() - timedelta(minutes=15),
            )
        ):
            raise HTTPException(409, "Repeated contact blocked for 15 minutes")
        values.update(
            lead_id=item.id, customer=item.name, masked="•••• " + item.phone[-4:]
        )
    values["status"] = provider.connect(direction=data.direction, alias=f"sim-{org}")
    if data.staged and data.direction == "Outbound":
        values["status"] = "Queued"
    return await row(db, c.insert().values(**values).returning(c.c.id))


async def active(db, org, key):
    return await row(db, select(c).where(live(org), c.c.id == key).with_for_update())


async def change(db, call, **values):
    return await row(
        db,
        c.update()
        .where(live(call.org), c.c.id == call.id, c.c.revision == call.revision)
        .values(**values, revision=call.revision + 1)
        .returning(c),
    )


async def control(db, user, key, data):
    await sweep(db, user.org)
    call = await active(db, user.org, key)
    action = data.action
    status = call.status
    if action in carrier.OUTCOMES and status != "Ringing":
        raise HTTPException(409, "Only ringing calls can simulate a connection outcome")
    if action == "end" or action in carrier.OUTCOMES:
        final = (
            carrier.finished(status, call.operator)
            if action == "end"
            else carrier.advance(status, carrier.OUTCOMES[action])
        )
        await change(
            db,
            call,
            status=final,
            ended=now(),
            reason={
                "end": "Operator ended",
                "fail": "Simulated connection failure",
                "timeout": "No answer",
            }.get(action, final),
        )
    elif action == "answer" and status == "Ringing":
        company = await db.scalar(
            select(organizations.c.name).where(organizations.c.id == user.org)
        )
        greeting = {
            "English": f"Hello, I’m {call.agent}, an AI assistant from {company}. This is a simulation. Is this a good time to talk?",
            "Telugu": f"నమస్కారం, నేను {call.agent}, {company} ఏఐ సహాయకురాలిని. ఇది పరీక్ష కాల్. ఇప్పుడు మాట్లాడవచ్చా?",
            "Hindi": f"नमस्ते, मैं {call.agent}, {company} की एआई सहायक हूँ। यह एक परीक्षण कॉल है। क्या अभी बात कर सकते हैं?",
        }[call.language]
        await change(db, call, status="Connected", transcript=[entry("AI", greeting)])
    elif action == "interrupt" and status in ("Thinking", "Connected"):
        await change(db, call, status="Connected")
    elif action == "handover" and status in ("Connected", "Thinking"):
        await change(db, call, status="Handover requested")
    elif action == "accept" and status == "Handover requested":
        await change(db, call, status="With operator", operator=user.uid)
    elif (
        action == "operator"
        and status == "With operator"
        and call.operator == user.uid
        and data.text.strip()
    ):
        await change(
            db,
            call,
            transcript=call.transcript + [entry("Operator", data.text.strip())],
        )
    else:
        raise HTTPException(409, "Call state changed. Refresh the console.")


async def snapshot(db, org, history=False):
    query = (
        select(*(column for column in c.c if column.name != "minute_rate"))
        .where(
            c.c.org == org, c.c.ended.is_not(None) if history else c.c.ended.is_(None)
        )
        .order_by(c.c.id.desc())
        .limit(50)
    )
    return [
        dict(r, status=carrier.outcome(r) if history else r.status)
        for r in (await db.execute(query)).mappings()
    ]


async def socket_user(db, ws, org):
    token = sha256(ws.cookies.get("rrex_session", "").encode()).hexdigest()
    return await row(
        db,
        select(sessions.c.uid, sessions.c.org, members.c.role)
        .select_from(
            sessions.join(
                members,
                and_(sessions.c.org == members.c.org, sessions.c.uid == members.c.uid),
            )
        )
        .where(
            sessions.c.digest == token,
            sessions.c.org == org,
            sessions.c.expires > func.now(),
            members.c.role.in_(["Company Admin", "Manager"]),
        ),
    )


def echo(text, transcript):
    def normalize(value):
        return re.sub(r"[\s.,?!।]+", "", value.casefold())

    return len(normalize(text)) >= 10 and any(
        e["by"] == "AI" and normalize(e["text"]) == normalize(text)
        for e in transcript[-2:]
    )


def trusted(ws):
    raw = ws.headers.get("origin", "")
    if os.getenv("APP_ORIGIN") and raw != os.environ["APP_ORIGIN"]:
        return False
    try:
        origin = urlsplit(raw)
    except ValueError:
        return False
    return (
        origin.scheme in ("http", "https")
        and origin.netloc == ws.headers.get("host")
        and bool(ws.cookies.get("rrex_session"))
    )


async def monitor(ws: WebSocket, org: int):
    if not trusted(ws):
        return await ws.close(1008)
    await ws.accept()
    last = None
    try:
        while True:
            async with engine.begin() as db:
                await socket_user(db, ws, org)
                await sweep(db, org)
                if await db.scalar(
                    select(c.c.id)
                    .where(live(org), c.c.campaign_id.is_not(None))
                    .limit(1)
                ):
                    await billing.enforce(db, org)
                rows = await snapshot(db, org)
            state = [(r["id"], r["revision"]) for r in rows]
            if state != last:
                await ws.send_text(json.dumps(rows, default=lambda d: d.isoformat()))
                last = state
            try:
                packet = await asyncio.wait_for(ws.receive(), 0.75)
                if packet["type"] == "websocket.disconnect":
                    return
            except TimeoutError:
                pass
    except HTTPException:
        await ws.close(1008)
    except WebSocketDisconnect:
        pass


STOP = voice.dialogue.STOP
HUMAN = voice.dialogue.HUMAN


async def respond(ws, org, key, text, timings, speaker=None, route=None):
    text = text.strip()
    if not text or len(text) > 600:
        raise HTTPException(422, "Provide a shorter message")
    async with engine.begin() as db:
        user = await socket_user(db, ws, org)
        lead_id = await db.scalar(select(c.c.lead_id).where(live(org), c.c.id == key))
        item = await lead(db, org, lead_id) if lead_id else None
        call = await active(db, org, key)
        if call.status not in ("Connected", "With operator"):
            raise HTTPException(409, "Call is not connected")
        if len(call.transcript) > 150:
            await change(
                db,
                call,
                status=carrier.finished(call.status, call.operator),
                ended=now(),
                reason="Simulation transcript limit",
            )
            return
        history = call.transcript + [entry("Caller", text)]
        await db.execute(
            audit.insert().values(org=org, uid=user.uid, action="Simulation turn")
        )
        if STOP.search(text) or re.fullmatch(
            r"(bye|stop|goodbye|hang up|end call|बस|ఆపండి)[.!?।]*", text, re.I
        ):
            await change(
                db,
                call,
                status=carrier.finished(call.status, call.operator),
                reason="Opted out" if STOP.search(text) else "Caller ended",
                ended=now(),
                transcript=history,
            )
            if item and STOP.search(text):
                await revoke(db, item, True)
            return
        if call.status == "With operator":
            await change(db, call, transcript=history)
            return
        if HUMAN.search(text) and not voice.dialogue.IDENTITY.search(text):
            await change(db, call, status="Handover requested", transcript=history)
            return
        response = await automation.outcome(db, user, call, item, text)
        if response:
            lang = voice.choose_language(text, call.language)
            if voice.dialogue.DECLINE.search(text):
                response = voice.dialogue.line(
                    voice.Turn(
                        agent_id=call.agent_id, history=[], text=text, language=lang
                    ),
                    lang,
                    "decline",
                )
            elif response.startswith("Please say a date"):
                response = {
                    "English": response,
                    "Telugu": "రోజు, టైమ్ కలిపి చెప్పండి. ఉదాహరణకి, call me back tomorrow at 3 PM IST.",
                    "Hindi": "दिन और समय साथ बताइए। जैसे, call me back tomorrow at 3 PM IST.",
                }[lang]
            elif response.startswith("I’ve noted"):
                response = {
                    "English": response,
                    "Hindi": "आपकी बात टीम के लिए नोट कर ली है। कोई संदेश नहीं भेजा गया।",
                    "Telugu": "మీ అభ్యర్థన మా టీమ్ కోసం నమోదు చేశాను. మెసేజ్ పంపలేదు.",
                }[lang]
            await change(
                db, call, language=lang, transcript=history + [entry("AI", response)]
            )
            return response, call.revision + 1
        profile = await row(
            db, select(agents).where(agents.c.org == org, agents.c.id == call.agent_id)
        )
        company = await db.scalar(
            select(organizations.c.name).where(organizations.c.id == org)
        )
        call = await change(db, call, status="Thinking", transcript=history, reason="")
    try:
        prior = [
            voice.Message(
                role="assistant" if line["by"] == "AI" else "user", content=line["text"]
            )
            for line in history[:-1]
            if not line.get("source")
        ]
        prior = memory.select_context(prior, text)
        turn = voice.Turn(
            text=text, agent_id=profile.id, history=prior, language=call.language
        )
        lookup = time.monotonic()
        async with engine.begin() as db:
            result = await knowledge.answer(
                db, org, turn, key, agent=profile, company=company
            )
        timings["lookupMs"] = round((time.monotonic() - lookup) * 1000, 2)
        generated = time.monotonic()
        parts = (
            knowledge.reply(turn, result)
            if result
            else voice.respond(
                turn,
                profile,
                company,
                billing.MeteredModel(route or voice.provider, org, key),
            )
        )
        lines = []

        async def current():
            async with engine.begin() as db:
                return (
                    await db.scalar(
                        select(c.c.revision).where(live(org), c.c.id == key)
                    )
                    == call.revision
                )

        async for raw in realtime.while_current(parts, current):
            event = json.loads(raw)
            if "firstTokenMs" in event:
                timings["llmFirstTokenMs"] = event["firstTokenMs"]
            if "error" in event:
                timings["modelError"] = True
                if lines:
                    break
                event = {
                    "sentence": {
                        "English": "I’m having trouble responding. Would you like a team member?",
                        "Telugu": "ఇప్పుడు సమాధానం ఇవ్వలేకపోతున్నాను. మా టీమ్‌తో మాట్లాడతారా?",
                        "Hindi": "अभी जवाब देने में दिक्कत हो रही है। क्या आप टीम से बात करना चाहेंगे?",
                    }[voice.choose_language(text, turn.language)]
                }
            if "sentence" in event:
                if event.get("sentence", "").casefold() in (
                    "thanks.",
                    "thank you.",
                    "i see.",
                    "we understand.",
                ):
                    continue
                timings["kind"] = (
                    "repair"
                    if any(
                        event.get(k)
                        for k in (
                            "roleFallback",
                            "languageFallback",
                            "guarded",
                            "error",
                        )
                    )
                    or timings.get("modelError")
                    else (
                        "generated"
                        if "llmFirstTokenMs" in timings
                        else "knowledge" if event.get("source") else "policy"
                    )
                )
                timings.setdefault(
                    "phraseMs", round((time.monotonic() - generated) * 1000)
                )
                lines.append(entry("AI", event["sentence"], source=event.get("source")))
                if speaker:
                    speaker.push(event["sentence"], call.revision)
        if not lines:
            question = voice.dialogue.LINES["noise"][
                voice.LANGUAGES.index(voice.choose_language(text, turn.language))
            ]
            timings["kind"] = "clarify"
            lines.append(entry("AI", question))
            if speaker:
                speaker.push(question, call.revision)
        async with engine.begin() as db:
            await socket_user(db, ws, org)
            await change(
                db,
                call,
                status="Connected",
                language=voice.choose_language(text, turn.language),
                transcript=history + lines,
            )
        return " ".join(line["text"] for line in lines), call.revision + 1
    finally:
        async with engine.begin() as db:
            await db.execute(
                c.update()
                .where(live(org), c.c.id == key, c.c.revision == call.revision)
                .values(
                    revision=call.revision + 1,
                    status="Connected",
                    reason="Reply interrupted. Retry the turn.",
                )
            )


async def bridge(ws: WebSocket, org: int, key: int):
    """Replay a local AgentStream session. No public provider webhook is exposed."""
    if not trusted(ws):
        return await ws.close(1008)
    await ws.accept()
    stream: carrier.MediaCodec = media.AgentStream(f"sim-{key}")
    pcm = bytearray()
    preview = realtime.Preview()
    early = realtime.EarlyFinal()
    preparation = None

    async def check():
        async with engine.begin() as db:
            await socket_user(db, ws, org)
            return await row(db, select(c).where(live(org), c.c.id == key))

    try:
        last_check = 0
        timings = None
        cfg = None
        while True:
            if time.monotonic() - last_check > 1:
                call = await check()
                last_check = time.monotonic()
            try:
                raw = await asyncio.wait_for(ws.receive_text(), 2)
            except TimeoutError:
                continue
            if len(raw) > 4096:
                raise ValueError()
            packet = json.loads(raw)
            kind = packet["event"]
            if kind == "telemetry":
                engines.telemetry(org, key, packet)
                continue
            if kind == "stop":
                break
            if kind == "clear":
                pcm.clear()
                preview.reset()
                early.reset()
                await ws.send_json(stream.clear())
                continue
            if kind in ("start", "media"):
                pcm.extend(stream.read(packet))
                if stream.rate != 16000 or len(pcm) > 32000 * 15:
                    raise ValueError()
                if kind == "start":
                    await ws.send_json({"event": "ready"})
                    async with engine.begin() as db:
                        cfg, _ = await engines.read(db, org)
                    preparation = asyncio.create_task(
                        realtime.prepare_local(cfg, call.language)
                    )
                    if cfg.stt == "Whisper":
                        media.prepare(
                            cfg.language if cfg.language != "Agent" else call.language
                        )
                else:
                    if cfg and cfg.stt == "Whisper":
                        language = (
                            cfg.language if cfg.language != "Agent" else call.language
                        )
                        if cfg.speed == "Fast":
                            early.feed(pcm, language, preview)
                        if not early.task:
                            preview.feed(pcm, language, ws.send_json)
                continue
            if not stream.rate or kind not in ("submit", "text", "play"):
                raise ValueError()
            call = await check()
            if call.status not in ("Connected", "With operator"):
                raise ValueError()
            async with adaptive.slot(org, key), asyncio.timeout(70):
                start_time = time.monotonic()
                timings = {
                    "sequence": time.monotonic_ns() // 1000,
                    "kind": "policy",
                    "language": call.language,
                }
                endpoint = packet.get("endpointMs")
                if type(endpoint) == int and 0 <= endpoint <= 2000:
                    timings["endpointMs"] = endpoint
                if packet.get("voice", "Auto") not in ("Auto", "Aman", "Rishi", "Tara"):
                    raise ValueError()
                async with engine.begin() as db:
                    cfg, _ = await engines.read(db, org)
                route = engines.Route(org, cfg, timings)
                revision = call.revision
                if kind != "play":
                    if kind == "submit":
                        await ws.send_json(
                            {"event": "processing", "text": "Transcribing"}
                        )
                        preview.reset()
                        data = bytes(pcm)
                        pcm.clear()
                        asr_start = time.monotonic()
                        text = await early.finish(
                            route,
                            data,
                            cfg.language if cfg.language != "Agent" else call.language,
                        )
                        timings["captureMs"] = len(data) / 32
                        timings["recognitionMs"] = round(
                            (time.monotonic() - asr_start) * 1000
                        )
                        await billing.meter(
                            org, key, recognition=len(data) / 32000 / 60
                        )
                        timings.setdefault("asrProvider", "Whisper")
                        if getattr(text, "confidence", None) is not None:
                            timings["confidence"] = round(text.confidence, 3)
                        if not media.usable(text) or echo(text, call.transcript):
                            timings["inputError"] = True
                            engines.record(org, key, timings)
                            await ws.send_json(
                                {
                                    "event": "error",
                                    "text": voice.dialogue.LINES["noise"][
                                        voice.LANGUAGES.index(call.language)
                                    ],
                                }
                            )
                            continue
                        if (await check()).revision != revision:
                            break
                    else:
                        text = packet["text"]
                    if not isinstance(text, str) or not 0 < len(text.strip()) <= 600:
                        raise ValueError()
                    timings["language"] = voice.choose_language(text, call.language)
                    runs = voice.segments(text, call.language)
                    timings["segments"] = len(runs)
                    if "English" in runs and timings["language"] in ("Hindi", "Telugu"):
                        timings["language"] += "-English"
                    await ws.send_json(
                        {"event": "processing", "text": "Processing turn"}
                    )

                async def valid(expected, phrase):
                    current = await check()
                    if current.revision == expected:
                        return True
                    # A streamed sentence may have committed while synthesis ran.
                    return (
                        current.revision == expected + 1
                        and current.status == "Connected"
                        and any(
                            e["by"] == "AI" and e["text"] == phrase
                            for e in current.transcript[len(call.transcript) + 1 :]
                        )
                    )

                async def charge(phrase):
                    await billing.meter(org, key, synthesis=len(phrase))

                speaker = (
                    realtime.SpeechQueue(
                        stream,
                        ws.send_json,
                        valid,
                        charge,
                        start_time,
                        timings,
                        packet.get("voice", "Auto"),
                        route,
                    )
                    if packet.get("audio") is True
                    else None
                )
                try:
                    if kind == "play":
                        if speaker:
                            if (
                                len(call.transcript) == 1
                                and call.transcript[0]["by"] == "AI"
                            ):
                                route.greeting_text = call.transcript[0]["text"]
                            speaker.push(call.transcript[-1]["text"], revision)
                    elif media.uncertain(text):
                        timings.update(kind="clarify", inputError=True)
                        question = voice.dialogue.LINES["noise"][
                            voice.LANGUAGES.index(
                                voice.choose_language(text, call.language)
                            )
                        ]
                        if speaker:
                            speaker.push(question, revision)
                        else:
                            engines.record(org, key, timings)
                            await ws.send_json({"event": "error", "text": question})
                            continue
                    else:
                        turn_start = time.monotonic()
                        result = await respond(
                            ws, org, key, text, timings, speaker, route
                        )
                        timings["replyMs"] = round(
                            (time.monotonic() - turn_start) * 1000
                        )
                        if result and speaker and not speaker.queued:
                            speaker.push(*result)
                    if speaker:
                        await speaker.finish()
                except HTTPException as exc:
                    if exc.status_code not in (404, 409):
                        raise
                    updated = await check()
                    if updated.revision == revision or updated.status != "Connected":
                        raise
                    timings["interrupted"] = True
                    await ws.send_json(stream.clear())
                finally:
                    if speaker:
                        await speaker.cancel()
                if kind != "play":
                    engines.record(org, key, timings)
                await ws.send_json(
                    {
                        "event": "ready",
                        "timings": timings,
                        "ms": round((time.monotonic() - start_time) * 1000),
                    }
                )
    except WebSocketDisconnect:
        return
    except HTTPException:
        await ws.close(1008)
        return
    except (TypeError, ValueError, KeyError, AttributeError):
        await ws.close(1003)
        return
    except Exception as exc:
        engines.record(
            org, key, {"streamError": True, "timeout": isinstance(exc, TimeoutError)}
        )
        await ws.send_json(
            {
                "event": "error",
                "text": "Local stream failed. Check the transcript and retry with text.",
            }
        )
    finally:
        if preparation:
            preparation.cancel()
            await asyncio.gather(preparation, return_exceptions=True)
        early.reset()
        preview.reset()
    await ws.close()
