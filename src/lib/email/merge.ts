import type { EmailDoc } from "../types";

/*
  Merge tags. The rep emails are written with tags like {{FirstName}} and {{DealerName}}.
  Each email tool spells its tags its own way, and the spelling of a custom field is set in
  that tool's account, so the builder doesn't guess: the project keeps a short list of
  "{{DealerName}} is sent as …", typed once from the email tool's own merge tag menu, and
  every download swaps the tags. A tag with nothing typed goes out as written, and Review says so.
*/

const TAG = /\{\{([A-Za-z][A-Za-z0-9_]*)\}\}/g;

/** The tags used anywhere in these emails, in the order they first appear. */
export function tagsIn(emails: EmailDoc[]): string[] {
  const seen = new Set<string>();
  for (const e of emails) {
    for (const m of JSON.stringify([e.subject, e.preview, e.blocks.map((b) => b.data)]).matchAll(TAG)) seen.add(m[1]);
  }
  return [...seen];
}

export type MergeTags = Record<string, string>;

/** Text with each tag swapped for the email tool's spelling, where one is set. */
export function applyMerge(text: string, map: MergeTags | undefined, escape: (s: string) => string = (s) => s): string {
  if (!map) return text;
  return text.replace(TAG, (whole, name: string) => {
    const to = (map[name] ?? "").trim();
    return to ? escape(to) : whole;
  });
}

/** Tags in this email that still go out in the builder's own spelling. */
export function unmapped(email: EmailDoc, map: MergeTags | undefined): string[] {
  return tagsIn([email]).filter((t) => !(map?.[t] ?? "").trim());
}
