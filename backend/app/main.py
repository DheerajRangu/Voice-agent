import os, secrets
from hashlib import sha256
from datetime import date, datetime, timezone, timedelta
from typing import Literal, Annotated
from . import operations, plivo, engines
from .db import phone_settings
from sqlalchemy.dialects.postgresql import insert
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Body, FastAPI, HTTPException, Request, Response, Depends, APIRouter
from fastapi.responses import JSONResponse, StreamingResponse
from . import billing, reporting, voice, knowledge, automation, telephony as phone
from fastapi.exceptions import RequestValidationError
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, ConfigDict, EmailStr
import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from .db import (
    engine,
    users,
    organizations,
    members,
    sessions,
    agents,
    leads,
    campaigns,
    calls,
    invites,
    audit,
)

import asyncio
from contextlib import asynccontextmanager
from . import memory, native, telugu_tts, studio_input, telugu_asr


@asynccontextmanager
async def lifespan(app):
    app.state.telugu_asr = telugu_asr.Recognizer()
    app.state.telugu = telugu_tts.Worker()
    task = asyncio.create_task(memory.sweep())
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        await native.shutdown()
        await app.state.telugu.close()
        await app.state.telugu_asr.close()


app = FastAPI(title="R-REX Voice", lifespan=lifespan)
api = APIRouter(prefix="/api")
api.include_router(studio_input.router)
hasher = PasswordHasher()
dummy = hasher.hash(secrets.token_hex())
cookie = "rrex_session"
admin = "Company Admin"
manager = "Manager"
sales = "Sales Executive"
viewer = "Viewer"
Name = Annotated[str, Field(min_length=1, max_length=100, pattern=r"\S")]


def digest(value):
    return sha256(value.encode()).hexdigest()


def expires(hours):
    return datetime.now(timezone.utc) + timedelta(hours=hours)


app.middleware("http")(operations.protect)
app.add_api_route(
    "/internal/metrics", operations.metrics, methods=["GET"], include_in_schema=False
)


@api.get("/livez")
async def livez():
    return {"live": True}


@app.exception_handler(RequestValidationError)
async def invalid(request, error):
    first = error.errors()[0]
    return JSONResponse({"detail": f"{first['loc'][-1]} · {first['msg']}"}, 422)


@app.exception_handler(IntegrityError)
async def conflict(request, error):
    return JSONResponse(
        {"detail": "Duplicate or referenced record. Check the workspace and retry."},
        409,
    )


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class Register(Credentials):
    name: str = Field(min_length=1, max_length=100, pattern=r"\S")
    company: Name


class Organization(BaseModel):
    company: Name


class Agent(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    language: Literal["English", "Telugu", "Hindi"] = "English"
    objective: str = Field(default="Understand customer needs", max_length=500)


class Lead(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    phone: str = Field(pattern=r"^[6-9][0-9]{9}$")


class Campaign(BaseModel):
    agent: Name
    name: str = Field(min_length=1, max_length=100, pattern=r"\S")
    details: dict[Name, Annotated[str, Field(max_length=500)]] = Field(max_length=20)


class Status(BaseModel):
    status: Literal["Active", "Paused", "Cancelled"]


class Invite(BaseModel):
    email: EmailStr
    role: Literal["Company Admin", "Manager", "Sales Executive", "Viewer"]


class Accept(BaseModel):
    code: str = Field(min_length=32, max_length=100)


async def transaction():
    async with engine.begin() as db:
        yield db


DB = Annotated[sa.ext.asyncio.AsyncConnection, Depends(transaction, scope="function")]


async def one(db, query):
    row = (await db.execute(query)).mappings().first()
    if not row:
        raise HTTPException(404, "Record unavailable")
    return row


async def current(request: Request, db: DB):
    token = digest(request.cookies.get(cookie, ""))
    row = (
        (
            await db.execute(
                sa.select(
                    sessions.c.uid,
                    sessions.c.org,
                    members.c.role,
                    users.c.name,
                    users.c.email,
                    sessions.c.digest,
                )
                .select_from(
                    sessions.join(
                        members,
                        sa.and_(
                            members.c.uid == sessions.c.uid,
                            members.c.org == sessions.c.org,
                        ),
                    ).join(users, users.c.id == sessions.c.uid)
                )
                .where(sessions.c.digest == token, sessions.c.expires > sa.func.now())
            )
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(401, "Sign in required")
    if request.method != "GET":
        if request.headers.get("x-workspace") != str(row.org):
            raise HTTPException(409, "Workspace changed. Reload before editing.")
        await db.execute(
            audit.insert().values(
                org=row.org,
                uid=row.uid,
                action=request.method + " " + request.scope["route"].path,
            )
        )
    return row


User = Annotated[dict, Depends(current)]


def permit(user, *roles):
    if user.role not in roles:
        raise HTTPException(403, "Your role cannot perform this action")


def scoped(table, user):
    return table.c.org == user.org


async def workspace(db, uid, company):
    org = await db.scalar(
        organizations.insert().values(name=company).returning(organizations.c.id)
    )
    await db.execute(members.insert().values(org=org, uid=uid, role=admin))
    await db.execute(
        agents.insert().values(org=org, **Agent(name="Ananya").model_dump())
    )
    return org


async def issue(db, response, uid, org, request):
    token = secrets.token_urlsafe(32)
    await db.execute(
        sessions.delete().where(
            sa.or_(
                sessions.c.digest == digest(request.cookies.get(cookie, "")),
                sessions.c.expires <= sa.func.now(),
            )
        )
    )
    await db.execute(
        sessions.insert().values(
            uid=uid, org=org, digest=digest(token), expires=expires(12)
        )
    )
    response.set_cookie(
        cookie,
        token,
        max_age=43200,
        httponly=True,
        samesite="strict",
        secure=os.getenv("COOKIE_SECURE") == "1",
        path="/api",
    )
    return {"org": org}


@api.get("/health")
async def health(db: DB):
    await db.execute(sa.select(calls.c.minute_rate).limit(1))
    return {"ready": True}


@api.post("/register")
async def register(data: Register, db: DB, response: Response, request: Request):
    hashed = await run_in_threadpool(hasher.hash, data.password)
    uid = await db.scalar(
        users.insert()
        .values(email=data.email.lower(), password_hash=hashed, name=data.name)
        .returning(users.c.id)
    )
    return await issue(
        db, response, uid, await workspace(db, uid, data.company), request
    )


@api.post("/login")
async def login(data: Credentials, db: DB, response: Response, request: Request):
    user = (
        await db.execute(sa.select(users).where(users.c.email == data.email.lower()))
    ).first()
    try:
        await run_in_threadpool(
            hasher.verify, user.password_hash if user else dummy, data.password
        )
    except VerifyMismatchError:
        raise HTTPException(401, "Invalid email or password")
    if not user:
        raise HTTPException(401, "Invalid email or password")
    org = await db.scalar(
        sa.select(members.c.org).where(members.c.uid == user.id).order_by(members.c.org)
    )
    return await issue(db, response, user.id, org, request)


@api.post("/logout")
async def logout(db: DB, user: User, response: Response, all_sessions: bool = False):
    await db.execute(
        sessions.delete().where(
            sessions.c.uid == user.uid
            if all_sessions
            else sessions.c.digest == user.digest
        )
    )
    response.delete_cookie(cookie, path="/api")


@api.post("/workspaces")
async def create_org(data: Organization, db: DB, user: User):
    org = await workspace(db, user.uid, data.company)
    return await switch(org, db, user)


@api.post("/workspaces/{org}")
async def switch(org: int, db: DB, user: User):
    await one(
        db, sa.select(members).where(members.c.uid == user.uid, members.c.org == org)
    )
    await db.execute(
        sessions.update().where(sessions.c.digest == user.digest).values(org=org)
    )
    return {"org": org}


@api.post("/invite")
async def invite(data: Invite, db: DB, user: User):
    permit(user, admin)
    token = secrets.token_urlsafe(32)
    await db.execute(
        invites.insert().values(
            org=user.org,
            email=data.email.lower(),
            role=data.role,
            digest=digest(token),
            expires=expires(24),
        )
    )
    return {"code": token}


@api.post("/accept")
async def accept(data: Accept, db: DB, user: User):
    invitation = await one(
        db,
        invites.delete()
        .where(
            invites.c.email == user.email,
            invites.c.digest == digest(data.code),
            invites.c.expires > sa.func.now(),
        )
        .returning(invites),
    )
    await db.execute(
        members.insert().values(uid=user.uid, org=invitation.org, role=invitation.role)
    )
    return await switch(invitation.org, db, user)


@api.delete("/members/{uid}")
async def remove(uid: int, db: DB, user: User):
    permit(user, admin)
    if uid == user.uid:
        raise HTTPException(409, "Cannot remove yourself")
    await one(
        db,
        members.delete()
        .where(scoped(members, user), members.c.uid == uid)
        .returning(members.c.uid),
    )


@api.get("/workspace")
async def snapshot(db: DB, user: User):
    async def rows(query):
        return (await db.execute(query)).mappings().all()

    orgs = await rows(
        sa.select(organizations.c.id, organizations.c.name)
        .join(members)
        .where(members.c.uid == user.uid)
    )
    team = (
        await rows(
            sa.select(users.c.id, users.c.name, members.c.role)
            .join(members)
            .where(scoped(members, user))
        )
        if user.role == admin
        else []
    )
    completed = (
        sa.select(sa.func.count())
        .select_from(calls)
        .where(
            calls.c.org == user.org,
            calls.c.campaign_id == campaigns.c.id,
            calls.c.ended.is_not(None),
        )
        .correlate(campaigns)
        .scalar_subquery()
    )
    progress = sa.cast(sa.func.round(100 * completed / campaigns.c.count), sa.Integer)
    return dict(
        org=user.org,
        uid=user.uid,
        role=user.role,
        name=user.name,
        workspaces=orgs,
        team=team,
        agents=await rows(
            sa.select(agents).where(scoped(agents, user)).order_by(agents.c.id)
        ),
        leads=await rows(
            sa.select(
                leads.c.id,
                leads.c.name,
                leads.c.phone,
                leads.c.opted_out,
                leads.c.qualification,
                leads.c.preferred_channel,
                sa.literal(False).label("consent"),
            )
            .where(scoped(leads, user))
            .order_by(leads.c.id.desc())
        ),
        campaigns=await rows(
            sa.select(
                campaigns, agents.c.name.label("agent"), progress.label("progress")
            )
            .join(agents)
            .where(scoped(campaigns, user), scoped(agents, user))
            .order_by(campaigns.c.id.desc())
        ),
    )


@api.post("/agents")
async def create_agent(data: Agent, db: DB, user: User):
    permit(user, admin, manager)
    return await one(
        db, agents.insert().values(org=user.org, **data.model_dump()).returning(agents)
    )


@api.put("/agents/{key}")
async def edit_agent(key: int, data: Agent, db: DB, user: User):
    permit(user, admin, manager)
    return await one(
        db,
        agents.update()
        .where(scoped(agents, user), agents.c.id == key)
        .values(**data.model_dump())
        .returning(agents),
    )


@api.post("/leads")
async def import_leads(
    data: Annotated[list[Lead], Field(min_length=1, max_length=500)], db: DB, user: User
):
    permit(user, admin, manager, sales)
    await db.execute(
        leads.insert(), [dict(org=user.org, **item.model_dump()) for item in data]
    )
    return {"imported": len(data)}


@api.patch("/leads/{key}")
async def update_lead(key: int, db: DB, user: User, data: Lead | None = None):
    permit(user, admin, manager, sales)
    item = await phone.lead(db, user.org, key)
    if not data or data.phone != item.phone:
        await phone.revoke(db, item, not data)
    return await one(
        db,
        leads.update()
        .where(scoped(leads, user), leads.c.id == key)
        .values(**(data.model_dump() if data else {"opted_out": True}))
        .returning(leads),
    )


@api.post("/campaigns")
async def create_campaign(data: Campaign, db: DB, user: User):
    permit(user, admin, manager)
    agent = await one(
        db,
        sa.select(agents.c.id).where(scoped(agents, user), agents.c.name == data.agent),
    )
    try:
        limit = billing.budget(data.details, strict=True)
    except ValueError:
        raise HTTPException(422, "Budget must be a nonnegative whole rupee amount")
    cfg = await billing.settings(db, user.org)
    if limit is not None and (limit == 0 or billing.price(cfg) * 12 > limit):
        raise HTTPException(409, "Campaign estimate exceeds the budget")
    if data.details.get("List") != "Sample group":
        raise HTTPException(422, "Only fictional sample groups are available")
    return await one(
        db,
        campaigns.insert()
        .values(
            org=user.org,
            name=data.name,
            details=data.details,
            agent_id=agent.id,
            status="Scheduled",
            count=12,
        )
        .returning(campaigns),
    )


@api.patch("/campaigns/{key}")
async def change_status(key: int, data: Status, db: DB, user: User):
    permit(user, admin, manager)
    if data.status == "Active":
        await billing.lock(db, user.org)
        await db.execute(
            campaigns.update()
            .where(
                scoped(campaigns, user),
                campaigns.c.id == key,
                campaigns.c.status == "Paused",
            )
            .values(status="Scheduled")
        )
        reason = await billing.enforce(db, user.org, launch=key)
        if reason:
            return JSONResponse({"detail": reason + ". Campaign paused."}, 409)
    if data.status in ("Cancelled", "Paused"):
        await one(
            db,
            sa.select(campaigns)
            .where(scoped(campaigns, user), campaigns.c.id == key)
            .with_for_update(),
        )
        await phone.close_calls(
            db, user.org, calls.c.campaign_id == key, "Campaign " + data.status
        )
    return await one(
        db,
        campaigns.update()
        .where(
            scoped(campaigns, user),
            campaigns.c.id == key,
            campaigns.c.status != "Cancelled",
        )
        .values(status=data.status)
        .returning(campaigns),
    )


@api.post("/knowledge/preview/{kind}")
async def preview_document(
    kind: Literal["txt", "pdf", "docx"], request: Request, user: User
):
    permit(user, admin, manager)
    return await knowledge.preview(request, kind)


@api.get("/knowledge")
async def list_documents(db: DB, user: User):
    permit(user, admin, manager)
    return await knowledge.listing(db, user.org)


@api.post("/knowledge/search")
async def search_documents(query: Annotated[Name, Body()], db: DB, user: User):
    permit(user, admin, manager)
    return list(
        await db.scalars(
            knowledge.current(user.org).where(
                knowledge.v.c.content.icontains(query, autoescape=True)
            )
        )
    )


@api.get("/knowledge/{key}")
async def read_document(key: int, db: DB, user: User, version: int | None = None):
    permit(user, admin, manager)
    return await knowledge.revision(db, user.org, key, version)


@api.post("/knowledge")
async def add_document(data: knowledge.Document, db: DB, user: User):
    permit(user, admin, manager)
    return await knowledge.save(db, user, data)


@api.put("/knowledge/{key}")
async def update_document(key: int, data: knowledge.Document, db: DB, user: User):
    permit(user, admin, manager)
    return await knowledge.save(db, user, data, key)


@api.post("/knowledge/{key}/reindex")
async def index_document(key: int, db: DB, user: User):
    permit(user, admin, manager)
    return await knowledge.rebuild(db, user, key)


@api.delete("/knowledge/{key}")
async def remove_document(key: int, db: DB, user: User):
    permit(user, admin, manager)
    table = knowledge.d
    await one(
        db,
        table.delete()
        .where(scoped(table, user), table.c.id == key)
        .returning(table.c.id),
    )


@api.delete("/appointments/{key}")
async def remove_meeting(key: int, db: DB, user: User):
    permit(user, admin, manager, sales)
    await automation.cancel_meeting(db, user.org, key)


@api.delete("/{resource}/{key}")
async def delete(
    resource: Literal["agents", "leads", "campaigns"], key: int, db: DB, user: User
):
    permit(user, admin, manager)
    table = {"agents": agents, "leads": leads, "campaigns": campaigns}[resource]
    if table is leads:
        await phone.revoke(db, await phone.lead(db, user.org, key), False)
    elif table is campaigns:
        await phone.close_calls(
            db, user.org, calls.c.campaign_id == key, "Campaign removed"
        )
    if table is agents:
        await phone.close_calls(db, user.org, calls.c.agent_id == key, "Agent removed")
        await db.execute(
            sa.select(organizations)
            .where(organizations.c.id == user.org)
            .with_for_update()
        )
        if (
            await db.scalar(
                sa.select(sa.func.count())
                .select_from(agents)
                .where(scoped(agents, user))
            )
            <= 1
        ):
            raise HTTPException(409, "Keep at least one agent")
    await one(
        db,
        table.delete()
        .where(scoped(table, user), table.c.id == key)
        .returning(table.c.id),
    )


@api.post("/voice/telugu")
async def studio_speech(data: telugu_tts.Speech, user: User):
    if not telugu_tts.available():
        raise HTTPException(503, "Telugu voice unavailable")
    try:
        wav = await app.state.telugu.render(data)
    except BlockingIOError:
        raise HTTPException(429, "Speech worker busy") from None
    except (OSError, ValueError, EOFError):
        raise HTTPException(503, "Telugu voice unavailable") from None
    return Response(
        wav, media_type="audio/wav", headers={"Cache-Control": "private, no-store"}
    )


@api.get("/voice")
async def voice_status(user: User):
    async with engine.begin() as db:
        cfg, used = await engines.read(db, user.org)
    cloud = (
        cfg.llm == "Gemini"
        and cfg.enabled
        and used < cfg.limit
        and bool(engines.key(user.org, "GEMINI"))
    )
    return {
        "teluguVoices": telugu_tts.VOICES if telugu_tts.available() else [],
        "model": cfg.gemini if cloud else cfg.local,
        "ready": cloud
        or (
            (cfg.fallback or cfg.llm == "Ollama")
            and await voice.Ollama(cfg.local).ready()
        ),
    }


@api.post("/voice/turn")
async def voice_turn(turn: voice.Turn, user: User, db: DB):
    agent = await one(
        db, sa.select(agents).where(scoped(agents, user), agents.c.id == turn.agent_id)
    )
    company = await db.scalar(
        sa.select(organizations.c.name).where(organizations.c.id == user.org)
    )
    cfg, _ = await engines.read(db, user.org)
    if cfg.language != "Agent" and not turn.history:
        turn.language = cfg.language
    await memory.apply(db, user, turn)
    result = await knowledge.answer(db, user.org, turn, agent=agent, company=company)
    return StreamingResponse(
        (
            knowledge.reply(turn, result)
            if result
            else voice.respond(
                turn,
                agent,
                company,
                billing.MeteredModel(engines.Route(user.org, cfg, {}), user.org),
            )
        ),
        media_type="application/x-ndjson",
        headers={"X-Accel-Buffering": "no"},
    )


@api.get("/calls")
async def call_history(db: DB, user: User):
    permit(user, admin, manager)
    await phone.sweep(db, user.org)
    return await phone.snapshot(db, user.org, True)


@api.post("/calls/permission/{key}")
async def permission(key: int, db: DB, user: User):
    permit(user, admin, manager)
    return await phone.grant(db, user, key)


@api.get("/telephony")
async def configuration(db: DB, user: User):
    permit(user, admin)
    record = (
        await db.execute(
            sa.select(phone_settings).where(phone_settings.c.org == user.org)
        )
    ).first()
    return {
        "config": record.config if record else plivo.Settings().model_dump(),
        "stopped": bool(record and record.stopped),
        "credentials": bool(plivo.credentials(user.org)),
    }


@api.put("/telephony")
async def configure_phone(data: plivo.Settings, db: DB, user: User):
    permit(user, admin)
    await billing.lock(db, user.org)
    config = data.model_dump()
    await db.execute(
        insert(phone_settings)
        .values(org=user.org, config=config)
        .on_conflict_do_update(index_elements=["org"], set_={"config": config})
    )
    return await configuration(db, user)


@api.post("/telephony/check")
async def check_connection(db: DB, user: User):
    view = await configuration(db, user)
    return {"message": await plivo.check(user.org, view["config"]["provider"])}


@api.post("/telephony/preview")
async def preview_phone(target: Annotated[str, Body()], db: DB, user: User):
    view = await configuration(db, user)
    try:
        plivo.dial_preview(
            user.org, plivo.Settings(**view["config"]), target, view["stopped"]
        )
    except PermissionError:
        raise HTTPException(403, "Not an authorized internal test destination")
    return {"message": "Internal number allowed for preview. No call placed."}


@api.post("/telephony/stop")
async def block_calls(stopped: Annotated[bool, Body(strict=True)], db: DB, user: User):
    permit(user, admin)
    await billing.lock(db, user.org)
    await db.execute(
        insert(phone_settings)
        .values(org=user.org, config=plivo.Settings().model_dump(), stopped=stopped)
        .on_conflict_do_update(index_elements=["org"], set_={"stopped": stopped})
    )
    if stopped:
        await phone.close_calls(db, user.org, sa.true(), "Emergency stop")
    return await configuration(db, user)


@api.post("/calls")
async def start_simulation(data: phone.Start, db: DB, user: User):
    permit(user, admin, manager)
    await billing.lock(db, user.org)
    if await db.scalar(
        sa.select(phone_settings.c.stopped).where(phone_settings.c.org == user.org)
    ):
        raise HTTPException(
            409,
            "Emergency stop active. An admin can resume simulations in Integrations.",
        )
    if data.campaign_id is not None:
        reason = await billing.enforce(db, user.org, launch=data.campaign_id)
        if reason:
            return JSONResponse({"detail": reason + ". Campaign paused."}, 409)
    return await phone.start(db, user, data)


@api.post("/calls/stop-all")
async def stop_all(db: DB, user: User):
    permit(user, admin, manager)
    await phone.close_calls(db, user.org, sa.true(), "Emergency stop")
    await billing.enforce(db, user.org)


@api.post("/calls/{key}")
async def operate(key: int, data: phone.Action, db: DB, user: User):
    permit(user, admin, manager)
    await phone.control(db, user, key, data)
    await billing.enforce(db, user.org)


api.add_api_websocket_route("/calls/live/{org}", phone.monitor)
api.add_api_websocket_route("/calls/media/{org}/{key}", phone.bridge)


@api.get("/automation/alerts")
async def alerts(db: DB, user: User):
    return await automation.alerts(db, user)


@api.get("/automation")
async def automation_board(db: DB, user: User):
    return await automation.board(db, user.org)


@api.post("/appointments")
async def new_meeting(data: automation.Appointment, db: DB, user: User):
    permit(user, admin, manager, sales)
    return await automation.plan(db, user.org, data)


@api.put("/appointments/{key}")
async def move_meeting(key: int, data: automation.Appointment, db: DB, user: User):
    permit(user, admin, manager, sales)
    return await automation.plan(db, user.org, data, key)


@api.post("/follow-ups")
async def create_task(data: automation.FollowUp, db: DB, user: User):
    permit(user, admin, manager, sales)
    await automation.follow(db, user.org, data)


@api.post("/follow-ups/{key}")
async def update_task(key: int, data: automation.Decision, db: DB, user: User):
    permit(user, admin, manager)
    await automation.decide(db, user.org, key, data.action)


@api.put("/leads/{key}/qualification")
async def qualify(key: int, data: automation.Customer, db: DB, user: User):
    permit(user, admin, manager, sales)
    item = await phone.lead(db, user.org, key)
    await phone.eligible(db, item)
    await db.execute(
        leads.update()
        .where(scoped(leads, user), leads.c.id == key)
        .values(**data.model_dump())
    )
    if (
        data.qualification == "Not interested"
        or item.preferred_channel != data.preferred_channel
    ):
        await automation.cancel_pending(db, user.org, automation.tasks.c.lead_id == key)


@api.get("/reports")
async def aggregate(
    db: DB,
    user: User,
    start: date | None = None,
    end: date | None = None,
    agent: int | None = None,
    campaign: int | None = None,
    language: voice.Language | None = None,
):
    return await reporting.report(db, user.org, start, end, agent, campaign, language)


@api.get("/billing")
async def billing_view(db: DB, user: User):
    permit(user, admin, manager)
    return await billing.overview(db, user.org)


@api.put("/billing")
async def configure_prices(data: billing.Settings, db: DB, user: User):
    permit(user, admin)
    await billing.configure(db, user.org, data)
    return await billing.overview(db, user.org)


@api.put("/billing/campaign/{key}")
async def set_budget(
    key: int, amount: Annotated[int, Body(ge=0, le=999999999)], db: DB, user: User
):
    permit(user, admin)
    await billing.lock(db, user.org)
    item = await one(
        db,
        sa.select(campaigns)
        .where(scoped(campaigns, user), campaigns.c.id == key)
        .with_for_update(),
    )
    await db.execute(
        campaigns.update()
        .where(scoped(campaigns, user), campaigns.c.id == key)
        .values(details={**item.details, "Budget": str(amount)})
    )
    await billing.enforce(db, user.org)
    return await billing.overview(db, user.org)


@api.get("/engine")
async def engine_view(db: DB, user: User):
    permit(user, admin)
    cfg, used = await engines.read(db, user.org)
    return dict(
        config=cfg,
        used=used,
        developer=engines.developer(user),
        keys={v: bool(engines.key(user.org, v)) for v in ["GEMINI", "SARVAM"]},
    )


@api.put("/engine")
async def engine_save(data: engines.Config, db: DB, user: User):
    permit(user, admin)
    if data.enabled and (
        not data.limit or not all(engines.key(user.org, v) for v in data.vendors())
    ):
        raise HTTPException(
            422, "Set the monthly limit and required server credentials first."
        )
    await engines.save(db, user.org, data)
    return await engine_view(db, user)


@api.post("/engine/check")
async def engine_check(db: DB, user: User):
    permit(user, admin)
    cfg, _ = await engines.read(db, user.org)
    return await engines.check(user.org, cfg)


@api.get("/engine/performance")
async def engine_performance(user: User):
    permit(user, admin)
    if not engines.developer(user):
        raise HTTPException(403, "Developer only")
    return engines.dashboard(user.org)


@api.get("/voice/preferences")
async def get_preferences(db: DB, user: User):
    return await memory.load(db, user)


@api.put("/voice/preferences")
async def set_preferences(data: memory.Preferences, db: DB, user: User):
    return await memory.save(db, user, data)


app.include_router(api)
