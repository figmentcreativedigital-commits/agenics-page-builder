import { publicHref } from "./path";
import type { ImageVal } from "./types";

/* ============================================================
   THE POST LIST (M17)

   A blog index in one block: a featured slot, topic and audience
   filters, search and Load more. Every post is in the HTML, so
   search engines and AI crawlers that don't run scripts read all
   of it; the script only hides and shows what is already there,
   and keeps the filters in the address (?topic=regulation) so a
   filtered view can be shared.

   The styles and the script live here once. The Studio draws the
   block with them, and the exported code carries the same two, so
   what is approved in the Studio is what the website gets.
   ============================================================ */

export interface PostVal {
  image?: ImageVal;
  title: string;
  excerpt: string;
  href: string;
  topic: string;
  audience: string;
  author: string;
  date: string;
  read: string;
}

export const slugTag = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** "Regulation, Education" → ["Regulation", "Education"] */
export const tagsOf = (s: string) =>
  (s || "")
    .split(/[,;/]|\band\b|\+/i)
    .map((t) => t.trim())
    .filter((t) => t && !/^\[.*\]$/.test(t) && !/^(both|all)$/i.test(t));

/** "Both" or "All" means every audience named anywhere in the list. */
export const audiencesOf = (post: Pick<PostVal, "audience">, all: string[]) => (/^\s*(both|all)\s*$/i.test(post.audience || "") ? all : tagsOf(post.audience));

/** The tag set, in the order the tags first appear. */
export function tagSet(posts: PostVal[], key: "topic" | "audience"): string[] {
  const seen = new Map<string, string>();
  for (const p of posts) for (const t of tagsOf(p[key])) if (!seen.has(slugTag(t))) seen.set(slugTag(t), t);
  return [...seen.values()];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const validDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test((iso || "").trim()) && !Number.isNaN(Date.parse(`${iso.trim()}T12:00:00Z`));
/** 2026-07-31 → Jul 31, 2026. Anything else is shown as written. */
export function showDate(iso: string): string {
  const s = (iso || "").trim();
  if (!validDate(s)) return s;
  const [y, m, d] = s.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** Newest first. Posts without a date the block can read keep their place at the end. */
export function newestFirst<T extends { date: string }>(posts: T[]): T[] {
  return posts
    .map((p, i) => ({ p, i }))
    .sort((a, b) => {
      const da = validDate(a.p.date) ? a.p.date.trim() : "";
      const db = validDate(b.p.date) ? b.p.date.trim() : "";
      return da === db ? a.i - b.i : da < db ? 1 : -1;
    })
    .map((x) => x.p);
}

export const PAGE_SIZE = 9;

/* The block's own styles. Every colour has its brand value as a fallback, so the same rules
   work inside the Studio (which sets the variables) and on the website (which doesn't). */
export const POSTS_CSS = `
.agb{--agb-navy:var(--ag-navy,#004278);--agb-cyan:var(--ag-cyan,#00BBF2);--agb-ink:var(--ag-charcoal,#4A4A4C);--agb-gray:var(--ag-gray,#646B70);--agb-line:#D9DADC;--agb-tint:#E0F7FD;--agb-soft:#F2F2F3;--agb-head:var(--font-head,inherit);color:var(--agb-ink);text-align:left}
.agb *,.agb *::before,.agb *::after{box-sizing:border-box}
.agb a{color:inherit}
.agb-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px 24px;margin:0 0 24px}
.agb-h2{margin:0;font-family:var(--agb-head);font-weight:800;font-size:clamp(26px,3vw,34px);line-height:1.15;color:var(--agb-navy)}
.agb-count{margin:0;font-size:15px;color:var(--agb-gray)}
.agb-feat{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);margin:0 0 32px;border-radius:16px;overflow:hidden;background:var(--agb-navy);color:#fff}
.agb-feat__img{position:relative;min-height:260px;background:#0B3257}
.agb-feat__img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.agb-feat__body{display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:clamp(24px,4vw,40px)}
.agb-feat__label{margin:0;font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--agb-cyan)}
.agb-feat__title{margin:0;font-family:var(--agb-head);font-weight:800;font-size:clamp(22px,2.6vw,30px);line-height:1.2;color:#fff}
.agb .agb-feat__title a{color:#fff;text-decoration:none}
.agb-feat__title a:hover{text-decoration:underline}
.agb-feat__excerpt{margin:0;font-size:16px;line-height:1.55;color:#E6EEF5}
.agb-feat .agb-meta{color:#C9D8E6}
.agb a.agb-feat__go{margin-top:auto;display:inline-flex;align-items:center;min-height:44px;padding:10px 20px;border-radius:999px;background:var(--agb-cyan);color:var(--agb-navy);font-weight:700;text-decoration:none}
.agb a.agb-feat__go:hover{background:#fff}
.agb-tools{display:grid;gap:16px;margin:0 0 24px;padding:16px;border-radius:12px;background:var(--agb-soft)}
.agb-bg-silver .agb-tools,.agx-bg--silver .agb-tools{background:#fff}
.agb-search{position:relative;display:block;max-width:420px}
.agb-search input{width:100%;min-height:44px;padding:10px 14px 10px 40px;border:1px solid #8E9296;border-radius:8px;background:#fff;color:var(--agb-ink);font:inherit;font-size:16px}
.agb-search svg{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:var(--agb-gray);pointer-events:none}
.agb-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.agb-row__label{flex:none;min-width:76px;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--agb-gray)}
.agb .agb-chip{display:inline-flex;align-items:center;min-height:36px;padding:6px 14px;border:1px solid #8E9296;border-radius:999px;background:#fff;color:var(--agb-navy);font-size:15px;font-weight:700;line-height:1.2;text-decoration:none;cursor:pointer}
.agb .agb-chip:hover{border-color:var(--agb-navy)}
.agb .agb-chip[aria-current="true"]{background:var(--agb-navy);border-color:var(--agb-navy);color:#fff}
.agb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px 24px;margin:0;padding:0;list-style:none}
.agb-card{position:relative;display:flex;flex-direction:column;border:1px solid var(--agb-line);border-radius:12px;overflow:hidden;background:#fff;transition:box-shadow .15s ease-out,border-color .15s ease-out}
.agb-card:hover{border-color:var(--agb-navy);box-shadow:0 8px 24px rgba(0,40,80,.12)}
.agb-card__img{position:relative;aspect-ratio:3/2;background:var(--agb-soft)}
.agb-card__img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.agb-card__body{display:flex;flex-direction:column;gap:10px;flex:1;padding:18px 20px 20px}
.agb-tags{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.agb-tag{padding:2px 10px;border-radius:999px;background:var(--agb-tint);color:var(--agb-navy);font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.agb-tag--aud{background:var(--agb-soft);color:var(--agb-ink)}
.agb-feat .agb-tag{background:rgba(255,255,255,.14);color:#fff}
.agb-card__title{margin:0;font-family:var(--agb-head);font-weight:800;font-size:19px;line-height:1.3;color:var(--agb-navy)}
.agb .agb-card__title a{color:var(--agb-navy);text-decoration:none}
.agb-card__title a::after{content:"";position:absolute;inset:0}
.agb-card__title a:hover{text-decoration:underline}
.agb-card__excerpt{margin:0;font-size:15px;line-height:1.55}
.agb-meta{margin:auto 0 0;padding-top:4px;font-size:13px;line-height:1.4;color:var(--agb-gray)}
.agb-meta span+span::before,.agb-meta span+time::before,.agb-meta time+span::before{content:" · "}
.agb-foot{display:flex;flex-direction:column;align-items:center;gap:10px;margin:32px 0 0}
.agb-more{min-height:44px;padding:10px 28px;border:2px solid var(--agb-navy);border-radius:999px;background:#fff;color:var(--agb-navy);font:inherit;font-weight:700;cursor:pointer}
.agb-more:hover{background:var(--agb-navy);color:#fff}
.agb-empty{margin:8px 0 0;padding:32px 20px;border:1px dashed #8E9296;border-radius:12px;text-align:center}
.agb-empty p{margin:0 0 12px;font-size:17px;color:var(--agb-navy);font-weight:700}
.agb-clear{min-height:44px;padding:8px 18px;border:0;background:none;color:var(--agb-navy);font:inherit;font-weight:700;text-decoration:underline;cursor:pointer}
.agb a:focus-visible,.agb button:focus-visible,.agb input:focus-visible{outline:3px solid var(--agb-navy);outline-offset:2px}
.agb-feat a:focus-visible{outline-color:#fff}
.agb [hidden]{display:none!important}
.agb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.agb--edit .agb-card,.agb--edit .agb-feat{overflow:visible}
.agb--edit .agb-card__img,.agb--edit .agb-feat__img{border-radius:11px 11px 0 0;overflow:hidden}
.agb--edit .agb-feat__img{border-radius:15px 0 0 15px}
.agb-meta--edit{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:0}
.agb-search--edit{display:flex;align-items:center;min-height:44px;padding:10px 14px 10px 40px;border:1px solid #8E9296;border-radius:8px;background:#fff;color:var(--agb-gray)}
@media (max-width:960px){.agb-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:700px){.agb-feat{grid-template-columns:1fr}.agb-feat__img{min-height:0;aspect-ratio:16/9}.agb-row__label{min-width:100%}.agb .agb-chip{min-height:44px}}
@media (max-width:560px){.agb-grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.agb-card{transition:none}}
`.trim();

/* The behaviour, as one function body that receives the block's root element. No framework,
   so it runs the same in the Studio's preview and in a code block on any website. */
export const POSTS_JS = `
if(!root||root.__agb)return;root.__agb=true;
var SIZE=parseInt(root.getAttribute('data-page-size'),10)||9;
var sync=root.getAttribute('data-sync')==='url';
var cards=[].slice.call(root.querySelectorAll('[data-agb-card]'));
var feat=root.querySelector('[data-agb-featured]');
var input=root.querySelector('[data-agb-q]');
var count=root.querySelector('[data-agb-count]');
var more=root.querySelector('[data-agb-more]');
var shown=root.querySelector('[data-agb-shown]');
var empty=root.querySelector('[data-agb-empty]');
var foot=root.querySelector('[data-agb-foot]');
var st={topic:'',audience:'',q:'',pages:1};
function read(){if(!sync)return;var p=new URLSearchParams(location.search);st.topic=p.get('topic')||'';st.audience=p.get('audience')||'';st.q=p.get('q')||'';st.pages=Math.max(1,parseInt(p.get('page'),10)||1);}
function write(){if(!sync||!window.history||!history.replaceState)return;var p=new URLSearchParams(location.search);
[['topic',st.topic],['audience',st.audience],['q',st.q],['page',st.pages>1?String(st.pages):'']].forEach(function(kv){if(kv[1])p.set(kv[0],kv[1]);else p.delete(kv[0]);});
var s=p.toString();history.replaceState(null,'',location.pathname+(s?'?'+s:'')+location.hash);}
function has(el,attr,v){return !v||(' '+(el.getAttribute(attr)||'')+' ').indexOf(' '+v+' ')>-1;}
function apply(announce){
var words=st.q.toLowerCase().split(/\\s+/).filter(Boolean);
var filtered=!!(st.topic||st.audience||words.length);
if(feat)feat.hidden=filtered;
var match=cards.filter(function(c){
if(!filtered&&c.hasAttribute('data-agb-dup'))return false;
if(!has(c,'data-topic',st.topic)||!has(c,'data-audience',st.audience))return false;
var t=c.__t||(c.__t=c.textContent.toLowerCase());
return words.every(function(w){return t.indexOf(w)>-1;});});
var limit=SIZE*st.pages;
cards.forEach(function(c){c.hidden=true;});
match.forEach(function(c,i){c.hidden=i>=limit;});
var total=match.length+(!filtered&&feat?1:0);
if(count)count.textContent=total===1?'1 article':total+' articles';
if(empty)empty.hidden=match.length>0;
if(more)more.hidden=match.length<=limit;
if(shown){shown.hidden=match.length<=SIZE;shown.textContent='Showing '+Math.min(limit,match.length)+' of '+match.length;}
if(foot)foot.hidden=match.length<=SIZE;
[].slice.call(root.querySelectorAll('[data-agb-chip]')).forEach(function(a){var k=a.getAttribute('data-agb-chip'),v=a.getAttribute('data-value')||'';if(st[k]===v)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});
return match;}
function near(e,sel){var el=e.target;while(el&&el!==root){if(el.matches&&el.matches(sel))return el;el=el.parentNode;}return null;}
root.addEventListener('click',function(e){
var a=near(e,'[data-agb-chip]');
if(a){e.preventDefault();st[a.getAttribute('data-agb-chip')]=a.getAttribute('data-value')||'';st.pages=1;apply();write();return;}
if(near(e,'[data-agb-more]')){var before=SIZE*st.pages;st.pages++;var m=apply();write();var next=m[before];if(next){var l=next.querySelector('a');if(l)l.focus({preventScroll:true});}return;}
if(near(e,'[data-agb-clear]')){st.topic='';st.audience='';st.q='';st.pages=1;if(input)input.value='';apply();write();if(input)input.focus();}});
var timer;root.addEventListener('input',function(e){if(e.target!==input)return;clearTimeout(timer);timer=setTimeout(function(){st.q=input.value.trim();st.pages=1;apply();write();},120);});
root.addEventListener('submit',function(e){e.preventDefault();});
read();if(input&&st.q)input.value=st.q;
root.classList.add('agb--live');apply();
`.trim();

const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface PostsData {
  h2?: string;
  featuredLabel?: string;
  searchLabel?: string;
  posts: PostVal[];
}

export interface PostsOptions {
  /** Elements switched off in the Studio (featured slot, search, …). */
  hidden?: string[];
  bg?: string;
  /** The address of an image, or "" when the Studio only has the file. */
  imageUrl: (image: ImageVal | undefined, post: PostVal, index: number) => string;
  /** Keep the filters in the page's address. On for the website, off inside the Studio. */
  syncUrl?: boolean;
}

const SEARCH_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.5 13.5L17 17"/></svg>`;

/** The whole block as HTML: every post in the source, newest first. */
export function postsHtml(data: PostsData, o: PostsOptions): string {
  const off = (id: string) => !!o.hidden?.includes(id);
  const posts = data.posts ?? [];
  const audiences = off("posts.*.audience") ? [] : tagSet(posts, "audience");
  const topics = tagSet(posts, "topic");
  const featured = !off("featuredLabel") && posts.length > 1 ? posts[0] : null;
  const sorted = newestFirst(posts);
  const link = (p: PostVal) => publicHref(p.href).href;

  const tags = (p: PostVal) => {
    const t = tagsOf(p.topic).map((x) => `<li class="agb-tag">${esc(x)}</li>`);
    const a = audiences.length ? audiencesOf(p, audiences).map((x) => `<li class="agb-tag agb-tag--aud">${esc(x)}</li>`) : [];
    return t.length + a.length ? `<ul class="agb-tags" aria-label="Filed under">${[...t, ...a].join("")}</ul>` : "";
  };
  const meta = (p: PostVal) => {
    const parts = [
      !off("posts.*.author") && p.author ? `<span>${esc(p.author)}</span>` : "",
      p.date ? (validDate(p.date) ? `<time datetime="${esc(p.date.trim())}">${esc(showDate(p.date))}</time>` : `<span>${esc(p.date)}</span>`) : "",
      !off("posts.*.read") && p.read ? `<span>${esc(p.read)}</span>` : "",
    ].filter(Boolean);
    return parts.length ? `<p class="agb-meta">${parts.join("")}</p>` : "";
  };
  const img = (p: PostVal, cls: string, eager = false) => {
    if (off("posts.*.image")) return "";
    const src = o.imageUrl(p.image, p, posts.indexOf(p));
    return `<div class="${cls}">${src ? `<img src="${esc(src)}" alt="${esc(p.image?.alt ?? "")}" width="1500" height="1000" loading="${eager ? "eager" : "lazy"}" decoding="async">` : ""}</div>`;
  };
  const card = (p: PostVal) => {
    const aud = audiences.length ? audiencesOf(p, audiences).map(slugTag).join(" ") : "";
    return `<li class="agb-card" data-agb-card data-topic="${esc(tagsOf(p.topic).map(slugTag).join(" "))}" data-audience="${esc(aud)}"${p === featured ? " data-agb-dup hidden" : ""}><article>${img(p, "agb-card__img")}<div class="agb-card__body">${tags(p)}<h3 class="agb-card__title"><a href="${esc(link(p))}">${esc(p.title)}</a></h3>${!off("posts.*.excerpt") && p.excerpt ? `<p class="agb-card__excerpt">${esc(p.excerpt)}</p>` : ""}${meta(p)}</div></article></li>`;
  };
  const chip = (kind: "topic" | "audience", label: string, value: string, on = false) =>
    `<a class="agb-chip" href="${value ? `?${kind}=${esc(value)}` : "?"}" data-agb-chip="${kind}" data-value="${esc(value)}"${on ? ' aria-current="true"' : ""}>${esc(label)}</a>`;

  const total = posts.length;
  const out: string[] = [];
  out.push(`<div class="agb${o.bg ? ` agb-bg-${esc(o.bg)}` : ""}" data-agb data-page-size="${PAGE_SIZE}"${o.syncUrl ? ' data-sync="url"' : ""}>`);
  out.push(`<div class="agb-head"><h2 class="agb-h2">${esc(data.h2 ?? "")}</h2><p class="agb-count" data-agb-count role="status" aria-live="polite">${total === 1 ? "1 article" : `${total} articles`}</p></div>`);
  if (featured)
    out.push(
      `<article class="agb-feat" data-agb-featured aria-label="${esc(data.featuredLabel ?? "Featured")}">${img(featured, "agb-feat__img", true)}<div class="agb-feat__body"><p class="agb-feat__label">${esc(data.featuredLabel ?? "")}</p>${tags(featured)}<h3 class="agb-feat__title"><a href="${esc(link(featured))}">${esc(featured.title)}</a></h3>${!off("posts.*.excerpt") && featured.excerpt ? `<p class="agb-feat__excerpt">${esc(featured.excerpt)}</p>` : ""}${meta(featured)}<a class="agb-feat__go" href="${esc(link(featured))}" aria-hidden="true" tabindex="-1">Read the article</a></div></article>`,
    );
  const tools: string[] = [];
  if (!off("searchLabel")) tools.push(`<form class="agb-search" role="search" action="" method="get"><label class="agb-sr" for="agb-q">${esc(data.searchLabel || "Search articles")}</label>${SEARCH_ICON}<input id="agb-q" type="search" name="q" placeholder="${esc(data.searchLabel || "Search articles")}" autocomplete="off" data-agb-q></form>`);
  if (audiences.length > 1) tools.push(`<div class="agb-row" role="group" aria-label="Audience"><span class="agb-row__label" aria-hidden="true">For</span>${chip("audience", "Everyone", "", true)}${audiences.map((a) => chip("audience", a, slugTag(a))).join("")}</div>`);
  if (topics.length > 1) tools.push(`<div class="agb-row" role="group" aria-label="Topic"><span class="agb-row__label" aria-hidden="true">Topic</span>${chip("topic", "All topics", "", true)}${topics.map((t) => chip("topic", t, slugTag(t))).join("")}</div>`);
  if (tools.length) out.push(`<div class="agb-tools">${tools.join("")}</div>`);
  out.push(`<ul class="agb-grid">${sorted.map(card).join("")}</ul>`);
  out.push(`<div class="agb-empty" data-agb-empty hidden><p>No articles match.</p><button type="button" class="agb-clear" data-agb-clear>Clear the filters</button></div>`);
  out.push(`<div class="agb-foot" data-agb-foot hidden><button type="button" class="agb-more" data-agb-more>Load more</button><p class="agb-count" data-agb-shown></p></div>`);
  out.push(`</div>`);
  return out.join("\n");
}

/** Schema.org for a blog index: the page as a Blog, each post as a BlogPosting. */
export function postsJsonLd(data: PostsData, o: Pick<PostsOptions, "imageUrl">, pageUrl: string, name: string): string {
  const posts = newestFirst(data.posts ?? []);
  const ld = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name,
    url: pageUrl,
    publisher: { "@type": "Organization", name: "Agenics Labs", url: "https://www.agenics.com" },
    blogPost: posts.map((p) => {
      const image = o.imageUrl(p.image, p, (data.posts ?? []).indexOf(p));
      return {
        "@type": "BlogPosting",
        headline: p.title,
        url: publicHref(p.href).href,
        ...(validDate(p.date) ? { datePublished: p.date.trim() } : {}),
        ...(p.author ? { author: /^agenics/i.test(p.author) ? { "@type": "Organization", name: p.author } : { "@type": "Person", name: p.author } } : {}),
        ...(p.excerpt ? { description: p.excerpt } : {}),
        ...(image && /^https?:/.test(image) ? { image } : {}),
        ...(tagsOf(p.topic).length ? { articleSection: tagsOf(p.topic).join(", ") } : {}),
      };
    }),
  };
  return JSON.stringify(ld, null, 1).replace(/</g, "\\u003c");
}

/** One paste for a code block: the styles, the posts, the schema and the script. */
export function postsSnippet(data: PostsData, o: PostsOptions, pageUrl: string, name: string): string {
  return [
    `<!-- Agenics blog list. Made in Agenics Studio: change it there and paste again. Every post is in this HTML; the script only filters what is here. -->`,
    `<style>\n${POSTS_CSS}\n</style>`,
    postsHtml(data, { ...o, syncUrl: true }),
    `<script type="application/ld+json">\n${postsJsonLd(data, o, pageUrl, name)}\n</script>`,
    `<script>\n(function(){var all=document.querySelectorAll('[data-agb]');for(var i=0;i<all.length;i++)(function(root){\n${POSTS_JS}\n})(all[i]);})();\n</script>`,
  ].join("\n");
}
