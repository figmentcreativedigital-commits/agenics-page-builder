"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BLOCKS, BLOCK_ORDER, newBlock } from "@/lib/email/blocks";
import { PREVIEW_MAX, SUBJECT_MAX, checkEmail } from "@/lib/email/checks";
import { EMPTY_BRIEF, briefProblems, briefReady, emailFromBrief, type Brief } from "@/lib/email/brief";
import { mergeFor } from "@/lib/email/merge";
import { emailInCampaign } from "@/lib/campaign";
import { copyEmailHtml, downloadEmailHtml, downloadEmailZip, emailHtml } from "@/lib/email/export";
import { emailFrom } from "@/lib/email/templates";
import { useEmailUi } from "@/lib/email/ui";
import { activePage, useBuilder } from "@/lib/store";
import type { EmailBlockType, EmailDoc } from "@/lib/types";
import { Icon } from "../ui";
import { PieceNotes } from "../Comments";
import { AlsoHere, PieceFaces } from "../Presence";
import { EmailFrame } from "./EmailFrame";
import { EmailTemplates } from "./EmailThumb";
import { EmailSettings } from "./EmailSettings";

/** Pick a starting layout for a new email. */
function BriefForm({ onDone, onBack }: { onDone: (e: EmailDoc) => void; onBack: () => void }) {
  const [b, setB] = useState<Brief>(EMPTY_BRIEF);
  const set = (k: keyof Brief) => (e: { target: { value: string } }) => setB((cur) => ({ ...cur, [k]: e.target.value }));
  const problems = briefProblems(b);
  const text = (k: keyof Brief, label: string, opts: { placeholder?: string; max?: number; hint?: string; type?: string } = {}) => (
    <label className="pb-field">
      <span className="pb-field__label">
        {label}
        {opts.max ? <span className={`pb-count ${b[k].length > opts.max ? "is-over" : ""}`}>{`${b[k].length}/${opts.max}`}</span> : null}
      </span>
      <input type={opts.type ?? "text"} value={b[k]} placeholder={opts.placeholder} onChange={set(k)} />
      {opts.hint ? <small className="pb-hint">{opts.hint}</small> : null}
    </label>
  );
  const area = (k: keyof Brief, label: string, hint?: string) => (
    <label className="pb-field">
      <span className="pb-field__label">{label}</span>
      <textarea rows={2} value={b[k]} onChange={set(k)} />
      {hint ? <small className="pb-hint">{hint}</small> : null}
    </label>
  );
  return (
    <div className="pb-email__start pb-brief">
      <h2>Start from a brief</h2>
      <p className="pb-hint">Answer these and the builder makes the email: subject, preview text, photo, headline and buttons filled in, in Agenics&apos; article layout. You can change anything after.</p>
      <div className="pb-brief__grid">
        <fieldset>
          <legend>Setup</legend>
          {text("name", "Campaign name", { placeholder: "e.g. HSPA 2026 pre-show" })}
          {text("audience", "Audience", { placeholder: "e.g. Sterile processing contacts" })}
          {text("sendDate", "Send date (optional)", { type: "date" })}
        </fieldset>
        <fieldset>
          <legend>The one thing</legend>
          {area("action", "What should the reader do", "If this is vague, the email will be too.")}
          {area("why", "Why would they care (optional)")}
        </fieldset>
        <fieldset>
          <legend>Words</legend>
          {text("subject", "Subject line", { max: SUBJECT_MAX })}
          {text("preview", "Preview text", { max: PREVIEW_MAX, hint: "Adds to the subject. Never repeats it." })}
          {text("headline", "Headline", { max: 70 })}
          {area("lead", "Line under the headline (optional)")}
        </fieldset>
        <fieldset>
          <legend>Button and photo</legend>
          {text("cta", "Button words", { placeholder: "e.g. Read the article →" })}
          {text("ctaUrl", "Button link", { placeholder: "https://www.agenics.com/…" })}
          {text("heroUrl", "Photo address (optional)", { placeholder: "https://…", hint: "Or add the photo in the editor." })}
          {text("heroAlt", "What the photo shows")}
          {area("notes", "Must say, must not say (optional)", "Kept in the team note. Never sent.")}
        </fieldset>
      </div>
      {problems.length ? (
        <ul className="pb-email__issues" aria-label="Before you make the email">
          {problems.map((p) => (
            <li key={p} className="is-warn">
              {p}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="pb-brief__go">
        <button type="button" className="pb-btn pb-btn--primary" disabled={!briefReady(b)} onClick={() => onDone(emailFromBrief(b))}>
          Make the email
        </button>
        <button type="button" className="pb-btn pb-btn--ghost" onClick={onBack}>
          Back to templates
        </button>
      </div>
    </div>
  );
}

function NewEmail({ onDone, onCancel }: { onDone: (e: EmailDoc) => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [brief, setBrief] = useState(false);
  if (brief) return <BriefForm onDone={onDone} onBack={() => setBrief(false)} />;
  return (
    <div className="pb-email__start">
      <h2>{onCancel ? "New email" : "Choose an email template"}</h2>
      <p className="pb-hint">Each template follows Agenics&apos; email design. Pick one, then change any part: words, pictures, buttons and sections.</p>
      <div className="pb-brief__offer">
        <span>
          <b>Know what the email has to say?</b> Answer a short brief and the builder fills in the subject, headline, photo and buttons.
        </span>
        <button type="button" className="pb-btn" onClick={() => setBrief(true)}>
          Start from a brief
        </button>
      </div>
      <label className="pb-field">
        Email name
        <input value={name} placeholder="e.g. June waterline testing" onChange={(e) => setName(e.target.value)} />
      </label>
      <EmailTemplates onPick={(id) => onDone(emailFrom(id, name))} />
      {onCancel ? (
        <button type="button" className="pb-btn pb-btn--ghost" onClick={onCancel}>
          Cancel
        </button>
      ) : null}
    </div>
  );
}

function DownloadMenu({ email, merge }: { email: EmailDoc; merge?: Record<string, string> }) {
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
          <button type="button" role="menuitem" onClick={run(() => copyEmailHtml(email, merge), "Email HTML copied. Paste it into your email tool's HTML or code block.")}>
            Copy HTML for pasting
            <small>For an email tool&apos;s HTML or code block</small>
          </button>
          <button type="button" role="menuitem" onClick={run(() => downloadEmailHtml(email, merge))}>
            Email file (.html)
            <small>The whole email, to import or send to someone</small>
          </button>
          <button type="button" role="menuitem" onClick={run(() => downloadEmailZip(email, merge))}>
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
const LIST_KEY = "agenics-page-builder:email-list";
/** Up to this many emails, the list starts open. */
const LIST_OPEN_UP_TO = 8;

export function EmailWorkspace() {
  const page = useBuilder((s) => activePage(s));
  const stored = page?.mergeTags;
  const merge = useMemo(() => mergeFor(stored), [stored]);
  const addEmail = useBuilder((s) => s.addEmail);
  const removeEmail = useBuilder((s) => s.removeEmail);
  const duplicateEmail = useBuilder((s) => s.duplicateEmail);
  const { emailId, selected, view, set } = useEmailUi();
  const [creating, setCreating] = useState(false);
  // The list of emails folds away. A long list starts folded, so the blocks are in reach; the choice is remembered.
  const [fold, setFold] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem(LIST_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once, after the page is in the browser
      if (v) setFold(v === "closed");
    } catch {
      /* private window: the default stands */
    }
  }, []);
  const emails = useMemo(() => page?.emails ?? [], [page?.emails]);
  const email = emails.find((e) => e.id === emailId) ?? emails[0] ?? null;
  // As it is sent: tracked by the project's campaign unless the email says otherwise
  const campaign = page?.campaign;
  const pageTrack = page?.tracking;
  const sent = useMemo(() => (email ? emailInCampaign({ campaign, tracking: pageTrack }, email) : null), [email, campaign, pageTrack]);
  const issues = useMemo(() => (sent ? checkEmail(sent, emailHtml(sent, merge).doc.length, merge) : []), [sent, merge]);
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

  const listOpen = fold === null ? emails.length <= LIST_OPEN_UP_TO : !fold;
  const foldList = (open: boolean) => {
    setFold(!open);
    try {
      localStorage.setItem(LIST_KEY, open ? "open" : "closed");
    } catch {
      /* private window: for this visit only */
    }
  };
  const at = emails.findIndex((e) => e.id === email.id);
  const groups = (["Top", "Content", "Close"] as const).map((g) => ({ g, types: BLOCK_ORDER.filter((t) => BLOCKS[t].group === g) }));
  const has = (t: EmailBlockType) => email.blocks.some((b) => b.type === t);

  return (
    <div className="pb-email">
      <aside className="pb-email__left" aria-label="Emails and blocks">
        <div className="pb-email__listhead">
          <h2>
            <button type="button" className="pb-email__fold" aria-expanded={listOpen} aria-controls="pb-email-list" onClick={() => foldList(!listOpen)}>
              <Icon name="chevronDown" size={14} /> Emails <span>{emails.length}</span>
            </button>
          </h2>
          <button type="button" className="pb-btn pb-btn--sm" onClick={() => setCreating(true)}>
            <Icon name="plus" size={14} /> New email
          </button>
        </div>
        {/* Folded: the one email being worked on, with a step to its neighbors */}
        {!listOpen ? (
          <div className="pb-email__now">
            <button type="button" className="pb-mini" aria-label="Previous email" title="Previous email" disabled={at <= 0} onClick={() => set({ emailId: emails[at - 1].id, selected: null })}>
              <Icon name="up" size={14} />
            </button>
            <button type="button" className="pb-email__nowname" title="Show all emails" onClick={() => foldList(true)}>
              <b>{email.name || "Untitled email"}</b>
              <small>
                {at + 1} of {emails.length}
              </small>
            </button>
            <button type="button" className="pb-mini" aria-label="Next email" title="Next email" disabled={at >= emails.length - 1} onClick={() => set({ emailId: emails[at + 1].id, selected: null })}>
              <Icon name="down" size={14} />
            </button>
          </div>
        ) : null}
        <ul className="pb-email__list" id="pb-email-list" hidden={!listOpen}>
          {emails.map((e) => (
            <li key={e.id} className={e.id === email.id ? "is-on" : ""}>
              <button type="button" className="pb-email__pick" aria-current={e.id === email.id} onClick={() => set({ emailId: e.id, selected: null })}>
                <b>{e.name || "Untitled email"}</b>
                <small>{e.subject || "No subject yet"}</small>
                <PieceNotes part="email" piece={e.id} />
              <PieceFaces part="email" piece={e.id} />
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
          <DownloadMenu email={sent ?? email} merge={merge} />
        </div>
        <AlsoHere part="email" piece={email.id} />
        <div className="pb-email__canvas" tabIndex={0} role="region" aria-label="Email preview" onMouseDown={(e) => e.target === e.currentTarget && set({ selected: null })}>
          {view === "phone" ? <p className="pb-hint pb-email__phonenote">How a phone shows it, 390 pixels wide. Switch to Desktop to edit.</p> : null}
          <EmailFrame email={sent ?? email} selected={selected} phone={view === "phone"} onSelect={(uid) => set({ selected: uid })} />
        </div>
      </section>
      <EmailSettings email={email} />
    </div>
  );
}
