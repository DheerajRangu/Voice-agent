import asyncio, base64
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import httpx, pytest
from fastapi import HTTPException
from test_api import register, TestClient, app
from app import engines as e, media, knowledge, dialogue, realtime
from app.db import engine


def test_engine_settings(monkeypatch):
    asyncio.run(engine.dispose(close=False))
    with TestClient(app) as c:
        register(c)
        org = int(c.headers["x-workspace"])
        path = "/api/engine"
        assert c.get(path).json()["config"]["mode"] == "Local"
        assert c.get(path + "/performance").status_code == 403
        assert c.put(path, json={"key": "example"}).status_code == 422
        cfg = dict(mode="Hybrid", llm="Gemini", enabled=True, limit=1)
        monkeypatch.setenv(f"RREX_GEMINI_{org}_KEY", "")
        assert c.put(path, json=cfg).status_code == 422
        monkeypatch.setenv(f"RREX_GEMINI_{org}_KEY", "not-a-real-key")
        r = c.put(path, json=cfg)
        assert r.status_code == 200 and "not-a-real-key" not in r.text

        async def capped():
            results = await asyncio.gather(
                *(e.reserve(org, e.Config(**cfg), "GEMINI") for _ in range(2)),
                return_exceptions=True,
            )
            assert sum(isinstance(x, ValueError) for x in results) == 1

        c.portal.call(capped)
        assert c.put(path, json=cfg).json()["used"] == 1
        assert c.put(path, json={}).json()["config"]["enabled"] is False
        uid = c.get("/api/workspace").json()["uid"]
        monkeypatch.setenv("RREX_DEVELOPER_IDS", str(uid))
        e.record(org, 2, {"model": "Test", "firstAudioMs": 41})
        assert (
            c.get(path + "/performance").json()["comparison"]["Test"]["medianMs"] == 41
        )


def test_cloud_contract(monkeypatch):
    raw = b"ab" * 400

    def handle(req):
        if req.url.host == "generativelanguage.googleapis.com":
            assert req.headers["x-goog-api-key"] == "fake"
            return httpx.Response(
                200,
                text='data: {"candidates":[{"content":{"parts":[{"text":"Hello"}]}}]}\n\n',
            )
        assert (
            req.url.host == "api.sarvam.ai"
            and req.headers["api-subscription-key"] == "fake"
        )
        if req.url.path == "/speech-to-text":
            assert b"RIFF" in req.content and b"saaras:v4" in req.content
            return httpx.Response(200, json={"transcript": "Hello"})
        assert b"bulbul:v4-flash" in req.content
        return httpx.Response(
            200, json={"audios": [base64.b64encode(e.wav(raw)).decode()]}
        )

    monkeypatch.setattr(
        e, "client", lambda: httpx.AsyncClient(transport=httpx.MockTransport(handle))
    )
    monkeypatch.setattr(e, "reserve", AsyncMock(return_value="fake"))

    async def run():
        route = e.Route(
            3,
            e.Config(
                mode="Cloud",
                llm="Gemini",
                stt="Sarvam",
                tts="Sarvam",
                enabled=True,
                limit=5,
            ),
            {},
        )
        assert await route.recognize(raw, "English") == "Hello"
        assert await route.render("Hello", "Auto") == raw
        assert [
            v
            async for v in route.stream(
                [dict(role="system", content="Assist"), dict(role="user", content="Hi")]
            )
        ] == ["Hello"]

    asyncio.run(run())


def test_disabled_no_dispatch(monkeypatch):
    monkeypatch.setattr(e, "client", lambda: pytest.fail("Network"))
    monkeypatch.setattr(media.stt, "transcribe", lambda *_: "Local")
    route = e.Route(4, e.Config(mode="Hybrid", stt="Sarvam"), {})
    assert asyncio.run(route.recognize(b"x", "Hindi")) == "Local"
    assert route.t["fallback"]
    route.cfg.fallback = False
    with pytest.raises(ValueError):
        asyncio.run(route.recognize(b"x", "Hindi"))


def test_tenant_cache(monkeypatch):
    embed = AsyncMock(return_value=[[1]])
    monkeypatch.setattr(knowledge.provider, "embed", embed)

    async def run():
        for org in [-77, -77, -78]:
            await knowledge.lookup_vector(org, 1, "What are your hours?")
            await knowledge.lookup_vector(org, 1, "My name is Priya")

    asyncio.run(run())
    assert embed.await_count == 5


def test_cancel_upstream():
    closed = []

    async def stalled():
        try:
            await asyncio.sleep(10)
            yield ""
        finally:
            closed.append(True)

    async def run():
        with pytest.raises(HTTPException):
            async for event in realtime.while_current(
                stalled(), AsyncMock(return_value=False)
            ):
                pytest.fail(event)

    asyncio.run(run())
    assert closed


def test_telugu_sales():
    history = []
    for text, expected in [
        ("Naaku oka e-commerce website kavali.", "ప్రొడక్ట్స్"),
        ("Clothing business.", "పేమెంట్స్"),
        ("Budget entha avutundi?", "బడ్జెట్"),
    ]:
        reply = dialogue.route(
            NS(history=history, text=text), "Telugu", NS(name="Bot"), "Demo"
        )
        assert expected in reply and reply.count("?") == 1
        history.extend(
            [NS(role="user", content=text), NS(role="assistant", content=reply)]
        )


@pytest.mark.parametrize("abort", [None, lambda: False])
def test_repeating_decoder(monkeypatch, abort):
    assert media.looping("आ आ आ आ")
    calls = iter(["बज्दाए " * 5, "घर से सामान"])
    monkeypatch.setattr(
        media,
        "recognizer",
        lambda *_: NS(transcribe=lambda *a, **k: [NS(text=next(calls))]),
    )
    assert media.stt.transcribe(b"ab" * 9000, "Hindi", abort) == "घर से सामान"


def test_greeting_isolation(monkeypatch):
    count = []

    def render(text, *_):
        count.append(text)
        return b"audio"

    monkeypatch.setattr(media.tts, "render", render)
    e.greeting.cache_clear()
    for org in [-10, -10, -11]:
        route = e.Route(org, e.Config(), {})
        route.greeting_text = "Company greeting"
        asyncio.run(route.render("Company greeting", "Auto"))
        asyncio.run(route.render("Customer detail", "Auto"))
    e.greeting.cache_clear()
    assert count.count("Company greeting") == 2 and count.count("Customer detail") == 3


@pytest.mark.parametrize("resume", [True, False])
def test_silence_overlap(monkeypatch, resume):
    monkeypatch.setattr(media.stt, "transcribe", lambda *_: "Early")

    async def run():
        route = NS(t={}, cfg=e.Config(), recognize=AsyncMock(return_value="Full"))
        early = realtime.EarlyFinal()
        preview = realtime.Preview()
        data = bytearray()
        for frame in [b"ab" * 320] * 12 + [bytes(640)] * 21:
            data.extend(frame)
            early.feed(data, "English", preview)
        assert early.task
        if resume:
            data.extend(b"ab" * 320)
            early.feed(data, "English", preview)
        assert await early.finish(route, data, "English") == (
            "Full" if resume else "Early"
        )
        assert not early.task
        if not resume:
            assert route.t["overlapMs"] == 220

    asyncio.run(run())


@pytest.mark.parametrize("word", ["वेट्शाएक", "वेट्शाइट"])
def test_uncertain_site_confirmation(word):
    turn = NS(text=f"मुझे अपनी दुकान के लिए {word} चाहिए", history=[])
    agent = NS(name="A")
    reply = dialogue.route(turn, "Hindi", agent, "Demo")
    assert reply == "क्या आप वेबसाइट की बात कर रहे हैं?"
    turn.history = [NS(role="assistant", content=reply)]
    turn.text = "हाँ"
    assert dialogue.route(turn, "Hindi", agent, "Demo") == dialogue.LINES["site"][2]
