import { useState, useEffect, useRef } from "react";
import { Endpoint, BargeIn } from "./activity";
import { Link } from "react-router-dom";
import {
  PhoneIncoming,
  PhoneOutgoing,
  Mic,
  PhoneOff,
  Headphones,
} from "lucide-react";
import { account, manages, request } from "./Account";
import { useData, type Source } from "./store";

type Call = {
  id: number;
  direction: string;
  agent: string;
  customer: string;
  masked: string;
  campaign: string;
  language: string;
  status: string;
  created: string;
  ended: string | null;
  operator: number | null;
  reason: string;
  revision: number;
  transcript: { by: string; text: string; at: string; source?: Source }[];
};
const socket = (path: string) =>
  new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/api/calls/" +
      path,
  );
function elapsed(c: Call) {
  const sec = Math.max(
    0,
    Math.floor(
      ((c.ended ? Date.parse(c.ended) : Date.now()) - Date.parse(c.created)) /
        1000,
    ),
  );
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
function Details({ call }: { call: Call }) {
  return (
    <>
      <p>
        {call.direction} · {call.masked} · {call.agent} · {call.language} ·{" "}
        {call.campaign || "Individual"} · {elapsed(call)}
      </p>
      {call.reason && <small>{call.reason}</small>}
      <div
        className="call-log"
        role="log"
        ref={(node) => {
          if (node) node.scrollTop = node.scrollHeight;
        }}
      >
        {call.transcript.map((m, i) => (
          <p key={i}>
            <strong>{m.by}</strong> · {new Date(m.at).toLocaleTimeString()}
            <br />
            {m.text}
            {m.source && (
              <small>
                {m.source.title} · v{m.source.version} · Passage{" "}
                {m.source.position}
              </small>
            )}
          </p>
        ))}
      </div>
    </>
  );
}

export function SimulationHistory() {
  const [rows, set] = useState<Call[]>([]),
    [error, warn] = useState("");
  useEffect(() => {
    if (account && manages())
      request("calls", "GET")
        .then(set)
        .catch((e) => warn(String(e)));
  }, []);
  if (!account || !manages()) return null;
  return (
    <article className="panel">
      <h2>Phone simulations</h2>
      <p>
        {error ||
          (!rows.length
            ? "No completed sessions yet"
            : "Most recent 50 sessions · No recordings")}
      </p>
      {rows.map((c) => (
        <details key={c.id}>
          <summary>
            #{c.id} · {c.customer} · {c.status} ·{" "}
            {new Date(c.created).toLocaleString()}
          </summary>
          <Details call={c} />
        </details>
      ))}
    </article>
  );
}

function Caller({
  call,
  operate,
}: {
  call: Call;
  operate: (action: string, text?: string) => void;
}) {
  const [input, type] = useState(""),
    [operator, write] = useState(""),
    [stage, set] = useState("Connecting"),
    [partial, preview] = useState(""),
    [speaker, choose] = useState("Auto"),
    [audio, toggle] = useState(false),
    [follow, enableFollow] = useState(false),
    [barge, enableBarge] = useState(false),
    [error, warn] = useState(""),
    [retry, reconnect] = useState(0);
  const channel = useRef<WebSocket | null>(null),
    capture = useRef(() => {}),
    endpointRef = useRef<Endpoint | null>(null),
    stopping = useRef(false),
    following = useRef(false),
    telemetry = useRef<Record<string, number>>({}),
    pendingSilence = useRef(0),
    monitoring = useRef(false),
    playing = useRef(false),
    timer = useRef<number | undefined>(undefined),
    output = useRef<AudioContext | null>(null),
    until = useRef(0),
    submitted = useRef(0),
    seq = useRef(0),
    epoch = useRef(0);
  const sid = "sim-" + call.id;
  function releaseMic() {
    following.current = false;
    endpointRef.current = null;
    monitoring.current = false;
    playing.current = false;
    window.clearTimeout(timer.current);
    epoch.current++;
    capture.current();
    capture.current = () => {};
  }
  const sources = useRef(new Set<AudioBufferSourceNode>());
  function cancel() {
    sources.current.clear();
    releaseMic();
    if (output.current) {
      void output.current.suspend().catch(() => {});
      void output.current.close();
    }
    output.current = null;
    until.current = 0;
  }
  function playback() {
    if (!output.current) output.current = new AudioContext();
    void output.current.resume();
    return output.current;
  }
  useEffect(() => {
    let disposed = false;
    const ws = socket("media/" + account!.org + "/" + call.id);
    channel.current = ws;
    stopping.current = false;
    seq.current = 0;
    set("Connecting");
    warn("");
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          event: "start",
          stream_sid: sid,
          start: {
            stream_sid: sid,
            call_sid: sid,
            media_format: { encoding: "base64", sample_rate: "16000" },
          },
        }),
      );
    function recover() {
      if (disposed) return;
      cancel();
      ws.close();
      set("Disconnected");
      warn("Connection changed. Reconnect when ready.");
    }
    function hidden() {
      if (document.hidden) recover();
    }
    window.addEventListener("offline", recover);
    document.addEventListener("visibilitychange", hidden);
    ws.onmessage = (e) => {
      if (disposed) return;
      const event = JSON.parse(e.data);
      if (stopping.current) {
        if (event.event !== "ready" && event.event !== "error") return;
        stopping.current = false;
      }
      if (
        following.current &&
        ["media", "clear", "ready"].includes(event.event)
      ) {
        if (event.event === "ready") following.current = false;
        return;
      }
      if (event.event === "partial") {
        endpointRef.current?.update(event.text);
        preview(event.text);
      } else preview("");
      if (event.event === "ready") {
        releaseMic();
        set("Ready");
      }
      if (event.event === "processing") set(event.text);
      if (event.event === "clear") {
        cancel();
        set("Ready");
      }
      if (event.event === "error") {
        releaseMic();
        warn(event.text);
        set("Ready");
      }
      if (event.event === "media" && output.current) {
        const ctx = output.current,
          bytes = Uint8Array.from(atob(event.media.payload), (c) =>
            c.charCodeAt(0),
          );
        const pcm = new Int16Array(bytes.buffer),
          buf = ctx.createBuffer(1, pcm.length, 16000);
        buf.getChannelData(0).set(Float32Array.from(pcm, (n) => n / 32768));
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        const time = Math.max(ctx.currentTime, until.current);
        sources.current.add(src);
        src.onended = () => sources.current.delete(src);
        src.start(time);
        if (event.timings && submitted.current) {
          const queueMs = 1000 * Math.max(0, time - ctx.currentTime);
          const elapsedMs = performance.now() - submitted.current;
          telemetry.current = {
            sequence: event.timings.sequence,
            playbackMs: queueMs,
            networkMs: Math.max(0, elapsedMs - event.timings.firstAudioMs),
            totalMs: pendingSilence.current + elapsedMs + queueMs,
          };
          ws.send(JSON.stringify({ event: "telemetry", ...telemetry.current }));
          performance.measure("rrex.firstAudio", {
            start: submitted.current,
            end: performance.now() + 1000 * (time - ctx.currentTime),
            detail: event.timings,
          });
          performance.measure("rrex.playbackQueue", {
            start: 0,
            duration: 1000 * Math.max(0, time - ctx.currentTime),
          });
        }
        until.current = time + buf.duration;
        playing.current = true;
        set("Playing");
      }
    };
    ws.onclose = () => {
      if (!disposed) {
        cancel();
        set("Disconnected");
        warn("Stream closed. Reconnect to continue.");
      }
    };
    return () => {
      disposed = true;
      window.removeEventListener("offline", recover);
      document.removeEventListener("visibilitychange", hidden);
      cancel();
      ws.close();
    };
  }, [retry, call.id]);
  function send(event: string, text = "") {
    const ws = channel.current;
    if (ws?.readyState !== 1) return;
    warn("");
    if (audio || event === "play") playback();
    submitted.current = performance.now();
    set("Sending");
    ws.send(
      JSON.stringify({
        event,
        text,
        endpointMs: event === "submit" ? pendingSilence.current : 0,
        voice: speaker,
        audio: audio || event === "play",
      }),
    );
  }
  async function record() {
    const id = ++epoch.current;
    pendingSilence.current = 0;
    if (audio) playback();
    set("Requesting microphone");
    warn("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (id !== epoch.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      capture.current = () => stream.getTracks().forEach((t) => t.stop());
      const ctx = new AudioContext({ sampleRate: 16000 }),
        source = ctx.createMediaStreamSource(stream);
      capture.current = () => {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      };
      await ctx.audioWorklet.addModule("/pcm.js");
      if (id !== epoch.current) return;
      const processor = new AudioWorkletNode(ctx, "pcm");
      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (id === epoch.current) {
          cancel();
          wsClear();
          set("Ready");
          warn("Microphone disconnected. Choose a microphone and try again.");
        }
      });
      function wsClear() {
        if (channel.current?.readyState === 1)
          channel.current.send(JSON.stringify({ event: "clear" }));
      }
      let captureStart = performance.now();
      let endpoint = new Endpoint(call.language),
        detector = new BargeIn();
      endpointRef.current = endpoint;
      const recent: ArrayBuffer[] = [];
      function transmit(ws: WebSocket, data: ArrayBuffer) {
        if (ws.bufferedAmount > 64000) {
          cancel();
          ws.close();
          warn("Connection too slow. Reconnect to retry.");
          return false;
        }
        ws.send(
          JSON.stringify({
            event: "media",
            stream_sid: sid,
            media: {
              chunk: String(++seq.current),
              payload: btoa(String.fromCharCode(...new Uint8Array(data))),
            },
          }),
        );
        return true;
      }
      processor.port.onmessage = (e) => {
        const ws = channel.current;
        if (id !== epoch.current || ws?.readyState !== 1) return;
        if (monitoring.current) {
          const block = new Int16Array(e.data);
          const rms = Math.sqrt(
            block.reduce((sum, v) => sum + (v / 32768) ** 2, 0) / block.length,
          );
          if (playing.current && follow) {
            recent.push(e.data);
            if (recent.length > 3) recent.shift();
          }
          if (detector.sample(playing.current, rms * 8)) {
            if (!follow) {
              interrupt();
              return;
            }
            const at = performance.now();
            for (const source of sources.current) source.stop();
            sources.current.clear();
            until.current = 0;
            playing.current = false;
            monitoring.current = false;
            following.current = true;
            reportStop(at);
            if (call.status !== "With operator") operate("interrupt");
            endpoint = new Endpoint(call.language);
            endpointRef.current = endpoint;
            detector = new BargeIn();
            captureStart = performance.now();
            pendingSilence.current = 0;
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(submit, 13000);
            set("Recording");
            for (const frame of recent) {
              if (!transmit(ws, frame)) return;
              endpoint.sample(new Int16Array(frame));
            }
            recent.length = 0;
          }
          return;
        }
        if (!transmit(ws, e.data)) return;
        const decision = endpoint.sample(new Int16Array(e.data));
        if (decision === "submit") {
          pendingSilence.current = endpoint.silenceMs;
          performance.measure("rrex.capture", {
            start: captureStart,
            end: performance.now(),
          });
          performance.measure("rrex.endpoint", {
            start: 0,
            duration: endpoint.silenceMs,
          });
          submit();
        }
        if (decision === "silence") {
          cancel();
          warn("No speech detected. Try again or type.");
          ws.send(JSON.stringify({ event: "clear" }));
          set("Ready");
        }
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      timer.current = window.setTimeout(submit, 13000);
      capture.current = () => {
        window.clearTimeout(timer.current);
        processor.disconnect();
        source.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      };
      set("Recording");
    } catch {
      if (id === epoch.current) {
        cancel();
        set("Ready");
        warn("Microphone unavailable. Type a message instead.");
      }
    }
  }
  function submit() {
    if (monitoring.current) return;
    if (audio && barge) {
      monitoring.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(releaseMic, 60000);
    } else releaseMic();
    send("submit");
  }
  function reportStop(at: number) {
    if (channel.current?.readyState === 1 && telemetry.current.sequence)
      channel.current.send(
        JSON.stringify({
          event: "telemetry",
          sequence: telemetry.current.sequence,
          cancelMs: performance.now() - at,
        }),
      );

    performance.measure("rrex.interruptDispatch", {
      start: at,
      end: performance.now(),
    });
  }
  function interrupt() {
    const at = performance.now();
    const drain = playing.current && channel.current?.readyState === 1;
    cancel();
    reportStop(at);
    if (drain) {
      stopping.current = true;
      set("Stopping");
    } else reconnect((v) => v + 1);
    if (call.status !== "With operator") operate("interrupt");
  }
  const ready = stage === "Ready" && call.status !== "Thinking";
  return (
    <div className="caller">
      <div className="row">
        <small role="status">{stage}</small>
        {audio && (
          <select
            aria-label="Reply voice"
            disabled={!ready}
            value={speaker}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="Auto">Automatic voice</option>
            <option value="Aman">Aman · English (male)</option>
            <option value="Rishi">Rishi · English (male)</option>
            <option value="Tara">Tara · English (female)</option>
          </select>
        )}
        <label>
          <input
            type="checkbox"
            checked={audio}
            disabled={!ready}
            onChange={() => toggle(!audio)}
          />{" "}
          Speak replies
        </label>
        {audio && barge && (
          <label>
            <input
              type="checkbox"
              disabled={!ready}
              checked={follow}
              onChange={(e) => enableFollow(e.target.checked)}
            />{" "}
            Capture interruption as next turn
          </label>
        )}
        {audio && (
          <label>
            <input
              type="checkbox"
              disabled={!ready}
              checked={barge}
              onChange={(e) => enableBarge(e.target.checked)}
            />{" "}
            Keep mic on to interrupt replies
          </label>
        )}
      </div>
      {stage === "Recording" && partial && <small>Hearing · {partial}</small>}
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2 flex-wrap">
        {stage === "Disconnected" ? (
          <button onClick={() => reconnect((v) => v + 1)}>Reconnect</button>
        ) : stage === "Recording" ? (
          <button onClick={submit}>Finish speaking</button>
        ) : ready ? (
          <>
            <button onClick={record}>
              <Mic /> Speak as caller
            </button>
            <button onClick={() => send("play")}>
              <Headphones />
              Play last line
            </button>
          </>
        ) : (
          <button onClick={interrupt}>Interrupt</button>
        )}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send("text", input);
          type("");
        }}
      >
        <input
          aria-label="Caller message"
          placeholder="Type as the caller"
          maxLength={600}
          value={input}
          onChange={(e) => type(e.target.value)}
        />
        <button className="primary" disabled={!ready || !input.trim()}>
          Send
        </button>
      </form>
      {call.status === "With operator" && account?.uid === call.operator && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            operate("operator", operator);
            write("");
          }}
        >
          <input
            maxLength={600}
            aria-label="Operator message"
            placeholder="Reply as operator"
            value={operator}
            onChange={(e) => write(e.target.value)}
          />
          <button disabled={!operator.trim()}>Reply</button>
        </form>
      )}
    </div>
  );
}

export function LiveCalls() {
  if (!account)
    return (
      <section className="page">
        <h1>Live Calls</h1>
        <Link to="/login">Sign in for local phone simulations</Link>
      </section>
    );
  if (!manages())
    return (
      <section className="page">
        Only company admins and managers can access live calls.
      </section>
    );
  return <Console />;
}

function Console() {
  const { campaigns, leads } = useData();
  const selected = new URLSearchParams(location.search).get("campaign");
  const [calls, list] = useState<Call[]>([]),
    [state, status] = useState("Connecting"),
    [error, warn] = useState(""),
    [mode, select] = useState(selected ? "Campaign" : "Inbound"),
    [agent, pick] = useState(account!.agents[0].id),
    [target, choose] = useState(selected ?? ""),
    [busy, lock] = useState(false),
    [permission, allow] = useState(false),
    [, tick] = useState(0);
  useEffect(() => {
    let closed = false,
      timer = 0,
      ws: WebSocket;
    function connect() {
      ws = socket("live/" + account!.org);
      ws.onmessage = (e) => {
        if (!closed) {
          list(JSON.parse(e.data));
          status("Connected");
        }
      };
      ws.onclose = (e) => {
        if (closed) return;
        list([]);
        status(
          e.code === 1008
            ? "Session expired. Reload to sign in."
            : "Reconnecting",
        );
        if (e.code !== 1008) timer = window.setTimeout(connect, 2500);
      };
    }
    connect();
    const clock = setInterval(() => tick(Date.now()), 1000);
    return () => {
      closed = true;
      clearInterval(clock);
      clearTimeout(timer);
      ws.close();
    };
  }, []);
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(String(e));
    } finally {
      lock(false);
    }
  }
  const campaign = campaigns.find((c) => String(c.id) === target);
  function start() {
    void run(async () => {
      let agent_id = agent;
      if (mode === "Campaign")
        agent_id =
          account!.agents.find((a) => a.name === campaign?.agent)?.id ?? 0;
      if (mode === "Outbound") {
        await request("calls/permission/" + target);
        allow(false);
      }
      await request("calls", "POST", {
        staged: true,
        direction: mode === "Inbound" ? "Inbound" : "Outbound",
        agent_id,
        lead_id: mode === "Outbound" ? Number(target) : null,
        campaign_id: mode === "Campaign" ? Number(target) : null,
      });
    });
  }
  return (
    <section className="page phone">
      <div className="row">
        <h1>Live calls · {calls.length}</h1>
        <button
          className="danger"
          disabled={!calls.length}
          onClick={() => run(() => request("calls/stop-all"))}
        >
          End all simulations
        </button>
      </div>
      <article className="panel">
        <h2>Call simulator</h2>
        <p>
          Local only · No phone calls or audio recordings. Test transcripts are
          saved. Use fictional data.
        </p>
        <div className="row">
          <select
            aria-label="Direction"
            value={mode}
            onChange={(e) => {
              select(e.target.value);
              choose("");
              allow(false);
            }}
          >
            {["Inbound", "Outbound", "Campaign"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          {mode !== "Campaign" && (
            <select
              aria-label="Agent"
              value={agent}
              onChange={(e) => pick(+e.target.value)}
            >
              {account!.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
          {mode !== "Inbound" && (
            <select
              aria-label="Simulation target"
              value={target}
              onChange={(e) => {
                choose(e.target.value);
                allow(false);
              }}
            >
              <option value="">
                Choose {mode === "Campaign" ? "campaign" : "fictional lead"}
              </option>
              {mode === "Campaign"
                ? campaigns
                    .filter(
                      (c) =>
                        c.progress < 100 &&
                        ["Scheduled", "Active"].includes(c.status),
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                : leads
                    .filter((l) => !l.opted_out)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} · •••• {l.phone.slice(-4)}
                      </option>
                    ))}
            </select>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              state !== "Connected" ||
              (mode !== "Inbound" && !target) ||
              (mode === "Outbound" && !permission)
            }
            onClick={start}
          >
            {mode === "Campaign" ? "Run next sample" : "Start simulation"}
          </button>
        </div>
        {mode === "Outbound" && (
          <label>
            <input
              type="checkbox"
              checked={permission}
              onChange={(e) => allow(e.target.checked)}
            />{" "}
            Authorize one fictional test only. This grants no marketing consent.
          </label>
        )}
        {mode === "Campaign" && (
          <small>
            Runs one sample contact at a time using the assigned agent. No real
            leads.
          </small>
        )}
        <small>Monitor · {state}</small>
      </article>
      {error && <div role="alert">{error}</div>}
      {!calls.length && (
        <p>
          No active simulations. <Link to="/history">View call history</Link>
        </p>
      )}
      {calls.map((c) => {
        const operate = (action: string, text = "") =>
          run(() => request("calls/" + c.id, "POST", { action, text }));
        return (
          <article className="panel" key={c.id}>
            <div className="row">
              <h2 className="flex items-center gap-2">
                {c.direction === "Inbound" ? (
                  <PhoneIncoming />
                ) : (
                  <PhoneOutgoing />
                )}
                {c.customer}
              </h2>
              <strong>{c.status}</strong>
            </div>
            <Details call={c} />
            <div className="flex gap-2 flex-wrap">
              {["Queued", "Dialling"].includes(c.status) ? null : c.status ===
                "Ringing" ? (
                <>
                  <button className="primary" onClick={() => operate("answer")}>
                    Answer
                  </button>
                  <button onClick={() => operate("fail")}>
                    Simulate failure
                  </button>
                  <button onClick={() => operate("busy")}>Busy</button>
                  <button onClick={() => operate("reject")}>Reject</button>
                  <button onClick={() => operate("timeout")}>No answer</button>
                </>
              ) : c.status === "Handover requested" ? (
                <button className="primary" onClick={() => operate("accept")}>
                  Take over
                </button>
              ) : (
                c.status !== "With operator" && (
                  <button onClick={() => operate("handover")}>
                    Request handover
                  </button>
                )
              )}
              <button className="danger" onClick={() => operate("end")}>
                <PhoneOff /> End call
              </button>
            </div>
            {["Connected", "Thinking", "With operator"].includes(c.status) && (
              <Caller call={c} operate={operate} />
            )}
          </article>
        );
      })}
    </section>
  );
}
