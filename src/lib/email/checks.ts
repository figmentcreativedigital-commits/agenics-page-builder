import { finalUrlFor, saveProblems, EMPTY_INPUT, type LinkInput, type Taxonomy } from "../utm-rules";
import { type MergeTags, unmapped } from "./merge";
import type { EmailBlock, EmailDoc, EmailImage, EmailLink, EmailTracking } from "../types";
import { BLOCKS } from "./blocks";

/*
  Review for an email, and its tracked links. Errors stop nothing (the team decides), but they
  are what would look broken or embarrassing in an inbox: words left in [brackets], a button
  with nowhere to go, a picture with no description for screen readers.
*/

export interface EmailIssue {
  level: "error" | "warn";
  message: string;
  uid?: string;
}

export const SUBJECT_MAX = 60;
export const PREVIEW_MAX = 110;
/** Gmail cuts off an email's HTML past about 102 KB and shows "View entire message". */
export const GMAIL_CLIP = 102_000;

// Words in [brackets] are a placeholder, unless an address follows: [words](address) is a link
const PLACEHOLDER = /\[[^\]]*\](?!\()/;
const INLINE = /\[([^\]\n]+)\]\(([^)\s]*)\)/g;
// A merge tag alone is a link too: the email platform swaps in the address when it sends
const LINKABLE = /^(https:\/\/|http:\/\/|mailto:|tel:|\{\{[A-Za-z]+\}\}$)/i;

/** Every bit of text in a block, for the placeholder check. */
function texts(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(texts);
  if (v && typeof v === "object") {
    return Object.entries(v as Record<string, unknown>)
      .filter(([k]) => k !== "src" && k !== "id" && k !== "url" && k !== "icon" && k !== "link" && k !== "name")
      .flatMap(([, x]) => texts(x));
  }
  return [];
}

function images(b: EmailBlock): { img: EmailImage; required: boolean }[] {
  const d = b.data as Record<string, unknown>;
  if (b.type === "hero") return [{ img: d.image as EmailImage, required: true }];
  if (b.type === "story" || b.type === "image") return [{ img: d.image as EmailImage, required: b.type === "image" }];
  return [];
}

export function links(b: EmailBlock): { link: EmailLink; optional: boolean; what: string }[] {
  const d = b.data as Record<string, unknown>;
  const out: { link: EmailLink; optional: boolean; what: string }[] = [];
  // A navy intro can go without a button (a note to reps); every other button must lead somewhere
  if (d.button) out.push({ link: d.button as EmailLink, optional: b.type === "intro", what: "button" });
  if (d.second && (d.second as EmailLink).label?.trim()) out.push({ link: d.second as EmailLink, optional: true, what: "second button" });
  if (b.type === "story" && d.link) out.push({ link: d.link as EmailLink, optional: false, what: "link" });
  return out;
}

export function checkEmail(email: EmailDoc, htmlSize = 0, merge?: MergeTags): EmailIssue[] {
  const out: EmailIssue[] = [];
  const loose = unmapped(email, merge);
  if (loose.length) {
    out.push({
      level: "warn",
      message: `${loose.map((t) => `{{${t}}}`).join(", ")} ${loose.length === 1 ? "goes" : "go"} out as written. Under Merge tags, type what your email tool calls ${loose.length === 1 ? "it" : "them"}.`,
    });
  }
  if (!email.subject.trim()) out.push({ level: "error", message: "Add a subject line." });
  else if (email.subject.length > SUBJECT_MAX) out.push({ level: "warn", message: `The subject is ${email.subject.length} characters. Phones show about ${SUBJECT_MAX}.` });
  if (!email.preview.trim()) out.push({ level: "warn", message: "Add preview text. Inboxes show it next to the subject." });
  else if (email.preview.length > PREVIEW_MAX) out.push({ level: "warn", message: `The preview text is ${email.preview.length} characters. Inboxes show about ${PREVIEW_MAX}.` });
  if (PLACEHOLDER.test(email.subject) || PLACEHOLDER.test(email.preview)) out.push({ level: "error", message: "The subject or preview text still has words in [brackets]." });

  for (const b of email.blocks) {
    const name = BLOCKS[b.type].name;
    if (texts(b.data).some((t) => PLACEHOLDER.test(t))) out.push({ level: "error", uid: b.uid, message: `${name}: replace the words in [brackets].` });
    for (const t of texts(b.data)) {
      for (const m of t.matchAll(INLINE)) {
        if (!LINKABLE.test(m[2])) out.push({ level: "error", uid: b.uid, message: `${name}: the link on “${m[1]}” must start with https://, mailto: or tel:.` });
      }
    }
    for (const { img, required } of images(b)) {
      const has = !!(img?.src?.trim() || img?.id);
      if (!has) {
        if (required) out.push({ level: "error", uid: b.uid, message: `${name}: add a picture, or remove the block.` });
        continue;
      }
      if (!img.alt?.trim()) out.push({ level: "error", uid: b.uid, message: `${name}: describe the picture for people who can't see it.` });
      if (img.id && !img.src) out.push({ level: "warn", uid: b.uid, message: `${name}: this picture is an upload, so it goes out only in the .zip. To paste the HTML, use the picture's web address instead.` });
      if (img.src && img.src.startsWith("http://")) out.push({ level: "warn", uid: b.uid, message: `${name}: the picture's address starts with http://. Use https:// so it shows in every inbox.` });
    }
    for (const { link, optional, what } of links(b)) {
      const label = link?.label?.trim() ?? "";
      const url = link?.url?.trim() ?? "";
      if (!label && !url) {
        if (!optional) out.push({ level: "error", uid: b.uid, message: `${name}: the ${what} has no words or link.` });
        continue;
      }
      if (!label) out.push({ level: "error", uid: b.uid, message: `${name}: the ${what} has no words.` });
      if (!url) out.push({ level: "error", uid: b.uid, message: `${name}: the ${what} doesn't go anywhere yet.` });
      else if (!LINKABLE.test(url)) out.push({ level: "error", uid: b.uid, message: `${name}: the ${what}'s link must start with https://, mailto: or tel:.` });
    }
  }
  if (!email.blocks.some((b) => b.type === "footer")) out.push({ level: "error", message: "The footer is missing." });
  if (htmlSize > GMAIL_CLIP) out.push({ level: "warn", message: `The email is ${Math.round(htmlSize / 1000)} KB. Gmail cuts emails off past about 102 KB.` });
  return out;
}

/* ------------------------------------------------------------------ */
/* Tracked buttons                                                      */
/* ------------------------------------------------------------------ */

export const emptyEmailTracking = (): EmailTracking => ({ goal: "", audience: "", product: "", initiative: "lifecycle_email", timeframe: "" });

/** Only links to Agenics' own site get UTM tags; mailto:, tel: and other sites are left alone. */
export const tracks = (url: string) => /^https:\/\/(www\.)?agenics\.com(\/|$|\?|#)/i.test(url.trim());

/** What a button asks people to do, from its words, in the UTM tool's list of actions. */
export function actionFor(label: string): string {
  const l = label.toLowerCase();
  if (/regist|save your seat|sign up for/.test(l)) return "register";
  if (/order|buy|shop|get the kit/.test(l)) return "buy_kit";
  if (/reorder/.test(l)) return "reorder";
  if (/watch|video|recording/.test(l)) return "watch_video";
  if (/download|guide|pdf/.test(l)) return "download";
  if (/talk|contact|ask|call/.test(l)) return "contact_us";
  if (/result/.test(l)) return "view_results";
  if (/book|consult/.test(l)) return "book_consult";
  return "learn_more";
}

export function placementFor(b: EmailBlock): string {
  return b.type === "hero" || b.type === "intro" ? "email_header" : "email_body";
}

export function linkInputFor(t: EmailTracking, url: string, b: EmailBlock, label: string): LinkInput {
  return {
    ...EMPTY_INPUT,
    baseUrl: url.trim(),
    goal: t.goal,
    audience: t.audience,
    product: t.product,
    initiative: t.initiative,
    timeframe: t.timeframe,
    channel: "email",
    placement: placementFor(b),
    action: actionFor(label),
  };
}

/** The address a button goes to, with UTM tags when tracking is on. */
export function trackedHref(tax: Taxonomy, email: EmailDoc, url: string, b: EmailBlock, label: string): string {
  if (!email.tracking || !tracks(url)) return url;
  return finalUrlFor(tax, linkInputFor(email.tracking, url, b, label)) || url;
}

/** Every tracked link in the email: what it says, where it goes, and anything missing. */
export function trackedList(tax: Taxonomy, email: EmailDoc) {
  if (!email.tracking) return [];
  const t = email.tracking;
  return email.blocks.flatMap((b) =>
    links(b)
      .filter(({ link }) => link.url && tracks(link.url))
      .map(({ link }) => ({
        uid: b.uid,
        label: link.label,
        url: trackedHref(tax, email, link.url, b, link.label),
        problems: saveProblems(tax, linkInputFor(t, link.url, b, link.label)),
      })),
  );
}
