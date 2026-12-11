import { NextResponse, type NextRequest } from "next/server";
import { listKeys, loadJson, remove, saveJson, storageMode } from "@/lib/share-store";
import {
  CLOUD_FORMAT,
  cleanCloudPage,
  cleanUploads,
  isTeam,
  latest,
  pageKey,
  parseKey,
  tombstoneKey,
  nextVersion,
  validPageId,
  type CloudDoc,
} from "@/lib/team-server";

const MAX = 4_000_000;

function guard(req: NextRequest, id: string) {
  if (storageMode() === "off") return NextResponse.json({ error: "Cloud save isn't set up.", code: "not-configured" }, { status: 503 });
  if (!isTeam(req)) return NextResponse.json({ error: "Enter the team passcode to use cloud save.", code: "locked" }, { status: 401 });
  if (!validPageId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return null;
}

const keysFor = async (id: string) => (await listKeys(`pages/${id}/`)).filter((k) => parseKey(k)?.id === id);

/** The newest saved copy of one page, with the addresses of its uploaded images. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/pages/[id]">) {
  const { id } = await ctx.params;
  const bad = guard(req, id);
  if (bad) return bad;
  const entry = latest(await keysFor(id)).get(id);
  if (!entry || entry.deleted) return NextResponse.json({ error: "This page was deleted or never saved." }, { status: 404 });
  const doc = await loadJson<CloudDoc>(entry.key);
  if (!doc) return NextResponse.json({ error: "This page could not be read." }, { status: 404 });
  return NextResponse.json({ page: doc.page, uploads: doc.uploads ?? {}, v: entry.updatedAt }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Save a project. The body names the version this copy started from (base). If someone else
 * saved since, nothing is written: the answer says so, and the browser keeps its copy beside
 * theirs instead of overwriting it. Older versions are removed once the new one is stored.
 */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/pages/[id]">) {
  const { id } = await ctx.params;
  const bad = guard(req, id);
  if (bad) return bad;
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return NextResponse.json({ error: "This page is too large to save." }, { status: 413 });
  const body = (await req.json().catch(() => null)) as { page?: unknown; uploads?: unknown; base?: unknown } | null;
  const page = cleanCloudPage(body?.page, id);
  if (!page) return NextResponse.json({ error: "That is not a page from the Agenics Page Builder." }, { status: 400 });
  const base = body?.base;
  if (typeof base !== "number" || !Number.isFinite(base) || base < 0) {
    // A tab opened before versions existed: it must reload before it saves again
    return NextResponse.json({ error: "The builder was updated. Reload this tab to keep saving.", code: "outdated" }, { status: 409 });
  }

  const keys = await keysFor(id);
  const current = latest(keys).get(id);
  if (current?.deleted) {
    return NextResponse.json({ error: "This page was deleted on another computer.", code: "deleted" }, { status: 409 });
  }
  const now = current?.updatedAt ?? 0;
  if (current && now !== base) {
    return NextResponse.json({ error: "Someone else saved this page first.", code: "conflict", v: now }, { status: 409 });
  }
  const v = nextVersion(now);
  const key = pageKey(id, v);
  const doc: CloudDoc = { format: CLOUD_FORMAT, page, uploads: cleanUploads(body?.uploads), savedAt: Date.now() };
  await saveJson(key, doc);
  // Two saves from the same starting point at the same moment: the later version wins, and
  // this one is reported as a clash so its browser keeps the work as a copy
  const after = latest(await keysFor(id)).get(id);
  if (after && after.key !== key && after.updatedAt > v) {
    return NextResponse.json({ error: "Someone else saved this page first.", code: "conflict", v: after.updatedAt }, { status: 409 });
  }
  await remove(keys.filter((k) => k !== key && (parseKey(k)?.updatedAt ?? 0) < v));
  return NextResponse.json({ ok: true, v });
}

/** Delete a page for everyone. A small marker stays so other computers delete their copy too. */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/pages/[id]">) {
  const { id } = await ctx.params;
  const bad = guard(req, id);
  if (bad) return bad;
  const keys = await keysFor(id);
  const at = nextVersion(latest(keys).get(id)?.updatedAt ?? 0);
  await saveJson(tombstoneKey(id, at), { id, deletedAt: Date.now() });
  await remove(keys);
  return NextResponse.json({ ok: true });
}
