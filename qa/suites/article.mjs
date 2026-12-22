// The article blocks (M18–M24): a blog post built from blocks. Made-up words throughout.
// Editing, the post as readers get it, and the exported code on a bare page with and without scripts.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { FIXTURES, OUT, activeDoc, check, openBuilder, openPageNamed, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TAGS = { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] };
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const axe = async (page, sel) => {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async ([o, s]) => (await window.axe.run(document.querySelector(s) ?? document, o)).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`), [TAGS, sel]);
};

export default async function article(browser) {
  startSuite("Article blocks (blog post)");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "article.page.json"));
  await page.waitForSelector(".aga-h1");
  await wait(page, 600);

  const names = await page.evaluate(() => [...document.querySelectorAll("#pb-panel *")].filter((e) => e.children.length === 0).map((e) => e.textContent.trim()));
  const want = ["Article header", "Key takeaways", "Contents", "Article section", "Sources", "Related articles", "Newsletter signup"];
  const review = (await page.locator("[data-tour=review]").innerText()).replace(/\s+/g, " ").trim();
  const shown = await page.locator("[data-tour=review]").evaluate((b) => getComputedStyle(b).display !== "block" && b.getBoundingClientRect().width > 60);
  check("The seven article blocks are in the library, and a post opens with nothing to fix and no tips", want.every((n) => names.includes(n)) && /Ready/.test(review) && shown, `${want.filter((n) => !names.includes(n)).join(", ") || "all there"}; Review says “${review}”`);

  const toc = await page.locator(".aga-toc li").allInnerTexts();
  check("Contents builds itself from the main headings and leaves sub-headings out", toc.join(" | ") === "How often should made-up pumps be checked? | Which made-up pump is which? | What should a made-up team do next? | Made-up questions | Sources", toc.join(" | "));
  await page.locator(".aga-prose .aga-h2").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("How often is often enough?");
  await page.locator(".aga-key .aga-h2").click();
  await wait(page, 400);
  const toc2 = await page.locator(".aga-toc li").first().innerText();
  const doc = await activeDoc(page);
  check("A heading types in place and the contents list follows", toc2 === "How often is often enough?" && doc.modules.find((m) => m.uid && m.type === "prose").data.h2 === "How often is often enough?", toc2);
  await page.keyboard.press("ControlOrMeta+z");
  for (let i = 0; i < 40 && (await page.locator(".aga-toc li").first().innerText()) !== "How often should made-up pumps be checked?"; i++) await page.keyboard.press("ControlOrMeta+z");

  // As readers get it
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press("p");
  await page.waitForSelector("[data-aga-copy]");
  await wait(page, 500);
  const live = await page.evaluate(() => ({
    h1: document.querySelectorAll(".agx main h1").length,
    heads: [...document.querySelectorAll(".agx main h1, .agx main h2, .agx main h3")].map((h) => `${h.tagName}:${h.textContent}`),
    tocOk: [...document.querySelectorAll(".aga-toc a")].every((a) => document.getElementById(a.getAttribute("href").slice(1))),
    times: [...document.querySelectorAll(".agx main time")].map((t) => `${t.dateTime}=${t.textContent}`).slice(0, 2).join(", "),
    by: document.querySelector(".aga-by__meta").textContent,
    copy: !document.querySelector("[data-aga-copy]").hidden,
    table: !!document.querySelector(".aga-table caption") && document.querySelectorAll(".aga-table th[scope=row]").length === 2,
    faq: document.querySelectorAll(".aga-faq details").length,
    band: document.querySelector(".aga-band__label")?.textContent,
  }));
  check("Out of editing there is one H1, every contents link lands, and dates are real dates", live.h1 === 1 && live.tocOk && live.times === "2026-03-04=Mar 4, 2026, 2026-05-06=May 6, 2026" && /By Ana Made-up, Made-up Lab Lead/.test(live.by) && /4 min read/.test(live.by), `${live.times}; ${live.by}`);
  check("The table, the questions and the product call to action sit in the article, the last one set apart and labelled", live.table && live.faq === 4 && live.band === "From Agenics" && live.copy, JSON.stringify({ table: live.table, faq: live.faq, band: live.band, copy: live.copy }));
  const liveAxe = await axe(page, ".agx main");
  check("The post has no accessibility problems", liveAxe.length === 0, liveAxe.join(", "));
  await page.keyboard.press("p");
  await wait(page, 400);

  // The code
  const download = async (label) => {
    await page.locator("[data-tour=export] > button").click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: new RegExp(label) }).click()]);
    return readFileSync(await dl.path());
  };
  const code = (await download("Article code")).toString("utf8");
  const graph = JSON.parse(code.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
  const post = graph.find((g) => g["@type"] === "BlogPosting");
  const count = (re) => (code.match(re) ?? []).length;
  check(
    "Export gives one paste: an article with one H1, a real table, time tags and nothing left out",
    count(/<article /g) === 1 && count(/<h1/g) === 1 && count(/<table/g) === 1 && count(/<time datetime=/g) === 5 && !/undefined|\[object|Not in this code/.test(code) && /<a href="https:\/\/www\.agenics\.com\/made-up\/rule">made-up link<\/a>/.test(code),
    `${count(/<h1/g)} H1, ${count(/<table/g)} table, ${count(/<time /g)} time tags`,
  );
  check(
    "Its schema names the post, its author as a person, the breadcrumb trail and the questions",
    graph.map((g) => g["@type"]).join(",") === "BlogPosting,BreadcrumbList,FAQPage" && post.author["@type"] === "Person" && post.author.name === "Ana Made-up" && post.datePublished === "2026-03-04" && post.dateModified === "2026-05-06" && graph[1].itemListElement.length === 3 && graph[2].mainEntity.length === 4 && /made-up-post$/.test(post.mainEntityOfPage),
    graph.map((g) => g["@type"]).join(","),
  );
  const zip = await JSZip.loadAsync(await download("Handoff package"));
  const brief = await zip.file("brief.md").async("string");
  check("The handoff package carries the code, and the brief lists the article blocks", !!zip.file("article.html") && /M18 Article header/.test(brief) && /M19 Key takeaways/.test(brief) && /Made-up takeaway two/.test(brief), Object.keys(zip.files).join(", ").slice(0, 100));
  await openPageNamed(page, "Example — Dental Water");
  await page.locator("[data-tour=export] > button").click();
  const offered = await page.getByRole("menuitem", { name: /Article code/ }).count();
  await page.keyboard.press("Escape");
  check("A page that isn't a post isn't offered the code", offered === 0);

  mkdirSync(OUT, { recursive: true });
  const bare = path.join(OUT, "article-bare.html");
  writeFileSync(bare, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Made-up</title><style>body{margin:0;font-family:Georgia,serif}</style></head><body><main>${code}</main></body></html>`);
  const site = await ctx.newPage();
  const siteErrors = [];
  site.on("pageerror", (e) => siteErrors.push(e.message));
  await site.goto(`file://${bare}`);
  await wait(site, 400);
  const codeHeads = await site.evaluate(() => [...document.querySelectorAll("article h1, article h2, article h3")].map((h) => `${h.tagName}:${h.textContent}`));
  check("The code has the same headings, in the same order, as the Studio shows", JSON.stringify(codeHeads) === JSON.stringify(live.heads), `${codeHeads.length} vs ${live.heads.length}; ${codeHeads.find((h, i) => h !== live.heads[i]) ?? ""}`);
  const siteAxe = await axe(site, "main");
  await site.setViewportSize({ width: 390, height: 800 });
  await wait(site, 300);
  const phone = await site.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, copy: !document.querySelector("[data-aga-copy]").hidden, share: Math.round(document.querySelector(".aga-share a").getBoundingClientRect().height) }));
  check("On a bare page the code has no accessibility problems, and a phone shows it with nothing sideways", siteAxe.length === 0 && phone.over <= 0 && phone.copy && phone.share >= 44 && !siteErrors.length, `${siteAxe.join(", ")} ${JSON.stringify(phone)} ${siteErrors[0] ?? ""}`);
  await site.close();
  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const pp = await plain.newPage();
  await pp.goto(`file://${bare}`);
  const text = await pp.locator("article").innerText();
  check("With scripts off the whole post can be read, and the button that needs a script isn't shown", ["Made-up takeaway three", "A second made-up paragraph", "Made-up B", "Made-up Board: Rule 1", "Made-up related post 3"].every((s) => text.includes(s)) && (await pp.locator("[data-aga-copy]:visible").count()) === 0);
  await plain.close();

  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors", real.length === 0, real[0] ?? "");
  await ctx.close();
}
