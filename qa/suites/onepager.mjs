// One-pagers and the tracker: US Letter sheets edited as sections and printed to PDF, and a
// project's list of what is still to make. Runs on the made-up Content Studio file.
import path from "node:path";
import { createRequire } from "node:module";
import { FIXTURES, activeDoc, check, mod, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 400) => page.waitForTimeout(ms);
const sheet = (page) => page.frameLocator(".pb-sheets__frame");
const work = (page, name) => page.getByRole("group", { name: "Work on" }).getByRole("button", { name });
const field = (page, label) => page.locator(".pb-email__right label.pb-field", { hasText: label }).locator("input, textarea").first();

export default async function onepager(browser) {
  startSuite("One-pagers and tracker");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(page, 1200);

  let doc = await activeDoc(page);
  check("A Content Studio file's PDFs come in as one-pagers, and its tracker as the project's tracker", doc.sheets?.length === 1 && doc.tasks?.length === 2, `${doc.sheets?.length} sheets, ${doc.tasks?.length} tasks`);
  const types = doc.sheets[0].sections.map((s) => s.type).join(",");
  check("Sections come across in order, and a kind the builder doesn't know is left out", types === "hero,stats,table,zones,say,note,sources", types);

  await work(page, /^One-pagers\s*1$/).click();
  await wait(page, 900);
  const html = await sheet(page).locator("body").innerHTML();
  check("The sheet shows as it prints: logo, title band, big numbers, table, ranges and takeaway", /alt="Agenics Labs"/.test(html) && /<h1>A made-up sheet title<\/h1>/.test(html) && /<b>42%<\/b>/.test(html) && /<th scope="col">Thing<\/th>/.test(html) && />Pass<\/b>/.test(html) && /A made-up takeaway\./.test(html));
  check("A team note is never on the sheet", !html.includes("Private made-up note"));
  check("The footer has the contact line and the right address", /835 Highway 105, Palmer Lake, CO 80133/.test(html) && /support@agenics\.net/.test(html));
  const size = await sheet(page).locator(".sheet").evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
  const label = await page.locator(".pb-email__subject small").innerText();
  check("The sheet is US Letter and fits one page", size.w === 816 && size.h === 1056 && /1 page/.test(label), `${size.w} × ${size.h}, ${label}`);
  const review = await page.locator('section[aria-labelledby="sh-rev"]').innerText();
  check("Review shows the team note and nothing else for a finished sheet", /Team note: Private made-up note/.test(review) && !/brackets/.test(review), review.slice(0, 160));

  // Click a section on the page, change its words
  await sheet(page).locator("h1").click();
  await wait(page);
  await field(page, "Title").fill("A new made-up title");
  await wait(page, 500);
  check("Clicking a section on the sheet opens its words, and typing changes the sheet", (await sheet(page).locator("h1").innerText()) === "A new made-up title");
  await page.getByRole("button", { name: "← All sections" }).click();
  await page.locator(".pb-sheets__secs button", { hasText: "Big numbers" }).click();
  await wait(page);
  await field(page, "Numbers").fill("42% | of made-up things\n9 | new ones\n[x] | [fill in]");
  await wait(page, 600);
  doc = await activeDoc(page);
  const stats = doc.sheets[0].sections.find((s) => s.type === "stats").data.items;
  check("A list is typed one item per line, with | between its parts", stats.length === 3 && stats[1].n === "9" && stats[1].l === "new ones", JSON.stringify(stats));
  await page.getByRole("button", { name: "← All sections" }).click();
  await wait(page);
  const review2 = await page.locator('section[aria-labelledby="sh-rev"]').innerText();
  check("Words left in [brackets] are flagged", /Big numbers: Replace the words in \[brackets\]/.test(review2));
  await page.locator(".pb-email__subject").click();
  await wait(page, 300);
  await page.keyboard.press(`${mod}+z`);
  await wait(page, 700);
  const undone = (await activeDoc(page)).sheets[0].sections.find((s) => s.type === "stats").data.items;
  check("Undo puts the numbers back", undone.length === 2 && undone[1].n === "7", JSON.stringify(undone));

  // Add, move and remove a section; a second sheet
  await page.locator(".pb-email__blocks button", { hasText: "Steps" }).click();
  await wait(page);
  await page.getByRole("button", { name: "Move up" }).click();
  await wait(page);
  const order = (await activeDoc(page)).sheets[0].sections.map((s) => s.type).join(",");
  check("A section can be added and moved", order === "hero,stats,table,zones,say,note,steps,sources", order);
  await page.getByRole("button", { name: "Remove section" }).click();
  await wait(page);
  await page.locator(".pb-email__listhead button", { hasText: "New" }).click();
  await wait(page, 600);
  doc = await activeDoc(page);
  const fresh = await page.locator('section[aria-labelledby="sh-rev"]').innerText();
  check("A new one-pager starts with prompts, and Review asks for them to be replaced", doc.sheets.length === 2 && /Replace the words in \[brackets\]/.test(fresh), `${doc.sheets.length} sheets`);

  // Download PDF: the sheet alone goes to the printer
  await page.evaluate(() => {
    window.__printed = [];
    const make = document.createElement.bind(document);
    document.createElement = (tag, ...rest) => {
      const el = make(tag, ...rest);
      if (String(tag).toLowerCase() === "iframe") {
        el.addEventListener("load", () => {
          el.contentWindow.print = () => window.__printed.push({ title: el.contentDocument.title, marks: el.contentDocument.querySelectorAll("[data-uid]").length, h1: el.contentDocument.querySelector("h1")?.textContent });
        });
      }
      return el;
    };
  });
  await page.locator(".pb-email__pick", { hasText: "Made-up one-pager" }).click();
  await wait(page);
  await page.getByRole("button", { name: "Download PDF" }).click();
  await wait(page, 800);
  const printed = await page.evaluate(() => window.__printed);
  check("Download PDF prints the sheet alone, titled with its file name, with no editor marks", printed.length === 1 && printed[0].title === "made-up-one-pager" && printed[0].marks === 0 && printed[0].h1 === "A new made-up title", JSON.stringify(printed));

  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`));
  check("The one-pager screen and the sheet itself have no accessibility problems", axe.length === 0, axe.join(", "));

  // Tracker
  await work(page, /^Tracker\s*2$/).click();
  await wait(page, 600);
  const summary = await page.locator(".pb-tracker__head .pb-hint").innerText();
  check("The tracker counts what is done and what isn't", /2 items: 1 complete, 0 in progress, 1 not started/.test(summary), summary);
  check("An item says which email it belongs to", (await page.getByLabel("Item 1", { exact: true }).inputValue()) === "Made-up item (email 1)");
  await page.getByLabel("Status of item 1").selectOption("In progress");
  await page.getByRole("button", { name: "Add an item" }).click();
  await wait(page);
  await page.getByLabel("Item 3", { exact: true }).fill("A third made-up item");
  await wait(page, 500);
  doc = await activeDoc(page);
  check("Status can be changed and items added", doc.tasks.length === 3 && doc.tasks[0].status === "In progress" && doc.tasks[2].item === "A third made-up item");
  await page.getByRole("button", { name: "Remove item 3" }).click();
  await wait(page);
  await page.locator(".pb-tracker__head h2").click();
  await page.keyboard.press(`${mod}+z`);
  await wait(page);
  check("Removing an item can be undone", (await activeDoc(page)).tasks.length === 3);
  await page.addScriptTag({ path: AXE });
  const axe2 = await page.evaluate(async () => (await window.axe.run({ exclude: [[".pb-sheets__frame"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`));
  check("The tracker has no accessibility problems", axe2.length === 0, axe2.join(", "));

  // Saved, and counted on Home
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 600);
  const saved = await page.evaluate((k) => {
    const p = JSON.parse(localStorage.getItem(k)).state.pages.find((x) => x.name === "Dealer rep emails");
    return { sheets: p?.sheets?.length, tasks: p?.tasks?.length };
  }, "agenics-page-builder:v1");
  check("One-pagers and the tracker are still there after a reload", saved.sheets === 2 && saved.tasks === 3, JSON.stringify(saved));
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors on these screens", real.length === 0, real.join("; "));
  await ctx.close();
}
