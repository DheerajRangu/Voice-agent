import { Telephony } from "./Telephony";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  CalendarDays,
  Clock3,
  RefreshCw,
  Bell,
  ChevronRight,
} from "lucide-react";
import { account, manages, request } from "./Account";

type Person = {
  id: number;
  name: string;
  suffix: string;
  qualification: string;
  preferred_channel: string;
  opted_out: boolean;
};
type Base = {
  id: number;
  lead_id: number;
  employee: number;
  title: string;
  status: string;
};
type Meeting = Base & {
  starts: string;
  ends: string;
  reminder: number;
  revision: number;
  link: string;
};
type Task = Base & {
  due: string;
  message: string;
  channel: string;
  appointment_id: number | null;
  call_id: number | null;
};
type Board = {
  meetings: Meeting[];
  tasks: Task[];
  customers: Person[];
  employees: { id: number; name: string }[];
};
const local = (time: number) =>
  new Date(time + 330 * 60000).toISOString().slice(0, 16);
const today = () => local(Date.now()).slice(0, 10);
function format(
  value: string,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  },
) {
  return new Date(value).toLocaleString("en-IN", {
    ...options,
    timeZone: "Asia/Kolkata",
  });
}
function daysFrom(key: string, n: number) {
  return new Date(Date.parse(key) + n * 86400000).toISOString().slice(0, 10);
}
function Calendar({
  data,
  date,
  select,
}: {
  data: Meeting[];
  date: string;
  select: (date: string) => void;
}) {
  const [view, viewAs] = useState("Month");
  const first = date.slice(0, 8) + "01";
  const base = view === "Month" ? first : date;
  const offset = (new Date(base).getUTCDay() + 6) % 7;
  const start = daysFrom(base, -offset);
  const monthDays = new Date(
    Date.UTC(+first.slice(0, 4), +first.slice(5, 7), 0),
  ).getUTCDate();
  const total = view === "Month" ? Math.ceil((monthDays + offset) / 7) * 7 : 7;
  function shift(n: number) {
    if (view !== "Month")
      return select(daysFrom(date, n * (view === "Day" ? 1 : 7)));
    const next = new Date(first);
    next.setUTCMonth(next.getUTCMonth() + n);
    select(next.toISOString().slice(0, 10));
  }
  return (
    <article className="panel">
      <div className="row">
        <div className="flex items-center gap-2">
          <button aria-label="Previous" onClick={() => shift(-1)}>
            <ArrowLeft size={18} />
          </button>
          <h2>
            {format(
              date,
              view === "Day"
                ? { dateStyle: "medium" }
                : { month: "long", year: "numeric" },
            )}
          </h2>
          <button aria-label="Next" onClick={() => shift(1)}>
            <ArrowRight size={18} />
          </button>
        </div>
        <div className="flex flex-wrap">
          <button onClick={() => select(today())}>Today</button>
          {["Day", "Week", "Month"].map((v) => (
            <button aria-pressed={view === v} key={v} onClick={() => viewAs(v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      {view === "Day" ? (
        <div className="agenda">
          {data
            .filter((m) => local(Date.parse(m.starts)).startsWith(date))
            .map((m) => (
              <p key={m.id}>
                {format(m.starts, { timeStyle: "short" })} –{" "}
                {format(m.ends, { timeStyle: "short" })} · {m.title}
              </p>
            ))}
          {!data.some((m) => local(Date.parse(m.starts)).startsWith(date)) && (
            <p>No appointments for this day.</p>
          )}
        </div>
      ) : (
        <div className="dates">
          {"Mon Tue Wed Thu Fri Sat Sun".split(" ").map((day) => (
            <small key={day}>{day}</small>
          ))}
          {Array.from({ length: total }, (_, i) => {
            const key = daysFrom(start, i);
            const items = data.filter((m) =>
              local(Date.parse(m.starts)).startsWith(key),
            );
            return (
              <button
                key={key}
                aria-label={key + " · " + items.length + " appointments"}
                aria-pressed={date === key}
                onClick={() => select(key)}
                className={
                  (key === today() ? "today " : "") +
                  (view === "Month" && !key.startsWith(first.slice(0, 7))
                    ? "adjacent"
                    : "")
                }
              >
                <span>{+key.slice(-2)}</span>
                {items.length > 0 && <b>{items.length}</b>}
                {view === "Week" &&
                  items.map((m) => (
                    <small key={m.id}>
                      {format(m.starts, { timeStyle: "short" })} {m.title}
                    </small>
                  ))}
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}

function integrations() {
  const services = [
    [
      "WhatsApp Business",
      "Messaging",
      "Business account and approved templates",
    ],
    ["Gmail", "Email", "Google authorization and sender approval"],
    ["SMTP", "Email", "Mail server and verified sender"],
    [
      "Google Calendar",
      "Calendar",
      "Calendar access and synchronization approval",
    ],
    ["Google Sheets", "Reporting", "Spreadsheet access and column mapping"],
    ["Zoho CRM", "CRM", "Regional account and field mapping"],
    ["HubSpot", "CRM", "Portal authorization and field mapping"],
    ["Salesforce", "CRM", "Organization authorization and field mapping"],
    ["Exotel", "Telephony", "Verified carrier account and approved routing"],
    ["Sarvam AI", "Speech", "Server credentials and language validation"],
    ["Gemini", "AI", "Server credentials and data processing review"],
    [
      "Custom Webhooks",
      "Automation",
      "Verified destination and signing credentials",
    ],
  ];
  return (
    <section className="page automation">
      <h1>Integrations</h1>
      <small>
        Delivery and real calls are disabled. Provider secrets stay on the API
        host.
      </small>
      {account?.role === "Company Admin" && <Telephony />}
      <div className="providers">
        {services.map(([name, type, requirements]) => (
          <article key={name} className="panel">
            <small>{type}</small>
            <h2>{name}</h2>
            <p>Disconnected · Never synced</p>
            <details>
              <summary>Setup requirements</summary>
              <p>{requirements}</p>
              <small>No connection attempted. No errors recorded.</small>
              <div className="flex flex-wrap">
                {["Configure", "Test connection", "Disconnect"].map((v) => (
                  <button disabled key={v}>
                    {v}
                  </button>
                ))}
              </div>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Automation({ page }: { page: number }) {
  if (page === 10) return integrations();
  if (!account)
    return (
      <section className="page">
        <Link to="/login">Sign in to manage appointments and follow-ups</Link>
      </section>
    );
  return <Planner calendar={page === 7} />;
}

function Planner({ calendar }: { calendar: boolean }) {
  const [data, set] = useState<Board>(),
    [error, warn] = useState(""),
    [busy, lock] = useState(false),
    [notice, notify] = useState(""),
    [date, select] = useState(today),
    [scope, filter] = useState(calendar ? "Upcoming" : "Open"),
    [form, open] = useState<Meeting | true>(),
    [lead, pick] = useState(0);
  const [clock, tick] = useState(Date.now);
  const editable = account?.role !== "Viewer";
  const editing = form === true ? undefined : form;
  async function refresh() {
    const board = await request("automation", "GET");
    set(board);
    tick(Date.now());
  }
  useEffect(() => {
    void refresh().catch((e) => warn(String(e)));
    const timer = setInterval(
      () => void refresh().catch((e) => warn(String(e))),
      30000,
    );
    return () => clearInterval(timer);
  }, []);
  async function run(path: string, body: unknown, method = "POST") {
    lock(true);
    warn("");
    notify("");
    try {
      await request(path, method, body);
      open(undefined);
      notify("Saved in this workspace. Nothing was sent externally.");
      await refresh();
    } catch (e) {
      warn(String(e));
    } finally {
      lock(false);
    }
  }
  function show(value: Meeting | true) {
    open(value);
    pick(value === true ? 0 : value.lead_id);
    notify("");
    warn("");
  }
  const person = (id: number) => data?.customers.find((p) => p.id === id);
  const name = (id: number) =>
    data?.employees.find((p) => p.id === id)?.name ?? "Former employee";
  const current = data?.meetings.filter((m) => m.status === "Scheduled") ?? [];
  const reminders = current.filter(
    (m) =>
      m.reminder &&
      Date.parse(m.starts) > clock &&
      Date.parse(m.starts) - clock <= m.reminder * 60000,
  );
  const due =
    data?.tasks.filter(
      (t) =>
        ["Approved", "Review"].includes(t.status) && Date.parse(t.due) <= clock,
    ) ?? [];
  function day(key: string) {
    select(key);
    filter("Selected day");
  }
  const items = calendar
    ? data?.meetings.filter(
        (m) =>
          scope === "All" ||
          (m.status === "Scheduled" &&
            (scope === "Upcoming"
              ? Date.parse(m.ends) > clock
              : local(Date.parse(m.starts)).startsWith(date))),
      )
    : data?.tasks.filter(
        (t) =>
          scope === "All" ||
          (scope === "Open"
            ? ["Review", "Approved"].includes(t.status)
            : scope === "Due"
              ? due.includes(t)
              : t.status === scope),
      );
  return (
    <section className="page automation">
      <div className="row">
        <h1>{calendar ? "Appointments" : "Follow-ups"}</h1>
        <div className="flex gap-2">
          <button
            aria-label="Refresh"
            onClick={() => {
              warn("");
              void refresh().catch((e) => warn(String(e)));
            }}
          >
            <RefreshCw size={18} />
          </button>
          {editable && !form && (
            <button className="primary" onClick={() => show(true)}>
              <Plus />
              {calendar ? "New appointment" : "New follow-up"}
            </button>
          )}
        </div>
      </div>
      <small>
        India Standard Time · Local calendar and internal tasks only. External
        delivery is off.
      </small>
      {error && <div role="alert">{error}</div>}
      {notice && <div role="status">{notice}</div>}
      {!data && !error && <p>Loading workspace…</p>}
      {data && (
        <>
          {form ? (
            <form
              className="panel"
              key={editing?.id ?? 0}
              onSubmit={(e) => {
                e.preventDefault();
                const f = Object.fromEntries(
                  new FormData(e.currentTarget),
                ) as Record<string, string>;
                const common = {
                  title: f.title,
                  employee: +f.employee,
                  lead_id: lead,
                };
                if (calendar)
                  void run(
                    editing ? "appointments/" + editing.id : "appointments",
                    {
                      ...common,
                      starts: f.when + ":00+05:30",
                      minutes: +f.minutes,
                      reminder: +f.reminder,
                      link: f.link,
                      revision: editing?.revision ?? 0,
                    },
                    editing ? "PUT" : "POST",
                  );
                else
                  void run("follow-ups", {
                    ...common,
                    due: f.when + ":00+05:30",
                    channel: f.channel,
                    message: f.message,
                  });
              }}
            >
              <h2>
                {editing
                  ? "Reschedule"
                  : calendar
                    ? "New appointment"
                    : "New follow-up"}
              </h2>
              {!data.customers.some((c) => !c.opted_out) ? (
                <p>
                  <Link to="/leads">
                    Add a fictional lead first <ChevronRight />
                  </Link>
                </p>
              ) : (
                <>
                  <div className="fields">
                    <label>
                      Customer
                      <select
                        required
                        disabled={!!editing}
                        value={lead || ""}
                        onChange={(e) => pick(+e.target.value)}
                      >
                        <option value="">Choose lead</option>
                        {data.customers
                          .filter((c) => !c.opted_out)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} · •••• {c.suffix}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Assigned employee
                      <select
                        required
                        name="employee"
                        defaultValue={editing?.employee ?? account?.uid}
                      >
                        {data.employees.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Title
                      <input
                        name="title"
                        required
                        maxLength={120}
                        defaultValue={editing?.title}
                      />
                    </label>
                    <label>
                      Date and time (IST)
                      <input
                        name="when"
                        required
                        type="datetime-local"
                        defaultValue={
                          editing
                            ? local(Date.parse(editing.starts))
                            : date > today()
                              ? date + "T10:00"
                              : local(Date.now() + 3600000)
                        }
                      />
                    </label>
                    {calendar ? (
                      <>
                        <label>
                          Duration in minutes
                          <input
                            name="minutes"
                            type="number"
                            min={5}
                            max={480}
                            required
                            defaultValue={
                              editing
                                ? (Date.parse(editing.ends) -
                                    Date.parse(editing.starts)) /
                                  60000
                                : 30
                            }
                          />
                        </label>
                        <label>
                          Reminder in minutes · 0 turns off
                          <input
                            name="reminder"
                            type="number"
                            min={0}
                            max={10080}
                            required
                            defaultValue={editing?.reminder ?? 15}
                          />
                        </label>
                        <label>
                          Meeting link
                          <input
                            type="url"
                            name="link"
                            placeholder="https://"
                            defaultValue={editing?.link}
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label>
                          Channel
                          <select
                            name="channel"
                            key={lead}
                            defaultValue={person(lead)?.preferred_channel}
                          >
                            {["Phone", "WhatsApp", "Email"].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Message draft
                          <textarea
                            required
                            maxLength={1000}
                            name="message"
                            rows={4}
                          />
                        </label>
                      </>
                    )}
                  </div>
                  <button className="primary" disabled={busy || !lead}>
                    {editing
                      ? "Save changes"
                      : calendar
                        ? "Book appointment"
                        : "Save for review"}
                  </button>
                </>
              )}
              <button type="button" onClick={() => open(undefined)}>
                Cancel
              </button>
            </form>
          ) : (
            <>
              {!!reminders.length && (
                <article className="panel">
                  <h2>Meeting reminders</h2>
                  {reminders.map((m) => (
                    <p key={m.id}>
                      <Bell size={16} /> {m.title} · {format(m.starts)}
                    </p>
                  ))}
                </article>
              )}
              {calendar ? (
                <Calendar data={current} date={date} select={day} />
              ) : (
                <div className="row">
                  <h2>{due.length} due now</h2>
                  <Link to="/appointments">
                    View calendar <CalendarDays />
                  </Link>
                </div>
              )}
              <div className="row">
                <h2>{calendar ? "Meetings" : "Task queue"}</h2>
                <div className="flex flex-wrap">
                  {(calendar
                    ? ["Upcoming", "Selected day", "All"]
                    : ["Open", "Due", "Completed", "Cancelled", "All"]
                  ).map((x) => (
                    <button
                      key={x}
                      aria-pressed={scope === x}
                      onClick={() => filter(x)}
                    >
                      {x}
                    </button>
                  ))}
                </div>
              </div>
              {!items?.length && (
                <p>
                  {calendar
                    ? "No meetings in this view."
                    : "No tasks in this view."}
                </p>
              )}
              {items?.map((item) => {
                const customer = person(item.lead_id);
                const meeting = "starts" in item ? (item as Meeting) : null;
                const task = "due" in item ? (item as Task) : null;
                return (
                  <article className="panel" key={item.id}>
                    <div className="row">
                      <h2>{item.title}</h2>
                      <strong>{item.status}</strong>
                    </div>
                    <p>
                      <Clock3 size={16} />{" "}
                      {format(meeting?.starts ?? task!.due)}{" "}
                      {meeting &&
                        "– " +
                          format(meeting.ends, { timeStyle: "short" })}{" "}
                      · {name(item.employee)}
                    </p>
                    <p>
                      {customer?.name} · •••• {customer?.suffix} ·{" "}
                      {customer?.opted_out
                        ? "Opted out"
                        : customer?.qualification}
                    </p>
                    {meeting && (
                      <>
                        {meeting.link && (
                          <a
                            target="_blank"
                            rel="noopener noreferrer"
                            href={meeting.link}
                          >
                            Meeting link ↗
                          </a>
                        )}
                        {editable && item.status === "Scheduled" && (
                          <div>
                            {!customer?.opted_out && (
                              <button onClick={() => show(meeting)}>
                                Reschedule
                              </button>
                            )}
                            <button
                              disabled={busy}
                              onClick={() =>
                                confirm(
                                  "Cancel this meeting and pending confirmations?",
                                ) &&
                                run(
                                  "appointments/" + item.id,
                                  undefined,
                                  "DELETE",
                                )
                              }
                            >
                              Cancel meeting
                            </button>
                          </div>
                        )}
                      </>
                    )}
                    {task && (
                      <>
                        <small>
                          {task.channel} · Internal only{" "}
                          {task.call_id && " · Simulation #" + task.call_id}
                        </small>
                        <p>{task.message}</p>
                        {manages() &&
                          ["Review", "Approved"].includes(item.status) && (
                            <div className="flex flex-wrap">
                              {[
                                task.status === "Review"
                                  ? "Approve"
                                  : "Complete",
                                "Cancel",
                              ].map((action) => (
                                <button
                                  key={action}
                                  disabled={busy}
                                  onClick={() =>
                                    run("follow-ups/" + item.id, { action })
                                  }
                                >
                                  {action}
                                </button>
                              ))}
                            </div>
                          )}
                      </>
                    )}
                  </article>
                );
              })}
            </>
          )}
        </>
      )}
    </section>
  );
}
