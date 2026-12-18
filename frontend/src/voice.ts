import { teluguSpeech, teluguVoice } from "./teluguSpeech";
import { type Source, locales, languages } from "./store";
export type Message = { role: "assistant" | "user"; content: string };
export type VoiceEvent = {
  source?: Source;
  missing?: boolean;
  unavailable?: boolean;
  sentence?: string;
  language?: string;
  guarded?: boolean;
  languageFallback?: boolean;
  roleFallback?: boolean;
  ms?: number;
  firstTokenMs?: number;
  done?: boolean;
  error?: string;
};
export async function* conversation(
  org: number,
  agent_id: number,
  language: string,
  history: Message[],
  text: string,
  signal: AbortSignal,
) {
  const response = await fetch("/api/voice/turn", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Rrex": "1",
      "X-Workspace": String(org),
    },
    body: JSON.stringify({
      agent_id,
      language,
      history: history.slice(-8),
      text,
    }),
    signal,
  });
  if (!response.ok || !response.body)
    throw Error(
      response.status === 401
        ? "Sign in again to continue."
        : "Unable to start the turn. Check your workspace and connection.",
    );
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw Error("The response ended early. Try again.");
      pending += value;
      const events = pending.split("\n");
      pending = events.pop()!;
      for (const line of events) {
        if (!line) continue;
        const event: VoiceEvent = JSON.parse(line);
        if (event.error) throw Error(event.error);
        yield event;
        if (event.done) return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export interface Listener {
  lang: string;
  interimResults: boolean;
  start(): void;
  abort(): void;
  onresult: (e: {
    results: ArrayLike<
      ArrayLike<{ transcript: string }> & { isFinal: boolean }
    >;
  }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
}
const browser = window as Window & {
  SpeechRecognition?: new () => Listener;
  webkitSpeechRecognition?: new () => Listener;
};
export const Recognition =
  browser.SpeechRecognition || browser.webkitSpeechRecognition;
export function utterance(text: string, language: string, agent: string) {
  const telugu = language === "Telugu";
  const u = new SpeechSynthesisUtterance(telugu ? teluguSpeech(text) : text);
  u.lang = locales[languages.indexOf(language)];
  const voices = window.speechSynthesis.getVoices();
  const selected =
    (telugu ? teluguVoice(voices) : undefined) ??
    voices.find((v) => v.lang === u.lang) ??
    voices.find((v) => v.lang.startsWith(u.lang.split("-")[0]));
  if (selected) u.voice = selected;
  if (telugu) {
    u.rate = 0.96;
    return u;
  }
  u.pitch = agent === "Arjun" ? 0.8 : agent === "Meera" ? 1.15 : 1;
  return u;
}
export { optOut, shouldEnd, Activity } from "./activity";
