import JSZip from "jszip";
import { download } from "../exporters";
import { getImageBlob } from "../images";
import { slugify } from "../path";
import { useRules } from "../tracking";
import type { EmailBlock, EmailDoc, EmailImage } from "../types";
import { checkEmail, trackedHref, trackedList } from "./checks";
import { type MergeTags, applyMerge } from "./merge";
import { esc } from "./render";
import { renderEmail, resolveSrc } from "./render";

/*
  What leaves the builder. Pictures from a web address stay at that address; builder files
  (the brand kit) get this site's full address; uploads only travel in the .zip, as images/…,
  because pasted HTML can't carry a file. Tracked buttons carry their UTM tags in every form.
*/

const origin = () => (typeof window === "undefined" ? "" : window.location.origin);

/** The link callback that adds UTM tags when the email's tracking is on. */
export function hrefs(email: EmailDoc) {
  const tax = useRules.getState().taxonomy;
  return (url: string, b: EmailBlock) => {
    const d = b.data as Record<string, { url?: string; label?: string } | undefined>;
    const label = [d.button, d.second, d.link].find((l) => l && typeof l === "object" && l.url === url)?.label ?? "";
    return trackedHref(tax, email, url, b, label);
  };
}

/** The email's HTML as it goes out (uploads left out), with merge tags in the email tool's spelling. */
export function emailHtml(email: EmailDoc, merge?: MergeTags) {
  const out = renderEmail(email, { origin: origin(), href: hrefs(email) });
  return { body: applyMerge(out.body, merge, esc), doc: applyMerge(out.doc, merge, esc) };
}

export const emailFileName = (email: EmailDoc) => `agenics-email-${slugify(email.name) || "email"}`;

export function downloadEmailHtml(email: EmailDoc, merge?: MergeTags) {
  download(new Blob([emailHtml(email, merge).doc], { type: "text/html" }), `${emailFileName(email)}.html`);
}

/** The part to paste into an email tool's HTML or code block. */
export async function copyEmailHtml(email: EmailDoc, merge?: MergeTags) {
  await navigator.clipboard.writeText(emailHtml(email, merge).body);
}

function brief(email: EmailDoc, merge?: MergeTags): string {
  const tax = useRules.getState().taxonomy;
  const issues = checkEmail(email, 0, merge);
  const tracked = trackedList(tax, email);
  return [
    `Email: ${email.name}`,
    "",
    `Subject: ${applyMerge(email.subject, merge) || "(none yet)"}`,
    `Preview text: ${applyMerge(email.preview, merge) || "(none yet)"}`,
    "",
    "Files",
    "  email.html  The whole email. Import or paste it into your email tool.",
    "  images/     Pictures uploaded in the builder. Upload them with the HTML, or host them",
    "              and replace images/… with their web addresses.",
    "",
    "Unsubscribe and mailing address: added by your email tool when it sends.",
    "",
    ...(tracked.length ? ["Tracked links", ...tracked.map((t) => `  ${t.label}: ${t.url}`), ""] : []),
    ...(issues.length ? ["Still to check", ...issues.map((i) => `  ${i.level === "error" ? "Fix" : "Check"}: ${i.message}`), ""] : []),
  ].join("\r\n");
}

/** The .zip: email.html, the uploaded pictures and a short note. */
export async function downloadEmailZip(email: EmailDoc, merge?: MergeTags) {
  const zip = new JSZip();
  const files = new Map<string, string>();
  const used = new Set<string>();
  for (const b of email.blocks) {
    const img = (b.data as { image?: EmailImage }).image;
    if (!img?.id || img.src || files.has(img.id)) continue;
    const blob = await getImageBlob(img.id);
    if (!blob) continue;
    const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").replace("svg+xml", "svg");
    let name = slugify((img.name || "").replace(/\.[a-z0-9]+$/i, "")) || `picture-${files.size + 1}`;
    while (used.has(name)) name += "-2";
    used.add(name);
    files.set(img.id, `images/${name}.${ext}`);
    zip.file(`images/${name}.${ext}`, blob);
  }
  const html = renderEmail(email, {
    origin: origin(),
    href: hrefs(email),
    src: (img) => (img.id && !img.src ? files.get(img.id) ?? "" : resolveSrc(img, origin())),
  }).doc;
  zip.file("email.html", applyMerge(html, merge, esc));
  zip.file("README.txt", brief(email, merge));
  download(await zip.generateAsync({ type: "blob" }), `${emailFileName(email)}.zip`);
}
