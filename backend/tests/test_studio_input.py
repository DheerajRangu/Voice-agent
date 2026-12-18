"""Local-only Studio capture guard and decoder contracts."""

import pytest
from test_api import TestClient, app
from app import studio_input as mic
from types import SimpleNamespace
from collections import deque

PATH = "/api/studio-input/recognize?language=Telugu"
HEADERS = {
    "origin": "http://localhost:5173",
    "sec-fetch-site": "same-origin",
    "x-rrex": "1",
    "content-type": "application/octet-stream",
}
PCM = bytes(640 * 20)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("RREX_STUDIO_MIC", "1")
    monkeypatch.delenv("RREX_TELUGU_ASR", raising=False)
    monkeypatch.delenv("APP_ORIGIN", raising=False)
    monkeypatch.setattr(mic, "recent", deque(maxlen=30))
    with TestClient(
        app,
        base_url="http://localhost:5173",
        client=("127.0.0.1", 53000),
        headers=HEADERS,
    ) as c:
        yield c


def test_local_only(client, monkeypatch):
    for header in [
        {"origin": "https://other.test"},
        {"sec-fetch-site": "cross-site"},
        {"host": "remote.test"},
    ]:
        assert client.post(PATH, content=PCM, headers=header).status_code == 403
    monkeypatch.setenv("APP_ORIGIN", "http://localhost:5173")
    assert client.post(PATH, content=PCM).status_code == 403
    monkeypatch.delenv("APP_ORIGIN")
    monkeypatch.delenv("RREX_STUDIO_MIC")
    assert client.post(PATH, content=PCM).status_code == 403
    assert client.post("/api/studio-input/check", content=b"").json() == {
        "languages": []
    }


@pytest.mark.parametrize("size", [0, 640, 9001, 416640])
def test_studio_frames(client, size):
    assert client.post(PATH, content=bytes(size)).status_code == 400


def test_studio_recognizer(client, monkeypatch):
    def fake(data, language, abort):
        assert data == PCM and language == "Telugu" and not abort()
        return "నాకు వెబ్‌సైట్ కావాలి"

    monkeypatch.setattr(mic.media.stt, "transcribe", fake)
    reply = client.post(PATH, content=PCM)
    assert reply.json() == {"text": "నాకు వెబ్‌సైట్ కావాలి"}
    assert reply.headers["cache-control"] == "no-store"
    monkeypatch.setattr(
        mic.media.stt,
        "transcribe",
        lambda *_: mic.media.Transcript("bye", [SimpleNamespace(probability=0.1)]),
    )
    assert client.post(PATH, content=PCM).json() == {"text": ""}
    with mic.decoder:
        assert client.post(PATH, content=PCM).status_code == 429
    mic.recent.extend([mic.time.monotonic()] * 30)
    assert client.post(PATH, content=PCM).status_code == 429


def test_telugu_hima_local_and_fallback(client, monkeypatch):
    from unittest.mock import AsyncMock

    monkeypatch.setattr(mic.telugu_asr, "available", lambda: True)
    worker = AsyncMock(return_value="ఒక website కావాలి")
    monkeypatch.setattr(app.state.telugu_asr, "transcribe", worker)
    monkeypatch.setattr(mic.media.stt, "transcribe", lambda *_: "Whisper text")
    assert client.post(PATH, content=PCM).json() == {
        "text": "ఒక website కావాలి",
        "engine": "Hima",
    }
    worker.return_value = "అవును అవును అవును అవును"
    assert client.post(PATH, content=PCM).json()["text"] == ""
    worker.side_effect = BlockingIOError()
    assert client.post(PATH, content=PCM).status_code == 429
    worker.side_effect = OSError()
    assert client.post(PATH, content=PCM).json() == {
        "text": "Whisper text",
        "engine": "Whisper",
    }
    assert client.post(PATH.replace("Telugu", "Hindi"), content=PCM).json() == {
        "text": "Whisper text"
    }
