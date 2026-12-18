import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Phone,
  Users,
  Calendar,
  Plus,
  Megaphone,
  Layers,
  Ellipsis,
} from "lucide-react";
import { agents, languages, save, useData } from "./store";
const colors = ["#058aff", "#9450ff", "#ff6968"];
const week = [130, 187, 150, 198, 255, 210, 275];
import { account, mutate, manages, request } from "./Account";
export function Campaigns() {
  const { campaigns } = useData();
  const [error, warn] = useState("");
  useEffect(() => {
    if (!account) return;
    let active = true;
    request("workspace", "GET")
      .then((data) => {
        if (active && data.org === account?.org)
          save({ campaigns: data.campaigns });
      })
      .catch(() => warn("Unable to refresh campaign progress."));
    return () => {
      active = false;
    };
  }, []);
  const [days, range] = useState(7),
    [open, toggle] = useState(-1);
  const [report, setReport] = useState<import("./Reports").Report>();
  useEffect(() => {
    if (!account) return;
    let alive = true;
    request(
      "reports?start=" +
        new Date(Date.now() + 19800000 - (days - 1) * 86400000)
          .toISOString()
          .slice(0, 10),
      "GET",
    )
      .then((r) => {
        if (alive) setReport(r);
      })
      .catch(() => warn("Unable to load activity."));
    return () => {
      alive = false;
    };
  }, [days]);
  const data = account
    ? (report?.daily.map((r) => ({
        day: r.name.slice(5),
        Calls: r.calls,
        Connected: r.connected,
      })) ?? [])
    : Array.from({ length: days }, (_, i) => ({
        day: days === 7 ? "Mon Tue Wed Thu Fri Sat Sun".split(" ")[i] : i + 1,
        Calls: week[i % 7] + Math.floor(i / 7) * 10,
        Connected: [72, 125, 98, 125, 162, 128, 160][i % 7],
      }));
  return (
    <section className="page">
      <div className="row">
        <h1>Campaign overview</h1>
        {manages() && (
          <Link className="primary" to="/campaigns/new">
            <Plus /> New campaign
          </Link>
        )}
      </div>
      {error && <small>{error}</small>}
      <div className="stats">
        {[Phone, Users, Calendar].map((Icon, i) => (
          <article className="panel flex gap-4 items-center" key={i}>
            <b className={"tile c" + i}>
              <Icon />
            </b>
            <div>
              {["Calls made", "Qualified leads", "Meetings booked"][i]}
              <h1>
                {account
                  ? report
                    ? [
                        report.total.calls,
                        report.total.qualified,
                        report.total.meetings,
                      ][i]
                    : "…"
                  : ["1,248", "312", "86"][i]}
              </h1>
            </div>
            {!account && (
              <svg
                viewBox="0 0 150 65"
                width="40%"
                className="absolute right-4 bottom-3"
              >
                <defs>
                  <linearGradient id={"c" + i} x2="0" y2="1">
                    <stop stopColor={colors[i]} stopOpacity=".28" />
                    <stop offset="1" stopColor={colors[i]} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  stroke={colors[i]}
                  strokeWidth="2"
                  fill={"url(#c" + i + ")"}
                  d="M1 54 C26 55 25 33 49 40 S76 15 100 23 S131 15 148 4"
                />
              </svg>
            )}
          </article>
        ))}
      </div>
      <article className="panel">
        <div className="row">
          <h2>Call activity</h2>
          <select
            aria-label="Period"
            value={days}
            onChange={(e) => range(+e.target.value)}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </div>
        <div style={{ height: "clamp(196px,23vh,310px)" }}>
          <ResponsiveContainer>
            <AreaChart data={data} margin={{ top: 16, right: 16 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="4 3" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} />
              <YAxis width={42} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: "var(--card)" }} />
              {["Calls", "Connected"].map((k, i) => (
                <Area
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={colors[i]}
                  strokeWidth={2}
                  fill={colors[i]}
                  fillOpacity={0.13}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </article>
      <article className="panel">
        <h2>Campaigns</h2>
        {!campaigns.length && <p>No campaigns yet</p>}
        <div className="gridrow heading">
          <span>Campaign</span>
          <span>Status</span>
          <span>Progress</span>
          <span>Leads</span>
        </div>
        {campaigns.map((c, i) => (
          <div key={i}>
            <div className="gridrow">
              <strong>
                <b className={"tile c" + (i % 3)}>
                  {[<Megaphone />, <Calendar />, <Layers />][i % 3]}
                </b>
                {c.name}
              </strong>
              <span className={"pill " + c.status}>
                ● {c.progress === 100 ? "Completed" : c.status}
              </span>
              <div className="flex gap-3 items-center">
                <progress
                  style={{ color: colors[i % 3] }}
                  value={c.progress}
                  max="100"
                />
                {c.progress}%
              </div>
              <span>{c.count}</span>
              <button
                aria-label={"Manage " + c.name}
                onClick={() => toggle(open === i ? -1 : i)}
              >
                <Ellipsis />
              </button>
            </div>
            {open === i && (
              <div>
                <p>{c.agent} · Demo only</p>
                {account &&
                  manages() &&
                  c.progress < 100 &&
                  ["Active", "Scheduled"].includes(c.status) && (
                    <Link className="primary" to={"/live?campaign=" + c.id}>
                      Run next sample
                    </Link>
                  )}
                {account && manages() && (
                  <button
                    onClick={() =>
                      confirm("Delete campaign?") &&
                      mutate("campaigns/" + c.id, undefined, "DELETE")
                    }
                  >
                    Delete campaign
                  </button>
                )}
                {Object.entries(c.details || {}).map(([key, value]) => (
                  <p key={key}>
                    {key} · {value}
                  </p>
                ))}
                {manages() &&
                  c.progress < 100 &&
                  c.status !== "Cancelled" &&
                  [
                    c.status === "Paused" ? "Active" : "Paused",
                    "Cancelled",
                  ].map((status) => (
                    <button
                      key={status}
                      onClick={() =>
                        account
                          ? mutate("campaigns/" + c.id, { status }, "PATCH")
                          : save({
                              campaigns: campaigns.map((x) =>
                                x === c ? { ...x, status } : x,
                              ),
                            })
                      }
                    >
                      {status === "Active"
                        ? "Resume"
                        : status === "Paused"
                          ? "Pause"
                          : "Stop"}
                    </button>
                  ))}
              </div>
            )}
          </div>
        ))}
      </article>
      <small>Demo Mode · Illustrative metrics only. No telephone calls.</small>
    </section>
  );
}
const steps = [
  "Campaign details",
  "AI agent",
  "Lead list",
  "Conversation",
  "Schedule",
  "Retry rules",
  "Consent review",
  "Budget",
  "Confirm schedule",
];
export function Wizard() {
  const { agent, language, leads, campaigns } = useData(),
    go = useNavigate();
  const [step, next] = useState(0);
  const [form, change] = useState<Record<string, string>>({
    Name: "",
    Objective: "Qualify leads",
    Agent: agent,
    List: "Sample group",
    Language: language,
    Style: "Friendly",
    Date: "",
    From: "10:00",
    Until: "17:00",
    Retries: "1",
    Concurrency: "1",
    Budget: "500",
  });
  const [estimate, setEstimate] = useState<number>();
  useEffect(() => {
    if (account && manages())
      request("billing", "GET")
        .then((r) => setEstimate(r.estimate))
        .catch(() => setEstimate(undefined));
  }, []);
  if (!manages())
    return (
      <p className="page">
        Only managers and company admins can schedule campaigns.
      </p>
    );
  const count =
      form.List === "Sample group" ? 12 : leads.filter((l) => l.consent).length,
    excluded = form.List === "Sample group" ? 3 : leads.length - count;
  const projected = account
    ? estimate === undefined
      ? "Unavailable"
      : "₹" + (count * estimate).toFixed(2)
    : "₹0";
  function field(key: string, options?: string[], type = "text") {
    const props = {
      value: form[key],
      onChange: (e: { target: { value: string } }) =>
        change({ ...form, [key]: e.target.value }),
    };
    return (
      <label key={key}>
        {key}
        {options ? (
          <select {...props}>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            required
            pattern={type === "text" ? ".*\\S.*" : undefined}
            type={type}
            min={
              type === "date"
                ? new Date().toISOString().slice(0, 10)
                : key === "Retries"
                  ? 0
                  : 1
            }
            max={key === "Retries" ? 3 : key === "Concurrency" ? 5 : undefined}
          />
        )}
      </label>
    );
  }
  return (
    <section className="page max-w-2xl mx-auto">
      <Link to="/campaigns">← Campaigns</Link>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 8) return next(step + 1);
          if (account)
            return void mutate(
              "campaigns",
              { name: form.Name, agent: form.Agent, details: form },
              "POST",
              "/campaigns",
            );
          save({
            campaigns: [
              {
                name: form.Name,
                agent: form.Agent,
                count,
                progress: 0,
                status: "Scheduled",
                details: form,
              },
              ...campaigns,
            ],
          });
          go("/campaigns");
        }}
      >
        <small>Demo Mode · Step {step + 1} of 9</small>
        <h2>{steps[step]}</h2>
        {
          [
            <>
              {field("Name")}
              {field("Objective")}
            </>,
            field("Agent", agents),
            <>
              {field(
                "List",
                account ? ["Sample group"] : ["Sample group", "Imported leads"],
              )}
              <p>
                {count} eligible · {excluded} excluded
              </p>
              <Link to="/leads" target="_blank">
                Import leads in a new tab
              </Link>
            </>,
            <>
              {field("Language", languages)}
              {field("Style", ["Friendly", "Professional"])}
            </>,
            <>
              Asia/Kolkata{field("Date", undefined, "date")}
              {field("From", undefined, "time")}
              {field("Until", undefined, "time")}
              {form.From >= form.Until && (
                <p>End time must follow start time.</p>
              )}
            </>,
            <>
              {field("Retries", undefined, "number")}
              {field("Concurrency", undefined, "number")}
            </>,
            <p>
              {count} eligible · {excluded} excluded for missing permission.
              Simulated consent only.
            </p>,
            <>
              Estimated phone cost {projected} · Simulation only
              {field("Budget", undefined, "number")}
            </>,
            <>
              {Object.entries(form).map(([k, v]) => (
                <p key={k}>
                  {k} · {v}
                </p>
              ))}
              <p>
                {count} eligible · {projected} · No calls will be placed.
              </p>
            </>,
          ][step]
        }
        <div className="row">
          {step > 0 && (
            <button type="button" onClick={() => next(step - 1)}>
              Back
            </button>
          )}
          <button
            className="primary"
            disabled={
              (step === 2 && !count) || (step === 4 && form.From >= form.Until)
            }
          >
            {step === 8 ? "Schedule demo" : "Continue"}
          </button>
        </div>
      </form>
    </section>
  );
}
