"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useEmailUi } from "@/lib/email/ui";
import { download } from "@/lib/exporters";
import { HUB_CATS, baseReady, catOf, checkHub, descOf, fileName, hubFileList, hubOf, hubSheets, hubUrl, onHub, renderHub, fileBase } from "@/lib/hub";
import { renderSheet } from "@/lib/onepager/render";
import { activePage, useBuilder } from "@/lib/store";
import type { SheetDoc } from "@/lib/types";
import { Icon } from "../ui";

const LOGO = "/brand/agenics-logo-reversed-cyan.svg";

/** The logo as a data: address, so the downloaded page needs no other file. */
async function logoData(): Promise<string | undefined> {
  try {
    const svg = await fetch(LOGO).then((r) => (r.ok ? r.text() : Promise.reject()));
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return undefined;
  }
}

/**
 * Rep hub: the page dealer reps open to get the one-pagers. Nothing is written twice here.
 * The resources are the project's one-pagers; this screen says which are on the hub, where
 * each sits, and where the PDFs live, and shows the page as reps will see it.
 */
export function HubWorkspace() {
  const page = useBuilder((s) => activePage(s));
  const setHub = useBuilder((s) => s.setHub);
  const editSheets = useBuilder((s) => s.editSheets);
  const showToast = useBuilder((s) => s.showToast);
  const [view, setView] = useState<"desktop" | "phone">("desktop");
  const [openId, setOpenId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const frame = useRef<HTMLIFrameElement>(null);
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const sheets = page?.sheets;
  const emails = page?.emails;
  const hubSet = page?.hub;
  const html = useMemo(() => renderHub({ hub: hubSet, sheets, emails }, { preview: true, logo: `${origin}${LOGO}` }), [hubSet, sheets, emails, origin]);
  // A card clicked in the preview opens that one-pager's row here
  useEffect(() => {
    const f = frame.current;
    if (!f) return;
    const wire = () => {
      const on = hubSheets({ sheets });
      f.contentDocument?.querySelectorAll("ul.grid li").forEach((li, i) => li.addEventListener("click", () => on[i] && setOpenId(on[i].id)));
    };
    f.addEventListener("load", wire);
    return () => f.removeEventListener("load", wire);
  }, [sheets]);
  useEffect(() => {
    if (openId) document.getElementById(`hub-row-${openId}`)?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [openId]);

  if (!page) return null;
  const hub = hubOf(page);
  const all = page.sheets ?? [];
  const live = hubSheets(page);
  const issues = checkHub(page);
  const errors = issues.filter((i) => i.level === "error");
  const ready = baseReady(hub.base);
  const patch = (id: string, p: Partial<SheetDoc>, key: string) => editSheets((list) => list.map((s) => (s.id === id ? { ...s, ...p, updatedAt: Date.now() } : s)), `hub:${id}:${key}`);

  const savePdf = (s: SheetDoc) => {
    // Printed from its own frame, titled with the file name the hub links to, so the browser offers that name
    const f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    f.srcdoc = renderSheet(s, { origin, title: fileBase(s) });
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 60_000);
    };
    document.body.appendChild(f);
    setSaved((cur) => new Set(cur).add(s.id));
    showToast(`Choose Save as PDF. The file name is already ${fileName(s)}. Set margins to None and turn on Background graphics.`);
  };
  const downloadHub = async () => {
    download(new Blob([renderHub(page, { logo: await logoData() })], { type: "text/html" }), "agenics-rep-hub.html");
    showToast(errors.length ? `Downloaded, with ${errors.length} to fix first: the page isn't ready for reps yet.` : "Downloaded agenics-rep-hub.html. It is one file and needs nothing else.");
  };
  const copyNames = async () => {
    try {
      await navigator.clipboard.writeText(hubFileList(page));
      showToast(`Copied ${live.length} file ${live.length === 1 ? "name" : "names"}.`);
    } catch {
      showToast("Couldn't copy.");
    }
  };

  if (!all.length) {
    return (
      <main className="pb-hub pb-hub--empty" aria-labelledby="hub-title">
        <div className="pb-camp__empty">
          <h2 id="hub-title">Rep hub</h2>
          <p>
            <b>The hub lists this project&apos;s one-pagers, and there are none yet.</b> Make one and it shows up here on its own, ready to switch on.
          </p>
          <button type="button" className="pb-btn pb-btn--primary" onClick={() => useEmailUi.getState().set({ workspace: "sheets", selected: null })}>
            Go to One-pagers
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="pb-hub">
      <aside className="pb-hub__left" aria-label="Rep hub settings">
        <h2 id="hub-title">Rep hub</h2>
        <p className="pb-hint">The page dealer reps open to get the one-pagers. It builds itself from them.</p>

        {/* The three things that take it live, in order, each ticked when it is done */}
        <ol className="pb-hub__steps" aria-label="To take the hub live">
          <li className={ready ? "is-done" : "is-now"}>
            <b>Say where the PDFs live</b>
            <label className="pb-field">
              <span className="pb-field__label">PDF folder address</span>
              <input value={hub.base} placeholder="https://www.agenics.com/s/" spellCheck={false} onChange={(e) => setHub({ base: e.target.value }, "base")} />
            </label>
            <span className="pb-hint">The folder on the website the PDFs are uploaded to. Every Download link points into it.</span>
          </li>
          <li className={live.length && live.every((s) => saved.has(s.id)) ? "is-done" : ready ? "is-now" : ""}>
            <b>Save each PDF and upload it there</b>
            <span className="pb-hint">Each one saves under the exact name the hub links to. Nothing to rename.</span>
            <button type="button" className="pb-btn pb-btn--sm" onClick={copyNames}>
              <Icon name="copy" size={14} /> Copy the {live.length} file {live.length === 1 ? "name" : "names"}
            </button>
          </li>
          <li>
            <b>Download the hub page and publish it</b>
            <span className="pb-hint">One file. Whoever runs the website places it.</span>
          </li>
        </ol>

        <section className="pb-email__section" aria-labelledby="hub-words">
          <h3 id="hub-words">The page&apos;s words</h3>
          <label className="pb-field">
            <span className="pb-field__label">Title</span>
            <input value={hub.title} onChange={(e) => setHub({ title: e.target.value }, "title")} />
          </label>
          <label className="pb-field">
            <span className="pb-field__label">Intro</span>
            <textarea rows={3} value={hub.intro} onChange={(e) => setHub({ intro: e.target.value }, "intro")} />
          </label>
        </section>

        <section className="pb-email__section" aria-labelledby="hub-res">
          <h3 id="hub-res">
            Resources <span className="pb-hub__n">{live.length} of {all.length} on the hub</span>
          </h3>
          <ul className="pb-hub__rows">
            {all.map((s) => {
              const on = onHub(s);
              const open = openId === s.id;
              const mine = issues.filter((i) => i.sheetId === s.id);
              return (
                <li key={s.id} id={`hub-row-${s.id}`} className={`${on ? "" : "is-off"} ${open ? "is-open" : ""}`}>
                  <div className="pb-hub__rowhead">
                    <button type="button" className="pb-hub__name" aria-expanded={open} aria-controls={`hub-more-${s.id}`} onClick={() => setOpenId(open ? null : s.id)}>
                      <Icon name="chevronDown" size={14} />
                      <span>
                        <b>{s.name}</b>
                        <small>
                          {on ? catOf(s) : "Not on the hub"}
                          {mine.length ? ` · ${mine.length} to check` : ""}
                          {saved.has(s.id) ? " · PDF saved this visit" : ""}
                        </small>
                      </span>
                    </button>
                    <button type="button" role="switch" aria-checked={on} aria-label={`${s.name}: on the hub`} className={`pb-switch ${on ? "is-on" : ""}`} onClick={() => patch(s.id, { hub: !on }, "on")}>
                      <i />
                    </button>
                  </div>
                  {open ? (
                    <div className="pb-hub__more" id={`hub-more-${s.id}`}>
                      {on ? (
                        <>
                          <div className="pb-hub__pair">
                            <label className="pb-field">
                              <span className="pb-field__label">Category</span>
                              <select value={catOf(s)} onChange={(e) => patch(s.id, { hubCat: e.target.value }, "cat")}>
                                {HUB_CATS.map((c) => (
                                  <option key={c}>{c}</option>
                                ))}
                              </select>
                            </label>
                            <label className="pb-field">
                              <span className="pb-field__label">Goes with email</span>
                              <select value={s.emailId ?? ""} onChange={(e) => patch(s.id, { emailId: e.target.value || undefined }, "email")}>
                                <option value="">None</option>
                                {(page.emails ?? []).map((e) => (
                                  <option key={e.id} value={e.id}>
                                    {e.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="pb-field">
                            <span className="pb-field__label">Line on its card</span>
                            <textarea rows={2} value={descOf(s)} onChange={(e) => patch(s.id, { hubDesc: e.target.value }, "desc")} />
                          </label>
                          {mine.map((i, k) => (
                            <p key={k} className="pb-warn">
                              {i.message}
                            </p>
                          ))}
                          <p className="pb-hub__file">
                            <code>{ready ? hubUrl(hub.base, s) : fileName(s)}</code>
                          </p>
                        </>
                      ) : (
                        <p className="pb-hint">Reps won&apos;t see this one. It stays in One-pagers.</p>
                      )}
                      <div className="pb-hub__rowacts">
                        {on ? (
                          <button type="button" className="pb-btn pb-btn--sm" onClick={() => savePdf(s)}>
                            <Icon name="download" size={14} /> Save its PDF
                          </button>
                        ) : null}
                        <button type="button" className="pb-linkbtn" onClick={() => useEmailUi.getState().set({ workspace: "sheets", sheetId: s.id, selected: null })}>
                          Edit the one-pager
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      </aside>

      <section className="pb-hub__right" aria-label="The rep hub, as reps see it">
        <div className="pb-email__bar">
          <div className="pb-email__subject">
            <small>As reps see it</small>
            <b>{hub.title || "Rep hub"}</b>
          </div>
          <div className="pb-seg" role="group" aria-label="Preview size">
            <button type="button" aria-pressed={view === "desktop"} onClick={() => setView("desktop")}>
              <Icon name="desktop" size={15} /> Desktop
            </button>
            <button type="button" aria-pressed={view === "phone"} onClick={() => setView("phone")}>
              <Icon name="phone" size={15} /> Phone
            </button>
          </div>
          <span className={`pb-btn pb-email__review ${errors.length ? "is-err" : issues.length ? "is-warn" : "is-ok"}`} role="status">
            <Icon name="review" size={16} /> {errors.length ? `${errors.length} to fix` : issues.length ? `${issues.length} to check` : "Ready"}
          </span>
          <button type="button" className="pb-btn pb-btn--primary" onClick={downloadHub}>
            <Icon name="download" size={16} /> Download hub page
          </button>
        </div>
        {issues.length ? (
          <ul className="pb-hub__issues">
            {issues
              .filter((i) => !i.sheetId)
              .map((i, k) => (
                <li key={k} className={i.level === "error" ? "is-err" : ""}>
                  {i.message}
                </li>
              ))}
            {issues.some((i) => i.sheetId) ? (
              <li>
                {issues.filter((i) => i.sheetId).length} on single resources.{" "}
                <button type="button" className="pb-linkbtn" onClick={() => setOpenId(issues.find((i) => i.sheetId)!.sheetId!)}>
                  Show the first
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
        <div className="pb-hub__stage">
          <iframe ref={frame} className={`pb-hub__frame is-${view}`} title="Rep hub preview" srcDoc={html} />
        </div>
      </section>
    </div>
  );
}
