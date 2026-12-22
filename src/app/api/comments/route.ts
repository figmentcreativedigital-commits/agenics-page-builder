import { NextResponse, type NextRequest } from "next/server";
import { canView } from "@/lib/results-server";
import { listKeys, loadJson, saveJson, storageMode } from "@/lib/share-store";
import { isTeam, validPageId } from "@/lib/team-server";

/*
  Comments on a project. Kept apart from the project itself, so commenting never makes a
  version of the work and never clashes with someone's edits.

  Every message is its own small file, written once:
    comments/<project>/<thread>/m-<time>-<id>.json   a comment or a reply
    comments/<project>/<thread>/r-<time>.json        "resolved", by whom
    comments/<project>/<thread>/o-<time>.json        "reopened", by whom
  A thread's first message says what it is about (a part, a piece, a block). Whether a
  thread is open can be told from the file names alone, which is how Home counts them.

  GET  ?pid=<project>   that project's threads, oldest first
  GET                   open-thread counts for every project
  POST { pid, text, name, anchor }        start a thread
  POST { pid, tid, text, name }           reply
  POST { pid, tid, action, name }         action: "resolve" | "reopen"

  The team passcode or the view-only passcode gets in. Which one decides the role on the
  message ("team" or "client"); the sender never does.
*/

const KEY = /^comments\/([A-Za-z0-9_-]{6,64})\/([a-z0-9]{8,32})\/([mro])-(\d{10,16})(?:-([a-z0-9]{4,16}))?\.json$/;
const PARTS = new Set(["page", "email", "sheets", "social", "tracker", "campaign", "hub"]);
const MAX_THREADS = 400;
const MAX_REPLIES = 100;

interface Stored {
  name: string;
  role: "team" | "client";
  text: string;
  at: number;
  anchor?: Anchor;
}
interface Anchor {
  part: string;
  piece: string | null;
  block: string | null;
  /** What it was called when the comment was made, in case it is renamed or removed. */
  label: string;
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);
const id = (v: unknown) => {
  const s = str(v, 64);
  return s && /^[A-Za-z0-9~._-]+$/.test(s) ? s : null;
};
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, "0");

function roleOf(req: NextRequest): "team" | "client" | null {
  if (isTeam(req)) return "team";
  if (canView(req)) return "client";
  return null;
}
const refuse = (role: string | null) => {
  if (storageMode() === "off") return NextResponse.json({ error: "Cloud save isn't set up.", code: "not-configured" }, { status: 503 });
  if (!role) return NextResponse.json({ error: "Enter the passcode to see comments.", code: "locked" }, { status: 401 });
  return null;
};

/** Is each thread open? From file names alone: the latest of "resolved" and "reopened" decides. */
function states(keys: string[]) {
  const out = new Map<string, { pid: string; tid: string; resolvedAt: number; reopenedAt: number; messages: string[]; marks: string[] }>();
  for (const k of keys) {
    const m = KEY.exec(k);
    if (!m) continue;
    const [, pid, tid, kind, at] = m;
    const t = out.get(`${pid}/${tid}`) ?? { pid, tid, resolvedAt: 0, reopenedAt: 0, messages: [], marks: [] };
    if (kind === "m") t.messages.push(k);
    else {
      t.marks.push(k);
      if (kind === "r") t.resolvedAt = Math.max(t.resolvedAt, Number(at));
      else t.reopenedAt = Math.max(t.reopenedAt, Number(at));
    }
    out.set(`${pid}/${tid}`, t);
  }
  return [...out.values()].filter((t) => t.messages.length);
}

export async function GET(req: NextRequest) {
  const bad = refuse(roleOf(req));
  if (bad) return bad;
  const pid = new URL(req.url).searchParams.get("pid");
  if (pid === null) {
    const counts: Record<string, number> = {};
    for (const t of states(await listKeys("comments/"))) if (t.resolvedAt <= t.reopenedAt) counts[t.pid] = (counts[t.pid] ?? 0) + 1;
    return NextResponse.json({ counts }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!validPageId(pid)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const threads = await Promise.all(
    states(await listKeys(`comments/${pid}/`)).map(async (t) => {
      const messages = (await Promise.all(t.messages.sort().map((k) => loadJson<Stored>(k).then((m) => (m ? { ...m, id: KEY.exec(k)![5] ?? KEY.exec(k)![4] } : null))))).filter((m): m is Stored & { id: string } => !!m && typeof m.text === "string");
      const open = t.resolvedAt <= t.reopenedAt;
      const mark = open ? null : await loadJson<{ name: string }>(t.marks.filter((k) => KEY.exec(k)![3] === "r").sort().pop()!);
      const first = messages[0];
      return first ? { id: t.tid, anchor: first.anchor ?? { part: "page", piece: null, block: null, label: "" }, at: first.at, resolved: open ? null : { by: mark?.name ?? "Someone", at: t.resolvedAt }, messages: messages.map((m) => ({ id: m.id, name: m.name, role: m.role, text: m.text, at: m.at })) } : null;
    }),
  );
  return NextResponse.json({ threads: threads.filter(Boolean).sort((a, b) => a!.at - b!.at), now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}

function cleanAnchor(a: unknown): Anchor | null {
  if (!a || typeof a !== "object") return null;
  const x = a as Record<string, unknown>;
  const part = String(x.part);
  if (!PARTS.has(part)) return null;
  return { part, piece: x.piece == null ? null : id(x.piece), block: x.block == null ? null : id(x.block), label: (str(x.label, 160) ?? "").trim() };
}

export async function POST(req: NextRequest) {
  const role = roleOf(req);
  const bad = refuse(role);
  if (bad) return bad;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const pid = str(b?.pid, 64);
  if (!pid || !validPageId(pid)) return NextResponse.json({ error: "Bad project.", code: "invalid" }, { status: 400 });
  const name = (str(b?.name, 40) ?? "").trim() || (role === "client" ? "Client" : "Someone");
  const now = Date.now();
  const existing = states(await listKeys(`comments/${pid}/`));

  const action = b?.action;
  if (action === "resolve" || action === "reopen") {
    const tid = str(b?.tid, 32);
    if (!tid || !existing.some((t) => t.tid === tid)) return NextResponse.json({ error: "That comment is gone.", code: "missing" }, { status: 404 });
    await saveJson(`comments/${pid}/${tid}/${action === "resolve" ? "r" : "o"}-${now}.json`, { name, role, at: now });
    return NextResponse.json({ ok: true, at: now });
  }

  const text = (typeof b?.text === "string" ? b.text : "").trim();
  if (!text) return NextResponse.json({ error: "Write something first.", code: "invalid" }, { status: 400 });
  if (text.length > 2000) return NextResponse.json({ error: "That comment is too long. Keep it under 2,000 characters.", code: "invalid" }, { status: 400 });

  let tid = b?.tid == null ? null : str(b.tid, 32);
  let anchor: Anchor | undefined;
  if (tid) {
    const t = existing.find((x) => x.tid === tid);
    if (!t) return NextResponse.json({ error: "That comment is gone.", code: "missing" }, { status: 404 });
    if (t.messages.length > MAX_REPLIES) return NextResponse.json({ error: "This thread is full. Start a new comment.", code: "full" }, { status: 400 });
  } else {
    if (existing.length >= MAX_THREADS) return NextResponse.json({ error: "This project has a great many comments. Resolve some first.", code: "full" }, { status: 400 });
    const a = cleanAnchor(b?.anchor);
    if (!a) return NextResponse.json({ error: "Say what the comment is about.", code: "invalid" }, { status: 400 });
    anchor = a;
    tid = now.toString(36) + newId();
  }
  const mid = newId();
  const message: Stored = { name, role: role!, text, at: now, ...(anchor ? { anchor } : {}) };
  await saveJson(`comments/${pid}/${tid}/m-${now}-${mid}.json`, message);
  return NextResponse.json({ ok: true, tid, id: mid, at: now });
}
