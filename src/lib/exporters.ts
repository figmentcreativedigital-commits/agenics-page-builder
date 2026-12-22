"use client";

import JSZip from "jszip";
import { adviseOn, shownInk } from "./advice";
import { checkPage, isPlaceholder, measure } from "./checks";
import { fitOf } from "./crop";
import { TEXT_COLORS } from "./ink";
import { blobToDataUrl, dataUrlToBlob, getImageBlob, putImage } from "./images";
import { BACKGROUNDS, IMAGE_KINDS, MODULES, bgOf, isShown, moduleFields } from "./modules";
import { expand, getAt, itemNumber, slugify, uid } from "./path";
import { articleCode, isArticle } from "./article";
import { postsSnippet, type PostsData } from "./blog";
import { plainText } from "./richtext";
import { trackingBrief, trackingCsv, useRules } from "./tracking";
import type { CtaVal, ImageVal, PageDoc } from "./types";

const FORMAT = "agenics-page-builder@1";

function extFor(type?: string, name?: string) {
  if (type?.includes("png")) return "png";
  if (type?.includes("webp")) return "webp";
  if (type?.includes("svg")) return "svg";
  if (type?.includes("jpeg") || type?.includes("jpg")) return "jpg";
  const fromName = name?.split(".").pop();
  return fromName && fromName.length <= 4 ? fromName.toLowerCase() : "jpg";
}

/** Every image slot in the page with the file name it should be uploaded under. */
export function imageSlots(page: PageDoc) {
  const out: { moduleIndex: number; path: string; label: string; image: ImageVal; file: string; ratio: string }[] = [];
  const slug = page.slug || slugify(page.name) || "page";
  page.modules.forEach((m, mi) => {
    const meta = MODULES[m.type];
    for (const [pattern, spec] of Object.entries(meta.fields)) {
      if (spec.kind !== "image" || !isShown(m, pattern)) continue;
      for (const path of expand(pattern, m.data)) {
        const im = getAt(m.data, path) as ImageVal;
        const k = IMAGE_KINDS[spec.image!];
        const idx = itemNumber(path).replace(/\./g, "-");
        const file = `agenics-${slug}-${String(mi + 1).padStart(2, "0")}-${meta.code.toLowerCase()}-${slugify(spec.label)}${
          idx ? `-${idx}` : ""
        }-${k.ratio.replace(":", "x")}.${extFor(im?.type, im?.name)}`;
        out.push({ moduleIndex: mi, path, label: spec.label, image: im, file, ratio: k.ratio });
      }
    }
  });
  return out;
}

export function buildBrief(page: PageDoc): string {
  const lines: string[] = [];
  const slots = imageSlots(page);
  const issues = checkPage(page);
  const tips = adviseOn(page);
  lines.push(`# ${page.name}`, "");
  lines.push(`- **URL slug:** /${page.slug || "[set a slug]"}`);
  lines.push(`- **SEO title:** ${page.seoTitle || "[missing]"} (${page.seoTitle.length}/60)`);
  lines.push(`- **Meta description:** ${page.metaDescription || "[missing]"} (${page.metaDescription.length}/160)`);
  lines.push(`- **Blocks:** ${page.modules.length}`);
  lines.push(`- **Exported:** ${new Date().toLocaleString("en-US")}`, "");
  lines.push(
    "Build each block below as one Squarespace section, in this order. Fonts, colors and button styles come from Site Styles. Upload each image under the file name shown. Paragraph formatting is written as Markdown: **bold**, _italic_ and [link text](address). Text is the standard color for its background unless a line says \"text color\". Each image line says how the picture meets its frame.",
    "",
  );

  page.modules.forEach((m, mi) => {
    const meta = MODULES[m.type];
    const variant = meta.variants.find((v) => v.id === m.variant)?.label;
    lines.push(`## ${mi + 1}. ${meta.code} ${meta.name}${variant ? ` — ${variant}` : ""}`, "");
    lines.push(`_Squarespace: ${meta.squarespace}_`, "");
    const bg = bgOf(m);
    const settings = [
      bg ? `Background: ${BACKGROUNDS[bg].label} (${BACKGROUNDS[bg].hex})` : "",
      m.style?.space && m.style.space !== "regular" ? `Spacing: ${m.style.space}` : "",
      m.anchor ? `Section link: #${m.anchor} (set as the section's anchor ID)` : "",
    ].filter(Boolean);
    if (settings.length) lines.push(`- ${settings.join(" · ")}`);
    const removed = meta.elements.filter((e) => m.hidden?.includes(e.id)).map((e) => e.label);
    if (removed.length) lines.push(`- Hidden (leave out of the build): ${removed.join(", ")}`);
    if (m.note) lines.push(`- **Note:** ${m.note}`);
    if (settings.length || removed.length || m.note) lines.push("");
    for (const { path, spec } of moduleFields(m.type, m.variant, m.data, m.hidden)) {
      {
        const v = getAt(m.data, path);
        const n = itemNumber(path);
        const label = `${spec.label}${n ? ` ${n}` : ""}`;
        if (spec.kind === "text") {
          const s = String(v ?? "");
          if (!s && spec.optional) continue;
          const plain = spec.rich ? plainText(s) : s;
          const r = measure(plain, spec.limit);
          const flag = isPlaceholder(plain) ? " ⚠ placeholder" : r?.over ? ` ⚠ over limit (${r.used}/${r.max})` : "";
          // A picked text color, in plain words with its value
          const ink = shownInk(m, path);
          lines.push(`- **${label}:** ${s || "—"}${flag}${ink ? ` · text color: ${TEXT_COLORS[ink].label} (${TEXT_COLORS[ink].hex})` : ""}`);
        } else if (spec.kind === "cta") {
          const c = v as CtaVal;
          if (!c?.label && spec.optional) continue;
          lines.push(`- **${label}:** ${c?.label || "—"} → ${c?.href || "⚠ no link"}`);
        } else if (spec.kind === "href") {
          lines.push(`- **${label}:** ${v || "⚠ no link"}`);
        } else if (spec.kind === "icon") {
          lines.push(`- **${label}:** ${v || "check"} (Agenics icon set, /specs)`);
        } else if (spec.kind === "image") {
          const slot = slots.find((s) => s.moduleIndex === mi && s.path === path);
          const im = v as ImageVal;
          const has = !!(im?.id || im?.src);
          // How the picture meets its frame, in plain words with the CSS value
          const fit = !has
            ? ""
            : fitOf(im, spec.image!) === "fit"
              ? " · fit: whole image inside the frame, not cropped (object-fit: contain)"
              : ` · fit: fill the ${slot?.ratio} frame, cropped to fit (object-fit: cover)`;
          lines.push(
            `- **${label} (${slot?.ratio}):** ${im?.id || im?.src ? `images/${slot?.file}` : "⚠ no image yet"} · alt: ${
              im?.alt ? `"${im.alt}"` : "⚠ missing"
            }${fit}${im?.focus ? ` · focal point ${im.focus.x}% across, ${im.focus.y}% down` : ""}${
              im?.zoom && im.zoom > 1 ? ` · zoomed to ${Math.round(im.zoom * 100)}%` : ""
            }`,
          );
        }
      }
    }
    lines.push("");
  });

  // Links to the page from email, social, ads and print (Page settings › Tracking)
  lines.push(...trackingBrief(useRules.getState().taxonomy, page));

  const notes = page.modules.filter((m) => m.note);
  if (issues.length || notes.length || tips.length) {
    lines.push("## Open items", "");
    issues.forEach((i) => lines.push(`- ${i.level === "error" ? "**Fix:**" : "Check:"} ${i.message}`));
    tips.forEach((t) => lines.push(`- Design tip: ${t.title}.`));
    notes.forEach((m) => lines.push(`- Note on ${MODULES[m.type].code} ${MODULES[m.type].name}: ${m.note}`));
    lines.push("");
  }
  return lines.join("\n");
}

/** The stored upload, or the file bundled with the app for worked examples. */
async function slotBlob(image?: ImageVal): Promise<Blob | undefined> {
  if (image?.id) return getImageBlob(image.id);
  if (image?.src) {
    const res = await fetch(image.src);
    return res.ok ? res.blob() : undefined;
  }
  return undefined;
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Exports never carry the share secret: whoever imports a page gets their own link. */
function withoutShare(page: PageDoc): PageDoc {
  const copy = { ...page };
  delete copy.share;
  // Cloud save's mark belongs to this browser's copy, not to a file someone else opens
  delete copy.cloud;
  return copy;
}

const baseName = (page: PageDoc) => `agenics-${page.slug || slugify(page.name) || "page"}`;

export function downloadBrief(page: PageDoc) {
  download(new Blob([buildBrief(page)], { type: "text/markdown" }), `${baseName(page)}-brief.md`);
}

/** The post list as one paste for a code block: styles, every post, schema and the filter script. */
export function buildPostsCode(page: PageDoc): string | null {
  const slots = imageSlots(page);
  const parts = page.modules
    .map((m, mi) => {
      if (m.type !== "posts") return null;
      const data = m.data as unknown as PostsData;
      return postsSnippet(
        data,
        {
          hidden: m.hidden,
          bg: bgOf(m) ?? undefined,
          // An image with a web address is used as it is. One that only exists as a file in the Studio
          // gets its handoff file name, to be swapped for wherever the website stores it.
          imageUrl: (im, _post, i) => (im?.src && /^https?:\/\//.test(im.src) ? im.src : im?.id ? `REPLACE-WITH-IMAGE-ADDRESS/${slots.find((s) => s.moduleIndex === mi && s.path === `posts.${i}.image`)?.file ?? "image.jpg"}` : ""),
        },
        `https://www.agenics.com/${page.slug || "blog"}`,
        page.seoTitle || page.name,
      );
    })
    .filter(Boolean);
  return parts.length ? parts.join("\n\n") : null;
}

/** A blog post as one paste for a code block: the article, its schema and the copy-link script. */
export function buildArticleCode(page: PageDoc): string | null {
  if (!isArticle(page)) return null;
  const slots = imageSlots(page);
  return articleCode(page, (im, where) => {
    if (im?.src && /^https?:\/\//.test(im.src)) return im.src;
    if (!im?.id) return "";
    const [mi, path] = where.split(":");
    return `REPLACE-WITH-IMAGE-ADDRESS/${slots.find((s) => s.moduleIndex === +mi && s.path === path)?.file ?? "image.jpg"}`;
  });
}

export function downloadArticleCode(page: PageDoc) {
  const code = buildArticleCode(page);
  if (code) download(new Blob([code], { type: "text/html" }), `${baseName(page)}-article.html`);
}

export function downloadPostsCode(page: PageDoc) {
  const code = buildPostsCode(page);
  if (code) download(new Blob([code], { type: "text/html" }), `${baseName(page)}-post-list.html`);
}

export async function downloadHandoffZip(page: PageDoc) {
  const zip = new JSZip();
  zip.file("brief.md", buildBrief(page));
  const slots = imageSlots(page);
  const folder = zip.folder("images")!;
  for (const s of slots) {
    const blob = await slotBlob(s.image);
    if (blob) folder.file(s.file, blob);
  }
  const postsCode = buildPostsCode(page);
  if (postsCode) zip.file("post-list.html", postsCode);
  const artCode = buildArticleCode(page);
  if (artCode) zip.file("article.html", artCode);
  zip.file("page.json", JSON.stringify({ format: FORMAT, page: withoutShare(page) }, null, 2));
  if (page.tracking?.links.length) zip.file("tracked-links.csv", trackingCsv(useRules.getState().taxonomy, page));
  const out = await zip.generateAsync({ type: "blob" });
  download(out, `${baseName(page)}-handoff.zip`);
}

export async function downloadPageJson(page: PageDoc) {
  const images: Record<string, string> = {};
  for (const s of imageSlots(page)) {
    if (!s.image?.id || images[s.image.id]) continue;
    const blob = await getImageBlob(s.image.id);
    if (blob) images[s.image.id] = await blobToDataUrl(blob);
  }
  // Pictures uploaded into the project's emails travel too
  for (const e of page.emails ?? []) {
    for (const b of e.blocks) {
      const id = (b.data as { image?: { id?: string | null; src?: string } }).image?.id;
      if (!id || images[id]) continue;
      const blob = await getImageBlob(id);
      if (blob) images[id] = await blobToDataUrl(blob);
    }
  }
  const json = JSON.stringify({ format: FORMAT, page: withoutShare(page), images }, null, 2);
  download(new Blob([json], { type: "application/json" }), `${baseName(page)}.page.json`);
}

/** Import a .page.json file. Returns a fresh page (new ids) with its images restored. */
export async function importPageJson(file: File): Promise<PageDoc> {
  const parsed = JSON.parse(await file.text());
  if (parsed?.format !== FORMAT || !parsed.page?.modules) throw new Error("This file is not an Agenics page export.");
  const images: Record<string, string> = parsed.images ?? {};
  for (const [id, dataUrl] of Object.entries(images)) {
    await putImage(id, await dataUrlToBlob(dataUrl));
  }
  const page = withoutShare(parsed.page as PageDoc);
  return {
    ...page,
    id: uid(),
    name: `${page.name} (imported)`,
    modules: page.modules.map((m) => ({ ...m, uid: uid() })),
    ...(page.emails ? { emails: page.emails.map((e) => ({ ...e, id: uid() })) } : {}),
    updatedAt: Date.now(),
  };
}
