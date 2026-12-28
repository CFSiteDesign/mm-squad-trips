import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { adminApi } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// Emails (admin brief, 19 Dec 2026): every row opens to show what was actually sent.
// Copies are saved with the log from 19 Dec 2026; older emails come from Resend while it still keeps them.

type Row = Record<string, unknown>;
let cache: Row[] | null = null;

const when = (v: unknown) => {
  const d = new Date(String(v ?? ""));
  return isNaN(d.getTime()) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** Only the guest itinerary emails record opens (28 Dec 2026); the rest stay blank. */
const opened = (r: Row) => (r.opened_at ? when(r.opened_at) : r.open_token ? "Not yet" : "");

const STATUS_STYLE: Record<string, string> = {
  sent: "bg-mm-lime text-mm-black",
  failed: "bg-red-600 text-white",
  skipped: "bg-mm-bone text-mm-black",
};

export function EmailLogPanel({ refreshKey }: { refreshKey?: number }) {
  const [rows, setRows] = useState<Row[]>(() => cache ?? []);
  const [loading, setLoading] = useState(() => !cache);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [openRow, setOpenRow] = useState<Row | null>(null);

  async function load() {
    try {
      const r = await adminApi.list<Row>("email_send_log", { orderBy: "created_at", ascending: false, limit: 1000 });
      cache = r;
      setRows(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't load the emails");
    } finally {
      setLoading(false);
    }
  }
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  useEffect(() => { load(); }, [refreshKey]);

  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter((r) => (!status || r.status === status) && (!s || JSON.stringify(r).toLowerCase().includes(s)));
  }, [rows, search, status]);

  function exportCsv() {
    const cols = ["created_at", "template_name", "recipient_email", "cc", "subject", "status", "error_message", "provider_message_id", "opened_at"];
    const lines = [cols.join(",")];
    for (const r of shown) lines.push(cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(","));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "emails.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const th = "border-b border-mm-black/30 px-3 py-2 text-left font-sticker text-[10px] tracking-[0.1em]";
  return (
    <div className="border-[2px] border-mm-black bg-mm-bone">
      <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-mm-black p-3">
        <Input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 max-w-xs rounded-none border-[2px] border-mm-black bg-mm-paper" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-9 border-[2px] border-mm-black bg-mm-paper px-2 text-sm">
          <option value="">All statuses</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="skipped">Skipped</option>
        </select>
        <span className="text-xs text-mm-black/60">{shown.length} email{shown.length === 1 ? "" : "s"} · click one to see it</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={exportCsv} className="rounded-none border-[2px] border-mm-black">EXPORT CSV</Button>
          <Button variant="outline" onClick={() => load()} className="rounded-none border-[2px] border-mm-black">REFRESH</Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-mm-paper">
            <tr>
              <th className={th}>SENT AT</th>
              <th className={th}>TEMPLATE</th>
              <th className={th}>RECIPIENT</th>
              <th className={th}>CC</th>
              <th className={th}>SUBJECT</th>
              <th className={th}>STATUS</th>
              <th className={th}>OPENED</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-mm-black/60">Loading…</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-mm-black/60">No emails.</td></tr>
            ) : shown.map((r) => (
              <tr
                key={String(r.id)}
                tabIndex={0}
                role="button"
                aria-label={`Open email: ${String(r.subject ?? "")}`}
                onClick={() => setOpenRow(r)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenRow(r); } }}
                className="cursor-pointer border-b border-mm-black/10 align-top hover:bg-mm-lime/30 focus:bg-mm-lime/30 focus:outline-none"
              >
                <td className="whitespace-nowrap px-3 py-2">{when(r.created_at)}</td>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{String(r.template_name ?? "")}</td>
                <td className="max-w-[220px] truncate px-3 py-2" title={String(r.recipient_email ?? "")}>{String(r.recipient_email ?? "")}</td>
                <td className="max-w-[180px] truncate px-3 py-2" title={String(r.cc ?? "")}>{String(r.cc ?? "")}</td>
                <td className="max-w-[320px] truncate px-3 py-2" title={String(r.subject ?? "")}>{String(r.subject ?? "")}</td>
                <td className="px-3 py-2">
                  <span className={`rounded-sm px-1.5 py-0.5 font-sticker text-[9px] tracking-[0.1em] ${STATUS_STYLE[String(r.status)] ?? "bg-mm-bone"}`}>{String(r.status ?? "").toUpperCase()}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2">{opened(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {openRow && <EmailDialog row={openRow} onClose={() => setOpenRow(null)} />}
    </div>
  );
}

function EmailDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const [body, setBody] = useState<{ html: string | null; source: "saved" | "resend" | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = String(row.id);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    let live = true;
    adminApi.emailBody(id)
      .then((b) => { if (live) setBody(b); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't open the email"); });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => { live = false; window.removeEventListener("keydown", onKey); };
  }, [id]);

  const meta: [string, string][] = [
    ["Sent at", when(row.created_at)],
    ["To", String(row.recipient_email ?? "")],
    ["CC", String(row.cc ?? "")],
    ["Template", String(row.template_name ?? "")],
    ["Status", String(row.status ?? "")],
    ["Opened", opened(row)],
  ];
  if (row.error_message) meta.push(["Error", String(row.error_message)]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-mm-black/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="email-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col border-[3px] border-mm-black bg-mm-paper shadow-mm-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b-[2px] border-mm-black p-4">
          <div className="min-w-0">
            <h2 id="email-title" className="font-display text-xl leading-tight">{String(row.subject ?? "(no subject)")}</h2>
            <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
              {meta.filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="font-sticker text-[9px] tracking-[0.1em] text-mm-black/60">{k.toUpperCase()}</dt>
                  <dd className="break-all">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Button variant="outline" onClick={onClose} className="shrink-0 rounded-none border-[2px] border-mm-black">CLOSE</Button>
        </div>
        <div className="min-h-[300px] flex-1 overflow-hidden bg-white">
          {error ? (
            <p className="m-4 border-[2px] border-mm-black bg-mm-orange p-3 text-sm">{error}</p>
          ) : !body ? (
            <p className="p-6 text-center text-sm text-mm-black/60">Opening…</p>
          ) : body.html ? (
            // sandbox with no permissions: the email's own scripts and forms never run here.
            <iframe title="The email as sent" sandbox="" srcDoc={body.html} className="h-[65vh] w-full border-0" />
          ) : (
            <p className="m-4 border-[2px] border-mm-black bg-mm-bone p-3 text-sm">
              {row.status === "sent"
                ? "There's no copy of this one. Admin keeps a copy of every email from 19 Dec 2026, and Resend no longer has this older email."
                : "This email wasn't sent, so there's nothing to show. The error above says why."}
            </p>
          )}
        </div>
        {body?.source === "resend" && (
          <p className="border-t-[2px] border-mm-black px-4 py-2 text-xs text-mm-black/60">Sent before admin kept copies; this one came from Resend.</p>
        )}
      </div>
    </div>
  );
}
