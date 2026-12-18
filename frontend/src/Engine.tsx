import { useEffect, useState } from "react";
import { Cpu, Activity } from "lucide-react";
import { request, account } from "./Account";
type Config = {
  mode: string;
  llm: string;
  stt: string;
  tts: string;
  local: string;
  gemini: string;
  embedding: string;
  speaker: string;
  persona: string;
  language: string;
  speed: string;
  pace: number;
  tokens: number;
  limit: number;
  enabled: boolean;
  fallback: boolean;
};
type View = {
  config: Config;
  used: number;
  developer: boolean;
  keys: Record<string, boolean>;
};
import accuracy from "./voice-results.json";
type Sample = { n: number; p50: number; p90: number; p95: number };
type Stats = {
  distribution: Record<string, Sample>;
  totalDistribution: Record<string, Sample | null>;
  providers: Record<string, number>;
  timeoutCount: number;
  cachePercent: number | null;
  failedTurns: number;
  comparison: Record<string, { samples: number; medianMs: number }>;
  turns: number;
  failures: number;
  peakMiB: number;
  cpu: number;
  cost: number;
  age: number | null;
  last: Record<string, string | number>;
};
function Performance() {
  const [data, set] = useState<Stats>();
  useEffect(() => {
    let alive = true;
    function refresh() {
      request("engine/performance", "GET")
        .then((x) => {
          if (alive) set(x);
        })
        .catch(() => {
          if (alive) set(undefined);
        });
    }
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  if (!data) return <p>Waiting for developer metrics…</p>;
  const t = data.last;
  return (
    <section>
      <h3 className="row">
        <Activity size={18} />
        Live Calls performance
      </h3>
      <p>
        Current worker · {data.turns} recent turns · {data.failures} with errors
        · {data.age == null ? "Waiting for audio" : data.age + " s ago"}
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {Object.entries({
          "Total to scheduled playback (ms)": t.totalMs,
          "Endpoint (ms)": t.endpointMs,
          "Network + browser overhead (ms)": t.networkMs,
          "Playback queue (ms)": t.playbackMs,
          "Stop dispatch (ms)": t.cancelMs,
          "Audio cache hits (%)": data.cachePercent,
          "Errors (%)": data.turns
            ? ((100 * data.failedTurns) / data.turns).toFixed(1)
            : null,
          "Timeouts (%)": data.turns
            ? ((100 * data.timeoutCount) / data.turns).toFixed(1)
            : null,
          "First audio (ms)": t.firstAudioMs,
          "Recognition (ms)": t.recognitionMs,
          "Lookup (ms)": t.lookupMs,
          "LLM first token (ms)": t.llmFirstTokenMs,
          "First phrase (ms)": t.phraseMs,
          "Synthesis (ms)": t.synthesisMs,
          Model: t.model,
          "Estimated tokens/s": t.rate,
          "Mean CPU %": data.cpu,
          "Peak RAM (MiB)": data.peakMiB,
          "Conversation ₹ est.": data.cost,
        }).map(([k, v]) => (
          <div key={k} className="panel min-w-0 break-words">
            <small>{k}</small>
            <div>{v ?? "—"}</div>
          </div>
        ))}
      </div>
      <p>
        {Object.entries(data.providers)
          .map(([name, n]) => name + " × " + n)
          .join(" · ")}
      </p>
      <h4>Server first audio · P50 / P90 / P95 (ms)</h4>
      {Object.entries(data.distribution).map(([group, r]) => (
        <p key={group}>
          {group} ({r.n}) · {r.p50} / {r.p90} / {r.p95}
        </p>
      ))}
      <h4>Uncached to scheduled playback · P50 / P90 / P95 (ms)</h4>
      {Object.entries(data.totalDistribution).map(
        ([group, r]) =>
          r && (
            <p key={group}>
              {group} ({r.n}) · {r.p50} / {r.p90} / {r.p95}
            </p>
          ),
      )}
      <h4>Synthetic benchmark · mean word error rate</h4>
      {Object.entries(accuracy as Record<string, number>).map(
        ([lang, rate]) => (
          <p key={lang}>
            {lang} · {rate}%
          </p>
        ),
      )}
      {Object.entries(data.comparison).map(([model, row]) => (
        <p key={model}>
          {model} · {row.samples} audio turns · {row.medianMs} ms median
        </p>
      ))}
      <p>
        From submission to server PCM. CPU and RAM cover the API process. Costs
        cover recent external AI requests only.
      </p>
    </section>
  );
}
export function Engine() {
  const [view, set] = useState<View>(),
    [form, edit] = useState<Config>(),
    [message, show] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    request("engine", "GET")
      .then((v) => {
        set(v);
        edit(v.config);
      })
      .catch(() => show("Could not load engine settings."));
  }, []);
  if (!view || !form) return <p>{message || "Loading engine…"}</p>;
  const f = form,
    dirty = JSON.stringify(f) !== JSON.stringify(view.config);
  const cost =
    (f.tts === "Sarvam" ? 0.6 : 0) +
    (f.stt === "Sarvam" ? 0.49 : 0) +
    (f.llm === "Gemini"
      ? f.gemini.startsWith("gemini-3")
        ? 0.034
        : 0.0119
      : 0);
  function change(patch: Partial<Config>) {
    edit({ ...f, ...patch });
    show("");
  }
  function choice(
    k: keyof Config,
    label: string,
    items: string[],
    disabled = false,
  ) {
    return (
      <label>
        {label}
        <select
          disabled={disabled}
          value={String(f[k])}
          onChange={(e) => {
            const v = e.target.value;
            if (k === "mode")
              change({
                mode: v,
                enabled: false,
                llm: v === "Local" ? "Ollama" : "Gemini",
                stt: v === "Local" ? "Whisper" : "Sarvam",
                tts: v === "Cloud" ? "Sarvam" : "Local",
              });
            else change({ [k]: v });
          }}
        >
          {items.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    );
  }
  async function run(test = false) {
    if (
      test &&
      f.enabled &&
      !confirm(
        "Test the saved providers? This can use paid speech requests with synthetic audio.",
      )
    )
      return;
    if (
      !test &&
      f.enabled &&
      !confirm(
        "Allow this workspace to send speech, conversation history and profile or reply text to selected external AI providers within the saved request limit? Charges may apply.",
      )
    )
      return;
    lock(true);
    try {
      if (test) {
        const results = await request("engine/check");
        show(
          Object.entries(results)
            .map(([k, v]) => k + " · " + v)
            .join(" / "),
        );
        set(await request("engine", "GET"));
      } else {
        const result = await request("engine", "PUT", f);
        set(result);
        edit(result.config);
        show("Engine settings saved.");
      }
    } catch (e) {
      show(String(e));
    } finally {
      lock(false);
    }
  }
  return (
    <details className="panel my-4 min-w-0">
      <summary>
        <span className="inline-flex items-center gap-2">
          <Cpu size={19} />
          AI Engine · {view.config.mode}
        </span>
      </summary>
      <p>
        Live Calls uses all settings. Voice Studio uses the selected language
        model and browser audio. Knowledge stays local.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <fieldset disabled={busy} className="grid md:grid-cols-2 gap-4 min-w-0">
          {choice("mode", "Operating mode", ["Local", "Hybrid", "Cloud"])}
          {choice("language", "Recognition language", [
            "Agent",
            "English",
            "Telugu",
            "Hindi",
          ])}
          {choice(
            "llm",
            "Language model provider",
            ["Ollama", "Gemini"],
            f.mode !== "Hybrid",
          )}
          {choice(
            "stt",
            "Speech recognition",
            ["Whisper", "Sarvam"],
            f.mode !== "Hybrid",
          )}
          {choice(
            "tts",
            "Speech synthesis",
            ["Local", "Sarvam"],
            f.mode !== "Hybrid",
          )}
          {choice("embedding", "Local embeddings", ["BGE-M3"], true)}
          {(f.llm === "Ollama" || f.fallback) &&
            choice("local", "Installed Ollama model required", [
              "qwen3:1.7b",
              "qwen3:0.6b",
            ])}
          {f.llm === "Gemini" &&
            choice("gemini", "Gemini model", [
              "gemini-3.1-flash-lite",
              "gemini-2.5-flash-lite",
            ])}
          {f.tts === "Local" ? (
            choice("speaker", "Indian English voice", [
              "Auto",
              "Aman",
              "Rishi",
              "Tara",
            ])
          ) : (
            <label>
              Bulbul v4 Flash persona ID
              <input
                required
                pattern="[a-z0-9_]{1,64}"
                value={f.persona}
                onChange={(e) => change({ persona: e.target.value })}
              />
            </label>
          )}
          {choice("speed", "Response speed", ["Fast", "Balanced"])}
          <label>
            Voice speed · {f.pace}×
            <input
              type="range"
              min=".75"
              max="1.35"
              step=".05"
              value={f.pace}
              onChange={(e) => change({ pace: +e.target.value })}
            />
          </label>
          <label>
            Max generated tokens
            <input
              type="number"
              min="48"
              max="256"
              value={f.tokens}
              onChange={(e) => change({ tokens: +e.target.value })}
            />
          </label>
          <label>
            Monthly cloud request limit
            <input
              type="number"
              min="0"
              max="100000"
              value={f.limit}
              onChange={(e) => change({ limit: +e.target.value })}
            />
          </label>
          {f.mode !== "Local" && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={f.fallback}
                  onChange={(e) => change({ fallback: e.target.checked })}
                />{" "}
                Fall back to local providers
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={f.enabled}
                  onChange={(e) => change({ enabled: e.target.checked })}
                />{" "}
                Enable external requests
              </label>
            </>
          )}
        </fieldset>
        {f.mode !== "Local" && (
          <p className="break-words">
            Server keys for workspace {account?.org} ·{" "}
            {Object.entries(view.keys)
              .map(([k, v]) => k + (v ? " configured" : " missing"))
              .join(" · ")}
            . Credentials alone do not verify a connection. Sarvam uses Saaras
            v4 and Bulbul v4 Flash.
          </p>
        )}
        <p>
          {view.used} requests this month · Estimated ₹{cost.toFixed(3)}/min
          when active · 300 characters, 1,000 input and 100 output tokens,
          ₹85/USD. Excludes hardware and telephone charges.
        </p>
        <div className="row">
          <button className="primary" disabled={busy}>
            Save engine
          </button>
          <button
            type="button"
            disabled={busy || dirty}
            onClick={() => run(true)}
          >
            Test providers
          </button>
        </div>
        <p role="status">{message}</p>
      </form>
      {view.developer && <Performance />}
    </details>
  );
}
