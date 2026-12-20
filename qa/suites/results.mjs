// Results: the performance report behind a passcode. A view-only passcode shows the report and
// nothing else; the team passcode can also post a new one. Runs on local storage with a made-up report.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { BASE, FIXTURES, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

const VIEW = "qa-view-passcode";
const TEAM = "qa-only-passcode";
const MARK = "MADE-UP-REPORT-ONE";

const cookieOf = (res) => (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
const signIn = (passcode) => fetch(`${BASE}/results`, { method: "POST", body: new URLSearchParams({ passcode }), redirect: "manual" });
const post = (cookie, name, text, type = "text/html") => {
  const body = new FormData();
  body.set("report", new File([text], name, { type }));
  return fetch(`${BASE}/results/upload`, { method: "POST", body, headers: { cookie } });
};

export default async function results(browser) {
  startSuite("Results");
  const report = readFileSync(path.join(FIXTURES, "report.html"), "utf8");

  // Nobody has signed in
  const anon = await fetch(`${BASE}/results`);
  const anonText = await anon.text();
  check("Without a passcode, /results shows a sign-in form and nothing of the report", anon.status === 401 && /name="passcode"/.test(anonText) && !anonText.includes(MARK), `HTTP ${anon.status}`);
  check(
    "The page is kept out of search engines, caches and other sites' frames",
    /noindex/.test(anon.headers.get("x-robots-tag") ?? "") && /no-store/.test(anon.headers.get("cache-control") ?? "") && /frame-ancestors 'none'/.test(anon.headers.get("content-security-policy") ?? ""),
  );
  const anonUpload = await fetch(`${BASE}/results/upload`);
  const anonPost = await post("", "report.html", report);
  check("Without the team passcode, nobody can open the upload page or post a report", anonUpload.status === 401 && anonPost.status === 401, `page ${anonUpload.status}, post ${anonPost.status}`);

  const t0 = Date.now();
  const wrong = await signIn("not-the-passcode");
  const wrongText = await wrong.text();
  check("A wrong passcode is refused in plain words, after a pause, with no cookie", wrong.status === 401 && /didn't match/.test(wrongText) && cookieOf(wrong) === "" && Date.now() - t0 >= 500, `HTTP ${wrong.status} in ${Date.now() - t0} ms`);

  // The team posts the first report
  const teamIn = await signIn(TEAM);
  const team = cookieOf(teamIn);
  check("The team passcode signs in", teamIn.status === 303 && /apb_team=/.test(team), `HTTP ${teamIn.status}`);
  const empty = await fetch(`${BASE}/results`, { headers: { cookie: team } }).then((r) => r.text());
  check("Before any report is posted, the team sees a link to upload one", /no report here yet/.test(empty) && /\/results\/upload/.test(empty));
  const notPage = await post(team, "notes.txt", "just some notes", "text/plain");
  const half = await post(team, "half.html", "<html><body>cut off");
  check("A file that isn't a whole HTML page is refused", notPage.status === 400 && half.status === 400, `text file ${notPage.status}, cut-off page ${half.status}`);
  const posted = await post(team, "report.html", report);
  check("The team can post a report", posted.status === 200 && /Posted /.test(await posted.text()), `HTTP ${posted.status}`);

  // The client, with the view-only passcode, in a real browser
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/results`);
  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => (await window.axe.run({ resultTypes: ["violations"] })).violations.map((v) => v.id));
  check("The sign-in page has no accessibility problems", axe.length === 0, axe.join(", "));
  await page.setViewportSize({ width: 390, height: 800 });
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check("The sign-in page fits a phone with no sideways scroll", fits);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator("#passcode").fill(VIEW);
  await page.locator("button[type=submit]").click();
  await page.waitForLoadState("load");
  const seen = await page.locator("#marker").innerText().catch(() => "");
  const ran = await page.evaluate(() => document.body.dataset.ran);
  check("The view-only passcode shows the report, and the report's own scripts run", seen === MARK && ran === "yes", `saw "${seen}"`);
  const cookies = await ctx.cookies();
  const view = cookies.find((c) => c.name === "apb_view");
  check("The viewer's cookie can't be read by scripts, and there is no team cookie", !!view && view.httpOnly && !cookies.some((c) => c.name === "apb_team"));
  const asViewer = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const pages = await fetch(`${BASE}/api/pages`, { headers: { cookie: asViewer } });
  const member = await fetch(`${BASE}/api/team`, { headers: { cookie: asViewer } }).then((r) => r.json());
  const viewerUpload = await fetch(`${BASE}/results/upload`, { headers: { cookie: asViewer } });
  const viewerPost = await post(asViewer, "report.html", report.replace(MARK, "FROM-A-VIEWER"));
  check(
    "The view-only passcode can't list the team's pages, turn on cloud save or post a report",
    pages.status === 401 && member.member === false && viewerUpload.status === 401 && viewerPost.status === 401,
    `pages ${pages.status}, upload page ${viewerUpload.status}, post ${viewerPost.status}`,
  );

  // A new report replaces the old one for viewers, with no new deployment
  await new Promise((r) => setTimeout(r, 5));
  await post(team, "report.html", report.replace(MARK, "MADE-UP-REPORT-TWO"));
  await page.reload();
  const second = await page.locator("#marker").innerText().catch(() => "");
  const kept = await fetch(`${BASE}/results/upload`, { headers: { cookie: team } }).then((r) => r.text());
  check("A newer report replaces the one viewers see, and the earlier one is kept", second === "MADE-UP-REPORT-TWO" && /1 earlier one is kept/.test(kept), `saw "${second}"`);

  // Home links to it
  const home = await openBuilder(browser, { home: true });
  check("Home has a Results link", (await home.page.locator('.pb-home__top a[href="/results"]').count()) === 1);
  await home.ctx.close();
  await ctx.close();
}
