// Projects: Home lists every project as a card, filters by product line, sorts, and opens one.
// Cloud save numbers every save on the server, and a clash keeps both copies.
import { BASE, activeDoc, blurAll, caretToEnd, check, openBuilder, openPanel, startSuite, storeState } from "../lib.mjs";

const PASSCODE = "qa-only-passcode";
const wait = (page, ms = 300) => page.waitForTimeout(ms);
const cardNames = (page) => page.locator(".pb-home__name").allInnerTexts();
const cookieOf = async (ctx) => (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");

async function turnOn(page, name) {
  await page.locator("[data-cloud=off]").click();
  await page.locator(".pb-dialog input[type=text]").fill(name);
  await page.locator(".pb-dialog input[type=password]").fill(PASSCODE);
  await page.locator(".pb-dialog button[type=submit]").click();
  await wait(page, 2000);
}

export default async function projects(browser) {
  startSuite("Projects and Home");

  // A new tab opens on Home, with a card for every project
  const { ctx, page, errors } = await openBuilder(browser, { home: true });
  const st = await storeState(page);
  const onHome = (await page.locator(".pb-home__head h1").innerText().catch(() => "")) === "Projects";
  const names = await cardNames(page);
  check("A new tab opens on Home, with a card for every project", onHome && names.length === st.pages.length && names.length >= 3, `${names.length} cards, ${st.pages.length} projects`);
  const pics = await page.locator(".pb-home__thumbpage").count();
  check("Each card shows the top of its page", pics === names.length, `${pics} previews`);
  const newest = [...st.pages].sort((a, b) => b.updatedAt - a.updatedAt).map((p) => p.name);
  check("Newest first, everything shown", JSON.stringify(names) === JSON.stringify(newest), names.join(" | "));

  // Product line
  const sterile = await page.locator(".pb-home__card", { hasText: "ST108" }).locator(".pb-chip--line").innerText().catch(() => "");
  check("The ST108 example is labeled Sterile processing from its name", sterile === "Sterile processing", sterile);
  await page.getByRole("group", { name: "Product line" }).getByRole("button", { name: "Sterile processing" }).click();
  const onlySterile = await cardNames(page);
  check("The product line filter shows only that line", onlySterile.length === 1 && /ST108/.test(onlySterile[0]), onlySterile.join(" | "));
  await page.getByRole("group", { name: "Product line" }).getByRole("button", { name: "All lines" }).click();

  // Labeling a project by hand
  await page.locator(".pb-home__card", { hasText: "Master template" }).getByRole("button", { name: /More for/ }).click();
  await page.getByRole("menuitemradio", { name: "Medical" }).click();
  await wait(page);
  const medical = await page.locator(".pb-home__card", { hasText: "Master template" }).locator(".pb-chip--line").innerText().catch(() => "");
  const hasMedicalFilter = await page.getByRole("group", { name: "Product line" }).getByRole("button", { name: "Medical" }).count();
  check("A project can be given a product line, and the filter offers it", medical === "Medical" && hasMedicalFilter === 1, medical);

  // Sort and search
  await page.locator(".pb-home__sort select").selectOption("oldest");
  const oldest = await cardNames(page);
  const expectOld = [...(await storeState(page)).pages].sort((a, b) => a.updatedAt - b.updatedAt).map((p) => p.name);
  check("Oldest first puts the oldest at the top", JSON.stringify(oldest) === JSON.stringify(expectOld), oldest.join(" | "));
  await page.locator(".pb-home__search input").fill("dental");
  const found = await cardNames(page);
  await page.locator(".pb-home__search input").fill("nothing like this");
  const none = await page.locator(".pb-home__empty").innerText().catch(() => "");
  await page.getByRole("button", { name: "Show all projects" }).click();
  check("Search finds projects by name, and says when none match", found.length === 1 && /Dental/.test(found[0]) && /No projects match/.test(none), found.join(" | "));

  // Open, reload, back to Home
  await page.locator(".pb-home__name", { hasText: "Example — Dental Water" }).click();
  await page.waitForSelector(".pb-stage");
  const opened = (await activeDoc(page))?.name;
  await page.reload();
  await page.waitForSelector(".pb-top");
  await wait(page, 500);
  const stays = (await page.locator(".pb-stage").count()) === 1 && (await page.locator(".pb-home").count()) === 0;
  check("A card opens its project, and a reload stays in it", opened === "Example — Dental Water" && stays, opened);
  await page.locator("button.pb-brand").click();
  await wait(page);
  const back = (await page.locator(".pb-home").count()) === 1;
  await page.locator(".pb-home__sort select").selectOption("newest");
  check("The logo goes back to Home, which opens newest first again", back && (await page.locator(".pb-home__sort select").inputValue()) === "newest");

  // A new project from Home opens straight in the editor
  const before = (await storeState(page)).pages.length;
  await page.getByRole("button", { name: "New project" }).click();
  await page.locator(".pb-dialog input").first().fill("QA project");
  await page.locator(".pb-gcard").first().click();
  await page.waitForSelector(".pb-stage");
  const made = await activeDoc(page);
  check("New project makes one and opens it", made?.name === "QA project" && (await storeState(page)).pages.length === before + 1, made?.name);
  await page.locator("button.pb-brand").click();
  await wait(page);
  const notStarted = await page.locator(".pb-home__card", { hasText: "QA project" }).locator(".pb-chip--muted").innerText().catch(() => "");
  check("A template nobody has changed says Not started", notStarted === "Not started", notStarted);
  check("No errors on Home", !errors.length, errors[0]);
  await ctx.close();

  startSuite("Cloud versions");
  // The server refuses a save from a tab older than versions, and a save from an old version
  const a = await openBuilder(browser);
  await turnOn(a.page, "Brianna");
  const cookie = await cookieOf(a.ctx);
  const id = "qa-version-check";
  const doc = { ...(await activeDoc(a.page)), id, name: "Version check", updatedAt: Date.now() };
  delete doc.cloud;
  const put = (body) => fetch(`${BASE}/api/pages/${id}`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
  const old = await put({ page: doc, uploads: {} });
  check("A tab from before versions is asked to reload, and nothing is written", old.status === 409 && old.code === "outdated" && /Reload/.test(old.error), old.error);
  const first = await put({ page: doc, uploads: {}, base: 0 });
  const second = await put({ page: { ...doc, name: "Version check 2" }, uploads: {}, base: first.v });
  const stale = await put({ page: { ...doc, name: "From an old copy" }, uploads: {}, base: first.v });
  const got = await fetch(`${BASE}/api/pages/${id}`, { headers: { cookie } }).then((r) => r.json());
  check(
    "Each save gets a higher version, and a save from an old version is refused",
    first.ok && second.ok && second.v > first.v && stale.status === 409 && stale.code === "conflict" && stale.v === second.v && got.page.name === "Version check 2" && got.v === second.v,
    `v ${first.v} → ${second.v}; old copy: ${stale.code}`,
  );
  await fetch(`${BASE}/api/pages/${id}`, { method: "DELETE", headers: { cookie } });

  // A clash: Brianna edits offline while Walter saves the same project. Both copies are kept.
  await openPanel(a.page, "Pages");
  await a.page.locator(".pb-pagecard.is-active").getByRole("button", { name: "Duplicate" }).click();
  await wait(a.page, 300);
  await a.page.locator(".pb-pagename").fill("Clash test");
  await blurAll(a.page);
  await wait(a.page, 3500);
  const mine = await activeDoc(a.page);
  check("A saved project remembers its version", typeof mine?.cloud?.v === "number" && mine.cloud.at === mine.updatedAt, JSON.stringify(mine?.cloud));

  await a.page.route("**/api/pages**", (r) => r.abort());
  const head = a.page.locator(".pb-frame").nth(0).locator(".agx-ed").first();
  await head.click();
  await caretToEnd(a.page);
  await a.page.keyboard.type(" (Brianna)");
  await a.page.keyboard.press("Escape");
  await blurAll(a.page);
  await wait(a.page, 2500);

  const theirs = await fetch(`${BASE}/api/pages/${mine.id}`, { headers: { cookie } }).then((r) => r.json());
  const walter = await fetch(`${BASE}/api/pages/${mine.id}`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ page: { ...theirs.page, name: "Clash test", editedBy: "Walter", updatedAt: Date.now() }, uploads: {}, base: theirs.v }),
  }).then((r) => r.json());

  await a.page.unroute("**/api/pages**");
  await a.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await wait(a.page, 3000);
  const after = await storeState(a.page);
  const kept = after.pages.find((p) => p.name === "Clash test (your version)");
  const orig = after.pages.find((p) => p.id === mine.id);
  const keptText = JSON.stringify(kept?.modules ?? []);
  const toast = await a.page.locator(".pb-toast").innerText().catch(() => "");
  check(
    "When a teammate saved first, your changes are kept as “(your version)” and theirs comes in",
    walter.ok && kept && keptText.includes("(Brianna)") && orig && !JSON.stringify(orig.modules).includes("(Brianna)") && orig.editedBy === "Walter",
    `kept: ${!!kept}; original from ${orig?.editedBy}`,
  );
  check("It says what happened, in plain words", /Your changes are safe in “Clash test \(your version\)”/.test(toast), toast.replace(/\s+/g, " "));
  await wait(a.page, 3000);
  const list = await fetch(`${BASE}/api/pages`, { headers: { cookie } }).then((r) => r.json());
  check("Both copies are saved for the team", list.pages.some((p) => p.id === kept?.id) && list.pages.some((p) => p.id === mine.id), `${list.pages.length} in the cloud`);
  await a.ctx.close();
}
