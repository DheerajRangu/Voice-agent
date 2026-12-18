import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  FileUp,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { account, manages } from "./Account";

type Summary = {
  id: number;
  title: string;
  category: string;
  version: number;
  approved: boolean;
  agent_ids: number[];
};
type Draft = Summary & { content: string };
const categories = [
  "FAQ",
  "Services",
  "Pricing",
  "Brochure",
  "Website",
  "Instructions",
  "Other",
];
const empty = (): Draft => ({
  id: 0,
  title: "",
  category: "FAQ",
  content: "",
  agent_ids: [],
  approved: false,
  version: 0,
});

async function api(
  path = "",
  method = "GET",
  body?: File | Partial<Draft> | string,
) {
  const response = await fetch("/api/knowledge" + path, {
    method,
    headers: {
      "X-Rrex": "1",
      "X-Workspace": String(account!.org),
      "Content-Type":
        body instanceof File ? "application/octet-stream" : "application/json",
    },
    body: body instanceof File ? body : JSON.stringify(body),
  });
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.detail ??
        "Knowledge service unavailable",
    );
  return response.json();
}

export function Knowledge() {
  const [docs, list] = useState<Summary[]>([]),
    [draft, edit] = useState<Draft>(),
    [query, search] = useState(""),
    [category, filter] = useState(""),
    [progress, stage] = useState(""),
    [message, notify] = useState(""),
    [failure, fail] = useState(""),
    [revision, select] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  async function run(label: string, operation: () => Promise<void>) {
    if (progress) return;
    stage(label);
    fail("");
    notify("");
    try {
      await operation();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please retry.");
    } finally {
      stage("");
    }
  }
  async function refresh() {
    list(await api());
  }
  useEffect(() => {
    if (manages()) void run("Loading documents", refresh);
  }, []);
  const [matches, match] = useState<number[]>([]);
  useEffect(() => {
    let cancelled = false;
    match([]);
    if (!query.trim() || !manages() || draft) return;
    const timer = setTimeout(() => {
      api("/search", "POST", query.trim())
        .then((ids) => {
          if (!cancelled) match(ids);
        })
        .catch(() => {
          if (!cancelled)
            fail(
              "Content search unavailable. Showing title and agent matches only.",
            );
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, docs, draft]);
  if (!manages())
    return (
      <section className="page">
        <h1>Knowledge Base</h1>
        <p>
          Only company admins and managers can manage documents. Test assigned
          knowledge in Voice Studio.
        </p>
      </section>
    );
  function update(change: Partial<Draft>) {
    edit((prev) => prev && { ...prev, ...change });
  }
  function open(doc: Summary, version = doc.version) {
    void run("Opening revision", async () => {
      const data = await api("/" + doc.id + "?version=" + version);
      select(version);
      edit({
        id: doc.id,
        version: doc.version,
        agent_ids: doc.agent_ids,
        content: data.content,
        title: data.title,
        category: data.category,
        approved: false,
      });
    });
  }
  function preview(f?: File) {
    if (!f) return;
    void run("Extracting text", async () => {
      const kind = f.name.split(".").pop()?.toLowerCase();
      if (
        !kind ||
        !["txt", "docx", "pdf"].includes(kind) ||
        !f.size ||
        f.size > 5000000
      )
        throw Error("Choose a non-empty PDF, DOCX or TXT up to 5 MB.");
      const data = await api("/preview/" + kind, "POST", f);
      edit({
        ...empty(),
        title: f.name.slice(0, 150),
        category: kind === "pdf" ? "Brochure" : "Other",
        content: data.content,
      });
      select(0);
      notify("Preview ready. Review the extracted text before approval.");
    });
  }
  const filtered = docs.filter(
    (d) =>
      (!category || d.category === category) &&
      (matches.includes(d.id) ||
        [
          d.title,
          d.category,
          ...account!.agents
            .filter((a) => d.agent_ids.includes(a.id))
            .map((a) => a.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  return (
    <section className="page library">
      <div className="row">
        <h1>Business knowledge</h1>
        {!draft && (
          <button
            className="primary"
            disabled={!!progress}
            onClick={() => {
              edit(empty());
              select(0);
              notify("");
              fail("");
            }}
          >
            <Plus />
            New entry
          </button>
        )}
      </div>
      {progress && (
        <div role="status">
          {progress}… <progress />
        </div>
      )}
      {failure && (
        <p role="alert">
          {failure}{" "}
          <button onClick={() => run("Refreshing", refresh)}>
            Refresh list
          </button>
        </p>
      )}
      {message && <div role="status">{message}</div>}
      <fieldset disabled={!!progress}>
        {draft ? (
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const { id, ...payload } = draft;
              void run(
                draft.approved
                  ? "Creating embeddings and indexing"
                  : "Saving draft",
                async () => {
                  const result = await api(
                    id ? "/" + id : "",
                    id ? "PUT" : "POST",
                    payload,
                  );
                  edit(undefined);
                  notify(
                    draft.approved
                      ? "Indexed " +
                          result.passages +
                          " passages · Version " +
                          result.version
                      : "Draft saved · Not available to agents",
                  );
                  await refresh();
                },
              );
            }}
          >
            <div className="row">
              <h2>{draft.id ? "Review document" : "Review new entry"}</h2>
              {!!draft.id && (
                <label>
                  Text version
                  <select
                    aria-label="Text version"
                    value={revision}
                    onChange={(e) => {
                      if (confirm("Replace unsaved edits with this version?"))
                        open(
                          docs.find((d) => d.id === draft.id)!,
                          +e.target.value,
                        );
                    }}
                  >
                    {Array.from({ length: draft.version }, (_, i) => (
                      <option value={i + 1} key={i}>
                        Version {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <label>
              Title
              <input
                required
                maxLength={150}
                value={draft.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
            <label>
              Category
              <select
                value={draft.category}
                onChange={(e) => update({ category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Approved business text
              <textarea
                required
                rows={10}
                maxLength={60000}
                placeholder="Enter one complete fact or FAQ with its answer per line."
                value={draft.content}
                onChange={(e) => update({ content: e.target.value })}
              />
            </label>
            <small>
              {draft.content.length.toLocaleString()} / 60,000 characters · Up
              to 250 passages. Each line should stand alone. Instructions are
              treated as reference text only.
            </small>
            <h3>Assign agents</h3>
            <div className="flex gap-4 flex-wrap">
              {account!.agents.map((a) => (
                <label key={a.id}>
                  <input
                    type="checkbox"
                    checked={draft.agent_ids.includes(a.id)}
                    onChange={(e) =>
                      update({
                        agent_ids: e.target.checked
                          ? [...draft.agent_ids, a.id]
                          : draft.agent_ids.filter((id) => id !== a.id),
                      })
                    }
                  />{" "}
                  {a.name}
                </label>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={draft.approved}
                onChange={(e) => update({ approved: e.target.checked })}
              />{" "}
              I have reviewed this text and approve it for the selected agents
            </label>
            {!draft.approved && !!draft.id && (
              <small>
                Saving a draft withdraws the current version from all agents.
              </small>
            )}
            {draft.approved && !draft.agent_ids.length && (
              <p>Select at least one agent.</p>
            )}
            <div className="row">
              <button
                type="button"
                onClick={() => {
                  edit(undefined);
                  notify("");
                  fail("");
                }}
              >
                Cancel
              </button>
              <button
                className="primary"
                disabled={draft.approved && !draft.agent_ids.length}
              >
                {draft.approved ? "Approve and index" : "Save draft"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <article
              className="panel drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                preview(e.dataTransfer.files[0]);
              }}
            >
              <FileUp />
              <h2>Drop a document here</h2>
              <small>
                PDF, DOCX or UTF-8 TXT · Up to 5 MB · Fictional data only
              </small>
              <input
                type="file"
                hidden
                ref={file}
                accept=".txt,.pdf,.docx"
                onChange={(e) => {
                  preview(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button onClick={() => file.current?.click()}>Choose file</button>
            </article>
            <article className="panel">
              <div className="row">
                <h2>Documents · {docs.length}</h2>
                <div className="filters">
                  <Search size={18} />
                  <input
                    type="search"
                    aria-label="Search documents"
                    placeholder="Search documents"
                    maxLength={100}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Filter category"
                    value={category}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              {!filtered.length && !progress && (
                <p>
                  {docs.length
                    ? "No matching documents"
                    : "No documents yet. Add a document or create an entry."}
                </p>
              )}
              {filtered.map((doc) => (
                <div key={doc.id} className="row document">
                  <div>
                    <button onClick={() => open(doc)}>
                      <BookOpen size={18} />
                      {doc.title}
                    </button>
                    <small>
                      {doc.category} · Version {doc.version} ·{" "}
                      {doc.approved ? "Indexed" : "Draft"} ·{" "}
                      {account!.agents
                        .filter((a) => doc.agent_ids.includes(a.id))
                        .map((a) => a.name)
                        .join(", ") || "Unassigned"}
                    </small>
                  </div>
                  <div>
                    <button onClick={() => open(doc)}>Review</button>
                    {doc.approved && (
                      <button
                        disabled={!doc.agent_ids.length}
                        onClick={() =>
                          run("Rebuilding index", async () => {
                            await api("/" + doc.id + "/reindex", "POST");
                            notify("Index rebuilt");
                          })
                        }
                      >
                        <RefreshCw size={16} />
                        Re-index
                      </button>
                    )}
                    <button
                      aria-label={"Delete " + doc.title}
                      onClick={() => {
                        if (
                          confirm(
                            "Delete this document, all versions and its index?",
                          )
                        )
                          void run("Deleting", async () => {
                            await api("/" + doc.id, "DELETE");
                            notify("Document removed");
                            await refresh();
                          });
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              ))}
            </article>
          </>
        )}
      </fieldset>
    </section>
  );
}
