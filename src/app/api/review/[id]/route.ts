import { NextResponse, type NextRequest } from "next/server";
import { canView } from "@/lib/results-server";
import { forReview, upForReview } from "@/lib/review-server";
import { listKeys, loadJson, storageMode } from "@/lib/share-store";
import { isTeam, latest, parseKey, validPageId, type CloudDoc } from "@/lib/team-server";

/** One project, read-only, if the team has put it up for review. Otherwise it does not exist. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/review/[id]">) {
  const { id } = await ctx.params;
  if (storageMode() === "off") return NextResponse.json({ error: "Review isn't set up.", code: "not-configured" }, { status: 503 });
  if (!canView(req)) return NextResponse.json({ error: "Enter the passcode to see what is up for review.", code: "locked" }, { status: 401 });
  if (!validPageId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const entry = latest((await listKeys(`pages/${id}/`)).filter((k) => parseKey(k)?.id === id)).get(id);
  const doc = entry && !entry.deleted ? await loadJson<CloudDoc>(entry.key) : null;
  // The same answer whether it is gone or simply not up for review: nothing is given away
  if (!doc || !upForReview(doc.page)) return NextResponse.json({ error: "This project isn't up for review. Ask the team to put it up.", code: "closed" }, { status: 404 });
  return NextResponse.json({ page: forReview(doc.page, doc.uploads ?? {}), v: entry!.updatedAt, role: isTeam(req) ? "team" : "client" }, { headers: { "Cache-Control": "no-store" } });
}
