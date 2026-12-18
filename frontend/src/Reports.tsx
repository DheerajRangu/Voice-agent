import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Papa from "papaparse";
import {
  Area,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { account, manages, request } from "./Account";
import { languages, useData } from "./store";

type Group = {
  name: string;
  calls: number;
  connected: number;
  minutes: number;
  cost: number;
};
export type Report = {
  statuses: Record<string, number>;
  total: Group &
    Record<
      | "unanswered"
      | "failed"
      | "qualified"
      | "converted"
      | "customers"
      | "meetings"
      | "live"
      | "unpriced",
      number
    >;
  daily: Group[];
  agents: Group[];
  campaigns: Group[];
  heat: number[][];
  languages: Record<string, number>;
  sentiment: Record<string, number>;
};
const money = (n: number) =>
  "₹" +
  Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
const date = (offset = 0) =>
  new Date(Date.now() + 19800000 - offset * 86400000)
    .toISOString()
    .slice(0, 10);
function csv(name: string, rows: unknown[][]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff", Papa.unparse(rows, { escapeFormulae: true })], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export default function Reports({ billing }: { billing: boolean }) {
  return (
    <section className="page reports">
      {!account ? (
        <article className="panel">
          Sign in to view workspace {billing ? "usage" : "reports"}.{" "}
          <Link className="primary" to="/login">
            Sign in
          </Link>
        </article>
      ) : billing ? (
        manages() ? (
          <Billing />
        ) : (
          "Usage is available to workspace admins and managers."
        )
      ) : (
        <Analytics />
      )}
    </section>
  );
}
function Analytics() {
  const { campaigns } = useData();
  const [period, setPeriod] = useState("7"),
    [filters, set] = useState({
      start: date(6),
      end: date(),
      agent: "",
      campaign: "",
      language: "",
    });
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v),
  ).toString();
  return (
    <>
      <div className="row">
        <h1>Call performance</h1>
        <span>Simulated calls · IST</span>
      </div>
      <div className="panel fields">
        <label>
          Period
          <select
            value={period}
            onChange={(e) => {
              const v = e.target.value;
              setPeriod(v);
              if (v !== "custom")
                set({
                  ...filters,
                  start: date(+v === 0 ? 1 : +v - 1),
                  end: date(+v === 0 ? 1 : 0),
                });
            }}
          >
            <option value="1">Today</option>
            <option value="0">Yesterday</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="custom">Custom dates</option>
          </select>
        </label>
        {period === "custom" &&
          (["start", "end"] as const).map((k) => (
            <label key={k}>
              {k === "start" ? "From" : "Through"}
              <input
                type="date"
                max={date()}
                value={filters[k]}
                onChange={(e) => set({ ...filters, [k]: e.target.value })}
              />
            </label>
          ))}
        {(["agent", "campaign", "language"] as const).map((k) => (
          <label key={k}>
            {k[0].toUpperCase() + k.slice(1)}
            <select
              value={filters[k]}
              onChange={(e) => set({ ...filters, [k]: e.target.value })}
            >
              <option value="">All {k}s</option>
              {(k === "agent"
                ? account!.agents
                : k === "campaign"
                  ? campaigns
                  : languages.map((name) => ({ id: name, name }))
              ).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {filters.start && filters.end ? (
        <Results key={query} query={query} />
      ) : (
        "Choose both dates."
      )}
    </>
  );
}
function Results({ query }: { query: string }) {
  const [data, set] = useState<Report>(),
    [error, warn] = useState("");
  useEffect(() => {
    request("reports?" + query, "GET")
      .then(set)
      .catch((e) => warn(e.message));
  }, [query]);
  if (!data) return <p>{error || "Loading activity…"}</p>;
  const t = data.total,
    ratio = (a: number, b: number, unit = "") =>
      b ? (a / b).toFixed(1) + unit : "—",
    per = (n: number) => (n ? money(t.cost / n) : "—");
  const metrics = {
    "Total calls": t.calls,
    Connected: t.connected,
    "No Answer": t.unanswered,
    Failed: t.failed,
    "Total minutes": t.minutes.toFixed(2),
    "Avg. connected": ratio(t.minutes * 60, t.connected, " sec"),
    "Qualified leads": t.qualified,
    "Meetings booked": t.meetings,
    Conversion: ratio(t.converted * 100, t.customers, "%"),
    "Cost / call": per(t.calls),
    "Cost / qualified lead": per(t.qualified),
    "Cost / conversion": per(t.converted),
  };
  const groups = { Agent: data.agents, Campaign: data.campaigns };
  const breakdown = {
    Language: data.languages,
    "Estimated sentiment": data.sentiment,
    "Lead funnel": {
      Reached: t.customers,
      Qualified: t.qualified,
      Converted: t.converted,
    },
    "Call status": data.statuses,
  };
  const peak = Math.max(1, ...data.heat.flat());
  const exportRows = () =>
    csv("call-report", [
      ["Simulation filters (IST)", query],
      ...Object.entries(metrics),
      ["Group", "Name", "Calls", "Connected", "Minutes", "Estimated INR"],
      ...Object.entries({ Day: data.daily, ...groups }).flatMap(([key, rows]) =>
        rows.map((r) => [key, r.name, r.calls, r.connected, r.minutes, r.cost]),
      ),
      ...Object.entries(breakdown).flatMap(([k, v]) =>
        Object.entries(v).map(([name, n]) => [k, name, n]),
      ),
      ["Weekday", ...data.heat[0].map((_, i) => i)],
      ...data.heat.map((r, i) => [week[i], ...r]),
    ]);
  return (
    <>
      <div className="row">
        <b>
          {data.daily[0].name} – {data.daily.at(-1)?.name} · {t.live} live
        </b>
        <div className="flex gap-4 noPrint">
          <button onClick={exportRows}>Export CSV</button>
          <button onClick={() => window.print()}>Print / PDF</button>
        </div>
      </div>
      {!t.calls && <p>No simulated calls match these filters.</p>}
      {t.unpriced > 0 && (
        <p>{t.unpriced} older connections have incomplete pricing.</p>
      )}
      <div className="fields">
        {Object.entries(metrics).map(([k, v]) => (
          <article className="panel" key={k}>
            {k}
            <h2>{v}</h2>
          </article>
        ))}
      </div>
      <div className="reportGrid">
        {["Call activity", "Daily spend · " + money(t.cost)].map((title, i) => (
          <article key={title} className="panel">
            <h2>{title}</h2>
            <ResponsiveContainer width="100%" height={210}>
              <ComposedChart data={data.daily}>
                <defs>
                  <linearGradient id="wash" x2="0" y2="1">
                    <stop stopColor="#148aff" stopOpacity=".32" />
                    <stop offset="1" stopColor="#148aff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="4 4" />
                <XAxis dataKey="name" tickFormatter={(v) => v.slice(5)} />
                <YAxis width={42} allowDecimals={!!i} />
                <Tooltip contentStyle={{ background: "var(--card)" }} />
                {i ? (
                  <Line
                    name="INR"
                    dataKey="cost"
                    stroke="#9252ff"
                    strokeWidth={2}
                  />
                ) : (
                  <>
                    <Area
                      dataKey="calls"
                      stroke="#058aff"
                      fill="url(#wash)"
                      strokeWidth={2}
                    />
                    <Line
                      dataKey="connected"
                      stroke="#9252ff"
                      strokeWidth={2}
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
            {!i && "Blue · Calls　 Purple · Connected"}
          </article>
        ))}
      </div>
      <div className="reportGrid">
        {Object.entries(breakdown).map(([title, values], i) => {
          let cursor = 0;
          const slices = Object.entries(values).map(([k, v], j) => {
            const from = cursor;
            cursor += (100 * v) / (t.calls || 1);
            return {
              k,
              v,
              color: ["#148aff", "#9353ff", "#fa797a", "#8997af"][j % 4],
              range: from + "% " + cursor + "%",
            };
          });
          return (
            <article className="panel" key={title}>
              <h2>{title}</h2>
              {!slices.length
                ? "No data"
                : i === 0 && (
                    <div
                      className="ring"
                      style={{
                        background:
                          "conic-gradient(" +
                          slices.map((s) => s.color + " " + s.range).join(",") +
                          ")",
                      }}
                    />
                  )}
              {slices.map((s) => (
                <div key={s.k}>
                  <div className="row">
                    <span>
                      <strong style={{ color: s.color }}>●</strong> {s.k}
                    </span>
                    {s.v}
                  </div>
                  {i > 0 && (
                    <div
                      style={{
                        height: 9,
                        borderRadius: 9,
                        background: s.color,
                        width:
                          (100 * s.v) /
                            ((i === 2 ? t.customers : t.calls) || 1) +
                          "%",
                        margin: i === 2 ? "6px auto" : "6px 0",
                      }}
                    />
                  )}
                </div>
              ))}
            </article>
          );
        })}
      </div>
      <article className="panel">
        <h2>Calls by weekday and hour · IST</h2>
        {data.heat.map((row, i) => (
          <div className="heat" key={i}>
            {week[i]}
            {row.map((n, h) => (
              <span
                key={h}
                title={week[i] + " " + h + ":00 · " + n + " calls"}
                style={{
                  background:
                    "rgba(0,110,255," + (0.06 + (0.94 * n) / peak) + ")",
                }}
              />
            ))}
          </div>
        ))}
        <div className="heat">
          <span />
          {data.heat[0].map((_, i) => (
            <small key={i}>{i % 3 === 0 ? i : ""}</small>
          ))}
        </div>
      </article>
      {Object.entries(groups).map(([k, rows]) => (
        <article className="panel" key={k}>
          <h2>{k} performance</h2>
          {!rows.length
            ? "No activity"
            : rows.map((r, i) => (
                <div key={i} className="row reportLine">
                  <b>{r.name}</b>
                  <span>
                    {r.connected} of {r.calls} connected ·{" "}
                    {r.minutes.toFixed(2)} min · {money(r.cost)}
                  </span>
                </div>
              ))}
        </article>
      ))}
      <p>
        Conversion uses current outcomes for distinct reached leads. Qualified
        includes converted leads. Meetings count scheduled bookings created
        during this period. Filtered bookings require a linked call. Sentiment
        uses caller keywords. Costs are estimates from recorded usage.
      </p>
    </>
  );
}
const week = "Mon Tue Wed Thu Fri Sat Sun".split(" ");

type Bill = {
  settings: Record<string, string | null>;
  usage: Record<string, { units: number; cost: number }>;
  day: number;
  month: number;
  fixed: number;
  estimate: number;
  storageMB: number;
  campaigns: {
    id: number;
    name: string;
    status: string;
    spent: number;
    limit: number | null;
  }[];
};
const labels: Record<string, string> = {
  minutes: "Phone minute",
  recognition: "Speech recognition minute",
  synthesis: "Speech character",
  input_tokens: "Input token",
  output_tokens: "Output token",
  embeddings: "Embedding",
  messages: "Message",
  storage: "Storage MB / month",
  fee: "Plan / month",
  infrastructure: "Infrastructure / month",
  daily: "Daily cap",
  monthly: "Monthly cap",
  expected_minutes: "Expected minutes / call",
};
function limitText(spent: number, limit: string | number | null) {
  return (
    money(spent) +
    (limit === null
      ? " · Uncapped"
      : " / " +
        money(+limit) +
        (spent >= +limit
          ? " · Limit reached"
          : spent >= 0.8 * +limit
            ? " · Low balance"
            : ""))
  );
}
function Billing() {
  const [bill, set] = useState<Bill>(),
    [message, notify] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    request("billing", "GET")
      .then(set)
      .catch((e) => notify(e.message));
  }, []);
  async function save(body: unknown, path = "billing") {
    lock(true);
    notify("");
    try {
      set(await request(path, "PUT", body));
      notify("Saved. Review paused campaigns before resuming.");
    } catch (e) {
      notify(String(e));
    } finally {
      lock(false);
    }
  }
  if (!bill) return <p>{message || "Loading usage…"}</p>;
  const { settings: s, usage } = bill,
    admin = account?.role === "Company Admin";
  const rows = Object.entries(usage).map(
    ([key, v]) => [labels[key], v.units, v.cost] as const,
  );
  return (
    <>
      <div className="row">
        <h1>Usage & billing</h1>
        <button
          onClick={() =>
            csv("usage-" + date(), [
              ["Month (IST)", date().slice(0, 7)],
              ["Unit", "Quantity", "Estimated INR"],
              ...rows.map((r) => [...r]),
              [
                "Storage MB",
                bill.storageMB,
                bill.storageMB * Number(s.storage),
              ],
              ["Infrastructure", 1, s.infrastructure],
              ["Plan", s.plan, s.fee],
              ["Total", 1, bill.month + bill.fixed],
            ])
          }
        >
          Export usage CSV
        </button>
      </div>
      <p>
        {s.plan} · Local simulation in INR · No charges or payments. Campaign
        limits apply to variable usage only.
      </p>
      <div className="reportGrid">
        {[
          ["Today", limitText(bill.day, s.daily)],
          ["This month", limitText(bill.month, s.monthly)],
          ["Monthly total with fixed costs", money(bill.month + bill.fixed)],
        ].map(([label, value]) => (
          <article key={label} className="panel">
            {label}
            <h2>{value}</h2>
          </article>
        ))}
      </div>
      <article className="panel">
        <h2>Monthly usage · IST</h2>
        {rows.map(([key, n, c]) => (
          <div key={key} className="row reportLine">
            <span>
              {key} ×{" "}
              {Number(n).toLocaleString("en-IN", { maximumFractionDigits: 4 })}
            </span>
            <b>{money(c)}</b>
          </div>
        ))}
        <div className="row reportLine">
          Plan, infrastructure and {bill.storageMB.toFixed(3)} MB storage
          <b>{money(bill.fixed)}</b>
        </div>
        <p>
          Tokens are estimated from character counts. Storage approximates call
          and knowledge rows. Messaging is disconnected. Rates start at zero.
        </p>
      </article>
      <article className="panel">
        <h2>Campaign budgets</h2>
        <p>
          Phone estimate per sample · {money(bill.estimate)}. Other usage
          depends on the conversation.
        </p>
        {bill.campaigns.map((c) => (
          <form
            className="row reportLine"
            key={c.id}
            onSubmit={(e) => {
              e.preventDefault();
              save(
                Number(new FormData(e.currentTarget).get("amount")),
                "billing/campaign/" + c.id,
              );
            }}
          >
            <div>
              <b>
                {c.name} · {c.status}
              </b>
              <p>{limitText(c.spent, c.limit)}</p>
            </div>
            {admin && (
              <div className="flex items-center gap-3">
                <input
                  required
                  name="amount"
                  type="number"
                  min="0"
                  max="999999999"
                  aria-label={c.name + " budget"}
                  defaultValue={c.limit ?? ""}
                />
                <button disabled={busy}>Update</button>
              </div>
            )}
          </form>
        ))}
      </article>
      <p role="status">{message}</p>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          save(
            Object.fromEntries(
              [...new FormData(e.currentTarget)].map(([k, v]) => [
                k,
                v || null,
              ]),
            ),
          );
        }}
      >
        <h2>Plan and rates</h2>
        <p>
          Enter INR per unit. Leave daily or monthly caps blank for unlimited
          usage. Zero suspends campaigns. Updated rates apply to future events.
        </p>
        <fieldset disabled={!admin || busy} className="fields">
          <label>
            Plan
            <select name="plan" defaultValue={s.plan ?? "Local"}>
              {["Local", "Team", "Business"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {Object.entries(labels).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                name={key}
                required={key !== "daily" && key !== "monthly"}
                min={key === "expected_minutes" ? 0.1 : 0}
                step={key === "expected_minutes" ? 0.01 : 0.000001}
                max={key === "expected_minutes" ? 15 : 10000000}
                defaultValue={s[key] ?? ""}
              />
            </label>
          ))}
        </fieldset>
        {admin ? (
          <button className="primary" disabled={busy}>
            Save rates and limits
          </button>
        ) : (
          "Only company admins can update rates."
        )}
      </form>
    </>
  );
}
