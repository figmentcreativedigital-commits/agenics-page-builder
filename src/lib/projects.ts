import type { PageDoc, ProductLine } from "./types";

/*
  Projects. A project is what the builder saves: today a web page, later the emails, social
  graphics, sell sheets and ads that go with it (docs/studio-plan.md). It keeps the page's id,
  so page files, share links, versions and cloud copies made before projects open unchanged.

  What a project contains is worked out from its data, never from what was opened last.
  A template nobody has touched counts as not started, not as a page.
*/

export const PRODUCT_LINES: { id: ProductLine; label: string }[] = [
  { id: "dental", label: "Dental" },
  { id: "sterile", label: "Sterile processing" },
  { id: "medical", label: "Medical" },
  { id: "company", label: "Company-wide" },
];

export const productLineLabel = (id: ProductLine | undefined) => PRODUCT_LINES.find((l) => l.id === id)?.label ?? "";

/** The project's product line: the one someone picked, else what its name and copy say. */
export function productLineOf(p: PageDoc): ProductLine | undefined {
  if (p.productLine) return p.productLine;
  const text = `${p.name} ${p.slug} ${p.recipe}`.toLowerCase();
  if (/st108|affirm|sterile|spd/.test(text)) return "sterile";
  if (/dental|waterline|mycheck|standardcheck|rapidcheck|simcheck/.test(text)) return "dental";
  if (/medical|hospital|dialysis/.test(text)) return "medical";
  return undefined;
}

/** The kinds of work a project can hold. More arrive with each phase. */
export type Kind = "page" | "email" | "onepager" | "social";
export const KINDS: { id: Kind; label: string; plural: string }[] = [
  { id: "page", label: "Web page", plural: "Web pages" },
  { id: "email", label: "Email", plural: "Emails" },
  { id: "onepager", label: "One-pager", plural: "One-pagers" },
  { id: "social", label: "Social graphic", plural: "Social graphics" },
];

const isExample = (p: PageDoc) => p.name.startsWith("Example —") || p.name.startsWith("Example:");

/** Made from a template and never changed. */
export const notStarted = (p: PageDoc) => p.updatedAt === p.createdAt && !isExample(p) && !p.emails?.length && !p.sheets?.length && !p.graphics?.length;

/** What the project holds, from its data. */
export function contentsOf(p: PageDoc): Kind[] {
  const out: Kind[] = [];
  if (p.modules.length && !notStarted(p)) out.push("page");
  if (p.emails?.length) out.push("email");
  if (p.sheets?.length) out.push("onepager");
  if (p.graphics?.length) out.push("social");
  return out;
}

export type Sort = "newest" | "oldest";

export interface HomeFilter {
  kind: Kind | "all";
  line: ProductLine | "all";
  sort: Sort;
  query: string;
}

/** Home always opens this way: everything, newest first. */
export const HOME_DEFAULT: HomeFilter = { kind: "all", line: "all", sort: "newest", query: "" };

export function homeList(pages: PageDoc[], f: HomeFilter): PageDoc[] {
  const q = f.query.trim().toLowerCase();
  return pages
    .filter((p) => f.kind === "all" || contentsOf(p).includes(f.kind))
    .filter((p) => f.line === "all" || productLineOf(p) === f.line)
    .filter((p) => !q || `${p.name} ${p.slug}`.toLowerCase().includes(q))
    .sort((a, b) => (f.sort === "newest" ? b.updatedAt - a.updatedAt : a.updatedAt - b.updatedAt));
}

/* Home shows when the builder opens in a new tab. A reload while working stays in the editor. */
const SESSION_KEY = "agenics-page-builder:in-project";
export function startsOnHome(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) !== "1";
  } catch {
    return true;
  }
}
export function rememberInProject(on: boolean) {
  try {
    if (on) sessionStorage.setItem(SESSION_KEY, "1");
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* private window: Home shows on every reload */
  }
}
