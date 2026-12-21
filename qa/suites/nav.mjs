// Getting around: the top bar's two rows, and Jump to anything (⌘K), which opens any email,
// one-pager, graphic, project or action from wherever you are. Runs on the made-up Content
// Studio file beside the built-in examples.
import { createRequire } from "node:module";
import path from "node:path";
import { FIXTURES, activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 350) => page.waitForTimeout(ms);
const mod = process.platform === "darwin" ? "Meta" : "Control";
const nowOn = (page) => page.getByRole("group", { name: "Work on" }).locator('[aria-pressed="true"]').innerText();
const rows = (page) => page.locator(".pb-jumpbox__list li").evaluateAll((els) => els.map((e) => ({ label: e.querySelector("b").textContent, kind: e.querySelector(".pb-jumpbox__kind").textContent, group: e.dataset.group, on: e.getAttribute("aria-selected") === "true" })));

export default async function nav(browser) {
  startSuite("Getting around");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });

  // From Home
  await page.keyboard.press(`${mod}+k`);
  await wait(page);
  const home = await rows(page);
  check("⌘K on Home lists the projects and New project", home.some((r) => r.kind === "Project" && /ST108/.test(r.label)) && home.some((r) => r.label === "New project"), home.map((r) => r.label).join(" | ").slice(0, 140));
  await page.keyboard.press("Escape");
  await wait(page, 200);
  check("Esc closes it", (await page.locator(".pb-jumpbox").count()) === 0);

  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(page, 1200);

  // In a project: its parts first
  await page.getByRole("button", { name: /^Jump to/ }).click();
  await wait(page);
  const first = await rows(page);
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("role"));
  check("The Jump button opens it with the cursor in the box and the project's parts listed first", focused === "combobox" && first.slice(0, 6).map((r) => r.label).join(",") === "Campaign,Page,Email,One-pagers,Social,Tracker" && first[0].on, first.slice(0, 7).map((r) => r.label).join(","));

  // An email by a few letters of its name
  await page.keyboard.type("subject two");
  await wait(page, 200);
  const found = await rows(page);
  check("A few letters find an email by name", found.length >= 1 && found[0].kind === "Email" && /Rep 02/.test(found[0].label) && found[0].group === "In this project", found.map((r) => `${r.kind}:${r.label}`).join(" | "));
  await page.keyboard.press("Enter");
  await wait(page, 600);
  const doc = await activeDoc(page);
  const shown = await page.locator(".pb-email__subject b").innerText();
  check("Enter opens that email", /^Email/.test(await nowOn(page)) && shown === doc.emails.find((e) => /Rep 02/.test(e.name)).subject && (await page.locator(".pb-jumpbox").count()) === 0, shown);

  // A graphic, with the arrows
  await page.keyboard.press(`${mod}+k`);
  await wait(page);
  await page.keyboard.type("graphic made");
  await wait(page, 200);
  const gs = await rows(page);
  await page.keyboard.press("ArrowDown");
  await wait(page, 100);
  const after = await rows(page);
  const pickIdx = after.findIndex((r) => r.on);
  check("The arrows move through the results", gs[0]?.on && pickIdx === Math.min(1, gs.length - 1), `${gs.length} results, on ${pickIdx}`);
  await page.keyboard.press("Enter");
  await wait(page, 600);
  check("A graphic opens in Social", /^Social/.test(await nowOn(page)) && (await page.locator('[aria-current="true"]').innerText()).includes(after[pickIdx].label), await nowOn(page));

  // Another project, an action, and nothing found
  await page.keyboard.press(`${mod}+k`);
  await wait(page);
  await page.keyboard.type("dental water");
  await wait(page, 200);
  const other = await rows(page);
  await page.keyboard.press("Enter");
  await wait(page, 700);
  check("A project's name opens that project", other[0]?.kind === "Project" && (await activeDoc(page)).name === other[0].label, `${other[0]?.label} → ${(await activeDoc(page)).name}`);
  await page.keyboard.press(`${mod}+k`);
  await wait(page);
  await page.keyboard.type("zzqq");
  await wait(page, 200);
  const none = await page.locator(".pb-jumpbox__foot").innerText();
  check("No match says so", (await rows(page)).length === 0 && /Nothing matches “zzqq”/.test(none), none);
  await page.locator(".pb-jumpbox__in").fill("shortcuts");
  await wait(page, 200);
  await page.keyboard.press("Enter");
  await wait(page, 400);
  check("An action runs from the list", (await page.locator("#ks-title").count()) === 1 && /⌘K/.test(await page.locator(".pb-keys").innerText()));
  await page.keyboard.press("Escape");

  // Accessibility with it open
  await page.keyboard.press(`${mod}+k`);
  await wait(page);
  await page.addScriptTag({ path: AXE });
  // The dialog and the bar to WCAG 2.2; the page under it is checked by its own suites
  const axe = await page.evaluate(async () => (await window.axe.run({ include: [[".pb-jumpbox"], [".pb-top"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`));
  check("Jump to anything has no accessibility problems", axe.length === 0, axe.join(", "));
  const combo = await page.locator(".pb-jumpbox__in").evaluate((el) => ({ ctl: el.getAttribute("aria-controls"), act: el.getAttribute("aria-activedescendant"), ok: !!document.getElementById(el.getAttribute("aria-activedescendant")) }));
  check("Screen readers are told which result is chosen", combo.ctl === "pb-jump-list" && combo.ok, JSON.stringify(combo));
  await page.keyboard.press("Escape");

  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors", real.length === 0, real.join("; "));
  await ctx.close();
}
