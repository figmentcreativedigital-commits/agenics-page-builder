import { uid } from "../path";
import { pageFromRecipe } from "../recipes";
import type { EmailBlock, EmailDoc, PageDoc } from "../types";
import { newBlock } from "./blocks";
import { TEMPLATES } from "./templates";

/*
  Bring a Content Studio project file (agenics-studio-project.json) into the builder.

  The Content Studio kept the dealer rep email sequence in one browser. Its Setup tab exports
  everything to a file; this turns that file into one project holding every email, so the
  whole team can open and edit them.

  What comes across: each email's subject, preview text, headline graphic words, body, button,
  "say this" line, order line and signature. An email written in several state versions becomes
  one email per version. Merge tags ({{FirstName}}, {{DealerName}}, …) stay exactly as typed.
  Notes for the team, and buttons still waiting for a link, go in the email's team note, which
  is never sent.

  What doesn't yet: the rep PDFs and the content tracker. The count of each is reported so
  nobody thinks they came along.
*/

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});

/** Is this the Content Studio's project file? */
export function isStudioFile(parsed: unknown): boolean {
  const p = obj(parsed);
  const first = obj(list(p.emails)[0]);
  return Array.isArray(p.emails) && p.emails.length > 0 && typeof first.n === "number" && Array.isArray(first.blocks) && !("format" in p);
}

const block = (type: EmailBlock["type"], data: Record<string, unknown>): EmailBlock => ({ ...newBlock(type, type === "footer" ? undefined : "white"), data });

function signature(settings: Raw, signer: string): string {
  const s = obj(signer === "pres" ? settings.sigPres : settings.sigEric);
  return [str(s.name), str(s.title), str(s.contact)].filter(Boolean).join("\n");
}

/** One Content Studio email body as builder blocks, plus what belongs in the team note. */
function bodyOf(blocks: unknown[], notes: string[]): EmailBlock[] {
  const out: EmailBlock[] = [];
  let paras: string[] = [];
  const flush = () => {
    if (paras.length) out.push(block("text", { text: paras.join("\n\n") }));
    paras = [];
  };
  for (const raw of blocks) {
    const b = obj(raw);
    if (b.off) continue;
    const x = str(b.x).trim();
    switch (b.t) {
      case "p":
      case "h":
        if (x) paras.push(b.t === "h" ? `**${x}**` : x);
        break;
      case "ul":
        flush();
        out.push(block("bullets", { lead: "", items: list(b.items).map(str).filter(Boolean) }));
        break;
      case "ol":
        flush();
        // Bullets have dots, not numbers, so the number is kept in the words
        out.push(block("bullets", { lead: "", items: list(b.items).map((it, i) => `${i + 1}. ${str(it)}`) }));
        break;
      case "say":
      case "quote":
        flush();
        if (x) out.push(block("quote", { text: b.t === "say" ? `${str(b.label) || "Say this"}: “${x}”` : `“${x}”${str(b.by) ? `\n${str(b.by)}` : ""}` }));
        break;
      case "btn": {
        flush();
        const href = str(b.href).trim();
        out.push(block("button", { button: { label: x, url: href }, second: { label: "", url: "" } }));
        if (!href) notes.push(`Link needed for “${x}”${str(b.note) ? `: ${str(b.note)}` : ""}.`);
        break;
      }
      case "order": {
        flush();
        const item = b.item ? " (item #{{DealerItemNumber}})" : "";
        out.push(block("text", { text: `${x} ${str(b.link) || "{{DealerName}}"}${item}.` }));
        out.push(block("button", { button: { label: "Order here", url: "{{DealerProductLink}}" }, second: { label: "", url: "" } }));
        break;
      }
      case "note":
        if (x) notes.push(x);
        break;
      default:
        if (x) paras.push(x);
    }
  }
  flush();
  return out;
}

function emailOf(e: Raw, settings: Raw, variant: { key: string; v: Raw } | null, at: number): EmailDoc {
  const n = String(e.n ?? "").padStart(2, "0");
  const g = obj(e.graphic);
  const subject = str(variant?.v.subject) || str(e.subject);
  const notes: string[] = [];
  if (e.status === "outline") notes.push("Outline only. Final copy still to be written.");
  if (str(e.alt)) notes.push(`Alternate subject: ${str(e.alt)}`);
  if (variant) notes.push(`Version: ${str(variant.v.label) || variant.key}. Send it to that segment only.`);
  if (str(e.product)) notes.push(`Product: ${str(e.product)}.`);

  const top: EmailBlock[] = [];
  if (str(g.big)) top.push(block("heading", { eyebrow: str(g.eyebrow), headline: str(g.big) }));
  const line = str(g.line);
  if (line.includes("|")) top.push(block("bullets", { lead: "", items: line.split("|").map((s) => s.trim()).filter(Boolean) }));
  else if (line) top.push(block("text", { text: line }));

  const body = bodyOf(list(variant?.v.blocks ?? e.blocks), notes);
  const sig = signature(settings, str(e.signer));
  const footer = newBlock("footer");
  return {
    id: uid(),
    name: `Rep ${n}${variant ? ` (${str(variant.v.label) || variant.key})` : ""}${e.status === "outline" ? " (outline)" : ""}: ${str(e.subject)}`,
    subject,
    preview: str(e.preview),
    template: TEMPLATES[0].id,
    blocks: [...top, block("text", { text: "Hi {{FirstName}}," }), ...body, ...(sig ? [block("text", { text: sig })] : []), footer],
    note: notes.join("\n"),
    createdAt: at,
    updatedAt: at,
  };
}

export interface StudioImport {
  page: PageDoc;
  emails: number;
  /** Parts of the file that have no home in the builder yet. */
  left: { pdfs: number; tracker: number };
}

/** A new project holding every email in a Content Studio file. Throws if there are too many. */
export function projectFromStudio(parsed: unknown): StudioImport {
  const p = obj(parsed);
  const settings = obj(p.settings);
  const now = Date.now();
  const emails: EmailDoc[] = [];
  list(p.emails).forEach((raw) => {
    const e = obj(raw);
    // A few milliseconds apart, so the list keeps the sequence's order
    emails.push(emailOf(e, settings, null, now + emails.length));
    for (const [key, v] of Object.entries(obj(e.variants))) emails.push(emailOf(e, settings, { key, v: obj(v) }, now + emails.length));
  });
  if (emails.length > 40) throw new Error(`That file has ${emails.length} emails, counting state versions. A project holds 40.`);
  const page: PageDoc = { ...pageFromRecipe("blank", "Dealer rep emails"), modules: [], emails };
  return { page, emails: emails.length, left: { pdfs: list(p.docs).length, tracker: list(p.tracker).length } };
}
