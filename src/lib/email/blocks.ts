import { BRAND_GRAPHICS } from "../photos";
import { uid } from "../path";
import type { EmailBg, EmailBlock, EmailBlockType } from "../types";

/*
  Email blocks. Each one is a band of the email, as in Agenics' own emails (December 2026
  examples: "The Hidden Liability Flowing Through Your Operatories" and four more): a hero photo,
  a navy intro, white and light gray sections, a navy closing band and the footer.

  A block is data only. lib/email/render turns it into the table HTML that goes out, and the
  editor shows that same HTML, so what you see is what is sent.
*/

/** A field in a block's settings. Paths are keys of block.data; items are lists of objects. */
export type Field =
  | { kind: "text"; key: string; label: string; max?: number; hint?: string }
  | { kind: "area"; key: string; label: string; max?: number; hint?: string }
  | { kind: "link"; key: string; label: string; optional?: boolean }
  | { kind: "image"; key: string; label: string; hint?: string }
  | { kind: "lines"; key: string; label: string; min: number; max: number; hint?: string }
  | { kind: "items"; key: string; label: string; min: number; max: number; item: string; fields: Field[] };

export interface BlockSpec {
  name: string;
  /** One line for the block list. */
  use: string;
  group: "Top" | "Content" | "Close";
  /** Backgrounds it can sit on. None: its color is fixed. */
  bgs?: EmailBg[];
  /** Kept on every email, and can't be removed or moved. */
  locked?: boolean;
  /** At most one per email. */
  once?: boolean;
  fields: Field[];
  make: () => Record<string, unknown>;
}

const SECTION: EmailBg[] = ["white", "gray", "navy"];

export const ICONS = BRAND_GRAPHICS.filter((g) => !g.dark && (g.src.includes("/icon-") || g.src.includes("agenics-arrow.png"))).map((g) => ({ src: g.src, label: g.label }));

export const BLOCKS: Record<EmailBlockType, BlockSpec> = {
  logo: {
    name: "Logo header",
    use: "The Agenics logo on white, for a note with no photo on top",
    group: "Top",
    once: true,
    fields: [],
    make: () => ({}),
  },
  hero: {
    name: "Hero photo",
    use: "A photo across the top, linked to the article or page",
    group: "Top",
    fields: [
      { kind: "image", key: "image", label: "Photo", hint: "600 pixels wide or more. 2:1 works well." },
      { kind: "text", key: "link", label: "Photo links to", hint: "Usually the same page as the main button." },
    ],
    make: () => ({ image: { alt: "", src: "" }, link: "" }),
  },
  rule: {
    name: "Cyan line",
    use: "The thin brand line under the hero photo",
    group: "Top",
    fields: [],
    make: () => ({}),
  },
  intro: {
    name: "Navy intro",
    use: "Label, headline, a short lead and the main button",
    group: "Top",
    once: true,
    fields: [
      { kind: "text", key: "eyebrow", label: "Label above the headline", max: 40, hint: "Short, like DENTAL WATERLINE TESTING." },
      { kind: "area", key: "headline", label: "Headline", max: 70 },
      { kind: "area", key: "lead", label: "Lead", max: 220 },
      { kind: "link", key: "button", label: "Button", optional: true },
    ],
    make: () => ({
      eyebrow: "[Topic · Dental]",
      headline: "[Headline in 70 characters or fewer]",
      lead: "[One or two sentences on what the reader gets from this email.]",
      button: { label: "Learn more →", url: "https://www.agenics.com/" },
    }),
  },
  heading: {
    name: "Section heading",
    use: "A label and a headline that start a section",
    group: "Content",
    bgs: SECTION,
    fields: [
      { kind: "text", key: "eyebrow", label: "Label", max: 40 },
      { kind: "area", key: "headline", label: "Headline", max: 80 },
    ],
    make: () => ({ eyebrow: "[Section label]", headline: "[Section headline.]" }),
  },
  text: {
    name: "Paragraphs",
    use: "Body text. A blank line starts a new paragraph",
    group: "Content",
    bgs: SECTION,
    fields: [{ kind: "area", key: "text", label: "Text", hint: "Leave a blank line between paragraphs. **Two stars** each side set words bold. [Words](https://…) make a link." }],
    make: () => ({ text: "[A short paragraph. Keep emails scannable: two or three sentences at most.]" }),
  },
  bullets: {
    name: "Bullet list",
    use: "Points with cyan dots",
    group: "Content",
    bgs: SECTION,
    fields: [
      { kind: "area", key: "lead", label: "Line above the list (optional)" },
      { kind: "lines", key: "items", label: "Points", min: 1, max: 8 },
    ],
    make: () => ({ lead: "", items: ["[First point]", "[Second point]", "[Third point]"] }),
  },
  stat: {
    name: "Big number",
    use: "One figure, like ≤500 CFU/mL, with what it means",
    group: "Content",
    bgs: SECTION,
    fields: [
      { kind: "text", key: "label", label: "Label", max: 30 },
      { kind: "text", key: "value", label: "Number", max: 10 },
      { kind: "text", key: "unit", label: "Unit", max: 16 },
      { kind: "area", key: "text", label: "What it means", max: 260 },
    ],
    make: () => ({ label: "The benchmark", value: "≤500", unit: "CFU/mL", text: "[What the number means for the reader, and who sets it.]" }),
  },
  features: {
    name: "Feature list",
    use: "Bold titles with a line each, optionally with an icon",
    group: "Content",
    bgs: SECTION,
    fields: [
      {
        kind: "items",
        key: "items",
        label: "Features",
        item: "feature",
        min: 1,
        max: 6,
        fields: [
          { kind: "text", key: "title", label: "Title", max: 50 },
          { kind: "area", key: "text", label: "Text", max: 220 },
          { kind: "text", key: "icon", label: "Icon" },
        ],
      },
    ],
    make: () => ({
      items: [
        { title: "[Feature one]", text: "[One sentence on why it matters.]", icon: "" },
        { title: "[Feature two]", text: "[One sentence on why it matters.]", icon: "" },
        { title: "[Feature three]", text: "[One sentence on why it matters.]", icon: "" },
      ],
    }),
  },
  columns: {
    name: "Three columns",
    use: "Two or three short facts side by side, each under a cyan line",
    group: "Content",
    bgs: SECTION,
    fields: [
      {
        kind: "items",
        key: "items",
        label: "Columns",
        item: "column",
        min: 2,
        max: 3,
        fields: [
          { kind: "text", key: "title", label: "Title", max: 30 },
          { kind: "area", key: "text", label: "Text", max: 160 },
        ],
      },
    ],
    make: () => ({
      items: [
        { title: "[Fact one]", text: "[A sentence or two.]" },
        { title: "[Fact two]", text: "[A sentence or two.]" },
        { title: "[Fact three]", text: "[A sentence or two.]" },
      ],
    }),
  },
  quote: {
    name: "Pull quote",
    use: "One line set apart with a cyan bar",
    group: "Content",
    bgs: SECTION,
    fields: [{ kind: "area", key: "text", label: "Quote", max: 280 }],
    make: () => ({ text: "[The one line you want readers to remember.]" }),
  },
  say: {
    name: "Say this",
    use: "A line a rep can say out loud, in a tinted card",
    group: "Content",
    bgs: ["white", "gray"],
    fields: [
      { kind: "text", key: "label", label: "Label", max: 30 },
      { kind: "area", key: "text", label: "What to say", max: 240 },
    ],
    make: () => ({ label: "Say this", text: "[One sentence the reader can say to a customer, word for word.]" }),
  },
  story: {
    name: "Story",
    use: "A picture, title, short text and a link. Stack them for a newsletter",
    group: "Content",
    bgs: SECTION,
    fields: [
      { kind: "image", key: "image", label: "Picture", hint: "Shown 504 pixels wide. 2:1 works well." },
      { kind: "text", key: "eyebrow", label: "Label (optional)", max: 30 },
      { kind: "area", key: "title", label: "Title", max: 80 },
      { kind: "area", key: "text", label: "Text", max: 240 },
      { kind: "link", key: "link", label: "Link" },
    ],
    make: () => ({
      image: { alt: "", src: "" },
      eyebrow: "",
      title: "[Story title]",
      text: "[Two sentences that make someone want to read the rest.]",
      link: { label: "Read more →", url: "https://www.agenics.com/" },
    }),
  },
  details: {
    name: "Details",
    use: "Labeled lines for an event or an offer: date, time, place, price",
    group: "Content",
    bgs: SECTION,
    fields: [
      {
        kind: "items",
        key: "rows",
        label: "Lines",
        item: "line",
        min: 1,
        max: 8,
        fields: [
          { kind: "text", key: "label", label: "Label", max: 20 },
          { kind: "text", key: "value", label: "Detail", max: 90 },
        ],
      },
    ],
    make: () => ({
      rows: [
        { label: "Date", value: "[Weekday, Month Day]" },
        { label: "Time", value: "[Time, time zone]" },
        { label: "Where", value: "[Online, or the place]" },
      ],
    }),
  },
  button: {
    name: "Button",
    use: "A button on its own, with an optional second one",
    group: "Content",
    bgs: SECTION,
    fields: [
      { kind: "link", key: "button", label: "Button" },
      { kind: "link", key: "second", label: "Second button (optional)", optional: true },
    ],
    make: () => ({ button: { label: "Learn more →", url: "https://www.agenics.com/" }, second: { label: "", url: "" } }),
  },
  image: {
    name: "Picture",
    use: "A picture inside a section, with an optional caption",
    group: "Content",
    bgs: SECTION,
    fields: [
      { kind: "image", key: "image", label: "Picture", hint: "Shown 504 pixels wide." },
      { kind: "text", key: "link", label: "Picture links to (optional)" },
      { kind: "text", key: "caption", label: "Caption (optional)", max: 120 },
    ],
    make: () => ({ image: { alt: "", src: "" }, link: "", caption: "" }),
  },
  divider: {
    name: "Divider",
    use: "A thin gray line between sections",
    group: "Content",
    bgs: SECTION,
    fields: [],
    make: () => ({}),
  },
  signature: {
    name: "Signature",
    use: "Who the email is from: name, title and how to reach them",
    group: "Close",
    bgs: SECTION,
    fields: [
      { kind: "text", key: "name", label: "Name", max: 60 },
      { kind: "text", key: "title", label: "Title", max: 80 },
      { kind: "text", key: "contact", label: "Phone or email (optional)", max: 80 },
    ],
    make: () => ({ name: "[Name]", title: "[Title, Agenics Labs]", contact: "" }),
  },
  closing: {
    name: "Navy closing",
    use: "Headline, text, optional points and the last button",
    group: "Close",
    fields: [
      { kind: "text", key: "eyebrow", label: "Label (optional)", max: 40 },
      { kind: "area", key: "headline", label: "Headline", max: 70 },
      { kind: "area", key: "text", label: "Text", max: 260 },
      { kind: "lines", key: "items", label: "Points (optional)", min: 0, max: 5 },
      { kind: "link", key: "button", label: "Button" },
      { kind: "link", key: "second", label: "Second button (optional)", optional: true },
    ],
    make: () => ({
      eyebrow: "",
      headline: "[The one thing to do next.]",
      text: "[Why it's worth doing now, in a sentence or two.]",
      items: [],
      button: { label: "Learn more →", url: "https://www.agenics.com/" },
      second: { label: "", url: "" },
    }),
  },
  footer: {
    name: "Footer",
    use: "Logo, contact details, address. On every email",
    group: "Close",
    locked: true,
    fields: [{ kind: "area", key: "reason", label: "Why they get this email", max: 160 }],
    make: () => ({ reason: "You're receiving this because you subscribed to Agenics Labs updates." }),
  },
};

export const BLOCK_ORDER: EmailBlockType[] = [
  "logo",
  "hero",
  "rule",
  "intro",
  "heading",
  "text",
  "bullets",
  "stat",
  "features",
  "columns",
  "quote",
  "say",
  "story",
  "details",
  "image",
  "button",
  "divider",
  "signature",
  "closing",
];

/** A new block of a type, with its starting words. */
export function newBlock(type: EmailBlockType, bg?: EmailBg): EmailBlock {
  const spec = BLOCKS[type];
  return { uid: uid(), type, ...(spec.bgs ? { bg: bg ?? "white" } : {}), data: spec.make() };
}

/** The background a block shows on. */
export function bgOf(b: EmailBlock): EmailBg | "photo" | "cyan" {
  if (b.type === "intro" || b.type === "closing") return "navy";
  if (b.type === "hero") return "photo";
  if (b.type === "rule") return "cyan";
  if (b.type === "footer") return "gray";
  return b.bg ?? "white";
}
