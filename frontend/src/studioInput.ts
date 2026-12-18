import {
  BargeIn,
  PlaybackEcho,
  ManualTurn,
  StudioTurn,
  prepareSpeech,
} from "./activity";

const headers = { "X-Rrex": "1", "Content-Type": "application/octet-stream" };

type LocalSupport = { languages: string[]; teluguEngine?: string };
export async function localLanguages(): Promise<LocalSupport> {
  if (!["localhost:5173", "127.0.0.1:5173"].includes(location.host))
    return { languages: [] };
  try {
    const result = await fetch("/api/studio-input/check", {
      method: "POST",
      headers,
      body: new Uint8Array(0),
      signal: AbortSignal.timeout(2000),
    });
    const data = result.ok && (await result.json());
    return Array.isArray(data.languages) ? data : { languages: [] };
  } catch {
    return { languages: [] };
  }
}

export function speechError(code: string) {
  switch (code) {
    case "not-allowed":
      return "Microphone or speech access was denied. Check the site permissions.";
    case "audio-capture":
      return "The browser lost the microphone. Reconnect it or select another input.";
    case "network":
      return "The browser speech service couldn’t connect. Check your connection or type below.";
    case "language-not-supported":
      return "The browser cannot recognize this language. Choose another input language or type below.";
    case "service-not-allowed":
      return "The browser blocked its speech service. Check speech permissions or type below.";
    default:
      return "The browser stopped listening. Retry the microphone or type below.";
  }
}

export type LocalInput = {
  listen: (
    language: string,
    onActivity: (speaking: boolean, waiting: boolean) => void,
    onSubmit: () => void,
    onText: (text: string, ms: number, engine?: string) => void,
    onFailure: (message: string) => void,
    manual?: boolean,
  ) => void;
  submit: () => void;
  echo: PlaybackEcho;
  preroll: (enabled: boolean) => void;
  cancel: () => void;
  close: () => void;
};

// The worklet shares Studio's microphone. Discard frames outside listening turns.
export async function createInput(
  ctx: AudioContext,
  source: MediaStreamAudioSourceNode,
  onInterrupt: () => void,
): Promise<LocalInput> {
  if (ctx.sampleRate !== 16000) throw Error("Unsupported capture rate");
  await ctx.audioWorklet.addModule("/pcm.js");
  const node = new AudioWorkletNode(ctx, "pcm");
  // Drain the port during the greeting so queued echo cannot become the first turn.
  node.port.start();
  source.connect(node);
  node.connect(ctx.destination);
  let active: AbortController | undefined;
  const detector = new BargeIn();
  const echo = new PlaybackEcho();
  let retain = false;
  const recent: Int16Array[] = [];
  let submitManual: (() => void) | undefined;
  let consume: ((data: Int16Array) => void) | undefined;
  node.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
    if (!consume && !retain) return;
    const frame = new Int16Array(data);
    echo.filter(frame, performance.now());
    if (consume) consume(frame);
    else if (retain) {
      recent.push(frame);
      if (recent.length > 10) recent.shift();
      if (detector.sampleFrame(true, frame)) onInterrupt();
    }
  };
  function cancel() {
    submitManual = undefined;
    consume = undefined;
    retain = false;
    detector.sample(false, 0);
    recent.length = 0;
    active?.abort();
    active = undefined;
  }
  return {
    cancel,
    echo,
    submit() {
      submitManual?.();
    },
    preroll(enabled) {
      retain = enabled;
      if (!enabled) {
        recent.length = 0;
        detector.sample(false, 0);
      }
    },
    close() {
      cancel();
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    },
    listen(language, onActivity, onSubmit, onText, onFailure, manual = false) {
      const startFrames = recent.splice(0);
      cancel();
      const turn = new AbortController();
      active = turn;
      const capture = manual ? new ManualTurn() : new StudioTurn(language);
      if (capture instanceof StudioTurn)
        for (const frame of startFrames) capture.push(frame);
      let lastFrame = performance.now();
      let speaking = false;
      let waiting = false;
      const began = lastFrame;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const monitor = window.setInterval(() => {
        const now = performance.now();
        if (now - lastFrame >= 3000) {
          cancel();
          onFailure("Microphone audio stopped. Check your input and retry.");
        } else if (
          capture instanceof StudioTurn &&
          !capture.hasSpeech &&
          !waiting &&
          now - began >= 6000
        ) {
          waiting = true;
          onActivity(false, true);
        }
      }, 500);
      const clearMonitor = () => window.clearInterval(monitor);
      turn.signal.addEventListener("abort", clearMonitor, { once: true });
      if (capture instanceof ManualTurn) {
        submitManual = () => {
          const clip = capture.finish();
          if (!clip) {
            cancel();
            onFailure(
              "No clear audio. Check the microphone level and speak for a little longer.",
            );
            return;
          }
          void submit(clip);
        };
      }
      consume = (frame) => {
        if (turn.signal.aborted) return;
        lastFrame = performance.now();
        if (capture instanceof ManualTurn) {
          if (capture.push(frame)) submitManual?.();
          return;
        }
        const frames = capture.push(frame);
        if (speaking !== capture.speaking) {
          speaking = capture.speaking;
          onActivity(speaking, false);
        }
        if (frames) void submit(frames);
      };
      async function submit(frames: Int16Array<ArrayBuffer>) {
        submitManual = undefined;
        clearMonitor();
        consume = undefined;
        onSubmit();
        const start = performance.now();
        const timeout = window.setTimeout(() => {
          if (active === turn) {
            cancel();
            onFailure("Local recognition timed out. Retry or type below.");
          }
        }, 22000);
        try {
          const r = await fetch(
            "/api/studio-input/recognize?language=" +
              encodeURIComponent(language),
            {
              method: "POST",
              headers,
              body: prepareSpeech(frames).buffer,
              signal: turn.signal,
            },
          );
          if (turn.signal.aborted) return;
          if (!r.ok) {
            onFailure(
              r.status === 429
                ? "Local recognition is busy. Retry in a moment."
                : "Local speech input is unavailable. Retry or type below.",
            );
            return;
          }
          const { text, engine } = await r.json();
          if (!turn.signal.aborted)
            onText(text, Math.round(performance.now() - start), engine);
        } catch {
          if (!turn.signal.aborted)
            onFailure(
              "Lost connection to local speech input. Retry or type below.",
            );
        } finally {
          window.clearTimeout(timeout);
        }
      }
    },
  };
}
