import { showDate, slugTag, tagsOf, validDate } from "./blog";
import { publicHref, slugify } from "./path";
import { plainText, richToHtml } from "./richtext";
import type { ImageVal, ModuleInstance, PageDoc } from "./types";

/* ============================================================
   THE ARTICLE BLOCKS (M18–M24)

   A blog post, built from blocks: a header with the byline and
   dates, key takeaways, a contents list that builds itself, text
   sections, sources, related posts and a newsletter signup. They
   sit alongside the blocks a page already has (table, FAQ, steps,
   call to action).

   As with the post list, the styles and the HTML live here once.
   Out of editing, the Studio draws each block from this HTML, and
   Export > Article code writes the same HTML for the website, in
   an <article> with one H1, real tables, <time> tags and schema.
   ============================================================ */

export const ARTICLE_TYPES = ["arthead", "takeaways", "contents", "prose", "sources", "related", "signup"] as const;
export const isArticle = (page: Pick<PageDoc, "modules">) => page.modules.some((m) => m.type === "arthead");

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const str = (v: unknown) => String(v ?? "").trim();
const filled = (v: unknown) => !!str(v) && !/^\[.*\]$/.test(str(v));
/** Rich text for the website: links inside the site stay relative, others open the full address. */
const rich = (s: unknown) => richToHtml(str(s)).replace(/href="([^"]*)"/g, (_m, h) => `href="${esc(publicHref(h.replace(/&amp;/g, "&")).href)}"`);
const off = (m: Pick<ModuleInstance, "hidden">, id: string) => !!m.hidden?.includes(id);
const link = (h: unknown) => publicHref(str(h)).href;
type D = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const anchorOf = (m: ModuleInstance) => m.anchor || slugify(plainText(str((m.data as D).h2))).slice(0, 60);

/** The contents list: every main heading in the page, in order. Sub-headings and the closing blocks stay out. */
export function tocOf(page: Pick<PageDoc, "modules">): { id: string; label: string }[] {
  const skip = new Set(["arthead", "takeaways", "contents", "related", "signup", "cta", "hero"]);
  return page.modules
    .filter((m) => !skip.has(m.type) && !(m.type === "prose" && m.variant === "h3") && filled((m.data as D).h2))
    .map((m) => ({ id: anchorOf(m), label: plainText(str((m.data as D).h2)) }));
}

export const ART_CSS = `
.aga{--aga-navy:var(--ag-navy,#004278);--aga-cyan:var(--ag-cyan,#00BBF2);--aga-link:#006E9C;--aga-ink:var(--ag-charcoal,#4A4A4C);--aga-gray:var(--ag-gray,#646B70);--aga-line:#D9DADC;--aga-tint:#E0F7FD;--aga-soft:#F2F2F3;--aga-head:var(--font-head,inherit);max-width:760px;margin:0 auto;color:var(--aga-ink);text-align:left;font-size:18px;line-height:1.65}
.aga--wide{max-width:1200px}
.aga *,.aga *::before,.aga *::after{box-sizing:border-box}
.agx-sec.aga-sec{padding-block:18px}
.agx-sec.aga-sec--top{padding-block:clamp(32px,5cqi,56px) 12px}
.agx-sec.aga-sec--end{padding-block:clamp(40px,6cqi,72px)}
.aga p{margin:0 0 1em}
.aga p:last-child{margin-bottom:0}
.aga a{color:var(--aga-link);text-decoration:underline;text-underline-offset:2px}
.aga a:hover{color:var(--aga-navy)}
.aga-h2{margin:0 0 .5em;font-family:var(--aga-head);font-weight:800;font-size:clamp(24px,2.8vw,32px);line-height:1.2;color:var(--aga-navy);scroll-margin-top:96px}
.aga-h3{margin:0 0 .4em;font-family:var(--aga-head);font-weight:800;font-size:clamp(20px,2.2vw,24px);line-height:1.25;color:var(--aga-navy);scroll-margin-top:96px}
.aga-crumb{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px;padding:0;list-style:none;font-size:14px;color:var(--aga-gray)}
.aga-crumb li+li::before{content:"›";margin-right:6px}
.aga-tags{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px;padding:0;list-style:none}
.aga-tag{padding:2px 10px;border-radius:999px;background:var(--aga-tint);color:var(--aga-navy);font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;line-height:1.7}
.aga-tag--aud{background:var(--aga-soft);color:var(--aga-ink)}
.aga-h1{margin:0 0 16px;font-family:var(--aga-head);font-weight:800;font-size:clamp(32px,4.6vw,50px);line-height:1.1;color:var(--aga-navy)}
.aga-dek{margin:0 0 20px;font-size:clamp(18px,2vw,21px);line-height:1.5}
.aga-by{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;padding:14px 0;border-top:1px solid var(--aga-line);border-bottom:1px solid var(--aga-line);font-size:15px;line-height:1.4;color:var(--aga-gray)}
.aga-by b{color:var(--aga-ink)}
.aga-by__meta span+span::before,.aga-by__meta span+time::before,.aga-by__meta time+span::before{content:" · "}
.aga-share{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto}
.aga .aga-share a,.aga .aga-share button{display:inline-flex;align-items:center;min-height:36px;padding:6px 14px;border:1px solid #8E9296;border-radius:999px;background:#fff;color:var(--aga-navy);font:inherit;font-size:14px;font-weight:700;text-decoration:none;cursor:pointer}
.aga .aga-share a:hover,.aga .aga-share button:hover{border-color:var(--aga-navy)}
.aga-figure{margin:24px 0 0}
.aga-figure img{display:block;width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;border-radius:12px;background:var(--aga-soft)}
.aga-key{padding:22px 24px;border-left:5px solid var(--aga-cyan);border-radius:0 12px 12px 0;background:var(--aga-tint)}
.aga-key .aga-h2{font-size:20px;letter-spacing:.02em}
.aga-key ul,.aga-list{margin:0;padding-left:1.2em}
.aga-key li,.aga-list li{margin:0 0 .5em;color:var(--aga-ink)}
.aga-key li:last-child,.aga-list li:last-child{margin-bottom:0}
.aga-list{margin:0 0 1em}
.aga-toc{padding:18px 24px;border:1px solid var(--aga-line);border-radius:12px;background:#fff}
.aga-toc .aga-h2{font-size:16px;letter-spacing:.08em;text-transform:uppercase;color:var(--aga-gray)}
.aga-toc ol{margin:0;padding-left:1.3em;columns:2;column-gap:32px}
.aga-toc li{margin:0 0 6px;break-inside:avoid;font-size:16px;line-height:1.4}
.aga-note{margin:0 0 1em;padding:14px 18px;border-radius:10px;background:var(--aga-soft);font-size:16px}
.aga-src ol{margin:0;padding-left:1.3em;font-size:16px}
.aga-src li{margin:0 0 6px}
.aga-rel{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin:0;padding:0;list-style:none}
.aga-rel li{position:relative;display:flex;flex-direction:column;border:1px solid var(--aga-line);border-radius:12px;overflow:hidden;background:#fff;font-size:15px}
.aga-rel__img{aspect-ratio:3/2;background:var(--aga-soft)}
.aga-rel__img img{width:100%;height:100%;object-fit:cover;display:block}
.aga-rel__body{display:flex;flex-direction:column;gap:8px;padding:16px 18px 18px}
.aga-rel h3{margin:0;font-family:var(--aga-head);font-weight:800;font-size:18px;line-height:1.3}
.aga .aga-rel h3 a{color:var(--aga-navy);text-decoration:none}
.aga-rel h3 a::after{content:"";position:absolute;inset:0}
.aga .aga-rel h3 a:hover{text-decoration:underline}
.aga-rel small{font-size:13px;color:var(--aga-gray)}
.aga-sign{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px 32px;align-items:center;padding:28px;border-radius:16px;background:var(--aga-tint)}
.aga-sign .aga-h2{margin-bottom:6px;font-size:24px}
.aga-sign p{font-size:16px}
.aga-sign form{display:flex;flex-wrap:wrap;gap:10px}
.aga-sign input{flex:1 1 200px;min-height:48px;padding:10px 14px;border:1px solid #8E9296;border-radius:8px;background:#fff;color:var(--aga-ink);font:inherit;font-size:16px}
.aga-sign button{min-height:48px;padding:10px 24px;border:0;border-radius:999px;background:var(--aga-navy);color:#fff;font:inherit;font-weight:700;cursor:pointer}
.aga-tablebox{overflow-x:auto;margin:0 0 1em;border:1px solid var(--aga-line);border-radius:12px}
.aga-table{width:100%;border-collapse:collapse;font-size:15px;line-height:1.4;background:#fff}
.aga-table caption{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.aga-table th,.aga-table td{padding:12px 14px;border-bottom:1px solid var(--aga-line);text-align:left;vertical-align:top}
.aga-table thead th{background:var(--aga-navy);color:#fff;font-weight:700;white-space:nowrap}
.aga-table tbody th{font-weight:700;color:var(--aga-navy)}
.aga-table tbody tr:last-child>*{border-bottom:0}
.aga-table tbody tr:nth-child(even)>*{background:#FAFAFB}
.aga-notes{font-size:14px;color:var(--aga-gray)}
.aga-faq details{border-bottom:1px solid var(--aga-line)}
.aga-faq summary{padding:14px 0;font-weight:700;color:var(--aga-navy);cursor:pointer}
.aga-faq details p{margin:0 0 16px}
.aga-band{margin-top:8px;padding:clamp(28px,5vw,44px);border-radius:16px;background:var(--aga-navy);color:#fff}
.aga-band__label{margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--aga-cyan)}
.aga-band .aga-h2{color:#fff}
.aga-band p{color:#E6EEF5}
.aga-band a.aga-band__btn{display:inline-flex;align-items:center;min-height:48px;margin-top:8px;padding:12px 26px;border-radius:999px;background:var(--aga-cyan);color:var(--aga-navy);font-weight:700;text-decoration:none}
.aga-band a.aga-band__btn:hover{background:#fff}
.aga a:focus-visible,.aga button:focus-visible,.aga input:focus-visible,.aga summary:focus-visible{outline:3px solid var(--aga-navy);outline-offset:2px}
.aga-band a:focus-visible{outline-color:#fff}
.aga [hidden]{display:none!important}
.aga-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.aga-edit-row{display:flex;flex-wrap:wrap;gap:6px 14px}
@media (max-width:700px){.aga{font-size:17px}.aga-toc ol{columns:1}.aga-rel{grid-template-columns:1fr}.aga-sign{grid-template-columns:1fr}.aga-share{margin-left:0}.aga .aga-share a,.aga .aga-share button{min-height:44px}}
`.trim();

/* Copy link: the one thing here that needs a script. Without it the button just isn't there to press. */
export const ART_JS = `
[].slice.call(root.querySelectorAll('[data-aga-copy]')).forEach(function(b){b.hidden=false;b.addEventListener('click',function(){var done=function(){var t=b.textContent;b.textContent='Link copied';setTimeout(function(){b.textContent=t;},1800);};
if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(location.href.split('#')[0]).then(done);});});
`.trim();

export interface ArtCtx {
  /** The address of a picture, or "" when the Studio only has the file. */
  imageUrl: (image: ImageVal | undefined, path: string) => string;
  toc: { id: string; label: string }[];
  /** The page's own address, for the share links. */
  url: string;
}

const dateBit = (label: string, iso: string) => (validDate(iso) ? `<span>${label} <time datetime="${esc(iso.trim())}">${esc(showDate(iso))}</time></span>` : filled(iso) ? `<span>${label} ${esc(iso)}</span>` : "");

/** One block as HTML. Returns "" for a block this file doesn't draw. */
export function artBlockHtml(m: ModuleInstance, c: ArtCtx): string {
  const d = m.data as D;
  const id = anchorOf(m);
  switch (m.type) {
    case "arthead": {
      const tags = [...tagsOf(str(d.topic)).map((t) => `<li class="aga-tag">${esc(t)}</li>`), ...tagsOf(str(d.audience)).map((t) => `<li class="aga-tag aga-tag--aud">${esc(t)}</li>`)];
      const img = !off(m, "image") ? c.imageUrl(d.image, "image") : "";
      const title = encodeURIComponent(plainText(str(d.h1)));
      const u = encodeURIComponent(c.url);
      return `<header class="aga aga-head">
<nav aria-label="Breadcrumb"><ol class="aga-crumb"><li><a href="${esc(link("/"))}">Home</a></li>${filled(d.crumb) ? `<li><a href="${esc(link(d.crumbHref))}">${esc(d.crumb)}</a></li>` : ""}${tagsOf(str(d.topic))[0] ? `<li><a href="${esc(link(d.crumbHref))}?topic=${esc(slugTag(tagsOf(str(d.topic))[0]))}">${esc(tagsOf(str(d.topic))[0])}</a></li>` : ""}</ol></nav>
${tags.length ? `<ul class="aga-tags" aria-label="Filed under">${tags.join("")}</ul>` : ""}
<h1 class="aga-h1">${esc(d.h1)}</h1>
${!off(m, "dek") && filled(d.dek) ? `<p class="aga-dek">${esc(d.dek)}</p>` : ""}
<div class="aga-by"><div class="aga-by__meta"><span>By <b>${esc(d.author)}</b>${!off(m, "authorRole") && filled(d.authorRole) ? `, ${esc(d.authorRole)}` : ""}</span>${dateBit("Published", str(d.date))}${!off(m, "updated") ? dateBit("Last updated", str(d.updated)) : ""}${filled(d.read) ? `<span>${esc(d.read)}</span>` : ""}</div>
<div class="aga-share" role="group" aria-label="Share"><button type="button" data-aga-copy hidden>Copy link</button><a href="https://www.linkedin.com/sharing/share-offsite/?url=${u}" target="_blank" rel="noopener">LinkedIn</a><a href="mailto:?subject=${title}&amp;body=${u}">Email</a></div></div>
${img ? `<figure class="aga-figure"><img src="${esc(img)}" alt="${esc(d.image?.alt ?? "")}" width="1500" height="1000" fetchpriority="high"></figure>` : ""}
</header>`;
    }
    case "takeaways":
      return `<aside class="aga aga-key" aria-labelledby="${esc(id || "key-takeaways")}"><h2 class="aga-h2" id="${esc(id || "key-takeaways")}">${esc(d.h2)}</h2><ul>${(d.items ?? []).filter(filled).map((x: string) => `<li>${rich(x)}</li>`).join("")}</ul></aside>`;
    case "contents":
      return c.toc.length ? `<nav class="aga aga-toc" aria-labelledby="aga-toc-h"><h2 class="aga-h2" id="aga-toc-h">${esc(d.h2)}</h2><ol>${c.toc.map((t) => `<li><a href="#${esc(t.id)}">${esc(t.label)}</a></li>`).join("")}</ol></nav>` : "";
    case "prose": {
      const h = m.variant === "h3" ? "h3" : "h2";
      const bullets = !off(m, "bullets") ? (d.bullets ?? []).filter(filled) : [];
      return `<section class="aga aga-prose"><${h} class="aga-${h}" id="${esc(id)}">${esc(d.h2)}</${h}>${(d.paras ?? []).filter(filled).map((p: string) => `<p>${rich(p)}</p>`).join("")}${bullets.length ? `<ul class="aga-list">${bullets.map((b: string) => `<li>${rich(b)}</li>`).join("")}</ul>` : ""}${!off(m, "note") && filled(d.note) ? `<p class="aga-note">${rich(d.note)}</p>` : ""}</section>`;
    }
    case "sources":
      return `<section class="aga aga-src"><h2 class="aga-h2" id="${esc(id)}">${esc(d.h2)}</h2><ol>${(d.items ?? []).filter((s: D) => filled(s.label)).map((s: D) => `<li>${filled(s.href) ? `<a href="${esc(link(s.href))}" rel="noopener">${esc(s.label)}</a>` : esc(s.label)}</li>`).join("")}</ol></section>`;
    case "related":
      return `<section class="aga aga--wide"><h2 class="aga-h2" id="${esc(id)}">${esc(d.h2)}</h2><ul class="aga-rel">${(d.posts ?? []).filter((p: D) => filled(p.title)).map((p: D, i: number) => {
        const src = c.imageUrl(p.image, `posts.${i}.image`);
        return `<li><div class="aga-rel__img">${src ? `<img src="${esc(src)}" alt="${esc(p.image?.alt ?? "")}" width="750" height="500" loading="lazy">` : ""}</div><div class="aga-rel__body">${filled(p.topic) ? `<span class="aga-tag" style="align-self:flex-start">${esc(p.topic)}</span>` : ""}<h3><a href="${esc(link(p.href))}">${esc(p.title)}</a></h3><small>${[validDate(str(p.date)) ? `<time datetime="${esc(str(p.date))}">${esc(showDate(str(p.date)))}</time>` : "", filled(p.read) ? esc(p.read) : ""].filter(Boolean).join(" · ")}</small></div></li>`;
      }).join("")}</ul></section>`;
    case "signup":
      return `<section class="aga aga-sign" aria-labelledby="${esc(id || "signup")}"><div><h2 class="aga-h2" id="${esc(id || "signup")}">${esc(d.h2)}</h2><p>${rich(d.line)}</p></div><form action="${esc(filled(d.action) ? link(d.action) : "#")}" method="post"><label class="aga-sr" for="aga-email">Email address</label><input id="aga-email" type="email" name="email" autocomplete="email" placeholder="Email address" required><button type="submit">${esc(d.button)}</button></form></section>`;
    case "compare": {
      const cols: string[] = d.columns ?? [];
      const notes = !off(m, "notes") ? (d.notes ?? []).filter(filled) : [];
      return `<section class="aga aga--wide"><div class="aga" style="margin-left:0"><h2 class="aga-h2" id="${esc(id)}">${esc(d.h2)}</h2>${!off(m, "intro") && filled(d.intro) ? `<p>${rich(d.intro)}</p>` : ""}</div><div class="aga-tablebox"><table class="aga-table"><caption>${esc(d.h2)}</caption><thead><tr>${cols.map((x) => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${(d.rows ?? []).map((r: D) => `<tr>${(r.cells as string[]).map((x, i) => (i === 0 ? `<th scope="row">${esc(x)}</th>` : `<td>${esc(x)}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>${notes.length ? `<div class="aga-notes">${notes.map((n: string) => `<p>${rich(n)}</p>`).join("")}</div>` : ""}</section>`;
    }
    case "faq":
      return `<section class="aga aga-faq"><h2 class="aga-h2" id="${esc(id)}">${esc(d.h2)}</h2>${(d.items ?? []).filter((q: D) => filled(q.q)).map((q: D) => `<details><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join("")}</section>`;
    case "cta":
      return `<aside class="aga aga-band" aria-label="From Agenics"><p class="aga-band__label">From Agenics</p><h2 class="aga-h2">${esc(d.h2)}</h2><p>${rich(d.line)}</p><a class="aga-band__btn" href="${esc(link(d.cta?.href))}">${esc(d.cta?.label)}</a></aside>`;
    default:
      return "";
  }
}

const isPerson = (name: string) => !!name && !/^agenics/i.test(name);

/** Schema.org for one post: the article, its breadcrumb trail, its questions and its author. */
export function articleJsonLd(page: PageDoc, c: ArtCtx): string {
  const head = page.modules.find((m) => m.type === "arthead");
  if (!head) return "";
  const d = head.data as D;
  const image = c.imageUrl(d.image, "image");
  const org = { "@type": "Organization", name: "Agenics Labs", url: "https://www.agenics.com" };
  const author = isPerson(str(d.author)) ? { "@type": "Person", name: str(d.author), ...(filled(d.authorRole) ? { jobTitle: str(d.authorRole) } : {}), worksFor: org } : org;
  const blog = link(d.crumbHref);
  const graph: D[] = [
    {
      "@type": "BlogPosting",
      "@id": `${c.url}#article`,
      headline: plainText(str(d.h1)),
      ...(filled(d.dek) ? { description: str(d.dek) } : page.metaDescription ? { description: page.metaDescription } : {}),
      ...(validDate(str(d.date)) ? { datePublished: str(d.date) } : {}),
      ...(validDate(str(d.updated)) ? { dateModified: str(d.updated) } : validDate(str(d.date)) ? { dateModified: str(d.date) } : {}),
      ...(image && /^https?:/.test(image) ? { image } : {}),
      author,
      publisher: org,
      mainEntityOfPage: c.url,
      ...(tagsOf(str(d.topic)).length ? { articleSection: tagsOf(str(d.topic)).join(", ") } : {}),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://www.agenics.com/" },
        ...(filled(d.crumb) ? [{ "@type": "ListItem", position: 2, name: str(d.crumb), item: blog }] : []),
        { "@type": "ListItem", position: filled(d.crumb) ? 3 : 2, name: plainText(str(d.h1)), item: c.url },
      ],
    },
  ];
  const qa = page.modules.filter((m) => m.type === "faq").flatMap((m) => ((m.data as D).items ?? []).filter((q: D) => filled(q.q) && filled(q.a)));
  if (qa.length) graph.push({ "@type": "FAQPage", mainEntity: qa.map((q: D) => ({ "@type": "Question", name: str(q.q), acceptedAnswer: { "@type": "Answer", text: str(q.a) } })) });
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 1).replace(/</g, "\\u003c");
}

/** The whole post as one paste: styles, the article, schema and the copy-link script. */
export function articleCode(page: PageDoc, imageUrl: ArtCtx["imageUrl"]): string {
  const url = `https://www.agenics.com/${(page.slug || "blog/post").replace(/^\/+/, "")}`;
  const ctx = (m: ModuleInstance, mi: number): ArtCtx => ({ toc: tocOf(page), url, imageUrl: (im, path) => imageUrl(im, `${mi}:${path}`) });
  const left: string[] = [];
  const blocks = page.modules.map((m, mi) => {
    const html = artBlockHtml(m, ctx(m, mi));
    if (!html) left.push(m.type);
    return html;
  });
  const head = page.modules.findIndex((m) => m.type === "arthead");
  return [
    `<!-- Agenics article. Made in Agenics Studio: change it there and paste again. One H1, real tables, time tags and schema; the text is all in this HTML. -->`,
    left.length ? `<!-- Not in this code (build these blocks on the page itself): ${[...new Set(left)].join(", ")} -->` : "",
    `<style>\n${ART_CSS}\n.aga-article>*+*{margin-top:28px}\n.aga-article{padding:0 20px}\n</style>`,
    `<article class="aga-article" data-aga>\n${blocks.filter(Boolean).join("\n")}\n</article>`,
    `<script type="application/ld+json">\n${articleJsonLd(page, ctx(page.modules[Math.max(0, head)], Math.max(0, head)))}\n</script>`,
    `<script>\n(function(){var all=document.querySelectorAll('[data-aga]');for(var i=0;i<all.length;i++)(function(root){\n${ART_JS}\n})(all[i]);})();\n</script>`,
  ]
    .filter(Boolean)
    .join("\n");
}
