/*
  The brand library: Agenics' icons, badges, illustrations, logos and email banners in one
  place, each in the tone that suits the ground it sits on. The files are in
  public/brand/library; catalog.json names and tags them. The same list feeds the picture
  pickers in Page and Email, so what is here is what can be used.
*/

import catalog from "./catalog.json";
import { BRAND_GRAPHICS } from "../photos";

/** The color of the drawing: navy for white and light grounds, white for navy. */
export type Tone = "navy" | "white";
export type Ground = "white" | "light" | "navy";
export const GROUNDS: { id: Ground; label: string; color: string; tone: Tone }[] = [
  { id: "white", label: "White", color: "#FFFFFF", tone: "navy" },
  { id: "light", label: "Light gray", color: "#F2F2F3", tone: "navy" },
  { id: "navy", label: "Navy", color: "#004278", tone: "white" },
];

export type AssetKind = "illustration" | "icon" | "banner" | "logo";
export interface BrandAsset {
  id: string;
  kind: AssetKind;
  group: string;
  label: string;
  tags: string[];
  /** The picture per tone. An asset with one tone only shows on the grounds that suit it. */
  png: Partial<Record<Tone, string>>;
  svg?: Partial<Record<Tone, string>>;
  w: number;
  h: number;
  /** The file name to save it under, without tone or extension. */
  file: string;
}

const B = "/brand/library";

const art: BrandAsset[] = catalog.art.map((a) => ({
  id: `art:${a.key}`,
  kind: "illustration",
  group: "Illustrations",
  label: a.label,
  tags: a.tags,
  png: { navy: `${B}/art/navy/${a.key}.png`, white: `${B}/art/white/${a.key}.png` },
  svg: { navy: `${B}/art/navy/${a.key}.svg`, white: `${B}/art/white/${a.key}.svg` },
  w: 600,
  h: 600,
  file: `agenics-${a.key}`,
}));

const icons: BrandAsset[] = catalog.icons.map((i) => ({
  id: `icon:${i.key}`,
  kind: "icon",
  group: i.group,
  label: i.label,
  tags: i.tags,
  png: { navy: `${B}/icons/navy/icon-${i.key}.png`, white: `${B}/icons/white/icon-${i.key}.png` },
  w: i.w,
  h: i.h,
  file: `agenics-icon-${i.key}`,
}));

const banners: BrandAsset[] = catalog.banners.map((b) => ({
  id: `banner:${b.key}`,
  kind: "banner",
  group: "Email banners",
  label: b.label,
  tags: b.tags,
  png: { navy: `${B}/banners/${b.file}` },
  w: b.w,
  h: b.h,
  file: `agenics-${b.key}`,
}));

/** Product and company logos: each has a color version and, for most, a white one. */
const logos: BrandAsset[] = (() => {
  const out = new Map<string, BrandAsset>();
  const add = (label: string, tone: Tone, src: string, w: number, h: number) => {
    const name = label.replace(/, white$/, "");
    const cur = out.get(name) ?? { id: `logo:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, kind: "logo" as const, group: "Logos", label: name, tags: ["logo", "wordmark", ...name.toLowerCase().split(" ")], png: {}, w, h, file: `agenics-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` };
    cur.png[tone] = src;
    out.set(name, cur);
  };
  add("Agenics Labs logo", "navy", "/brand/agenics-logo-color.svg", 600, 220);
  add("Agenics Labs logo", "white", "/brand/agenics-logo-reversed-cyan.svg", 600, 220);
  for (const g of BRAND_GRAPHICS) if (/logo/i.test(g.label)) add(g.label, g.dark ? "white" : "navy", g.src, g.w, g.h);
  return [...out.values()];
})();

export const BRAND_ASSETS: BrandAsset[] = [...art, ...icons, ...logos, ...banners];
export const BRAND_GROUPS = [...new Set(BRAND_ASSETS.map((a) => a.group))];

/** The picture to show on a ground, or nothing when the asset has no version for it. */
export const shownOn = (a: BrandAsset, ground: Ground): string | undefined => a.png[GROUNDS.find((g) => g.id === ground)!.tone] ?? (a.kind === "banner" ? a.png.navy : undefined);

/** Every word typed must be in the name, a tag or the group. */
export function findAssets(q: string, group: string, ground: Ground): BrandAsset[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return BRAND_ASSETS.filter((a) => (!group || a.group === group) && shownOn(a, ground) && words.every((w) => `${a.label} ${a.tags.join(" ")} ${a.group}`.toLowerCase().includes(w)));
}

/** Words that find something, offered when a search finds nothing. */
export const SEARCH_IDEAS = ["water", "24", "patient", "mail-in", "results", "badge"];

/* ------------------------------------------------------------------ */
/* Backgrounds: drawn, not stored                                      */
/* ------------------------------------------------------------------ */

export const PATTERNS = [
  { id: "rings", label: "Rings" },
  { id: "ripples", label: "Ripples" },
  { id: "dots", label: "Dots" },
  { id: "waves", label: "Waves" },
] as const;
export type Pattern = (typeof PATTERNS)[number]["id"];
export const BG_SIZES = [
  { id: "square", label: "Square", w: 1080, h: 1080 },
  { id: "wide", label: "Slide", w: 1920, h: 1080 },
  { id: "story", label: "Story", w: 1080, h: 1920 },
] as const;

/** A pattern background: the ground, with quiet line work to one side. */
export function drawBackground(ctx: CanvasRenderingContext2D, kind: Pattern, W: number, H: number, ground: Ground) {
  const g = GROUNDS.find((x) => x.id === ground)!;
  const m = Math.min(W, H);
  const wide = W > H * 1.2;
  ctx.fillStyle = g.color;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  const mark = ground === "navy" ? "rgba(0,187,242,0.28)" : "rgba(0,66,120,0.13)";
  ctx.strokeStyle = mark;
  ctx.fillStyle = mark;
  if (kind === "ripples") {
    const cx = W * 0.92;
    const cy = H * 0.5;
    ctx.lineWidth = m * 0.012;
    for (let r = m * 0.12; r < Math.max(W, H) * 1.1; r += m * 0.085) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (kind === "dots") {
    const step = m * 0.06;
    const rad = m * 0.006;
    for (let y = step / 2; y < H; y += step)
      for (let x = W * 0.45 + step / 2; x < W; x += step) {
        ctx.globalAlpha = Math.min(1, (x - W * 0.45) / (W * 0.5));
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
  } else if (kind === "waves") {
    ctx.lineWidth = m * 0.01;
    for (let i = 0; i < 7; i++) {
      const y0 = H * 0.55 + i * m * 0.06;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = y0 + Math.sin(x / (m * 0.16) + i * 0.7) * m * 0.03;
        if (x) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    ctx.lineWidth = m * 0.03;
    const cx = W - m * 0.06;
    const cy = wide ? H * 0.5 : m * 0.1;
    for (const r of [0.16, 0.27, 0.38]) {
      ctx.beginPath();
      ctx.arc(cx, cy, m * r * (wide ? 1.25 : 1), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
