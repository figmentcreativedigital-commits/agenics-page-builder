// Comments: pinned to what is in hand, with replies, resolve and reopen, shared by the team
// and by a client in with the view-only passcode, and never making a version of the project.
// Runs against local storage with test-only passcodes and made-up names.
import { createRequire } from "node:module";
import path from "node:path";
import { BASE, FIXTURES, activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const PASSCODE = "qa-only-passcode";
const mod = process.platform === "darwin" ? "Meta" : "Control";
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const work = (page, name) => page.getByRole("group", { name: "Work on" }).getByRole("button", { name }).click();
async function until(page, fn, arg, ms = 22_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(fn, arg).catch(() => null);
    if (v || Date.now() > end) return v;
    await page.waitForTimeout(400);
  }
}
async function turnOn(page, name) {
  await page.locator("[data-cloud=off]").first().click();
  await page.locator(".pb-dialog input[type=text]").fill(name);
  await page.locator(".pb-dialog input[type=password]").fill(PASSCODE);
  await page.locator(".pb-dialog button[type=submit]").click();
  await wait(page, 2200);
}
const threads = (page) =>
  page.locator(".pb-thread").evaluateAll((els) => els.map((e) => ({ on: e.querySelector(".pb-thread__on").textContent, here: e.classList.contains("is-here"), msgs: [...e.querySelectorAll(".pb-thread__msgs > li")].map((m) => `${m.querySelector("b").textContent}${m.querySelector(".pb-thread__client") ? " [Client]" : ""}: ${m.querySelector(".pb-thread__text").textContent}`), done: e.querySelector(".pb-thread__done")?.textContent ?? "" })));
const badge = (page) => page.locator(".pb-cbtn").getAttribute("aria-label");
const post = (cookie, body) => fetch(`${BASE}/api/comments`, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) });

export default async function comments(browser) {
  startSuite("Comments");
  const anonGet = await fetch(`${BASE}/api/comments`);
  const anonPost = await post("", { pid: "abcdefgh", text: "x", anchor: { part: "email" } });
  check("Without a passcode comments can't be read or written", anonGet.status === 401 && anonPost.status === 401, `GET ${anonGet.status}, POST ${anonPost.status}`);

  const a = await openBuilder(browser, { home: true });
  await turnOn(a.page, "Ana Made-up");
  await a.page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(a.page, 4500);
  const doc = await activeDoc(a.page);
  const cookie = (await a.ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  const versionBefore = (await fetch(`${BASE}/api/pages`, { headers: { cookie } }).then((r) => r.json())).pages.find((p) => p.id === doc.id)?.v;

  // C opens the comments on what is in hand: here, the email
  await a.page.evaluate(() => document.activeElement?.blur?.());
  await a.page.keyboard.press("c");
  await wait(a.page, 500);
  const label = await a.page.locator(".pb-comments__new label").innerText();
  const focused = await a.page.evaluate(() => document.activeElement?.id);
  check("C opens comments with the cursor in the box, about the email in hand", /^Comment on Rep 01: /.test(label) && focused === "pb-comment-new", `${label}; focus ${focused}`);
  await a.page.keyboard.type("Made-up comment: tighten the opening.");
  await a.page.keyboard.press(`${mod}+Enter`);
  await wait(a.page, 900);
  const one = await threads(a.page);
  const chip = await a.page.locator('.pb-email__pick[aria-current="true"] .pb-piecenotes').innerText().catch(() => "");
  check("A comment appears at once, counted in the bar and on the email's row", one.length === 1 && one[0].msgs[0] === "Ana Made-up: Made-up comment: tighten the opening." && /Comments, 1 open/.test(await badge(a.page)) && /1/.test(chip), `${JSON.stringify(one[0])}; ${await badge(a.page)}; row "${chip.replace(/\s+/g, " ")}"`);

  // With a block selected, the comment is pinned to it and the block carries the count
  const blockUid = doc.emails[0].blocks[2].uid;
  await a.page.frameLocator(".pb-email__frame").locator(`[data-uid="${blockUid}"]`).click();
  await wait(a.page, 400);
  const blockLabel = await a.page.locator(".pb-comments__new label").innerText();
  await a.page.locator("#pb-comment-new").fill("Made-up comment on this block.");
  await a.page.getByRole("button", { name: "Comment", exact: true }).click();
  await wait(a.page, 900);
  const mark = await a.page.evaluate((u) => { const row = document.querySelector(".pb-email__frame").contentDocument.querySelector(`[data-uid="${u}"].has-note`); return row ? getComputedStyle(row).getPropertyValue("--notes") : ""; }, blockUid);
  check("A comment made with a block selected is pinned to that block, which shows the count", / block$/.test(blockLabel) && /1 comment/.test(mark) && (await threads(a.page))[0].here, `${blockLabel}; mark ${mark}`);

  const after = (await fetch(`${BASE}/api/pages`, { headers: { cookie } }).then((r) => r.json())).pages.find((p) => p.id === doc.id)?.v;
  check("Commenting never makes a version of the project", !!versionBefore && after === versionBefore, `${versionBefore} → ${after}`);

  // Ben, on another computer: sees them, replies, and Ana sees the reply without doing anything
  const b = await openBuilder(browser, { home: true });
  await turnOn(b.page, "Ben Made-up");
  const homeChip = await until(b.page, () => document.querySelector(".pb-chip--notes")?.textContent ?? "");
  check("Home shows a project's open comments", /2 open comments/.test(homeChip ?? ""), homeChip);
  await b.page.locator(".pb-home__name", { hasText: "Dealer rep emails" }).first().click();
  await wait(b.page, 800);
  await b.page.locator(".pb-cbtn").click();
  await wait(b.page, 800);
  const seen = await threads(b.page);
  check("A teammate sees the same comments", seen.length === 2 && seen.some((t) => /tighten the opening/.test(t.msgs[0])), seen.map((t) => t.msgs[0]).join(" | "));
  const first = b.page.locator(".pb-thread", { hasText: "tighten the opening" });
  await first.getByRole("button", { name: "Reply" }).click();
  await first.locator("textarea").fill("Made-up reply: done, have a look.");
  await first.getByRole("button", { name: "Reply" }).click();
  const got = await until(a.page, () => [...document.querySelectorAll(".pb-thread__text")].some((e) => /done, have a look/.test(e.textContent)), null, 20_000);
  check("A reply reaches the other person in seconds, with the comments still open", got === true);

  // Resolve and reopen
  await first.getByRole("button", { name: "Resolve" }).click();
  await wait(b.page, 900);
  const openNow = await threads(b.page);
  await b.page.getByRole("group", { name: "Which comments" }).getByRole("button", { name: /^Resolved/ }).click();
  await wait(b.page, 300);
  const done = await threads(b.page);
  check("Resolving moves a thread out of Open and says who resolved it", openNow.length === 1 && done.length === 1 && /Resolved by Ben Made-up/.test(done[0].done), `${openNow.length} open; ${done[0]?.done}`);
  const fewer = await until(a.page, () => /Comments, 1 open/.test(document.querySelector(".pb-cbtn")?.getAttribute("aria-label") ?? ""), null, 20_000);
  check("The count drops for everyone", fewer === true, await badge(a.page));
  await b.page.locator(".pb-thread").first().getByRole("button", { name: "Reopen" }).click();
  await wait(b.page, 900);
  await b.page.getByRole("group", { name: "Which comments" }).getByRole("button", { name: /^Open/ }).click();
  await wait(b.page, 300);
  check("Reopen brings it back", (await threads(b.page)).length === 2);

  // A client, in with the view-only passcode, comments and replies; the team sees it marked
  const signIn = await fetch(`${BASE}/results`, { method: "POST", redirect: "manual", body: new URLSearchParams({ passcode: "qa-view-passcode" }) });
  const viewCookie = (signIn.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const fromClient = await post(viewCookie, { pid: doc.id, name: "Greg Made-up", text: "Made-up client note: approved with one change.", anchor: { part: "email", piece: doc.emails[1].id, block: null, label: doc.emails[1].name } });
  const read = await fetch(`${BASE}/api/comments?pid=${doc.id}`, { headers: { cookie: viewCookie } }).then((r) => r.json());
  await b.page.locator(".pb-cbtn").click();
  await b.page.locator(".pb-cbtn").click();
  await wait(b.page, 900);
  const withClient = await threads(b.page);
  check("A client with the view-only passcode can read and comment, and is marked as a client", fromClient.status === 200 && read.threads.length === 3 && withClient.some((t) => t.msgs[0] === "Greg Made-up [Client]: Made-up client note: approved with one change."), `${fromClient.status}; ${withClient.map((t) => t.msgs[0]).join(" | ").slice(0, 200)}`);
  const empty = await post(cookie, { pid: doc.id, text: "   ", anchor: { part: "email", piece: null, block: null, label: "" } });
  const long = await post(cookie, { pid: doc.id, text: "x".repeat(2001), anchor: { part: "email", piece: null, block: null, label: "" } });
  const lost = await post(cookie, { pid: doc.id, tid: "nosuchthread1", text: "x" });
  check("An empty comment, one that is too long, and a reply to nothing are refused", empty.status === 400 && long.status === 400 && lost.status === 404, `${empty.status} ${long.status} ${lost.status}`);

  // From anywhere, a thread's label goes to what it is about
  // (Ana lets go of the block first: a block someone holds can't be opened by anyone else)
  await a.page.evaluate(() => document.querySelector(".pb-email__canvas")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  await wait(a.page, 5000);
  await work(b.page, /^Social/);
  await wait(b.page, 400);
  await b.page.locator(".pb-thread__on", { hasText: " block" }).click();
  await wait(b.page, 800);
  const panel = await b.page.locator(".pb-email__right h2").first().innerText().catch(() => "");
  const tab = await b.page.getByRole("group", { name: "Work on" }).locator('[aria-pressed="true"]').innerText();
  check("A thread's label goes to the email and selects the block it is pinned to", /^Email/.test(tab) && !/Email settings/.test(panel), `${tab}; panel ${panel}`);
  // "Only here" narrows to the piece in hand
  await b.page.locator(".pb-comments__scope input").check();
  await wait(b.page, 300);
  const here = await threads(b.page);
  check("“Only here” shows the comments on the piece in hand", here.length === 2 && here.every((t) => /^Rep 01/.test(t.on)), here.map((t) => t.on).join(" | "));
  await b.page.locator(".pb-comments__scope input").uncheck();

  // The block is removed: its comment stays, marked
  await b.page.getByRole("button", { name: "Remove" }).first().click();
  await wait(b.page, 600);
  const gone = await b.page.locator(".pb-thread__on:disabled").innerText().catch(() => "");
  check("When the block is removed its comment stays, marked as removed", /\(removed\)$/.test(gone), gone);

  // Accessibility
  await b.page.addScriptTag({ path: AXE });
  const axe = await b.page.evaluate(async () => (await window.axe.run({ include: [[".pb-comments"], [".pb-top"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" ; ")}`));
  check("Comments have no accessibility problems", axe.length === 0, axe.join(", "));
  await b.page.locator("#pb-comment-new").focus();
  await b.page.keyboard.press("Escape");
  await wait(b.page, 300);
  check("Esc closes the comments", (await b.page.locator(".pb-comments").count()) === 0);
  const real = [...a.errors, ...b.errors].filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_ABORTED/.test(e));
  check("No errors", real.length === 0, real.join("; "));
  await a.ctx.close();
  await b.ctx.close();
}
