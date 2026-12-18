import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, useLocation } from "react-router-dom";
import { motion, MotionConfig } from "motion/react";
import {
  Mic,
  Bot,
  Megaphone,
  Users,
  Radio,
  Phone,
  BookOpen,
  Calendar,
  Clock,
  ChartNoAxesColumn,
  Blocks,
  Wallet,
  Settings,
  PanelLeft,
  Menu,
  Bell,
  CircleHelp,
  Sun,
  Moon,
  Layers,
  ChevronDown,
  X,
} from "lucide-react";
import { useData, save, company, agents } from "./store";
import { Studio, Report } from "./Studio";
const Reports = lazy(() => import("./Reports"));
const Campaigns = lazy(() =>
  import("./Campaigns").then((m) => ({ default: m.Campaigns })),
);
const Wizard = lazy(() =>
  import("./Campaigns").then((m) => ({ default: m.Wizard })),
);
import { Automation } from "./Automation";
import { LiveCalls, SimulationHistory } from "./LiveCalls";
import { Knowledge } from "./Knowledge";
import { Records } from "./Records";
import "@fontsource-variable/inter";
import "./style.css";
const pages = [
  "Voice Studio",
  "AI Agents",
  "Campaigns",
  "Leads",
  "Live Calls",
  "Call History",
  "Knowledge Base",
  "Appointments",
  "Follow-ups",
  "Analytics",
  "Integrations",
  "Usage & Billing",
  "Settings",
];
const paths = [
  "",
  "agents",
  "campaigns",
  "leads",
  "live",
  "history",
  "knowledge",
  "appointments",
  "follow-ups",
  "analytics",
  "integrations",
  "usage",
  "settings",
];
import {
  Auth,
  Gate,
  WorkspaceMenu,
  Settings as AccountSettings,
  account,
  AgentEditor,
  request,
} from "./Account";
function App() {
  const person = account?.name ?? "Amrutha",
    role = account?.role ?? "Admin";
  const { theme, compact, calls } = useData();
  const { pathname } = useLocation(),
    index = Math.max(0, paths.indexOf(pathname.split("/")[1]));
  const [drawer, show] = useState(false),
    [menu, pop] = useState("");
  useEffect(() => {
    show(false);
    pop("");
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show(false);
        pop("");
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const [alerts, setAlerts] = useState({ meetings: 0, tasks: 0 });
  useEffect(() => {
    if (!account) return;
    let active = true;
    async function refresh() {
      try {
        const data = await request("automation/alerts", "GET");
        if (active) setAlerts(data);
      } catch {
        if (active) setAlerts({ meetings: 0, tasks: 0 });
      }
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pathname, menu === "Notifications"]);
  if (pathname === "/login" && !account) return <Auth />;
  function toggle(key: string) {
    pop(menu === key ? "" : key);
  }
  const themes = ["Light", "Dark", "System"].map((v) => (
    <button
      key={v}
      aria-pressed={theme === v}
      onClick={() => save({ theme: v })}
    >
      {v}
    </button>
  ));
  return (
    <div
      className={
        "shell " + (compact ? "compact " : "") + (drawer ? "drawer" : "")
      }
    >
      {drawer && (
        <button
          className="veil"
          aria-label="Dismiss"
          onClick={() => show(false)}
        />
      )}
      <aside>
        <div className="brand">
          <Link to="/" aria-label="Home">
            <i>
              {[10, 22, 38, 22, 10].map((height, i) => (
                <em key={i} style={{ height }} />
              ))}
            </i>
            <span>R-REX Voice</span>
          </Link>
          <button
            title="Toggle sidebar"
            onClick={() =>
              matchMedia("(max-width: 900px)").matches
                ? show(false)
                : save({ compact: !compact })
            }
          >
            {drawer ? <X /> : <PanelLeft size={17} />}
          </button>
        </div>
        <nav>
          {[
            Mic,
            Bot,
            Megaphone,
            Users,
            Radio,
            Phone,
            BookOpen,
            Calendar,
            Clock,
            ChartNoAxesColumn,
            Blocks,
            Wallet,
            Settings,
          ].map((Icon, i) => (
            <Link
              key={i}
              aria-label={pages[i]}
              title={pages[i]}
              aria-current={index === i ? "page" : undefined}
              to={"/" + paths[i]}
            >
              <Icon />
              <span>{pages[i]}</span>
            </Link>
          ))}
        </nav>
        <Link className="profile" to="/settings" title={person + " · " + role}>
          <b>{account ? person.slice(0, 2).toUpperCase() : "AR"}</b>
          <span>
            {person}
            <small>{role}</small>
          </span>
        </Link>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => show(true)}
          >
            <Menu />
          </button>
          <h2>{pages[index]}</h2>
          <button
            className="workspace"
            title="Workspace"
            onClick={() => toggle("Workspace")}
          >
            <Layers />
            <span>{company}</span>
            <ChevronDown size={16} />
          </button>
          <button title="Theme" onClick={() => toggle("Theme")}>
            {theme === "Dark" ? <Moon /> : <Sun />}
          </button>
          <button title="Help" onClick={() => toggle("Help")}>
            <CircleHelp />
          </button>
          <button title="Notifications" onClick={() => toggle("Notifications")}>
            <Bell />
            {alerts.meetings + alerts.tasks > 0 && (
              <span className="alertcount">
                {alerts.meetings + alerts.tasks}
              </span>
            )}
          </button>
        </header>
        {menu && (
          <>
            <button
              className="veil clear"
              aria-label="Close"
              onClick={() => pop("")}
            />
            <div className="panel pop">
              <h3>{menu}</h3>
              {menu === "Theme" ? (
                themes
              ) : menu === "Help" ? (
                "Select an agent and language. Use a browser microphone or type. Browser speech services may process audio remotely. Only use fictional data."
              ) : menu === "Workspace" ? (
                <WorkspaceMenu />
              ) : alerts.meetings + alerts.tasks > 0 ? (
                <div className="grid gap-3">
                  {alerts.meetings > 0 && (
                    <Link to="/appointments" onClick={() => pop("")}>
                      Meeting reminders · {alerts.meetings}
                    </Link>
                  )}
                  {alerts.tasks > 0 && (
                    <Link to="/follow-ups" onClick={() => pop("")}>
                      Follow-ups due · {alerts.tasks}
                    </Link>
                  )}
                </div>
              ) : calls.length ? (
                calls.length + " test calls saved locally"
              ) : (
                "No notifications"
              )}
            </div>
          </>
        )}
        <Suspense fallback={<p className="page">Loading…</p>}>
          <motion.div
            key={pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
          >
            {index === 0 ? (
              <Studio />
            ) : index === 9 || index === 11 ? (
              <Reports billing={index === 11} />
            ) : [7, 8, 10].includes(index) ? (
              <Automation key={index} page={index} />
            ) : index === 4 ? (
              <LiveCalls />
            ) : index === 2 ? (
              pathname.endsWith("/new") ? (
                <Wizard />
              ) : (
                <Campaigns />
              )
            ) : index === 3 || index === 6 ? (
              index === 6 && account ? (
                <Knowledge />
              ) : (
                <Records key={index} knowledge={index === 6} />
              )
            ) : (
              <section className="page">
                <h1>{pages[index]}</h1>
                {index === 5 && <SimulationHistory />}
                {index === 5 ? (
                  calls.length ? (
                    calls.map((call, i) => <Report key={i} call={call} />)
                  ) : (
                    "No demo calls yet"
                  )
                ) : index === 1 ? (
                  <>
                    <AgentEditor />
                    {agents.map((agent) => (
                      <article className="panel row" key={agent}>
                        {agent}
                        <Link
                          className="primary"
                          to="/"
                          onClick={() =>
                            save({
                              agent,
                              ...(account
                                ? {
                                    language: account.agents.find(
                                      (a) => a.name === agent,
                                    )!.language,
                                  }
                                : {}),
                            })
                          }
                        >
                          Test agent
                        </Link>
                      </article>
                    ))}
                  </>
                ) : index === 12 ? (
                  <article className="panel">
                    <h2>Appearance</h2>
                    {themes}
                    <p>
                      {person} · {role} · {company}
                    </p>
                    <AccountSettings />
                  </article>
                ) : (
                  "Unavailable in this build"
                )}
              </section>
            )}
          </motion.div>
        </Suspense>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <BrowserRouter>
      <Gate>
        <App />
      </Gate>
    </BrowserRouter>
  </MotionConfig>,
);
