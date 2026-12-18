import { Engine } from "./Engine";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  save,
  agents,
  languages,
  accountMode,
  setCompany,
  type Campaign,
  type Lead,
} from "./store";

type Agent = { id: number; name: string; language: string; objective: string };
type Workspace = {
  name: string;
  role: string;
  org: number;
  uid: number;
  workspaces: { id: number; name: string }[];
  team: { id: number; name: string; role: string }[];
  agents: Agent[];
  campaigns: Campaign[];
  leads: Lead[];
};
export let account: Workspace | undefined;
export function manages() {
  return !account || ["Company Admin", "Manager"].includes(account.role);
}
export async function request(path: string, method = "POST", body?: unknown) {
  const res = await fetch("/api/" + path, {
    method,
    headers: {
      "X-Rrex": "1",
      "X-Workspace": String(account?.org ?? 0),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Backend unavailable. Start FastAPI and retry.");
  const result = await res.json();
  if (!res.ok) throw Error(result.detail || "Request failed");
  return result;
}
let pending = false;
export async function mutate(
  path: string,
  data?: unknown,
  method = "POST",
  redirect = location.pathname,
) {
  if (pending) return;
  pending = true;
  try {
    await request(path, method, data);
    if (path.startsWith("logout")) sessionStorage.removeItem("account");
    else sessionStorage.account = "1";
    if (/^(logout|workspaces|accept|login|register)/.test(path))
      localStorage.setItem("rrex-session-change", String(Date.now()));
    location.replace(redirect);
  } catch (e) {
    pending = false;
    alert(String(e));
  }
}
window.addEventListener("storage", (e) => {
  if (accountMode && e.key === "rrex-session-change") location.reload();
});
function demo() {
  sessionStorage.removeItem("account");
  location.replace("/");
}
export function Gate({ children }: { children: ReactNode }) {
  const [ready, set] = useState(!accountMode),
    [error, warn] = useState("");
  useEffect(() => {
    if (!accountMode) return;
    request("workspace", "GET")
      .then((data: Workspace) => {
        account = data;
        agents.splice(0, agents.length, ...data.agents.map((a) => a.name));
        setCompany(data.workspaces.find((w) => w.id === data.org)!.name);
        save({
          agent: agents[0],
          language: data.agents[0].language,
          leads: data.leads,
          campaigns: data.campaigns,
        });
        set(true);
      })
      .catch((e) => warn(String(e)));
  }, []);
  if (ready) return children;
  return (
    <div className="page max-w-lg mx-auto">
      {error ? (
        <>
          <p>{error}</p>
          <button onClick={() => location.reload()}>Retry</button>
          <Auth />
        </>
      ) : (
        "Opening workspace…"
      )}
    </div>
  );
}
export function Auth() {
  const [register, toggle] = useState(false);
  return (
    <section className="page max-w-lg mx-auto">
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          void mutate(
            register ? "register" : "login",
            Object.fromEntries(new FormData(e.currentTarget)),
            "POST",
            "/",
          );
        }}
      >
        <h2>R-REX Voice</h2>
        <p>Development account · Use fictional data only</p>
        {register && (
          <>
            <label>
              Your name
              <input name="name" required maxLength={100} />
            </label>
            <label>
              Workspace name
              <input name="company" required maxLength={100} />
            </label>
          </>
        )}
        <label>
          Email
          <input required name="email" type="email" />
        </label>
        <label>
          Password · 12 characters minimum
          <input
            required
            name="password"
            type="password"
            minLength={12}
            maxLength={128}
          />
        </label>
        <button className="primary">
          {register ? "Create account" : "Sign in"}
        </button>
        <button type="button" onClick={() => toggle(!register)}>
          {register ? "Use existing account" : "Register"}
        </button>
      </form>
      <button onClick={demo}>Back to local demo</button>
    </section>
  );
}
export function WorkspaceMenu() {
  const user = account;
  if (!user)
    return (
      <>
        <p>Local demo</p>
        <Link to="/login">Sign in or register</Link>
      </>
    );
  return (
    <div>
      {user.workspaces.map((w) => (
        <button
          key={w.id}
          disabled={w.id === user.org}
          onClick={() => mutate("workspaces/" + w.id, undefined, "POST", "/")}
        >
          {w.name}
        </button>
      ))}
      <Link to="/settings">Manage workspace</Link>
      <button onClick={() => mutate("logout", undefined, "POST", "/")}>
        Sign out
      </button>
    </div>
  );
}
export function Settings() {
  const user = account;
  const [code, set] = useState("");
  if (!user) return <Link to="/login">Sign in or register</Link>;
  return (
    <>
      <WorkspaceMenu />
      <VoiceMemory key={user.org} />
      <button
        onClick={() =>
          mutate("logout?all_sessions=true", undefined, "POST", "/")
        }
      >
        Sign out everywhere
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void mutate(
            "workspaces",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        <label>
          New workspace
          <input name="company" required />
        </label>
        <button className="primary">Create workspace</button>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void mutate(
            "accept",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        <label>
          Invitation code
          <input name="code" required />
        </label>
        <button>Join workspace</button>
      </form>
      {user.role === "Company Admin" && (
        <>
          <Engine />
          <h2>Team</h2>
          {user.team.map((m) => (
            <p key={m.id}>
              {m.name} · {m.role}{" "}
              {user.uid !== m.id && (
                <button
                  onClick={() =>
                    confirm("Remove member and revoke workspace sessions?") &&
                    mutate("members/" + m.id, undefined, "DELETE")
                  }
                >
                  Remove
                </button>
              )}
            </p>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              set("");
              try {
                set(
                  (
                    await request(
                      "invite",
                      "POST",
                      Object.fromEntries(new FormData(e.currentTarget)),
                    )
                  ).code,
                );
              } catch (e) {
                alert(String(e));
              }
            }}
          >
            <label>
              Invitation email
              <input type="email" name="email" required />
            </label>
            <label>
              Role
              <select name="role">
                {["Viewer", "Sales Executive", "Manager", "Company Admin"].map(
                  (r) => (
                    <option key={r}>{r}</option>
                  ),
                )}
              </select>
            </label>
            <button>Create invitation code</button>
            {code && (
              <p>
                Share privately with the recipient within 24 hours. Email
                delivery is disabled. <code>{code}</code>
              </p>
            )}
          </form>
        </>
      )}
    </>
  );
}
export function AgentEditor() {
  const [current, edit] = useState<Agent>();
  if (!account || !manages()) return null;
  return (
    <article className="panel">
      <form
        key={current?.id ?? 0}
        onSubmit={(e) => {
          e.preventDefault();
          void mutate(
            current ? "agents/" + current.id : "agents",
            Object.fromEntries(new FormData(e.currentTarget)),
            current ? "PUT" : "POST",
          );
        }}
      >
        <label>
          Agent name
          <input name="name" required defaultValue={current?.name} />
        </label>
        <label>
          Language
          <select name="language" defaultValue={current?.language}>
            {languages.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Conversation objective
          <input name="objective" required defaultValue={current?.objective} />
        </label>
        <button className="primary">
          {current ? "Save agent" : "Create agent"}
        </button>
        {current && (
          <button type="button" onClick={() => edit(undefined)}>
            Cancel
          </button>
        )}
      </form>
      {account.agents.map((a) => (
        <p key={a.id}>
          {a.name} · {a.language}
          <button onClick={() => edit(a)}>Edit</button>
          <button
            onClick={() =>
              confirm("Delete agent?") &&
              mutate("agents/" + a.id, undefined, "DELETE")
            }
          >
            Delete
          </button>
        </p>
      ))}
    </article>
  );
}

type Options = {
  language: string;
  tone: string;
  days: number;
  remember_topics: boolean;
  topics: string[];
  expires: string | null;
};
function VoiceMemory() {
  const [options, set] = useState<Options>(),
    [message, status] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    let active = true;
    request("voice/preferences", "GET")
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) status("Could not load preferences");
      });
    return () => {
      active = false;
    };
  }, []);
  async function savePreference(days: number) {
    if (!options) return;
    const { language, tone, remember_topics } = options;
    lock(true);
    try {
      set(
        await request("voice/preferences", "PUT", {
          language,
          tone,
          days,
          remember_topics,
        }),
      );
      status(days ? "Saved" : "Studio memory deleted");
    } catch {
      status("Unable to save preferences");
    } finally {
      lock(false);
    }
  }
  return (
    <details className="panel">
      <summary>Voice Studio memory</summary>
      <p>
        Private to your account in this workspace. Deleting preferences also
        clears topic labels. Call records are separate.
      </p>
      {options && (
        <fieldset disabled={busy}>
          <label>
            Remember for{" "}
            <select
              value={options.days}
              onChange={(e) =>
                set({ ...options, days: Number(e.target.value) })
              }
            >
              {[0, 1, 7, 30].map((n) => (
                <option key={n} value={n}>
                  {n ? (n === 1 ? "1 day" : n + " days") : "Off"}
                </option>
              ))}
            </select>
          </label>
          {options.days > 0 && (
            <>
              <label>
                Preferred language{" "}
                <select
                  value={options.language}
                  onChange={(e) =>
                    set({ ...options, language: e.target.value })
                  }
                >
                  {["Automatic", "English", "Hindi", "Telugu"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Tone{" "}
                <select
                  value={options.tone}
                  onChange={(e) => set({ ...options, tone: e.target.value })}
                >
                  {["Automatic", "Professional", "Casual"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={options.remember_topics}
                  onChange={(e) =>
                    set({ ...options, remember_topics: e.target.checked })
                  }
                />{" "}
                Remember up to three recent business topics
              </label>
            </>
          )}
          {options.expires && (
            <p>
              {options.topics.join(", ")} · Expires{" "}
              {new Date(options.expires).toLocaleString()}
            </p>
          )}
          <button type="button" onClick={() => savePreference(options.days)}>
            Save preferences
          </button>
          {options.expires && (
            <button type="button" onClick={() => savePreference(0)}>
              Delete memory
            </button>
          )}
        </fieldset>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
