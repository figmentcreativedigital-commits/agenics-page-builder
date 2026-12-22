// The tours: Home and the inside of a project each offer theirs once, Walk me through lists them all
// with what is done and where one was left, and the page tour still has every target.
import { createRequire } from "node:module";
import path from "node:path";
import { BASE, FIXTURES, TOUR_KEY, check, openBuilder, openPanel, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TAGS = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] };

/** The narrator's key for a passage (cyrb53, base 36), as lib/speech-text makes it. */
function speechKey(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** The card now showing (never one still finding its target), or null once the tour has closed. */
async function card(page, not = "") {
  for (let n = 0; n < 40; n++) {
    if (!(await page.locator(".pb-tour").count())) return null;
    const shown = page.locator(".pb-tour__card:not(.is-pending) h3");
    const title = (await shown.count()) ? await shown.innerText() : "";
    if (title && title !== not) {
      await page.waitForTimeout(380); // the ring and the card settle
      return title;
    }
    await page.waitForTimeout(100);
  }
  return null;
}

/** Take a tour to its end with Next and the arrow key in turn. Reports each card, and any that is off screen or over its target. */
async function walk(page, { stopAt = null } = {}) {
  const { width, height } = page.viewportSize();
  const titles = [];
  const problems = [];
  let more = "";
  let prev = "";
  for (let n = 0; n < 40; n++) {
    const title = await card(page, prev);
    if (!title) break;
    titles.push(title);
    prev = title;
    const c = await page.locator(".pb-tour__card").boundingBox();
    const ring = (await page.locator(".pb-tour__ring").count()) ? await page.locator(".pb-tour__ring").boundingBox() : null;
    if (!(c.x >= 0 && c.y >= 0 && c.x + c.width <= width && c.y + c.height <= height)) problems.push(`“${title}” card is off screen`);
    // A card may sit over a target that fills most of the screen (the page itself); never over a small one
    const small = ring && ring.width * ring.height < 0.4 * width * height;
    if (small && !(c.x >= ring.x + ring.width || c.x + c.width <= ring.x || c.y >= ring.y + ring.height || c.y + c.height <= ring.y)) problems.push(`“${title}” card covers its target`);
    if (stopAt && title === stopAt) return { titles, problems, more };
    const btn = page.locator(".pb-tour__acts .pb-btn--primary");
    if ((await btn.innerText()) === "Finish") {
      more = (await page.locator(".pb-tour__more").count()) ? await page.locator(".pb-tour__more").innerText() : "";
      return { titles, problems, more, atEnd: true };
    }
    if (n % 2) await page.keyboard.press("ArrowRight");
    else await btn.click();
  }
  return { titles, problems, more };
}
const finish = (page) => page.locator(".pb-tour__acts .pb-btn--primary").click().then(() => page.waitForTimeout(350));
const menu = async (page) => {
  await page.locator("[data-tour=guide] > button").click();
  await page.waitForTimeout(250);
  return page.locator(".pb-guide__list");
};

export default async function tour(browser) {
  startSuite("Tours");

  /* ---------- Home: welcomes someone new ---------- */
  const { ctx, page, errors } = await openBuilder(browser, { tour: true, home: true, width: 1466, height: 900 });
  const first = await card(page);
  check("Home welcomes a first visit with its tour", first === "Welcome to Agenics Studio", first ?? "no tour");
  if (!first) return ctx.close();

  const head = await page.evaluate(() => ({
    h1: document.querySelector(".pb-home__head h1")?.textContent,
    makes: [...document.querySelectorAll(".pb-home__makes button")].map((b) => `${b.querySelector("b").textContent.trim()}: ${b.querySelector("small").textContent}`),
    built: [...document.querySelectorAll(".pb-home__builtin b")].map((b) => b.textContent),
    dot: document.querySelector("[data-tour=guide] > button").classList.contains("is-new"),
  }));
  check(
    "Home says what the Studio makes and what comes with it, readable at a glance",
    head.h1 === "What are we making?" && head.makes.length === 5 && /^Emails 0: /.test(head.makes[2]) && head.built.length === 4 && head.dot,
    `${head.h1}; ${head.makes.map((m) => m.split(":")[0]).join(", ")}; ${head.built.join(" ")}`,
  );

  const home = await walk(page);
  check("Every Home card shows, on screen and clear of what it points at", home.atEnd && home.titles.length >= 9 && home.titles.length <= 12 && !home.problems.length && new Set(home.titles).size === home.titles.length, home.problems[0] ?? `${home.titles.length} cards: ${home.titles.join(" | ")}`);
  await finish(page);
  const m1 = await menu(page);
  const m1text = (await m1.innerText()).replace(/\s+/g, " ");
  const rows = await m1.locator(".pb-guide__row").evaluateAll((els) => els.map((e) => `${e.querySelector("b").textContent} [${e.querySelector("em").textContent.trim()}]`));
  check("Walk me through lists the three tours, with the one just taken marked done", /1 of 3 done/.test(m1text) && rows.join(" ") === "Tour of Home [Done] Inside a project [1 min] The page tools [2 min]" && !(await page.locator("[data-tour=guide] > button.is-new").count()), `${rows.join(" ")}; ${m1text.slice(0, 40)}`);
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForSelector(".pb-home__head");
  await page.waitForTimeout(700);
  check("It doesn't open again on the next visit", (await page.locator(".pb-tour").count()) === 0);

  // The link under the headline starts it; leaving part-way is remembered and picked up
  await page.getByRole("button", { name: /New here\? Take the 1-minute tour/ }).click();
  const again = await walk(page, { stopAt: "A project" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  const toast = await page.locator(".pb-toast").innerText().catch(() => "");
  const m2 = await menu(page);
  const resume = await m2.locator(".pb-guide__row--resume").innerText().catch(() => "");
  await m2.locator(".pb-guide__row--resume").click();
  const back = await card(page);
  check("Left part-way, the menu offers to pick it up at the same card", again.titles.at(-1) === "A project" && /paused/i.test(toast) && /Pick up: Tour of Home/.test(resume) && back === "A project", `${toast} | ${resume.replace(/\s+/g, " ")} | resumed at “${back}”`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // The cards under the headline are the filter
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Web pages" }).click();
  const shown = await page.evaluate(() => ({ pressed: document.querySelector(".pb-home__makes [aria-pressed=true] b").textContent.trim(), h2: document.querySelector(".pb-home__bar h2").textContent, cards: document.querySelectorAll(".pb-home__card").length }));
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "All projects" }).click();
  check("What it makes is also the filter", /^Web pages \d/.test(shown.pressed) && shown.h2 === "Web pages" && shown.cards > 0, JSON.stringify(shown));

  await page.addScriptTag({ path: AXE });
  await menu(page);
  const axeHome = await page.evaluate(async (o) => (await window.axe.run(document, o)).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`), TAGS);
  await page.keyboard.press("Escape");
  check("Home and the Walk me through menu have no accessibility problems", axeHome.length === 0, axeHome.join(", "));

  /* ---------- Inside a project ---------- */
  await page.locator(".pb-home__card .pb-home__name").first().click();
  const inside = await card(page);
  const startedOn = await page.locator(".pb-worksw [aria-pressed=true]").innerText();
  const studio = await walk(page);
  const parts = ["Campaign", "Page", "Email"];
  check(
    "The first project opened offers the tour of a project, and it skips the parts this project doesn't have",
    inside === "Inside a project" && studio.atEnd && parts.every((x) => studio.titles.includes(x)) && !studio.titles.some((x) => ["One-pagers", "Social", "Tracker", "Rep hub"].includes(x)) && studio.titles.includes("Jump to anything") && !studio.problems.length,
    studio.problems[0] ?? studio.titles.join(" | "),
  );
  check("Its last card offers the page tools tour", studio.more === "Tour the page tools", studio.more);
  await page.locator(".pb-tour__more").click();
  const pageFirst = await card(page);
  const endedOn = await page.locator(".pb-worksw [aria-pressed=true]").innerText();
  check("Taking it starts the page tour, back on the tab the walk began on", pageFirst === "The page tools" && /Page/.test(endedOn) && /Page/.test(startedOn), `“${pageFirst}”, started on ${startedOn.trim()}, on ${endedOn.trim()}`);

  /* ---------- The page tools ---------- */
  // Read aloud: off at first, one click turns it on, and the choice is kept
  const firstText = `${await page.locator(".pb-tour__card h3").innerText()}. ${await page.locator(".pb-tour__body").innerText()}`;
  const sound = page.locator(".pb-tour__sound");
  const offAtFirst = (await sound.getAttribute("aria-pressed")) === "false";
  await sound.click();
  const on = (await sound.getAttribute("aria-pressed")) === "true";
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("agenics-page-builder:read-aloud") ?? "{}"));
  await sound.click();
  check("Read aloud is off until asked for, turns on with the speaker, and is remembered", offAtFirst && on && kept.on === true && (await sound.getAttribute("aria-pressed")) === "false", JSON.stringify(kept));

  // The narrator: only tour cards can be voiced, and without the key the browser's voice reads
  const status = await fetch(`${BASE}/api/voice/status`).then((r) => r.json());
  const voiced = await fetch(`${BASE}/api/voice/${speechKey(firstText.replace(/\s+/g, " ").trim())}?v=Charon`);
  const homeCard = await fetch(`${BASE}/api/voice/${speechKey(`A project. Click a card to open it. The tags show the product line and what's inside. Click a count, like 3 emails, to go straight to those. The three dots at the corner duplicate or delete the project.`)}?v=Charon`);
  const other = await fetch(`${BASE}/api/voice/abc123?v=Charon`);
  check(
    "The narrator voices the cards of every tour and nothing else, with Charon as the voice, and stays off without its key",
    status.default === "Charon" && status.enabled === false && voiced.status === 503 && homeCard.status === 503 && other.status === 404,
    `status ${JSON.stringify(status)}, a page card ${voiced.status}, a Home card ${homeCard.status}, anything else ${other.status}`,
  );

  const tools = await walk(page);
  check("Every page tools card shows, on screen and clear of its target", tools.atEnd && tools.titles.length >= 15 && !tools.problems.length, tools.problems[0] ?? `${tools.titles.length} cards`);
  check(
    "It is 18 cards or fewer and covers the text bar, the View menu and Help",
    tools.titles.length <= 18 && tools.titles.includes("The bar above the page") && tools.titles.includes("Zoom, guides and focus") && tools.titles.includes("Help") && tools.titles.length === new Set(tools.titles).size,
    `${tools.titles.length} cards`,
  );
  await finish(page);
  const seen = await page.evaluate((k) => [k, `${k}:home`, `${k}:studio`].map((x) => localStorage.getItem(x)).join(","), TOUR_KEY);
  const m3 = await menu(page);
  const m3text = (await m3.innerText()).replace(/\s+/g, " ");
  check("Finish closes it, all three are remembered, and the menu also holds the shortcuts and the spec sheet", (await page.locator(".pb-tour").count()) === 0 && seen === "seen,seen,seen" && /3 of 3 done/.test(m3text) && /Keyboard shortcuts/.test(m3text) && /Spec sheet/.test(m3text), `${seen}; ${m3text.slice(0, 50)}`);
  await page.keyboard.press("Escape");

  await page.reload();
  await page.waitForSelector(".pb-top");
  await page.waitForTimeout(800);
  check("Nothing opens again after a reload", (await page.locator(".pb-tour").count()) === 0);

  await page.locator("[data-tour=tour]").click();
  const restarted = (await card(page)) === "The page tools";
  await page.locator(".pb-tour__acts .pb-btn--primary").click();
  await page.waitForTimeout(600);
  await page.locator(".pb-tour__chapter").click();
  await page.locator(".pb-tour__menu button", { hasText: "Check and share" }).click();
  await page.waitForTimeout(600);
  const jumped = await page.locator(".pb-tour__card h3").innerText();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("The Tour button starts it again, the chapter menu jumps, Escape closes", restarted && /Desktop|tablet|phone/i.test(jumped) && (await page.locator(".pb-tour").count()) === 0, `jumped to “${jumped}”`);

  // On an empty page the steps about blocks are skipped
  await openPanel(page, "Pages");
  await page.getByRole("button", { name: /New page/ }).first().click();
  await page.locator(".pb-dialog .pb-gcard", { hasText: "Blank" }).first().click();
  await page.waitForTimeout(400);
  for (let i = 0; i < 4 && (await page.locator(".pb-frame").count()); i++) {
    const f = page.locator(".pb-frame").first();
    await f.hover();
    await f.locator(".pb-frame__bar button[aria-label='Delete block']").click();
    await page.waitForTimeout(200);
  }
  const frames = await page.locator(".pb-frame").count();
  await page.locator("[data-tour=tour]").click();
  const blank = await walk(page);
  await finish(page);
  const skipped = frames > 0 || !blank.titles.some((x) => /blocks|toolbar|Settings for/i.test(x));
  check("On an empty page the block steps are skipped", skipped, frames > 0 ? "(no blank page to try)" : `${blank.titles.length} cards`);

  // From inside a project, the Home tour goes Home first
  const m4 = await menu(page);
  await m4.locator(".pb-guide__row", { hasText: "Tour of Home" }).click();
  const went = await card(page);
  check("A tour for another place takes you there", went === "Welcome to Agenics Studio" && (await page.locator(".pb-home__head").count()) === 1, went ?? "");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  /* ---------- A project with every part, and a phone ---------- */
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-hub.json"));
  await page.waitForTimeout(2500);
  const m5 = await menu(page);
  await m5.locator(".pb-guide__row", { hasText: "Inside a project" }).click();
  const full = await walk(page);
  await finish(page);
  check("In a project that has them, the walk covers one-pagers, social, the tracker and the rep hub", ["One-pagers", "Social", "Tracker", "Rep hub"].every((x) => full.titles.includes(x)) && !full.problems.length && full.titles.length <= 16, full.problems[0] ?? `${full.titles.length} cards`);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator(".pb-top--work .pb-brand").click();
  await page.waitForTimeout(500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const m6 = await menu(page);
  const fits = await m6.evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
  await m6.locator(".pb-guide__row", { hasText: "Tour of Home" }).click();
  const phone = await walk(page);
  await finish(page);
  check("On a phone Home doesn't scroll sideways, the menu fits, and every card of its tour stays on screen", over <= 0 && fits && phone.atEnd && phone.titles.length >= 7 && !phone.problems.filter((x) => /off screen/.test(x)).length, `${over}px over, menu fits ${fits}, ${phone.titles.length} cards, ${phone.problems.filter((x) => /off screen/.test(x))[0] ?? ""}`);

  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors during the tours", !real.length, real[0] ?? "");
  await ctx.close();
}
