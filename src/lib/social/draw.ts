import type { GraphicDoc } from "../types";

/*
  Social graphics, drawn straight onto a canvas. One function draws a graphic at any size, and
  the editor and the PNG download both call it, so what you see is the file you get.

  Colors follow the Corporate Graphic Standards: navy and cyan. Cyan is a line, a mark or words
  on navy; it is never words on white or light gray.
*/

export const SIZES = [
  { id: "square", label: "Square", use: "Instagram and LinkedIn feed", w: 1080, h: 1080 },
  { id: "portrait", label: "Portrait", use: "Instagram feed, tallest", w: 1080, h: 1350 },
  { id: "landscape", label: "Landscape", use: "LinkedIn link and feed", w: 1200, h: 627 },
] as const;
export type SizeId = (typeof SIZES)[number]["id"];
export const sizeOf = (id: SizeId) => SIZES.find((s) => s.id === id) ?? SIZES[0];

export const LAYOUTS = [
  { id: "headline", label: "Headline", use: "One idea in a few words" },
  { id: "stat", label: "Big number", use: "A figure and what it counts" },
  { id: "quote", label: "Quote", use: "A line someone says" },
  { id: "steps", label: "Steps", use: "Up to four short steps" },
] as const;

export const THEMES = [
  { id: "navy", label: "Navy" },
  { id: "white", label: "White" },
  { id: "light", label: "Light gray" },
] as const;

const C = { navy: "#004278", cyan: "#00BBF2", white: "#FFFFFF", light: "#F2F2F3", charcoal: "#4A4A4C", gray: "#646B70", onNavy: "#B6C8DC" };
const HEAD = "Tahoma, Geneva, Verdana, sans-serif";
const BODY = '"Trebuchet MS", "Lucida Grande", Tahoma, sans-serif';

interface Ink {
  bg: string;
  head: string;
  body: string;
  eyebrow: string;
  mark: string;
}
const INK: Record<GraphicDoc["theme"], Ink> = {
  navy: { bg: C.navy, head: C.white, body: C.onNavy, eyebrow: C.cyan, mark: C.cyan },
  white: { bg: C.white, head: C.navy, body: C.charcoal, eyebrow: C.navy, mark: C.navy },
  light: { bg: C.light, head: C.navy, body: C.charcoal, eyebrow: C.navy, mark: C.navy },
};

type Ctx = CanvasRenderingContext2D;

/** Break text into lines that fit a width. Line breaks typed by the person are kept. */
function wrap(ctx: Ctx, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out.filter((l, i, all) => l || (i > 0 && i < all.length - 1));
}

/** The largest size, from `from` down to `to`, at which the text fits the box. */
function fit(ctx: Ctx, text: string, font: (px: number) => string, box: { w: number; h: number }, from: number, to: number, lead = 1.14) {
  let px = from;
  for (; px > to; px -= 2) {
    ctx.font = font(px);
    const lines = wrap(ctx, text, box.w);
    if (lines.length * px * lead <= box.h && lines.every((l) => ctx.measureText(l).width <= box.w)) return { px, lines, ok: true };
  }
  ctx.font = font(to);
  const lines = wrap(ctx, text, box.w);
  return { px: to, lines, ok: lines.length * to * lead <= box.h && lines.every((l) => ctx.measureText(l).width <= box.w) };
}

function lines(ctx: Ctx, ls: string[], x: number, y: number, px: number, lead: number) {
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * px * lead));
  return y + ls.length * px * lead;
}

function spaced(ctx: Ctx, text: string, x: number, y: number, gap: number) {
  let at = x;
  for (const ch of text) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + gap;
  }
}

export interface Logos {
  /** The reversed logo, for navy. */
  dark?: CanvasImageSource & { width: number; height: number };
  /** The color logo, for white and light gray. */
  light?: CanvasImageSource & { width: number; height: number };
  /** The graphic's photo, once it has loaded. */
  photo?: CanvasImageSource & { width: number; height: number };
}

/** Fill a box with a picture, cropped from its middle, as object-fit: cover does. */
function cover(ctx: Ctx, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

/**
 * Draw a graphic to fill a w × h canvas. Returns false when the words don't fit even at the
 * smallest size, so the editor can say so.
 */
export function drawGraphic(ctx: Ctx, g: GraphicDoc, w: number, h: number, logos: Logos = {}): boolean {
  const photo = g.photo && g.photoPlace && logos.photo && logos.photo.width ? logos.photo : undefined;
  const behind = !!photo && g.photoPlace === "behind";
  const beside = !!photo && g.photoPlace === "beside";
  // Words on a photo are always white on a navy wash, whatever background was picked
  const ink = behind ? INK.navy : (INK[g.theme] ?? INK.navy);
  const u = Math.min(w, h) / 1080; // one unit: a pixel on the square size
  const pad = Math.round(84 * u);
  const bar = Math.round(16 * u);
  let ok = true;
  ctx.save();
  ctx.textBaseline = "top";
  ctx.fillStyle = ink.bg;
  ctx.fillRect(0, 0, w, h);
  // Beside the words: the photo takes the right side of a wide graphic, the top of a tall one
  const wide = w > h * 1.2;
  const sideW = beside && wide ? Math.round(w * 0.4) : 0;
  const topH = beside && !wide ? Math.round(h * 0.4) : 0;
  if (photo && behind) {
    cover(ctx, photo, 0, 0, w, h);
    ctx.fillStyle = "rgba(0, 66, 120, 0.82)";
    ctx.fillRect(0, 0, w, h);
  } else if (photo && sideW) cover(ctx, photo, w - sideW, 0, sideW, h);
  else if (photo && topH) cover(ctx, photo, 0, 0, w, topH);
  // The cyan line across the top
  ctx.fillStyle = C.cyan;
  ctx.fillRect(0, 0, w, bar);
  const right = w - sideW - pad;

  // Footer: logo left, site right
  const logo = g.theme === "navy" ? logos.dark : logos.light;
  const logoH = Math.round(64 * u);
  const footY = h - pad - logoH;
  if (logo && logo.width) ctx.drawImage(logo, pad, footY, (logo.width / logo.height) * logoH, logoH);
  ctx.fillStyle = ink.body;
  ctx.font = `bold ${Math.round(26 * u)}px ${HEAD}`;
  ctx.textAlign = "right";
  ctx.fillText("agenics.com", right, footY + logoH / 2 - 13 * u);
  ctx.textAlign = "left";

  // The words sit in the middle of the space above the footer. They are laid out twice: once
  // unseen to learn their height, then for real, moved down by half of what is left over.
  const top = topH ? topH + Math.round(56 * u) : pad + Math.round(24 * u);
  const floor = footY - Math.round(48 * u);
  const head = (px: number) => `bold ${px}px ${HEAD}`;
  const body = (px: number) => `${px}px ${BODY}`;
  const big = g.big.trim();
  const line = g.line.trim();
  const bw = right - pad;

  const words = (y0: number): number => {
    let y = y0;
    if (g.eyebrow.trim()) {
      ctx.fillStyle = ink.eyebrow;
      ctx.font = `bold ${Math.round(28 * u)}px ${HEAD}`;
      spaced(ctx, g.eyebrow.trim().toUpperCase(), pad, y, 4 * u);
      y += Math.round(64 * u);
    }
    const room = floor - top - (y - y0);
    if (g.layout === "stat") {
      const n = fit(ctx, big, head, { w: bw, h: room * 0.55 }, Math.round(300 * u), Math.round(88 * u), 1);
      ok = ok && n.ok;
      ctx.fillStyle = ink.head;
      ctx.font = head(n.px);
      y = lines(ctx, n.lines, pad, y, n.px, 1) + Math.round(20 * u);
      ctx.fillStyle = C.cyan;
      ctx.fillRect(pad, y, Math.round(120 * u), Math.round(8 * u));
      y += Math.round(40 * u);
      const t = fit(ctx, line, body, { w: bw, h: Math.max(0, room - (y - y0)) }, Math.round(54 * u), Math.round(26 * u), 1.3);
      ok = ok && t.ok;
      ctx.fillStyle = ink.body;
      ctx.font = body(t.px);
      return lines(ctx, t.lines, pad, y, t.px, 1.3);
    }
    if (g.layout === "steps") {
      const t = fit(ctx, big, head, { w: bw, h: room * 0.34 }, Math.round(76 * u), Math.round(44 * u));
      ok = ok && t.ok;
      ctx.fillStyle = ink.head;
      ctx.font = head(t.px);
      y = lines(ctx, t.lines, pad, y, t.px, 1.14) + Math.round(36 * u);
      const all = line.split("|").map((s) => s.trim()).filter(Boolean);
      const steps = all.slice(0, 4);
      if (all.length > 4) ok = false;
      const left = Math.max(0, floor - top - (y - y0));
      const r = Math.min(Math.round(34 * u), left / Math.max(1, steps.length) / 2.6);
      const gap = Math.min(r * 2.9, left / Math.max(1, steps.length));
      steps.forEach((s, i) => {
        const cy = y + i * gap + r;
        ctx.fillStyle = C.cyan;
        ctx.beginPath();
        ctx.arc(pad + r, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.navy;
        ctx.font = head(Math.round(r * 1.05));
        ctx.textAlign = "center";
        ctx.fillText(String(i + 1), pad + r, cy - r * 0.55);
        ctx.textAlign = "left";
        const st = fit(ctx, s, body, { w: bw - r * 3, h: gap }, Math.round(r * 1.25), Math.round(r * 0.8), 1.15);
        ok = ok && st.ok;
        ctx.fillStyle = ink.head;
        ctx.font = body(st.px);
        lines(ctx, st.lines, pad + r * 3, cy - (st.lines.length * st.px * 1.15) / 2, st.px, 1.15);
      });
      return y + Math.max(0, steps.length - 1) * gap + r * 2;
    }
    if (g.layout === "quote") {
      // The opening mark is cyan on navy and navy on a light background
      const q = Math.round(150 * u);
      ctx.fillStyle = ink.mark;
      ctx.font = head(q);
      ctx.fillText("\u201C", pad - q * 0.04, y - q * 0.12);
      y += Math.round(q * 0.62);
    }
    const lineH = line ? Math.round(150 * u) : 0;
    const t = fit(ctx, big, head, { w: bw, h: Math.max(0, floor - top - (y - y0) - lineH) }, Math.round((g.layout === "quote" ? 84 : 104) * u), Math.round(44 * u));
    ok = ok && t.ok;
    ctx.fillStyle = ink.head;
    ctx.font = head(t.px);
    y = lines(ctx, t.lines, pad, y, t.px, 1.14);
    if (line) {
      y += Math.round(28 * u);
      const s = fit(ctx, line, body, { w: bw, h: Math.max(0, floor - top - (y - y0)) }, Math.round(42 * u), Math.round(28 * u), 1.3);
      ok = ok && s.ok;
      ctx.fillStyle = ink.body;
      ctx.font = body(s.px);
      y = lines(ctx, s.lines, pad, y, s.px, 1.3);
    }
    return y;
  };

  ctx.globalAlpha = 0;
  const used = words(top) - top;
  ctx.globalAlpha = 1;
  ok = true;
  words(top + Math.max(0, Math.round((floor - top - used) / 2)));
  ctx.restore();
  return ok;
}

/** What Review says about a graphic, apart from fit. */
export function checkGraphic(g: GraphicDoc): { level: "error" | "warn"; message: string }[] {
  const out: { level: "error" | "warn"; message: string }[] = [];
  const PLACE = /\[[^\]]*\]/;
  if (!g.big.trim()) out.push({ level: "error", message: "Add the main words." });
  if ([g.eyebrow, g.big, g.line, g.caption].some((t) => PLACE.test(t))) out.push({ level: "error", message: "Replace the words in [brackets]." });
  if (!g.caption.trim()) out.push({ level: "warn", message: "Add a caption. It is the post's text, and what a screen reader has to go on." });
  else if (g.caption.length > 2200) out.push({ level: "warn", message: `The caption is ${g.caption.length} characters. Instagram stops at 2,200.` });
  if (g.eyebrow.length > 36) out.push({ level: "warn", message: "The label is long. Keep it to a few words." });
  if (g.photoPlace && !(g.photo?.src || g.photo?.id)) out.push({ level: "error", message: "Pick a photo, or set Photo to No photo." });
  if (g.photoPlace && (g.photo?.src || g.photo?.id) && !g.photo?.alt.trim()) out.push({ level: "warn", message: "Describe the photo. Instagram and LinkedIn both take a description for people who can't see it." });
  return out;
}

export const graphicFile = (g: GraphicDoc, size: SizeId) =>
  `agenics-${(g.name || "graphic").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "graphic"}-${size}.png`;
