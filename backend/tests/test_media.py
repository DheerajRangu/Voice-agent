from app.media import AgentStream
import pytest, base64


@pytest.mark.parametrize("rate", [8000, 16000, 24000])
def test_exotel_frames(rate):
    s = AgentStream("sim-2")
    s.read(
        dict(
            event="start",
            stream_sid=s.sid,
            start=dict(
                stream_sid=s.sid,
                call_sid=s.sid,
                media_format=dict(encoding="base64", sample_rate=str(rate)),
            ),
        )
    )
    body = bytes(rate // 25)
    frame = dict(
        event="media",
        stream_sid=s.sid,
        media=dict(chunk="1", payload=base64.b64encode(body).decode()),
    )
    assert s.read(frame) == body
    with pytest.raises(ValueError):
        s.read(frame)
    with pytest.raises(ValueError):
        s.read(dict(frame, stream_sid="other"))
    with pytest.raises(ValueError):
        s.read(dict(frame, media=dict(chunk=2, payload="bad")))
    assert len(list(s.frames(body * 10))) == 2
    assert s.clear() == dict(event="clear", stream_sid=s.sid)


def test_audio_routing_and_loop(monkeypatch):
    from app import media
    from types import SimpleNamespace

    assert [media.locale(x) for x in ("హలో", "नमस्ते", "Hello")] == [
        "te_IN",
        "hi_IN",
        "en_IN",
    ]
    assert media.stt.transcribe(bytes(16000), "English") == ""
    line = "What are your support hours?"
    fake = SimpleNamespace(transcribe=lambda *a, **kw: [SimpleNamespace(text=line)] * 3)
    monkeypatch.setattr(media, "recognizer", lambda path: fake)
    assert media.stt.transcribe(b"\x00\x10" * 8000, "English") == line


def test_carrier_lifecycle_and_legacy():
    from app.carrier import advance, outcome
    from types import SimpleNamespace

    assert advance("Busy", "Busy") == "Busy"
    with pytest.raises(ValueError):
        advance("Cancelled", "Connected")
    old = SimpleNamespace(
        status="Ended", transcript=[], operator=None, reason="Emergency stop"
    )
    assert outcome(old) == "Cancelled"
    old.transcript = [{}]
    assert outcome(old) == "Completed"
    old.status, old.reason = "Failed", "No answer"
    assert outcome(old) == "No Answer"


def test_only_static_phrases_are_cached(monkeypatch):
    from app import media, voice

    calls = []
    media._phrase.cache_clear()
    monkeypatch.setattr(media.tts, "render", lambda text: calls.append(text))
    try:
        for _ in range(2):
            media.synthesize("A private answer")
            media.synthesize(voice.SAFE[1])
        assert calls.count("A private answer") == 2
        assert calls.count(voice.SAFE[1]) == 1
    finally:
        media._phrase.cache_clear()


def test_provider_events():
    from app.carrier import Event, CallBinding
    from datetime import datetime, timezone, timedelta
    from dataclasses import replace

    first = Event("sample", "a", "Inbound", "Ringing", datetime.now(timezone.utc))
    state = CallBinding.begin(first)
    second = replace(
        first,
        phase="Connected",
        event_id="b",
        occurred=first.occurred + timedelta(seconds=1),
    )
    state = state.apply(second)
    assert (
        state.phase == "Connected"
        and state.apply(second) == state
        and state.apply(first) == state
    )
    with pytest.raises(ValueError):
        state.apply(replace(second, external_id="another"))
    outbound = CallBinding.begin(replace(first, direction="Outbound", phase="Queued"))
    assert (
        outbound.apply(replace(second, direction="Outbound", phase="Dialling")).phase
        == "Dialling"
    )


def test_malformed_speech():
    from app.media import usable

    assert not usable("Nakuma Shapo Kosaam website 依靠室")
    assert not usable("నారరరరరరరరరరరరరర")
    assert not usable("[BLANK_AUDIO]")
    assert usable("నాకు website కావాలి")
    assert usable("Mujhe website chahiye")


def test_language_model_choice(monkeypatch, tmp_path):
    from app import media

    monkeypatch.setattr(media, "MODELS", tmp_path)
    monkeypatch.delenv("RREX_WHISPER_MODEL", raising=False)
    assert media.model_path("Telugu").name == "ggml-tiny.bin"
    for lang, name in media.PREFERRED.items():
        (tmp_path / name).touch()
        assert media.model_path(lang).name == name
    monkeypatch.setenv("RREX_WHISPER_MODEL", "custom.bin")
    assert media.model_path("English").name == "custom.bin"
