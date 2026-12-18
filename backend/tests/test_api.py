import os, uuid
from pathlib import Path
from sqlalchemy import URL
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = str(
    URL.create(
        "postgresql+psycopg",
        database="rrex_test",
        query={"host": str(Path(__file__).resolve().parents[1] / ".pgdata")},
    )
)
from app.main import app

command.upgrade(Config("alembic.ini"), "head")


def register(c):
    data = dict(
        email=uuid.uuid4().hex + "@example.org",
        password=uuid.uuid4().hex,
        name="Example",
        company="Sample",
    )
    c.headers["x-rrex"] = "1"
    r = c.post("/api/register", json=data)
    assert r.status_code == 200, r.text
    c.headers["x-workspace"] = str(r.json()["org"])
    return data


def test_workflow(monkeypatch):
    from app import voice

    async def fake(messages):
        yield "What do you need?"

    monkeypatch.setattr(voice.provider, "stream", fake)
    with TestClient(app) as c:
        assert c.get("/api/workspace").status_code == 401
        assert c.post("/api/login").status_code == 403
        data = register(c)
        org = c.headers["x-workspace"]
        token = c.cookies.get("rrex_session")

        def snapshot():
            return c.get("/api/workspace").json()

        assert snapshot()["name"] == "Example"
        assert (
            c.post("/api/leads", json=[dict(name="X", phone="222")]).status_code == 422
        )
        contact = dict(name="Sample", phone="9876543210")
        assert c.post("/api/leads", json=[contact, contact]).status_code == 409
        assert not snapshot()["leads"]
        assert c.post("/api/leads", json=[contact]).status_code == 200
        lead = snapshot()["leads"][0]
        assert not lead["consent"]
        assert c.patch("/api/leads/" + str(lead["id"])).json()["opted_out"]
        agent = c.post("/api/agents", json={"name": "New"}).json()
        camp = c.post(
            "/api/campaigns",
            json=dict(name="Pilot", agent="New", details={"List": "Sample group"}),
        ).json()
        assert snapshot()["campaigns"][0]["agent"] == "New"
        assert (
            c.patch(
                "/api/campaigns/" + str(camp["id"]), json=dict(status="Paused")
            ).status_code
            == 200
        )
        turn = dict(agent_id=agent["id"], language="English", text="Hi", history=[])
        reply = c.post("/api/voice/turn", json=turn)
        assert reply.status_code == 200 and "What do you need?" in reply.text
        from app import knowledge

        async def embed(inputs):
            return [
                [1.0, 0.0] + [0.0] * 1022 if "hours" in x else [0.0, 1.0] + [0.0] * 1022
                for x in inputs
            ]

        monkeypatch.setattr(knowledge.provider, "embed", embed)
        assert c.put("/api/billing", json={"embeddings": 2}).status_code == 200
        base = "/api/knowledge"
        text = "Support hours are weekdays only."
        assert (
            c.post(base + "/preview/txt", content=text.encode()).json()["content"]
            == text
        )
        assert c.post(base + "/preview/pdf", content=b"invalid").status_code == 422
        doc = dict(
            title="Hours",
            agent_ids=[agent["id"]],
            content=text,
            category="FAQ",
            approved=False,
            version=0,
        )
        record = c.post(base, json=doc)
        assert record.status_code == 200, record.text
        key = record.json()["id"]
        path = base + "/" + str(key)

        def ask(prompt="What are your support hours?", aid=agent["id"]):
            return c.post(
                "/api/voice/turn", json={**turn, "text": prompt, "agent_id": aid}
            ).text

        assert text not in ask()
        doc.update(approved=True, version=1)
        edited = c.put(path, json=doc)
        assert edited.status_code == 200, edited.text
        assert c.put(path, json=doc).status_code == 409
        assert c.get(base).json()[0]["agent_ids"] == [agent["id"]]
        assert c.post(base + "/search", json="weekdays").json() == [key]
        assert text in ask() and '"source"' in ask()
        assert text not in ask(aid=snapshot()["agents"][0]["id"])
        assert text not in ask("What is your refund policy?")
        assert c.post(path + "/reindex").status_code == 200
        doc.update(version=2, content="New hours are Monday only.")
        assert c.put(path, json=doc).status_code == 200
        assert "Monday only" in ask() and text not in ask()
        assert c.get(path + "?version=2").json()["content"] == text
        doc.update(version=3, approved=False)
        assert c.put(path, json=doc).status_code == 200
        assert "Monday only" not in ask()
        usage = c.put("/api/billing", json={"embeddings": 9}).json()["usage"][
            "embeddings"
        ]
        assert usage["units"] > 0 and usage["cost"] == 2 * usage["units"]
        assert c.post("/api/logout").status_code == 200
        c.cookies.set("rrex_session", token)
        assert c.get("/api/workspace").status_code == 401
        c.cookies.clear()
        assert c.post("/api/voice/turn", json=turn).status_code == 401
        other = register(c)
        assert c.get(base).json() == []
        assert c.post(base + "/search", json="Monday").json() == []
        assert c.get(path).status_code == 404
        assert c.delete(path).status_code == 404
        assert c.post(base, json={**doc, "version": 0}).status_code == 422
        assert c.post("/api/voice/turn", json=turn).status_code == 404
        assert not snapshot()["leads"] and not snapshot()["campaigns"]
        assert c.post("/api/workspaces/" + org).status_code == 404
        assert c.patch("/api/leads/" + str(lead["id"])).status_code == 404
        assert (
            c.put(
                "/api/agents/" + str(agent["id"]), json=dict(name="Other")
            ).status_code
            == 404
        )
        assert (
            c.patch(
                "/api/campaigns/" + str(camp["id"]), json=dict(status="Cancelled")
            ).status_code
            == 404
        )
        code = c.post(
            "/api/invite", json=dict(role="Viewer", email=data["email"])
        ).json()["code"]
        assert c.post("/api/accept", json=dict(code=code)).status_code == 404
        assert c.post("/api/login", json=data).status_code == 200
        c.headers["x-workspace"] = org
        assert c.post("/api/accept", json=dict(code=code)).status_code == 200
        assert c.post("/api/agents", json=dict(name="Denied")).status_code == 409
        c.headers["x-workspace"] = str(snapshot()["org"])
        assert snapshot()["role"] == "Viewer"
        assert c.get("/api/billing").status_code == 403
        assert c.put("/api/billing", json={}).status_code == 403
        assert c.delete("/api/appointments/999").status_code == 403
        assert c.get(base).status_code == 403
        assert c.post(base, json=doc).status_code == 403
        assert c.post("/api/leads", json=[contact]).status_code == 403
        assert (
            c.post(
                "/api/invite", json=dict(role="Manager", email=other["email"])
            ).status_code
            == 403
        )
        assert c.post("/api/accept", json=dict(code=code)).status_code == 404
        assert c.post("/api/workspaces/" + org).status_code == 200
        assert snapshot()["leads"][0]["opted_out"]

        c.headers["x-workspace"] = org
        assert c.delete(path).status_code == 200
        assert c.get(path).status_code == 404


def test_simulations(monkeypatch):
    from app import voice
    from fastapi import WebSocketDisconnect
    import pytest
    import asyncio

    # Use a dedicated loop for the async engine within this TestClient.
    from app.db import engine

    asyncio.run(engine.dispose(close=False))

    async def fake(messages):
        yield "What do you need?"

    monkeypatch.setattr(voice.provider, "stream", fake)
    with TestClient(app) as c:
        register(c)
        base = "/api/calls"
        org = c.headers["x-workspace"]
        origin = {"origin": "http://testserver"}
        snap = lambda: c.get("/api/workspace").json()
        agent = snap()["agents"][0]["id"]
        assert (
            c.post(
                "/api/leads", json=[dict(name="Sample", phone="9876543210")]
            ).status_code
            == 200
        )
        lead = snap()["leads"][0]["id"]
        args = dict(direction="Outbound", lead_id=lead, agent_id=agent)
        assert c.post(base, json=args).status_code == 409
        assert c.post(base + "/permission/" + str(lead)).status_code == 200
        key = c.post(base, json=args).json()["id"]
        assert c.post(base, json=args).status_code == 409

        def action(which):
            return c.post(f"{base}/{key}", json=dict(action=which))

        with c.websocket_connect(f"{base}/live/{org}", headers=origin) as ws:
            active = ws.receive_json()
            assert active[0]["status"] == "Ringing" and "9876543210" not in str(active)
            assert action("answer").status_code == 200
            assert ws.receive_json()[0]["status"] == "Connected"
        with c.websocket_connect(f"{base}/media/{org}/{key}", headers=origin) as ws:
            sid = f"sim-{key}"
            ws.send_json(
                dict(
                    event="start",
                    stream_sid=sid,
                    start=dict(
                        stream_sid=sid,
                        call_sid=sid,
                        media_format=dict(encoding="base64", sample_rate="16000"),
                    ),
                )
            )
            assert ws.receive_json()["event"] == "ready"
            for text in [
                "Hi",
                "I am interested in a demo",
                "call me back tomorrow at 2 PM or 4 PM",
                "call me back tomorrow at 3 PM",
                "book a meeting tomorrow at 4 PM",
                "book a meeting tomorrow at 4 PM",
                "human please",
                "stop calling me",
            ]:
                ws.send_json(dict(event="text", text=text))
                assert ws.receive_json()["event"] == "processing"
                assert ws.receive_json()["event"] == "ready"
                if "or 4 PM" in text:
                    assert (
                        c.get("/api/automation").json()["tasks"][0]["title"]
                        == "Interested lead"
                    )
                elif text.startswith("call me"):
                    task = c.get("/api/automation").json()["tasks"][0]
                    assert task["title"] == "Requested callback"
                    from datetime import datetime
                    from app.automation import IST

                    assert (
                        datetime.fromisoformat(task["due"]).astimezone(IST).hour == 15
                    )
                if text == "human please":
                    assert action("accept").status_code == 200
        board = c.get("/api/automation").json()
        assert len(board["meetings"]) == 1
        assert all(t["status"] == "Cancelled" for t in board["tasks"])
        assert board["customers"][0]["qualification"] == "Qualified"
        item = c.get(base).json()[0]
        assert item["reason"] == "Opted out" and "What do you need?" in str(item)
        assert c.post(base + "/permission/" + str(lead)).status_code == 409
        assert action("answer").status_code == 404
        assert snap()["leads"][0]["opted_out"]
        campaign = c.post(
            "/api/campaigns",
            json=dict(name="Sample", agent="Ananya", details={"List": "Sample group"}),
        ).json()["id"]
        args = dict(direction="Outbound", agent_id=agent, campaign_id=campaign)
        assert c.post(base, json=args).status_code == 200
        assert c.post(base, json=args).status_code == 409
        assert (
            c.patch(
                "/api/campaigns/" + str(campaign), json=dict(status="Paused")
            ).status_code
            == 200
        )
        assert snap()["campaigns"][0]["progress"] == 8
        assert c.get(base).json()[0]["reason"] == "Campaign Paused"
        assert c.post(base, json=args).status_code == 409
        key = c.post(base, json=dict(direction="Inbound", agent_id=agent)).json()["id"]
        assert (
            c.post(
                base, json=dict(direction="Outbound", agent_id=agent, phone="123")
            ).status_code
            == 422
        )
        register(c)
        assert c.get(base).json() == []
        assert action("end").status_code == 404
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect(f"{base}/live/{org}", headers=origin) as ws:
                ws.receive_json()
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect(
                f"{base}/live/{org}", headers={"origin": "http://other"}
            ) as ws:
                ws.receive_json()


def test_calendar():
    import asyncio
    from datetime import timedelta
    from app.db import engine
    from app.automation import now, requested_time

    asyncio.run(engine.dispose(close=False))
    assert requested_time("tomorrow at 3") is None
    assert requested_time("tomorrow at 25:00") is None
    assert requested_time("tomorrow at 12 am").hour == 0
    with TestClient(app) as c:
        register(c)
        assert (
            c.post(
                "/api/leads",
                json=[
                    dict(name="One", phone="9876543210"),
                    dict(name="Two", phone="9876543211"),
                ],
            ).status_code
            == 200
        )
        board = lambda: c.get("/api/automation").json()
        team = board()
        start = now() + timedelta(days=2)
        first, second = [x["id"] for x in team["customers"]]
        uid = team["employees"][0]["id"]
        base = "/api/appointments"
        data = dict(
            lead_id=first,
            employee=uid,
            title="Intro",
            starts=start.isoformat(),
            minutes=30,
            reminder=15,
            link="https://example.org/demo",
        )
        assert c.post(base, json={**data, "link": "javascript:bad"}).status_code == 422
        assert c.post(base, json={**data, "employee": 999999}).status_code == 422
        result = c.post(base, json=data)
        assert result.status_code == 200, result.text
        assert c.get("/api/automation/alerts").json() == {"meetings": 0, "tasks": 1}
        key = result.json()["id"]
        assert c.post(base, json={**data, "lead_id": second}).status_code == 409
        assert (
            c.post(
                base,
                json={**data, "starts": (start + timedelta(minutes=30)).isoformat()},
            ).status_code
            == 200
        )
        path = base + "/" + str(key)
        moved = {
            **data,
            "starts": (start + timedelta(hours=2)).isoformat(),
            "revision": 1,
        }
        assert c.put(path, json=moved).status_code == 200
        assert c.put(path, json=moved).status_code == 409
        assert c.delete(path).status_code == 200
        assert all(
            t["status"] == "Cancelled"
            for t in board()["tasks"]
            if t["appointment_id"] == key
        )
        assert c.post(base, json=data).status_code == 200
        tasks = "/api/follow-ups"
        assert (
            c.post(
                tasks,
                json=dict(
                    title="Draft",
                    lead_id=second,
                    employee=uid,
                    due=start.isoformat(),
                    message="Fictional",
                    channel="Email",
                ),
            ).status_code
            == 200
        )
        task = tasks + "/" + str(board()["tasks"][-1]["id"])
        assert c.post(task, json=dict(action="Complete")).status_code == 409
        for action in ["Approve", "Complete"]:
            assert c.post(task, json=dict(action=action)).status_code == 200
        assert (
            c.put(
                f"/api/leads/{first}/qualification",
                json=dict(qualification="Interested", preferred_channel="WhatsApp"),
            ).status_code
            == 200
        )
        assert board()["customers"][0]["preferred_channel"] == "WhatsApp"
        assert c.patch(f"/api/leads/{first}").status_code == 200
        assert c.post(base, json=data).status_code == 409
        register(c)
        assert board()["meetings"] == [] and board()["tasks"] == []
        assert c.delete(path).status_code == 404
        assert c.post(task, json=dict(action="Cancel")).status_code == 404
        assert c.post(base, json=data).status_code == 404


def test_reporting_limits():
    import asyncio
    from app.db import engine

    asyncio.run(engine.dispose(close=False))
    with TestClient(app) as c:
        register(c)
        cfg = c.get("/api/billing").json()["settings"]
        assert c.put("/api/billing", json={"minutes": -1}).status_code == 422
        cfg.update(minutes=3, daily=5)
        assert c.put("/api/billing", json=cfg).json()["estimate"] == 6
        agent = c.get("/api/workspace").json()["agents"][0]["id"]
        data = dict(
            name="Trial",
            agent="Ananya",
            details={"List": "Sample group", "Budget": "71"},
        )
        assert c.post("/api/campaigns", json=data).status_code == 409
        data["details"]["Budget"] = "72"
        key = c.post("/api/campaigns", json=data).json()["id"]
        args = dict(direction="Outbound", agent_id=agent, campaign_id=key)
        assert c.post("/api/calls", json=args).status_code == 409
        assert c.get("/api/billing").json()["campaigns"][0]["status"] == "Paused"
        cfg["daily"] = 50
        c.put("/api/billing", json=cfg)
        assert (
            c.patch(f"/api/campaigns/{key}", json={"status": "Active"}).status_code
            == 200
        )
        assert c.post("/api/calls", json=args).status_code == 200
        report = c.get(f"/api/reports?campaign={key}&agent={agent}").json()
        assert report["total"]["calls"] == sum(map(sum, report["heat"])) == 1
        assert len(report["daily"]) == 7
        assert c.get("/api/reports?start=2025-01-02&end=2025-01-01").status_code == 422
        assert (
            c.put(f"/api/billing/campaign/{key}", json=0).json()["campaigns"][0][
                "status"
            ]
            == "Paused"
        )
    asyncio.run(engine.dispose(close=False))
    with TestClient(app) as c:
        register(c)
        assert c.get(f"/api/reports?campaign={key}").json()["total"]["calls"] == 0
        assert c.get("/api/billing").json()["estimate"] == 0


def test_runtime_guards(monkeypatch):
    import asyncio
    from app.db import engine
    from app import operations
    from collections import OrderedDict

    asyncio.run(engine.dispose(close=False))
    monkeypatch.setattr(operations, "buckets", OrderedDict())
    monkeypatch.setenv("APP_ORIGIN", "https://example.test")
    monkeypatch.setenv("METRICS_TOKEN", uuid.uuid4().hex)
    with TestClient(app) as c:
        assert c.get("/api/livez").json()["live"]
        assert c.get("/api/health").json()["ready"]
        c.headers.update({"x-rrex": "1"})
        assert c.post("/api/logout").status_code == 403
        c.headers.update({"origin": "https://example.test"})
        assert c.post("/api/login", content=b"x" * 512001).status_code == 413
        assert c.post("/api/login", content=iter([b"x"])).status_code == 411
        for _ in range(15):
            assert c.post("/api/login", json={}).status_code == 422
        assert c.post("/api/login", json={}).status_code == 429
        assert c.get("/internal/metrics").status_code == 404
        r = c.get(
            "/internal/metrics",
            headers={"Authorization": "Bearer " + os.environ["METRICS_TOKEN"]},
        )
        assert 'status="429"' in r.text and "login" not in r.text
        assert r.headers["cache-control"] == "no-store"


def test_call_outcome_reporting(monkeypatch):
    import asyncio
    from datetime import timedelta
    from app.db import engine
    from app import telephony

    asyncio.run(engine.dispose(close=False))
    with TestClient(app) as c:
        register(c)
        agent = c.get("/api/workspace").json()["agents"][0]["id"]

        def start(**kwargs):
            response = c.post(
                "/api/calls",
                json=dict(
                    agent_id=agent,
                    direction="Outbound" if kwargs else "Inbound",
                    **kwargs,
                ),
            )
            assert response.status_code == 200, response.text
            return "/api/calls/" + str(response.json()["id"])

        def act(path, action):
            r = c.post(path, json={"action": action})
            assert r.status_code == 200, r.text

        for action, expected in [
            ("end", "Cancelled"),
            ("reject", "Rejected"),
            ("busy", "Busy"),
            ("fail", "Failed"),
            ("timeout", "No Answer"),
        ]:
            path = start()
            act(path, action)
            assert c.get("/api/calls").json()[0]["status"] == expected
        for transfer in [False, True]:
            path = start()
            act(path, "answer")
            assert c.post(path, json={"action": "busy"}).status_code == 409
            if transfer:
                act(path, "handover")
                act(path, "accept")
            act(path, "end")
        start()
        c.post("/api/calls/stop-all")
        report = c.get("/api/reports").json()
        assert report["statuses"] == {
            "Cancelled": 2,
            "No Answer": 1,
            "Rejected": 1,
            "Busy": 1,
            "Completed": 1,
            "Transferred": 1,
            "Failed": 1,
        }
        assert report["total"]["unanswered"] == 1 and report["total"]["connected"] == 2
        key = c.post(
            "/api/campaigns",
            json=dict(name="Staged", agent="Ananya", details={"List": "Sample group"}),
        ).json()["id"]
        start(campaign_id=key, staged=True)
        at = telephony.now()
        for seconds, label in [
            (0, "Queued"),
            (1, "Dialling"),
            (2, "Ringing"),
            (91, "No Answer"),
        ]:
            monkeypatch.setattr(
                telephony, "now", lambda: at + timedelta(seconds=seconds)
            )
            c.get("/api/calls")
            assert c.get(f"/api/reports?campaign={key}").json()["statuses"] == {
                label: 1
            }


def test_telephony_settings(monkeypatch):
    import asyncio
    from app.db import engine

    asyncio.run(engine.dispose(close=False))
    with TestClient(app) as c:
        register(c)
        path = "/api/telephony"
        assert c.get(path).json()["config"]["provider"] == "Simulator"
        assert c.put(path, json={"test_mode": False}).status_code == 422
        org = c.headers["x-workspace"]
        number = "+919000000001"
        monkeypatch.setenv(f"RREX_PLIVO_{org}_INTERNAL", number)
        config = dict(
            provider="Plivo", number="+919000000002", outgoing="Internal preview"
        )
        assert c.put(path, json=config).status_code == 200
        assert c.post(path + "/preview", json=number).status_code == 200
        assert c.post(path + "/preview", json=number + "0").status_code == 403
        agent = c.get("/api/workspace").json()["agents"][0]["id"]
        new = dict(direction="Inbound", agent_id=agent)
        assert c.post("/api/calls", json=new).status_code == 200
        assert c.post(path + "/stop", json=True).json()["stopped"]
        assert c.get("/api/calls").json()[0]["status"] == "Cancelled"
        assert c.post("/api/calls", json=new).status_code == 409
        assert c.post(path + "/preview", json=number).status_code == 403
        assert not c.post(path + "/stop", json=False).json()["stopped"]


def test_voice_model_outage_recovers(monkeypatch):
    import asyncio
    from app import voice, media
    from app.db import engine

    asyncio.run(engine.dispose(close=False))

    async def down(messages):
        raise TimeoutError
        yield

    monkeypatch.setattr(voice.provider, "stream", down)
    monkeypatch.setattr(media, "prepare", lambda *_: None)
    with TestClient(app) as c:
        register(c)
        org = c.headers["x-workspace"]
        agent = c.get("/api/workspace").json()["agents"][0]["id"]
        key = c.post(
            "/api/calls", json=dict(direction="Inbound", agent_id=agent)
        ).json()["id"]
        c.post(f"/api/calls/{key}", json={"action": "answer"}).raise_for_status()
        sid = f"sim-{key}"
        with c.websocket_connect(
            f"/api/calls/media/{org}/{key}", headers={"origin": "http://testserver"}
        ) as ws:
            ws.send_json(
                dict(
                    event="start",
                    stream_sid=sid,
                    start=dict(
                        stream_sid=sid,
                        call_sid=sid,
                        media_format=dict(encoding="base64", sample_rate="16000"),
                    ),
                )
            )
            assert ws.receive_json()["event"] == "ready"
            ws.send_json(dict(event="text", text="Our customers ask about deliveries."))
            assert ws.receive_json()["event"] == "processing"
            assert ws.receive_json()["timings"]["modelError"]
        c.post(f"/api/calls/{key}", json={"action": "end"}).raise_for_status()
        row = c.get("/api/calls").json()[0]
        assert row["status"] == "Completed"
        assert "team member" in row["transcript"][-1]["text"]
