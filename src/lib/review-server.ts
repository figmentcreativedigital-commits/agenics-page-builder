import type { PageDoc } from "./types";

/*
  What someone with the view-only passcode gets of a project: the work itself, read-only.
  The team's own things stay behind: notes on emails, the tracker, the page's share secret,
  and the names of who saved it.
*/

/** A project as a reviewer sees it, with uploaded pictures given their web addresses. */
export function forReview(page: PageDoc, uploads: Record<string, string>): PageDoc {
  const out = structuredClone(page) as PageDoc;
  delete out.cloud;
  delete out.share;
  delete out.tasks;
  delete out.editedBy;
  for (const e of out.emails ?? []) delete e.note;
  // Any picture saved as an upload (an id, no address) gets the address it was uploaded to
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.id === "string" && uploads[o.id] && !o.src && ("alt" in o || "name" in o || "w" in o)) {
      o.src = uploads[o.id];
      o.id = null;
    }
    Object.values(o).forEach(walk);
  };
  walk(out.modules);
  walk(out.emails);
  walk(out.graphics);
  walk(out.sheets);
  return out;
}

export const upForReview = (page: Pick<PageDoc, "review"> | null | undefined) => !!page?.review?.on;

export interface ReviewCard {
  id: string;
  name: string;
  /** When the team put it up, and who. */
  at: number;
  by: string;
  updatedAt: number;
  page: boolean;
  emails: number;
  sheets: number;
  graphics: number;
  open: number;
}
