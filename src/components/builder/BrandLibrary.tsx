"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BG_SIZES, BRAND_ASSETS, BRAND_GROUPS, GROUNDS, PATTERNS, SEARCH_IDEAS, type BrandAsset, type Ground, type Pattern, drawBackground, findAssets, shownOn } from "@/lib/brand/library";
import { download } from "@/lib/exporters";
import { useBuilder } from "@/lib/store";
import { Icon } from "./ui";

const toneWord = (g: Ground) => (g === "navy" ? "white" : "navy");
const ext = (src: string) => src.slice(src.lastIndexOf(".") + 1);

/** The picture as a PNG, whatever it is stored as: the clipboard takes PNG and nothing else. */
async function pngOf(src: string, w: number, h: number): Promise<Blob> {
  if (src.endsWith(".png")) return fetch(src).then((r) => r.blob());
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  const scale = Math.max(1, 1200 / Math.max(w, h));
  c.width = Math.round((img.naturalWidth || w) * (src.endsWith(".svg") ? scale : 1));
  c.height = Math.round((img.naturalHeight || h) * (src.endsWith(".svg") ? scale : 1));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}

function Tile({ asset, ground, copied, onCopy }: { asset: BrandAsset; ground: Ground; copied: boolean; onCopy: (a: BrandAsset) => void }) {
  const src = shownOn(asset, ground)!;
  const g = GROUNDS.find((x) => x.id === ground)!;
  const svg = asset.svg?.[g.tone];
  const name = `${asset.file}${asset.kind === "banner" ? "" : `-${toneWord(ground)}`}`;
  return (
    <li className={`pb-brandlib__tile ${asset.kind === "banner" ? "is-wide" : ""}`}>
      <button type="button" className="pb-brandlib__art" style={{ background: asset.kind === "banner" ? "#fff" : g.color }} onClick={() => onCopy(asset)} aria-label={`Copy ${asset.label}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" loading="lazy" width={asset.w} height={asset.h} />
        <span className={`pb-brandlib__done ${copied ? "is-on" : ""}`} aria-hidden="true">
          <Icon name="check" size={16} /> Copied
        </span>
      </button>
      <div className="pb-brandlib__meta">
        <b>{asset.label}</b>
        <span>
          <a href={src} download={`${name}.${ext(src)}`} aria-label={`Download ${asset.label} as ${ext(src).toUpperCase()}`}>
            {ext(src).toUpperCase()}
          </a>
          {svg ? (
            <a href={svg} download={`${name}.svg`} aria-label={`Download ${asset.label} as SVG`}>
              SVG
            </a>
          ) : null}
        </span>
      </div>
    </li>
  );
}

function Background({ kind, label, ground }: { kind: Pattern; label: string; ground: Ground }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (c) drawBackground(c.getContext("2d")!, kind, c.width, c.height, ground);
  }, [kind, ground]);
  const save = (w: number, h: number, id: string) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    drawBackground(c.getContext("2d")!, kind, w, h, ground);
    c.toBlob((b) => b && download(b, `agenics-background-${kind}-${ground}-${id}.png`), "image/png");
  };
  return (
    <li className="pb-brandlib__tile is-wide">
      <canvas ref={ref} width={640} height={360} className="pb-brandlib__bg" role="img" aria-label={`${label} background on ${ground}`} />
      <div className="pb-brandlib__meta">
        <b>{label}</b>
        <span>
          {BG_SIZES.map((s) => (
            <button key={s.id} type="button" title={`${s.w} × ${s.h}`} aria-label={`Download ${label} background, ${s.label}, ${s.w} by ${s.h}`} onClick={() => save(s.w, s.h, s.id)}>
              {s.label}
            </button>
          ))}
        </span>
      </div>
    </li>
  );
}

/**
 * Brand library: every Agenics icon, badge, illustration, logo and email banner. Type to
 * find one, pick the ground it will sit on, click it and it is on the clipboard, ready to
 * paste into a deck, a doc or Canva. The same pictures are in the Page and Email pickers.
 */
export function BrandLibrary() {
  const showToast = useBuilder((s) => s.showToast);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [ground, setGround] = useState<Ground>("white");
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const found = useMemo(() => findAssets(q, group, ground), [q, group, ground]);
  const sections = BRAND_GROUPS.map((g) => ({ g, items: found.filter((a) => a.group === g) })).filter((s) => s.items.length);
  const showBackgrounds = (!group || group === "Backgrounds") && (!q.trim() || "backgrounds pattern slide".includes(q.trim().toLowerCase()));

  const copy = async (a: BrandAsset) => {
    const src = shownOn(a, ground)!;
    try {
      // The promise form: Safari only allows a clipboard write that starts inside the click
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngOf(src, a.w, a.h) })]);
      setCopied(a.id);
    } catch {
      showToast("This browser wouldn't copy a picture. Use the download link under it.");
    }
  };

  return (
    <main className="pb-home__main pb-brandlib" aria-labelledby="brand-title">
      <div className="pb-home__head">
        <h1 id="brand-title">Brand library</h1>
        <p>Agenics&apos; icons, badges, illustrations, logos and email banners. Click one to copy it, then paste it where you need it. The same pictures are in the Page and Email pickers.</p>
      </div>
      <div className="pb-brandlib__bar">
        <label className="pb-home__search">
          <span className="sr-only">Find a graphic</span>
          <input type="search" placeholder="Find a graphic: water, 24, patient…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="pb-seg" role="group" aria-label="Kind">
          <button type="button" aria-pressed={group === ""} onClick={() => setGroup("")}>
            All
          </button>
          {[...BRAND_GROUPS, "Backgrounds"].map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <div className="pb-brandlib__grounds" role="group" aria-label="Show on">
          <span aria-hidden="true">Show on</span>
          {GROUNDS.map((g) => (
            <button key={g.id} type="button" aria-pressed={ground === g.id} aria-label={`Show on ${g.label.toLowerCase()}`} title={g.label} onClick={() => setGround(g.id)}>
              <i style={{ background: g.color }} />
            </button>
          ))}
        </div>
      </div>
      <p className="pb-home__count" role="status">
        {found.length} {found.length === 1 ? "graphic" : "graphics"}
        {q.trim() ? ` for “${q.trim()}”` : ` of ${BRAND_ASSETS.length}`}, shown in {toneWord(ground)} for a {GROUNDS.find((g) => g.id === ground)!.label.toLowerCase()} ground
      </p>
      <span className="sr-only" role="status">
        {copied ? `${BRAND_ASSETS.find((a) => a.id === copied)?.label} copied` : ""}
      </span>

      {!found.length && !showBackgrounds ? (
        <div className="pb-camp__empty">
          <p>
            <b>Nothing matches “{q.trim()}”{group ? ` in ${group}` : ""}.</b> Try one of these:
          </p>
          <p className="pb-camp__hints">
            {SEARCH_IDEAS.map((w) => (
              <button key={w} type="button" className="pb-camp__hint" onClick={() => { setQ(w); setGroup(""); }}>
                {w}
              </button>
            ))}
          </p>
        </div>
      ) : null}

      {sections.map(({ g, items }) => (
        <section key={g} aria-labelledby={`bl-${g}`}>
          <h2 id={`bl-${g}`} className="pb-brandlib__h">
            {g} <span>{items.length}</span>
          </h2>
          <ul className="pb-brandlib__grid">
            {items.map((a) => (
              <Tile key={a.id} asset={a} ground={ground} copied={copied === a.id} onCopy={copy} />
            ))}
          </ul>
        </section>
      ))}

      {showBackgrounds ? (
        <section aria-labelledby="bl-bg">
          <h2 id="bl-bg" className="pb-brandlib__h">
            Backgrounds <span>{PATTERNS.length}</span>
          </h2>
          <p className="pb-hint">For slides, video calls and banners, in the ground picked above.</p>
          <ul className="pb-brandlib__grid">
            {PATTERNS.map((p) => (
              <Background key={p.id} kind={p.id} label={p.label} ground={ground} />
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
