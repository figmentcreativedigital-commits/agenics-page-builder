/*
  The rep hub: one page that lists the project's one-pagers for dealer reps, by category, each
  linking to its PDF. The hub is not a thing of its own to fill in; it is the one-pagers,
  with a title, an intro and the folder the PDFs are uploaded to. A one-pager's PDF saves
  under the same file name the hub links to, so the two cannot drift apart.
*/

import { ADDRESS, CONTACT } from "./onepager/render";
import type { HubSettings, PageDoc, SheetDoc } from "./types";

export const HUB_CATS = ["One-pagers", "Leave-behinds", "Infographics", "Quick guides", "Product sheets"] as const;

export const HUB_DEFAULT: HubSettings = {
  title: "Rep Resource Hub",
  intro: "One-pagers, leave-behinds, infographics and quick guides for waterline conversations. Download, print or send them straight to your customers.",
  base: "",
};

/** Each category's cover, in the Corporate Graphic Standards. Cyan is a fill or a line, never words. */
const COVER: Record<string, { bg: string; ink: string; mark: string }> = {
  "One-pagers": { bg: "#E0F7FD", ink: "#004278", mark: "#00BBF2" },
  "Leave-behinds": { bg: "#004278", ink: "#FFFFFF", mark: "#00BBF2" },
  Infographics: { bg: "#00355F", ink: "#FFFFFF", mark: "#00BBF2" },
  "Quick guides": { bg: "#F2F2F3", ink: "#004278", mark: "#004278" },
  "Product sheets": { bg: "#4A4A4C", ink: "#FFFFFF", mark: "#00BBF2" },
};

export const hubOf = (page: Pick<PageDoc, "hub">): HubSettings => ({ ...HUB_DEFAULT, ...page.hub });
export const onHub = (s: SheetDoc) => s.hub !== false;
export const catOf = (s: SheetDoc) => (s.hubCat && (HUB_CATS as readonly string[]).includes(s.hubCat) ? s.hubCat : "One-pagers");

const heroOf = (s: SheetDoc) => s.sections.find((x) => x.type === "hero")?.data as { title?: string; sub?: string } | undefined;
const plain = (v: unknown) => String(v ?? "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
/** What the card says under the name: the description typed for the hub, else the one-pager's own subhead. */
export const descOf = (s: SheetDoc) => (s.hubDesc !== undefined ? s.hubDesc.trim() : plain(heroOf(s)?.sub));

/** The PDF's file name, without ".pdf": the one-pager's name in lower case with dashes. */
export const fileBase = (s: Pick<SheetDoc, "name">) =>
  (s.name || "resource")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "resource";
export const fileName = (s: Pick<SheetDoc, "name">) => `${fileBase(s)}.pdf`;

/** Is the folder a real web address yet? */
export const baseReady = (base: string) => /^https:\/\/[^\s/[\]]+\.[^\s[\]]+$/i.test(base.trim().replace(/\/+$/, "")) || /^https:\/\/[^\s[\]]+\/[^\s[\]]*$/i.test(base.trim());
export const hubUrl = (base: string, s: Pick<SheetDoc, "name">) => (baseReady(base) ? `${base.trim().replace(/\/+$/, "")}/${fileName(s)}` : "");

export const hubSheets = (page: Pick<PageDoc, "sheets">) => (page.sheets ?? []).filter(onHub);

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** "Rep 02" from "Rep 02: The waterline cases…", for the card's small print. */
const shortEmail = (name: string) => name.split(":")[0].trim();

export interface HubRender {
  /** The logo, as a data: address or a web address. The page stands alone when it is a data: address. */
  logo?: string;
  /** In the Studio's preview, links don't leave the page. */
  preview?: boolean;
}

/** The hub as one web page that needs nothing else: no script files, no style sheets, no fonts to fetch. */
export function renderHub(page: Pick<PageDoc, "hub" | "sheets" | "emails">, opts: HubRender = {}): string {
  const hub = hubOf(page);
  const sheets = hubSheets(page);
  const cats = HUB_CATS.filter((c) => sheets.some((s) => catOf(s) === c));
  const cards = sheets
    .map((s) => {
      const cat = catOf(s);
      const c = COVER[cat];
      const url = hubUrl(hub.base, s);
      const email = s.emailId ? page.emails?.find((e) => e.id === s.emailId) : undefined;
      const meta = [s.audience, email ? `Pairs with ${shortEmail(email.name)}` : ""].filter(Boolean).join(" · ");
      const desc = descOf(s);
      const href = opts.preview || !url ? "#" : url;
      return `<li data-cat="${esc(cat)}"><a href="${esc(href)}"${opts.preview || !url ? "" : ' target="_blank" rel="noopener"'}>
<div class="cov" style="background:${c.bg};color:${c.ink}"><span class="ty">${esc(cat.replace(/s$/, ""))}</span><span class="ct">${esc(plain(heroOf(s)?.title) || s.name)}</span><i style="background:${c.mark}"></i></div>
<div class="bd"><h2>${esc(s.name)}</h2>${desc ? `<p>${esc(desc)}</p>` : ""}${meta ? `<p class="meta">${esc(meta)}</p>` : ""}<span class="dl">Download PDF <span aria-hidden="true">→</span></span></div></a></li>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(hub.title)} · Agenics Labs</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:Raleway,"Neue Kabel","Trebuchet MS",Arial,sans-serif;font-variant-numeric:lining-nums;color:#4A4A4C;background:#F5F7FA;line-height:1.5}
header{background:#004278;color:#fff;padding:32px 6vw 44px}
header img{height:40px;display:block;margin-bottom:32px}
.kick{margin:0 0 8px;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#00BBF2;font-weight:700}
h1{margin:0 0 12px;font-size:clamp(28px,5vw,40px);line-height:1.08;font-weight:800}
header p.intro{margin:0;max-width:640px;font-size:17px;font-weight:300;color:#D6E8F5}
.chips{display:flex;gap:8px;flex-wrap:wrap;padding:24px 6vw 4px}
.chips button{min-height:36px;border:1px solid #B6B7BA;background:#fff;border-radius:20px;padding:6px 16px;font:600 14px inherit;font-family:inherit;color:#4A4A4C;cursor:pointer}
.chips button[aria-pressed="true"]{background:#004278;color:#fff;border-color:#004278}
.chips button:focus-visible,a:focus-visible{outline:3px solid #00BBF2;outline-offset:2px}
ul.grid{list-style:none;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:20px;padding:16px 6vw 48px}
ul.grid li[hidden]{display:none}
ul.grid a{height:100%;background:#fff;border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:0 4px 20px rgba(0,66,120,.08);display:flex;flex-direction:column;transition:transform .15s ease-out,box-shadow .15s ease-out}
ul.grid a:hover{transform:translateY(-3px);box-shadow:0 10px 28px rgba(0,66,120,.16)}
.cov{min-height:160px;padding:18px 20px;position:relative;overflow:hidden;display:flex;flex-direction:column;gap:10px}
.cov i{position:absolute;right:-34px;bottom:-34px;width:110px;height:110px;border-radius:50%;opacity:.9}
.ty{font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:800}
.ct{font-size:19px;line-height:1.2;font-weight:800;max-width:82%;position:relative}
.bd{padding:16px 20px 20px;display:flex;flex-direction:column;gap:6px;flex:1}
.bd h2{margin:0;font-size:16px;color:#004278}
.bd p{margin:0;font-size:14px}
.bd p.meta{font-size:12px;color:#646B70}
.dl{margin-top:auto;padding-top:8px;font-weight:700;color:#004278;font-size:14px}
.none{padding:24px 6vw 48px;color:#646B70}
footer{padding:24px 6vw 40px;color:#646B70;font-size:13px;border-top:1px solid #D9DBDD}
@media (prefers-reduced-motion:reduce){ul.grid a{transition:none}ul.grid a:hover{transform:none}}
</style>
</head>
<body>
<header>${opts.logo ? `<img src="${esc(opts.logo)}" alt="Agenics Labs">` : ""}<p class="kick">For dealer reps</p><h1>${esc(hub.title)}</h1><p class="intro">${esc(hub.intro)}</p></header>
<main>
${cats.length > 1 ? `<div class="chips" role="group" aria-label="Show"><button type="button" aria-pressed="true" data-f="">All</button>${cats.map((c) => `<button type="button" aria-pressed="false" data-f="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}
${cards ? `<ul class="grid">\n${cards}\n</ul>` : '<p class="none">No resources yet.</p>'}
</main>
<footer>${esc(CONTACT)}<br>${esc(ADDRESS)}</footer>
<script>
document.querySelectorAll(".chips button").forEach(function(b){b.addEventListener("click",function(){
document.querySelectorAll(".chips button").forEach(function(x){x.setAttribute("aria-pressed",String(x===b))});
document.querySelectorAll("ul.grid li").forEach(function(c){c.hidden=!!b.dataset.f&&c.dataset.cat!==b.dataset.f})})});
${opts.preview ? 'document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a");if(a)e.preventDefault()});' : ""}
</script>
</body>
</html>`;
}

export interface HubIssue {
  level: "error" | "warn";
  sheetId?: string;
  message: string;
}

/** What stands between the hub and reps using it. */
export function checkHub(page: Pick<PageDoc, "hub" | "sheets">): HubIssue[] {
  const hub = hubOf(page);
  const sheets = hubSheets(page);
  const out: HubIssue[] = [];
  if (!sheets.length) out.push({ level: "error", message: "No one-pagers are on the hub yet. Turn one on below." });
  if (!hub.base.trim()) out.push({ level: "error", message: "Add the folder the PDFs are uploaded to, so each Download link has somewhere to go." });
  else if (!baseReady(hub.base)) out.push({ level: "error", message: "The PDF folder needs a full web address that starts with https://, with nothing left in [brackets]." });
  if (!hub.title.trim()) out.push({ level: "error", message: "Give the hub a title." });
  const seen = new Map<string, string>();
  for (const s of sheets) {
    const f = fileName(s);
    if (seen.has(f)) out.push({ level: "error", sheetId: s.id, message: `“${s.name}” and “${seen.get(f)}” would save as the same file, ${f}. Rename one.` });
    else seen.set(f, s.name);
    if (!descOf(s)) out.push({ level: "warn", sheetId: s.id, message: `“${s.name}” has no description on its card.` });
    if (/\[[^\]]*\]/.test(`${s.name} ${descOf(s)}`)) out.push({ level: "error", sheetId: s.id, message: `“${s.name}” still has a [placeholder] on its card.` });
  }
  return out;
}

/** The upload list: one file name per line. */
export const hubFileList = (page: Pick<PageDoc, "sheets">) => hubSheets(page).map(fileName).join("\n");
