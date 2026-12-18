import { useState, useEffect } from "react";
import { account, request } from "./Account";
type Config = {
  provider: string;
  number: string;
  incoming: string;
  outgoing: string;
  codec: string;
  test_mode: true;
};
type View = { config: Config; stopped: boolean; credentials: boolean };
const choices = {
  provider: ["Simulator", "Plivo", "Exotel"],
  incoming: ["Disabled", "AI assistant", "Operator"],
  outgoing: ["Disabled", "Internal preview"],
  codec: ["PCM 16000", "PCM 8000", "G711 mu-law"],
};
export function Telephony() {
  const [view, set] = useState<View>(),
    [form, edit] = useState<Config>(),
    [message, show] = useState(""),
    [busy, lock] = useState(false),
    [target, type] = useState("");
  useEffect(() => {
    request("telephony", "GET")
      .then((v) => {
        set(v);
        edit(v.config);
      })
      .catch((e) => show(e.message));
  }, []);
  if (!view || !form) return <p>{message || "Loading telephony…"}</p>;
  const dirty = JSON.stringify(form) !== JSON.stringify(view.config);
  async function run(path: string, body?: unknown) {
    lock(true);
    show("");
    try {
      const result = await request(
        "telephony" + path,
        path ? "POST" : "PUT",
        body,
      );
      if (result.message) show(result.message);
      else {
        set(result);
        if (!path) edit(result.config);
        show(
          path
            ? result.stopped
              ? "Simulations stopped and blocked."
              : "Simulations enabled."
            : "Test settings saved.",
        );
      }
    } catch (e) {
      show(String(e));
    } finally {
      lock(false);
    }
  }
  function choice(key: keyof typeof choices, label: string) {
    return (
      <label>
        {label}
        <select
          value={form![key]}
          onChange={(e) => edit({ ...form!, [key]: e.target.value })}
        >
          {choices[key].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <details className="panel">
      <summary>
        Telephony configuration · {view.stopped ? "Stopped" : "Test mode"}
      </summary>
      <p>
        Simulation only. Incoming routes and audio formats are planning
        settings. Live calling is disabled.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("", form);
        }}
      >
        <fieldset className="grid gap-3 md:grid-cols-2 min-w-0" disabled={busy}>
          {choice("provider", "Provider")}
          <label>
            Business phone number
            <input
              type="tel"
              pattern="[+]91[0-9]{10}"
              placeholder="+91 followed by 10 digits"
              value={form.number}
              onChange={(e) => edit({ ...form, number: e.target.value })}
            />
          </label>
          {choice("incoming", "Incoming calls")}
          {choice("outgoing", "Outgoing calls")}
          {choice("codec", "Audio streaming")}
        </fieldset>
        {form.provider === "Plivo" && (
          <p>
            Server credentials · {view.credentials ? "Configured" : "Missing"}.
            Set RREX_PLIVO_{account?.org}_AUTH_ID and RREX_PLIVO_{account?.org}
            _AUTH_TOKEN on the API host. The check reads account metadata only.
          </p>
        )}
        {form.provider === "Exotel" && (
          <p>Research only. No connection adapter.</p>
        )}
        <div className="flex flex-wrap gap-3">
          <button className="primary" disabled={busy}>
            Save settings
          </button>
          <button
            type="button"
            disabled={busy || dirty || form.provider === "Exotel"}
            onClick={() => run("/check")}
          >
            Test connection
          </button>
        </div>
      </form>
      {form.outgoing === "Internal preview" && form.provider === "Plivo" && (
        <label>
          Authorized internal number
          <input
            type="tel"
            value={target}
            onChange={(e) => type(e.target.value)}
          />
          <button
            disabled={dirty || busy || view.stopped || !target}
            onClick={() => run("/preview", target)}
          >
            Check allowlist
          </button>
        </label>
      )}
      <button
        className={view.stopped ? "primary" : "danger"}
        disabled={busy}
        onClick={() => run("/stop", !view.stopped)}
      >
        {view.stopped ? "Resume simulations" : "Emergency stop"}
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
