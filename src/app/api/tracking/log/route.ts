import { NextResponse, type NextRequest } from "next/server";
import { isTeam } from "@/lib/team-server";
import { engineUrl, logKey } from "@/lib/utm-server";
import { EMPTY_INPUT, type LinkInput } from "@/lib/utm-rules";

/*
  Save tracked links to the UTM log (the Google Sheet behind the Agenics UTM Builder).
  Team only (the cloud save passcode). The rows go to the UTM tool's /api/log with the builder's
  key; the tool checks each row again and answers only after the Sheet confirms.
*/

const MAX_ROWS = 100;
const MAX_NAME = 80;

type Row = LinkInput & { note: string };

function cleanRow(input: unknown): Row | null {
  if (!input || typeof input !== "object") return null;
  const src = input as Record<string, unknown>;
  const row = { ...EMPTY_INPUT, note: "" } as Row;
  for (const k of Object.keys(row) as (keyof Row)[]) {
    const v = src[k];
    if (v === undefined) continue;
    if (typeof v !== "string" || v.length > (k === "baseUrl" ? 2000 : k === "note" ? 500 : 100)) return null;
    (row as Record<string, string>)[k] = v;
  }
  row.socialMode = src.socialMode === "organic" ? "organic" : "paid";
  if (!/^https:\/\//i.test(row.baseUrl) || !row.channel) return null;
  return row;
}

export async function POST(req: NextRequest) {
  if (!isTeam(req)) {
    return NextResponse.json({ ok: false, error: "Turn on cloud save first. Saving to the UTM log is for the team." }, { status: 401 });
  }
  const key = logKey();
  if (!key) {
    return NextResponse.json({ ok: false, error: "Saving to the UTM log isn't set up on this copy of the builder." }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as { createdBy?: unknown; rows?: unknown } | null;
  const name = typeof body?.createdBy === "string" ? body.createdBy.trim() : "";
  if (!name || name.length > MAX_NAME) return NextResponse.json({ ok: false, error: "Add your name, so the log says who saved the links." }, { status: 400 });
  if (!Array.isArray(body?.rows) || !body.rows.length || body.rows.length > MAX_ROWS) {
    return NextResponse.json({ ok: false, error: `Save between 1 and ${MAX_ROWS} links at a time.` }, { status: 400 });
  }
  const rows = body.rows.map(cleanRow);
  if (rows.some((r) => !r)) {
    return NextResponse.json({ ok: false, error: "Each link needs a full https:// address and a channel." }, { status: 400 });
  }

  let res: Response;
  try {
    res = await fetch(`${engineUrl()}/api/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ createdBy: name, rows, note: "From the Agenics page builder" }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return NextResponse.json({ ok: false, error: "The UTM tool didn't answer. Nothing was confirmed; check the log before trying again." }, { status: 504 });
  }
  const data = (await res.json().catch(() => null)) as { ok?: unknown; written?: unknown; error?: unknown; rejected?: unknown } | null;
  if (res.ok && data?.ok === true && typeof data.written === "number") {
    return NextResponse.json({ ok: true, written: data.written });
  }
  return NextResponse.json(
    {
      ok: false,
      error: typeof data?.error === "string" ? data.error : `The UTM tool answered ${res.status}. Nothing was confirmed.`,
      rejected: Array.isArray(data?.rejected) ? data.rejected.filter((x): x is string => typeof x === "string").slice(0, 20) : undefined,
    },
    { status: res.status >= 400 && res.status < 600 ? res.status : 502 },
  );
}
