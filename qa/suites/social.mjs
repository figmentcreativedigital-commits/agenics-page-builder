// Social graphics: one design drawn at three sizes for Instagram and LinkedIn, downloaded as
// PNGs. Runs on the made-up Content Studio file, whose email graphics come in as social graphics.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import JSZip from "jszip";
import { FIXTURES, activeDoc, check, mod, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 400) => page.waitForTimeout(ms);
const field = (page, label) => page.locator(".pb-email__right label.pb-field", { has: page.locator(".pb-field__label", { hasText: new RegExp(`^${label}`) }) }).locator("input, textarea, select").first();
const size = (page, name) => page.getByRole("group", { name: "Size" }).getByRole("button", { name });
/** A PNG's width and height, from its header. */
const dims = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
const pixel = (page, x, y) =>
  page.locator(".pb-social__art").evaluate((c, [px, py]) => {
    const d = c.getContext("2d").getImageData(Math.round(c.width * px), Math.round(c.height * py), 1, 1).data;
    return `${d[0]},${d[1]},${d[2]}`;
  }, [x, y]);
const review = (page) => page.locator('section[aria-labelledby="so-rev"]').innerText();

export default async function social(browser) {
  startSuite("Social graphics");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  await page.locator(".pb-home__top input[type=file]").setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(page, 1200);
  let doc = await activeDoc(page);
  check("Each email's headline graphic comes in as a social graphic", doc.graphics?.length === 2 && doc.graphics[0].big === "A made-up headline" && doc.graphics[1].layout === "steps", JSON.stringify(doc.graphics?.map((g) => [g.layout, g.big])));

  await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Social\s*2$/ }).click();
  await wait(page, 900);
  const shape = async () => page.locator(".pb-social__art").evaluate((c) => `${c.width}x${c.height}`);
  const sq = await shape();
  await size(page, "Portrait").click();
  await wait(page);
  const po = await shape();
  await size(page, "Landscape").click();
  await wait(page);
  const la = await shape();
  check("The three sizes are Instagram and LinkedIn's: square, portrait and landscape", sq === "1080x1080" && po === "1080x1350" && la === "1200x627", `${sq}, ${po}, ${la}`);
  await size(page, "Square").click();
  await wait(page);
  check("The graphic is drawn: a cyan line across the top of a navy field", (await pixel(page, 0.5, 0.005)) === "0,187,242" && (await pixel(page, 0.97, 0.5)) === "0,66,120", `${await pixel(page, 0.5, 0.005)} / ${await pixel(page, 0.97, 0.5)}`);
  const said = await page.locator(".pb-social__art").getAttribute("aria-label");
  check("The graphic's words are given to screen readers", /A made-up headline/.test(said ?? ""), said ?? "");

  await field(page, "Background").selectOption("white");
  await wait(page);
  check("The background can be white", (await pixel(page, 0.97, 0.5)) === "255,255,255");
  await field(page, "Main words").fill("A shorter made-up line");
  await wait(page, 500);
  doc = await activeDoc(page);
  check("Typing changes the graphic's words", doc.graphics[0].big === "A shorter made-up line" && doc.graphics[0].theme === "white");
  check("With no caption, Review asks for one", /Add a caption/.test(await review(page)));
  await field(page, "Caption").fill("A made-up caption for the post.");
  await wait(page, 500);
  check("A finished graphic has nothing left to check", /Nothing left to check\. Every size fits\./.test(await review(page)), await review(page));

  await field(page, "Main words").fill("Far too many made-up words ".repeat(30));
  await wait(page, 700);
  const tooLong = await review(page);
  check("Words that don't fit are flagged, by size", /don't fit the square size/.test(tooLong) && /don't fit the landscape size/.test(tooLong), tooLong.replace(/\n/g, " | "));
  await page.locator(".pb-social__size").click();
  await wait(page, 300);
  await page.keyboard.press(`${mod}+z`);
  await wait(page, 700);
  check("Undo puts the words back", (await activeDoc(page)).graphics[0].big === "A shorter made-up line");

  // Downloads
  const [one] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "This size" }).click()]);
  const png = readFileSync(await one.path());
  const d = dims(png);
  check("This size downloads a PNG at the full size, named for the graphic", png.subarray(1, 4).toString() === "PNG" && d.w === 1080 && d.h === 1080 && /^agenics-rep-01-made-up-subject-one-square\.png$/.test(one.suggestedFilename()), `${one.suggestedFilename()} ${d.w}x${d.h}`);
  const [all] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /All sizes/ }).click()]);
  const zip = await JSZip.loadAsync(readFileSync(await all.path()));
  const names = Object.keys(zip.files).sort();
  const land = dims(Buffer.from(await zip.file(names.find((n) => n.includes("landscape"))).async("uint8array")));
  check(
    "All sizes downloads a .zip with the three PNGs, the caption and a description of the graphic",
    names.length === 5 && names.filter((n) => n.endsWith(".png")).length === 3 && /^Text on the graphic: For testers\. A shorter made-up line\. One line under it\.$/.test(await zip.file("alt-text.txt").async("string")) && (await zip.file("caption.txt").async("string")) === "A made-up caption for the post." && land.w === 1200 && land.h === 627,
    names.join(", "),
  );

  // A photo: beside the words, or behind them under a navy wash
  await field(page, "Photo").selectOption("beside");
  await wait(page);
  check("Choosing a place for a photo asks for the photo", /Pick a photo/.test(await review(page)));
  await field(page, "Which photo").selectOption({ label: "Loading a sterilizer" });
  await wait(page, 1200);
  await size(page, "Landscape").click();
  await wait(page, 500);
  const rightSide = await pixel(page, 0.85, 0.5);
  const leftSide = await pixel(page, 0.03, 0.5);
  check("Beside the words, the photo fills the right of a wide graphic and the words keep their background", rightSide !== "255,255,255" && rightSide !== "0,66,120" && leftSide === "255,255,255", `right ${rightSide}, left ${leftSide}`);
  await size(page, "Square").click();
  await wait(page, 500);
  const topBand = await pixel(page, 0.5, 0.2);
  check("On a square graphic the photo sits across the top", topBand !== "255,255,255" && (await pixel(page, 0.03, 0.7)) === "255,255,255", `top ${topBand}`);
  doc = await activeDoc(page);
  check("A library photo brings its description", doc.graphics[0].photo?.alt === "Gloved hand loading instrument trays into a sterilizer" && !/Describe the photo/.test(await review(page)));
  await field(page, "Photo").selectOption("behind");
  await wait(page, 600);
  const washed = await pixel(page, 0.97, 0.5).then((p) => p.split(",").map(Number));
  check("Behind the words, the photo is under a navy wash dark enough for white words", washed[2] > washed[0] && washed[0] < 90 && washed[1] < 120, washed.join(","));
  check("Every size still fits with a photo", /Every size fits|^$/.test((await review(page)).replace(/[\s\S]*Review\s*/, "")) || !/don't fit/.test(await review(page)));
  const [withPhoto] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /All sizes/ }).click()]);
  const zip2 = await JSZip.loadAsync(readFileSync(await withPhoto.path()));
  check("With a photo, the description starts with what the photo shows", /^Gloved hand loading instrument trays into a sterilizer\. Text on the graphic:/.test(await zip2.file("alt-text.txt").async("string")));
  await field(page, "Photo").selectOption("");
  await wait(page);

  // The link, tracked per channel
  await field(page, "Where the post sends people").fill("agenics.com/dental-water");
  await wait(page, 500);
  check("A link that isn't a full https address is flagged", /The link: That isn't a full address/.test(await review(page)), await review(page));
  await field(page, "Where the post sends people").fill("https://www.agenics.com/dental-water");
  await wait(page, 500);
  check("A link with no tracking gets a warning", /The link has no tracking/.test(await review(page)));
  await page.getByRole("button", { name: "Track this link" }).click();
  await wait(page);
  await field(page, "Goal").selectOption("awareness");
  await field(page, "Audience").selectOption("dental_prospect");
  await field(page, "Product").selectOption("mycheck");
  await field(page, "Initiative").selectOption("content");
  await field(page, "Timeframe").selectOption("q1");
  await wait(page, 600);
  const shown = await page.locator(".pb-social__links code").allInnerTexts();
  check(
    "Each channel gets its own tagged link, built by the UTM rules",
    shown.length === 2 && /utm_source=linkedin/.test(shown[0]) && /utm_source=instagram/.test(shown[1]) && shown.every((u) => /^https:\/\/www\.agenics\.com\/dental-water\?/.test(u) && /utm_campaign=awareness_dental_prospect_mycheck_content_q1/.test(u) && /utm_content=feed__learn_more/.test(u)),
    shown.join(" | "),
  );
  check("A tracked link has nothing left to flag", !/The link|Link tracking/.test(await review(page)), await review(page));
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy the LinkedIn post" }).click();
  await wait(page);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check("Copy the LinkedIn post gives the caption, then the LinkedIn link", copied.startsWith("A made-up caption for the post.\n\nhttps://www.agenics.com/dental-water?") && /utm_source=linkedin/.test(copied), copied.slice(0, 120));
  const [withLink] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /All sizes/ }).click()]);
  const zip3 = await JSZip.loadAsync(readFileSync(await withLink.path()));
  const linksTxt = (await zip3.file("links.txt")?.async("string")) ?? "";
  check("The .zip lists both links and says where each one goes", /^LinkedIn: https:.*utm_source=linkedin/m.test(linksTxt) && /^Instagram: https:.*utm_source=instagram/m.test(linksTxt) && /bio link or a story link/.test(linksTxt));

  // Steps layout, a new graphic, and the list
  await page.locator(".pb-email__pick", { hasText: "Rep 02" }).click();
  await wait(page);
  check("A steps graphic says how to type its steps", /Up to four, with \| between them/.test(await page.locator(".pb-email__right").innerText()));
  await field(page, "Steps").fill("One|Two|Three|Four|Five");
  await wait(page, 600);
  check("More than four steps is flagged", /don't fit/.test(await review(page)));
  await page.locator(".pb-email__listhead button", { hasText: "New" }).click();
  await wait(page, 500);
  doc = await activeDoc(page);
  check("A new graphic starts with prompts, and Review asks for them to be replaced", doc.graphics.length === 3 && /Replace the words in \[brackets\]/.test(await review(page)));

  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`));
  check("The social screen has no accessibility problems", axe.length === 0, axe.join(", "));

  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 600);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.pages.find((x) => x.name === "Dealer rep emails")?.graphics?.length, "agenics-page-builder:v1");
  check("The graphics are still there after a reload", saved === 3, `${saved}`);
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors on the social screen", real.length === 0, real.join("; "));
  await ctx.close();
}
