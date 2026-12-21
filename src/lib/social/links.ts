import type { EmailTracking, GraphicDoc } from "../types";
import { EMPTY_INPUT, cleanAddress, finalUrlFor, saveProblems, type LinkInput, type Taxonomy } from "../utm-rules";

/*
  The link that goes with a social post. A graphic has one address; each channel gets its own
  tracked version, built by the same rules as the Agenics UTM Builder, so a visit from the
  LinkedIn post and one from Instagram show up apart in Google Analytics.
*/

export const SOCIAL_CHANNELS = [
  { key: "linkedin", label: "LinkedIn", where: "Paste it in the post." },
  { key: "instagram", label: "Instagram", where: "A link in a caption can't be tapped. Use it as the bio link or a story link." },
] as const;

export const emptySocialTracking = (): EmailTracking => ({ goal: "", audience: "", product: "", initiative: "", timeframe: "" });

const inputFor = (t: EmailTracking, url: string, channel: string): LinkInput => ({
  ...EMPTY_INPUT,
  baseUrl: url,
  goal: t.goal,
  audience: t.audience,
  product: t.product,
  initiative: t.initiative,
  timeframe: t.timeframe,
  channel,
  socialMode: "organic",
  placement: "feed",
  action: "learn_more",
});

export interface SocialLink {
  channel: string;
  label: string;
  where: string;
  url: string;
}

/** The graphic's link as each channel should carry it. Empty when there is no usable address. */
export function socialLinks(tax: Taxonomy, g: GraphicDoc): SocialLink[] {
  const clean = g.link?.trim() ? cleanAddress(g.link) : null;
  if (!clean || "error" in clean) return [];
  return SOCIAL_CHANNELS.map((c) => ({
    channel: c.key,
    label: c.label,
    where: c.where,
    url: g.tracking ? finalUrlFor(tax, inputFor(g.tracking, clean.url, c.key)) || clean.url : clean.url,
  }));
}

/** What Review says about the link. */
export function linkIssues(tax: Taxonomy, g: GraphicDoc): { level: "error" | "warn"; message: string }[] {
  if (!g.link?.trim()) return [];
  const clean = cleanAddress(g.link);
  if ("error" in clean) return [{ level: "error", message: `The link: ${clean.error}` }];
  if (!g.tracking) return [{ level: "warn", message: "The link has no tracking. Visits from this post will show as Direct or plain social." }];
  const missing = [...new Set(SOCIAL_CHANNELS.flatMap((c) => saveProblems(tax, inputFor(g.tracking!, clean.url, c.key))))];
  return missing.length ? [{ level: "warn", message: `Link tracking isn't complete: ${missing.join("; ")}.` }] : [];
}

/** The post, ready to paste: the caption, then the channel's link on its own line. */
export const postText = (g: GraphicDoc, link?: SocialLink) => [g.caption.trim(), link?.url ?? ""].filter(Boolean).join("\n\n");
