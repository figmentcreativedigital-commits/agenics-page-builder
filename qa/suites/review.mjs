// The review view: someone with the view-only passcode opens a project the team has put up,
// reads it, comments, approves, and cannot change or see anything else. Runs against local
// storage with test-only passcodes and made-up names.
import { createRequire } from "node:module";
import path from "node:path";
import { rmSync } from "node:fs";
import { BASE, FIXTURES, activeDoc, check, openBuilder, startSuite, watchErrors } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TEAM = "qa-only-passcode";
const VIEW = "qa-view-passcode";
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const TAGS = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] };
async function until(page, fn, arg, ms = 24_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(fn, arg).catch(() => null);
    if (v || Date.now() > end) return v;
    await page.waitForTimeout(400);
  }
}
const threads = (page) => page.locator(".rv-thread").evaluateAll((els) => els.map((e) => ({ on: e.querySelector(".rv-thread__on").textContent, msgs: [...e.querySelectorAll("ol > li")].map((m) => `${m.querySelector("b").textContent}${m.querySelector(".rv-thread__by span") ? " [Figment]" : ""}: ${m.querySelector(".rv-thread__text").textContent}`), done: e.querySelector(".rv-thread__done")?.textContent ?? "" })));

export default async function review(browser) {
  startSuite("Review view");
  // Earlier suites save the same made-up project; start from an empty cloud
  for (const d of ["pages", "comments", "presence"]) rmSync(path.join(process.cwd(), ".share-data", d), { recursive: true, force: true });
  const anon = await fetch(`${BASE}/api/review`);
  check("Without a passcode nothing about review can be read", anon.status === 401, `HTTP ${anon.status}`);

  // The team: a project in the cloud, not yet up for review
  const a = await openBuilder(browser, { home: true });
  await a.ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await a.page.locator("[data-cloud=off]").first().click();
  await a.page.locator(".pb-dialog input[type=text]").fill("Ana Made-up");
  await a.page.locator(".pb-dialog input[type=password]").fill(TEAM);
  await a.page.locator(".pb-dialog button[type=submit]").click();
  await wait(a.page, 2200);
  await a.page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(a.page, 4500);
  const doc = await activeDoc(a.page);

  // The client's browser
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  const errors = watchErrors(p);
  await p.goto(`${BASE}/review`);
  await p.waitForSelector(".rv-door");
  await p.locator("#rv-who").fill("Greg Made-up");
  await p.locator("#rv-code").fill("not-the-passcode");
  await p.locator(".rv-door button[type=submit]").click();
  await p.waitForSelector(".rv-error");
  const wrong = await p.locator(".rv-error").innerText();
  check("The door asks for a name and the passcode, and refuses a wrong one in plain words", /didn't match/.test(wrong), wrong);
  await p.locator("#rv-code").fill(VIEW);
  await p.locator(".rv-door button[type=submit]").click();
  await p.waitForSelector(".rv-list h1");
  const none = await p.locator(".rv-list .rv-empty").innerText().catch(() => "");
  check("In with the view-only passcode, a project the team has not put up is not listed", /Nothing is up for review right now/.test(none), none.slice(0, 80));
  const cookie = (await c.cookies()).map((x) => `${x.name}=${x.value}`).join("; ");
  const hidden = await fetch(`${BASE}/api/review/${doc.id}`, { headers: { cookie } });
  const pagesList = await fetch(`${BASE}/api/pages`, { headers: { cookie } });
  const write = await fetch(`${BASE}/api/pages/${doc.id}`, { method: "PUT", headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify({ page: doc, uploads: {}, base: 0 }) });
  check("That project can't be fetched either, and the team's own list and saves stay shut", hidden.status === 404 && pagesList.status === 401 && write.status === 401, `review ${hidden.status}, list ${pagesList.status}, save ${write.status}`);

  // The team puts it up
  await a.page.evaluate(() => document.activeElement?.blur?.());
  await a.page.keyboard.press("c");
  await wait(a.page, 500);
  const off = await a.page.locator(".pb-clientreview").innerText();
  await a.page.getByRole("switch", { name: /Client review is off/ }).click();
  await wait(a.page, 300);
  await a.page.getByRole("button", { name: "Copy the review link" }).click();
  const link = await a.page.evaluate(() => navigator.clipboard.readText());
  await wait(a.page, 4000);
  check("The team switches client review on in Comments and gets a link to send", /Only the team can see this project/.test(off) && link === `${BASE}/review?p=${doc.id}` && (await activeDoc(a.page)).review?.on === true, `${link}`);

  // The client opens the link
  await p.goto(link);
  await p.waitForSelector(".rv-project");
  await wait(p, 1200);
  const groups = await p.locator(".rv-pieces__list h2").allInnerTexts();
  const frameRows = await p.frameLocator(".rv-framed iframe").locator("[data-uid]").count();
  check("The link opens the project with everything in it listed: emails, one-pagers, graphics", groups.map((g) => g.replace(/\s+/g, " ")).join(" | ") === "EMAILS 3 | ONE-PAGERS 1 | SOCIAL GRAPHICS 2" && frameRows >= 4, `${groups.join(" | ").replace(/\s+/g, " ")}; ${frameRows} blocks`);
  const got = await fetch(`${BASE}/api/review/${doc.id}`, { headers: { cookie } }).then((r) => r.json());
  const raw = JSON.stringify(got.page);
  check("What the client is sent leaves out the team's notes, the tracker and who saved it", got.role === "client" && !("tasks" in got.page) && !("editedBy" in got.page) && !("share" in got.page) && got.page.emails.every((e) => !("note" in e)) && (doc.tasks?.length ?? 0) > 0 && !raw.includes(doc.tasks[0].item), `tasks: ${"tasks" in got.page}`);

  // Point at a block and comment; approve a piece
  await p.frameLocator(".rv-framed iframe").locator("[data-uid]").nth(2).click();
  await wait(p, 400);
  const label = await p.locator(".rv-new label").innerText();
  await p.locator("#rv-new").fill("Made-up client comment on this block.");
  await p.getByRole("button", { name: "Comment", exact: true }).click();
  await wait(p, 1200);
  const one = await threads(p);
  const mark = await p.evaluate(() => { const row = document.querySelector(".rv-framed iframe").contentDocument.querySelector(".has-note"); return row ? getComputedStyle(row).getPropertyValue("--notes") : ""; });
  check("Clicking a part of an email points the comment at it, and the part shows the count", / block$/.test(label) && one.length === 1 && one[0].msgs[0] === "Greg Made-up: Made-up client comment on this block." && /1 comment/.test(mark), `${label}; ${JSON.stringify(one[0]?.msgs)}; ${mark}`);
  await p.getByRole("button", { name: "Next" }).click();
  await wait(p, 800);
  await p.getByRole("button", { name: "Approve this email" }).click();
  await wait(p, 1200);
  const approved = await threads(p);
  const count = await p.locator('.rv-pieces li button[aria-current="true"] i').innerText().catch(() => "");
  check("Approve is one click, and the piece's row counts it", approved.length === 1 && approved[0].msgs[0] === "Greg Made-up: Approved." && /^1/.test(count), `${JSON.stringify(approved[0]?.msgs)}; row ${count}`);

  // The team sees both, marked as the client's, and the client's face
  const seen = await until(a.page, () => { const t = [...document.querySelectorAll(".pb-thread")].map((e) => `${e.querySelector(".pb-thread__client") ? "[Client] " : ""}${e.querySelector(".pb-thread__text").textContent}`); return t.length === 2 ? t.join(" | ") : ""; });
  check("The team sees the client's comments in the Studio within seconds, marked Client", /\[Client\] Approved\./.test(seen ?? "") && /\[Client\] Made-up client comment/.test(seen ?? ""), seen);
  const face = await until(a.page, () => { const f = [...document.querySelectorAll(".pb-people__one")].find((e) => /Greg Made-up/.test(e.getAttribute("aria-label"))); return f ? `${f.getAttribute("aria-label")} | ${f.querySelector(".pb-face").className}` : ""; });
  check("The team sees the client in the project, as a client, on the piece they are reviewing", /Greg Made-up \(client\) is reviewing in Email: Rep 01 \(State = WA\)/.test(face ?? "") && /is-client/.test(face ?? ""), face);

  // The team replies; the client sees it and resolves
  const t = a.page.locator(".pb-thread", { hasText: "Made-up client comment" });
  await t.getByRole("button", { name: "Reply" }).click();
  await t.locator("textarea").fill("Made-up reply from the team: changed.");
  await t.getByRole("button", { name: "Reply" }).click();
  await p.getByRole("button", { name: "Previous" }).click();
  const reply = await until(p, () => [...document.querySelectorAll(".rv-thread ol > li")].map((m) => `${m.querySelector("b").textContent}${m.querySelector(".rv-thread__by span") ? " [Figment]" : ""}: ${m.querySelector(".rv-thread__text").textContent}`).find((x) => /changed\.$/.test(x)) ?? "");
  check("The team's reply reaches the client, marked as the team's", reply === "Ana Made-up [Figment]: Made-up reply from the team: changed.", reply);
  await p.locator(".rv-thread").first().getByRole("button", { name: "Resolve" }).click();
  await wait(p, 1200);
  check("The client can resolve a thread", /Resolved by Greg Made-up/.test((await threads(p))[0]?.done ?? ""), (await threads(p))[0]?.done);

  // One-pagers and graphics show too
  await p.locator(".rv-pieces li button", { hasText: "Made-up one-pager" }).click();
  await wait(p, 900);
  const sheet = await p.frameLocator(".rv-framed iframe").locator(".sheet h1").innerText().catch(() => "");
  await p.locator(".rv-pieces__list section").last().locator("button").first().click();
  await wait(p, 1200);
  const drawn = await p.locator(".rv-graphic canvas").evaluate((cv) => { const d = cv.getContext("2d").getImageData(40, 40, 1, 1).data; return cv.width === 1080 && d[3] === 255; });
  check("A one-pager shows as it prints and a graphic is drawn", sheet.length > 3 && drawn, `sheet "${sheet}"; drawn ${drawn}`);

  // Accessibility and a phone
  await p.locator(".rv-pieces li button").first().click();
  await wait(p, 900);
  await p.addScriptTag({ path: AXE });
  const axe = await p.evaluate(async (o) => (await window.axe.run(document, o)).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" ; ")}`), TAGS);
  check("The review view has no accessibility problems", axe.length === 0, axe.join(", "));
  await p.setViewportSize({ width: 390, height: 800 });
  await wait(p, 600);
  const phone = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, menu: getComputedStyle(document.querySelector(".rv-jump")).display !== "none" }));
  check("On a phone it stacks, with the list as one menu, and nothing scrolls sideways", phone.over <= 0 && phone.menu, JSON.stringify(phone));
  await p.setViewportSize({ width: 1440, height: 900 });

  // Someone in without a name is asked for one before commenting
  const n = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await n.addCookies((await c.cookies()).map(({ name, value, domain, path: pth }) => ({ name, value, domain, path: pth })));
  const np = await n.newPage();
  await np.goto(link);
  await np.waitForSelector(".rv-project");
  const locked = await np.locator("#rv-new").isDisabled();
  await np.locator("#rv-name").fill("Nia Made-up");
  await np.locator(".rv-name button").click();
  await wait(np, 300);
  check("A reviewer with no name yet is asked for it before they can comment", locked && !(await np.locator("#rv-new").isDisabled()) && (await np.locator(".rv-name").count()) === 0);
  await n.close();

  // The team takes it down: it is gone for the client
  await a.page.getByRole("switch", { name: /Up for client review/ }).click();
  await wait(a.page, 4000);
  await p.goto(link);
  await p.waitForSelector(".rv-empty");
  const closed = await p.locator(".rv-empty").innerText();
  check("When the team switches review off, the link says so and shows nothing", /Not up for review/.test(closed) && !/Rep 01/.test(closed), closed.replace(/\s+/g, " ").slice(0, 100));
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|status of 40[14]/.test(e));
  check("No errors", real.length === 0, real.join("; "));
  await c.close();
  await a.ctx.close();
}
