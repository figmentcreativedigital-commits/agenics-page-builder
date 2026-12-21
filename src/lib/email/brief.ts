import type { EmailDoc } from "../types";
import { PREVIEW_MAX, SUBJECT_MAX } from "./checks";
import { emailFrom } from "./templates";

/*
  Start from a brief. The questions the Agenics Email Brief Builder asked, answered here, make
  the email itself: subject, preview text, hero photo, navy intro and both buttons filled in,
  with the rest of the Article teaser layout left as prompts. What the brief was for (who it
  goes to, what the reader should do, why they'd care, when it sends) goes in the team note.
*/

export interface Brief {
  name: string;
  sendDate: string;
  audience: string;
  action: string;
  why: string;
  subject: string;
  preview: string;
  headline: string;
  lead: string;
  cta: string;
  ctaUrl: string;
  heroUrl: string;
  heroAlt: string;
  notes: string;
}

export const EMPTY_BRIEF: Brief = { name: "", sendDate: "", audience: "", action: "", why: "", subject: "", preview: "", headline: "", lead: "", cta: "", ctaUrl: "", heroUrl: "", heroAlt: "", notes: "" };

const HTTPS = /^https:\/\/\S+$/i;

/** What still stops the brief from making an email, in plain words. Empty when it is ready. */
export function briefProblems(b: Brief): string[] {
  const out: string[] = [];
  const need: [keyof Brief, string][] = [
    ["name", "Campaign name"],
    ["audience", "Audience"],
    ["action", "What the reader should do"],
    ["subject", "Subject line"],
    ["preview", "Preview text"],
    ["headline", "Headline"],
    ["cta", "Button words"],
    ["ctaUrl", "Button link"],
  ];
  const missing = need.filter(([k]) => !b[k].trim()).map(([, label]) => label);
  if (missing.length) out.push(`Still empty: ${missing.join(", ")}.`);
  if (b.subject.length > SUBJECT_MAX) out.push(`The subject is ${b.subject.length} characters. Phones show about ${SUBJECT_MAX}.`);
  if (b.preview.length > PREVIEW_MAX) out.push(`The preview text is ${b.preview.length} characters. Inboxes show about ${PREVIEW_MAX}.`);
  if (b.preview.trim() && b.preview.trim().toLowerCase() === b.subject.trim().toLowerCase()) out.push("The preview text repeats the subject. Use it to add to the subject.");
  if (b.ctaUrl.trim() && !HTTPS.test(b.ctaUrl.trim())) out.push("The button link must start with https://.");
  if (b.heroUrl.trim() && !HTTPS.test(b.heroUrl.trim())) out.push("The photo's address must start with https://.");
  if (b.heroUrl.trim() && !b.heroAlt.trim()) out.push("Describe the photo for people who can't see it.");
  return out;
}

/** Can the email be made? Length warnings don't stop it; empty or broken answers do. */
export const briefReady = (b: Brief) => !briefProblems(b).some((p) => p.startsWith("Still empty") || p.includes("must start") || p.startsWith("Describe"));

export function emailFromBrief(b: Brief): EmailDoc {
  const email = emailFrom("article", b.name);
  const button = { label: b.cta.trim(), url: b.ctaUrl.trim() };
  const note = [
    `For: ${b.audience.trim()}`,
    `The reader should: ${b.action.trim()}`,
    b.why.trim() ? `Why they'd care: ${b.why.trim()}` : "",
    b.sendDate ? `Sends: ${b.sendDate}` : "",
    b.notes.trim() ? `Notes: ${b.notes.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    ...email,
    subject: b.subject.trim(),
    preview: b.preview.trim(),
    note,
    blocks: email.blocks.map((x) => {
      if (x.type === "hero" && b.heroUrl.trim()) return { ...x, data: { ...x.data, image: { src: b.heroUrl.trim(), alt: b.heroAlt.trim() }, link: button.url } };
      if (x.type === "intro") return { ...x, data: { ...x.data, headline: b.headline.trim(), ...(b.lead.trim() ? { lead: b.lead.trim() } : {}), button } };
      if (x.type === "closing") return { ...x, data: { ...x.data, button } };
      return x;
    }),
  };
}
