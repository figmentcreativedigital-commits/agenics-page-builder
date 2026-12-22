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

  // Ben takes a block: Ana sees his name on it and cannot edit it
  const blocks0 = (await activeDoc(b.page)).emails[0].blocks;
  const firstBlock = blocks0[2].uid;
  await b.page.frameLocator(".pb-email__frame").locator(`[data-uid="${firstBlock}"]`).click();
  const heldLabel = await until(a.page, (u) => { const row = document.querySelector(".pb-email__frame")?.contentDocument?.querySelector(`[data-uid="${u}"].is-held`); return row ? getComputedStyle(row).getPropertyValue("--held") : ""; }, firstBlock);
  check("A block a teammate has selected carries their name for everyone else", /Ben Made-up is editing/.test(heldLabel ?? ""), heldLabel);
  await a.page.frameLocator(".pb-email__frame").locator(`[data-uid="${firstBlock}"]`).click();
  await wait(a.page, 400);
  const refused = await a.page.locator(".pb-toast").innerText().catch(() => "");
  const stillSettings = await a.page.locator(".pb-email__right h2").first().innerText();
  check("That block can't be opened by anyone else while it is held", /Ben Made-up is editing that block/.test(refused) && /Email settings/.test(stillSettings), `${refused}; panel: ${stillSettings}`);
  await a.page.locator(".pb-toast button").last().click().catch(() => {});
  const other = blocks0[3].uid;
  await a.page.frameLocator(".pb-email__frame").locator(`[data-uid="${other}"]`).click();
  await wait(a.page, 400);
  check("Any other block in the same email is free", !/Email settings/.test(await a.page.locator(".pb-email__right h2").first().innerText()));
  await a.page.keyboard.press("Escape");
  await b.page.keyboard.press("Escape");
  await b.page.evaluate(() => document.querySelector(".pb-email__canvas")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  const freed = await until(a.page, (u) => !document.querySelector(".pb-email__frame")?.contentDocument?.querySelector(`[data-uid="${u}"].is-held`), firstBlock);
  check("When they move on, the block is free again within seconds", freed === true);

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

  // Both work while one is cut off: the two saves merge, each person's work stays where it was
  await b.ctx.setOffline(true);
  await b.page.locator("label.pb-field", { has: b.page.locator(".pb-field__label", { hasText: /^Name/ }) }).locator("input").first().fill("Made-up graphic, renamed by Ben");
  await work(a.page, /^Email/);
  await wait(a.page, 500);
  await a.page.keyboard.press("Escape");
  await a.page.getByLabel("Subject line").fill("A made-up subject, changed by Ana");
  await wait(a.page, 3500);
  await b.ctx.setOffline(false);
  await b.page.evaluate(() => window.dispatchEvent(new Event("online")));
  const both = (k) => {
    const pages = JSON.parse(localStorage.getItem(k)).state.pages;
    const p = pages.find((x) => x.name === "Dealer rep emails");
    return !!p && p.emails.some((e) => e.subject === "A made-up subject, changed by Ana") && p.graphics.some((g) => g.name === "Made-up graphic, renamed by Ben") ? pages.map((x) => x.name).join(" | ") : "";
  };
  const inB = await until(b.page, both, "agenics-page-builder:v1", 30_000);
  const inA = await until(a.page, both, "agenics-page-builder:v1", 30_000);
  check("Two people's saves merge: both changes are in both browsers, and no project is set aside as a copy", !!inB && !!inA && !/your version/.test(`${inA}${inB}`), `B: ${inB} / A: ${inA}`);

  // The very same field, changed two ways: theirs stays in place, yours is kept beside it
  await b.ctx.setOffline(true);
  const cap = (page) => page.locator("label.pb-field", { has: page.locator(".pb-field__label", { hasText: /^Post text|^Caption/ }) }).locator("textarea, input").first();
  await cap(b.page).fill("Ben's made-up wording.");
  await work(a.page, /^Social/);
  await wait(a.page, 500);
  await a.page.locator(".pb-email__pick", { hasText: "renamed by Ben" }).click();
  await wait(a.page, 300);
  await cap(a.page).fill("Ana's made-up wording.");
  await wait(a.page, 3500);
  await b.ctx.setOffline(false);
  await b.page.evaluate(() => window.dispatchEvent(new Event("online")));
  const kept = await until(b.page, (k) => { const p = JSON.parse(localStorage.getItem(k)).state.pages.find((x) => x.name === "Dealer rep emails"); const gs = p?.graphics ?? []; const mine = gs.find((g) => / \(your version\)$/.test(g.name)); const theirs = gs.find((g) => g.name === "Made-up graphic, renamed by Ben"); return mine && theirs ? `${theirs.caption} | ${mine.caption} | ${gs.indexOf(mine) - gs.indexOf(theirs)}` : ""; }, "agenics-page-builder:v1", 30_000);
  const told = await b.page.locator(".pb-toast").innerText().catch(() => "");
  check("When both change the same words, the teammate's stay in place and yours is kept right after as “(your version)”", kept === "Ana's made-up wording. | Ben's made-up wording. | 1" && /Theirs is in place; yours is kept/.test(told), `${kept}; ${told.slice(0, 120)}`);

  // Two people who typed the same name are still two people
  const c = await openBuilder(browser, { home: true });
  await turnOn(c.page, "Ana Made-up");
  await c.page.locator(".pb-home__name", { hasText: "Dealer rep emails" }).first().click();
  const two = await until(b.page, () => { const ls = [...document.querySelectorAll(".pb-people__one")].map((e) => e.getAttribute("aria-label")); return ls.length === 2 && ls.every((l) => /^Ana Made-up /.test(l)) ? ls.length : 0; });
  check("Two people with the same name show as two faces", two === 2, `${two}`);
  await c.ctx.close();

  // Someone in with the view-only passcode is seen as a client and holds nothing
  const signIn = await fetch(`${BASE}/results`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "passcode=qa-view-passcode" });
  const viewCookie = (signIn.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const pidNow = (await activeDoc(a.page)).id;
  const asClient = await fetch(`${BASE}/api/presence`, { method: "POST", headers: { "Content-Type": "application/json", cookie: viewCookie }, body: JSON.stringify({ sid: "viewer1234567890", who: "viewerwho123", name: "Greg Made-up", pid: pidNow, part: "social", piece: null, block: "someblock", act: true }) });
  const client = await until(a.page, () => { const f = [...document.querySelectorAll(".pb-people__one")].find((e) => /Greg Made-up/.test(e.getAttribute("aria-label"))); return f ? `${f.getAttribute("aria-label")} | ${f.querySelector(".pb-face").className}` : ""; });
  const seen = await asClient.json();
  check("A client in with the view-only passcode shows as a client, reviewing, and can't hold a block", asClient.status === 200 && /Greg Made-up \(client\) is reviewing in Social/.test(client ?? "") && /is-client/.test(client ?? "") && !/is-act/.test(client ?? "") && Array.isArray(seen.people), client);

  // Accessibility with people showing
  await a.page.addScriptTag({ path: AXE });
  const axe = await a.page.evaluate(async () => (await window.axe.run({ include: [[".pb-top"], [".pb-email"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" ; ")}`));
  check("Faces, marks and notices have no accessibility problems", axe.length === 0, axe.join(", "));

  // Ben leaves: he is gone from Ana's screen without waiting out the half minute
  const t1 = Date.now();
  await b.page.goto("about:blank");
  const left = await until(a.page, () => ![...document.querySelectorAll(".pb-people__one")].some((e) => /^Ben /.test(e.getAttribute("aria-label"))), null, 12_000);
  check("When a teammate closes the tab they are gone from the screen within seconds", left === true, `${Math.round((Date.now() - t1) / 1000)} s`);
  const real = [...a.errors, ...b.errors].filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_ABORTED|ERR_INTERNET_DISCONNECTED|Access is denied for this document/.test(e));
  check("No errors", real.length === 0, real.join("; "));
  await a.ctx.close();
  await b.ctx.close();
}
