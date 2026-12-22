"use client";

import { fileBase } from "@/lib/hub";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEmailUi } from "@/lib/email/ui";
import { checkSheet, renderSheet } from "@/lib/onepager/render";
import { SHEET_ORDER, SHEET_SECTIONS, fromText, newSection, newSheet, toText, type SheetField } from "@/lib/onepager/sections";
import { uid } from "@/lib/path";
import { activePage, useBuilder } from "@/lib/store";
import type { SheetDoc, SheetSection } from "@/lib/types";
import { Icon } from "../ui";
import { PieceNotes, useNoted } from "../Comments";
import { AlsoHere, PieceFaces, useHeld } from "../Presence";

/** US Letter at 96 pixels an inch. */
const W = 816;
const H = 1056;

function Field({ f, section, onChange }: { f: SheetField; section: SheetSection; onChange: (patch: Record<string, unknown>) => void }) {
  const shown = toText(f, section.data);
  // Lists are typed as lines; keep the text as typed while typing, so a half-written line isn't tidied away
  const [draft, setDraft] = useState(shown);
  const [mine, setMine] = useState(shown);
  if (shown !== mine && toText(f, fromText(f, draft)) !== shown) {
    setDraft(shown);
    setMine(shown);
  }
  const set = (text: string) => {
    setDraft(text);
    const patch = fromText(f, text);
    setMine(toText(f, patch));
    onChange(patch);
  };
  const hint = "hint" in f && f.hint ? <small className="pb-hint">{f.hint}</small> : null;
  return (
    <label className="pb-field">
      <span className="pb-field__label">{f.label}</span>
      {f.kind === "text" ? <input value={draft} onChange={(e) => set(e.target.value)} /> : <textarea rows={f.kind === "area" ? 3 : 6} value={draft} spellCheck={f.kind === "area"} onChange={(e) => set(e.target.value)} />}
      {hint}
    </label>
  );
}

/** A project's one-pagers: the list on the left, the Letter page in the middle, its words on the right. */
export function SheetWorkspace() {
  const page = useBuilder((s) => activePage(s));
  const edit = useBuilder((s) => s.editSheets);
  const showToast = useBuilder((s) => s.showToast);
  const sheetId = useEmailUi((s) => s.sheetId);
  const selected = useEmailUi((s) => s.selected);
  const set = useEmailUi((s) => s.set);
  const sheets = useMemo(() => page?.sheets ?? [], [page?.sheets]);
  const sheet = sheets.find((s) => s.id === sheetId) ?? sheets[0];
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.7);
  const [tall, setTall] = useState(H);
  const held = useHeld("sheets", sheet?.id ?? null);
  const noted = useNoted("sheets", sheet?.id ?? null);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const html = useMemo(() => (sheet ? renderSheet(sheet, { origin, editor: true, selected, held, noted }) : ""), [sheet, origin, selected, held, noted]);
  const issues = useMemo(() => (sheet ? checkSheet(sheet) : []), [sheet]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, Math.max(0.3, (el.clientWidth - 48) / W)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheet?.id]);

  const onLoad = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    setTall(Math.max(H, doc.querySelector(".sheet")?.scrollHeight ?? H));
    doc.addEventListener("click", (e) => {
      const hit = (e.target as HTMLElement).closest?.("[data-uid]");
      set({ selected: hit?.getAttribute("data-uid") ?? null });
    });
  };

  const patchSheet = (fn: (s: SheetDoc) => SheetDoc, key?: string) => sheet && edit((list) => list.map((s) => (s.id === sheet.id ? { ...fn(s), updatedAt: Date.now() } : s)), key);
  const patchSection = (u: string, patch: Record<string, unknown>, key: string) =>
    patchSheet((s) => ({ ...s, sections: s.sections.map((x) => (x.uid === u ? { ...x, data: { ...x.data, ...patch } } : x)) }), `${sheet?.id}:${u}:${key}`);
  const move = (u: string, by: number) =>
    patchSheet((s) => {
      const i = s.sections.findIndex((x) => x.uid === u);
      const j = i + by;
      if (i < 0 || j < 0 || j >= s.sections.length) return s;
      const next = [...s.sections];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...s, sections: next };
    });

  const print = () => {
    if (!sheet) return;
    // A clean copy with no editor marks, printed from its own frame so the PDF is the sheet alone
    const f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    // Titled with its file name, so the browser offers the name the rep hub links to
    f.srcdoc = renderSheet(sheet, { origin, title: fileBase(sheet) });
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.appendChild(f);
    showToast("In the print window, choose Save as PDF. Set margins to None and turn on Background graphics.");
  };

  if (!page) return null;
  if (!sheet) {
    return (
      <div className="pb-email pb-email--start pb-sheets">
        <div className="pb-email__start">
          <h2>One-pagers</h2>
          <p className="pb-hint">Printable US Letter sheets in the Agenics look: leave-behinds, explainers and pocket guides. Download each as a PDF.</p>
          <button type="button" className="pb-btn pb-btn--primary" onClick={() => edit((list) => [...list, newSheet("New one-pager")])}>
            <Icon name="plus" size={16} /> New one-pager
          </button>
        </div>
      </div>
    );
  }
  const sel = sheet.sections.find((s) => s.uid === selected);
  const pages = Math.ceil((tall - 2) / H);
  return (
    <div className="pb-email pb-sheets">
      <aside className="pb-email__left" aria-label="One-pagers and sections">
        <div className="pb-email__listhead">
          <h2>One-pagers in this project</h2>
          <button
            type="button"
            className="pb-btn pb-btn--sm"
            onClick={() => {
              const s = newSheet("New one-pager");
              edit((list) => [...list, s]);
              set({ sheetId: s.id, selected: null });
            }}
          >
            <Icon name="plus" size={14} /> New
          </button>
        </div>
        <ul className="pb-email__list">
          {sheets.map((s) => (
            <li key={s.id}>
              <button type="button" className="pb-email__pick" aria-current={s.id === sheet.id} onClick={() => set({ sheetId: s.id, selected: null })}>
                <b>{s.name}</b>
                <small>{s.audience || `${s.sections.length} sections`}</small>
                <PieceNotes part="sheets" piece={s.id} />
              <PieceFaces part="sheets" piece={s.id} />
              </button>
              <span className="pb-email__itemtools">
                <button
                  type="button"
                  className="pb-mini"
                  aria-label={`Duplicate ${s.name}`}
                  title="Duplicate"
                  onClick={() => edit((list) => [...list, { ...s, id: uid(), name: `${s.name} (copy)`, sections: s.sections.map((x) => ({ ...x, uid: uid() })), createdAt: Date.now(), updatedAt: Date.now() }])}
                >
                  <Icon name="copy" size={14} />
                </button>
                <button type="button" className="pb-mini" aria-label={`Delete ${s.name}`} title="Delete. Undo brings it back" onClick={() => edit((list) => list.filter((x) => x.id !== s.id))}>
                  <Icon name="trash" size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        <h2 className="pb-email__addhead">Add a section</h2>
        <ul className="pb-email__blocks">
          {SHEET_ORDER.map((t) => (
            <li key={t}>
              <button
                type="button"
                onClick={() => {
                  const s = newSection(t);
                  patchSheet((sh) => ({ ...sh, sections: [...sh.sections, s] }));
                  set({ selected: s.uid });
                }}
              >
                <b>{SHEET_SECTIONS[t].name}</b>
                <small>{SHEET_SECTIONS[t].use}</small>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="pb-email__middle" aria-label="The one-pager">
        <div className="pb-email__bar">
          <div className="pb-email__subject">
            <small>US Letter · {pages === 1 ? "1 page" : `${pages} pages`}</small>
            <b>{sheet.name}</b>
          </div>
          <span className={`pb-btn pb-email__review ${issues.some((i) => i.level === "error") ? "is-err" : issues.length ? "is-warn" : "is-ok"}`} role="status">
            <Icon name="review" size={16} /> {issues.length ? `${issues.length} to check` : "Ready"}
          </span>
          <button type="button" className="pb-btn pb-btn--primary" onClick={print}>
            <Icon name="download" size={16} /> Download PDF
          </button>
        </div>
        <AlsoHere part="sheets" piece={sheet.id} />
        <div className="pb-email__canvas pb-sheets__canvas" ref={box} tabIndex={0} role="region" aria-label="One-pager preview">
          <div style={{ width: W * scale, height: tall * scale, margin: "0 auto" }}>
            <iframe ref={frame} className="pb-sheets__frame" title={`${sheet.name}, as it prints`} srcDoc={html} onLoad={onLoad} style={{ width: W, height: tall, transform: `scale(${scale})` }} />
          </div>
        </div>
      </section>

      <aside className="pb-email__right" aria-label="One-pager settings">
        <div className="pb-email__settings">
          {sel ? (
            <>
              <div className="pb-email__sethead">
                <button type="button" className="pb-btn pb-btn--sm" onClick={() => set({ selected: null })}>
                  ← All sections
                </button>
                <h2>{SHEET_SECTIONS[sel.type].name}</h2>
              </div>
              <p className="pb-hint">{SHEET_SECTIONS[sel.type].use}.</p>
              {SHEET_SECTIONS[sel.type].fields.map((f) => (
                <Field key={`${sel.uid}:${f.label}`} f={f} section={sel} onChange={(patch) => patchSection(sel.uid, patch, f.label)} />
              ))}
              <div className="pb-sheets__tools">
                <button type="button" className="pb-btn pb-btn--sm" onClick={() => move(sel.uid, -1)}>
                  Move up
                </button>
                <button type="button" className="pb-btn pb-btn--sm" onClick={() => move(sel.uid, 1)}>
                  Move down
                </button>
                <button
                  type="button"
                  className="pb-btn pb-btn--sm"
                  onClick={() => {
                    patchSheet((s) => ({ ...s, sections: s.sections.filter((x) => x.uid !== sel.uid) }));
                    set({ selected: null });
                  }}
                >
                  Remove section
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="pb-email__sethead">
                <h2>One-pager settings</h2>
              </div>
              <label className="pb-field">
                <span className="pb-field__label">Name</span>
                <input value={sheet.name} onChange={(e) => patchSheet((s) => ({ ...s, name: e.target.value }), `${sheet.id}:name`)} />
                <small className="pb-hint">Also the PDF&apos;s file name.</small>
              </label>
              <label className="pb-field">
                <span className="pb-field__label">Who it is for</span>
                <input value={sheet.audience} onChange={(e) => patchSheet((s) => ({ ...s, audience: e.target.value }), `${sheet.id}:audience`)} />
                <small className="pb-hint">Only your team sees this.</small>
              </label>
              <section className="pb-email__section" aria-labelledby="sh-secs">
                <h3 id="sh-secs">Sections</h3>
                <p className="pb-hint">Click a section here or on the page to change its words.</p>
                <ul className="pb-sheets__secs">
                  {sheet.sections.map((s) => (
                    <li key={s.uid}>
                      <button type="button" onClick={() => set({ selected: s.uid })}>
                        {SHEET_SECTIONS[s.type].name}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="pb-email__section" aria-labelledby="sh-rev">
                <h3 id="sh-rev">Review</h3>
                {pages > 1 ? <p className="pb-email__issues is-warn">This sheet runs onto {pages} pages. Cut words or sections to fit one.</p> : null}
                {issues.length ? (
                  <ul className="pb-email__issues">
                    {issues.map((i, n) => (
                      <li key={n} className={i.level === "error" ? "is-err" : "is-warn"}>
                        {i.uid ? (
                          <button type="button" onClick={() => set({ selected: i.uid ?? null })}>
                            {SHEET_SECTIONS[sheet.sections.find((s) => s.uid === i.uid)?.type ?? "text"].name}: {i.message}
                          </button>
                        ) : (
                          i.message
                        )}
                      </li>
                    ))}
                  </ul>
                ) : pages === 1 ? (
                  <p className="pb-email__ok">Nothing left to check.</p>
                ) : null}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
