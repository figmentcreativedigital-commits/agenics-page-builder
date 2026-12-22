import { NextResponse, type NextRequest } from "next/server";
import { listKeys, loadJson, remove, saveJson, storageMode } from "@/lib/share-store";
import { canView } from "@/lib/results-server";
import { isTeam, validPageId } from "@/lib/team-server";

/*
  Who is in which project right now.

  Each open tab sends a small note every few seconds (presence/<session>.json): the person's
  name, the project, the part of it and the piece they have open, whether they changed
  something in the last few seconds, and the project version they last saved. The answer
  lists everyone else seen in the last 30 seconds, so a tab can show who is where and fetch
  a teammate's newer save as soon as it sees one. Notes are apart from projects: being here
  never makes a version.
*/

const FRESH = 30_000;
const STALE = 10 * 60_000;
const PARTS = new Set(["home", "page", "email", "sheets", "social", "tracker", "campaign", "hub"]);

interface Note {
  sid: string;
  /** The person, whatever name they typed: one id per browser. */
  who: string;
  name: string;
  /** "team", or "client" for someone in with the view-only passcode. Decided here, never by the sender. */
  role: "team" | "client";
  /** The block they hold: selected, and touched in the last two minutes. */
  block: string | null;
  /** When they took it, to settle two people taking the same block at once. */
  since: number;
  /** When they last commented, so other tabs fetch comments when it moves. */
  cmt: number;
  pid: string;
  part: string;
  piece: string | null;
  act: boolean;
  v: number;
  at: number;
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);
const id = (v: unknown) => {
  const s = str(v, 64);
  return s && /^[A-Za-z0-9~._-]+$/.test(s) ? s : null;
};

export async function POST(req: NextRequest) {
  if (storageMode() === "off") return NextResponse.json({ error: "Cloud save isn't set up.", code: "not-configured" }, { status: 503 });
  const team = isTeam(req);
  if (!team && !canView(req)) return NextResponse.json({ error: "Enter the team passcode to use cloud save.", code: "locked" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const sid = str(b?.sid, 40);
  if (!sid || !/^[A-Za-z0-9]{8,40}$/.test(sid)) return NextResponse.json({ error: "Bad session.", code: "invalid" }, { status: 400 });
  const key = `presence/${sid}.json`;
  if (b?.leave) {
    await remove(key);
    return NextResponse.json({ ok: true });
  }
  const pid = b?.pid == null ? null : str(b.pid, 64);
  if (pid !== null && !validPageId(pid)) return NextResponse.json({ error: "Bad project.", code: "invalid" }, { status: 400 });
  const now = Date.now();
  const name = (str(b?.name, 40) ?? "").trim() || "Someone";
  const part = PARTS.has(String(b?.part)) ? String(b?.part) : "page";
  const v = typeof b?.v === "number" && Number.isFinite(b.v) && b.v > 0 ? b.v : 0;
  // On Home a person is around but in no project: pid is empty
  const who = id(b?.who) ?? sid;
  const since = typeof b?.since === "number" && Number.isFinite(b.since) && b.since > 0 ? b.since : now;
  // Someone with the view-only passcode is seen, and can hold nothing: they cannot edit
  const note: Note = { sid, who, name, role: team ? "team" : "client", pid: pid ?? "", part: pid ? part : "home", piece: pid ? id(b?.piece) : null, block: pid && team ? id(b?.block) : null, since, cmt: typeof b?.cmt === "number" && Number.isFinite(b.cmt) && b.cmt > 0 ? b.cmt : 0, act: team && !!b?.act, v: team ? v : 0, at: now };
  await saveJson(key, note);

  const keys = (await listKeys("presence/")).filter((k) => k !== key && /^presence\/[A-Za-z0-9]{8,40}\.json$/.test(k)).slice(0, 60);
  const notes = (await Promise.all(keys.map((k) => loadJson<Note>(k).then((n) => ({ k, n }))))).filter((x): x is { k: string; n: Note } => !!x.n && typeof x.n.at === "number");
  const stale = notes.filter((x) => now - x.n.at > STALE).map((x) => x.k);
  if (stale.length) void remove(stale);
  const people = notes
    .filter((x) => now - x.n.at < FRESH)
    .map(({ n }) => ({ sid: n.sid, who: n.who ?? n.sid, name: n.name, role: n.role === "client" ? "client" : "team", pid: n.pid, part: n.part, piece: n.piece ?? null, block: n.block ?? null, since: n.since || n.at, cmt: n.cmt || 0, act: !!n.act, v: n.v || 0, at: n.at }));
  return NextResponse.json({ people, now }, { headers: { "Cache-Control": "no-store" } });
}
