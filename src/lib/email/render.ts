import type { EmailBg, EmailBlock, EmailDoc, EmailImage, EmailLink } from "../types";
import { bgOf } from "./blocks";

/*
  Email HTML. Tables and inline styles only, 600 pixels wide, the way Agenics' own emails are
  built, so it holds up in Outlook, Gmail and Apple Mail. One small style block in the head
  makes it fit a phone (columns stack, side padding shrinks); clients that drop it still show a
  readable 600-pixel email.

  Type follows the brand guide for email: Tahoma in place of Raleway for headlines and buttons,
  Trebuchet MS in place of Neue Kabel for body text. Text colors: Navy headlines and Charcoal
  body on light backgrounds; white headlines and a light blue-gray on navy. Cyan is used for
  lines, dots and the button, and as text only on navy (it is too light to read on white).
*/

export const EMAIL_WIDTH = 600;
export const LOGO_URL =
  "https://images.squarespace-cdn.com/content/v1/571ade7ac2ea511fcc01e5c6/1556484384388-ZBY8F9X901E45REUA1ZK/agenics_logo_2019_hor.png?format=1500w";
export const AGENICS = {
  tagline: "The trusted provider of water testing and analytics for the healthcare industry.",
  phone: "(719) 466-5592",
  tel: "tel:+17194665592",
  site: "agenics.com",
  siteUrl: "https://www.agenics.com/",
  address: "835 Highway 105, Palmer Lake, CO 80133",
};

const HEAD = "font-family: Tahoma, Geneva, sans-serif;";
const BODY = "font-family: 'Trebuchet MS', 'Lucida Grande', sans-serif;";
const C = {
  navy: "#004278",
  cyan: "#00BBF2",
  charcoal: "#4A4A4C",
  gray: "#646B70",
  light: "#F7F9FB",
  tint: "#E0F7FD",
  line: "#E8EAED",
  onNavy: "#B6C8DC",
  navyLine: "#2B5F8E",
  fine: "#646B70",
};

type Ink = { bg: string; head: string; body: string; soft: string; eyebrow: string; line: string; link: string };
const INK: Record<EmailBg, Ink> = {
  white: { bg: "#FFFFFF", head: C.navy, body: C.charcoal, soft: C.gray, eyebrow: C.navy, line: C.line, link: C.navy },
  gray: { bg: C.light, head: C.navy, body: C.charcoal, soft: C.gray, eyebrow: C.navy, line: C.line, link: C.navy },
  navy: { bg: C.navy, head: "#FFFFFF", body: C.onNavy, soft: C.onNavy, eyebrow: C.cyan, line: C.navyLine, link: C.cyan },
};

export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
/** Where a link in body text goes. Set per block while an email renders, so tracked links get their tags. */
let hrefNow: (url: string) => string = (url) => url;
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
/**
 * Text as typed: line breaks kept, **words** between two pairs of stars set bold, and
 * [words](address) made a link. The link takes the color of the text around it and is
 * underlined, so it reads on white, gray and navy alike.
 */
const txt = (s: unknown) =>
  esc(String(s ?? "").trim())
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => `<a href="${esc(hrefNow(unesc(url)))}" target="_blank" style="color: inherit; text-decoration: underline; font-weight: bold;">${label}</a>`)
    .replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");
const has = (s: unknown) => typeof s === "string" && s.trim() !== "";
const TABLE = 'role="presentation" cellspacing="0" cellpadding="0" border="0"';
const TCSS = "border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt;";

export interface RenderOptions {
  /** The editor: every block is clickable and an empty picture shows where it goes. */
  editor?: boolean;
  selected?: string | null;
  /** Blocks a teammate holds: block id to their name. Shown on the block in the editor. */
  held?: Record<string, string>;
  /** Open comments per block: shown as a small count on the block in the editor. */
  noted?: Record<string, number>;
  /** Where a picture is: its web address, an upload's address in this browser, or "" if none. */
  src?: (img: EmailImage) => string;
  /** The address a link goes to, once tracking is added (button links only). */
  href?: (url: string, block: EmailBlock, role: "primary" | "second" | "photo" | "story") => string;
  /** For builder files like /brand/kit/…: the site that serves them. */
  origin?: string;
}

interface Ctx extends RenderOptions {
  src: (img: EmailImage) => string;
  href: NonNullable<RenderOptions["href"]>;
}

function button(ctx: Ctx, b: EmailBlock, link: EmailLink | undefined, second: EmailLink | undefined, bg: EmailBg) {
  const items: string[] = [];
  if (link && has(link.label)) {
    items.push(
      `<td style="border-radius: 4px; background-color: ${C.cyan};"><a href="${esc(ctx.href(link.url, b, "primary"))}" target="_blank" style="${HEAD} font-size: 14px; font-weight: bold; color: ${C.navy}; text-decoration: none; display: inline-block; padding: 14px 32px; letter-spacing: 0.5px;">${esc(link.label)}</a></td>`,
    );
  }
  if (second && has(second.label)) {
    const ink = bg === "navy" ? "#FFFFFF" : C.navy;
    if (items.length) items.push('<td width="12" style="font-size: 0; line-height: 0;">&nbsp;</td>');
    items.push(
      `<td style="border-radius: 4px; border: 2px solid ${ink};"><a href="${esc(ctx.href(second.url, b, "second"))}" target="_blank" style="${HEAD} font-size: 14px; font-weight: bold; color: ${ink}; text-decoration: none; display: inline-block; padding: 12px 28px; letter-spacing: 0.5px;">${esc(second.label)}</a></td>`,
    );
  }
  if (!items.length) return "";
  return `<table ${TABLE} style="${TCSS}"><tr>${items.join("")}</tr></table>`;
}

function eyebrow(text: unknown, ink: Ink, size = 12, pb = 10) {
  if (!has(text)) return "";
  return `<tr><td style="${HEAD} font-size: ${size}px; line-height: ${size + 6}px; font-weight: bold; color: ${ink.eyebrow}; letter-spacing: 2px; text-transform: uppercase; padding-bottom: ${pb}px;">${txt(text)}</td></tr>`;
}

function picture(ctx: Ctx, img: EmailImage | undefined, width: number, link: string | undefined, b: EmailBlock, role: "photo" | "story") {
  const src = img ? ctx.src(img) : "";
  if (!src) {
    if (!ctx.editor) return "";
    return `<div style="${BODY} width: 100%; height: ${Math.round(width / 2.4)}px; background: #E2E2E3; color: ${C.gray}; font-size: 14px; line-height: ${Math.round(width / 2.4)}px; text-align: center;">Add a picture</div>`;
  }
  const tag = `<img src="${esc(src)}" width="${width}" alt="${esc(img?.alt)}" style="display: block; width: 100%; max-width: ${width}px; height: auto; border: 0;">`;
  return has(link) ? `<a href="${esc(ctx.href(String(link), b, role))}" target="_blank">${tag}</a>` : tag;
}

function dots(items: unknown, ink: Ink, color: string) {
  const list = (Array.isArray(items) ? items : []).filter(has);
  if (!list.length) return "";
  const rows = list
    .map(
      (t, i) =>
        `<tr><td width="20" valign="top" style="${BODY} font-size: 15px; line-height: 24px; color: ${C.cyan}; font-weight: bold; padding-bottom: ${i === list.length - 1 ? 0 : 10}px;">&#8226;</td><td valign="top" style="${BODY} font-size: 15px; line-height: 24px; color: ${color}; padding-bottom: ${i === list.length - 1 ? 0 : 10}px;">${txt(t)}</td></tr>`,
    )
    .join("");
  void ink;
  return `<table ${TABLE} width="100%" style="${TCSS}">${rows}</table>`;
}

const paras = (text: unknown, ink: Ink, size = 15, lh = 25) =>
  String(text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i, all) => `<tr><td style="${BODY} font-size: ${size}px; line-height: ${lh}px; color: ${ink.body}; padding-bottom: ${i === all.length - 1 ? 0 : 16}px;">${txt(p)}</td></tr>`)
    .join("");

/** The inside of a block: rows of one inner table. */
function inner(ctx: Ctx, b: EmailBlock, ink: Ink, bg: EmailBg): string {
  const d = b.data as Record<string, unknown>;
  const link = d.button as EmailLink | undefined;
  const second = d.second as EmailLink | undefined;
  switch (b.type) {
    case "intro":
      return (
        eyebrow(d.eyebrow, ink, 13, 14) +
        `<tr><td class="agx-h1" style="${HEAD} font-size: 28px; line-height: 36px; font-weight: bold; color: #FFFFFF; padding-bottom: 18px;">${txt(d.headline)}</td></tr>` +
        (has(d.lead) ? `<tr><td style="${BODY} font-size: 16px; line-height: 26px; color: ${C.onNavy}; padding-bottom: ${link && has(link.label) ? 32 : 0}px;">${txt(d.lead)}</td></tr>` : "") +
        // A note with no button ends on its lead
        (link && has(link.label) ? `<tr><td>${button(ctx, b, link, undefined, "navy")}</td></tr>` : "")
      );
    case "logo":
      return `<tr><td><a href="${AGENICS.siteUrl}" target="_blank"><img src="${LOGO_URL}" width="150" alt="Agenics Labs" style="display: block; width: 150px; height: auto; border: 0;"></a></td></tr>`;
    case "say":
      // Cyan 12% tint with navy words: cyan itself is never text on a light background
      return `<tr><td style="background-color: ${C.tint}; border-left: 4px solid ${C.cyan}; padding: 16px 20px;">${
        has(d.label) ? `<div style="${HEAD} font-size: 11px; line-height: 16px; font-weight: bold; color: ${C.navy}; letter-spacing: 2px; text-transform: uppercase; padding-bottom: 6px;">${txt(d.label)}</div>` : ""
      }<div style="${BODY} font-size: 16px; line-height: 25px; color: ${C.navy};">${txt(d.text)}</div></td></tr>`;
    case "signature":
      return (
        `<tr><td style="${HEAD} font-size: 15px; line-height: 22px; font-weight: bold; color: ${ink.head};">${txt(d.name)}</td></tr>` +
        (has(d.title) ? `<tr><td style="${BODY} font-size: 14px; line-height: 21px; color: ${ink.soft};">${txt(d.title)}</td></tr>` : "") +
        (has(d.contact) ? `<tr><td style="${BODY} font-size: 14px; line-height: 21px; color: ${ink.soft};">${txt(d.contact)}</td></tr>` : "")
      );
    case "heading":
      return eyebrow(d.eyebrow, ink) + `<tr><td class="agx-h2" style="${HEAD} font-size: 22px; line-height: 30px; font-weight: bold; color: ${ink.head};">${txt(d.headline)}</td></tr>`;
    case "text":
      return paras(d.text, ink);
    case "bullets":
      return (has(d.lead) ? paras(d.lead, ink).replace(/padding-bottom: 0px;/, "padding-bottom: 14px;") : "") + `<tr><td>${dots(d.items, ink, ink.body)}</td></tr>`;
    case "stat":
      return `<tr><td><table ${TABLE} width="100%" style="${TCSS}"><tr>
<td class="agx-stack" width="150" valign="middle" style="padding-right: 20px;">
<div style="${HEAD} font-size: 11px; line-height: 16px; font-weight: bold; color: ${ink.eyebrow}; letter-spacing: 2px; text-transform: uppercase;">${txt(d.label)}</div>
<div style="${HEAD} font-size: 38px; line-height: 46px; font-weight: bold; color: ${ink.head};">${txt(d.value)}</div>
<div style="${HEAD} font-size: 13px; line-height: 18px; font-weight: bold; color: ${ink.soft};">${txt(d.unit)}</div></td>
<td class="agx-stack agx-statnote" valign="middle" style="border-left: 1px solid ${ink.line}; padding: 4px 0 4px 28px; ${BODY} font-size: 14px; line-height: 22px; color: ${ink.body};">${txt(d.text)}</td>
</tr></table></td></tr>`;
    case "features": {
      const items = (d.items as { title?: string; text?: string; icon?: string }[]) ?? [];
      return items
        .map((it, i) => {
          const pad = i === items.length - 1 ? 0 : 20;
          const icon = has(it.icon) ? ctx.src({ src: it.icon, alt: "" }) : "";
          return `<tr><td style="padding-bottom: ${pad}px;"><table ${TABLE} width="100%" style="${TCSS}"><tr>${
            icon ? `<td width="44" valign="top" style="padding-top: 2px;"><img src="${esc(icon)}" width="28" alt="" style="display: block; width: 28px; height: auto; border: 0;"></td>` : ""
          }<td valign="top"><div style="${HEAD} font-size: 15px; line-height: 22px; font-weight: bold; color: ${ink.head}; padding-bottom: 4px;">${txt(it.title)}</div><div style="${BODY} font-size: 14px; line-height: 22px; color: ${ink.soft};">${txt(it.text)}</div></td></tr></table></td></tr>`;
        })
        .join("");
    }
    case "columns": {
      const items = ((d.items as { title?: string; text?: string }[]) ?? []).slice(0, 3);
      const w = Math.floor(100 / Math.max(1, items.length));
      const cells = items
        .map(
          (it) =>
            `<td class="agx-col" width="${w}%" valign="top" style="padding: 0 8px;"><table ${TABLE} width="100%" style="${TCSS}"><tr><td style="border-top: 3px solid ${C.cyan}; padding-top: 12px; ${HEAD} font-size: 13px; line-height: 19px; font-weight: bold; color: ${ink.head}; padding-bottom: 6px;">${txt(it.title)}</td></tr><tr><td style="${BODY} font-size: 13px; line-height: 20px; color: ${ink.soft};">${txt(it.text)}</td></tr></table></td>`,
        )
        .join("");
      return `<tr><td><table ${TABLE} width="100%" style="${TCSS}"><tr>${cells}</tr></table></td></tr>`;
    }
    case "quote":
      return `<tr><td style="border-left: 3px solid ${C.cyan}; padding: 2px 0 2px 16px; ${BODY} font-size: 16px; line-height: 26px; color: ${ink.head};">${txt(d.text)}</td></tr>`;
    case "story": {
      const l = d.link as EmailLink | undefined;
      const url = l?.url;
      return (
        (picture(ctx, d.image as EmailImage, 504, url, b, "story") ? `<tr><td style="padding-bottom: 16px;">${picture(ctx, d.image as EmailImage, 504, url, b, "story")}</td></tr>` : "") +
        eyebrow(d.eyebrow, ink, 11, 6) +
        `<tr><td style="${HEAD} font-size: 18px; line-height: 25px; font-weight: bold; color: ${ink.head}; padding-bottom: 8px;">${txt(d.title)}</td></tr>` +
        (has(d.text) ? `<tr><td style="${BODY} font-size: 14px; line-height: 22px; color: ${ink.body}; padding-bottom: 10px;">${txt(d.text)}</td></tr>` : "") +
        (l && has(l.label) ? `<tr><td><a href="${esc(ctx.href(l.url, b, "primary"))}" target="_blank" style="${HEAD} font-size: 14px; font-weight: bold; color: ${ink.link}; text-decoration: none;">${esc(l.label)}</a></td></tr>` : "")
      );
    }
    case "details": {
      const rows = (d.rows as { label?: string; value?: string }[]) ?? [];
      return `<tr><td><table ${TABLE} width="100%" style="${TCSS}">${rows
        .map(
          (r, i) =>
            `<tr><td width="110" valign="top" style="${HEAD} font-size: 12px; line-height: 22px; font-weight: bold; color: ${ink.eyebrow}; letter-spacing: 1px; text-transform: uppercase; padding: 10px 12px 10px 0; ${i ? `border-top: 1px solid ${ink.line};` : ""}">${txt(r.label)}</td><td valign="top" style="${BODY} font-size: 15px; line-height: 22px; color: ${ink.head}; padding: 10px 0; ${i ? `border-top: 1px solid ${ink.line};` : ""}">${txt(r.value)}</td></tr>`,
        )
        .join("")}</table></td></tr>`;
    }
    case "button":
      return `<tr><td>${button(ctx, b, link, second, bg)}</td></tr>`;
    case "image": {
      const pic = picture(ctx, d.image as EmailImage, 504, d.link as string, b, "photo");
      return (pic ? `<tr><td>${pic}</td></tr>` : "") + (has(d.caption) ? `<tr><td style="${BODY} font-size: 12px; line-height: 18px; color: ${ink.soft}; padding-top: 8px;">${txt(d.caption)}</td></tr>` : "");
    }
    case "divider":
      return `<tr><td style="border-top: 1px solid ${ink.line}; font-size: 0; line-height: 0;">&nbsp;</td></tr>`;
    case "closing":
      return (
        eyebrow(d.eyebrow, ink) +
        `<tr><td class="agx-h2" style="${HEAD} font-size: 24px; line-height: 32px; font-weight: bold; color: #FFFFFF; padding-bottom: 14px;">${txt(d.headline)}</td></tr>` +
        (has(d.text) ? `<tr><td style="${BODY} font-size: 15px; line-height: 25px; color: ${C.onNavy}; padding-bottom: 22px;">${txt(d.text)}</td></tr>` : "") +
        ((d.items as string[] | undefined)?.some(has) ? `<tr><td style="padding-bottom: 26px;">${dots(d.items, ink, "#FFFFFF")}</td></tr>` : "") +
        `<tr><td>${button(ctx, b, link, second, "navy")}</td></tr>`
      );
    case "footer": {
      const mid = "text-align: center;";
      return (
        `<tr><td align="center" style="padding-bottom: 14px;"><a href="${AGENICS.siteUrl}" target="_blank"><img src="${LOGO_URL}" width="130" alt="Agenics Labs" style="display: block; width: 130px; height: auto; border: 0; margin: 0 auto;"></a></td></tr>` +
        `<tr><td style="${mid} ${BODY} font-size: 13px; line-height: 20px; color: ${C.gray}; padding-bottom: 12px;">${esc(AGENICS.tagline)}</td></tr>` +
        `<tr><td style="${mid} ${BODY} font-size: 13px; line-height: 20px; padding-bottom: 12px;"><a href="${AGENICS.tel}" style="color: ${C.gray}; text-decoration: none;">${esc(AGENICS.phone)}</a> <span style="color: #B6B7BA;">&nbsp;|&nbsp;</span> <a href="${AGENICS.siteUrl}" target="_blank" style="color: ${C.gray}; text-decoration: underline;">${AGENICS.site}</a></td></tr>` +
        `<tr><td style="${mid} ${BODY} font-size: 11px; line-height: 17px; color: ${C.fine}; padding-bottom: 6px;">${esc(AGENICS.address)}</td></tr>` +
        (has(d.reason) ? `<tr><td style="${mid} ${BODY} font-size: 11px; line-height: 17px; color: ${C.fine};">${txt(d.reason)}</td></tr>` : "")
      );
    }
    default:
      return "";
  }
}

/** A name, safe inside a CSS string in a style attribute. */
const cssText = (s: string) => s.replace(/[^\p{L}\p{N} .,_-]/gu, "").slice(0, 40);

/** The bands of the email: one table row per block. */
function rows(email: EmailDoc, ctx: Ctx): string {
  const bs = email.blocks;
  return bs
    .map((b, i) => {
      hrefNow = (url) => ctx.href(url, b, "primary");
      const bg = bgOf(b);
      const holder = ctx.editor ? ctx.held?.[b.uid] : undefined;
      const notes = ctx.editor ? ctx.noted?.[b.uid] ?? 0 : 0;
      const attrs = ctx.editor ? ` data-uid="${b.uid}" class="agx-eb${ctx.selected === b.uid ? " is-sel" : ""}${holder ? " is-held" : ""}${notes ? " has-note" : ""}"${holder || notes ? ` style="${holder ? `--held: '${cssText(holder)} is editing';` : ""}${notes ? `--notes: '${notes} ${notes === 1 ? "comment" : "comments"}';` : ""}"` : ""}` : "";
      if (bg === "photo") {
        const pic = picture(ctx, (b.data as { image?: EmailImage }).image, EMAIL_WIDTH, (b.data as { link?: string }).link, b, "photo");
        if (!pic) return "";
        return `<tr${attrs}><td style="padding: 0; font-size: 0; line-height: 0;">${pic}</td></tr>`;
      }
      if (bg === "cyan") return `<tr${attrs}><td style="background-color: ${C.cyan}; height: 4px; font-size: 0; line-height: 0;">&nbsp;</td></tr>`;
      const tone: EmailBg = bg === "gray" ? "gray" : bg;
      const ink = INK[tone];
      const prev = bs[i - 1] ? bgOf(bs[i - 1]) : null;
      const next = bs[i + 1] ? bgOf(bs[i + 1]) : null;
      const starts = prev !== bg || b.type === "intro" || b.type === "closing" || b.type === "footer";
      const ends = next !== bg || b.type === "intro" || b.type === "closing" || (next && bs[i + 1].type === "closing");
      // Sections breathe at their edges; blocks inside one section sit closer together
      const top = b.type === "footer" ? 36 : b.type === "logo" ? 22 : starts ? 44 : b.type === "heading" ? 20 : 0;
      const bottom = b.type === "footer" ? 32 : b.type === "logo" ? 18 : ends ? 44 : 28;
      const side = b.type === "columns" ? 40 : 48;
      const fill = b.type === "footer" ? C.light : ink.bg;
      const border = b.type === "footer" ? ` border-top: 1px solid ${C.line};` : "";
      return `<tr${attrs}><td class="agx-p" style="background-color: ${fill}; padding: ${top}px ${side}px ${bottom}px ${side}px;${border}"><table ${TABLE} width="100%" style="${TCSS}">${inner(ctx, b, ink, tone)}</table></td></tr>`;
    })
    .join("\n");
}

const PHONE_CSS = `@media only screen and (max-width: 620px) {
  .agx-email { width: 100% !important; }
  .agx-p { padding-left: 24px !important; padding-right: 24px !important; }
  .agx-col { display: block !important; width: 100% !important; padding: 0 0 20px 0 !important; }
  .agx-stack { display: block !important; width: 100% !important; }
  .agx-statnote { border-left: 0 !important; padding: 12px 0 0 0 !important; }
  .agx-h1 { font-size: 24px !important; line-height: 31px !important; }
  .agx-h2 { font-size: 20px !important; line-height: 27px !important; }
}`;

const EDITOR_CSS = `
.agx-eb { cursor: pointer; }
.agx-eb:hover > td { outline: 2px solid ${C.cyan}; outline-offset: -2px; }
.agx-eb.is-sel > td { outline: 3px solid ${C.navy}; outline-offset: -3px; }
.agx-eb.has-note > td { position: relative; }
.agx-eb.has-note > td::before { content: var(--notes); position: absolute; top: 3px; left: 3px; z-index: 2; padding: 3px 9px; background: #FFF3CD; color: #5C4300; border: 1px solid #E0B94A; font: 700 11px/1.3 Arial, sans-serif; border-radius: 999px; }
.agx-eb.is-held { cursor: not-allowed; }
.agx-eb.is-held > td { position: relative; outline: 3px dashed ${C.cyan}; outline-offset: -3px; }
.agx-eb.is-held > td::after { content: var(--held); position: absolute; top: 3px; right: 3px; padding: 4px 10px; background: #fff; color: ${C.navy}; border: 2px solid ${C.navy}; font: 700 12px/1.3 Arial, sans-serif; border-radius: 6px; }`;

/** Preview text: shown by inboxes next to the subject, hidden in the email itself. */
function preheader(text: string) {
  if (!has(text)) return "";
  const pad = "&#847;&zwnj;&nbsp;".repeat(60);
  return `<div style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: #FFFFFF; opacity: 0;">${esc(text)}${pad}</div>`;
}

export function resolveSrc(img: EmailImage, origin = ""): string {
  const s = img?.src?.trim() ?? "";
  if (!s) return "";
  if (s.startsWith("/")) return origin + s;
  return /^https?:\/\//i.test(s) ? s : "";
}

/**
 * The email as HTML. `body` is the part to paste into an email tool's HTML block (like the
 * examples); `doc` is a complete file with the subject as its title.
 */
export function renderEmail(email: EmailDoc, opts: RenderOptions = {}): { body: string; doc: string } {
  const ctx: Ctx = {
    ...opts,
    src: opts.src ?? ((img) => resolveSrc(img, opts.origin ?? "")),
    href: opts.href ?? ((url) => url),
  };
  const table = `<table align="center" class="agx-email" ${TABLE} width="${EMAIL_WIDTH}" style="margin: 0 auto; max-width: ${EMAIL_WIDTH}px; width: 100%; ${TCSS} background-color: #FFFFFF;">\n${rows(email, ctx)}\n</table>`;
  const style = `<style>${PHONE_CSS}${opts.editor ? EDITOR_CSS : ""}</style>`;
  const body = `${style}\n${preheader(email.preview)}\n${table}`;
  const doc = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(email.subject || email.name)}</title>
${style}
</head>
<body style="margin: 0; padding: 0; background-color: #F4F5F7;">
${preheader(email.preview)}
<table ${TABLE} width="100%" style="${TCSS} background-color: #F4F5F7;"><tr><td align="center" style="padding: 24px 0;">
${table}
</td></tr></table>
</body>
</html>
`;
  return { body, doc };
}
