import { NextResponse, type NextRequest } from "next/server";
import { VIEW_COOKIE, canView, passcodeOpens, viewToken } from "@/lib/results-server";
import { upForReview, type ReviewCard } from "@/lib/review-server";
import { listKeys, loadJson, storageMode } from "@/lib/share-store";
import { TEAM_COOKIE, isTeam, latest, teamToken, type CloudDoc } from "@/lib/team-server";

/*
  The review view's door and its list.

  GET   the projects the team has put up for review, for anyone with the view-only passcode
        or the team passcode. Nothing else in the cloud is named.
  POST  { passcode }: sign in. The view-only passcode opens review and Results; the team
        passcode opens everything, as it does elsewhere.
*/

const OPEN = /^comments\/([A-Za-z0-9_-]{6,64})\/([a-z0-9]{8,32})\/([mro])-(\d{10,16})/;

export async function GET(req: NextRequest) {
  if (storageMode() === "off") return NextResponse.json({ error: "Review isn't set up.", code: "not-configured" }, { status: 503 });
  if (!canView(req)) return NextResponse.json({ error: "Enter the passcode to see what is up for review.", code: "locked" }, { status: 401 });
  const entries = [...latest(await listKeys("pages/")).values()].filter((e) => !e.deleted);
  const docs = await Promise.all(entries.map((e) => loadJson<CloudDoc>(e.key).then((d) => ({ e, d }))));
  // Open comment threads per project, from file names alone
  const threads = new Map<string, { pid: string; r: number; o: number }>();
  for (const k of await listKeys("comments/")) {
    const m = OPEN.exec(k);
    if (!m) continue;
    const t = threads.get(`${m[1]}/${m[2]}`) ?? { pid: m[1], r: 0, o: 0 };
    if (m[3] === "r") t.r = Math.max(t.r, Number(m[4]));
    if (m[3] === "o") t.o = Math.max(t.o, Number(m[4]));
    threads.set(`${m[1]}/${m[2]}`, t);
  }
  const open = (pid: string) => [...threads.values()].filter((t) => t.pid === pid && t.r <= t.o).length;
  const projects: ReviewCard[] = docs
    .filter(({ d }) => upForReview(d?.page))
    .map(({ e, d }) => {
      const p = d!.page;
      return { id: e.id, name: p.name, at: p.review!.at, by: p.review!.by, updatedAt: e.updatedAt, page: p.modules.length > 0, emails: p.emails?.length ?? 0, sheets: p.sheets?.length ?? 0, graphics: p.graphics?.length ?? 0, open: open(e.id) };
    })
    .sort((a, b) => b.at - a.at);
  return NextResponse.json({ projects, role: isTeam(req) ? "team" : "client" }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { passcode?: unknown } | null;
  const opens = passcodeOpens(b?.passcode);
  if (!opens) {
    // A wrong guess costs a moment, so guessing is slow
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "That passcode didn't match. Check it and try again.", code: "wrong" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, role: opens === "team" ? "team" : "client" });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const [name, value, days] = opens === "team" ? [TEAM_COOKIE, teamToken(), 365] : [VIEW_COOKIE, viewToken(), 90];
  res.headers.append("Set-Cookie", `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${secure}`);
  return res;
}
