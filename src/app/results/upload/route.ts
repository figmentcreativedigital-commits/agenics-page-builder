import { type NextRequest } from "next/server";
import { storageMode } from "@/lib/share-store";
import { MAX_REPORT_BYTES, PAGE_HEADERS, checkReport, reportDates, saveReport, shell, when } from "@/lib/results-server";
import { isTeam } from "@/lib/team-server";

const html = (body: string, status = 200) => new Response(body, { status, headers: PAGE_HEADERS });

const teamOnly = () =>
  html(
    shell(
      "Agenics results: upload",
      `<h1>Upload a report</h1><p>Only the Figment team can post a report. <a href="/results">Sign in with the team passcode</a>, then come back to this page.</p>`,
    ),
    401,
  );

async function form(message = "", error = "") {
  const dates = await reportDates();
  const list = dates.length
    ? `<p class="small">Showing now: the report posted ${when(dates[0])}. ${dates.length > 1 ? `${dates.length - 1} earlier ${dates.length === 2 ? "one is" : "ones are"} kept.` : ""}</p>`
    : `<p class="small">No report has been posted yet.</p>`;
  return shell(
    "Agenics results: upload",
    `<h1>Upload a report</h1>
<p>Pick the report's .html file. It replaces the one clients see at <a href="/results">/results</a> right away.</p>
${message ? `<p class="note" role="status">${message}</p>` : ""}
${error ? `<p class="alert" role="alert">${error}</p>` : ""}
<form method="post" action="/results/upload" enctype="multipart/form-data">
<label for="report">Report file</label>
<input id="report" name="report" type="file" accept=".html,.htm,text/html" required>
<button type="submit">Post the report</button>
</form>
${list}`,
  );
}

export async function GET(req: NextRequest) {
  if (!isTeam(req)) return teamOnly();
  if (storageMode() === "off") return html(shell("Agenics results: upload", `<h1>Upload a report</h1><p>Storage isn't connected yet, so there's nowhere to keep the report.</p>`), 503);
  return html(await form());
}

export async function POST(req: NextRequest) {
  if (!isTeam(req)) return teamOnly();
  if (storageMode() === "off") return html(await form("", "Storage isn't connected yet."), 503);
  const data = await req.formData().catch(() => null);
  const file = data?.get("report");
  if (!(file instanceof File) || file.size === 0) return html(await form("", "Pick a file first."), 400);
  if (file.size > MAX_REPORT_BYTES) return html(await form("", "That file is over 4 MB. Use smaller images and try again."), 413);
  const text = await file.text();
  const problem = checkReport(file.name, file.type, text);
  if (problem) return html(await form("", problem), 400);
  const at = await saveReport(text);
  return html(await form(`Posted ${when(at)}. <a href="/results">See it as clients do</a>.`));
}
