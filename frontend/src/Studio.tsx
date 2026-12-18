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
import {
  type LocalInput,
  createInput,
  localLanguages,
  speechError,
} from "./studioInput";
import { BargeIn, ignoreRecognition } from "./activity";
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
import { demoReply } from "./demoDialogue";
import { gymSummary, type GymBrief } from "./demoGym";
import demoLines from "./teluguDemo.json";
const clips = import.meta.glob<string>("./generated-telugu/*.wav", {
  eager: true,
  query: "?url",
  import: "default",
});
function demoClip(name: string, key: string) {
  return clips[`./generated-telugu/${name}-${key}.wav`];
}
const demoVoices = ["Sravani", "Bhavana", "Lakshmi"].filter((name) =>
  Object.keys(demoLines).every((key) => demoClip(name, key)),
);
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
        {c.requirements ||
          c.lines.filter((x) => x.startsWith("You")).join(" / ") ||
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
  const micInput = useRef<LocalInput | null>(null);
  const micChoice = useRef("");
  const inputMeter = useRef<HTMLMeterElement>(null);
  const [microphones, listMics] = useState<MediaDeviceInfo[]>([]);
  const [micId, displayMic] = useState("");
  const teluguEngine = useRef("Whisper");
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const [previewing, markPreview] = useState(false);
  function stopPreview() {
    previewAudio.current?.pause();
    previewAudio.current = null;
    markPreview(false);
  }
  function previewVoice() {
    if (previewAudio.current) {
      stopPreview();
      return;
    }
    const clip = new Audio(demoClip(preset, "site"));
    previewAudio.current = clip;
    markPreview(true);
    const done = () => {
      if (previewAudio.current === clip) stopPreview();
    };
    clip.onended = done;
    clip.onerror = done;
    void clip.play().catch(done);
  }
  const availableInput = useRef<string[]>([]);
  const preferLocal = useRef(false);
  const [inputLabel, labelInput] = useState("");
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
    [quietMic, showQuietMic] = useState(false),
    [auto, automatic] = useState(true),
    [currentLang, showLang] = useState(language),
    [timing, measure] = useState(""),
    [retry, last] = useState("");
  const [voices, setVoices] = useState<string[]>(account ? [] : demoVoices);
  const [preset, setPreset] = useState("Sravani");
  const neural = useRef<AudioContext | null>(null);
  const [handsFree, setHandsFree] = useState(true);
  const autoListen = useRef(true);
  const playbackText = useRef("");
  const echoUntil = useRef(0);
  const recentPlayback = () =>
    performance.now() < echoUntil.current ? playbackText.current : "";
  const stopSpeech = useRef(() => {});
  const script = useRef<ReturnType<typeof demoReply>["key"][]>([]);
  const brief = useRef<GymBrief | undefined>(undefined);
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
        setVoices(info.teluguVoices ?? []);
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
  function interrupt(preserveOnset = false) {
    token.current++;
    busy.current = false;
    pending.current?.abort();
    pending.current = null;
    partial("");
    showQuietMic(false);
    detect(false);
    if (!preserveOnset) micInput.current?.cancel();
    const old = recognizer.current;
    recognizer.current = null;
    old?.abort();
    if (echoUntil.current === Infinity)
      echoUntil.current = performance.now() + 4000;
    stopSpeech.current();
    stopSpeech.current = () => {};
    window.speechSynthesis?.cancel();
  }
  function stop() {
    session.current++;
    interrupt();
    void neural.current?.close();
    neural.current = null;
    releaseMic();
  }
  function releaseMic() {
    micInput.current?.close();
    micInput.current = null;
    cleanup.current();
    cleanup.current = () => {};
    stream.current = null;
    level.current = 0;
  }
  useEffect(
    () => () => {
      previewAudio.current?.pause();
      stop();
    },
    [],
  );
  useEffect(() => {
    if (active) {
      const id = setInterval(
        () => tick(Math.floor((Date.now() - startTime.current) / 1000)),
        500,
      );
      return () => clearInterval(id);
    }
  }, [active]);
  function listen(bargeIn = false, manual = false) {
    interrupt(bargeIn);
    if (textMode.current) return set("Text");
    if (silent.current) return set("Muted");
    const C = Recognition;
    const input = micInput.current;
    const canUseLocal = input && availableInput.current.includes(lang.current);
    // A retry or language switch must not enable browser recognition when
    // the user explicitly disabled automatic voice turns.
    if (!autoListen.current && !(manual && canUseLocal)) {
      return set("Manual");
    }
    if (
      stream.current &&
      canUseLocal &&
      (manual || preferLocal.current || !C || lang.current === "Telugu")
    ) {
      const current = token.current;
      labelInput(
        "Local " +
          (lang.current === "Telugu" ? teluguEngine.current : "Whisper"),
      );
      set(manual ? "Recording" : "Listening");
      input.listen(
        lang.current,
        (speaking, waiting) => {
          if (current !== token.current) return;
          detect(speaking);
          showQuietMic(waiting);
        },
        () => set("Transcribing"),
        (text, ms, engine) => {
          if (current !== token.current) return;
          if (engine && lang.current === "Telugu")
            teluguEngine.current = engine;
          if (!ignoreRecognition(text, manual ? "" : recentPlayback())) {
            void send(text, false, ms);
            return;
          }
          listen();
          if (manual && !text) {
            partial(
              lang.current === "Telugu"
                ? "సరిగ్గా వినిపించలేదు. మళ్లీ చెబుతారా?"
                : "I didn’t catch that. Please repeat.",
            );
          }
        },
        (message) => {
          if (current !== token.current) return;
          set("Error");
          warn(message);
        },
        manual,
      );
      return;
    }
    labelInput("Browser speech");
    if (!stream.current || !C) {
      set("Text");
      if (stream.current) warn("Speech recognition unavailable. Type below.");
      return;
    }
    function failed(code: string) {
      if (canUseLocal && !["not-allowed", "audio-capture"].includes(code)) {
        preferLocal.current = true;
        listen();
        return;
      }
      interrupt();
      set("Error");
      warn(speechError(code));
    }
    let r: Listener;
    try {
      r = new C();
    } catch {
      failed("start");
      return;
    }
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
      if (ignoreRecognition(text, recentPlayback())) {
        listen();
        return;
      }
      if (text)
        void send(
          text,
          false,
          Math.round(performance.now() - (speechEnded.current || started)),
        );
    };
    r.onerror = (e) => {
      if (
        recognizer.current === r &&
        (e.error !== "no-speech" || canUseLocal)
      ) {
        failed(e.error);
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
      failed("start");
    }
  }
  function playback(id: number, started: number) {
    const waiting: (() => void)[] = [];
    const playNext = () => {
      if (id !== token.current) return;
      const next = waiting.shift();
      next?.();
    };
    let queued = 0,
      complete = false,
      audible = false;
    function resume() {
      if (id === token.current && complete && !queued) {
        listen();
      }
    }
    return {
      sentence(text: string, source?: Source) {
        if (id !== token.current) return;
        if (source) sources.current[turns.current.length] = source;
        add("assistant", text);
        if (!speaker.current) return;
        const org = account?.org;
        const ctx =
          lang.current === "Telugu" && voices.includes(preset)
            ? neural.current
            : null;
        if (!ctx && !window.speechSynthesis) return;
        const queuedAt = performance.now();
        const language = lang.current;
        queued++;
        const startedPlaying = () => {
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
          playbackText.current = text;
          echoUntil.current = Infinity;
        };
        const ended = () => {
          queued--;
          if (queued) setTimeout(playNext, 130);
          resume();
        };
        const failed = () => {
          if (id !== token.current) return;
          warn("Voice output unavailable. Read the transcript.");
          queued--;
          if (queued) setTimeout(playNext, 130);
          resume();
        };
        set("Speaking");
        waiting.push(() => {
          if (!ctx) {
            const u = utterance(text, language, agent);
            u.onstart = startedPlaying;
            u.onend = ended;
            u.onerror = failed;
            window.speechSynthesis.speak(u);
            return;
          }
          const controller = new AbortController();
          let source: AudioBufferSourceNode | undefined;
          stopSpeech.current = () => {
            controller.abort();
            source?.stop();
          };
          void (async () => {
            const key = Object.entries(demoLines).find(
              ([, line]) => line === text,
            )?.[0];
            if (!org && !key) throw Error("Unknown demo line");
            const result = !org
              ? await fetch(demoClip(preset, key!), {
                  signal: controller.signal,
                })
              : await fetch("/api/voice/telugu", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "X-Rrex": "1",
                    "X-Workspace": String(org),
                  },
                  signal: controller.signal,
                  body: JSON.stringify({ text, voice: preset }),
                });
            if (!result.ok) throw Error("Speech unavailable");
            const buffer = await ctx.decodeAudioData(
              await result.arrayBuffer(),
            );
            if (id !== token.current) return;
            source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.onended = () => {
              if (id === token.current) {
                stopSpeech.current = () => {};
                ended();
              }
            };
            micInput.current?.echo.start(
              buffer.getChannelData(0),
              buffer.sampleRate,
              performance.now(),
            );
            source.start();
            startedPlaying();
          })().catch(failed);
        });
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
      : !local &&
          script.current.includes("human") &&
          script.current.lastIndexOf("human") >
            script.current.lastIndexOf("decline")
        ? "Human assistance requested · Demo only. No transfer or message sent."
        : brief.current && !script.current.includes("meeting")
          ? "Gym app enquiry · Review the requirements. No follow-up scheduled."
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
      requirements: brief.current ? gymSummary(brief.current) : undefined,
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
      if (id !== token.current) return;
      const reply = demoReply(text, index, script.current, brief.current);
      brief.current = reply.brief;
      script.current.push(reply.key);
      say(reply.text);
    }, 300);
  }
  async function start(textOnly = false) {
    stopPreview();
    stop();
    if (!textOnly && voices.includes(preset) && window.AudioContext) {
      neural.current = new AudioContext();
      void neural.current
        .resume()
        .catch(() => warn("Enable browser audio and retry."));
    }
    const id = session.current;
    end(undefined);
    log([]);
    tick(0);
    startTime.current = Date.now();
    warn("");
    mute(textOnly);
    silent.current = textOnly;
    turns.current = [];
    script.current = [];
    brief.current = undefined;
    playbackText.current = "";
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
    labelInput("");
    preferLocal.current = false;
    availableInput.current = [];
    set("Connecting");
    if (!textOnly) await connectMic(id);
    if (id !== session.current) return;
    say(
      [
        "Hello, I’m " +
          agent +
          ", an AI assistant from " +
          company +
          ". Is this a good time to speak?",
        !account && Object.hasOwn(demoLines, agent)
          ? demoLines[agent as keyof typeof demoLines]
          : `హలో అండి, నేను ${company} AI అసిస్టెంట్ ${agent}. ఓ నిమిషం మాట్లాడొచ్చా?`,
        "नमस्ते, मैं " +
          agent +
          ", " +
          company +
          " की एआई सहायक हूँ। क्या अभी बात कर सकते हैं?",
      ][index],
    );
  }
  async function retryMic(deviceId = micChoice.current) {
    micChoice.current = deviceId;
    interrupt();
    releaseMic();
    const id = ++session.current;
    warn("");
    mute(false);
    silent.current = false;
    set("Connecting");
    await connectMic(id);
    if (session.current !== id) return;
    if (stream.current) listen();
    else set("Error");
  }
  async function connectMic(id: number) {
    try {
      const localCheck = localLanguages();
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(micChoice.current
            ? { deviceId: { exact: micChoice.current } }
            : {}),
          channelCount: { ideal: 1 },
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
      const track = mic.getAudioTracks()[0];
      displayMic(track.getSettings().deviceId ?? micChoice.current);
      const refreshDevices = () => {
        void navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            if (session.current === id && stream.current === mic)
              listMics(
                devices.filter(
                  (device) => device.kind === "audioinput" && device.deviceId,
                ),
              );
          })
          .catch(() => {});
      };
      refreshDevices();
      cleanup.current = () => mic.getTracks().forEach((t) => t.stop());
      const { languages: supported, teluguEngine: engine } = await localCheck;
      if (session.current !== id) return;
      teluguEngine.current = engine ?? "Whisper";
      const ctx = new AudioContext(
        supported.length ? { sampleRate: 16000 } : {},
      );
      cleanup.current = () => {
        void ctx.close();
        mic.getTracks().forEach((t) => t.stop());
      };
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const meter = ctx.createAnalyser();
      const source = ctx.createMediaStreamSource(mic);
      source.connect(meter);
      const canInterrupt = () =>
        busy.current && barge.current && !silent.current && autoListen.current;
      const interruptForSpeech = () => {
        if (!canInterrupt()) return;
        const at = performance.now();
        listen(true);
        performance.measure("rrex.interruptDispatch", {
          start: at,
          end: performance.now(),
        });
      };
      if (supported.length && ctx.audioWorklet) {
        try {
          const input = await createInput(ctx, source, interruptForSpeech);
          if (session.current !== id) {
            input.close();
            return;
          }
          micInput.current = input;
          availableInput.current = supported;
        } catch {
          if (session.current !== id) return;
        }
      }
      mic.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (session.current !== id) return;
        interrupt();
        releaseMic();
        set("Error");
        warn("Microphone disconnected. Reconnect it and retry, or type below.");
      });
      navigator.mediaDevices.addEventListener("devicechange", refreshDevices);
      meter.fftSize = 512;
      const samples = new Float32Array(512),
        activity = new Activity(),
        detector = new BargeIn();

      const timer = setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        const rms = silent.current
          ? 0
          : Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length);
        level.current = Math.min(1, (rms * 128) / 22);
        if (inputMeter.current)
          inputMeter.current.value = Math.max(
            0,
            1 + Math.log10(Math.max(0.0001, rms)) / 4,
          );
        micInput.current?.preroll(canInterrupt());
        const was = activity.speaking,
          voice = activity.sample(level.current);
        if (was !== voice) {
          if (recognizer.current) detect(voice);
          if (!busy.current)
            speechEnded.current = voice ? 0 : performance.now() - 180;
        }
        if (!micInput.current && detector.sample(canInterrupt(), level.current))
          interruptForSpeech();
      }, 20);
      cleanup.current = () => {
        clearInterval(timer);
        navigator.mediaDevices.removeEventListener(
          "devicechange",
          refreshDevices,
        );
        void ctx.close();
        mic.getTracks().forEach((t) => t.stop());
      };
    } catch (e) {
      if (session.current !== id) return;
      releaseMic();
      if (e instanceof DOMException && e.name === "NotAllowedError")
        warn(speechError("not-allowed"));
      else if (micChoice.current) {
        micChoice.current = "";
        displayMic("");
        warn(
          "Selected microphone unavailable. Retry to use the browser default.",
        );
      } else warn("Microphone unavailable. Type a message or retry.");
    }
  }
  const localMic = Boolean(
    stream.current &&
    micInput.current &&
    availableInput.current.includes(currentLang),
  );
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
            {currentLang === "Telugu" &&
              audio &&
              (neural.current && voices.includes(preset)
                ? " · " + preset + (account ? " · Neural" : " · Neural demo")
                : " · Device voice")}
          </h2>
          <p role="status">
            {local ? engineName + " test" : "Demo Mode"} · {state}{" "}
            {muted && !textMode.current && " · Mic off"}{" "}
            {inputLabel &&
              ["Listening", "Transcribing"].includes(state) &&
              " · " + inputLabel}
            {detected && state === "Listening" && " · Voice detected"}
            {state === "Recording" && " · Speak now, up to 13 seconds"}
            {state === "Manual" &&
              (localMic
                ? " · Choose Talk manually to speak"
                : " · Type below or enable Auto-listen")}
          </p>
          {localMic && (
            <div className="mic-input">
              <Mic size={17} aria-hidden="true" />
              <select
                aria-label="Microphone"
                value={micId}
                disabled={
                  muted || !["Listening", "Manual", "Error"].includes(state)
                }
                onChange={(event) => {
                  preferLocal.current = true;
                  void retryMic(event.target.value);
                }}
              >
                {!microphones.some((d) => d.deviceId === micId) && (
                  <option value={micId}>
                    {stream.current?.getAudioTracks()[0]?.label ||
                      "Default microphone"}
                  </option>
                )}
                {microphones.map((device, i) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label || "Microphone " + (i + 1)}
                  </option>
                ))}
              </select>
              <meter
                aria-label="Microphone level"
                min={0}
                max={1}
                ref={inputMeter}
              />
            </div>
          )}
          {(error || quietMic) && (
            <p>
              {error ||
                "No speech detected yet. Check the mic level or try Talk manually."}{" "}
              {retry ? (
                <button onClick={() => send(retry, true)}>Retry turn</button>
              ) : !textMode.current &&
                (quietMic || state === "Error" || !stream.current) ? (
                <button onClick={() => retryMic()}>Retry microphone</button>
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
            {localMic && ["Listening", "Manual"].includes(state) && (
              <button
                onClick={() => {
                  warn("");
                  listen(false, true);
                }}
              >
                Talk manually
              </button>
            )}
            {state === "Recording" && (
              <>
                <button
                  className="primary"
                  onClick={() => micInput.current?.submit()}
                >
                  Send voice
                </button>
                <button onClick={() => listen()}>Cancel</button>
              </>
            )}
            {["Speaking", "Thinking"].includes(state) && (
              <button onClick={() => listen()}>Interrupt</button>
            )}
            <button className="danger" onClick={() => finish()}>
              <PhoneOff />
              End call
            </button>
          </div>
          {state === "Connecting" && (
            <button onClick={() => start(true)}>Continue with text</button>
          )}
          {stream.current && !textMode.current && (localMic || !handsFree) && (
            <label>
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={handsFree}
                disabled={state === "Recording" || state === "Connecting"}
                onChange={(event) => {
                  autoListen.current = event.target.checked;
                  setHandsFree(event.target.checked);
                  if (["Manual", "Listening", "Transcribing"].includes(state))
                    listen();
                }}
              />{" "}
              Auto-listen
            </label>
          )}
          {stream.current && handsFree && (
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
                  onChange={(e) => {
                    stopPreview();
                    save(
                      i
                        ? { language: e.target.value }
                        : { agent: e.target.value },
                    );
                  }}
                >
                  {list.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            ))}
          </div>
          {(account || language === "Telugu") && (
            <div className="source">
              {account && (
                <button aria-pressed={local} onClick={() => choose(true)}>
                  {engineName}
                </button>
              )}
              {language === "Telugu" && voices.length > 0 && (
                <select
                  aria-label="Telugu voice"
                  value={preset}
                  onChange={(e) => {
                    stopPreview();
                    setPreset(e.target.value);
                  }}
                >
                  {voices.map((name) => (
                    <option key={name} value={name}>
                      {name} · Neural
                    </option>
                  ))}
                  <option value="">Device voice</option>
                </select>
              )}
              {language === "Telugu" &&
                voices.includes(preset) &&
                demoClip(preset, "site") && (
                  <button onClick={previewVoice}>
                    {previewing ? "Stop preview" : "Preview voice"}
                  </button>
                )}
              {language === "Telugu" && !voices.length && (
                <small>
                  {account && ready === undefined
                    ? "Checking voices…"
                    : "Device voice · Neural voices unavailable"}
                </small>
              )}
              {account && (
                <button aria-pressed={!local} onClick={() => choose(false)}>
                  Scripted demo
                </button>
              )}
              {local && ready !== true && (
                <button onClick={check}>
                  {ready === false ? "Unavailable · Retry" : "Checking…"}
                </button>
              )}
            </div>
          )}
          <button
            disabled={
              (local && !ready) ||
              Boolean(account && language === "Telugu" && ready === undefined)
            }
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
