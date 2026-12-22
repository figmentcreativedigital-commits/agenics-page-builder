// Brand library: every Agenics icon, badge, illustration, logo and email banner, found by a
// word, shown in the tone for the ground it sits on, copied with a click. The same pictures
// feed the Page and Email pickers.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { check, openBuilder, selectBlock, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 350) => page.waitForTimeout(ms);
const mod = process.platform === "darwin" ? "Meta" : "Control";
const tiles = (page) => page.locator(".pb-brandlib__tile").evaluateAll((els) => els.map((e) => ({ label: e.querySelector("b").textContent, src: e.querySelector("img")?.getAttribute("src") ?? "", links: [...e.querySelectorAll(".pb-brandlib__meta a")].map((a) => a.getAttribute("download")) })));
const count = (page) => page.locator(".pb-brandlib .pb-home__count").innerText();
const TAGS = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] };

export default async function brand(browser) {
  startSuite("Brand library");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("group", { name: "Hub" }).getByRole("button", { name: "Brand library" }).click();
  await wait(page, 700);

  const all = await tiles(page);
  const heads = await page.locator(".pb-brandlib__h").allInnerTexts();
  check("The library opens from Home with everything in it, grouped", /^\d+ graphics of \d+, shown in navy for a white ground$/.test(await count(page)) && all.length >= 80 && ["Illustrations", "Badges", "Logos", "Email banners", "Backgrounds"].every((h) => heads.some((x) => x.startsWith(h))), `${await count(page)}; ${heads.map((h) => h.replace(/\s+/g, " ")).join(" | ")}`);

  // Every file the library names is really there
  const missing = await page.evaluate(async () => {
    const srcs = [...new Set([...document.querySelectorAll(".pb-brandlib__tile img, .pb-brandlib__meta a")].map((e) => e.getAttribute("src") || e.getAttribute("href")))];
    const bad = [];
    for (const s of srcs) if (!(await fetch(s, { method: "HEAD" })).ok) bad.push(s);
    return { n: srcs.length, bad };
  });
  check("Every picture and download in it exists", missing.n > 100 && missing.bad.length === 0, `${missing.n} files; missing: ${missing.bad.join(" ")}`);

  // Find by a word
  await page.locator(".pb-brandlib input[type=search]").fill("mail-in");
  await wait(page);
  const found = await tiles(page);
  check("A word finds graphics by name or tag, across kinds", found.length >= 2 && found.some((t) => /art\//.test(t.src)) && found.some((t) => /icons\//.test(t.src)) && new RegExp(`^${found.length} graphics for “mail-in”`).test(await count(page)), `${await count(page)}; ${found.map((t) => t.label).join(" | ")}`);
  await page.locator(".pb-brandlib input[type=search]").fill("zzqq");
  await wait(page);
  const ideas = await page.locator(".pb-brandlib .pb-camp__hint").allInnerTexts();
  await page.locator(".pb-brandlib .pb-camp__hint", { hasText: "water" }).click();
  await wait(page);
  check("No match offers words that work, and one click uses one", ideas.length >= 4 && (await tiles(page)).length > 3 && (await page.locator(".pb-brandlib input[type=search]").inputValue()) === "water", ideas.join(","));
  await page.locator(".pb-brandlib input[type=search]").fill("");

  // The ground picks the tone
  await page.getByRole("button", { name: "Show on navy" }).click();
  await wait(page);
  const onNavy = await tiles(page);
  const drop = onNavy.find((t) => t.label === "Droplet");
  const bg = await page.locator(".pb-brandlib__tile .pb-brandlib__art").first().evaluate((e) => getComputedStyle(e).backgroundColor);
  check("On navy, graphics show and download in white", /\/art\/white\/drop\.png$/.test(drop?.src ?? "") && drop.links.join() === "agenics-drop-white.png,agenics-drop-white.svg" && bg === "rgb(0, 66, 120)" && /shown in white for a navy ground/.test(await count(page)), `${drop?.src}; ${drop?.links}; ${bg}`);
  const logos = onNavy.filter((t) => / logo$/.test(t.label));
  check("Logos show in their white versions on navy", logos.length >= 5 && logos.every((t) => /reversed/.test(t.src)), logos.map((t) => t.src.split("/").pop()).join(" "));

  // Click to copy
  await page.getByRole("button", { name: "Copy Droplet" }).click();
  await wait(page, 600);
  const clip = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const b = await items[0].getType("image/png");
    return { types: items[0].types, size: b.size };
  });
  const tick = await page.locator(".pb-brandlib__done.is-on").count();
  const said = await page.locator('.pb-brandlib > [role="status"].sr-only').innerText();
  check("Clicking a graphic puts it on the clipboard as a picture and says so", clip.types.includes("image/png") && clip.size > 2000 && tick === 1 && said === "Droplet copied", `${clip.types} ${clip.size} bytes; "${said}"`);

  // Banners and backgrounds
  await page.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Email banners" }).click();
  await wait(page);
  const banners = await tiles(page);
  check("The email banners and footers are there to download", banners.length === 7 && banners.every((t) => /\/banners\//.test(t.src) && t.links.length === 1), banners.map((t) => t.label).join(" | "));
  await page.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Backgrounds" }).click();
  await wait(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download Ripples background, Slide/ }).click()]);
  const png = readFileSync(await dl.path());
  check("A background downloads at the size asked, in the ground picked", dl.suggestedFilename() === "agenics-background-ripples-navy-wide.png" && png.readUInt32BE(16) === 1920 && png.readUInt32BE(20) === 1080, `${dl.suggestedFilename()} ${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`);

  // Accessibility and a phone
  await page.getByRole("group", { name: "Kind" }).getByRole("button", { name: "All" }).click();
  await wait(page);
  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async (o) => (await window.axe.run(document, o)).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" ; ")}`), TAGS);
  check("The library has no accessibility problems", axe.length === 0, axe.join(", "));
  await page.setViewportSize({ width: 390, height: 800 });
  await wait(page);
  const phone = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, clear: document.querySelector(".pb-brandlib h1").getBoundingClientRect().top >= document.querySelector(".pb-home__top").getBoundingClientRect().bottom - 1 }));
  await page.getByRole("group", { name: "Hub" }).getByRole("button", { name: "Projects" }).click();
  await wait(page);
  const projects = await page.evaluate(() => document.querySelector(".pb-home__head h1").getBoundingClientRect().top >= document.querySelector(".pb-home__top").getBoundingClientRect().bottom - 1);
  check("On a phone nothing scrolls sideways and the bar no longer covers the heading", phone.over <= 0 && phone.clear && projects, JSON.stringify({ ...phone, projects }));
  await page.setViewportSize({ width: 1440, height: 900 });

  // From inside a project: ⌘K, and the pickers
  await page.locator(".pb-home__name", { hasText: "Example — ST108" }).first().click();
  await wait(page, 500);
  // The page's picture picker offers the same graphics, with a box to find one
  await selectBlock(page, 0);
  await page.locator(".pb-right").getByRole("button", { name: "Library" }).first().click();
  await wait(page, 500);
  await page.locator(".pb-lib-find input").fill("flask");
  await wait(page, 300);
  const picker = (await page.locator(".pb-lib-grid .pb-lib-item span").allInnerTexts()).filter((n) => /flask/i.test(n)).join(",");
  await page.keyboard.press("Escape");
  await wait(page, 300);
  check("The page's picture picker has the library's graphics and a box to find one", picker === "Lab flask,Lab flask, white", picker);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press(`${mod}+k`);
  await wait(page);
  await page.keyboard.type("brand");
  await wait(page, 200);
  await page.keyboard.press("Enter");
  await wait(page, 600);
  check("⌘K opens the library from inside a project", (await page.locator(".pb-brandlib").count()) === 1);
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors in the library", real.length === 0, real.join("; "));
  await ctx.close();
}
