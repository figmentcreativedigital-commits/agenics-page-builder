import type { SheetDoc, SheetSection } from "../types";

/*
  A one-pager as a US Letter page of HTML. The editor shows this page and the browser prints it,
  so text stays text in the PDF. Colors are the Corporate Graphic Standards: navy and cyan, with
  cyan as lines, fills and marks only, never as words on white.
*/

const C = { navy: "#004278", cyan: "#00BBF2", charcoal: "#4A4A4C", gray: "#646B70", light: "#F2F2F3", line: "#D9DBDD", tint: "#E0F7FD", onNavy: "#B6C8DC" };
const ZONE: Record<string, { bar: string; word: string }> = {
  pass: { bar: "#2E7D4F", word: "#1F5C39" },
  caution: { bar: "#B7791F", word: "#7A4F0E" },
  fail: { bar: "#B3261E", word: "#8A1C16" },
};

export const CONTACT = "agenics.com · (719) 466-5592 · support@agenics.net";
export const ADDRESS = "835 Highway 105, Palmer Lake, CO 80133";

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
/** Text as typed, with **bold** and line breaks. */
const txt = (s: unknown) =>
  esc(String(s ?? "").trim())
    .replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");
const has = (s: unknown) => typeof s === "string" && s.trim() !== "";
const h2 = (s: unknown) => (has(s) ? `<h2>${txt(s)}</h2>` : "");
const arr = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);

function section(s: SheetSection): string {
  const d = s.data as Record<string, unknown>;
  switch (s.type) {
    case "hero":
      return `<div class="hero">${has(d.kicker) ? `<p class="kicker">${txt(d.kicker)}</p>` : ""}<h1>${txt(d.title)}</h1>${has(d.sub) ? `<p class="sub">${txt(d.sub)}</p>` : ""}</div>`;
    case "stats":
      return `<div class="stats">${arr<{ n?: string; l?: string }>(d.items).map((i) => `<div><b>${txt(i?.n)}</b><span>${txt(i?.l)}</span></div>`).join("")}</div>`;
    case "steps":
      return `${h2(d.h)}<ol class="steps">${arr<{ t?: string; d?: string }>(d.items).map((i, n) => `<li><i>${n + 1}</i><div><b>${txt(i?.t)}</b><span>${txt(i?.d)}</span></div></li>`).join("")}</ol>`;
    case "text":
      return `${h2(d.h)}<p>${txt(d.x)}</p>`;
    case "list":
      return `${h2(d.h)}<ul>${arr<string>(d.items).map((i) => `<li>${txt(i)}</li>`).join("")}</ul>`;
    case "table":
      return `${h2(d.h)}<table><thead><tr>${arr<string>(d.cols).map((c) => `<th scope="col">${txt(c)}</th>`).join("")}</tr></thead><tbody>${arr<string[]>(d.rows).map((r) => `<tr>${arr<string>(r).map((c) => `<td>${txt(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    case "quote":
      return `<blockquote><p>${txt(d.x)}</p>${has(d.by) ? `<cite>${txt(d.by)}</cite>` : ""}</blockquote>`;
    case "say":
      return `<div class="say">${has(d.label) ? `<b>${txt(d.label)}</b>` : ""}<p>${txt(d.x)}</p></div>`;
    case "zones":
      return `${h2(d.h)}<div class="zones">${arr<{ range?: string; label?: string; d?: string; c?: string }>(d.items)
        .map((i) => {
          const z = ZONE[String(i?.c ?? "").toLowerCase()] ?? { bar: C.navy, word: C.navy };
          return `<div style="border-left-color:${z.bar}"><b style="color:${z.word}">${txt(i?.label)}</b><em>${txt(i?.range)}</em><span>${txt(i?.d)}</span></div>`;
        })
        .join("")}</div>`;
    case "cards":
      return `<div class="cards">${arr<{ h?: string; lines?: string[] }>(d.items).map((c) => `<div><b>${txt(c?.h)}</b>${arr<string>(c?.lines).map((l) => `<p>${txt(l)}</p>`).join("")}</div>`).join("")}</div>`;
    case "sources":
      return `<p class="sources">${txt(d.x)}</p>`;
    default:
      // A team note is never printed
      return "";
  }
}

const CSS = `
@page { size: 8.5in 11in; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: "Trebuchet MS", "Lucida Grande", Tahoma, Arial, sans-serif; color: ${C.charcoal}; font-size: 11.5pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { width: 8.5in; min-height: 11in; margin: 0 auto; background: #fff; display: flex; flex-direction: column; }
.top { background: ${C.navy}; padding: 0.3in 0.6in; }
.top img { display: block; height: 0.42in; }
.rule { height: 0.06in; background: ${C.cyan}; }
.sec { padding: 0 0.6in; margin-top: 0.24in; }
.sec.is-hero { padding: 0; margin: 0; }
.sec[data-uid] { cursor: pointer; }
.sec.is-sel { outline: 2px solid ${C.cyan}; outline-offset: 4px; }
.sec.has-note { position: relative; }
.sec.has-note::before { content: var(--notes); position: absolute; top: 0; left: 0; z-index: 2; padding: 2px 8px; background: #FFF3CD; color: #5C4300; border: 1px solid #E0B94A; font: 700 8pt/1.3 Arial, sans-serif; border-radius: 999px; }
.sec.is-held { position: relative; outline: 2px dashed ${C.cyan}; outline-offset: 4px; cursor: not-allowed; }
.sec.is-held::after { content: var(--held); position: absolute; top: 0; right: 0; padding: 3px 9px; background: #fff; color: ${C.navy}; border: 2px solid ${C.navy}; font: 700 9pt/1.3 Arial, sans-serif; border-radius: 6px; }
.hero { background: ${C.navy}; color: #fff; padding: 0.32in 0.6in 0.38in; }
.kicker { margin: 0 0 0.08in; font-size: 9pt; font-weight: bold; letter-spacing: 0.14em; text-transform: uppercase; color: ${C.cyan}; }
h1 { margin: 0; font-size: 24pt; line-height: 1.15; font-family: Tahoma, Geneva, sans-serif; }
.sub { margin: 0.1in 0 0; font-size: 12.5pt; color: ${C.onNavy}; }
h2 { margin: 0 0 0.07in; font-size: 13pt; color: ${C.navy}; font-family: Tahoma, Geneva, sans-serif; }
p { margin: 0 0 0.08in; }
ul { margin: 0; padding-left: 0.22in; }
li { margin-bottom: 0.04in; }
ul li::marker { color: ${C.cyan}; }
.stats { display: flex; gap: 0.25in; }
.stats div { flex: 1; border-top: 3px solid ${C.cyan}; padding-top: 0.08in; }
.stats b { display: block; font-size: 25pt; line-height: 1.1; color: ${C.navy}; font-family: Tahoma, Geneva, sans-serif; }
.stats span { font-size: 10pt; color: ${C.gray}; }
.steps { list-style: none; margin: 0; padding: 0; }
.steps li { display: flex; gap: 0.14in; margin-bottom: 0.1in; }
.steps i { flex: none; width: 0.3in; height: 0.3in; border-radius: 50%; background: ${C.navy}; color: #fff; font-style: normal; font-weight: bold; font-size: 10.5pt; display: flex; align-items: center; justify-content: center; }
.steps b { display: block; color: ${C.navy}; }
table { width: 100%; border-collapse: collapse; font-size: 10.5pt; }
th { background: ${C.navy}; color: #fff; text-align: left; padding: 0.07in 0.1in; }
td { padding: 0.07in 0.1in; border-bottom: 1px solid ${C.line}; }
tbody tr:nth-child(even) td { background: ${C.light}; }
blockquote { margin: 0; padding: 0.02in 0 0.02in 0.18in; border-left: 3px solid ${C.cyan}; }
blockquote p { font-size: 13pt; color: ${C.navy}; }
cite { font-style: normal; font-size: 10pt; color: ${C.gray}; }
.say { background: ${C.tint}; border-left: 4px solid ${C.cyan}; padding: 0.14in 0.18in; }
.say b { display: block; font-size: 8.5pt; letter-spacing: 0.14em; text-transform: uppercase; color: ${C.navy}; margin-bottom: 0.04in; }
.say p { margin: 0; font-size: 13pt; color: ${C.navy}; }
.zones div { border-left: 6px solid; background: ${C.light}; padding: 0.09in 0.14in; margin-bottom: 0.07in; }
.zones b { font-size: 12.5pt; margin-right: 0.1in; }
.zones em { font-style: normal; font-weight: bold; color: ${C.charcoal}; }
.zones span { display: block; font-size: 10.5pt; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 0.16in; }
.cards div { border: 1px solid ${C.line}; border-top: 3px solid ${C.cyan}; padding: 0.11in 0.14in; break-inside: avoid; }
.cards b { display: block; color: ${C.navy}; margin-bottom: 0.05in; }
.cards p { margin: 0 0 0.04in; font-size: 10pt; }
.sources { font-size: 8.5pt; color: ${C.gray}; margin: 0; }
.fill { flex: 1; min-height: 0.3in; }
.foot { background: ${C.light}; border-top: 1px solid ${C.line}; padding: 0.16in 0.6in; font-size: 9.5pt; color: ${C.gray}; display: flex; justify-content: space-between; gap: 0.3in; }
.foot b { color: ${C.navy}; }
@media screen { html { background: #e9ebee; } .sheet { box-shadow: 0 2px 14px rgba(0, 0, 0, 0.18); } }
`;

export interface SheetRender {
  /** The site that serves the logo. */
  origin?: string;
  /** The editor: every section is clickable. */
  editor?: boolean;
  selected?: string | null;
  /** Sections a teammate holds: section id to their name. */
  held?: Record<string, string>;
  /** Open comments per section. */
  noted?: Record<string, number>;
  /** The page's title. A browser offers it as the PDF's file name. */
  title?: string;
}

/** The whole page, ready for an iframe or the printer. */
export function renderSheet(sheet: SheetDoc, opts: SheetRender = {}): string {
  const body = sheet.sections
    .map((s) => {
      const inner = section(s);
      if (!inner) return "";
      const holder = opts.editor ? opts.held?.[s.uid] : undefined;
      const notes = opts.editor ? opts.noted?.[s.uid] ?? 0 : 0;
      const vars = `${holder ? `--held: '${holder.replace(/[^\p{L}\p{N} .,_-]/gu, "").slice(0, 40)} is editing';` : ""}${notes ? `--notes: '${notes} ${notes === 1 ? "comment" : "comments"}';` : ""}`;
      const attrs = opts.editor ? ` data-uid="${s.uid}"${vars ? ` style="${vars}"` : ""}` : "";
      return `<div class="sec${s.type === "hero" ? " is-hero" : ""}${opts.editor && opts.selected === s.uid ? " is-sel" : ""}${holder ? " is-held" : ""}${notes ? " has-note" : ""}"${attrs}>${inner}</div>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(opts.title ?? sheet.name)}</title>
<style>${CSS}</style>
</head>
<body>
<div class="sheet">
<div class="top"><img src="${opts.origin ?? ""}/brand/agenics-logo-reversed-cyan.svg" alt="Agenics Labs"></div>
<div class="rule"></div>
${body}
<div class="fill"></div>
<div class="foot"><span><b>Agenics Labs</b> · Independent water testing</span><span>${esc(CONTACT)}<br>${esc(ADDRESS)}</span></div>
</div>
</body>
</html>`;
}

/** Every bit of text in a section. */
function strings(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === "object") return Object.values(v).flatMap(strings);
  return [];
}

/** What Review says about a sheet. */
export function checkSheet(sheet: SheetDoc): { level: "error" | "warn"; uid?: string; message: string }[] {
  const out: { level: "error" | "warn"; uid?: string; message: string }[] = [];
  const PLACE = /\[[^\]]*\]/;
  if (!sheet.sections.some((s) => s.type === "hero")) out.push({ level: "warn", message: "Add a title band, so the sheet says what it is." });
  for (const s of sheet.sections) {
    const words = strings(s.data).join("\n");
    if (s.type === "note") out.push({ level: "warn", uid: s.uid, message: `Team note: ${String((s.data as { x?: string }).x ?? "").slice(0, 120)}` });
    else if (PLACE.test(words)) out.push({ level: "error", uid: s.uid, message: "Replace the words in [brackets]." });
  }
  const figures = sheet.sections.some((s) => s.type === "stats" || s.type === "table" || s.type === "zones");
  if (figures && !sheet.sections.some((s) => s.type === "sources")) out.push({ level: "warn", message: "This sheet has figures and no sources. Add a Sources section." });
  return out;
}
