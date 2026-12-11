"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BLOCKS, BLOCK_ORDER, newBlock } from "@/lib/email/blocks";
import { checkEmail } from "@/lib/email/checks";
import { copyEmailHtml, downloadEmailHtml, downloadEmailZip, emailHtml } from "@/lib/email/export";
import { TEMPLATES, emailFrom } from "@/lib/email/templates";
import { renderEmail } from "@/lib/email/render";
import { useEmailUi } from "@/lib/email/ui";
import { activePage, useBuilder } from "@/lib/store";
import type { EmailBlockType, EmailDoc } from "@/lib/types";
import { Icon } from "../ui";
import { EmailFrame } from "./EmailFrame";
import { EmailSettings } from "./EmailSettings";

/** A small picture of the email a layout makes: the real HTML, scaled down. */
function LayoutThumb({ id }: { id: string }) {
  const html = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return renderEmail(emailFrom(id, ""), { editor: true, origin }).doc;
  }, [id]);
  const box = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0.35);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={box} className="pb-email__thumb" aria-hidden="true">
      <iframe srcDoc={html} title="" tabIndex={-1} style={{ transform: `scale(${scale})` }} />
    </span>
  );
}

/** Pick a starting layout for a new email. */
function NewEmail({ onDone, onCancel }: { onDone: (e: EmailDoc) => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  return (
    <div className="pb-email__start">
      <h2>{onCancel ? "New email" : "Choose an email template"}</h2>
      <p className="pb-hint">Each template follows Agenics&apos; email design. Pick one, then change any part: words, pictures, buttons and sections.</p>
      <label className="pb-field">
        Email name
        <input value={name} placeholder="e.g. June waterline testing" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="pb-email__templates">
        {TEMPLATES.map((t) => (
          <button key={t.id} type="button" className="pb-gcard pb-email__tcard" onClick={() => onDone(emailFrom(t.id, name))}>
            <LayoutThumb id={t.id} />
            <b>{t.name}</b>
            <small>{t.use}</small>
          </button>
        ))}
      </div>
      {onCancel ? (
        <button type="button" className="pb-btn pb-btn--ghost" onClick={onCancel}>
          Cancel
        </button>
      ) : null}
    </div>
  );
}

function DownloadMenu({ email }: { email: EmailDoc }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const showToast = useBuilder((s) => s.showToast);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const run = (fn: () => Promise<void> | void, done?: string) => async () => {
    setOpen(false);
    try {
      await fn();
      if (done) showToast(done);
    } catch {
      showToast("That didn't work. Try again.");
    }
  };
  return (
    <div className="pb-menu" ref={ref}>
      <button type="button" className="pb-btn pb-btn--cta" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="download" size={16} /> Download
      </button>
      {open ? (
        <div className="pb-menu__list" role="menu">
          <button type="button" role="menuitem" onClick={run(() => copyEmailHtml(email), "Email HTML copied. Paste it into your email tool's HTML or code block.")}>
            Copy HTML for pasting
            <small>For an email tool&apos;s HTML or code block</small>
          </button>
          <button type="button" role="menuitem" onClick={run(() => downloadEmailHtml(email))}>
            Email file (.html)
            <small>The whole email, to import or send to someone</small>
          </button>
          <button type="button" role="menuitem" onClick={run(() => downloadEmailZip(email))}>
            Email with pictures (.zip)
            <small>The email, uploaded pictures and a note with the subject and links</small>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Add a block: after the selected one, else before the closing band and footer. */
function addBlock(email: EmailDoc, type: EmailBlockType) {
  const s = useBuilder.getState();
  const ui = useEmailUi.getState();
  const b = newBlock(type);
  s.editEmailBlocks(email.id, (bs) => {
    const next = [...bs];
    let at = bs.findIndex((x) => x.uid === ui.selected);
    if (at >= 0) at += 1;
    else {
      at = bs.findIndex((x) => x.type === "closing" || x.type === "footer");
      if (at < 0) at = bs.length;
    }
    if (type === "hero" || type === "rule") at = type === "hero" ? 0 : Math.min(1, bs.length);
    if (type === "closing") at = Math.max(0, bs.findIndex((x) => x.type === "footer"));
    next.splice(at, 0, b);
    return next;
  });
  ui.set({ selected: b.uid, view: "desktop" });
}

/**
 * The project's emails: the list and blocks on the left, the email in the middle, settings on
 * the right. What shows in the middle is the HTML that goes out.
 */
export function EmailWorkspace() {
  const page = useBuilder((s) => activePage(s));
  const addEmail = useBuilder((s) => s.addEmail);
  const removeEmail = useBuilder((s) => s.removeEmail);
  const duplicateEmail = useBuilder((s) => s.duplicateEmail);
  const { emailId, selected, view, set } = useEmailUi();
  const [creating, setCreating] = useState(false);
  const emails = useMemo(() => page?.emails ?? [], [page?.emails]);
  const email = emails.find((e) => e.id === emailId) ?? emails[0] ?? null;
  const issues = useMemo(() => (email ? checkEmail(email, emailHtml(email).doc.length) : []), [email]);
  const errors = issues.filter((i) => i.level === "error").length;

  // The email shown is always one that exists
  useEffect(() => {
    if (email && email.id !== emailId) set({ emailId: email.id, selected: null });
  }, [email, emailId, set]);

  // Keys for the selected block; typing in a field is left alone
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (document.querySelector(".pb-modal, .pb-menu__list")) return;
      const ui = useEmailUi.getState();
      if (e.key === "Escape") ui.set({ selected: null });
      if (!email || !ui.selected) return;
      const b = email.blocks.find((x) => x.uid === ui.selected);
      if (!b || BLOCKS[b.type].locked) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        useBuilder.getState().editEmailBlocks(email.id, (bs) => bs.filter((x) => x.uid !== b.uid));
        ui.set({ selected: null });
        useBuilder.getState().showToast(`${BLOCKS[b.type].name} removed`, true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [email]);

  if (!page) return null;

  const start = (e: EmailDoc) => {
    addEmail(e);
    set({ emailId: e.id, selected: null, view: "desktop" });
    setCreating(false);
  };

  if (!email || creating) {
    return (
      <div className="pb-email pb-email--start">
        <NewEmail onDone={start} onCancel={email ? () => setCreating(false) : undefined} />
      </div>
    );
  }

  const groups = (["Top", "Content", "Close"] as const).map((g) => ({ g, types: BLOCK_ORDER.filter((t) => BLOCKS[t].group === g) }));
  const has = (t: EmailBlockType) => email.blocks.some((b) => b.type === t);

  return (
    <div className="pb-email">
      <aside className="pb-email__left" aria-label="Emails and blocks">
        <div className="pb-email__listhead">
          <h2>Emails in this project</h2>
          <button type="button" className="pb-btn pb-btn--sm" onClick={() => setCreating(true)}>
            <Icon name="plus" size={14} /> New email
          </button>
        </div>
        <ul className="pb-email__list">
          {emails.map((e) => (
            <li key={e.id} className={e.id === email.id ? "is-on" : ""}>
              <button type="button" className="pb-email__pick" aria-current={e.id === email.id} onClick={() => set({ emailId: e.id, selected: null })}>
                <b>{e.name || "Untitled email"}</b>
                <small>{e.subject || "No subject yet"}</small>
              </button>
              <span className="pb-email__itemtools">
                <button
                  type="button"
                  className="pb-mini"
                  aria-label={`Duplicate ${e.name}`}
                  title="Duplicate"
                  onClick={() => {
                    const c = duplicateEmail(e.id);
                    if (c) set({ emailId: c.id, selected: null });
                  }}
                >
                  <Icon name="copy" size={14} />
                </button>
                <button
                  type="button"
                  className="pb-mini"
                  aria-label={`Delete ${e.name}`}
                  title="Delete"
                  onClick={() => {
                    removeEmail(e.id);
                    set({ emailId: null, selected: null });
                    useBuilder.getState().showToast(`“${e.name}” deleted`, true);
                  }}
                >
                  <Icon name="trash" size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        <h2 className="pb-email__addhead">Add a block</h2>
        {groups.map(({ g, types }) => (
          <div key={g}>
            <p className="pb-blocks__cat">{g === "Top" ? "Top of the email" : g === "Close" ? "Closing" : "Sections"}</p>
            <ul className="pb-email__blocks">
              {types.map((t) => {
                const off = (BLOCKS[t].once || t === "hero" || t === "rule" || t === "closing") && has(t);
                return (
                  <li key={t}>
                    <button type="button" disabled={off} title={off ? "This email has one already" : BLOCKS[t].use} onClick={() => addBlock(email, t)}>
                      <b>{BLOCKS[t].name}</b>
                      <small>{BLOCKS[t].use}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </aside>
      <section className="pb-email__middle" aria-label="The email">
        <div className="pb-email__bar">
          <div className="pb-email__subject">
            <small>Subject</small>
            <b>{email.subject || "No subject yet"}</b>
          </div>
          <span className="pb-spacer" />
          <div className="pb-seg" role="group" aria-label="View">
            {(["desktop", "phone"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => set({ view: v, selected: v === "phone" ? null : selected })}>
                <Icon name={v} size={15} /> {v === "desktop" ? "Desktop" : "Phone"}
              </button>
            ))}
          </div>
          <button type="button" className={`pb-btn pb-email__review ${errors ? "is-err" : issues.length ? "is-warn" : "is-ok"}`} onClick={() => set({ selected: null })} title="Review is under Email settings">
            <Icon name="review" size={15} /> {errors ? `${errors} to fix` : issues.length ? `${issues.length} to check` : "Ready"}
          </button>
          <DownloadMenu email={email} />
        </div>
        <div className="pb-email__canvas" tabIndex={0} role="region" aria-label="Email preview" onMouseDown={(e) => e.target === e.currentTarget && set({ selected: null })}>
          {view === "phone" ? <p className="pb-hint pb-email__phonenote">How a phone shows it, 390 pixels wide. Switch to Desktop to edit.</p> : null}
          <EmailFrame email={email} selected={selected} phone={view === "phone"} onSelect={(uid) => set({ selected: uid })} />
        </div>
      </section>
      <EmailSettings email={email} />
    </div>
  );
}
