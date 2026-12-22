// Rep hub: the page dealer reps open to get the one-pagers. It is built from the project's
// one-pagers; this checks the import, the three steps to go live, each resource's settings,
// the preview, the downloaded page, the PDF's file name and a second open of the same file.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { FIXTURES, activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 400) => page.waitForTimeout(ms);
const work = (page, name) => page.getByRole("group", { name: "Work on" }).getByRole("button", { name }).click();
const frame = (page) => page.frameLocator(".pb-hub__frame");
const cards = (page) => frame(page).locator("ul.grid li:not([hidden])").evaluateAll((els) => els.map((e) => ({ cat: e.dataset.cat, name: e.querySelector("h2").textContent, desc: e.querySelector(".bd p:not(.meta)")?.textContent ?? "", meta: e.querySelector(".meta")?.textContent ?? "", href: e.querySelector("a").getAttribute("href") })));
const TAGS = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] };

export default async function hub(browser) {
  startSuite("Rep hub");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-hub.json"));
  await wait(page, 1200);

  // What came in
  const doc = await activeDoc(page);
  const s0 = doc.sheets[0];
  check(
    "A Content Studio file brings each PDF's hub details and the hub's own words",
    doc.sheets.length === 3 && s0.hubCat === "Leave-behinds" && s0.hubDesc === "A made-up line for the card." && doc.emails.some((e) => e.id === s0.emailId && /^Rep 02/.test(e.name)) && doc.sheets[2].hub === false && doc.hub.title === "Made-up Rep Hub",
    JSON.stringify({ cat: s0.hubCat, hub: doc.hub }),
  );
  check("A folder address that still has a [placeholder] is left empty to set", doc.hub.base === "", doc.hub.base);

  await work(page, "Rep hub");
  await wait(page, 800);
  const first = await cards(page);
  const chips = await frame(page).locator(".chips button").allInnerTexts();
  check("The hub lists the one-pagers that are on it, each under its category", first.length === 2 && first[0].cat === "Leave-behinds" && first[1].cat === "Quick guides" && chips.join(",") === "All,Leave-behinds,Quick guides", `${first.map((c) => c.name).join(" | ")}; ${chips.join(",")}`);
  check("A card carries its line, who it is for and the email it goes with", first[0].desc === "A made-up line for the card." && /Pairs with Rep 02/.test(first[0].meta), `${first[0].desc}; ${first[0].meta}`);

  // Step 1: where the PDFs live
  const steps = () => page.locator(".pb-hub__steps li").evaluateAll((els) => els.map((e) => e.className.trim()));
  const status = () => page.locator(".pb-hub__right .pb-email__review").innerText();
  const before = `${(await steps()).join(",")} | ${await status()}`;
  await page.getByLabel("PDF folder address").fill("https://example.com/files/");
  await wait(page, 400);
  const after = `${(await steps()).join(",")} | ${await status()}`;
  check("Until the PDF folder is set the hub says so; setting it ticks the first step", /^is-now,,/.test(before) && /to fix/.test(before) && /^is-done,is-now,/.test(after) && !/to fix/.test(after), `${before} → ${after}`);

  // A resource's own settings
  await page.locator(".pb-hub__name", { hasText: "Made-up quick guide" }).click();
  await wait(page, 300);
  const warn = await page.locator(".pb-hub__more .pb-warn").innerText();
  const file = await page.locator(".pb-hub__file code").innerText();
  check("A resource shows what to check and the exact address its PDF must have", /no description/.test(warn) && file === "https://example.com/files/made-up-quick-guide.pdf", `${warn}; ${file}`);
  await page.getByLabel("Line on its card").fill("Pocket-size questions to ask.");
  await page.getByLabel("Category").selectOption("Infographics");
  await wait(page, 500);
  const edited = await cards(page);
  check("Changing a resource's line and category changes the page at once", edited[1].desc === "Pocket-size questions to ask." && edited[1].cat === "Infographics" && /^Ready$/.test((await status()).trim()), `${edited[1].cat}: ${edited[1].desc}; ${await status()}`);

  // On and off
  await page.getByRole("switch", { name: "Made-up internal sheet: on the hub" }).click();
  await wait(page, 500);
  const three = await cards(page);
  check("Switching a one-pager on adds it, with its own subhead as the line", three.length === 3 && three[2].desc === "A made-up subhead." && /3 of 3 on the hub/.test(await page.locator(".pb-hub__n").innerText()), three.map((c) => c.name).join(" | "));
  await page.getByRole("button", { name: "Undo" }).first().click();
  await wait(page, 500);
  check("Undo takes it off again", (await cards(page)).length === 2);

  // The preview: chips filter, a card opens its row, links stay put
  await frame(page).locator(".chips button", { hasText: "Leave-behinds" }).click();
  await wait(page, 200);
  const filtered = await cards(page);
  await frame(page).locator("ul.grid li:not([hidden]) a").first().click();
  await wait(page, 400);
  const opened = await page.locator('.pb-hub__name[aria-expanded="true"]').innerText();
  check("In the preview the category chips filter, and a card opens its row instead of leaving", filtered.length === 1 && filtered[0].cat === "Leave-behinds" && /Made-up one-pager/.test(opened) && filtered[0].href === "#", `${filtered.length}; ${opened.replace(/\s+/g, " ")}`);

  // The PDF saves under the name the hub links to
  await page.evaluate(() => {
    window.__printed = [];
    const make = document.createElement.bind(document);
    document.createElement = (tag, ...rest) => {
      const el = make(tag, ...rest);
      if (String(tag).toLowerCase() === "iframe") el.addEventListener("load", () => { el.contentWindow.print = () => window.__printed.push(el.contentDocument.title); }, { capture: true });
      return el;
    };
  });
  await page.getByRole("button", { name: "Save its PDF" }).click();
  await wait(page, 900);
  const printed = await page.evaluate(() => window.__printed);
  const toast = await page.locator(".pb-toast").innerText();
  check("Save its PDF prints the one-pager titled with the hub's file name", printed.join() === "made-up-one-pager" && /made-up-one-pager\.pdf/.test(toast) && /PDF saved this visit/.test(await page.locator('.pb-hub__name[aria-expanded="true"]').innerText()), `${printed.join()}; ${toast.slice(0, 90)}`);
  await page.getByRole("button", { name: /Copy the 2 file names/ }).click();
  await wait(page, 200);
  const names = await page.evaluate(() => navigator.clipboard.readText());
  check("Copy the file names gives the upload list", names === "made-up-one-pager.pdf\nmade-up-quick-guide.pdf", names.replace(/\n/g, " | "));

  // The downloaded page stands alone
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download hub page" }).click()]);
  const html = readFileSync(await dl.path(), "utf8");
  const outside = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith("https://example.com/files/"));
  check(
    "The downloaded hub is one file: logo inside, real links to each PDF, nothing fetched from elsewhere",
    dl.suggestedFilename() === "agenics-rep-hub.html" && html.includes('src="data:image/svg+xml') && html.includes('href="https://example.com/files/made-up-one-pager.pdf"') && html.includes("Made-up Rep Hub") && outside.length === 0 && !/\[upload\]|localhost/.test(html),
    `${dl.suggestedFilename()}; outside: ${outside.join(" ")}`,
  );
  const shot = await ctx.newPage();
  const tmp = path.join(os.tmpdir(), `hub-${Date.now()}.html`);
  writeFileSync(tmp, html);
  await shot.goto(`file://${tmp}`);
  await shot.addScriptTag({ path: AXE });
  const pageAxe = await shot.evaluate(async (o) => (await window.axe.run(document, o)).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`), TAGS);
  await shot.setViewportSize({ width: 390, height: 800 });
  const over = await shot.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check("The hub page itself has no accessibility problems and fits a phone", pageAxe.length === 0 && over <= 0, `${pageAxe.join(", ")}; overflow ${over}`);
  await shot.close();

  // The screen
  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async (o) => (await window.axe.run({ include: [[".pb-hub"], [".pb-top"]] }, o)).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`), TAGS);
  check("The Rep hub screen has no accessibility problems", axe.length === 0, axe.join(", "));
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: "Page", exact: true }).click();
  await page.keyboard.press("Alt+7");
  await wait(page, 400);
  check("⌥7 goes to the Rep hub", (await page.locator(".pb-hub").count()) === 1);
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 600);
  const kept = await activeDoc(page);
  check("The hub's settings are still there after a reload", kept.hub.base === "https://example.com/files/" && kept.sheets[1].hubCat === "Infographics", JSON.stringify(kept.hub));
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors on the Rep hub screen", real.length === 0, real.join("; "));
  await ctx.close();

  // A project brought in before the hub existed: the same file, opened again, fills the hub in and adds nothing
  const old = await openBuilder(browser, { home: true });
  await old.page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(old.page, 1200);
  const plain = await activeDoc(old.page);
  await old.page.locator("button.pb-brand").click();
  await wait(old.page, 500);
  await old.page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-hub.json"));
  await wait(old.page, 1200);
  const filled = await activeDoc(old.page);
  const said = await old.page.locator(".pb-toast").innerText();
  const copies = await old.page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.pages.filter((p) => p.name === "Dealer rep emails").length, "agenics-page-builder:v1");
  check(
    "Opening the file again on an older project fills in its hub details and adds nothing",
    plain.sheets[0].hubCat === undefined && filled.id === plain.id && copies === 1 && filled.sheets.length === plain.sheets.length && filled.sheets[0].hubCat === "Leave-behinds" && filled.emails.some((e) => e.id === filled.sheets[0].emailId) && filled.hub?.title === "Made-up Rep Hub" && /rep hub details were filled in for 1 one-pager/.test(said) && (await old.page.locator(".pb-hub").count()) === 1,
    `${copies} copies; ${said.slice(0, 120)}`,
  );
  await old.ctx.close();
}
