import asyncio, time, base64, hmac
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import httpx, pytest
from app import realtime, plivo, dialogue
from app.line import Line
from app.telephony import echo


def test_partial(monkeypatch):
    monkeypatch.setattr(realtime.media.stt, "transcribe", lambda *_: "Need a website")

    async def run():
        p = realtime.Preview()
        publish = AsyncMock()
        p.feed(bytes(48000), "English", publish)
        assert not p.task
        p.feed(b"ab" * 24000, "English", publish)
        await p.task
        publish.assert_awaited_once_with(dict(event="partial", text="Need a website"))
        p.reset()
        assert p.last == 0 and p.abort.is_set()

    asyncio.run(run())


def test_queue(monkeypatch):
    monkeypatch.setattr(realtime.media, "synthesize", lambda *_: b"a")

    async def run():
        sent = []
        delivered = asyncio.Event()

        async def send(data):
            sent.append(data)
            delivered.set()

        stream = NS(frames=lambda _: [{}], clear=lambda: "clear")
        q = realtime.SpeechQueue(
            stream,
            send,
            AsyncMock(side_effect=[True, False]),
            AsyncMock(),
            time.monotonic(),
            {},
            "Auto",
        )
        q.push("First.", 1)
        await asyncio.wait_for(delivered.wait(), 1)
        assert "firstAudioMs" in sent[0]["timings"]
        q.push("Stale.", 1)
        await q.finish()
        assert sent[1:] == ["clear"]
        await q.cancel()

    asyncio.run(run())


@pytest.mark.parametrize("codec", ["mulaw", "alaw", "pcm16"])
def test_impairments(codec):
    raw = b"ab" * 640
    packets = list(Line(codec, 80, noise=30).packets(raw))
    assert [t for t, _ in packets] == [80, 100]
    assert len(packets[0][1]) == 640 and packets[0][1] != raw[:640]
    assert Line(codec, loss=1).render(raw) == bytes(len(raw))
    with pytest.raises(ConnectionError):
        Line(codec, disconnect_ms=20).render(raw)


def test_account(monkeypatch):
    monkeypatch.setenv("RREX_PLIVO_12_AUTH_ID", "test12345")
    monkeypatch.setenv("RREX_PLIVO_12_AUTH_TOKEN", "fake")

    def account(req):
        assert (
            req.method == "GET"
            and req.url.host == "api.plivo.com"
            and req.headers["authorization"].startswith("Basic ")
        )
        return httpx.Response(200, json={"auth_id": "test12345"})

    assert "authenticated" in asyncio.run(
        plivo.check(12, "Plivo", httpx.MockTransport(account))
    )
    url = "https://example.org/"
    sig = base64.b64encode(
        hmac.digest(b"k", (url + "A1B2.n").encode(), "sha256")
    ).decode()
    assert plivo.verify_v3(url, dict(B="2", A="1"), "n", sig, "k")
    assert not plivo.verify_v3(url, {}, "n", sig, "k")
    assert "bidirectional" in plivo.stream_xml("wss://example.org", "PCM 16000")
    assert plivo.playback(b"a", "G711 mu-law")["media"]["payload"] == "YQ=="


def test_conversation_repairs():
    history = []

    def ask(text, lang="English"):
        reply = dialogue.route(
            NS(text=text, history=history), lang, NS(name="A"), "Demo"
        )
        history.extend(
            [NS(role="user", content=text), NS(role="assistant", content=reply)]
        )
        return reply

    assert ask("Wait!") != ask("Wait!")
    assert "budget" in ask("discount?")
    assert "quote" in ask("discount?")
    assert "సమయం" in ask("call cheyandi", "Telugu") or "టైమ్" in history[-1].content
    assert "Maya" in ask("Actually, my name is Maya")
    assert "Riya" in ask("Correction, my name is Riya")
    assert "Riya" in ask("what is my name?")
    assert ask("no more calls") == dialogue.LINES["stop"][0]
    assert echo("How may I help", [dict(by="AI", text="How may I help?")])
    assert not echo("Stop", [dict(by="AI", text="Stop")])


def test_discount_preserves_approved_knowledge(monkeypatch):
    from app import knowledge

    approved = NS(
        body="Please contact the sales desk.",
        document_id=5,
        title="Offers",
        version=1,
        position=0,
    )
    monkeypatch.setattr(knowledge, "retrieve", AsyncMock(return_value=approved))
    turn = NS(
        language="English", agent_id=1, text="What discounts are available?", history=[]
    )
    result = asyncio.run(
        knowledge.answer(None, 1, turn, agent=NS(name="A"), company="Demo")
    )
    assert result["sentence"] == approved.body and result["source"]["id"] == 5


def test_cancelled_preview_skips_decoder(monkeypatch):
    monkeypatch.setattr(
        realtime.media, "recognizer", lambda *_: pytest.fail("stale decode")
    )
    assert realtime.media.stt.transcribe(b"ab" * 8000, "Hindi", lambda: True) == ""


def test_phone_barge_in():
    from app.line import interrupt_playback

    reply = bytes(32000)
    line = Line("mulaw", 80)
    assert interrupt_playback(line, reply, b"ab" * 640, 200) == (None, reply)
    assert interrupt_playback(line, reply, b"ab" * 960, 200) == (420, reply[: 420 * 32])
