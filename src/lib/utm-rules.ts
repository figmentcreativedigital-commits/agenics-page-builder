/*
  Link tracking rules, read from the Agenics UTM Builder (agenics-utm-engine).

  The UTM tool publishes its lists and formulas at /api/taxonomy. These functions build a link
  from that data the same way the tool does, so the tool stays the one place where a value is
  added. The tool also publishes example links built by its own code: `checkExamples` runs them
  through these functions, and the tracking QA suite fails if any address differs.

  Pure functions with no imports, so the QA suites can load this file directly in Node.
*/

/** The Agenics UTM Builder, live. */
export const DEFAULT_ENGINE_URL = "https://agenics-utm-engine.vercel.app";

export type TaxOption = { value: string; label: string; description?: string };
export type TaxStep = { key: string; label: string; description?: string; section?: string; required: boolean; options: TaxOption[] };
export type TaxChannel = {
  key: string;
  label: string;
  description?: string;
  source: string;
  medium: string;
  partnerType: string | null;
  social: boolean;
  mediumChoices: string[];
  excludes?: string[];
};
export type TaxPartner = { key: string; label: string; type: string };
export type TaxExample = { name: string; input: LinkInput; params: LinkParams; finalUrl: string; complete: boolean; saveable: boolean };

export interface Taxonomy {
  version: number;
  specVersion: string;
  steps: TaxStep[];
  channels: TaxChannel[];
  partners: TaxPartner[];
  organicMedium: string;
  baseUrls?: string[];
  rules: {
    campaign: { parts: string[]; joiner: string };
    content: { parts: string[]; joiner: string };
    [k: string]: unknown;
  };
  examples?: TaxExample[];
}

/** One link's selections, in the UTM tool's own shape (its LinkState). Unset fields are "". */
export type LinkInput = {
  baseUrl: string;
  goal: string;
  audience: string;
  product: string;
  initiative: string;
  timeframe: string;
  channel: string;
  partner: string;
  mediumChoice: string;
  socialMode: "paid" | "organic";
  placement: string;
  action: string;
  variant: string;
  size: string;
  term: string;
};

export type LinkParams = { source: string; medium: string; campaign: string; content: string; term: string; overrideFlag: boolean };

export const EMPTY_INPUT: LinkInput = {
  baseUrl: "",
  goal: "",
  audience: "",
  product: "",
  initiative: "",
  timeframe: "",
  channel: "",
  partner: "",
  mediumChoice: "",
  socialMode: "paid",
  placement: "",
  action: "",
  variant: "",
  size: "",
  term: "",
};

/** True when `x` has the shape the builder needs from /api/taxonomy (version 1). */
export function isTaxonomy(x: unknown): x is Taxonomy {
  const t = x as Taxonomy;
  return (
    !!t &&
    typeof t === "object" &&
    t.version === 1 &&
    Array.isArray(t.steps) &&
    t.steps.every((s) => s && typeof s.key === "string" && Array.isArray(s.options)) &&
    Array.isArray(t.channels) &&
    t.channels.every((c) => c && typeof c.key === "string" && typeof c.medium === "string") &&
    Array.isArray(t.partners) &&
    typeof t.organicMedium === "string" &&
    !!t.rules?.campaign &&
    Array.isArray(t.rules.campaign.parts) &&
    !!t.rules?.content &&
    Array.isArray(t.rules.content.parts)
  );
}

export function sanitize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const joinParts = (parts: string[], sep: string) => parts.map((p) => sanitize(p ?? "")).filter(Boolean).join(sep);

export const channelOf = (tax: Taxonomy, key: string) => tax.channels.find((c) => c.key === key);
export const stepOf = (tax: Taxonomy, key: string) => tax.steps.find((s) => s.key === key);
export const partnersFor = (tax: Taxonomy, channel: string) => {
  const type = channelOf(tax, channel)?.partnerType;
  return type ? tax.partners.filter((p) => p.type === type) : [];
};

/** The five UTM parameters, in the UTM tool's order (partner channels, medium choices, social, the rest). */
export function buildParams(tax: Taxonomy, input: LinkInput): LinkParams {
  const pick = (k: string) => String((input as Record<string, unknown>)[k] ?? "");
  const campaign = joinParts(tax.rules.campaign.parts.map(pick), tax.rules.campaign.joiner);
  const content = joinParts(tax.rules.content.parts.map(pick), tax.rules.content.joiner);
  const term = sanitize(input.term);
  let source = "";
  let medium = "";
  let overrideFlag = false;
  const ch = channelOf(tax, input.channel);
  if (ch) {
    if (ch.partnerType) {
      const partner = tax.partners.find((p) => p.key === input.partner && p.type === ch.partnerType);
      source = partner ? partner.key : "";
      medium = ch.medium;
    } else if (ch.mediumChoices?.length) {
      source = ch.source;
      medium = ch.mediumChoices.includes(input.mediumChoice) ? input.mediumChoice : "";
    } else if (ch.social) {
      source = ch.source;
      if (input.socialMode === "organic") {
        medium = tax.organicMedium;
        overrideFlag = true;
      } else medium = ch.medium;
    } else {
      source = ch.source;
      medium = ch.medium;
    }
  }
  return { source, medium, campaign, content, term, overrideFlag };
}

/** Add UTM parameters to an address, keeping its query string and #section. Empty ones are left out. */
export function buildFinalUrl(baseUrl: string, p: LinkParams): string {
  const base = baseUrl.trim();
  if (!base) return "";
  const at = base.indexOf("#");
  const before = at === -1 ? base : base.slice(0, at);
  const hash = at === -1 ? "" : base.slice(at);
  const query = (
    [
      ["utm_source", p.source],
      ["utm_medium", p.medium],
      ["utm_campaign", p.campaign],
      ["utm_content", p.content],
      ["utm_term", p.term],
    ] as const
  )
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  if (!query) return base;
  let joiner = "?";
  if (before.includes("?")) joiner = before.endsWith("?") || before.endsWith("&") ? "" : "&";
  return `${before}${joiner}${query}${hash}`;
}

export const finalUrlFor = (tax: Taxonomy, input: LinkInput) => buildFinalUrl(input.baseUrl, buildParams(tax, input));

/**
 * A destination someone typed: a full https:// address, with any utm_ parameters removed.
 * Returns the cleaned address, or a reason in plain words.
 */
export function cleanAddress(value: string): { url: string } | { error: string } {
  const v = value.trim();
  if (!v) return { error: "Type the full address, starting with https://" };
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return { error: "That isn't a full address. Start it with https://" };
  }
  if (u.protocol !== "https:") return { error: "Use an https:// address." };
  if (v.length > 2000) return { error: "That address is too long." };
  const hadUtm = [...u.searchParams.keys()].filter((k) => k.toLowerCase().startsWith("utm_"));
  if (!hadUtm.length) return { url: v };
  hadUtm.forEach((k) => u.searchParams.delete(k));
  return { url: u.toString() };
}

/**
 * What stops a link being saved to the UTM log, in the UTM tool's own rule: a valid https base
 * address and a channel (plus a partner on partner channels), and no value outside the lists.
 * Returns [] when it can be saved.
 */
export function saveProblems(tax: Taxonomy, input: LinkInput): string[] {
  const out: string[] = [];
  if (!input.baseUrl) out.push("it has no address yet");
  else if (!/^https:\/\//i.test(input.baseUrl)) out.push("its address isn't a full https:// address");
  if (!input.channel) out.push("choose a channel");
  for (const step of tax.steps) {
    const v = String((input as Record<string, unknown>)[step.key] ?? "");
    if (v && !step.options.some((o) => o.value === v)) out.push(`${step.label} "${v}" isn't in the UTM tool's list`);
  }
  const ch = channelOf(tax, input.channel);
  if (ch?.partnerType) {
    if (!input.partner) out.push(`choose the ${ch.partnerType}`);
    else if (!tax.partners.some((p) => p.key === input.partner && p.type === ch.partnerType)) out.push(`"${input.partner}" isn't a ${ch.partnerType}`);
  }
  if (ch?.mediumChoices?.length && !ch.mediumChoices.includes(input.mediumChoice)) out.push("choose a medium");
  if (input.socialMode === "organic" && ch && !ch.social) out.push("only social channels can be organic");
  return out;
}

/** The UTM tool's own example links that these rules build differently. [] means they agree. */
export function checkExamples(tax: Taxonomy): { name: string; expected: string; got: string }[] {
  return (tax.examples ?? [])
    .map((ex) => ({ name: ex.name, expected: ex.finalUrl, got: finalUrlFor(tax, { ...EMPTY_INPUT, ...ex.input }) }))
    .filter((r) => r.expected !== r.got);
}
