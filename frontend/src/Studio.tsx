import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Globe,
  Mic,
  MicOff,
  PhoneOff,
  ArrowRight,
  Megaphone,
  Users,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  agents,
  languages,
  locales,
  company,
  useData,
  save,
  type Source,
  type Call,
} from "./store";
import { BargeIn } from "./activity";
import { account } from "./Account";
const Orb = lazy(() => import("./Orb").then((m) => ({ default: m.Orb })));
import {
  Recognition,
  Activity,
  utterance,
  conversation,
  shouldEnd,
  optOut,
  type Listener,
  type Message,
} from "./voice";
function Citation({ source }: { source?: Source }) {
  return source ? (
    <small>
      Source · {source.title} · v{source.version} · Passage {source.position}
    </small>
  ) : null;
}
export function Report({ call: c }: { call: Call }) {
  return (
    <article className="panel">
      <h2>
        {c.agent} · {c.duration}s · {c.language}
      </h2>
      <p>
        {c.date} · {c.mode ?? "Demo Mode"} ·{" "}
        {c.mode?.startsWith("Gemini") ? "External usage may apply" : "₹0"}
      </p>
      <p>{c.result}</p>
      <p>
        Customer requests ·{" "}
        {c.lines.filter((x) => x.startsWith("You")).join(" / ") ||
          "None captured"}
      </p>
      <details open>
        <summary>Transcript</summary>
        {c.lines.map((x, i) => (
          <p key={i}>
            {x}
            <Citation source={c.sources?.[i]} />
          </p>
        ))}
      </details>
    </article>
  );
}
export function Studio() {
  const { agent, language } = useData();
  const [state, set] = useState("Idle"),
    [lines, log] = useState<string[]>([]),
    [error, warn] = useState(""),
    [seconds, tick] = useState(0),
    [muted, mute] = useState(false),
    [audio, sound] = useState(true),
    [report, end] = useState<Call>(),
    [draft, type] = useState("");
  const level = useRef(0),
    stream = useRef<MediaStream | null>(null),
    cleanup = useRef(() => {}),
    recognizer = useRef<Listener | null>(null),
    token = useRef(0),
    session = useRef(0),
    startTime = useRef(0),
    silent = useRef(false);
  const [local, choose] = useState(Boolean(account)),
    [engineName, nameEngine] = useState("Local AI"),
    [ready, status] = useState<boolean>(),
    [interim, partial] = useState(""),
    [detected, detect] = useState(false),
    [auto, automatic] = useState(true),
    [currentLang, showLang] = useState(language),
    [timing, measure] = useState(""),
    [retry, last] = useState("");
  const sources = useRef<Record<number, Source>>({});
  const pending = useRef<AbortController | null>(null),
    lang = useRef(language),
    barge = useRef(true),
    busy = useRef(false),
    speaker = useRef(true),
    textMode = useRef(false),
    speechEnded = useRef(0),
    turns = useRef<Message[]>([]);
  function check() {
    status(undefined);
    fetch("/api/voice")
      .then(async (r) => {
        if (!r.ok) throw Error();
        const info = await r.json();
        nameEngine(info.model?.startsWith("gemini-") ? "Gemini" : "Local AI");
        status(info.ready === true);
      })
      .catch(() => status(false));
  }
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    if (account) check();
  }, []);
  function add(role: Message["role"], content: string) {
    turns.current.push({ role, content });
    const history = turns.current.map(
      (m) => (m.role === "user" ? "You" : agent) + " · " + m.content,
    );
    log(history);
    return history;
  }
  const active = state !== "Idle",
    index = languages.indexOf(language);
  function interrupt() {
    token.current++;
    busy.current = false;
    pending.current?.abort();
    pending.current = null;
    partial("");
    const old = recognizer.current;
    recognizer.current = null;
    old?.abort();
    window.speechSynthesis?.cancel();
  }
  function stop() {
    session.current++;
    interrupt();
    cleanup.current();
    cleanup.current = () => {};
    stream.current = null;
    level.current = 0;
  }
  useEffect(() => () => stop(), []);
  useEffect(() => {
    if (active) {
      const id = setInterval(
        () => tick(Math.floor((Date.now() - startTime.current) / 1000)),
        500,
      );
      return () => clearInterval(id);
    }
  }, [active]);
  function listen() {
    interrupt();
    if (textMode.current) return set("Text");
    if (silent.current) return set("Muted");
    const C = Recognition;
    if (!stream.current || !C) {
      set("Text");
      if (stream.current) warn("Speech recognition unavailable. Type below.");
      return;
    }
    const r = new C();
    recognizer.current = r;
    set("Listening");
    r.lang = locales[languages.indexOf(lang.current)];
    r.interimResults = true;
    let started = 0;
    r.onresult = (e) => {
      if (recognizer.current !== r) return;
      const result = e.results[0];
      if (!started) started = performance.now();
      if (result.isFinal === false) {
        partial(result[0].transcript);
        return;
      }
      const text = result[0].transcript.trim();
      if (text)
        void send(
          text,
          false,
          Math.round(performance.now() - (speechEnded.current || started)),
        );
    };
    r.onerror = (e) => {
      if (recognizer.current === r && e.error !== "no-speech") {
        interrupt();
        set("Error");
        warn("Speech input unavailable. Type below or retry.");
      }
    };
    r.onend = () => {
      if (recognizer.current === r)
        setTimeout(() => {
          if (recognizer.current === r) listen();
        }, 250);
    };
    try {
      r.start();
    } catch {
      interrupt();
      set("Error");
      warn("Unable to listen. Type below.");
    }
  }
  function playback(id: number, started: number) {
    const waiting: SpeechSynthesisUtterance[] = [];
    const playNext = () => {
      if (id !== token.current) return;
      const next = waiting.shift();
      if (next) window.speechSynthesis.speak(next);
    };
    let queued = 0,
      complete = false,
      audible = false;
    function resume() {
      if (id === token.current && complete && !queued) listen();
    }
    return {
      sentence(text: string, source?: Source) {
        if (id !== token.current) return;
        if (source) sources.current[turns.current.length] = source;
        add("assistant", text);
        if (!speaker.current || !window.speechSynthesis) return;
        const queuedAt = performance.now();
        const u = utterance(text, lang.current, agent);
        queued++;
        u.onstart = () => {
          if (id !== token.current) return;
          if (!audible && started)
            measure(
              (t) =>
                t +
                " · Playback " +
                Math.round(performance.now() - queuedAt) +
                " ms" +
                " · Audio " +
                Math.round(performance.now() - started) +
                " ms",
            );
          audible = true;
        };
        u.onend = () => {
          queued--;
          if (queued) setTimeout(playNext, 130);
          resume();
        };
        u.onerror = () => {
          if (id !== token.current) return;
          warn("Voice output unavailable. Read the transcript.");
          queued--;
          if (queued) setTimeout(playNext, 130);
          resume();
        };
        set("Speaking");
        waiting.push(u);
        if (queued === 1) {
          if (audible) setTimeout(playNext, 130);
          else playNext();
        }
      },
      done() {
        complete = true;
        resume();
      },
    };
  }
  function say(message: string) {
    busy.current = true;
    const player = playback(token.current, 0);
    player.sentence(message);
    player.done();
  }
  function finish(
    history = turns.current.map(
      (m) => (m.role === "user" ? "You" : agent) + " · " + m.content,
    ),
  ) {
    stop();
    const request = turns.current
      .filter((m) => m.role === "user")
      .map((m) => m.content)
      .join(" ");
    const result = optOut.test(request)
      ? "Opt-out requested · Do not follow up."
      : /meeting|demo|book|మీటింగ్|बैठक|मीटिंग/i.test(request)
        ? "Meeting enquiry · Verify intent, consent and availability before follow-up."
        : "Unqualified · Review conversation before any follow-up.";
    const call = {
      agent,
      language: lang.current,
      mode: local ? engineName + " test" : "Demo Mode",
      date: new Date().toLocaleString(),
      duration: Math.floor((Date.now() - startTime.current) / 1000),
      lines: history,
      sources: sources.current,
      result,
    };
    save({ calls: [call, ...useData.getState().calls] });
    end(call);
    set("Idle");
    type("");
  }
  async function send(value: string, again = false, asr = 0) {
    const text = value.trim();
    if (!text || text.length > 600) {
      warn("Use 1–600 characters per turn.");
      return;
    }
    interrupt();
    type("");
    warn("");
    last("");

    speechEnded.current = 0;
    const history = turns.current.filter((_, i) => !sources.current[i]);
    if (again) history.pop();
    else add("user", text);
    if (shouldEnd(text)) return finish();
    busy.current = true;
    set("Thinking");
    const id = token.current,
      started = performance.now();
    measure(asr ? "Speech " + asr + " ms" : "");
    if (local) {
      const player = playback(id, started);
      const controller = new AbortController();
      pending.current = controller;
      const profile = account?.agents.find((a) => a.name === agent);
      try {
        if (!account || !profile) throw Error("Sign in and choose an agent.");
        for await (const event of conversation(
          account.org,
          profile.id,
          lang.current,
          history,
          text,
          controller.signal,
        )) {
          if (id !== token.current) return;
          if (event.language) {
            lang.current = event.language;
            showLang(event.language);
          }
          if (event.firstTokenMs !== undefined)
            measure(
              (t) =>
                (t ? t + " · " : "") +
                "First token " +
                event.firstTokenMs +
                " ms",
            );
          if (event.roleFallback)
            measure((t) => (t ? t + " · " : "") + "Response corrected");
          if (event.languageFallback)
            measure((t) => (t ? t + " · " : "") + "Language fallback");
          if (event.guarded)
            measure((t) => (t ? t + " · " : "") + "Verification required");
          if (event.missing) measure(() => "No matching approved source");
          if (event.unavailable) measure(() => "Knowledge service unavailable");
          if (event.sentence) player.sentence(event.sentence, event.source);
          if (event.done)
            measure(
              (t) =>
                (t ? t + " · " : "") +
                "Reply " +
                Math.round(performance.now() - started) +
                " ms",
            );
        }
        if (id === token.current) player.done();
      } catch (e) {
        if (id !== token.current) return;
        interrupt();
        warn(e instanceof Error ? e.message : "Connection lost.");
        if (turns.current.at(-1)?.role === "user") last(text);
        set("Error");
      }
      return;
    }
    setTimeout(() => {
      if (id === token.current)
        say(
          (history.length > 2 || /price|cost|meeting|book/i.test(value)
            ? [
                "I can’t confirm that here. Would you like help from our team?",
                "మా బృందంతో మాట్లాడాలనుకుంటున్నారా?",
                "क्या आप हमारी टीम से बात करना चाहेंगे?",
              ]
            : [
                "What would you like our team to help you with?",
                "మీకు ఎలాంటి సహాయం కావాలి?",
                "आपको किस तरह की सहायता चाहिए?",
              ])[index],
        );
    }, 650);
  }
  async function start(textOnly = false) {
    stop();
    const id = session.current;
    end(undefined);
    log([]);
    tick(0);
    startTime.current = Date.now();
    warn("");
    mute(textOnly);
    silent.current = textOnly;
    turns.current = [];
    sources.current = {};

    speechEnded.current = 0;
    last("");
    measure("");
    detect(false);
    lang.current = language;
    showLang(language);
    textMode.current = textOnly;
    sound(!textOnly);
    speaker.current = !textOnly;
    set("Connecting");
    if (!textOnly)
      try {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (session.current !== id) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = mic;
        cleanup.current = () => mic.getTracks().forEach((t) => t.stop());
        const ctx = new AudioContext();
        cleanup.current = () => {
          void ctx.close();
          mic.getTracks().forEach((t) => t.stop());
        };
        const meter = ctx.createAnalyser();
        ctx.createMediaStreamSource(mic).connect(meter);
        const samples = new Uint8Array(512),
          activity = new Activity(),
          detector = new BargeIn();

        const timer = setInterval(() => {
          meter.getByteTimeDomainData(samples);
          level.current = Math.min(
            1,
            Math.sqrt(samples.reduce((s, v) => s + (v - 128) ** 2, 0) / 512) /
              22,
          );
          if (silent.current) level.current = 0;
          const was = activity.speaking,
            voice = activity.sample(level.current);
          if (was !== voice) {
            detect(voice);
            if (!busy.current)
              speechEnded.current = voice ? 0 : performance.now() - 180;
          }
          if (
            detector.sample(
              busy.current && barge.current && !silent.current,
              level.current,
            )
          ) {
            const at = performance.now();
            listen();
            performance.measure("rrex.interruptDispatch", {
              start: at,
              end: performance.now(),
            });
          }
        }, 20);
        cleanup.current = () => {
          clearInterval(timer);
          void ctx.close();
          mic.getTracks().forEach((t) => t.stop());
        };
      } catch {
        if (session.current !== id) return;
        cleanup.current();
        cleanup.current = () => {};
        stream.current = null;
        warn("Microphone unavailable. Type a message or retry.");
      }
    say(
      [
        "Hello, I’m " +
          agent +
          ", an AI assistant from " +
          company +
          ". Is this a good time to speak?",
        `హలో, నేను ${agent}. ${company} నుంచి మాట్లాడుతున్న ఏ ఐ అసిస్టెంట్‌ని. ఇప్పుడు కాసేపు మాట్లాడొచ్చా?`,
        "नमस्ते, मैं " +
          agent +
          ", " +
          company +
          " की एआई सहायक हूँ। क्या अभी बात कर सकते हैं?",
      ][index],
    );
  }
  return (
    <div className={"studio " + (active ? "active" : "")}>
      <Suspense
        fallback={
          <div className="art">
            <div className="sphere" />
          </div>
        }
      >
        <Orb
          state={error && state === "Text" ? "Error" : state}
          level={level}
        />
      </Suspense>
      {active ? (
        <section className="conversation">
          <h2>
            {agent} · {currentLang} · {seconds}s
          </h2>
          <p role="status">
            {local ? engineName + " test" : "Demo Mode"} · {state}{" "}
            {muted && !textMode.current && " · Mic off"}{" "}
            {detected && state === "Listening" && " · Voice detected"}
          </p>
          {error && (
            <p>
              {error}{" "}
              {retry ? (
                <button onClick={() => send(retry, true)}>Retry turn</button>
              ) : (
                <button onClick={() => start(textMode.current)}>Restart</button>
              )}
            </p>
          )}
          <div className="flex gap-2 justify-center flex-wrap">
            {!textMode.current && (
              <button
                disabled={!stream.current}
                onClick={() => {
                  silent.current = !muted;
                  mute(!muted);
                  stream.current
                    ?.getAudioTracks()
                    .forEach((t) => (t.enabled = muted));
                  if (!["Thinking", "Speaking"].includes(state)) listen();
                }}
              >
                {muted ? <MicOff /> : <Mic />}
                {muted ? "Unmute" : "Mute"}
              </button>
            )}
            <button
              onClick={() => {
                speaker.current = !audio;
                sound(!audio);
                if (state === "Speaking") listen();
              }}
            >
              Audio {audio ? "on" : "off"}
            </button>
            {["Speaking", "Thinking"].includes(state) && (
              <button onClick={listen}>Interrupt</button>
            )}
            <button className="danger" onClick={() => finish()}>
              <PhoneOff />
              End call
            </button>
          </div>
          {state === "Connecting" && (
            <button onClick={() => start(true)}>Continue with text</button>
          )}
          {stream.current && (
            <label>
              <input
                style={{ width: "auto" }}
                type="checkbox"
                checked={auto}
                onChange={() => {
                  barge.current = !auto;
                  automatic(!auto);
                }}
              />{" "}
              Interrupt by speaking · Use headphones
            </label>
          )}
          {timing && <small>{timing}</small>}
          <details open>
            <summary>Live transcript</summary>
            <div
              role="log"
              ref={(el) => {
                if (el) el.scrollTop = el.scrollHeight;
              }}
            >
              {lines.map((x, i) => (
                <p key={i} className={turns.current[i]?.role}>
                  {x}
                  <Citation source={sources.current[i]} />
                </p>
              ))}
              {interim && (
                <p>
                  <i>{interim}</i>
                </p>
              )}
            </div>
          </details>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <input
              disabled={state === "Connecting"}
              maxLength={600}
              aria-label="Message"
              placeholder="Type a message"
              value={draft}
              onChange={(e) => type(e.target.value)}
            />
            <button className="primary" disabled={!draft.trim()}>
              Send
            </button>
          </form>
        </section>
      ) : report ? (
        <section className="conversation">
          <button onClick={() => end(undefined)}>Back to studio</button>
          <Report call={report} />
        </section>
      ) : (
        <>
          <h1>Hello, {account?.name ?? "Amrutha"}</h1>
          <p>Ready to test your voice agent?</p>
          <div className="choices">
            {[agents, languages].map((list, i) => (
              <label key={i}>
                {i ? <Globe /> : <AudioLines color="#087aff" />}
                <select
                  aria-label={i ? "Language" : "Agent"}
                  value={i ? language : agent}
                  onChange={(e) =>
                    save(
                      i
                        ? { language: e.target.value }
                        : { agent: e.target.value },
                    )
                  }
                >
                  {list.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            ))}
          </div>
          {account && (
            <div className="source">
              <button aria-pressed={local} onClick={() => choose(true)}>
                {engineName}
              </button>
              <button aria-pressed={!local} onClick={() => choose(false)}>
                Scripted demo
              </button>
              {local && ready !== true && (
                <button onClick={check}>
                  {ready === false ? "Unavailable · Retry" : "Checking…"}
                </button>
              )}
            </div>
          )}
          <button
            disabled={local && !ready}
            className="primary start"
            onClick={() => start()}
          >
            <Mic />
            Start test call
          </button>
          <button
            disabled={local && !ready}
            className="textmode"
            onClick={() => start(true)}
          >
            {local ? engineName : "Demo Mode"} · Use text instead
          </button>
          {account ? (
            <small>
              {local && ready === false
                ? "Check AI Engine settings or choose Scripted demo. "
                : ""}
              Browser speech may use remote services. Use fictional data.
            </small>
          ) : (
            <Link className="ai-link" to="/login">
              Sign in for local AI
            </Link>
          )}
          <div className="shortcuts">
            {[Megaphone, Users, BookOpen].map((Icon, i) => (
              <Link
                className="panel"
                key={i}
                to={["/campaigns/new", "/leads", "/knowledge"][i]}
              >
                <b className={"tile c" + i}>
                  <Icon />
                </b>
                {["Create campaign", "Import leads", "Add knowledge"][i]}
                <ArrowRight />
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
