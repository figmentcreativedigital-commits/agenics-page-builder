import { uid } from "../path";
import type { SheetDoc, SheetSection, SheetSectionType } from "../types";

/*
  One-pagers: US Letter sheets a rep can print or send. Each is a stack of sections. A section
  is data only; lib/onepager/render turns it into the page, and the editor shows that same page.

  Lists inside a section (stats, steps, table rows, cards) are edited as lines of text, one item
  per line with " | " between its parts. It is quick to type and paste, and it keeps the editor small.
*/

export type SheetField =
  | { kind: "text"; key: string; label: string }
  | { kind: "area"; key: string; label: string }
  /** A list of plain lines. */
  | { kind: "lines"; key: string; label: string; hint?: string }
  /** A list of objects, one per line, parts split by " | ". */
  | { kind: "rows"; key: string; label: string; parts: string[]; hint: string }
  /** A table: the first line is the column names. */
  | { kind: "table"; label: string; hint: string }
  /** Cards: a blank line between cards, the first line of each is its title. */
  | { kind: "cards"; key: string; label: string; hint: string };

export interface SheetSpec {
  name: string;
  use: string;
  fields: SheetField[];
  make: () => Record<string, unknown>;
}

export const SHEET_SECTIONS: Record<SheetSectionType, SheetSpec> = {
  hero: {
    name: "Title band",
    use: "The navy band at the top: label, title and one line under it",
    fields: [
      { kind: "text", key: "kicker", label: "Label" },
      { kind: "area", key: "title", label: "Title" },
      { kind: "area", key: "sub", label: "Line under the title" },
    ],
    make: () => ({ kicker: "[Topic]", title: "[The one idea, in a line]", sub: "[One sentence on why it matters.]" }),
  },
  stats: {
    name: "Big numbers",
    use: "Two or three figures side by side",
    fields: [{ kind: "rows", key: "items", label: "Numbers", parts: ["n", "l"], hint: "One per line: the number, then  |  then what it counts." }],
    make: () => ({ items: [{ n: "[69%]", l: "[what it counts]" }, { n: "[500]", l: "[what it counts]" }] }),
  },
  steps: {
    name: "Steps",
    use: "Numbered points, each with a title and a line",
    fields: [
      { kind: "text", key: "h", label: "Heading" },
      { kind: "rows", key: "items", label: "Steps", parts: ["t", "d"], hint: "One per line: the title, then  |  then the detail." },
    ],
    make: () => ({ h: "[Heading]", items: [{ t: "[Step one]", d: "[What to do.]" }, { t: "[Step two]", d: "[What to do.]" }] }),
  },
  text: {
    name: "Paragraph",
    use: "A heading and body text",
    fields: [
      { kind: "text", key: "h", label: "Heading" },
      { kind: "area", key: "x", label: "Text" },
    ],
    make: () => ({ h: "[Heading]", x: "[Two or three plain sentences.]" }),
  },
  list: {
    name: "Bullet list",
    use: "A heading and a list of points",
    fields: [
      { kind: "text", key: "h", label: "Heading" },
      { kind: "lines", key: "items", label: "Points", hint: "One per line." },
    ],
    make: () => ({ h: "[Heading]", items: ["[First point]", "[Second point]"] }),
  },
  table: {
    name: "Table",
    use: "A small table with a navy header row",
    fields: [
      { kind: "text", key: "h", label: "Heading" },
      { kind: "table", label: "Table", hint: "First line: the column names. Then one row per line. Put  |  between cells." },
    ],
    make: () => ({ h: "[Heading]", cols: ["[Column]", "[Column]"], rows: [["[Cell]", "[Cell]"]] }),
  },
  quote: {
    name: "Quote",
    use: "A quoted line and who said it",
    fields: [
      { kind: "area", key: "x", label: "Quote" },
      { kind: "text", key: "by", label: "Who said it" },
    ],
    make: () => ({ x: "[The quoted line.]", by: "[Source]" }),
  },
  say: {
    name: "Takeaway",
    use: "One line set apart in a tinted card, with a label",
    fields: [
      { kind: "text", key: "label", label: "Label" },
      { kind: "area", key: "x", label: "Line" },
    ],
    make: () => ({ label: "The takeaway", x: "[The one line to remember.]" }),
  },
  zones: {
    name: "Result ranges",
    use: "Pass, caution and fail ranges with what each means",
    fields: [
      { kind: "text", key: "h", label: "Heading" },
      { kind: "rows", key: "items", label: "Ranges", parts: ["range", "label", "d", "c"], hint: "One per line: range  |  label  |  what it means  |  pass, caution or fail." },
    ],
    make: () => ({ h: "[Heading]", items: [{ range: "Under 200", label: "Pass", d: "[What it means.]", c: "pass" }] }),
  },
  cards: {
    name: "Cards",
    use: "A grid of small cards, for a pocket guide",
    fields: [{ kind: "cards", key: "items", label: "Cards", hint: "Leave a blank line between cards. The first line of each is its title." }],
    make: () => ({ items: [{ h: "[Card title]", lines: ["[A line]", "[Another line]"] }] }),
  },
  sources: {
    name: "Sources",
    use: "Where the figures come from, in small print",
    fields: [{ kind: "area", key: "x", label: "Sources" }],
    make: () => ({ x: "Sources: [where each figure comes from]." }),
  },
  note: {
    name: "Team note",
    use: "A note for the team. Never printed",
    fields: [{ kind: "area", key: "x", label: "Note" }],
    make: () => ({ x: "[What is still to do on this sheet.]" }),
  },
};

export const SHEET_ORDER: SheetSectionType[] = ["hero", "stats", "text", "list", "steps", "table", "zones", "quote", "say", "cards", "sources", "note"];

export const newSection = (type: SheetSectionType): SheetSection => ({ uid: uid(), type, data: SHEET_SECTIONS[type].make() });

export function newSheet(name: string): SheetDoc {
  const now = Date.now();
  return { id: uid(), name: name.trim() || "New one-pager", audience: "", sections: [newSection("hero"), newSection("text"), newSection("say"), newSection("sources")], createdAt: now, updatedAt: now };
}

/* ---- Lists as lines of text, both ways ---- */

const str = (v: unknown) => (typeof v === "string" ? v : "");
const cut = (line: string) => line.split("|").map((s) => s.trim());

export function toText(f: SheetField, data: Record<string, unknown>): string {
  switch (f.kind) {
    case "text":
    case "area":
      return str(data[f.key]);
    case "lines":
      return ((data[f.key] as unknown[]) ?? []).map(str).join("\n");
    case "rows":
      return ((data[f.key] as Record<string, unknown>[]) ?? []).map((r) => f.parts.map((p) => str(r?.[p])).join(" | ").replace(/( \| )+$/, "")).join("\n");
    case "table":
      return [((data.cols as unknown[]) ?? []).map(str).join(" | "), ...((data.rows as unknown[][]) ?? []).map((r) => (r ?? []).map(str).join(" | "))].join("\n");
    case "cards":
      return ((data[f.key] as { h?: string; lines?: string[] }[]) ?? []).map((c) => [str(c?.h), ...(c?.lines ?? []).map(str)].join("\n")).join("\n\n");
  }
}

export function fromText(f: SheetField, text: string): Record<string, unknown> {
  const lines = text.split(/\r?\n/);
  const full = lines.map((l) => l.trim()).filter(Boolean);
  switch (f.kind) {
    case "text":
    case "area":
      return { [f.key]: text };
    case "lines":
      return { [f.key]: full };
    case "rows":
      return { [f.key]: full.map((l) => Object.fromEntries(f.parts.map((p, i) => [p, cut(l)[i] ?? ""]))) };
    case "table":
      return { cols: full[0] ? cut(full[0]) : [], rows: full.slice(1).map(cut) };
    case "cards":
      return {
        [f.key]: text
          .split(/\r?\n\s*\r?\n/)
          .map((c) => c.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))
          .filter((c) => c.length)
          .map(([h, ...rest]) => ({ h, lines: rest })),
      };
  }
}
