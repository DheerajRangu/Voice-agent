import { useState } from "react";
import Papa from "papaparse";
import { validate } from "./validate";
import { useData, save, type Lead, type Doc } from "./store";
import { account, mutate, manages } from "./Account";
export function Records({ knowledge = false }: { knowledge?: boolean }) {
  const { docs, leads } = useData();
  const [preview, show] = useState<Lead[]>([]),
    [doc, select] = useState<Doc>(),
    [message, status] = useState("");
  const [review, qualify] = useState<Lead>();
  const [editing, edit] = useState<Lead>();
  async function read(file: File) {
    show([]);
    select(undefined);
    if (!file.size || file.size > 5000000)
      return status("Choose a non-empty file up to 5 MB.");
    if (knowledge) {
      if (!/\.(txt|docx|pdf)$/i.test(file.name))
        return status("Select PDF, DOCX or TXT.");
      select({
        name: file.name,
        size: file.size,
        type: file.type || file.name.split(".").pop()!,
        date: new Date(file.lastModified).toLocaleDateString(),
      });
      return status("Preview · Metadata only");
    }
    if (!/\.csv$/i.test(file.name)) return status("Choose a CSV file.");
    status("Reading…");
    try {
      const result = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (h) => h.trim().toLowerCase(),
      });
      if (
        result.errors.length ||
        !result.data.length ||
        result.data.length > 500
      )
        throw Error();
      const valid = validate(result.data, leads);
      show(account ? valid.map((l) => ({ ...l, consent: false })) : valid);
      status(
        valid.length +
          " valid · " +
          (result.data.length - valid.length) +
          " invalid or duplicate",
      );
    } catch {
      status("Check CSV headers and formatting. Use 1–500 rows.");
    }
  }
  const metadata = (d: Doc) => (
    <p>
      {d.name} · {d.type} · {d.size} bytes · Modified {d.date}
    </p>
  );
  return (
    <section className="page">
      <h1>{knowledge ? "Add knowledge" : "Import leads"}</h1>
      <article className="panel">
        {account && !knowledge && (
          <p>
            All workspace leads are excluded from outreach. CSV consent values
            are ignored.
          </p>
        )}
        <p>
          Demo Mode · Fictional data only.{" "}
          {knowledge
            ? "PDF, DOCX or TXT · Metadata only, no uploads or indexing."
            : account
              ? "CSV · Indian mobile numbers · Up to 500 rows."
              : "CSV · Indian mobile numbers · Up to 500 rows. Consent requires yes, source and timestamp."}
        </p>
        {!knowledge && (
          <a
            download="template.csv"
            href="data:text/csv,name%2Cphone%2Cconsent%2Csource%2Ctimestamp%0A"
          >
            Download CSV template
          </a>
        )}
        <input
          disabled={!knowledge && account?.role === "Viewer"}
          aria-label="Select file"
          type="file"
          accept={knowledge ? ".pdf,.docx,.txt" : ".csv"}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
            e.target.value = "";
          }}
        />
        <p role="status">{message}</p>
        {doc && metadata(doc)}
        {preview.map((l) => (
          <p key={l.phone}>
            {l.name} · ••••{l.phone.slice(-4)} ·{" "}
            {l.consent ? "Demo consent" : "Excluded"}
          </p>
        ))}
        {(doc || preview.length > 0) && (
          <button
            className="primary"
            onClick={() => {
              if (account && !doc)
                return void mutate(
                  "leads",
                  preview.map(({ name, phone }) => ({ name, phone })),
                );
              if (doc) save({ docs: [doc, ...docs] });
              else save({ leads: [...preview, ...leads] });
              show([]);
              select(undefined);
              status(account ? "Kept until reload" : "Saved locally");
            }}
          >
            {account
              ? doc
                ? "Keep until reload"
                : "Import into workspace"
              : "Save locally"}
          </button>
        )}
      </article>
      <article className="panel">
        {account && !knowledge && account.role !== "Viewer" && (
          <form
            key={editing?.id ?? 0}
            onSubmit={(e) => {
              e.preventDefault();
              const lead = Object.fromEntries(new FormData(e.currentTarget));
              void mutate(
                editing ? "leads/" + editing.id : "leads",
                editing ? lead : [lead],
                editing ? "PATCH" : "POST",
              );
            }}
          >
            <label>
              Full name
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              Indian mobile number
              <input
                name="phone"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                required
                defaultValue={editing?.phone}
              />
            </label>
            <button className="primary">
              {editing ? "Save lead" : "Add lead"}
            </button>
            {editing && (
              <button type="button" onClick={() => edit(undefined)}>
                Cancel
              </button>
            )}
          </form>
        )}
        <h2>Saved {knowledge ? "documents" : "leads"}</h2>
        {account && !knowledge && manages() && leads.length > 0 && (
          <button
            onClick={() => {
              const csv = Papa.unparse(
                leads.map((l) => ({
                  name: l.name,
                  phone: l.phone,
                  qualification: l.qualification,
                  channel: l.preferred_channel,
                  opted_out: l.opted_out,
                })),
                { escapeFormulae: true },
              );
              const url = URL.createObjectURL(
                new Blob([csv], { type: "text/csv;charset=utf-8" }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "workspace-leads.csv";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Export CRM CSV
          </button>
        )}
        {review && (
          <form
            key={review.id}
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                "leads/" + review.id + "/qualification",
                Object.fromEntries(new FormData(e.currentTarget)),
                "PUT",
              );
            }}
          >
            <h2>{review.name}</h2>
            <label>
              Qualification
              <select name="qualification" defaultValue={review.qualification}>
                {[
                  "New",
                  "Interested",
                  "Qualified",
                  "Not interested",
                  "Converted",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Preferred channel
              <select
                name="preferred_channel"
                defaultValue={review.preferred_channel}
              >
                {["Phone", "Email", "WhatsApp"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <small>
              Changing the preferred channel or marking a lead not interested
              cancels pending tasks. Preferences do not grant permission to
              contact anyone.
            </small>
            <button className="primary">Save qualification</button>
            <button type="button" onClick={() => qualify(undefined)}>
              Cancel
            </button>
          </form>
        )}
        {knowledge
          ? docs.map((d, i) => (
              <div key={i}>
                {metadata(d)}
                <button
                  onClick={() => save({ docs: docs.filter((x) => x !== d) })}
                >
                  Remove
                </button>
              </div>
            ))
          : leads.map((l) => (
              <p key={l.phone}>
                {l.name} · ••••{l.phone.slice(-4)} ·{" "}
                {l.consent ? "Demo consent" : "Excluded"}{" "}
                {account && (
                  <>
                    {l.qualification} · {l.preferred_channel}{" "}
                    {account.role !== "Viewer" && !l.opted_out && (
                      <button onClick={() => qualify(l)}>Qualify</button>
                    )}
                  </>
                )}
                <button
                  disabled={
                    account
                      ? l.opted_out || account.role === "Viewer"
                      : !l.consent
                  }
                  onClick={() =>
                    account
                      ? mutate("leads/" + l.id, undefined, "PATCH")
                      : save({
                          leads: leads.map((x) =>
                            x === l ? { ...l, consent: false } : x,
                          ),
                        })
                  }
                >
                  {l.opted_out ? "Opted out" : "Opt out"}
                </button>
                {account && account.role !== "Viewer" && (
                  <button onClick={() => edit(l)}>Edit</button>
                )}
                {account && manages() && (
                  <button
                    onClick={() =>
                      confirm("Delete this lead?") &&
                      mutate("leads/" + l.id, undefined, "DELETE")
                    }
                  >
                    Delete
                  </button>
                )}
              </p>
            ))}
        {!(knowledge ? docs : leads).length && <p>No records yet</p>}
      </article>
    </section>
  );
}
