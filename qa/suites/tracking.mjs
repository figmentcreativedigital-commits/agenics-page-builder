// Link tracking: Page settings › Tracking builds the same links as the Agenics UTM Builder, never
// tags the page's own buttons, and saves to the UTM log only through the builder's server with
// its key. Runs against the stand-in UTM tool (qa/stand-in-utm.mjs), never the live one.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { BASE, QA_DIR, activeDoc, blurAll, check, openBuilder, openPageNamed, startSuite } from "../lib.mjs";
import { QA_PARTNER, UTM_KEY, standIn, startStandIn, stopStandIn } from "../stand-in-utm.mjs";
import { checkExamples, isTaxonomy } from "../../src/lib/utm-rules.ts";

const PASSCODE = "qa-only-passcode";
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const EMAIL_URL = "https://www.agenics.com/st108-water-testing?utm_source=agenics&utm_medium=email&utm_campaign=affirmcritical&utm_content=email_body__learn_more";

const section = (page) => page.locator(".pb-trk");
const source = (page) => section(page).locator(".pb-trk__source").innerText();
const urls = (page) => section(page).locator(".pb-trk__url code").allInnerTexts();

async function addLink(page, starter) {
  await page.locator("#trk-starter").selectOption(starter);
  await page.locator(".pb-trk__add button").click();
  await wait(page, 200);
}

/** Open ST108 with tracking on: page settings show when no block is selected. */
async function startTracking(page) {
  await openPageNamed(page, "Example — ST108");
  await blurAll(page);
  await page.locator(".pb-trk button", { hasText: "Track links to this page" }).click();
  await wait(page, 300);
  await page.waitForFunction(() => !/Checking/.test(document.querySelector(".pb-trk__source")?.textContent ?? ""), null, { timeout: 8000 });
}

async function download(page, label) {
  await page.locator(".pb-menu button", { hasText: "Export" }).first().click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: new RegExp(label) }).click()]);
  return readFileSync(await dl.path());
}

export default async function tracking(browser, { appDir }) {
  startSuite("Link tracking");

  // The rules match the UTM tool's own examples, built by its own code
  const builtin = JSON.parse(readFileSync(path.join(QA_DIR, "../src/lib/utm-builtin.json"), "utf8"));
  const off = checkExamples(builtin);
  check(
    "The builder's rules build every UTM tool example link exactly",
    isTaxonomy(builtin) && builtin.examples.length >= 6 && off.length === 0,
    off.length ? off.map((o) => `${o.name}: got ${o.got}`).join("; ") : `${builtin.examples.length} examples`,
  );

  const { ctx, page, errors } = await openBuilder(browser);
  await startTracking(page);
  const tag = await source(page);
  const product = await page.locator("#trk-product").inputValue();
  check("Turning tracking on reads the rules live from the UTM tool, and suggests the product from the page", /Live from the UTM tool/.test(tag) && product === "affirmcritical", `“${tag.trim()}”, product ${product}`);

  await addLink(page, "email");
  const [first] = await urls(page);
  check("An email button link gets the UTM tool's address for this page", first === EMAIL_URL, first);

  // Partners come from the live rules (the stand-in adds one the built-in copy lacks)
  await addLink(page, "distributor");
  const partners = await page.locator(".pb-trk__link.is-open select[id$=-partner] option").allInnerTexts();
  check("Partner lists come from the live rules", partners.includes(QA_PARTNER.label), `${partners.length - 1} distributors`);
  await page.locator(".pb-trk__link.is-open select[id$=-partner]").selectOption(QA_PARTNER.key);
  await wait(page, 200);
  const second = (await urls(page))[1];
  check("A distributor link uses the partner as its source", /utm_source=qa_partner&utm_medium=referral/.test(second), second);

  // Destinations: the page's address follows the page; a typed one never moves
  await page.locator(".pb-trk__link.is-open label", { hasText: "Another address" }).locator("input").check();
  const addr = page.locator(".pb-trk__link.is-open input[aria-label='Another address']");
  await addr.fill("agenics.com/dental-water");
  await addr.press("Enter");
  await wait(page, 200);
  const refused = await page.locator(".pb-trk__link.is-open .pb-trk__addr .pb-warn").innerText().catch(() => "");
  await addr.fill("https://www.agenics.com/dental-water?utm_source=old&ref=nav#kits");
  await addr.press("Enter");
  await wait(page, 200);
  const stripped = await addr.inputValue();
  check("A typed address must be a full https:// address, and old tracking codes are removed", /https:\/\//.test(refused) && stripped === "https://www.agenics.com/dental-water?ref=nav#kits", `“${refused}”; kept ${stripped}`);

  await page.locator(".pb-hash--url input").fill("st108");
  await blurAll(page);
  await wait(page, 300);
  const [moved, typed] = await urls(page);
  check(
    "Links to the page follow its new address; a typed address stays where it was put",
    moved.startsWith("https://www.agenics.com/st108?") && typed.startsWith("https://www.agenics.com/dental-water?ref=nav&utm_source=qa_partner") && typed.endsWith("#kits"),
    `${moved.split("?")[0]} · ${typed.split("&utm")[0]}`,
  );
  await page.locator(".pb-hash--url input").fill("st108-water-testing");
  await blurAll(page);

  // The page's own buttons and links are never tagged
  const doc = await activeDoc(page);
  const hrefs = await page.locator(".pb-stage a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  check("The page's own buttons and links never get tracking codes", !JSON.stringify(doc.modules).includes("utm_") && !hrefs.some((h) => /utm_/.test(h ?? "")), `${hrefs.length} links on the page`);
  check("Tracking is saved with the page", doc.tracking?.links.length === 2 && doc.tracking.links[1].destination.url === stripped);

  // Undo: one step per change
  await blurAll(page);
  await page.keyboard.press("Meta+z");
  await wait(page, 200);
  const undone = (await activeDoc(page)).tracking.links[1];
  await page.keyboard.press("Meta+Shift+z");
  await wait(page, 200);
  const redone = (await activeDoc(page)).tracking.links[1];
  check("Each tracking change is one undo step, and redo puts it back", undone.destination.url !== redone.destination.url && redone.destination.url === stripped, `${undone.destination.url ?? "page address"} ↔ ${redone.destination.url}`);

  // Review lists what's left
  await page.locator(".pb-rail button", { hasText: "Review" }).first().click();
  await wait(page, 300);
  const review = await page.locator(".pb-left").innerText();
  check("Review asks for the campaign's goal and audience", /Tracking: choose the campaign's goal and audience/.test(review));
  await page.locator(".pb-rail button", { hasText: "Review" }).first().click();
  await page.locator("#trk-goal").selectOption("education");
  await page.locator("#trk-audience").selectOption("sterile_processing");
  await page.locator("#trk-timeframe").selectOption("q1");
  await wait(page, 200);
  const campaignUrl = (await urls(page))[0];
  check("The campaign fields go into every link", /utm_campaign=education_sterile_processing_affirmcritical_q1/.test(campaignUrl), campaignUrl);

  // Exports carry the links; share links don't
  const brief = (await download(page, "Content brief")).toString("utf8");
  const zip = await JSZip.loadAsync(await download(page, "Handoff package"));
  const csv = (await zip.file("tracked-links.csv")?.async("string")) ?? "";
  const pageFile = JSON.parse((await download(page, "Page file")).toString("utf8"));
  check(
    "The brief, the zip and the page file carry the tracked links",
    brief.includes("## Tracked links") && brief.includes(campaignUrl) && csv.split("\r\n")[0] === "Link,Channel,Address,Tracked link" && csv.includes(campaignUrl) && pageFile.page.tracking?.links.length === 2,
    `brief ${brief.includes(campaignUrl)}, csv ${csv.split("\r\n").length - 2} rows, page file ${pageFile.page.tracking?.links.length}`,
  );
  await page.locator("[data-tour=share]").click();
  await page.getByRole("button", { name: "Create link" }).click();
  await page.waitForSelector(".pb-share__link input", { timeout: 15000 });
  const shareId = (await page.locator(".pb-share__link input").inputValue()).split("/share/")[1];
  await page.keyboard.press("Escape");
  const sharedFile = readdirSync(path.join(appDir, ".share-data/shares")).find((f) => f.startsWith(shareId));
  const shared = readFileSync(path.join(appDir, ".share-data/shares", sharedFile), "utf8");
  check("A preview link never carries the campaign or its links", !shared.includes("tracking") && !shared.includes("utm_"));

  // Saving to the UTM log: team only, through the builder's server, shown only once confirmed
  const hint = await section(page).innerText();
  check("Without cloud save, Save to UTM log says it's for the team", /turn on cloud save/.test(hint) && (await page.locator(".pb-trk__save").count()) === 0);
  const anon = await fetch(`${BASE}/api/tracking/log`, { method: "POST", body: "{}" });
  check("The builder's log route refuses anyone without the passcode", anon.status === 401, `HTTP ${anon.status}`);

  await page.locator("[data-cloud=off]").click();
  await page.locator(".pb-dialog input[type=text]").fill("Quinn");
  await page.locator(".pb-dialog input[type=password]").fill(PASSCODE);
  await page.locator(".pb-dialog button[type=submit]").click();
  await wait(page, 2000);
  await openPageNamed(page, "Example — ST108");
  await blurAll(page);
  check("No errors while tracking", !errors.length, errors.slice(0, 2).join(" | "));
  standIn.logs = [];
  standIn.failNext = true;
  await page.locator(".pb-trk__save button").click();
  await page.waitForFunction(() => !/Saving/.test(document.querySelector(".pb-trk__save button")?.textContent ?? ""), null, { timeout: 15000 });
  const failed = await page.locator(".pb-trk__save [role=status]").innerText();
  check("When the Sheet fails, the builder says so and never says Saved", /Could not reach the Sheet/.test(failed) && !/Saved/.test(failed), failed);
  await page.locator(".pb-trk__save button").click();
  await page.waitForFunction(() => /Saved/.test(document.querySelector(".pb-trk__save [role=status]")?.textContent ?? ""), null, { timeout: 15000 });
  const ok = await page.locator(".pb-trk__save [role=status]").innerText();
  const sent = standIn.logs.at(-1);
  check(
    "Saved shows only after the UTM tool confirms, and the rows go with the builder's key and a note",
    /Saved 2 links/.test(ok) && sent?.auth === `Bearer ${UTM_KEY}` && sent.body.createdBy === "Quinn" && sent.body.rows.length === 2 && /Page builder: Example — ST108.*agenics\.com\/st108-water-testing/.test(sent.body.rows[0].note),
    `${ok.trim()}; ${sent?.body.rows.length} rows, note “${sent?.body.rows[0].note}”`,
  );
  check("The browser never sees the log key", !JSON.stringify(await page.evaluate(() => [document.documentElement.outerHTML, { ...localStorage }])).includes(UTM_KEY));

  // The UTM tool down: the last copy this browser received, else the built-in copy
  await stopStandIn();
  const again = await ctx.newPage();
  await again.goto(BASE + "/");
  await again.waitForSelector(".pb-top");
  await openPageNamed(again, "Example — ST108");
  await blurAll(again);
  await again.waitForFunction(() => /Saved copy|Built-in/.test(document.querySelector(".pb-trk__source")?.textContent ?? ""), null, { timeout: 10000 });
  const savedCopy = await source(again);
  const stillBuilt = (await urls(again))[0];
  await again.close();
  const fresh = await openBuilder(browser);
  await startTracking(fresh.page);
  const builtinTag = await source(fresh.page);
  await addLink(fresh.page, "email");
  const offline = (await urls(fresh.page))[0];
  await fresh.ctx.close();
  check(
    "With the UTM tool down, links still build from the saved copy, or from the built-in copy",
    /Saved copy/.test(savedCopy) && stillBuilt === campaignUrl && /Built-in copy/.test(builtinTag) && offline === EMAIL_URL,
    `“${savedCopy.trim()}”, then “${builtinTag.trim()}”`,
  );
  await startStandIn();
  await ctx.close();

  // A copy of the builder without the log key (a preview deployment) refuses to save
  const port = 3211;
  const server = spawn(path.join(appDir, "node_modules/.bin/next"), ["start", "-p", String(port)], {
    cwd: appDir,
    stdio: "ignore",
    detached: true,
    env: { ...process.env, BLOB_READ_WRITE_TOKEN: "", TEAM_PASSCODE: PASSCODE, UTM_ENGINE_URL: "http://localhost:3299", UTM_LOG_KEY: "" },
  });
  try {
    const other = `http://localhost:${port}`;
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      up = await fetch(other + "/api/team").then((r) => r.ok, () => false);
      if (!up) await new Promise((r) => setTimeout(r, 300));
    }
    const login = await fetch(other + "/api/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: PASSCODE }) });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
    const before = standIn.logs.length;
    const res = await fetch(other + "/api/tracking/log", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ createdBy: "Quinn", rows: [{ baseUrl: "https://www.agenics.com/", channel: "email", note: "" }] }),
    });
    const body = await res.json().catch(() => ({}));
    check("A copy without the log key (a preview) refuses to save and sends nothing", res.status === 503 && /isn't set up/.test(body.error ?? "") && standIn.logs.length === before, `HTTP ${res.status}: ${body.error}`);
  } finally {
    try {
      process.kill(-server.pid);
    } catch {
      server.kill();
    }
  }
}
