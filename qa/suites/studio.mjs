// Content Studio file: the rep emails kept in one browser open as a project the whole team can
// edit. Runs on a made-up project file (qa/fixtures/studio-project.json).
import { readFileSync } from "node:fs";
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
    "An email comes in as a Rep note: logo, cyan line, navy headline, greeting, body, say-this card, button, order line, signature, footer",
    one.template === "rep" && one.blocks.map((b) => b.type).join(",") === "logo,rule,intro,text,text,bullets,say,button,text,signature,footer",
    one.blocks.map((b) => b.type).join(","),
  );
  const texts = JSON.stringify(one.blocks);
  check("Merge tags stay exactly as typed", ["{{FirstName}}", "{{DealerName}}", "{{DealerItemNumber}}", "{{DealerProductLink}}"].every((t) => texts.includes(t)));
  const sigOf = (e) => e.blocks.find((x) => x.type === "signature")?.data ?? {};
  check("The right person signs each email", sigOf(one).name === "Tester One" && sigOf(one).title === "Made-up president" && sigOf(two).name === "Tester Two" && sigOf(two).contact === "two@example.com");
  check("The footer says why a rep gets the email", one.blocks.at(-1).data.reason === "You're receiving this because you sell Agenics Labs water tests through {{DealerName}}.");
  const introOf = (e) => e.blocks.find((x) => x.type === "intro")?.data ?? {};
  check("The headline graphic's words become the navy band, and steps read as one line", introOf(one).headline === "A made-up headline" && introOf(one).lead === "One line under it." && introOf(two).lead === "Collect · Pack · Ship");
  check("Numbered steps keep their numbers, and a paragraph switched off stays out", /1\. Ask this/.test(JSON.stringify(two.blocks)) && !/Off paragraph/.test(JSON.stringify(two.blocks)));
  check(
    "The team note holds what's still to do: missing links, the alternate subject, outline status and the segment",
    /Link needed for “Get the made-up guide”: made-up guide/.test(one.note) && /Alternate subject: Made-up alternate/.test(one.note) && /Outline only/.test(two.note) && /A private note/.test(two.note) && /State = WA/.test(wa.note),
    one.note,
  );

  // As it goes out
  const html = await frame(page).locator("body").innerHTML();
  check("Words between two pairs of stars show bold, with no stars left", /<strong>bold words<\/strong>/.test(html) && /<strong>Bold start:<\/strong>/.test(html) && !html.includes("**"));
  const order = await frame(page).locator('a[href="{{DealerProductLink}}"]').first();
  check("The order line keeps the dealer's name as a link inside the sentence", (await order.innerText().catch(() => "")) === "{{DealerName}}" && /Order through <a /.test(html));
  check("The logo, the headline and the say-this card show in the email", /alt="Agenics Labs"/.test(html) && /A made-up headline/.test(html) && />Say this<\/div>/.test(html) && /A line to say out loud\./.test(html));
  const review0 = await page.locator('section[aria-labelledby="er-title"]').innerText();
  check("A navy headline with no button is fine in Review", !/Navy intro: the button/.test(review0), review0.slice(0, 200));

  // The team note is editable and never sent
  await page.locator(".pb-email__right label.pb-field", { hasText: /^Team note/ }).locator("textarea").fill("Never send this note.");
  await wait(page, 500);
  const sent = await frame(page).locator("body").innerHTML();
  check("The team note can be edited and is never part of the email", (await activeDoc(page)).emails[0].note === "Never send this note." && !sent.includes("Never send this note."));

  // Review: a button with no link is an error; a merge-tag link is fine
  const review = await page.evaluate(() => document.body.innerText);
  check("Review flags the button with no link, and accepts a merge tag as a link", /doesn't go anywhere yet/.test(review) && !/must start with https/.test(review), "");

  // Merge tags: typed once for the project, swapped in at download, and Review says which are left
  check("Review lists the merge tags that still go out as written, and not the ones Zoho already has", /\{\{DealerName\}\}, \{\{DealerProductLink\}\}, \{\{DealerItemNumber\}\} go out as written/.test(review) && !/\{\{FirstName\}\},/.test(review), review.match(/\{\{Dealer[^.]*\./)?.[0] ?? "");
  const tagField = (tag) => page.locator(".pb-email__right label.pb-field", { hasText: `{{${tag}}} is sent as` }).locator("input");
  const tagCount = await page.locator(".pb-email__right label.pb-field", { hasText: "is sent as" }).count();
  const prefilled = await tagField("FirstName").inputValue();
  check("First name comes filled in with Zoho's tag", prefilled === "$[UD:FIRST_NAME||]$", prefilled);
  await tagField("FirstName").fill("$[UD:FIRSTNAME||]$");
  await tagField("DealerProductLink").fill("$[UD:DEALER_LINK||]$");
  await wait(page, 500);
  check("The project lists every merge tag its emails use, once", tagCount === 4 && (await activeDoc(page)).mergeTags.FirstName === "$[UD:FIRSTNAME||]$", `${tagCount} tags`);
  const after1 = await page.locator('section[aria-labelledby="er-title"]').innerText();
  check("A tag with a spelling typed drops out of Review; the rest stay", /\{\{DealerName\}\}, \{\{DealerItemNumber\}\} go out as written/.test(after1) && !/\{\{FirstName\}\}[^.]*go out as written/.test(after1));
  const shown = await frame(page).locator("body").innerHTML();
  check("The editor still shows the tags as written", shown.includes("Hi {{FirstName}},"));
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await page.getByRole("button", { name: /^Download/ }).click();
      await page.getByRole("menuitem", { name: /HTML file|\.html/i }).first().click();
    })(),
  ]);
  const out = readFileSync(await dl.path(), "utf8");
  check(
    "The download swaps in the typed spellings, in text and in links, and leaves the others alone",
    out.includes("Hi $[UD:FIRSTNAME||]$,") && out.includes('href="$[UD:DEALER_LINK||]$"') && out.includes(">{{DealerName}}</a>") && !out.includes("{{FirstName}}"),
  );

  // Links typed into body text
  await frame(page).getByText("First made-up paragraph.").click();
  await wait(page, 500);
  await page.locator(".pb-email__right label.pb-field", { hasText: /^Text/ }).locator("textarea").first().fill("Read [the state rules](https://www.agenics.com/stateregulation) and [a bad one](www.example.com). Words in [brackets] still count.");
  await wait(page, 600);
  await page.locator(".pb-email__review").click();
  await wait(page, 400);
  const linked = await frame(page).locator('a[href="https://www.agenics.com/stateregulation"]').innerText().catch(() => "");
  const rev2 = JSON.stringify((await activeDoc(page)).emails[0].blocks.map((b) => b.data)) && (await page.evaluate(() => document.body.innerText));
  check("Words typed as [words](address) become a link in the sentence", linked === "the state rules");
  check("Review flags a link that doesn't start with https, and still catches words left in [brackets]", /the link on “a bad one” must start with https/.test(rev2) && /replace the words in \[brackets\]/.test(rev2), rev2.slice(0, 200));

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
