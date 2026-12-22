// Who else is here: with cloud save on, two people in the same project see each other's
// faces, which part and piece the other is in, and each other's saves within seconds.
// Runs against local storage with a test-only passcode and made-up names.
import { createRequire } from "node:module";
import path from "node:path";
import { BASE, FIXTURES, activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const PASSCODE = "qa-only-passcode";
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const work = (page, name) => page.getByRole("group", { name: "Work on" }).getByRole("button", { name }).click();
const nowOn = (page) => page.getByRole("group", { name: "Work on" }).locator('[aria-pressed="true"]').innerText();
/** Wait until the page says so, for as long as two beats take. */
async function until(page, fn, arg, ms = 22_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(fn, arg).catch(() => null);
    if (v || Date.now() > end) return v;
    await page.waitForTimeout(500);
  }
}
async function turnOn(page, name) {
  await page.locator("[data-cloud=off]").first().click();
  await page.locator(".pb-dialog input[type=text]").fill(name);
  await page.locator(".pb-dialog input[type=password]").fill(PASSCODE);
  await page.locator(".pb-dialog button[type=submit]").click();
  await wait(page, 2200);
}
const faces = (page) => page.locator(".pb-people__one").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

export default async function presence(browser) {
  startSuite("Who else is here");
  const anon = await fetch(`${BASE}/api/presence`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sid: "abcdefgh12345678", pid: null }) });
  check("Without the passcode nobody can say or see who is here", anon.status === 401, `HTTP ${anon.status}`);

  // Ana brings in a project and it saves to the cloud
  const a = await openBuilder(browser, { home: true });
  await turnOn(a.page, "Ana Made-up");
  await a.page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(a.page, 4500);
  const alone = await a.page.locator(".pb-people, .pb-also, .pb-partmark").count();
  check("Alone in a project, nothing about other people shows", alone === 0, `${alone}`);
  const cookie = (await a.ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  const bad = await fetch(`${BASE}/api/presence`, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ sid: "no", pid: null }) });
  check("A note with no proper session is refused", bad.status === 400, `HTTP ${bad.status}`);

  // Ben, on another computer, sees on Home that Ana is in it
  const b = await openBuilder(browser, { home: true });
  await turnOn(b.page, "Ben Made-up");
  const card = await until(b.page, () => document.querySelector(".pb-cardfaces")?.textContent ?? "");
  check("Home shows who is in a project right now", /Ana Made-up is in it now/.test(card ?? ""), card);

  // Ben opens it: both see each other, in the same email
  await b.page.locator(".pb-home__name", { hasText: "Dealer rep emails" }).first().click();
  await wait(b.page, 600);
  const seenByA = await until(a.page, () => document.querySelector(".pb-people__one")?.getAttribute("aria-label") ?? "");
  const also = await until(a.page, () => document.querySelector(".pb-email__middle .pb-also")?.textContent ?? "");
  const row = await a.page.locator('.pb-email__pick[aria-current="true"] .pb-piecefaces').innerText().catch(() => "");
  const mark = await a.page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Email/ }).locator(".pb-partmark").getAttribute("aria-label").catch(() => "");
  check("A teammate's face appears in the bar, saying which part and email they are in", /^Ben Made-up is in Email: Rep 01/.test(seenByA ?? ""), seenByA);
  check("Being in the same email is said over it, on its row and on the Email tab", /Ben Made-up is in this too/.test(also ?? "") && /Ben Made-up has this open/.test(row) && /Ben Made-up is here/.test(mark ?? ""), `${also} | ${row} | ${mark}`);
  const seenByB = await until(b.page, () => document.querySelector(".pb-people__one")?.getAttribute("aria-label") ?? "");
  check("Each sees the other", /^Ana Made-up is in Email/.test(seenByB ?? ""), seenByB);
  const face = await a.page.locator(".pb-face").first().evaluate((e) => ({ text: e.textContent, size: e.parentElement.getBoundingClientRect().width }));
  check("A face is the person's initials, on a target of at least 24 px", face.text === "BM" && face.size >= 24, JSON.stringify(face));

  // Ben moves to Social: Ana's screen follows within a couple of beats, and a click on his face goes there
  await work(b.page, /^Social/);
  const moved = await until(a.page, () => { const l = document.querySelector(".pb-people__one")?.getAttribute("aria-label") ?? ""; return /in Social/.test(l) ? l : ""; });
  const gone = await a.page.locator(".pb-email__middle .pb-also").count();
  check("When a teammate moves, the bar says where and the notice over the email goes", /^Ben Made-up is in Social: /.test(moved ?? "") && gone === 0, `${moved}; notices ${gone}`);
  await a.page.locator(".pb-people__one").first().click();
  await wait(a.page, 600);
  const bGraphic = (await activeDoc(b.page)).graphics[0].name;
  const landed = await a.page.locator('[aria-current="true"]').first().innerText();
  check("Clicking a face goes to the part and piece that person is in", /^Social/.test(await nowOn(a.page)) && landed.includes(bGraphic), `${await nowOn(a.page)}; ${landed.slice(0, 50)}`);

  // Ben edits: Ana sees he is editing, and gets his change in seconds, not at the next minute
  const t0 = Date.now();
  await b.page.locator("label.pb-field", { has: b.page.locator(".pb-field__label", { hasText: /^Post text|^Caption/ }) }).locator("textarea, input").first().fill("A made-up caption from Ben.");
  const editing = await until(a.page, () => (document.querySelector(".pb-also.is-act")?.textContent ?? ""), null, 16_000);
  check("While a teammate types, they show as editing", /Ben Made-up is editing this too/.test(editing ?? ""), editing);
  const got = await until(a.page, (k) => JSON.parse(localStorage.getItem(k)).state.pages.some((p) => (p.graphics ?? []).some((g) => g.caption === "A made-up caption from Ben.")), "agenics-page-builder:v1", 30_000);
  const took = Math.round((Date.now() - t0) / 1000);
  check("A teammate's save arrives in seconds, well before the one-minute check", got === true && took < 30, `${took} s`);

  // Accessibility with people showing
  await a.page.addScriptTag({ path: AXE });
  const axe = await a.page.evaluate(async () => (await window.axe.run({ include: [[".pb-top"], [".pb-email"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" ; ")}`));
  check("Faces, marks and notices have no accessibility problems", axe.length === 0, axe.join(", "));

  // Ben leaves: he is gone from Ana's screen without waiting out the half minute
  const t1 = Date.now();
  await b.page.goto("about:blank");
  const left = await until(a.page, () => document.querySelectorAll(".pb-people__one, .pb-also, .pb-partmark").length === 0, null, 26_000);
  check("When a teammate closes the tab they are gone from the screen", left === true, `${Math.round((Date.now() - t1) / 1000)} s`);
  const real = [...a.errors, ...b.errors].filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_ABORTED|Access is denied for this document/.test(e));
  check("No errors", real.length === 0, real.join("; "));
  await a.ctx.close();
  await b.ctx.close();
}
