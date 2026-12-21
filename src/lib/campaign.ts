/*
  The campaign record: a project's goal, audience, product, initiative and timeframe, set once.
  Every tracked link in the project is built from it: the page's tracked links, the buttons in
  its emails and the links on its social graphics. One email or graphic can differ from the
  campaign in any of the five, or opt out; a blank value there means "same as the campaign".

  Projects saved before this had the five values on each piece. They still open as they were:
  a page's own values stand in as the campaign until one is set (campaignOf).
*/

import { links as blockLinks, linkInputFor, tracks } from "./email/checks";
import { SOCIAL_CHANNELS } from "./social/links";
import { destinationOf, linkInput, suggestProduct } from "./tracking";
import { EMPTY_INPUT, cleanAddress, finalUrlFor, saveProblems, type LinkInput, type Taxonomy } from "./utm-rules";
import type { Campaign, EmailDoc, EmailTracking, GraphicDoc, PageDoc, PageTracking } from "./types";

export const CAMPAIGN_KEYS = ["goal", "audience", "product", "initiative", "timeframe"] as const;
export type CampaignKey = (typeof CAMPAIGN_KEYS)[number];

export const emptyCampaign = (): Campaign => ({ goal: "", audience: "", product: "", initiative: "", timeframe: "" });
const pick = (t: Partial<Campaign> | undefined): Campaign => ({ goal: t?.goal ?? "", audience: t?.audience ?? "", product: t?.product ?? "", initiative: t?.initiative ?? "", timeframe: t?.timeframe ?? "" });
export const started = (c: Partial<Campaign> | undefined) => !!c && CAMPAIGN_KEYS.some((k) => !!c[k]);
export const missing = (c: Partial<Campaign> | undefined) => CAMPAIGN_KEYS.filter((k) => !c?.[k]);

/** The project's campaign. Before one is set, a page's own tracking values stand in for it. */
export function campaignOf(page: Pick<PageDoc, "campaign" | "tracking">): Campaign | undefined {
  if (page.campaign) return started(page.campaign) ? page.campaign : undefined;
  return started(page.tracking) ? pick(page.tracking) : undefined;
}

/** What a piece is tracked with: its own values where it has them, the campaign's for the rest. Undefined: not tracked. */
export function tracksWith(c: Campaign | undefined, own: EmailTracking | undefined, off?: boolean): EmailTracking | undefined {
  if (off) return undefined;
  if (!c) return own;
  if (!own) return c;
  return Object.fromEntries(CAMPAIGN_KEYS.map((k) => [k, own[k] || c[k]])) as unknown as EmailTracking;
}

/** Does this piece differ from the campaign in anything? */
export const differs = (c: Campaign | undefined, own: EmailTracking | undefined) => !!own && CAMPAIGN_KEYS.some((k) => own[k] && own[k] !== (c?.[k] ?? ""));

/** An email as it is sent: tracked by the campaign unless it says otherwise. */
export function emailInCampaign(page: Pick<PageDoc, "campaign" | "tracking">, email: EmailDoc): EmailDoc {
  const t = tracksWith(campaignOf(page), email.tracking, email.untracked);
  if (t === email.tracking) return email;
  const out = { ...email, tracking: t };
  if (!t) delete out.tracking;
  return out;
}

/** A graphic as it is posted: its link tracked by the campaign unless it says otherwise. */
export function graphicInCampaign(page: Pick<PageDoc, "campaign" | "tracking">, g: GraphicDoc): GraphicDoc {
  const t = tracksWith(campaignOf(page), g.tracking, g.untracked);
  if (t === g.tracking) return g;
  const out = { ...g, tracking: t };
  if (!t) delete out.tracking;
  return out;
}

/** The page's tracked links, with the campaign filled in. */
export function pageTracking(page: Pick<PageDoc, "campaign" | "tracking">): PageTracking | undefined {
  const t = page.tracking;
  if (!t) return undefined;
  const c = campaignOf(page);
  return c ? { ...t, ...(tracksWith(c, pick(t)) as EmailTracking) } : t;
}

export const labelFor = (tax: Taxonomy, key: string, value: string) => tax.steps.find((s) => s.key === key)?.options.find((o) => o.value === value)?.label ?? value;

/** "Education · Dental prospects · MyCheck": the campaign in a line, set values only. */
export const campaignLine = (tax: Taxonomy, c: Partial<Campaign> | undefined) =>
  CAMPAIGN_KEYS.filter((k) => c?.[k])
    .map((k) => labelFor(tax, k, c![k]!))
    .join(" · ");

/* ------------------------------------------------------------------ */
/* Suggestions                                                         */
/* ------------------------------------------------------------------ */

const has = (tax: Taxonomy, key: string, value: string) => !!tax.steps.find((s) => s.key === key)?.options.some((o) => o.value === value);

/** Values the project itself points to, for the ones not chosen yet. Only what the rules list. */
export function suggestCampaign(tax: Taxonomy, page: PageDoc, c: Partial<Campaign> | undefined, now = new Date()): Partial<Campaign> {
  const out: Partial<Campaign> = {};
  const words = [page.name, page.slug, ...(page.emails ?? []).slice(0, 12).map((e) => `${e.name} ${e.subject}`), ...(page.graphics ?? []).slice(0, 12).map((g) => g.name)].join(" ").toLowerCase();
  if (!c?.product) {
    const p = suggestProduct(page) || (/mycheck/.test(words) ? "mycheck" : /standardcheck/.test(words) ? "standardcheck" : /affirm|st108/.test(words) ? "affirmcritical" : "");
    if (p && has(tax, "product", p)) out.product = p;
  }
  if (!c?.audience) {
    const a = /sterile|st108|spd\b/.test(words) ? "sterile_processing" : /\bdso\b/.test(words) ? "dso" : "";
    if (a && has(tax, "audience", a)) out.audience = a;
  }
  if (!c?.initiative) {
    const i = /trade ?show|booth|pre-?show|post-?show/.test(words) ? "trade_show" : /webinar/.test(words) ? "webinar" : /launch/.test(words) ? "product_launch" : "";
    if (i && has(tax, "initiative", i)) out.initiative = i;
  }
  if (!c?.timeframe) {
    const q = `q${Math.floor(now.getMonth() / 3) + 1}`;
    if (has(tax, "timeframe", q)) out.timeframe = q;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The ledger: every link that leaves the project                      */
/* ------------------------------------------------------------------ */

export type LedgerStatus = "tracked" | "incomplete" | "untracked" | "off" | "elsewhere";

export interface LedgerRow {
  key: string;
  kind: "page" | "email" | "social";
  pieceId: string;
  piece: string;
  /** What the link says, or where it is used. */
  label: string;
  channel: string;
  /** Where it goes, untagged. */
  address: string;
  /** What to use: the tagged link when tracked, else the plain address. */
  url: string;
  status: LedgerStatus;
  /** What is missing, in the rules' own words. */
  problems: string[];
  /** This piece has values of its own that differ from the campaign. */
  own: boolean;
  /** The link in the UTM tool's shape, for the log. Tracked rows only. */
  input?: LinkInput;
}

/** Links typed into a block's text as [words](address). */
function inlineLinks(data: unknown, out: { label: string; url: string }[] = []): { label: string; url: string }[] {
  if (typeof data === "string") for (const m of data.matchAll(/\[([^\]\n]+)\]\(([^)\s]+)\)/g)) out.push({ label: m[1], url: m[2] });
  else if (Array.isArray(data)) data.forEach((d) => inlineLinks(d, out));
  else if (data && typeof data === "object") Object.values(data).forEach((d) => inlineLinks(d, out));
  return out;
}

/** What a link still needs: the campaign values not chosen yet, then anything else the rules ask for. */
function needs(tax: Taxonomy, t: EmailTracking | undefined, input: LinkInput | undefined): string[] {
  if (!input) return [];
  const gaps = missing(t).map((k) => (tax.steps.find((s) => s.key === k)?.label ?? k).toLowerCase());
  const rest = saveProblems(tax, input).filter((p) => !CAMPAIGN_KEYS.some((k) => p.toLowerCase().includes((tax.steps.find((s) => s.key === k)?.label ?? k).toLowerCase())));
  return [...(gaps.length ? [`The campaign has no ${gaps.join(", ")} yet`] : []), ...rest];
}

const statusOf = (t: EmailTracking | undefined, problems: string[], off?: boolean): LedgerStatus => (off ? "off" : !t ? "untracked" : problems.length ? "incomplete" : "tracked");

export function ledger(tax: Taxonomy, page: PageDoc): LedgerRow[] {
  const c = campaignOf(page);
  const rows: LedgerRow[] = [];

  const pt = pageTracking(page);
  for (const l of pt?.links ?? []) {
    const input = linkInput(page, pt!, l);
    const problems = needs(tax, pt, input);
    const address = destinationOf(page, l);
    rows.push({
      key: `page:${l.id}`,
      kind: "page",
      pieceId: page.id,
      piece: "Links to the page",
      label: l.label || "Untitled link",
      channel: labelFor(tax, "channel", l.channel) || "No channel",
      address,
      url: finalUrlFor(tax, input) || address,
      status: statusOf(pt, problems),
      problems,
      own: false,
      input,
    });
  }

  for (const raw of page.emails ?? []) {
    const email = emailInCampaign(page, raw);
    for (const b of email.blocks) {
      // Buttons, then links typed into the text (those are tagged as "learn more", as they are sent)
      const all = [...blockLinks(b).map(({ link }) => ({ label: link.label || "Button", url: link.url ?? "", says: link.label })), ...inlineLinks(b.data).map((l) => ({ label: l.label, url: l.url, says: "" }))];
      all.forEach((link, i) => {
        if (!link.url?.trim()) return;
        const onSite = tracks(link.url);
        const input = email.tracking && onSite ? linkInputFor(email.tracking, link.url, b, link.says) : undefined;
        const problems = needs(tax, email.tracking, input);
        rows.push({
          key: `email:${raw.id}:${b.uid}:${i}`,
          kind: "email",
          pieceId: raw.id,
          piece: raw.name || "Untitled email",
          label: link.label,
          channel: "Email",
          address: link.url.trim(),
          url: input ? finalUrlFor(tax, input) || link.url.trim() : link.url.trim(),
          status: onSite ? statusOf(email.tracking, problems, raw.untracked) : "elsewhere",
          problems,
          own: differs(c, raw.tracking),
          input,
        });
      });
    }
  }

  for (const raw of page.graphics ?? []) {
    if (!raw.link?.trim()) continue;
    const g = graphicInCampaign(page, raw);
    const clean = cleanAddress(raw.link);
    for (const ch of SOCIAL_CHANNELS) {
      const bad = "error" in clean;
      const input: LinkInput | undefined =
        g.tracking && !bad ? { ...EMPTY_INPUT, baseUrl: clean.url, ...g.tracking, channel: ch.key, socialMode: "organic", placement: "feed", action: "learn_more" } : undefined;
      const problems = bad ? [clean.error] : needs(tax, g.tracking, input);
      rows.push({
        key: `social:${raw.id}:${ch.key}`,
        kind: "social",
        pieceId: raw.id,
        piece: raw.name || "Untitled graphic",
        label: `${ch.label} post`,
        channel: ch.label,
        address: raw.link.trim(),
        url: input ? finalUrlFor(tax, input) || raw.link.trim() : raw.link.trim(),
        status: bad ? "incomplete" : statusOf(g.tracking, problems, raw.untracked),
        problems,
        own: differs(c, raw.tracking),
        input,
      });
    }
  }
  return rows;
}

export const LEDGER_COLUMNS = ["Piece", "Link", "Channel", "Status", "Address", "Link to use"] as const;
export const STATUS_WORDS: Record<LedgerStatus, string> = {
  tracked: "Tracked",
  incomplete: "Needs a value",
  untracked: "Not tracked",
  off: "Tracking off",
  elsewhere: "Another site",
};
export const ledgerTable = (rows: LedgerRow[]) => [[...LEDGER_COLUMNS], ...rows.map((r) => [r.piece, r.label, r.channel, STATUS_WORDS[r.status], r.address, r.url])];

/** Counts for the meter: links that could carry tags, and how many do. */
export function coverage(rows: LedgerRow[]) {
  const tracked = rows.filter((r) => r.status === "tracked").length;
  const attention = rows.filter((r) => r.status === "incomplete" || r.status === "untracked").length;
  return { total: tracked + attention, tracked, attention, off: rows.filter((r) => r.status === "off").length, elsewhere: rows.filter((r) => r.status === "elsewhere").length };
}
