// Content Studio file: the rep emails kept in one browser open as a project the whole team can
// edit. Runs on a made-up project file (qa/fixtures/studio-project.json).
import path from "node:path";
import { FIXTURES, activeDoc, check, openBuilder, startSuite } from "../lib.mjs";

const wait = (page, ms = 400) => page.waitForTimeout(ms);
const frame = (page) => page.frameLocator(".pb-email__frame");

export default async function studio(browser) {
  startSuite("Content Studio file");
  const { ctx, page, errors } = await openBuilder(browser, { home: true });

  await page.locator('.pb-home__top input[type=file]').setInputFiles(path.join(FIXTURES, "studio-project.json"));
  await wait(page, 1200);
  const toast = await page.locator(".pb-toast, [role=status]").allInnerTexts().then((t) => t.join(" "));
  check("Opening a Content Studio file says what came in and what didn't", /Brought in 3 emails/.test(toast) && /1 PDFs and 2 tracker items stay in the file/.test(toast), toast.slice(0, 160));

  const doc = await activeDoc(page);
  const emails = doc?.emails ?? [];
  check("The file becomes one project, opened on its emails", doc?.name === "Dealer rep emails" && doc.modules.length === 0 && (await page.locator(".pb-email__frame").count()) === 1, `${doc?.name}, ${emails.length} emails`);
  check(
    "Each email keeps its number and subject, and a state version becomes an email of its own",
    emails.map((e) => e.name).join(" | ") === "Rep 01: Made-up subject one | Rep 01 (State = WA): Made-up subject one | Rep 02 (outline): Made-up subject two",
    emails.map((e) => e.name).join(" | "),
  );
  const [one, wa, two] = emails;
  check("Subject and preview text come across, and a version's own subject wins", one.subject === "Made-up subject one" && one.preview === "Made-up preview one." && wa.subject === "Made-up subject for Washington");
  check(
    "An email reads top to bottom as written: headline, greeting, body, say-this line, buttons, signature, footer",
    one.blocks.map((b) => b.type).join(",") === "heading,text,text,text,bullets,quote,button,text,button,text,footer",
    one.blocks.map((b) => b.type).join(","),
  );
  const texts = JSON.stringify(one.blocks);
  check("Merge tags stay exactly as typed", ["{{FirstName}}", "{{DealerName}}", "{{DealerItemNumber}}", "{{DealerProductLink}}"].every((t) => texts.includes(t)));
  check("The right person signs each email", /Tester One\\nMade-up president/.test(texts) && /Tester Two\\nMade-up title\\ntwo@example.com/.test(JSON.stringify(two.blocks)));
  check("Numbered steps keep their numbers, and a paragraph switched off stays out", /1\. Ask this/.test(JSON.stringify(two.blocks)) && !/Off paragraph/.test(JSON.stringify(two.blocks)));
  check(
    "The team note holds what's still to do: missing links, the alternate subject, outline status and the segment",
    /Link needed for “Get the made-up guide”: made-up guide/.test(one.note) && /Alternate subject: Made-up alternate/.test(one.note) && /Outline only/.test(two.note) && /A private note/.test(two.note) && /State = WA/.test(wa.note),
    one.note,
  );

  // As it goes out
  const html = await frame(page).locator("body").innerHTML();
  check("Words between two pairs of stars show bold, with no stars left", /<strong>bold words<\/strong>/.test(html) && /<strong>Bold start:<\/strong>/.test(html) && !html.includes("**"));
  check("The headline and the say-this line show in the email", /A made-up headline/.test(html) && /Say this: “A line to say out loud.”/.test(html));

  // The team note is editable and never sent
  await page.locator(".pb-email__right label.pb-field", { hasText: /^Team note/ }).locator("textarea").fill("Never send this note.");
  await wait(page, 500);
  const sent = await frame(page).locator("body").innerHTML();
  check("The team note can be edited and is never part of the email", (await activeDoc(page)).emails[0].note === "Never send this note." && !sent.includes("Never send this note."));

  // Review: a button with no link is an error; a merge-tag link is fine
  const review = await page.evaluate(() => document.body.innerText);
  check("Review flags the button with no link, and accepts a merge tag as a link", /doesn't go anywhere yet/.test(review) && !/must start with https/.test(review), "");

  // Stays after a reload, and Home counts it
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 600);
  const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.pages.find((p) => p.name === "Dealer rep emails")?.emails.length, "agenics-page-builder:v1");
  check("The emails are still there after a reload", after === 3, `${after} emails`);
  // A picture host that a test machine can't reach is not the builder's error
  const real = errors.filter((e) => !/ERR_TUNNEL_CONNECTION_FAILED/.test(e));
  check("No errors while opening the file", real.length === 0, real.join("; "));
  await ctx.close();
}
