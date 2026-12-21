/*
  Tracked links to a page: the campaign, the links, and where their rules come from.

  Rules come from the Agenics UTM Builder through /api/tracking/taxonomy (the builder's server
  asks the tool). When the tool can't be reached, the last copy this browser received is used,
  and failing that the copy built into the builder (utm-builtin.json).
*/

import { create } from "zustand";
import BUILTIN from "./utm-builtin.json";
import { uid } from "./path";
import { DEFAULT_ENGINE_URL, EMPTY_INPUT, checkExamples, finalUrlFor, isTaxonomy, saveProblems, type LinkInput, type Taxonomy } from "./utm-rules";
import type { PageDoc, PageTracking, TrackedLink } from "./types";
import { pageTracking } from "./campaign";

export { DEFAULT_ENGINE_URL };
export const SITE = "https://www.agenics.com";
const CACHE_KEY = "agenics-page-builder:utm-taxonomy";

export const BUILTIN_TAXONOMY = BUILTIN as unknown as Taxonomy;

export type RulesSource = "live" | "saved" | "builtin";

interface RulesState {
  taxonomy: Taxonomy;
  source: RulesSource;
  /** When the saved copy was received (source "saved"). */
  savedAt: number;
  /** The UTM tool's address, for "Open in UTM tool". */
  engineUrl: string;
  /** UTM tool examples these rules build differently. Empty when they agree. */
  mismatches: string[];
  loading: boolean;
}

export const useRules = create<RulesState>(() => ({
  taxonomy: BUILTIN_TAXONOMY,
  source: "builtin",
  savedAt: 0,
  engineUrl: DEFAULT_ENGINE_URL,
  mismatches: [],
  loading: false,
}));

let started = false;

/** Fetch the rules once per visit: live, then this browser's saved copy, then the built-in copy. */
export async function loadRules(force = false) {
  if (started && !force) return;
  started = true;
  useRules.setState({ loading: true });
  try {
    const res = await fetch("/api/tracking/taxonomy", { cache: "no-store" });
    const data = (await res.json().catch(() => null)) as { taxonomy?: unknown; engineUrl?: string } | null;
    if (data?.engineUrl) useRules.setState({ engineUrl: data.engineUrl });
    if (res.ok && isTaxonomy(data?.taxonomy)) {
      const taxonomy = data.taxonomy;
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), taxonomy }));
      } catch {
        /* private window: keep it for this visit only */
      }
      useRules.setState({ taxonomy, source: "live", savedAt: 0, mismatches: checkExamples(taxonomy).map((m) => m.name), loading: false });
      return;
    }
  } catch {
    /* offline: fall through to a copy */
  }
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null") as { at: number; taxonomy: unknown } | null;
    if (saved && isTaxonomy(saved.taxonomy)) {
      useRules.setState({ taxonomy: saved.taxonomy, source: "saved", savedAt: saved.at, mismatches: checkExamples(saved.taxonomy).map((m) => m.name), loading: false });
      return;
    }
  } catch {
    /* unreadable copy: use the built-in one */
  }
  useRules.setState({ taxonomy: BUILTIN_TAXONOMY, source: "builtin", savedAt: 0, mismatches: checkExamples(BUILTIN_TAXONOMY).map((m) => m.name), loading: false });
}

/* ------------------------------------------------------------------ */
/* Links                                                               */
/* ------------------------------------------------------------------ */

export const emptyTracking = (): PageTracking => ({ goal: "", audience: "", product: "", initiative: "", timeframe: "", links: [] });

/** The page's own address on agenics.com, or "" before it has a web address. */
export const pageAddress = (page: Pick<PageDoc, "slug">) => (page.slug ? `${SITE}/${page.slug}` : "");

/** Where a link goes: the page's own address unless someone typed another one. */
export const destinationOf = (page: Pick<PageDoc, "slug">, link: TrackedLink) => ("url" in link.destination ? link.destination.url : pageAddress(page));

/** A tracked link in the UTM tool's own shape. */
export function linkInput(page: Pick<PageDoc, "slug">, t: PageTracking, link: TrackedLink): LinkInput {
  return {
    ...EMPTY_INPUT,
    baseUrl: destinationOf(page, link),
    goal: t.goal,
    audience: t.audience,
    product: t.product,
    initiative: t.initiative,
    timeframe: t.timeframe,
    channel: link.channel,
    partner: link.partner ?? "",
    socialMode: link.social === "organic" ? "organic" : "paid",
    placement: link.placement,
    action: link.action,
    variant: link.variant ?? "",
    size: link.size ?? "",
    term: link.term ?? "",
  };
}

export const trackedUrl = (tax: Taxonomy, page: Pick<PageDoc, "slug">, t: PageTracking, link: TrackedLink) =>
  finalUrlFor(tax, linkInput(page, t, link));

export const linkProblems = (tax: Taxonomy, page: Pick<PageDoc, "slug">, t: PageTracking, link: TrackedLink) =>
  saveProblems(tax, linkInput(page, t, link));

/** Starting points for a new link: they fill in the channel, placement and action. */
export const STARTERS: { id: string; label: string; link: Omit<TrackedLink, "id" | "destination"> }[] = [
  { id: "email", label: "Email button", link: { label: "Email button", channel: "email", placement: "email_body", action: "learn_more" } },
  { id: "linkedin", label: "LinkedIn post, organic", link: { label: "LinkedIn post", channel: "linkedin", social: "organic", placement: "feed", action: "learn_more" } },
  { id: "instagram", label: "Instagram story, organic", link: { label: "Instagram story", channel: "instagram", social: "organic", placement: "story", action: "learn_more" } },
  { id: "meta", label: "Meta ad", link: { label: "Meta ad", channel: "meta", social: "paid", placement: "feed", action: "learn_more" } },
  { id: "display", label: "Display ad 728x90", link: { label: "Display ad 728x90", channel: "display", placement: "display_ad", action: "learn_more", size: "728x90" } },
  { id: "distributor", label: "Distributor listing", link: { label: "Distributor listing", channel: "distributor", placement: "product_listing", action: "buy_kit" } },
  { id: "kit", label: "Kit insert QR", link: { label: "Kit insert QR", channel: "kit_insert", placement: "kit_insert", action: "reorder" } },
  { id: "booth", label: "Trade show booth QR", link: { label: "Trade show booth QR", channel: "trade_show", placement: "booth", action: "buy_kit" } },
  { id: "blank", label: "Blank link", link: { label: "New link", channel: "", placement: "", action: "" } },
];

export function newLink(starterId: string): TrackedLink {
  const s = STARTERS.find((x) => x.id === starterId) ?? STARTERS[STARTERS.length - 1];
  return { ...structuredClone(s.link), id: uid(), destination: { auto: true } };
}

/** The product a page is about, from its address or name, when it's clear. */
export function suggestProduct(page: Pick<PageDoc, "slug" | "name">): string {
  const s = `${page.slug} ${page.name}`.toLowerCase();
  if (/st108|affirm|sterile/.test(s)) return "affirmcritical";
  if (/in-office|mycheck/.test(s)) return "mycheck";
  if (/24-?hour|24hr/.test(s)) return "mailin_24hr";
  if (/mail-in|standardcheck/.test(s)) return "standardcheck";
  if (/insights/.test(s)) return "insights";
  return "";
}

/** The UTM tool's generator, filled in with one link. One way: nothing comes back. */
export function utmToolUrl(engineUrl: string, page: Pick<PageDoc, "slug">, t: PageTracking, link: TrackedLink): string {
  const i = linkInput(page, t, link);
  const q = new URLSearchParams({ from: "page-builder" });
  const put = (k: string, v: string) => v && q.set(k, v);
  put("base", i.baseUrl);
  (["goal", "audience", "product", "initiative", "timeframe", "channel", "placement", "action", "variant", "size", "partner", "term"] as const).forEach((k) => put(k, i[k]));
  if (link.social) put("social", link.social);
  return `${engineUrl}/?${q.toString()}`;
}

/* ------------------------------------------------------------------ */
/* Tables for Copy all, the brief and tracked-links.csv                */
/* ------------------------------------------------------------------ */

export const TABLE_COLUMNS = ["Link", "Channel", "Address", "Tracked link"] as const;

const labelOf = (tax: Taxonomy, step: string, value: string) => tax.steps.find((s) => s.key === step)?.options.find((o) => o.value === value)?.label ?? value;

export function trackingRows(tax: Taxonomy, page: PageDoc): string[][] {
  const t = pageTracking(page);
  if (!t) return [];
  return t.links.map((l) => [
    l.label || "Untitled link",
    [labelOf(tax, "channel", l.channel), l.partner ? tax.partners.find((p) => p.key === l.partner)?.label ?? l.partner : "", l.social === "organic" ? "organic" : ""]
      .filter(Boolean)
      .join(", "),
    destinationOf(page, l) || "(the page has no web address yet)",
    trackedUrl(tax, page, t, l),
  ]);
}

const csvCell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
/** Tab-separated, so it pastes into Google Sheets as columns. */
export const toTsv = (rows: string[][]) => rows.map((r) => r.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");

export function trackingCsv(tax: Taxonomy, page: PageDoc): string {
  return toCsv([[...TABLE_COLUMNS], ...trackingRows(tax, page)]);
}

/** The "Tracked links" section of the brief. Empty for pages without tracked links. */
export function trackingBrief(tax: Taxonomy, page: PageDoc): string[] {
  const t = pageTracking(page);
  if (!t || !t.links.length) return [];
  const campaign = (["goal", "audience", "product", "initiative", "timeframe"] as const)
    .map((k) => (t[k] ? `${tax.steps.find((s) => s.key === k)?.label ?? k}: ${labelOf(tax, k, t[k])}` : ""))
    .filter(Boolean)
    .join(" · ");
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  return [
    "## Tracked links",
    "",
    "Links to this page from email, social, ads and print, with their tracking codes. Use them where they're placed, not on the page itself: the page's own buttons and links stay untagged.",
    "",
    ...(campaign ? [`- **Campaign:** ${campaign}`, ""] : []),
    `| ${TABLE_COLUMNS.join(" | ")} |`,
    `| ${TABLE_COLUMNS.map(() => "---").join(" | ")} |`,
    ...trackingRows(tax, page).map((r) => `| ${r.map(cell).join(" | ")} |`),
    "",
  ];
}
