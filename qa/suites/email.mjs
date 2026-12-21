// Email: a project's emails, built from Agenics' email blocks, previewed as they go out and
// downloaded as paste-in HTML, a file or a .zip. Also: undo, phone view, tracked buttons,
// review, saving across a reload, Home's count, and accessibility of the email screen.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import JSZip from "jszip";
import { activeDoc, check, mod, openBuilder, startSuite } from "../lib.mjs";

const require = createRequire(import.meta.url);
const AXE = require.resolve("axe-core/axe.min.js");
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const frame = (page) => page.frameLocator(".pb-email__frame");
const emailOf = async (page) => (await activeDoc(page))?.emails?.[0];

async function field(page, label) {
  const name = typeof label === "string" ? new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) : label;
  return page.locator(".pb-email__right label.pb-field", { hasText: name }).first().locator("input, textarea").first();
}

export default async function email(browser) {
  startSuite("Email");
  const { ctx, page, errors } = await openBuilder(browser);

  // Start from the layout of Agenics' own emails
  await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Email/ }).click();
  await wait(page);
  const layouts = await page.locator(".pb-email__templates .pb-gcard b").allInnerTexts();
  check("The Email tab offers the six starting layouts", layouts.join("|") === "Article teaser|Product announcement|Newsletter|Event or webinar invite|Distributor promo|Rep note", layouts.join(" | "));
  await page.locator(".pb-email__start input").fill("June waterline email");
  await page.locator(".pb-gcard", { hasText: "Article teaser" }).click();
  await wait(page, 800);
  let e = await emailOf(page);
  const types = e?.blocks.map((b) => b.type).join(",");
  check("An article teaser starts like Agenics' emails: hero, cyan line, navy intro, sections, navy closing, footer", types === "hero,rule,intro,heading,text,heading,columns,quote,closing,footer", types);
  const rows = await frame(page).locator("[data-uid]").count();
  check("The email shows as it goes out, one band per block", rows === e.blocks.length, `${rows} bands`);

  // Subject and preview text, with counts and review
  await (await field(page, "Subject line")).fill("Clear water does not equal safe water");
  await (await field(page, "Preview text")).fill("What two outbreaks teach every practice about waterline testing.");
  const counts = await page.locator(".pb-email__right .pb-count").allInnerTexts();
  check("Subject and preview text show their length against what inboxes show", counts[0] === "37/60" && counts[1] === "64/110", counts.join(", "));
  const review = await page.locator(".pb-email__issues li").allInnerTexts();
  check("Review lists what's left: the hero picture and words in [brackets]", review.some((t) => /Hero photo: add a picture/.test(t)) && review.some((t) => /replace the words in \[brackets\]/.test(t)) && !review.some((t) => /subject line/.test(t)), `${review.length} items`);

  // Click a band to change it; typing shows in the email right away
  await frame(page).locator("[data-uid]").nth(2).click();
  await wait(page);
  const heading = await page.locator(".pb-email__sethead h2").innerText();
  await (await field(page, "Headline")).fill("The Hidden Liability Flowing Through Your Operatories");
  await wait(page, 400);
  const shown = await frame(page).locator("[data-uid]").nth(2).innerText();
  check("Clicking a band selects it, and its words change in the email as you type", heading === "Navy intro" && /Hidden Liability Flowing/.test(shown), heading);
  const selected = await frame(page).locator(".agx-eb.is-sel").count();
  check("The selected band is outlined", selected === 1);

  // Undo takes back the typing in one step
  await page.locator(".pb-email__right").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press(`${mod}+z`);
  await wait(page);
  const undone = (await emailOf(page)).blocks[2].data.headline;
  await page.keyboard.press(`${mod}+Shift+z`);
  await wait(page);
  const redone = (await emailOf(page)).blocks[2].data.headline;
  check("Undo takes back the typing in one step, and redo brings it back", /^\[/.test(undone) && /Hidden Liability/.test(redone), `${undone} → ${redone}`);

  // Background, move, add, remove
  await frame(page).locator("[data-uid]").nth(3).click();
  await page.getByRole("group", { name: "Background" }).getByRole("button", { name: "Navy" }).click();
  await wait(page);
  const navyBg = await frame(page).locator("[data-uid]").nth(3).locator("td").first().evaluate((td) => getComputedStyle(td).backgroundColor);
  const eyebrowColor = await frame(page).locator("[data-uid]").nth(3).locator("td td").first().evaluate((td) => getComputedStyle(td).color);
  check("A section can go navy, and its label turns cyan there", navyBg === "rgb(0, 66, 120)" && eyebrowColor === "rgb(0, 187, 242)", `${navyBg}, label ${eyebrowColor}`);
  await page.getByRole("group", { name: "Background" }).getByRole("button", { name: "White" }).click();
  const whiteLabel = await frame(page).locator("[data-uid]").nth(3).locator("td td").first().evaluate((td) => getComputedStyle(td).color);
  check("On white the label is navy, so it's readable", whiteLabel === "rgb(0, 66, 120)", whiteLabel);
  await page.getByRole("button", { name: "Move down" }).click();
  await wait(page);
  e = await emailOf(page);
  check("A block moves down", e.blocks[4].type === "heading" && e.blocks[3].type === "text", e.blocks.map((b) => b.type).join(","));
  await page.getByRole("button", { name: "Move up" }).click();
  await page.locator(".pb-email__blocks button", { has: page.locator("b", { hasText: /^Big number$/ }) }).click();
  await wait(page);
  e = await emailOf(page);
  check("A new block goes in after the selected one, and is selected", e.blocks[4].type === "stat" && (await page.locator(".pb-email__sethead h2").innerText()) === "Big number", e.blocks.map((b) => b.type).join(","));
  await page.keyboard.press("Delete");
  await wait(page);
  e = await emailOf(page);
  check("Delete removes the selected block", !e.blocks.some((b) => b.type === "stat"));
  const heroOff = await page.locator(".pb-email__blocks button", { has: page.locator("b", { hasText: /^Hero photo$/ }) }).isDisabled();
  await frame(page).locator("[data-uid]").last().click();
  const footerTools = await page.getByRole("button", { name: "Remove" }).count();
  check("One hero per email, and the footer can't be removed", heroOff && footerTools === 0);

  // A picture, a feature icon, fill the rest so Review is clear
  await frame(page).locator("[data-uid]").first().click();
  await (await field(page, "Web address")).fill("/examples/st108/st108-hero-sterilizer-16x9.jpg");
  await (await field(page, "Description for screen readers")).fill("");
  await (await field(page, "Photo links to")).fill("https://www.agenics.com/blog/hidden-liability");
  await page.getByRole("button", { name: "Done" }).click();
  await wait(page);
  const before = await page.locator(".pb-email__issues li").allInnerTexts();
  await page.locator(".pb-email__issues li button", { hasText: "Hero photo" }).first().click();
  await wait(page);
  await (await field(page, "Description for screen readers")).fill("A dental handpiece spraying water");
  await page.getByRole("button", { name: "Done" }).click();
  await wait(page);
  const after = await page.locator(".pb-email__issues li").allInnerTexts();
  check(
    "A picture with no description is flagged; the review item selects the block, and it clears once described",
    before.some((t) => /Hero photo: describe the picture/.test(t)) && !after.some((t) => /Hero photo/.test(t)),
    `${before.length} → ${after.length} items`,
  );

  // Tracking: the buttons to agenics.com get UTM tags
  await page.getByRole("button", { name: "Track this email's buttons" }).click();
  for (const [label, value] of [
    ["Goal", "education"],
    ["Audience", "dental_prospect"],
    ["Product", "standardcheck"],
    ["Timeframe", "q2"],
  ]) {
    const sel = page.locator(".pb-email__right label.pb-field", { hasText: label }).first().locator("select");
    if (await sel.count()) await sel.selectOption(value);
  }
  await wait(page, 400);
  const tracked = await page.locator(".pb-email__links code").allInnerTexts();
  const href = await frame(page).locator("[data-uid]").nth(2).locator("a").first().getAttribute("href");
  check(
    "With tracking on, buttons to agenics.com carry UTM tags from the UTM tool's rules, in the email too",
    tracked.length >= 2 && tracked.every((u) => /utm_source=newsletter|utm_source=\w+/.test(u) && /utm_medium=email/.test(u)) && /utm_medium=email/.test(href ?? "") && /utm_content=email_header/.test(href ?? ""),
    href ?? "",
  );

  // Phone view: the same HTML at 390 pixels, columns stacked
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: /Phone/ }).click();
  await wait(page, 800);
  const width = await page.locator(".pb-email__frame").evaluate((f) => f.getBoundingClientRect().width);
  const cols = await frame(page).locator(".agx-col").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
  check("Phone shows the email 390 pixels wide, with the three columns stacked", Math.round(width) === 390 && cols.length === 3 && cols.every((w) => w > 300), `${Math.round(width)} px; columns ${cols.map(Math.round).join(", ")}`);
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: /Desktop/ }).click();
  await wait(page, 500);

  // Downloads
  const grab = async (label) => {
    await page.getByRole("button", { name: "Download" }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: new RegExp(label) }).click()]);
    return { name: dl.suggestedFilename(), data: readFileSync(await dl.path()) };
  };
  const html = await grab("Email file");
  const doc = html.data.toString("utf8");
  check(
    "The .html file is a whole email: subject as title, hidden preview text, tables 600 wide, brand fonts, no editor marks",
    html.name === "agenics-email-june-waterline-email.html" &&
      /<title>Clear water does not equal safe water<\/title>/.test(doc) &&
      /display: none;[^>]*>What two outbreaks/.test(doc) &&
      /width="600"/.test(doc) &&
      /Tahoma/.test(doc) &&
      /Trebuchet MS/.test(doc) &&
      !/data-uid|agx-eb|outline/.test(doc),
    html.name,
  );
  check("The footer carries the logo, phone, agenics.com and the Palmer Lake address", /agenics_logo_2019_hor\.png/.test(doc) && /\(719\) 466-5592/.test(doc) && /agenics\.com/.test(doc) && /835 Highway 105, Palmer Lake, CO 80133/.test(doc));
  check("Every link in the file is a real address", [...doc.matchAll(/href="([^"]*)"/g)].every(([, h]) => /^(https:\/\/|mailto:|tel:)/.test(h)));

  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Download" }).click();
  await page.getByRole("menuitem", { name: /Copy HTML/ }).click();
  await wait(page, 400);
  const pasted = await page.evaluate(() => navigator.clipboard.readText());
  check("Copy HTML gives the part to paste into an email tool: the email table and its phone rules, no page wrapper", /^<style>@media/.test(pasted) && /<table align="center" class="agx-email"/.test(pasted) && !/<html|<body/.test(pasted), `${pasted.length} characters`);

  const zipped = await grab("Email with pictures");
  const zip = await JSZip.loadAsync(zipped.data);
  const readme = await zip.file("README.txt")?.async("string");
  check("The .zip has the email and a note with the subject, preview text and tracked links", !!zip.file("email.html") && /Subject: Clear water/.test(readme ?? "") && /Tracked links/.test(readme ?? ""), Object.keys(zip.files).join(", "));

  // Saved: a reload keeps the email; Home counts it
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 600);
  const kept = await emailOf(page);
  check("The email is saved with the project and survives a reload", kept?.subject === "Clear water does not equal safe water" && kept.tracking?.goal === "education");
  await page.locator("button.pb-brand").click();
  await wait(page);
  const chip = await page.locator(".pb-home__card", { hasText: (await activeDoc(page)).name }).locator(".pb-chip", { hasText: "email" }).innerText().catch(() => "");
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Emails" }).click();
  const onlyEmail = await page.locator(".pb-home__items b").allInnerTexts();
  check("Home counts the project's emails, and the Emails filter lists the email itself", chip === "1 email" && onlyEmail.length === 1, `${chip}; ${onlyEmail.join(" | ")}`);
  await page.locator(".pb-home__items button").first().click();
  await wait(page, 500);

  // Each starting layout renders, and a second email
  await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Email/ }).click();
  await wait(page, 500);
  for (const name of ["Product announcement", "Newsletter", "Event or webinar invite", "Distributor promo", "Rep note"]) {
    await page.getByRole("button", { name: "New email" }).click();
    await page.locator(".pb-gcard", { hasText: name }).click();
    await wait(page, 500);
  }
  const all = (await activeDoc(page)).emails;
  const bands = await frame(page).locator("[data-uid]").count();
  check("Every starting layout makes an email, listed in the project", all.length === 6 && all.every((m) => m.blocks.at(-1).type === "footer") && bands > 5, all.map((m) => m.name).join(" | "));

  // Duplicate and delete an email, with undo
  await page.locator(".pb-email__list li").last().getByRole("button", { name: /Delete/ }).click();
  await wait(page);
  const afterDelete = (await activeDoc(page)).emails.length;
  await page.keyboard.press(`${mod}+z`);
  await wait(page);
  const restored = (await activeDoc(page)).emails.length;
  check("Deleting an email can be undone", afterDelete === 5 && restored === 6, `${afterDelete} → ${restored}`);

  // Accessibility of the email screen (the email itself is in its own frame)
  await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => {
    const r = await window.axe.run({ exclude: [[".pb-email__frame"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map((x) => `${x.id} (${x.nodes.length}) at ${x.nodes[0]?.target?.join(" ")}`);
  });
  check("The email screen has no accessibility violations", !v.length, v.join("; ") || "none");

  // From Home: a new project can start as an email
  await page.locator("button.pb-brand").click();
  await wait(page);
  const projectsBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("agenics-page-builder:v1")).state.pages.length);
  await page.getByRole("button", { name: "New project" }).first().click();
  await page.getByRole("group", { name: "What are you making?" }).getByRole("button", { name: "Email" }).click();
  const offered = await page.locator(".pb-dialog .pb-email__tcard b").allInnerTexts();
  const pictures = await page.locator(".pb-dialog .pb-email__tcard iframe").count();
  check("New project on Home offers Email, with the six email templates and a picture of each", offered.length === 6 && pictures === 6, offered.join(" | "));
  await page.locator(".pb-dialog label.pb-field", { hasText: "Email name" }).locator("input").fill("July distributor offer");
  await page.locator(".pb-dialog .pb-email__tcard", { hasText: "Distributor promo" }).click();
  await wait(page, 600);
  const made = await activeDoc(page);
  const tab = await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Email/ }).getAttribute("aria-pressed");
  const count = await page.evaluate(() => JSON.parse(localStorage.getItem("agenics-page-builder:v1")).state.pages.length);
  check(
    "Picking a template makes a new email project and opens it in the Email tab",
    count === projectsBefore + 1 && made.name === "July distributor offer" && made.modules.length === 0 && made.emails.length === 1 && made.emails[0].name === "July distributor offer" && tab === "true" && (await page.locator(".pb-email__frame").count()) === 1,
    `${made.name}: ${made.modules.length} page blocks, ${made.emails.length} email`,
  );
  await page.locator("button.pb-brand").click();
  await wait(page, 600);
  const card = page.locator(".pb-home__card", { hasText: "July distributor offer" });
  const cardInfo = [await card.locator(".pb-chip", { hasText: "email" }).innerText().catch(() => ""), await card.locator(".pb-home__emailthumb iframe").count()];
  await card.locator(".pb-home__name").click();
  await wait(page, 500);
  const reopened = await page.getByRole("group", { name: "Work on" }).getByRole("button", { name: /^Email/ }).getAttribute("aria-pressed");
  check("On Home it shows its email and \"1 email\", and opens back in the Email tab", cardInfo[0] === "1 email" && cardInfo[1] === 1 && reopened === "true", JSON.stringify(cardInfo));
  check("No errors on the email screen", !errors.length, errors[0]);
  await ctx.close();
}
