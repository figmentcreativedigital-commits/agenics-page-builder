/**
 * Results (server only): the performance report, behind a passcode.
 *
 * The report is one HTML file with the client's numbers in it. This repo is public, so the
 * file never lives in the code: a team member uploads it and it is kept in team storage.
 *
 * Two passcodes open it. REPORT_PASSCODE is view-only, for the client: it shows the report
 * and nothing else. The team passcode (TEAM_PASSCODE) opens it too, and is the only one
 * that can upload a new report. Both are set in Vercel and never reach the browser.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { listKeys, loadFile, remove, saveFile } from "./share-store";
import { checkPasscode, isTeam, teamConfigured } from "./team-server";

export const VIEW_COOKIE = "apb_view";
export const MAX_REPORT_BYTES = 4 * 1024 * 1024;
const KEEP = 12;

const viewPasscode = () => (process.env.REPORT_PASSCODE ?? "").trim();
export const viewConfigured = () => viewPasscode().length > 0;
/** Can anyone sign in at all? */
export const resultsConfigured = () => viewConfigured() || teamConfigured();

export const viewToken = () => createHmac("sha256", viewPasscode()).update("agenics-page-builder:results:v1").digest("hex");

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** What a typed passcode opens: the report only, the report as a team member, or nothing. */
export function passcodeOpens(input: unknown): "view" | "team" | null {
  if (typeof input !== "string") return null;
  if (viewConfigured() && same(input.trim(), viewPasscode())) return "view";
  if (checkPasscode(input)) return "team";
  return null;
}

export function canView(req: NextRequest): boolean {
  if (isTeam(req)) return true;
  if (!viewConfigured()) return false;
  const c = req.cookies.get(VIEW_COOKIE)?.value;
  return !!c && same(c, viewToken());
}

/* ------------------------------------------------------------------ */
/* Stored reports: reports/<time>-<random>.html, newest wins           */
/* ------------------------------------------------------------------ */

const parse = (key: string) => {
  const m = /^reports\/(\d{10,16})-[a-f0-9]{24}\.html$/.exec(key);
  return m ? { key, at: Number(m[1]) } : null;
};

async function stored() {
  const keys = await listKeys("reports/");
  return keys
    .map(parse)
    .filter((e): e is { key: string; at: number } => !!e)
    .sort((a, b) => b.at - a.at);
}

export async function latestReport(): Promise<{ body: BodyInit; at: number } | null> {
  const [newest] = await stored();
  if (!newest) return null;
  const file = await loadFile(newest.key);
  return file ? { body: file.body, at: newest.at } : null;
}

export async function reportDates(): Promise<number[]> {
  return (await stored()).map((e) => e.at);
}

/** A whole HTML page, or the reason it isn't one. */
export function checkReport(name: string, type: string, text: string): string | null {
  if (!/\.html?$/i.test(name) && type !== "text/html") return "That isn't an HTML file. Pick the report's .html file.";
  if (!/<html[\s>]/i.test(text) || !/<\/html>/i.test(text)) return "That file isn't a whole page. Pick the report's .html file.";
  return null;
}

export async function saveReport(text: string): Promise<number> {
  const at = Date.now();
  // The random part keeps the stored address from being guessed from the time alone
  await saveFile(`reports/${at}-${randomBytes(12).toString("hex")}.html`, new TextEncoder().encode(text).buffer as ArrayBuffer, "text/html; charset=utf-8");
  const old = (await stored()).slice(KEEP).map((e) => e.key);
  if (old.length) await remove(old);
  return at;
}

/* ------------------------------------------------------------------ */
/* The small pages around the report                                   */
/* ------------------------------------------------------------------ */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

export const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "frame-ancestors 'none'",
};

/** A plain page in the Agenics look. `body` is trusted HTML written in this file's callers. */
export function shell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:"Trebuchet MS",Tahoma,Arial,sans-serif;color:#4a4a4c;background:#f2f2f3;line-height:1.5}
header{background:#004278;padding:14px 24px;display:flex;align-items:center;gap:14px}
header img{height:30px;display:block}
header span{color:#fff;font-weight:700;font-size:17px}
main{max-width:460px;margin:56px auto;padding:0 20px}
.card{background:#fff;border:1px solid #e2e2e3;border-radius:10px;padding:28px}
h1{margin:0 0 8px;font-size:24px;line-height:1.2;color:#004278}
p{margin:0 0 16px}
label{display:block;font-weight:700;color:#004278;margin:0 0 6px}
input[type=password],input[type=file]{width:100%;font:inherit;padding:11px 12px;border:1px solid #646b70;border-radius:6px;background:#fff;color:#4a4a4c}
button{margin-top:16px;font:inherit;font-weight:700;color:#fff;background:#004278;border:0;border-radius:6px;padding:12px 20px;cursor:pointer}
button:hover{background:#00325c}
a{color:#004278}
:focus-visible{outline:3px solid #00bbf2;outline-offset:2px}
.alert{background:#fdecea;border:1px solid #8a2016;color:#8a2016;border-radius:6px;padding:10px 12px;margin:0 0 16px}
.note{background:#e0f7fd;border:1px solid #004278;color:#004278;border-radius:6px;padding:10px 12px;margin:0 0 16px}
.small{font-size:14px;color:#646b70;margin:16px 0 0}
ul{margin:0;padding-left:20px}
</style>
</head>
<body>
<header><img src="/brand/agenics-logo-reversed-cyan.svg" alt="Agenics Labs"><span>Results</span></header>
<main><div class="card">${body}</div></main>
</body>
</html>`;
}

export function signInPage(error = ""): string {
  return shell(
    "Agenics results: sign in",
    `<h1>Performance report</h1>
<p>Enter the passcode Figment sent you to see the report.</p>
${error ? `<p class="alert" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/results">
<label for="passcode">Passcode</label>
<input id="passcode" name="passcode" type="password" autocomplete="current-password" required autofocus>
<button type="submit">See the report</button>
</form>`,
  );
}

export const when = (at: number) => new Date(at).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "America/New_York" }) + " Eastern";
