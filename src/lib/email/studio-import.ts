import { uid } from "../path";
import { pageFromRecipe } from "../recipes";
import type { EmailBlock, EmailDoc, GraphicDoc, PageDoc, SheetDoc, SheetSection, TaskItem } from "../types";
import { newBlock } from "./blocks";
import { REP_REASON } from "./templates";

/*
  Bring a Content Studio project file (agenics-studio-project.json) into the builder.

  The Content Studio kept the dealer rep email sequence in one browser. Its Setup tab exports
  everything to a file; this turns that file into one project holding every email, so the
  whole team can open and edit them.

  What comes across: each email's subject, preview text, headline graphic words, body, button,
  "say this" card, order line and signature, in the Rep note layout. An email written in several state versions becomes
  one email per version. Merge tags ({{FirstName}}, {{DealerName}}, …) stay exactly as typed.
  Notes for the team, and buttons still waiting for a link, go in the email's team note, which
  is never sent.

  The rep PDFs come in as one-pagers and the content tracker as the project's tracker.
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

const block = (type: EmailBlock["type"], data: Record<string, unknown>): EmailBlock => ({ ...newBlock(type, "white"), data });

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
        if (x && b.t === "say") out.push(block("say", { label: str(b.label) || "Say this", text: x }));
        else if (x) out.push(block("quote", { text: `“${x}”${str(b.by) ? `\n${str(b.by)}` : ""}` }));
        break;
      case "btn": {
        flush();
        const href = str(b.href).trim();
        out.push(block("button", { button: { label: x, url: href }, second: { label: "", url: "" } }));
        if (!href) notes.push(`Link needed for “${x}”${str(b.note) ? `: ${str(b.note)}` : ""}.`);
        break;
      }
      case "order": {
        const item = b.item ? " (item #{{DealerItemNumber}})" : "";
        // The dealer's name is the link, as in the Content Studio
        paras.push(`${x} [${str(b.link) || "Order here"}]({{DealerProductLink}})${item}`);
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

  // The headline graphic becomes a navy band of live text: it reads in every inbox, with pictures off too
  const top: EmailBlock[] = [block("logo", {}), block("rule", {})];
  const line = str(g.line);
  if (str(g.big)) {
    top.push(block("intro", { eyebrow: str(g.eyebrow), headline: str(g.big), lead: line.split("|").map((s) => s.trim()).filter(Boolean).join(" · "), button: { label: "", url: "" } }));
  }

  const body = bodyOf(list(variant?.v.blocks ?? e.blocks), notes);
  const s = obj(str(e.signer) === "pres" ? settings.sigPres : settings.sigEric);
  const sig = str(s.name) ? [block("signature", { name: str(s.name), title: str(s.title), contact: str(s.contact) })] : [];
  const footer = block("footer", { reason: REP_REASON });
  return {
    id: uid(),
    name: `Rep ${n}${variant ? ` (${str(variant.v.label) || variant.key})` : ""}${e.status === "outline" ? " (outline)" : ""}: ${str(e.subject)}`,
    subject,
    preview: str(e.preview),
    template: "rep",
    blocks: [...top, block("text", { text: "Hi {{FirstName}}," }), ...body, ...sig, footer],
    note: notes.join("\n"),
    createdAt: at,
    updatedAt: at,
  };
}

export interface StudioImport {
  page: PageDoc;
  emails: number;
  sheets: number;
  tasks: number;
  graphics: number;
}

const LAYOUT: Record<string, GraphicDoc["layout"]> = { headline: "headline", stat: "stat", quote: "quote", steps: "steps", product: "headline" };

/** An email's headline graphic as a social graphic, with the email's subject as a starting caption. */
function graphicOf(raw: unknown, at: number): GraphicDoc | null {
  const e = obj(raw);
  const g = obj(e.graphic);
  if (!str(g.big)) return null;
  return {
    id: uid(),
    name: `Rep ${String(e.n ?? "").padStart(2, "0")}: ${str(e.subject)}`,
    layout: LAYOUT[str(g.layout)] ?? "headline",
    theme: "navy",
    eyebrow: str(g.eyebrow),
    big: str(g.big),
    line: str(g.line),
    caption: "",
    createdAt: at,
    updatedAt: at,
  };
}

const SHEET_TYPES = new Set<string>(["hero", "stats", "steps", "text", "list", "table", "quote", "say", "zones", "cards", "sources", "note"]);

/** A rep PDF as a one-pager. The Content Studio's sections are the builder's, so they come across as they are. */
function sheetOf(raw: unknown, at: number, emailByNumber: Map<number, string>): SheetDoc {
  const d = obj(raw);
  const sections: SheetSection[] = list(d.sections)
    .map(obj)
    .filter((s) => SHEET_TYPES.has(str(s.t)))
    .map((s) => {
      const { t, ...data } = s;
      return { uid: uid(), type: t as SheetSection["type"], data };
    });
  const emailId = emailByNumber.get(Number(d.email));
  return {
    id: uid(),
    name: str(d.name) || "One-pager",
    audience: str(d.audience),
    sections,
    // Its place on the rep hub
    ...(d.hub === false ? { hub: false } : {}),
    ...(str(d.hubCat) ? { hubCat: str(d.hubCat) } : {}),
    ...(typeof d.hubDesc === "string" ? { hubDesc: d.hubDesc } : {}),
    ...(emailId ? { emailId } : {}),
    createdAt: at,
    updatedAt: at,
  };
}

const STATUS = new Set(["Not started", "In progress", "Complete"]);
function taskOf(raw: unknown): TaskItem {
  const t = obj(raw);
  const status = str(t.status);
  return {
    id: uid(),
    item: str(t.item) + (typeof t.email === "number" ? ` (email ${t.email})` : ""),
    type: str(t.type),
    owner: str(t.owner),
    status: (STATUS.has(status) ? status : "Not started") as TaskItem["status"],
    done: str(t.done),
  };
}

/** A new project holding every email in a Content Studio file. Throws if there are too many. */
export function projectFromStudio(parsed: unknown): StudioImport {
  const p = obj(parsed);
  const settings = obj(p.settings);
  const now = Date.now();
  const emails: EmailDoc[] = [];
  const emailByNumber = new Map<number, string>();
  list(p.emails).forEach((raw) => {
    const e = obj(raw);
    // A few milliseconds apart, so the list keeps the sequence's order
    emails.push(emailOf(e, settings, null, now + emails.length));
    if (typeof e.n === "number") emailByNumber.set(e.n, emails[emails.length - 1].id);
    for (const [key, v] of Object.entries(obj(e.variants))) emails.push(emailOf(e, settings, { key, v: obj(v) }, now + emails.length));
  });
  if (emails.length > 40) throw new Error(`That file has ${emails.length} emails, counting state versions. A project holds 40.`);
  const sheets = list(p.docs).slice(0, 40).map((d, i) => sheetOf(d, now + i, emailByNumber));
  // The hub's own words; a folder address still holding a [placeholder] is left for the team to set
  const base = str(settings.hubBase);
  const hub = str(settings.hubTitle) || str(settings.hubIntro) ? { title: str(settings.hubTitle) || "Rep Resource Hub", intro: str(settings.hubIntro), base: /\[/.test(base) ? "" : base } : undefined;
  const tasks = list(p.tracker).slice(0, 200).map(taskOf);
  const graphics = list(p.emails)
    .map((e, i) => graphicOf(e, now + i))
    .filter((g): g is GraphicDoc => !!g)
    .slice(0, 80);
  const page: PageDoc = { ...pageFromRecipe("blank", "Dealer rep emails"), modules: [], emails, ...(sheets.length ? { sheets } : {}), ...(graphics.length ? { graphics } : {}), ...(tasks.length ? { tasks } : {}), ...(hub && sheets.length ? { hub } : {}) };
  // Brought-in work is the team's from the start: it counts as changed, so cloud save sends it up
  page.updatedAt = page.createdAt + 1;
  return { page, emails: emails.length, sheets: sheets.length, tasks: tasks.length, graphics: graphics.length };
}

/**
 * The same Content Studio file opened on a project that already holds it: fill in what the
 * project's one-pagers are missing for the rep hub (category, description, the email each
 * goes with) and nothing else. One-pagers are matched by name; nothing typed since is touched.
 */
export function hubTopUp(have: PageDoc, fresh: PageDoc): { sheets: SheetDoc[]; hub?: PageDoc["hub"]; filled: number } {
  const freshEmail = new Map((fresh.emails ?? []).map((e) => [e.id, e.name]));
  const haveEmail = new Map((have.emails ?? []).map((e) => [e.name, e.id]));
  let filled = 0;
  const sheets = (have.sheets ?? []).map((s) => {
    const f = (fresh.sheets ?? []).find((x) => x.name === s.name);
    if (!f) return s;
    const emailId = f.emailId ? haveEmail.get(freshEmail.get(f.emailId) ?? "") : undefined;
    const add: Partial<SheetDoc> = {
      ...(s.hub === undefined && f.hub === false ? { hub: false } : {}),
      ...(s.hubCat === undefined && f.hubCat ? { hubCat: f.hubCat } : {}),
      ...(s.hubDesc === undefined && f.hubDesc !== undefined ? { hubDesc: f.hubDesc } : {}),
      ...(s.emailId === undefined && emailId ? { emailId } : {}),
    };
    if (!Object.keys(add).length) return s;
    filled++;
    return { ...s, ...add };
  });
  return { sheets, hub: have.hub ? undefined : fresh.hub, filled };
}
