// The post list (M17): a blog index in one block. Made-up posts throughout.
// Editing in the Studio, the same block as visitors get it, and the exported code on a bare page
// with and without scripts.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { FIXTURES, OUT, activeDoc, check, openBuilder, openPageNamed, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TAGS = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] };
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const axe = async (page) => {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async (o) => (await window.axe.run(document.querySelector("[data-agb]") ?? document, o)).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`), TAGS);
};
/** What a reader sees of the list right now. */
const seen = (page) =>
  page.evaluate(() => {
    const cards = [...document.querySelectorAll("[data-agb-card]")].filter((c) => !c.hidden);
    return {
      count: document.querySelector("[data-agb-count]").textContent,
      titles: cards.map((c) => c.querySelector("h3").textContent),
      featured: document.querySelector("[data-agb-featured]") ? !document.querySelector("[data-agb-featured]").hidden : null,
      more: !document.querySelector("[data-agb-foot]").hidden && !document.querySelector("[data-agb-more]").hidden,
      empty: !document.querySelector("[data-agb-empty]").hidden,
      on: [...document.querySelectorAll('[data-agb-chip][aria-current="true"]')].map((a) => a.textContent).join(", "),
    };
  });
const nums = (titles) => titles.map((t) => +t.match(/post (\d+)/)[1]);

export default async function blog(browser) {
  startSuite("Post list (blog index)");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "blog-index.page.json"));
  await page.waitForSelector(".agb--edit");
  await wait(page, 600);

  // In the Studio
  const lib = await page.evaluate(() => [...document.querySelectorAll("#pb-panel *")].some((e) => e.children.length === 0 && e.textContent.trim() === "Post list"));
  const review = (await page.locator("[data-tour=review]").innerText()).replace(/\s+/g, " ");
  const edit = await page.evaluate(() => ({
    featured: document.querySelector(".agb--edit .agb-feat .agb-feat__title").textContent,
    cards: document.querySelectorAll(".agb--edit .agb-grid .agb-card").length,
    chips: [...document.querySelectorAll(".agb--edit .agb-chip")].map((c) => c.textContent).join(" | "),
  }));
  check("The block is in the library and a blog index opens with nothing to fix and no tips", lib && /Ready/.test(review), `in library ${lib}; Review says “${review}”`);
  check(
    "While editing, the first post is the featured one and the filters build themselves from the posts",
    /post 01/.test(edit.featured) && edit.cards === 11 && edit.chips === "Everyone | Clinics | Workshops | All topics | Rules | How-to | Product news",
    `${edit.featured}; ${edit.cards} cards; ${edit.chips}`,
  );
  const title = page.locator(".agb--edit .agb-grid .agb-card").first().locator(".agb-card__title");
  await title.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" (edited)");
  await page.locator(".agb--edit .agb-grid .agb-card").nth(1).locator(".agb-tag").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Field notes");
  await page.locator(".agb-h2").click();
  await wait(page, 400);
  const doc = await activeDoc(page);
  const posts = doc.modules.find((m) => m.type === "posts").data.posts;
  const chips2 = await page.locator(".agb--edit .agb-chip").allInnerTexts();
  check("A title types in place, and a new topic becomes a filter at once", /\(edited\)$/.test(posts[1].title) && posts[2].topic === "Field notes" && chips2.includes("Field notes"), `${posts[1].title}; ${chips2.join(" | ")}`);
  // Put the topic back, so the filters below count what the fixture says
  await page.locator(".agb--edit .agb-grid .agb-card").nth(1).locator(".agb-tag").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Rules");
  await page.locator(".agb-h2").click();
  await wait(page, 300);

  // As visitors get it
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press("p");
  await page.waitForSelector(".agb--live");
  await wait(page, 400);
  const start = await seen(page);
  const order = nums(start.titles);
  check(
    "Out of editing, the featured post leads and the rest come newest first, nine at a time",
    start.featured === true && start.count === "12 articles" && order.length === 9 && !order.includes(1) && order.every((n, i) => i === 0 || n < order[i - 1]) && start.more,
    `${start.count}; ${order.join(",")}; more ${start.more}`,
  );
  await page.locator('[data-agb-chip=topic][data-value="rules"]').click();
  await wait(page, 200);
  const rules = await seen(page);
  check("A topic filter shows only that topic, drops the featured slot and puts its post back in the list", rules.count === "5 articles" && nums(rules.titles).join(",") === "12,10,6,3,1" && rules.featured === false && rules.on === "Everyone, Rules", `${rules.count}; ${nums(rules.titles).join(",")}; ${rules.on}`);
  await page.locator('[data-agb-chip=audience][data-value="workshops"]').click();
  await wait(page, 200);
  const both = await seen(page);
  check("Audience narrows it further, and a post for both audiences counts for each", nums(both.titles).join(",") === "10,3" && both.count === "2 articles", `${both.count}; ${nums(both.titles).join(",")}`);
  await page.locator('[data-agb-chip=topic][data-value=""]').click();
  await wait(page, 200);
  const shops = await seen(page);
  await page.locator('[data-agb-chip=audience][data-value=""]').click();
  await page.locator("[data-agb-q]").fill("pumps ana");
  await wait(page, 400);
  const found = await seen(page);
  check("Search matches every word, in titles and authors", nums(shops.titles).join(",") === "10,7,5,3" && nums(found.titles).join(",") === "10,4", `workshops ${nums(shops.titles).join(",")}; “pumps ana” ${nums(found.titles).join(",")}`);
  await page.locator("[data-agb-q]").fill("nothing-like-this");
  await wait(page, 400);
  const none = await seen(page);
  await page.locator("[data-agb-clear]").click();
  await wait(page, 200);
  const cleared = await seen(page);
  check("No match says so and offers to clear, which brings everything back", none.empty && none.count === "0 articles" && cleared.titles.length === 9 && cleared.featured === true && (await page.locator("[data-agb-q]").inputValue()) === "", `${none.count}; then ${cleared.titles.length} cards`);
  await page.locator("[data-agb-more]").click();
  await wait(page, 200);
  const all = await seen(page);
  const focus = await page.evaluate(() => document.activeElement?.textContent ?? "");
  check("Load more shows the rest and puts the keyboard on the first new post", all.titles.length === 11 && !all.more && /post 03/.test(focus), `${all.titles.length} cards; focus on “${focus}”`);
  const previewAxe = await axe(page);
  check("The list has no accessibility problems", previewAxe.length === 0, previewAxe.join(", "));
  const liveTitles = await page.evaluate(() => [...document.querySelectorAll("[data-agb-card] h3")].map((h) => h.textContent));
  await page.keyboard.press("p");
  await wait(page, 400);

  // The code that goes to the website
  const download = async (label) => {
    await page.locator("[data-tour=export] > button").click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: new RegExp(label) }).click()]);
    return readFileSync(await dl.path());
  };
  const code = (await download("Post list code")).toString("utf8");
  const ld = JSON.parse(code.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const codeTitles = [...code.matchAll(/data-agb-card[^>]*>[\s\S]*?<h3 class="agb-card__title"><a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => m[2]);
  check(
    "Export gives one paste with every post in the HTML, dates as time tags, and schema for the blog",
    codeTitles.length === 12 && (code.match(/<time datetime="2026-\d\d-\d\d">/g) ?? []).length === 13 && (code.match(/<h2/g) ?? []).length === 1 && !/undefined|\[object/.test(code) && ld["@type"] === "Blog" && ld.blogPost.length === 12 && ld.blogPost[0].author.name && /made-up-blog$/.test(ld.url),
    `${codeTitles.length} posts, ${(code.match(/<time /g) ?? []).length} time tags, schema ${ld["@type"]} with ${ld.blogPost?.length}`,
  );
  check("The code lists the posts exactly as the Studio shows them", JSON.stringify(codeTitles) === JSON.stringify(liveTitles), `${codeTitles.slice(0, 3).join(" / ")} vs ${liveTitles.slice(0, 3).join(" / ")}`);
  const zip = await JSZip.loadAsync(await download("Handoff package"));
  const brief = await zip.file("brief.md").async("string");
  check("The handoff package carries the code, and the brief names the block and how to place it", !!zip.file("post-list.html") && /M17 Post list/.test(brief) && /One Code block/.test(brief) && /Made-up post 07/.test(brief), Object.keys(zip.files).join(", ").slice(0, 120));
  await openPageNamed(page, "Example — Dental Water");
  await page.locator("[data-tour=export] > button").click();
  const offered = await page.getByRole("menuitem", { name: /Post list code/ }).count();
  await page.keyboard.press("Escape");
  check("A page without a post list isn't offered the code", offered === 0);

  // On a bare page, the way a code block runs it
  mkdirSync(OUT, { recursive: true });
  const bare = path.join(OUT, "blog-bare.html");
  writeFileSync(bare, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Made-up</title><style>body{margin:0;font-family:Georgia,serif}main{max-width:1200px;margin:0 auto;padding:32px 20px}</style></head><body><main><h1>Made-up blog</h1>${code}</main></body></html>`);
  const site = await ctx.newPage();
  const siteErrors = [];
  site.on("pageerror", (e) => siteErrors.push(e.message));
  await site.goto(`file://${bare}?topic=how-to&audience=clinics`);
  await wait(site, 400);
  const linked = await seen(site);
  await site.locator('[data-agb-chip=topic][data-value="product-news"]').click();
  await wait(site, 200);
  const after = site.url().split("?")[1];
  await site.locator("[data-agb-clear]").count();
  await site.locator('[data-agb-chip=topic][data-value=""]').click();
  await site.locator('[data-agb-chip=audience][data-value=""]').click();
  await wait(site, 200);
  check("On a website, a filtered address opens filtered, and filtering rewrites the address", nums(linked.titles).join(",") === "11,9,5,2" && linked.on === "Clinics, How-to" && after === "topic=product-news&audience=clinics" && !site.url().includes("?"), `${nums(linked.titles).join(",")}; ${linked.on}; then ?${after}; then ${site.url().split("/").pop()}`);
  const siteAxe = await axe(site);
  await site.setViewportSize({ width: 390, height: 800 });
  await wait(site, 300);
  const phone = await site.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, cols: getComputedStyle(document.querySelector(".agb-grid")).gridTemplateColumns.split(" ").length, chip: Math.round(document.querySelector(".agb-chip").getBoundingClientRect().height) }));
  check("There it has no accessibility problems, and on a phone it is one column with nothing sideways", siteAxe.length === 0 && phone.over <= 0 && phone.cols === 1 && phone.chip >= 44 && !siteErrors.length, `${siteAxe.join(", ")} ${JSON.stringify(phone)} ${siteErrors[0] ?? ""}`);
  await site.close();

  // With scripts off (many AI crawlers): everything is still there to read
  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const pp = await plain.newPage();
  await pp.goto(`file://${bare}`);
  const text = await pp.locator("[data-agb]").innerText();
  const visible = await pp.locator("[data-agb-card]:visible").count();
  check("With scripts off every post can still be read, each once", visible === 11 && [...Array(12)].every((_, i) => text.includes(`Made-up post ${String(i + 1).padStart(2, "0")}`)) && (await pp.locator("[data-agb-more]:visible").count()) === 0, `${visible} cards plus the featured post`);
  await plain.close();

  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors", real.length === 0, real[0] ?? "");
  await ctx.close();
}
