import { type NextRequest } from "next/server";
import { storageMode } from "@/lib/share-store";
import { PAGE_HEADERS, VIEW_COOKIE, canView, latestReport, passcodeOpens, resultsConfigured, shell, signInPage, viewToken } from "@/lib/results-server";
import { TEAM_COOKIE, isTeam, teamToken } from "@/lib/team-server";

const html = (body: string, status = 200) => new Response(body, { status, headers: PAGE_HEADERS });

const notSetUp = () =>
  html(shell("Agenics results", `<h1>Performance report</h1><p>The report isn't set up here yet. Figment needs to set a passcode and connect storage.</p>`), 503);

/** The report for anyone signed in; the sign-in form for everyone else. */
export async function GET(req: NextRequest) {
  if (!resultsConfigured() || storageMode() === "off") return notSetUp();
  if (!canView(req)) return html(signInPage(), 401);
  const report = await latestReport();
  if (!report) {
    const next = isTeam(req) ? `<p><a href="/results/upload">Upload the report</a></p>` : `<p>Figment hasn't posted a report yet. Check back soon.</p>`;
    return html(shell("Agenics results", `<h1>Performance report</h1><p>There's no report here yet.</p>${next}`));
  }
  return new Response(report.body, { headers: PAGE_HEADERS });
}

/** The sign-in form posts here. A right passcode sets a cookie and shows the report. */
export async function POST(req: NextRequest) {
  if (!resultsConfigured() || storageMode() === "off") return notSetUp();
  const form = await req.formData().catch(() => null);
  const opens = passcodeOpens(form?.get("passcode"));
  if (!opens) {
    // A short pause makes guessing slow
    await new Promise((r) => setTimeout(r, 600));
    return html(signInPage("That passcode didn't match. Check it and try again."), 401);
  }
  const res = new Response(null, { status: 303, headers: { Location: "/results", "Cache-Control": "no-store" } });
  const secure = req.nextUrl.protocol === "https:" ? "; Secure" : "";
  // The view-only passcode never sets the team cookie, so it can't open or change pages
  const [name, value, days] = opens === "team" ? [TEAM_COOKIE, teamToken(), 365] : [VIEW_COOKIE, viewToken(), 90];
  res.headers.append("Set-Cookie", `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${secure}`);
  return res;
}
