"use client";

import JSZip from "jszip";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEmailUi } from "@/lib/email/ui";
import { download } from "@/lib/exporters";
import { saveImage, useImageUrl } from "@/lib/images";
import { uid } from "@/lib/path";
import { AGENICS_PHOTOS } from "@/lib/photos";
import { emptySocialTracking, linkIssues, postText, socialLinks } from "@/lib/social/links";
import { loadRules, useRules } from "@/lib/tracking";
import { LAYOUTS, SIZES, THEMES, checkGraphic, drawGraphic, graphicFile, sizeOf, type Logos, type SizeId } from "@/lib/social/draw";
import { activePage, useBuilder } from "@/lib/store";
import type { GraphicDoc } from "@/lib/types";
import { Icon } from "../ui";

export function newGraphic(name = "New graphic"): GraphicDoc {
  const now = Date.now();
  return { id: uid(), name, layout: "headline", theme: "navy", eyebrow: "[Topic]", big: "[The one idea, in a few words]", line: "[One line that adds to it.]", caption: "", createdAt: now, updatedAt: now };
}

const load = (src: string) =>
  new Promise<HTMLImageElement | undefined>((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(undefined);
    img.src = src;
  });

/** Both logos, once. An SVG needs a set size before a canvas will draw it. */
let logosOnce: Promise<Logos> | null = null;
const loadLogos = () => (logosOnce ??= Promise.all([load("/brand/agenics-logo-reversed-cyan.svg"), load("/brand/agenics-logo-color.svg")]).then(([dark, light]) => ({ dark, light })));

function pngOf(g: GraphicDoc, size: SizeId, logos: Logos): Promise<Blob> {
  const s = sizeOf(size);
  const c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  drawGraphic(c.getContext("2d")!, g, s.w, s.h, logos);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no image"))), "image/png"));
}

/** A project's social graphics: the list, the graphic at the chosen size, and its words. */
export function SocialWorkspace() {
  const page = useBuilder((s) => activePage(s));
  const edit = useBuilder((s) => s.editGraphics);
  const showToast = useBuilder((s) => s.showToast);
  const graphicId = useEmailUi((s) => s.graphicId);
  const set = useEmailUi((s) => s.set);
  const graphics = useMemo(() => page?.graphics ?? [], [page?.graphics]);
  const g = graphics.find((x) => x.id === graphicId) ?? graphics[0];
  const [size, setSize] = useState<SizeId>("square");
  const [brand, setBrand] = useState<Logos>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const tax = useRules((s) => s.taxonomy);
  useEffect(() => {
    void loadRules();
  }, []);

  const [photoImg, setPhotoImg] = useState<{ key: string; img?: HTMLImageElement }>({ key: "" });
  const upload = useImageUrl(g?.photo?.id && !g.photo.src ? g.photo.id : null);
  const photoSrc = g?.photoPlace ? g.photo?.src || upload || "" : "";

  useEffect(() => {
    let on = true;
    void loadLogos().then((l) => on && setBrand(l));
    return () => {
      on = false;
    };
  }, []);
  // The photo, loaded once per address
  useEffect(() => {
    if (!photoSrc) return;
    let on = true;
    void load(photoSrc).then((img) => on && setPhotoImg({ key: photoSrc, img }));
    return () => {
      on = false;
    };
  }, [photoSrc]);
  const logos = useMemo<Logos>(() => ({ ...brand, photo: photoSrc && photoImg.key === photoSrc ? photoImg.img : undefined }), [brand, photoSrc, photoImg]);

  // Does every size hold the words? Measured on spare canvases, so Review covers every file
  const fits = useMemo(() => {
    const out: Record<string, boolean> = {};
    if (!g || typeof document === "undefined") return out;
    for (const s of SIZES) {
      const c = document.createElement("canvas");
      c.width = s.w;
      c.height = s.h;
      const ctx = c.getContext("2d");
      if (ctx) out[s.id] = drawGraphic(ctx, g, s.w, s.h, logos);
    }
    return out;
  }, [g, logos]);

  // The size on show
  useEffect(() => {
    const c = canvas.current;
    if (!g || !c) return;
    const s = sizeOf(size);
    c.width = s.w;
    c.height = s.h;
    const ctx = c.getContext("2d");
    if (ctx) drawGraphic(ctx, g, s.w, s.h, logos);
  }, [g, size, logos]);

  if (!page) return null;
  const add = () => {
    const n = newGraphic();
    edit((list) => [...list, n]);
    set({ graphicId: n.id });
  };
  if (!g) {
    return (
      <div className="pb-email pb-email--start pb-social">
        <div className="pb-email__start">
          <h2>Social graphics</h2>
          <p className="pb-hint">One design, drawn for Instagram and LinkedIn in three sizes. Write the words once and download every size.</p>
          <button type="button" className="pb-btn pb-btn--primary" onClick={add}>
            <Icon name="plus" size={16} /> New graphic
          </button>
        </div>
      </div>
    );
  }
  const patch = (p: Partial<GraphicDoc>, key: string) => edit((list) => list.map((x) => (x.id === g.id ? { ...x, ...p, updatedAt: Date.now() } : x)), `${g.id}:${key}`);
  const links = socialLinks(tax, g);
  const issues = [
    ...checkGraphic(g),
    ...linkIssues(tax, g),
    ...SIZES.filter((s) => fits[s.id] === false).map((s) => ({ level: "error" as const, message: `The words don't fit the ${s.label.toLowerCase()} size. Shorten them.` })),
  ];
  const s = sizeOf(size);
  const one = async () => download(await pngOf(g, size, logos), graphicFile(g, size));
  const all = async () => {
    const zip = new JSZip();
    for (const z of SIZES) zip.file(graphicFile(g, z.id), await pngOf(g, z.id, logos));
    if (g.caption.trim()) zip.file("caption.txt", g.caption.trim());
    const alt = [g.photoPlace && g.photo?.alt.trim() ? `${g.photo.alt.trim()}.` : "", `Text on the graphic: ${[g.eyebrow, g.big, g.line.replace(/\s*\|\s*/g, ", ")].map((t) => t.trim()).filter(Boolean).join(". ")}`].filter(Boolean).join(" ");
    zip.file("alt-text.txt", alt);
    if (links.length) zip.file("links.txt", links.map((l) => `${l.label}: ${l.url}\n${l.where}`).join("\n\n"));
    download(await zip.generateAsync({ type: "blob" }), graphicFile(g, "square").replace(/-square\.png$/, ".zip"));
  };
  const run = (fn: () => Promise<void>) => () => fn().catch(() => showToast("That didn't work. Try again."));

  return (
    <div className="pb-email pb-social">
      <aside className="pb-email__left" aria-label="Social graphics">
        <div className="pb-email__listhead">
          <h2>Graphics in this project</h2>
          <button type="button" className="pb-btn pb-btn--sm" onClick={add}>
            <Icon name="plus" size={14} /> New
          </button>
        </div>
        <ul className="pb-email__list">
          {graphics.map((x) => (
            <li key={x.id}>
              <button type="button" className="pb-email__pick" aria-current={x.id === g.id} onClick={() => set({ graphicId: x.id })}>
                <b>{x.name}</b>
                <small>{x.big || "No words yet"}</small>
              </button>
              <span className="pb-email__itemtools">
                <button type="button" className="pb-mini" aria-label={`Duplicate ${x.name}`} title="Duplicate" onClick={() => edit((list) => [...list, { ...x, id: uid(), name: `${x.name} (copy)`, createdAt: Date.now(), updatedAt: Date.now() }])}>
                  <Icon name="copy" size={14} />
                </button>
                <button type="button" className="pb-mini" aria-label={`Delete ${x.name}`} title="Delete. Undo brings it back" onClick={() => edit((list) => list.filter((y) => y.id !== x.id))}>
                  <Icon name="trash" size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <section className="pb-email__middle" aria-label="The graphic">
        <div className="pb-email__bar">
          <div className="pb-seg" role="group" aria-label="Size">
            {SIZES.map((z) => (
              <button key={z.id} type="button" aria-pressed={size === z.id} title={`${z.use}, ${z.w} × ${z.h}`} onClick={() => setSize(z.id)}>
                {z.label}
              </button>
            ))}
          </div>
          <span className={`pb-btn pb-email__review ${issues.some((i) => i.level === "error") ? "is-err" : issues.length ? "is-warn" : "is-ok"}`} role="status">
            <Icon name="review" size={16} /> {issues.length ? `${issues.length} to check` : "Ready"}
          </span>
          <button type="button" className="pb-btn" onClick={run(one)}>
            <Icon name="download" size={16} /> This size
          </button>
          <button type="button" className="pb-btn pb-btn--primary" onClick={run(all)}>
            <Icon name="download" size={16} /> All sizes (.zip)
          </button>
        </div>
        <div className="pb-email__canvas pb-social__canvas">
          <canvas ref={canvas} className="pb-social__art" role="img" aria-label={`${g.name}: ${[g.eyebrow, g.big, g.line, g.photoPlace && g.photo?.alt ? `Photo: ${g.photo.alt}` : ""].filter(Boolean).join(". ")}`} style={{ aspectRatio: `${s.w} / ${s.h}`, maxWidth: s.w >= s.h ? 720 : 520 }} />
          <p className="pb-hint pb-social__size">
            {s.use} · {s.w} × {s.h} pixels
          </p>
        </div>
      </section>

      <aside className="pb-email__right" aria-label="Graphic settings">
        <div className="pb-email__settings">
          <div className="pb-email__sethead">
            <h2>Graphic settings</h2>
          </div>
          <label className="pb-field">
            <span className="pb-field__label">Name</span>
            <input value={g.name} onChange={(e) => patch({ name: e.target.value }, "name")} />
            <small className="pb-hint">Only your team sees this. Also the file name.</small>
          </label>
          <label className="pb-field">
            <span className="pb-field__label">Layout</span>
            <select value={g.layout} onChange={(e) => patch({ layout: e.target.value as GraphicDoc["layout"] }, "layout")}>
              {LAYOUTS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}: {l.use}
                </option>
              ))}
            </select>
          </label>
          <label className="pb-field">
            <span className="pb-field__label">Background</span>
            <select value={g.theme} onChange={(e) => patch({ theme: e.target.value as GraphicDoc["theme"] }, "theme")}>
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="pb-field">
            <span className="pb-field__label">Photo</span>
            <select value={g.photoPlace ?? ""} onChange={(e) => patch({ photoPlace: (e.target.value || undefined) as GraphicDoc["photoPlace"] }, "place")}>
              <option value="">No photo</option>
              <option value="beside">Beside the words</option>
              <option value="behind">Behind the words, under a navy wash</option>
            </select>
          </label>
          {g.photoPlace ? (
            <>
              <label className="pb-field">
                <span className="pb-field__label">Which photo</span>
                <select
                  value={g.photo?.src ?? (g.photo?.id ? "upload" : "")}
                  onChange={(e) => {
                    const p = AGENICS_PHOTOS.find((x) => x.src === e.target.value);
                    if (p) patch({ photo: { src: p.src, alt: p.alt, name: p.name } }, "photo");
                  }}
                >
                  <option value="" disabled>
                    Choose from the Agenics library
                  </option>
                  {g.photo?.id && !g.photo.src ? <option value="upload">{g.photo.name || "Your upload"}</option> : null}
                  {AGENICS_PHOTOS.map((p) => (
                    <option key={p.src} value={p.src}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pb-field">
                <span className="pb-field__label">Or upload one</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      const saved = await saveImage(file, file.name);
                      patch({ photo: { id: saved.id, alt: "", name: file.name } }, "photo");
                    } catch {
                      showToast("That picture couldn't be added. Try a JPEG or PNG.");
                    }
                  }}
                />
              </label>
              <label className="pb-field">
                <span className="pb-field__label">What the photo shows</span>
                <input value={g.photo?.alt ?? ""} disabled={!g.photo} onChange={(e) => g.photo && patch({ photo: { ...g.photo, alt: e.target.value } }, "alt")} />
                <small className="pb-hint">Paste it as the picture&apos;s description when you post. It goes in the .zip too.</small>
              </label>
            </>
          ) : null}
          <label className="pb-field">
            <span className="pb-field__label">Label</span>
            <input value={g.eyebrow} onChange={(e) => patch({ eyebrow: e.target.value }, "eyebrow")} />
          </label>
          <label className="pb-field">
            <span className="pb-field__label">{g.layout === "stat" ? "The number" : g.layout === "steps" ? "Title" : "Main words"}</span>
            <textarea rows={2} value={g.big} onChange={(e) => patch({ big: e.target.value }, "big")} />
          </label>
          <label className="pb-field">
            <span className="pb-field__label">{g.layout === "steps" ? "Steps" : g.layout === "quote" ? "Who says it, or a line under it" : "Line under it"}</span>
            <textarea rows={2} value={g.line} onChange={(e) => patch({ line: e.target.value }, "line")} />
            {g.layout === "steps" ? <small className="pb-hint">Up to four, with | between them.</small> : null}
          </label>
          <label className="pb-field">
            <span className="pb-field__label">
              Caption
              <span className={`pb-count ${g.caption.length > 2200 ? "is-over" : ""}`}>{`${g.caption.length}/2200`}</span>
            </span>
            <textarea rows={5} value={g.caption} onChange={(e) => patch({ caption: e.target.value }, "caption")} />
            <small className="pb-hint">The post&apos;s text. It isn&apos;t drawn on the graphic, and goes in the .zip as caption.txt.</small>
          </label>
          <section className="pb-email__section" aria-labelledby="so-link">
            <h3 id="so-link">Link</h3>
            <label className="pb-field">
              <span className="pb-field__label">Where the post sends people</span>
              <input value={g.link ?? ""} placeholder="https://www.agenics.com/…" spellCheck={false} onChange={(e) => patch({ link: e.target.value }, "link")} />
            </label>
            {!g.tracking ? (
              <button type="button" className="pb-btn pb-btn--sm" onClick={() => patch({ tracking: emptySocialTracking() }, "tracking")}>
                Track this link
              </button>
            ) : (
              <>
                <p className="pb-hint">Each channel gets its own tagged link, built by the same rules as the Agenics UTM Builder.</p>
                {(["goal", "audience", "product", "initiative", "timeframe"] as const).map((k) => {
                  const step = tax.steps.find((s) => s.key === k);
                  return step ? (
                    <label key={k} className="pb-field">
                      <span className="pb-field__label">{step.label}</span>
                      <select value={g.tracking?.[k] ?? ""} onChange={(e) => g.tracking && patch({ tracking: { ...g.tracking, [k]: e.target.value } }, `track:${k}`)}>
                        <option value="">Not set</option>
                        {step.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null;
                })}
                <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" onClick={() => patch({ tracking: undefined }, "tracking")}>
                  Stop tracking this link
                </button>
              </>
            )}
            {links.length ? (
              <ul className="pb-email__links pb-social__links">
                {links.map((l) => (
                  <li key={l.channel}>
                    <b>{l.label}</b>
                    <code>{l.url}</code>
                    <small className="pb-hint">{l.where}</small>
                    <button
                      type="button"
                      className="pb-btn pb-btn--sm"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(postText(g, l.channel === "linkedin" ? l : undefined) || l.url)
                          .then(() => showToast(l.channel === "linkedin" ? "Copied the caption and the LinkedIn link." : "Copied the caption. The Instagram link is in the box above."))
                          .catch(() => showToast("Couldn't copy. Select the text and copy it yourself."))
                      }
                    >
                      Copy the {l.label} post
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
          <section className="pb-email__section" aria-labelledby="so-rev">
            <h3 id="so-rev">Review</h3>
            {issues.length ? (
              <ul className="pb-email__issues">
                {issues.map((i) => (
                  <li key={i.message} className={i.level === "error" ? "is-err" : "is-warn"}>
                    {i.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pb-email__ok">Nothing left to check. Every size fits.</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
