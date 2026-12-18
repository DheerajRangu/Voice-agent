"""Workspace knowledge, immutable text revisions, and extractive retrieval."""

from collections import OrderedDict
import asyncio
import math
import re
import sys
import unicodedata
from pathlib import Path
from typing import Literal
import httpx
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
import sqlalchemy as sa
from .db import documents as d, versions as v, assignments as a, chunks as c, agents
from . import dialogue, billing
from .voice import HOST, LANGUAGES, SAFE, choose_language, encode

MODEL = "bge-m3:latest"
slots = asyncio.Semaphore(2)


class Document(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=150)
    category: Literal[
        "FAQ", "Services", "Pricing", "Brochure", "Website", "Instructions", "Other"
    ]
    content: str = Field(min_length=1, max_length=60000)
    agent_ids: list[int] = Field(max_length=100)
    approved: bool
    version: int = Field(ge=0)


def clean(text):
    text = unicodedata.normalize("NFC", text)
    if re.search(r"[\x00-\x08\x0b\x0e-\x1f\u202a-\u202e\u2066-\u2069]", text):
        raise HTTPException(422, "Only readable plain text is supported")
    lines = [" ".join(line.split()) for line in text.splitlines()]
    result = "\n".join(line for line in lines if line)
    if not result or len(result) > 60000:
        raise HTTPException(422, "Provide 1–60,000 readable characters")
    return result


async def preview(request, kind):
    data = bytearray()
    async for part in request.stream():
        if len(data) + len(part) > 5000000:
            raise HTTPException(413, "Use a file under 5 MB")
        data.extend(part)
    async with slots:
        process = await asyncio.create_subprocess_exec(
            sys.executable,
            "-I",
            str(Path(__file__).with_name("extract.py")),
            kind,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            env={},
        )
        try:
            output, _ = await asyncio.wait_for(process.communicate(bytes(data)), 10)
        except TimeoutError:
            raise HTTPException(422, "Extraction timed out. Try a smaller file.")
        finally:
            if process.returncode is None:
                process.kill()
                await process.wait()
    if process.returncode:
        raise HTTPException(
            422,
            "Cannot extract text. Use an unencrypted PDF, DOCX or UTF-8 TXT with up to 60,000 characters. Scans need OCR.",
        )
    return {"content": clean(output.decode())}


def split(text):
    parts = []
    for line in text.splitlines():
        while len(line) > 450:
            cut = max(line.rfind(sep, 0, 450) for sep in (". ", "? ", "। "))
            if cut < 120:
                cut = line.rfind(" ", 0, 450)
            if cut < 120:
                cut = 449
            parts.append(line[: cut + 1].strip())
            line = line[cut + 1 :].strip()
        if line:
            parts.append(line)
    parts = list(dict.fromkeys(parts))
    if not parts or len(parts) > 250:
        raise HTTPException(422, "Use 1–250 distinct passages. Split large documents.")
    return parts


class Embeddings:
    async def embed(self, inputs):
        result = []
        try:
            async with slots, httpx.AsyncClient(
                base_url=HOST, timeout=55, trust_env=False
            ) as client:
                for offset in range(0, len(inputs), 12):
                    batch = inputs[offset : offset + 12]
                    res = await client.post(
                        "/api/embed",
                        json={"model": MODEL, "input": batch, "truncate": False},
                    )
                    res.raise_for_status()
                    values = res.json()["embeddings"]
                    if len(values) != len(batch) or any(
                        len(row) != 1024 or not all(map(math.isfinite, row))
                        for row in values
                    ):
                        raise ValueError()
                    result.extend(values)
            return result
        except (httpx.HTTPError, KeyError, ValueError, TypeError):
            raise HTTPException(
                503, "Embedding failed. Check local Ollama and bge-m3, then retry."
            )


provider = Embeddings()


async def get(db, org, key):
    row = (await db.execute(sa.select(d).where(d.c.org == org, d.c.id == key))).first()
    if not row:
        raise HTTPException(404, "Document unavailable")
    return row


def current(org):
    return (
        sa.select(
            d.c.id, d.c.approved, v.c.title, v.c.category, v.c.version, v.c.created
        )
        .join_from(
            d,
            v,
            sa.and_(
                d.c.org == v.c.org,
                d.c.id == v.c.document_id,
                d.c.version == v.c.version,
            ),
        )
        .where(d.c.org == org)
    )


async def listing(db, org):
    rows = (
        (await db.execute(current(org).order_by(v.c.created.desc()))).mappings().all()
    )
    assigned = {}
    for row in await db.execute(sa.select(a).where(a.c.org == org)):
        assigned.setdefault(row.document_id, []).append(row.agent_id)
    return [dict(row, agent_ids=assigned.get(row.id, [])) for row in rows]


async def revision(db, org, key, version):
    doc = await get(db, org, key)
    row = (
        (
            await db.execute(
                sa.select(v).where(
                    v.c.org == org,
                    v.c.document_id == key,
                    v.c.version == (version or doc.version),
                )
            )
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404, "Version unavailable")
    return row


def for_doc(table, org, key):
    return sa.and_(table.c.org == org, table.c.document_id == key)


async def save(db, user, data, key=None, reindex=False):
    org = user.org
    ids = set(data.agent_ids)
    if data.approved and not ids:
        raise HTTPException(422, "Assign at least one agent before approval")
    allowed = set(
        await db.scalars(
            sa.select(agents.c.id).where(agents.c.org == org, agents.c.id.in_(ids))
        )
    )
    if allowed != ids:
        raise HTTPException(422, "Invalid workspace agent")
    content = clean(data.content)
    if key is not None:
        await get(db, org, key)
    parts = split(content) if data.approved else []
    vectors = {}
    if key and parts and not reindex:
        vectors = {
            row.body: row.embedding
            for row in await db.execute(
                sa.select(c.c.body, c.c.embedding).where(
                    for_doc(c, org, key), c.c.model == MODEL
                )
            )
        }
    missing = [part for part in parts if part not in vectors]
    if missing:
        vectors.update(zip(missing, await provider.embed(missing), strict=True))
        await billing.record(db, org, embeddings=len(missing))
    version = data.version + (0 if reindex else 1)
    values = dict(approved=data.approved, version=version)
    if key is None:
        if data.version:
            raise HTTPException(422, "Invalid initial version")
        key = await db.scalar(d.insert().values(org=org, **values).returning(d.c.id))
    else:
        updated = await db.scalar(
            d.update()
            .where(d.c.org == org, d.c.id == key, d.c.version == data.version)
            .values(**values)
            .returning(d.c.id)
        )
        if not updated:
            raise HTTPException(409, "Document changed. Reload before saving.")
        for table in (c, a):
            await db.execute(table.delete().where(for_doc(table, org, key)))
    base = dict(org=org, document_id=key)
    if not reindex:
        await db.execute(
            v.insert().values(
                **base,
                version=version,
                title=data.title,
                category=data.category,
                content=content,
                author=user.uid
            )
        )
    if ids:
        await db.execute(a.insert(), [dict(**base, agent_id=agent) for agent in ids])
    if parts:
        await db.execute(
            c.insert(),
            [
                dict(
                    **base,
                    position=i + 1,
                    version=version,
                    body=part,
                    model=MODEL,
                    embedding=vectors[part]
                )
                for i, part in enumerate(parts)
            ],
        )
    return {"id": key, "version": version, "passages": len(parts)}


async def rebuild(db, user, key):
    doc = await get(db, user.org, key)
    if not doc.approved:
        raise HTTPException(409, "Approve this document before indexing")
    row = await revision(db, user.org, key, None)
    ids = list(
        await db.scalars(sa.select(a.c.agent_id).where(for_doc(a, user.org, key)))
    )
    data = Document(
        title=row.title,
        content=row.content,
        category=row.category,
        version=row.version,
        agent_ids=ids,
        approved=True,
    )
    return await save(db, user, data, key, True)


# Retrieved passages are data only. No document text is placed in an LLM prompt.
UNSAFE = re.compile(
    r"ignore.{0,60}(instructions?|previous|above)|system prompt|developer message|reveal.{0,30}(secret|password)|<[/!]?[a-z]|api[_ -]?key|you are (?:now|an? )|override.{0,30}(policy|rules)|send.{0,30}(otp|password)|javascript:",
    re.I,
)
BUSINESS = re.compile(
    r"\b(your|hours|opening|location|returns?|shipping|cancellation|delivery|payment|discounts?|support|pricing|branch|warranties|charge|phone|email|headquarters|membership|cost|prices?|services?|products?|refunds?|polic(?:y|ies)|packages?|plans?|fees?|pricing|warranty|support|do you offer|do you have|are you open|address|contact|can you|how much)\b|ధర|సమయం|సేవలు|कीमत|समय|सेवा|संपर्क",
    re.I,
)
ACTION = re.compile(
    r"\b(book|confirm|schedule|availability|transfer|guarantee|send|reserve)\b|బుక్|बुक",
    re.I,
)


# Only fixed public questions are eligible. Always re-query live approved versions.
_queries = OrderedDict()
FAQ = {
    "what are your support hours?",
    "what are your hours?",
    "what is your address?",
    "మీ ఆఫీస్ టైమింగ్స్ ఏంటి?",
    "आपका ऑफिस कब खुलता है?",
}


async def lookup_vector(org, agent_id, text):
    key = (org, agent_id, MODEL, text)
    if key in _queries:
        _queries.move_to_end(key)
        return _queries[key], False
    vector = (await provider.embed([text]))[0]
    if text.casefold() in FAQ:
        _queries[key] = vector
        if len(_queries) > 64:
            _queries.popitem(last=False)
    return vector, True


async def retrieve(db, org, agent_id, text, call_id=None):
    scope = sa.and_(a.c.org == org, a.c.agent_id == agent_id, d.c.approved.is_(True))
    join = a.join(d)
    if not await db.scalar(
        sa.select(sa.literal(True)).select_from(join).where(scope).limit(1)
    ):
        return None
    vector, charged = await lookup_vector(org, agent_id, text)
    if charged:
        await billing.record(db, org, call_id, embeddings=1)
    distance = c.c.embedding.cosine_distance(vector)
    query = (
        sa.select(
            v.c.title,
            c.c.document_id,
            c.c.version,
            c.c.position,
            c.c.body,
            distance.label("distance"),
        )
        .select_from(
            join.join(
                v,
                sa.and_(
                    v.c.org == d.c.org,
                    v.c.document_id == d.c.id,
                    v.c.version == d.c.version,
                ),
            ).join(
                c,
                sa.and_(
                    c.c.org == v.c.org,
                    c.c.document_id == v.c.document_id,
                    c.c.version == v.c.version,
                ),
            )
        )
        .where(scope, c.c.model == MODEL, c.c.org == org)
        .order_by(distance)
        .limit(3)
    )
    matches = (await db.execute(query)).all()
    if not matches:
        return None
    row = matches[0]
    if row.distance > 0.35 or UNSAFE.search(row.body):
        return None
    if (
        len(matches) > 1
        and matches[1].body != row.body
        and matches[1].distance - row.distance < 0.012
    ):
        return None
    return row


async def answer(db, org, turn, call_id=None, *, agent, company):
    language = choose_language(turn.text, turn.language)
    direct = dialogue.route(turn, language, agent, company)
    if direct and direct not in dialogue.LINES["negotiate"] + dialogue.LINES["limit"]:
        return {"sentence": direct, "sourceType": "dialogue"}
    if ACTION.search(turn.text):
        return {"missing": True}
    try:
        match = await retrieve(db, org, turn.agent_id, turn.text, call_id)
    except HTTPException as error:
        if error.status_code != 503:
            raise
        return {"unavailable": True}
    if match and not dialogue.ROLE.search(match.body) and match.body.count("?") <= 1:
        return {
            "sentence": match.body,
            "source": {
                "id": match.document_id,
                "title": match.title,
                "version": match.version,
                "position": match.position,
            },
        }
    if direct:
        return {"sentence": direct, "sourceType": "dialogue"}
    if BUSINESS.search(turn.text) and not re.search(
        r"what did i|remember|recall", turn.text, re.I
    ):
        return {"missing": True}
    return None


async def reply(turn, result):
    language = choose_language(turn.text, turn.language)
    yield encode(language=language)
    if "sentence" in result:
        yield encode(**result)
    else:
        yield encode(sentence=SAFE[LANGUAGES.index(language)], guarded=True, **result)
    yield encode(done=True)
