// Start from a brief: the Email Brief Builder's questions, answered in the builder, make the
// email itself. Subject, preview, photo, headline and buttons arrive filled in.
import { createRequire } from "node:module";
import { activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const wait = (page, ms = 400) => page.waitForTimeout(ms);
const f = (page, label) => page.locator(".pb-brief label.pb-field", { hasText: label }).locator("input, textarea").first();

export default async function brief(browser) {
  startSuite("Start from a brief");
  const { ctx, page, errors } = await openBuilder(browser);
  await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Email/ }).click();
  await wait(page);
  await page.getByRole("button", { name: "Start from a brief" }).click();
  await wait(page);

  const go = page.getByRole("button", { name: "Make the email" });
  const list = () => page.locator(".pb-brief .pb-email__issues").innerText();
  check("An empty brief can't make an email, and says what is missing", (await go.isDisabled()) && /Still empty: Campaign name, Audience, What the reader should do, Subject line, Preview text, Headline, Button words, Button link/.test(await list()));

  await f(page, "Campaign name").fill("HSPA made-up pre-show");
  await f(page, "Audience").fill("Sterile processing contacts");
  await f(page, "Send date").fill("2027-03-02");
  await f(page, "What should the reader do").fill("Book a time at the booth.");
  await f(page, "Why would they care").fill("They can bring their own water results.");
  await f(page, "Subject line").fill("See us at the made-up show");
  await f(page, "Preview text").fill("See us at the made-up show");
  await f(page, "Headline").fill("Bring your water questions to booth 12");
  await f(page, "Line under the headline").fill("We'll have test kits on the table.");
  await f(page, "Button words").fill("Book a time →");
  await f(page, "Button link").fill("www.agenics.com/hspa");
  await f(page, "Photo address").fill("https://www.agenics.com/made-up-photo.jpg");
  await wait(page);
  let said = await list();
  check(
    "The brief catches preview text that repeats the subject, a link without https and a photo with no description",
    /repeats the subject/.test(said) && /button link must start with https/.test(said) && /Describe the photo/.test(said) && (await go.isDisabled()),
    said.replace(/\n/g, " | "),
  );
  await f(page, "Preview text").fill("Booth 12, with test kits and the people who read your results.");
  await f(page, "Button link").fill("https://www.agenics.com/hspa");
  await f(page, "What the photo shows").fill("The Agenics booth with test kits on the table");
  await f(page, "Must say").fill("Say booth 12. Don't name prices.");
  await wait(page);
  check("A complete brief has nothing left to fix", (await page.locator(".pb-brief .pb-email__issues").count()) === 0 && (await go.isEnabled()));

  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }, resultTypes: ["violations"] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" ; ")}`));
  check("The brief form has no accessibility problems", axe.length === 0, axe.join(", "));
  await page.setViewportSize({ width: 390, height: 800 });
  await wait(page);
  const fits = await page.evaluate(() => document.querySelector(".pb-brief").scrollWidth <= document.querySelector(".pb-brief").clientWidth + 1);
  check("The brief form fits a phone", fits);
  await page.setViewportSize({ width: 1440, height: 900 });

  await go.click();
  await wait(page, 900);
  const e = (await activeDoc(page)).emails?.[0];
  const by = (t) => e.blocks.find((b) => b.type === t)?.data ?? {};
  check("The email is made in the article layout, named after the campaign", e?.name === "HSPA made-up pre-show" && e.template === "article" && e.blocks.at(-1).type === "footer");
  check("Subject and preview text are filled in", e.subject === "See us at the made-up show" && /^Booth 12/.test(e.preview));
  check("The navy intro has the headline, the line under it and the button", by("intro").headline === "Bring your water questions to booth 12" && by("intro").lead === "We'll have test kits on the table." && by("intro").button.url === "https://www.agenics.com/hspa");
  check("The photo has its address and description, and links where the button does", by("hero").image.src === "https://www.agenics.com/made-up-photo.jpg" && /booth with test kits/.test(by("hero").image.alt) && by("hero").link === "https://www.agenics.com/hspa");
  check("The closing band's button matches", by("closing").button.label === "Book a time →" && by("closing").button.url === "https://www.agenics.com/hspa");
  check(
    "What the brief was for is kept in the team note",
    /For: Sterile processing contacts/.test(e.note) && /The reader should: Book a time at the booth\./.test(e.note) && /Why they'd care: They can bring/.test(e.note) && /Sends: 2027-03-02/.test(e.note) && /Notes: Say booth 12/.test(e.note),
    e.note,
  );
  const html = await page.frameLocator(".pb-email__frame").locator("body").innerHTML();
  check("The email shows the headline, and the team note is not in it", /Bring your water questions to booth 12/.test(html) && !/Say booth 12/.test(html));
  const real = errors.filter((x) => !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|made-up-photo/.test(x));
  check("No errors on the way", real.length === 0, real.join("; "));
  await ctx.close();
}
