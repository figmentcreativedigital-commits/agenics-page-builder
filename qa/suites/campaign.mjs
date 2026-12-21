// Campaign: the project's goal, audience, product, initiative and timeframe, set once. Every
// email button and social link follows it, one piece can differ or opt out, and the ledger
// lists every link that leaves the project. Runs on a made-up Content Studio file.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { FIXTURES, activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 400) => page.waitForTimeout(ms);
const work = (page, name) => page.getByRole("group", { name: "Work on" }).getByRole("button", { name }).click();
const field = (page, label) => page.locator("label.pb-field", { has: page.locator(".pb-field__label", { hasText: new RegExp(`^${label}`) }) }).locator("input, textarea, select").first();
const ledger = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".pb-camp__table tbody")].flatMap((b) => {
      const piece = b.querySelector(".pb-camp__group button")?.textContent ?? "";
      return [...b.querySelectorAll("tr:not(.pb-camp__group)")].map((r) => ({ piece, label: r.querySelector("td b")?.textContent ?? "", status: r.querySelector(".pb-camp__status")?.textContent ?? "", url: r.querySelector("code")?.textContent ?? "" }));
    }),
  );
const SET = { Goal: "education", Audience: "dental_prospect", Product: "mycheck", Initiative: "partner_marketing", Timeframe: "q1" };
const CODE = "utm_campaign=education_dental_prospect_mycheck_partner_marketing_q1";

export default async function campaign(browser) {
  startSuite("Campaign");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(page, 1200);

  // A graphic gets a link, with nothing set for tracking
  await work(page, /^Social/);
  await wait(page, 500);
  await field(page, "Where the post sends people").fill("https://www.agenics.com/dental-water");
  await wait(page, 400);
  const before = await page.locator(".pb-social__links code").allInnerTexts();
  const offer = await page.locator(".pb-camp__start button").allInnerTexts();
  check("Before a campaign, a link is plain and the panel offers the campaign first", before.length === 2 && before.every((u) => u === "https://www.agenics.com/dental-water") && offer.join(" | ") === "Set the campaign | Track this link", `${before.join(" ")}; ${offer.join(" | ")}`);
  await page.getByRole("button", { name: "Set the campaign" }).click();
  await wait(page, 600);

  // The record: a sentence with five blanks
  const blanks = await page.locator(".pb-camp__slot select").evaluateAll((els) => els.map((e) => `${e.getAttribute("aria-label")}=${e.value}`));
  const count0 = await page.locator(".pb-camp__count").innerText();
  const rows0 = await ledger(page);
  check("Campaign opens as a sentence with five blanks", blanks.join(",") === "Goal=,Audience=,Product=,Initiative=,Timeframe=", blanks.join(","));
  check(
    "The ledger lists every link in the project before anything is set, none tracked",
    rows0.some((r) => /Rep 0/.test(r.piece) && /Not tracked/.test(r.status)) && rows0.filter((r) => /LinkedIn post|Instagram post/.test(r.label)).length === 2 && /^0 of \d+ tracked, \d+ need attention$/.test(count0),
    `${count0}; ${rows0.map((r) => `${r.label}:${r.status}`).join(" | ").slice(0, 200)}`,
  );
  const elsewhere = rows0.filter((r) => /Another site/.test(r.status));
  check("A link the email tool fills in is listed and never tagged", elsewhere.length >= 1 && elsewhere.every((r) => !/utm_/.test(r.url)), elsewhere.map((r) => r.url).join(" | "));

  // A suggestion from the project fills a blank in one click
  const hints = await page.locator(".pb-camp__hint").allInnerTexts();
  await page.locator(".pb-camp__hint").last().click();
  await wait(page, 300);
  const time = await page.getByLabel("Timeframe").inputValue();
  check("The project suggests values, and one click takes one", hints.length >= 1 && /^q[1-4]$/.test(time), `${hints.join(" | ")} → ${time}`);
  await page.getByRole("button", { name: "Undo" }).first().click();
  await wait(page, 300);
  check("Undo takes a campaign change back", (await page.getByLabel("Timeframe").inputValue()) === "", await page.getByLabel("Timeframe").inputValue());

  // Finish the sentence: every link follows
  for (const [label, value] of Object.entries(SET).slice(0, 4)) await page.getByLabel(label).selectOption(value);
  await wait(page, 400);
  const part = (await ledger(page)).filter((r) => !/Another site/.test(r.status));
  const partCount = await page.locator(".pb-camp__count").innerText();
  const still = await page.locator(".pb-camp__sample").innerText();
  check("With one value still to choose, links are tagged but marked as needing it", part.every((r) => /Needs a value/.test(r.status) && /utm_campaign=education_dental_prospect_mycheck_partner_marketing(&|$)/.test(r.url)) && /^0 of \d+ tracked/.test(partCount) && /1 still to choose: timeframe/.test(still), `${partCount}; ${part[0]?.status}`);
  await page.getByLabel("Timeframe").selectOption(SET.Timeframe);
  await wait(page, 500);
  const rows1 = await ledger(page);
  const ours = rows1.filter((r) => !/Another site/.test(r.status));
  const count1 = await page.locator(".pb-camp__count").innerText();
  const sample = await page.locator(".pb-camp__sample code").innerText();
  check("With the five set, every agenics.com link in the project is tracked", ours.length >= 3 && ours.every((r) => /^Tracked/.test(r.status) && r.url.includes(CODE)) && new RegExp(`^${ours.length} of ${ours.length} tracked$`).test(count1), `${count1}; ${ours.map((r) => r.status).join(",")}`);
  check("The sentence shows the link an email button now carries", sample.includes(CODE) && /utm_medium=email/.test(sample), sample.slice(0, 140));
  const li = rows1.find((r) => r.label === "LinkedIn post");
  const ig = rows1.find((r) => r.label === "Instagram post");
  check("A graphic's link is listed once per channel", /utm_source=linkedin/.test(li?.url ?? "") && /utm_source=instagram/.test(ig?.url ?? ""), `${li?.url} ${ig?.url}`.slice(0, 160));
  const doc1 = await activeDoc(page);
  check("The values are saved once, on the project, not on each piece", doc1.campaign?.goal === "education" && doc1.campaign.timeframe === "q1" && doc1.graphics.every((g) => !g.tracking) && doc1.emails.every((e) => !e.tracking), JSON.stringify(doc1.campaign));

  // Copy one, copy all, download
  await page.locator(".pb-camp__copy").first().click();
  await wait(page, 200);
  const one = await page.evaluate(() => navigator.clipboard.readText());
  const said = await page.locator(".pb-camp__copy").first().innerText();
  await page.getByRole("button", { name: /^Copy all/ }).click();
  await wait(page, 200);
  const all = await page.evaluate(() => navigator.clipboard.readText());
  check("Copy gives the link to use and says so; Copy all gives a sheet", one === rows1[0].url && /Copied/.test(said) && all.split("\n")[0] === "Piece\tLink\tChannel\tStatus\tAddress\tLink to use" && all.split("\n").length === rows1.length + 1, `${said}; ${all.split("\n").length} lines`);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download \.csv/ }).click()]);
  const csv = readFileSync(await dl.path(), "utf8");
  check("The .csv has every link with its status", /^agenics-links-.*\.csv$/.test(dl.suggestedFilename()) && csv.startsWith("Piece,Link,Channel,Status,Address,Link to use") && csv.includes(CODE), dl.suggestedFilename());

  // The pieces: nothing to fill in
  await page.locator(".pb-camp__group button", { hasText: /graphic|Rep 0/ }).last().click();
  await wait(page, 600);
  const follows = await page.locator(".pb-camp__follows").innerText().catch(() => "");
  const shown = await page.locator(".pb-social__links code").allInnerTexts();
  check("A piece's name in the ledger opens it, and its panel says it follows the campaign", /Follows the campaign/.test(follows) && /Education/.test(follows) && shown.length === 2 && shown.every((u) => u.includes(CODE)), `${follows.replace(/\s+/g, " ")}; ${shown[0]?.slice(0, 90)}`);

  // One piece differs, then opts out
  await page.locator(".pb-camp__own summary").click();
  await field(page, "Timeframe").selectOption("q2");
  await wait(page, 400);
  const own = await page.locator(".pb-social__links code").allInnerTexts();
  const sameAs = await field(page, "Goal").evaluate((el) => el.options[0].textContent);
  check("A piece can differ in one value and keep the rest", own.every((u) => /utm_campaign=education_dental_prospect_mycheck_partner_marketing_q2/.test(u)) && sameAs === "Same as the campaign (Education)", `${sameAs}; ${own[0]?.slice(0, 120)}`);
  await work(page, /^Campaign/);
  await wait(page, 500);
  const rows2 = await ledger(page);
  check("The ledger marks a piece that has values of its own", rows2.filter((r) => /own values/.test(r.status)).length === 2 && rows2.find((r) => r.label === "LinkedIn post")?.url.includes("_q2"), rows2.map((r) => r.status).join(","));
  await work(page, /^Social/);
  await wait(page, 500);
  await page.getByRole("button", { name: "Leave this link out of tracking" }).click();
  await wait(page, 400);
  const out = await page.locator(".pb-social__links code").allInnerTexts();
  await work(page, /^Campaign/);
  await wait(page, 500);
  const rows3 = await ledger(page);
  const count3 = await page.locator(".pb-camp__count").innerText();
  check("A piece left out goes back to a plain link, and the ledger says tracking is off", out.every((u) => u === "https://www.agenics.com/dental-water") && rows3.filter((r) => /Tracking off/.test(r.status)).length === 2 && /^1 of 1 tracked, 2 left out on purpose$/.test(count3), `${count3}; ${rows3.map((r) => r.status).join(",")}`);
  await page.getByRole("group", { name: "Show links" }).getByRole("button", { name: /Needs attention/ }).click();
  await wait(page, 300);
  const none = await page.locator(".pb-camp__empty").innerText().catch(() => "");
  check("Needs attention is empty when nothing does, and says so", /Nothing needs attention/.test(none), none);
  await page.getByRole("button", { name: /Show all/ }).click();

  // An email button in the preview carries the tags without anything set on the email
  const mail = rows3.find((r) => /^Tracked/.test(r.status) && /Rep 0/.test(r.piece));
  await page.locator(".pb-camp__group button", { hasText: mail.piece.replace(/^Email/, "") }).first().click();
  await wait(page, 900);
  const hrefs = await page.frameLocator(".pb-email__frame").locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const panel = await page.locator(".pb-email__right").innerText();
  check("An email's button goes out with the campaign's tags, with nothing set on the email", hrefs.includes(mail.url) && /Follows the campaign/.test(panel) && /1 button carries the tags/.test(panel), `${hrefs.filter((h) => /utm_/.test(h ?? "")).length} tagged of ${hrefs.length}`);

  // On the button itself: what its link goes out as
  await page.frameLocator(".pb-email__frame").locator(`a[href="${mail.url}"]`).click();
  await wait(page, 500);
  const note = await page.locator(".pb-linknote").first().innerText();
  await page.locator(".pb-linknote .pb-linkbtn", { hasText: "Copy link" }).click();
  await wait(page, 200);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check("A button's panel shows the tracked link under its address, with a copy", /^\s*Tracked\. Goes out as:/.test(note) && note.includes(mail.url) && clip === mail.url, note.replace(/\s+/g, " ").slice(0, 120));
  const goes = page.locator(".pb-efield label.pb-field", { hasText: "Goes to" }).locator("input").first();
  await goes.fill("https://example.com/elsewhere");
  await wait(page, 300);
  const other = await page.locator(".pb-linknote").first().innerText();
  await goes.fill("{{DealerProductLink}}");
  await wait(page, 300);
  const tag = await page.locator(".pb-linknote").first().innerText();
  check("A link to another site, or one the email tool fills in, says it goes out as typed", /Only links to agenics\.com are tracked/.test(other) && /email tool fills this in/.test(tag), `${other} | ${tag}`);
  await goes.fill(mail.url.split("?")[0]);
  await wait(page, 300);

  // The list of emails folds to the one in hand
  const fold = page.locator(".pb-email__fold");
  const openAtFirst = (await fold.getAttribute("aria-expanded")) === "true" && (await page.locator(".pb-email__list").isVisible());
  await fold.click();
  await wait(page, 300);
  const now = await page.locator(".pb-email__nowname").innerText();
  const hiddenList = !(await page.locator(".pb-email__list").isVisible());
  const doc5 = await activeDoc(page);
  const idx = doc5.emails.findIndex((e) => now.startsWith(e.name));
  check("The email list folds to the email in hand and says where it is in the list", openAtFirst && hiddenList && (await fold.getAttribute("aria-expanded")) === "false" && idx >= 0 && now.includes(`${idx + 1} of ${doc5.emails.length}`), now.replace(/\s+/g, " "));
  const step = idx < doc5.emails.length - 1 ? "Next email" : "Previous email";
  await page.getByRole("button", { name: step }).click();
  await wait(page, 500);
  const moved2 = await page.locator(".pb-email__nowname b").innerText();
  check("Folded, the arrows step to the next email", moved2 === doc5.emails[idx + (step === "Next email" ? 1 : -1)].name, moved2);
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 700);
  await work(page, /^Email/);
  await wait(page, 500);
  check("The fold is remembered", (await page.locator(".pb-email__fold").getAttribute("aria-expanded")) === "false" && (await page.locator(".pb-email__now").count()) === 1);
  await page.locator(".pb-email__nowname").click();
  await wait(page, 300);
  check("The folded email's name opens the list again", await page.locator(".pb-email__list").isVisible());

  // The top bar: the parts of the project, reachable by key, with the page's tools only on Page
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press("Alt+2");
  await wait(page, 400);
  const nowOn = () => page.getByRole("group", { name: "Work on" }).locator('[aria-pressed="true"]').innerText();
  const onPage = (await nowOn()).trim() === "Page" && (await page.getByRole("toolbar", { name: "Page tools" }).count()) === 1;
  await page.keyboard.press("Alt+5");
  await wait(page, 400);
  const onSocial = /^Social/.test(await nowOn()) && (await page.getByRole("toolbar", { name: "Page tools" }).count()) === 0;
  check("⌥ and a number goes to a part of the project, and only Page shows the page tools", onPage && onSocial, `${onPage} ${onSocial}`);
  const bar = await page.evaluate(() => {
    const b = document.querySelector(".pb-top__main").getBoundingClientRect();
    const items = [...document.querySelectorAll(".pb-top__main > :not(.sr-only):not(.pb-spacer)")].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
    let hits = 0;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (items[i].right > items[j].left + 1 && items[j].right > items[i].left + 1) hits++;
    return { hits, out: items.filter((r) => r.right > b.right + 1).length, name: document.querySelector(".pb-brand")?.getAttribute("aria-label") };
  });
  check("With every part showing, nothing in the top bar overlaps, and it is named Agenics Studio", bar.hits === 0 && bar.out === 0 && /Agenics Studio/.test(bar.name), JSON.stringify(bar));

  // Accessibility, on the full ledger
  await work(page, /^Campaign/);
  await wait(page, 600);
  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`));
  check("The campaign screen has no accessibility problems", axe.length === 0, axe.join(", "));
  const small = await page.evaluate(() => [...document.querySelectorAll(".pb-camp button, .pb-camp select")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 24 || r.width < 24) && !e.classList.contains("pb-linkbtn"); }).map((e) => e.className || e.textContent));
  check("Every control on it is at least 24 px tall and wide", small.length === 0, small.join(", "));
  await page.keyboard.press("Tab");
  const moved = await page.evaluate(() => { const s = getComputedStyle(document.querySelector(".pb-camp__in")); return `${s.animationName} ${s.animationDuration}`; });
  check("The screen comes in with one short move", /pb-camp-in 0\.36s/.test(moved), moved);

  // Stays after a reload; an older project's own values stand in as its campaign
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 700);
  const kept = (await activeDoc(page)).campaign;
  check("The campaign is still there after a reload", kept?.goal === "education" && kept?.product === "mycheck", JSON.stringify(kept));
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors on the campaign screen", real.length === 0, real.join("; "));
  await ctx.close();

  // Reduced motion: the move becomes a fade
  const calm = await openBuilder(browser, { extra: { reducedMotion: "reduce" } });
  await work(calm.page, /^Campaign/);
  await wait(calm.page, 300);
  const fade = await calm.page.evaluate(() => getComputedStyle(document.querySelector(".pb-camp__in")).animationName);
  check("With reduced motion the screen fades in and nothing moves", fade === "pb-camp-fade", fade);
  // A page with tracked links: its Tracking panel edits the same campaign
  const blank = await calm.page.locator(".pb-camp__empty").innerText();
  check("A project with no links says where links come from", /No links yet/.test(blank) && /Email/.test(blank) && /Social/.test(blank), blank.slice(0, 80));
  await calm.page.getByRole("group", { name: "Work on" }).getByRole("button", { name: "Page", exact: true }).click();
  await wait(calm.page, 400);
  await calm.page.evaluate(() => document.activeElement?.blur?.());
  await calm.page.locator(".pb-trk button", { hasText: "Track links to this page" }).click();
  await wait(calm.page, 300);
  await calm.page.locator("#trk-goal").selectOption("awareness");
  await wait(calm.page, 300);
  const doc = await activeDoc(calm.page);
  await work(calm.page, /^Campaign/);
  await wait(calm.page, 400);
  const goal = await calm.page.getByLabel("Goal").inputValue();
  check("The page's Tracking panel and Campaign edit the same record", doc.campaign?.goal === "awareness" && doc.tracking?.goal === "" && goal === "awareness", `${JSON.stringify(doc.campaign)}; sentence ${goal}`);
  await calm.ctx.close();
}
