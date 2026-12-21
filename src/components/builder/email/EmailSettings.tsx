"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { BLOCKS, ICONS, bgOf, type Field } from "@/lib/email/blocks";
import { PREVIEW_MAX, SUBJECT_MAX, checkEmail, trackedHref, trackedList, tracks, type EmailIssue } from "@/lib/email/checks";
import { mergeFor, tagsIn } from "@/lib/email/merge";
import { useEmailUi } from "@/lib/email/ui";
import { saveImage } from "@/lib/images";
import { uid } from "@/lib/path";
import { AGENICS_PHOTOS, BRAND_GRAPHICS } from "@/lib/photos";
import { activePage, useBuilder } from "@/lib/store";
import { loadRules, useRules } from "@/lib/tracking";
import { emailInCampaign, missing } from "@/lib/campaign";
import { PieceTracking } from "../campaign/PieceTracking";
import type { EmailBg, EmailBlock, EmailDoc, EmailImage, EmailLink } from "@/lib/types";
import { Icon } from "../ui";

const BG_LABEL: Record<EmailBg, string> = { white: "White", gray: "Light gray", navy: "Navy" };

function Count({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return (
    <span className={`pb-count ${over ? "is-over" : ""}`} aria-live="polite">
      {value.length}/{max}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Pictures                                                            */
/* ------------------------------------------------------------------ */

function PicturePicker({ onPick, onClose }: { onPick: (img: EmailImage) => void; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const showToast = useBuilder((s) => s.showToast);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const all = [...AGENICS_PHOTOS.map((p) => ({ src: p.src, label: p.label, alt: p.alt })), ...BRAND_GRAPHICS.filter((g) => !("dark" in g && g.dark)).map((g) => ({ src: g.src, label: g.label, alt: g.alt }))];
  return (
    <div className="pb-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pb-dialog pb-dialog--wide" role="dialog" aria-modal="true" aria-labelledby="ep-title">
        <div className="pb-dialog__head">
          <h2 id="ep-title">Choose a picture</h2>
          <button type="button" className="pb-mini" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <p className="pb-dialog__sub">
          Pictures from the brand kit work everywhere. An upload goes out in the .zip; to paste the HTML, put the picture on agenics.com and use its web address instead.
        </p>
        <div className="pb-lib-head">
          <p className="pb-blocks__cat">Your computer</p>
          <button type="button" className="pb-btn pb-btn--sm" onClick={() => input.current?.click()}>
            <Icon name="plus" size={14} /> Upload
          </button>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/gif"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > 1_500_000) showToast("That picture is over 1.5 MB. Large pictures load slowly in inboxes; consider a smaller one.");
              const v = await saveImage(f, f.name);
              onPick({ id: v.id, alt: "", name: f.name });
            }}
          />
        </div>
        <div className="pb-lib-grid">
          {all.map((p) => (
            <button key={p.src} type="button" className="pb-lib-item" onClick={() => onPick({ src: p.src, alt: p.alt })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PictureField({ label, hint, value, onChange }: { label: string; hint?: string; value: EmailImage; onChange: (v: EmailImage, key?: string) => void }) {
  const [open, setOpen] = useState(false);
  const img = value ?? { alt: "" };
  const where = img.id && !img.src ? `Uploaded: ${img.name || "picture"}` : "";
  return (
    <fieldset className="pb-efield">
      <legend>{label}</legend>
      <label className="pb-field">
        Web address
        <input
          type="url"
          inputMode="url"
          placeholder="https://images.squarespace-cdn.com/…"
          value={img.src ?? ""}
          onChange={(e) => onChange({ ...img, src: e.target.value, id: e.target.value ? null : img.id }, "src")}
        />
      </label>
      {where ? <p className="pb-hint">{where}</p> : null}
      <div className="pb-efield__row">
        <button type="button" className="pb-btn pb-btn--sm" onClick={() => setOpen(true)}>
          <Icon name="image" size={14} /> Choose or upload
        </button>
        {img.src || img.id ? (
          <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" onClick={() => onChange({ alt: img.alt })}>
            Remove
          </button>
        ) : null}
      </div>
      {hint ? <p className="pb-hint">{hint}</p> : null}
      <label className="pb-field">
        Description for screen readers
        <input value={img.alt ?? ""} placeholder="What the picture shows" onChange={(e) => onChange({ ...img, alt: e.target.value }, "alt")} />
      </label>
      {open ? (
        <PicturePicker
          onClose={() => setOpen(false)}
          onPick={(v) => {
            onChange({ ...v, alt: v.alt || img.alt });
            setOpen(false);
          }}
        />
      ) : null}
    </fieldset>
  );
}

/* ------------------------------------------------------------------ */
/* One field                                                           */
/* ------------------------------------------------------------------ */

/** Under a button's address: what the link goes out as. Tracking is set once, in Campaign, so this is where it shows. */
function LinkNote({ email, block, link }: { email: EmailDoc; block: EmailBlock; link: EmailLink }) {
  const tax = useRules((s) => s.taxonomy);
  const campaign = useBuilder((s) => activePage(s)?.campaign);
  const pageTrack = useBuilder((s) => activePage(s)?.tracking);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  const url = link.url?.trim() ?? "";
  if (!url) return null;
  const openCampaign = () => useEmailUi.getState().set({ workspace: "campaign", selected: null });
  if (!tracks(url)) {
    return <p className="pb-linknote">{/^\{\{[^}]+\}\}$/.test(url) ? "The email tool fills this in for each person." : /^https:\/\//i.test(url) ? "Goes out as typed. Only links to agenics.com are tracked." : ""}</p>;
  }
  if (email.untracked) return <p className="pb-linknote">Goes out as typed. This email is left out of tracking.</p>;
  const sent = emailInCampaign({ campaign, tracking: pageTrack }, email);
  if (!sent.tracking) {
    return (
      <p className="pb-linknote is-todo">
        <i aria-hidden="true" /> Not tracked yet.{" "}
        <button type="button" className="pb-linkbtn" onClick={openCampaign}>
          Set the campaign
        </button>
      </p>
    );
  }
  const out = trackedHref(tax, sent, url, block, link.label);
  const gaps = missing(sent.tracking);
  return (
    <div className={`pb-linknote ${gaps.length ? "is-todo" : "is-on"}`}>
      <p>
        <i aria-hidden="true" /> <b>{gaps.length ? "Tracked, with a value missing." : "Tracked."}</b> Goes out as:
      </p>
      <code>{out}</code>
      <span className="pb-linknote__row">
        <button
          type="button"
          className="pb-linkbtn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(out);
              setCopied(true);
            } catch {
              useBuilder.getState().showToast("Couldn't copy. Select the link and copy it.");
            }
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <button type="button" className="pb-linkbtn" onClick={openCampaign}>
          {gaps.length ? "Finish the campaign" : "Change the campaign"}
        </button>
      </span>
      <span className="sr-only" role="status">
        {copied ? "Link copied" : ""}
      </span>
    </div>
  );
}

function FieldInput({ field, value, onChange, note }: { field: Field; value: unknown; onChange: (v: unknown, key?: string) => void; note?: (l: EmailLink) => ReactNode }) {
  switch (field.kind) {
    case "text":
    case "area": {
      const v = String(value ?? "");
      if (field.key === "icon") {
        return (
          <label className="pb-field">
            {field.label}
            <select value={v} onChange={(e) => onChange(e.target.value)}>
              <option value="">None</option>
              {ICONS.map((i) => (
                <option key={i.src} value={i.src}>
                  {i.label}
                </option>
              ))}
            </select>
          </label>
        );
      }
      const Tag = field.kind === "area" ? "textarea" : "input";
      return (
        <label className="pb-field">
          <span className="pb-field__label">
            {field.label}
            {field.max ? <Count value={v} max={field.max} /> : null}
          </span>
          <Tag value={v} rows={field.kind === "area" ? 3 : undefined} onChange={(e: { target: { value: string } }) => onChange(e.target.value, field.key)} />
          {field.hint ? <small className="pb-hint">{field.hint}</small> : null}
        </label>
      );
    }
    case "link": {
      const l = (value as EmailLink) ?? { label: "", url: "" };
      return (
        <fieldset className="pb-efield">
          <legend>{field.label}</legend>
          <label className="pb-field">
            Words
            <input value={l.label} placeholder={field.optional ? "Leave empty for no button" : ""} onChange={(e) => onChange({ ...l, label: e.target.value }, `${field.key}.label`)} />
          </label>
          <label className="pb-field">
            Goes to
            <input type="url" inputMode="url" value={l.url} placeholder="https://www.agenics.com/…" onChange={(e) => onChange({ ...l, url: e.target.value }, `${field.key}.url`)} />
          </label>
          {note?.(l)}
        </fieldset>
      );
    }
    case "image":
      return <PictureField label={field.label} hint={field.hint} value={value as EmailImage} onChange={(v, k) => onChange(v, k ? `${field.key}.${k}` : undefined)} />;
    case "lines": {
      const list = (Array.isArray(value) ? value : []) as string[];
      return (
        <label className="pb-field">
          {field.label}
          <textarea rows={Math.max(3, list.length + 1)} value={list.join("\n")} onChange={(e) => onChange(e.target.value.split("\n").slice(0, field.max), field.key)} />
          <small className="pb-hint">One per line, up to {field.max}.</small>
        </label>
      );
    }
    case "items": {
      const list = (Array.isArray(value) ? value : []) as Record<string, unknown>[];
      return (
        <fieldset className="pb-efield">
          <legend>{field.label}</legend>
          {list.map((it, i) => (
            <div key={i} className="pb-eitem">
              <div className="pb-eitem__head">
                <b>
                  {field.item[0].toUpperCase() + field.item.slice(1)} {i + 1}
                </b>
                <button
                  type="button"
                  className="pb-mini"
                  aria-label={`Remove ${field.item} ${i + 1}`}
                  disabled={list.length <= field.min}
                  onClick={() => onChange(list.filter((_, j) => j !== i))}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
              {field.fields.map((f) => (
                <FieldInput key={f.key} field={f} note={note} value={it[f.key]} onChange={(v, k) => onChange(list.map((x, j) => (j === i ? { ...x, [f.key]: v } : x)), k ? `${field.key}.${i}.${k}` : undefined)} />
              ))}
            </div>
          ))}
          {list.length < field.max ? (
            <button
              type="button"
              className="pb-btn pb-btn--sm"
              onClick={() => onChange([...list, Object.fromEntries(field.fields.map((f) => [f.key, ""]))])}
            >
              <Icon name="plus" size={14} /> Add a {field.item}
            </button>
          ) : null}
        </fieldset>
      );
    }
  }
}

/* ------------------------------------------------------------------ */
/* A selected block                                                    */
/* ------------------------------------------------------------------ */

function BlockSettings({ email, block }: { email: EmailDoc; block: EmailBlock }) {
  const edit = useBuilder((s) => s.editEmailBlocks);
  const setUi = useEmailUi((s) => s.set);
  const spec = BLOCKS[block.type];
  const i = email.blocks.findIndex((b) => b.uid === block.uid);
  const last = email.blocks.length - 1 - (email.blocks[email.blocks.length - 1]?.type === "footer" ? 1 : 0);
  const change = (key: string, v: unknown, joinKey?: string) =>
    edit(email.id, (bs) => bs.map((b) => (b.uid === block.uid ? { ...b, data: { ...b.data, [key]: v } } : b)), joinKey ? `${block.uid}:${joinKey}` : undefined);
  const move = (dir: -1 | 1) =>
    edit(email.id, (bs) => {
      const next = [...bs];
      const [b] = next.splice(i, 1);
      next.splice(i + dir, 0, b);
      return next;
    });

  return (
    <div className="pb-email__settings" aria-label={`${spec.name} settings`}>
      <div className="pb-email__sethead">
        <h2>{spec.name}</h2>
        <button type="button" className="pb-mini" aria-label="Done" title="Done (Esc)" onClick={() => setUi({ selected: null })}>
          <Icon name="close" />
        </button>
      </div>
      <p className="pb-hint">{spec.use}.</p>
      {!spec.locked ? (
        <div className="pb-efield__row">
          <button type="button" className="pb-btn pb-btn--sm" aria-label="Move up" disabled={i <= 0} onClick={() => move(-1)}>
            <Icon name="up" size={14} />
          </button>
          <button type="button" className="pb-btn pb-btn--sm" aria-label="Move down" disabled={i >= last} onClick={() => move(1)}>
            <Icon name="down" size={14} />
          </button>
          <button
            type="button"
            className="pb-btn pb-btn--sm"
            disabled={!!spec.once}
            title={spec.once ? "An email has one of these" : "Duplicate"}
            onClick={() => {
              const copy = { ...structuredClone(block), uid: uid() };
              edit(email.id, (bs) => {
                const next = [...bs];
                next.splice(i + 1, 0, copy);
                return next;
              });
              setUi({ selected: copy.uid });
            }}
          >
            <Icon name="copy" size={14} /> Duplicate
          </button>
          <button
            type="button"
            className="pb-btn pb-btn--sm pb-btn--danger"
            onClick={() => {
              edit(email.id, (bs) => bs.filter((b) => b.uid !== block.uid));
              setUi({ selected: null });
              useBuilder.getState().showToast(`${spec.name} removed`, true);
            }}
          >
            <Icon name="trash" size={14} /> Remove
          </button>
        </div>
      ) : (
        <p className="pb-hint">Every email keeps the footer. Your email tool adds the unsubscribe link and mailing address when it sends.</p>
      )}
      {spec.bgs ? (
        <div className="pb-field">
          Background
          <div className="pb-seg" role="group" aria-label="Background">
            {spec.bgs.map((bg) => (
              <button key={bg} type="button" aria-pressed={bgOf(block) === bg} onClick={() => edit(email.id, (bs) => bs.map((b) => (b.uid === block.uid ? { ...b, bg } : b)))}>
                {BG_LABEL[bg]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {spec.fields.map((f) => (
        <FieldInput key={f.key} field={f} note={(l) => <LinkNote email={email} block={block} link={l} />} value={(block.data as Record<string, unknown>)[f.key]} onChange={(v, k) => change(f.key, v, k)} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The email itself                                                    */
/* ------------------------------------------------------------------ */

function TrackingSettings({ email }: { email: EmailDoc }) {
  const update = useBuilder((s) => s.updateEmail);
  const tax = useRules((s) => s.taxonomy);
  const campaign = useBuilder((s) => activePage(s)?.campaign);
  const pageTrack = useBuilder((s) => activePage(s)?.tracking);
  useEffect(() => {
    void loadRules();
  }, []);
  const sent = useMemo(() => emailInCampaign({ campaign, tracking: pageTrack }, email), [campaign, pageTrack, email]);
  const list = useMemo(() => trackedList(tax, sent), [tax, sent]);
  const problems = [...new Set(list.flatMap((l) => l.problems))];
  return (
    <section className="pb-email__section" aria-labelledby="et-title">
      <h3 id="et-title">Link tracking</h3>
      <p className="pb-hint">Buttons that go to agenics.com carry UTM codes, built by the same rules as the Agenics UTM Builder. Each button&apos;s place and action come from where it sits and what it says.</p>
      <PieceTracking
        own={email.tracking}
        off={email.untracked}
        noun="email"
        startLabel="Track this email&apos;s buttons"
        stopLabel="Turn tracking off"
        onChange={(patch, key) => update(email.id, patch, key)}
      />
      {sent.tracking ? (
        <p className="pb-hint">
          {list.length === 1 ? "1 button carries the tags." : `${list.length} buttons carry the tags.`}
          {problems.length ? ` To log them in the UTM tool: ${problems.join("; ")}.` : ""}
        </p>
      ) : null}
      {list.length ? (
        <ul className="pb-email__links">
          {list.map((l, i) => (
            <li key={i}>
              <b>{l.label || "Button"}</b>
              <code>{l.url}</code>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function ReviewList({ issues }: { issues: EmailIssue[] }) {
  const setUi = useEmailUi((s) => s.set);
  if (!issues.length) return <p className="pb-hint pb-email__ok">Ready to send. Nothing left to fix.</p>;
  return (
    <ul className="pb-email__issues">
      {issues.map((x, i) => (
        <li key={i} className={x.level === "error" ? "is-err" : "is-warn"}>
          {x.uid ? (
            <button type="button" onClick={() => setUi({ selected: x.uid ?? null })}>
              {x.message}
            </button>
          ) : (
            <span>{x.message}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The project's merge tags: what each {{Tag}} is sent as. One list for every email in the project. */
function MergeSettings() {
  const page = useBuilder((s) => activePage(s));
  const updatePage = useBuilder((s) => s.updatePage);
  const tags = useMemo(() => tagsIn(page?.emails ?? []), [page?.emails]);
  if (!tags.length) return null;
  const map = mergeFor(page?.mergeTags);
  return (
    <section className="pb-email__section" aria-labelledby="em-title">
      <h3 id="em-title">Merge tags</h3>
      <p className="pb-hint">
        Type each tag the way your email tool writes it. In Zoho, copy it from the Personalize menu. First name and state are filled in for Agenics&apos; Zoho account. Downloads swap them in for every email in this project. Leave one empty and it goes out as written.
      </p>
      {tags.map((tag) => (
        <label className="pb-field" key={tag}>
          <span className="pb-field__label">{`{{${tag}}}`} is sent as</span>
          <input value={map[tag] ?? ""} spellCheck={false} autoComplete="off" onChange={(e) => updatePage({ mergeTags: { ...map, [tag]: e.target.value } })} />
        </label>
      ))}
    </section>
  );
}

function EmailDetails({ email }: { email: EmailDoc }) {
  const update = useBuilder((s) => s.updateEmail);
  const stored = useBuilder((s) => activePage(s)?.mergeTags);
  const merge = useMemo(() => mergeFor(stored), [stored]);
  const campaign = useBuilder((s) => activePage(s)?.campaign);
  const pageTrack = useBuilder((s) => activePage(s)?.tracking);
  const issues = useMemo(() => checkEmail(emailInCampaign({ campaign, tracking: pageTrack }, email), 0, merge), [email, merge, campaign, pageTrack]);
  return (
    <div className="pb-email__settings" aria-label="Email settings">
      <div className="pb-email__sethead">
        <h2>Email settings</h2>
      </div>
      <label className="pb-field">
        Email name
        <input value={email.name} onChange={(e) => update(email.id, { name: e.target.value }, "name")} />
        <small className="pb-hint">Only your team sees this.</small>
      </label>
      <label className="pb-field">
        <span className="pb-field__label">Team note</span>
        <textarea rows={3} value={email.note ?? ""} onChange={(e) => update(email.id, { note: e.target.value }, "note")} />
        <small className="pb-hint">What&apos;s still to do, or who it goes to. Never sent.</small>
      </label>
      <label className="pb-field">
        <span className="pb-field__label">
          Subject line
          <Count value={email.subject} max={SUBJECT_MAX} />
        </span>
        <input value={email.subject} onChange={(e) => update(email.id, { subject: e.target.value }, "subject")} />
      </label>
      <label className="pb-field">
        <span className="pb-field__label">
          Preview text
          <Count value={email.preview} max={PREVIEW_MAX} />
        </span>
        <textarea rows={2} value={email.preview} onChange={(e) => update(email.id, { preview: e.target.value }, "preview")} />
        <small className="pb-hint">Inboxes show it next to the subject. It doesn&apos;t show in the email itself.</small>
      </label>
      <TrackingSettings email={email} />
      <MergeSettings />
      <section className="pb-email__section" aria-labelledby="er-title">
        <h3 id="er-title">Review</h3>
        <ReviewList issues={issues} />
      </section>
    </div>
  );
}

export function EmailSettings({ email }: { email: EmailDoc }) {
  const selected = useEmailUi((s) => s.selected);
  const block = email.blocks.find((b) => b.uid === selected);
  return <aside className="pb-email__right">{block ? <BlockSettings key={block.uid} email={email} block={block} /> : <EmailDetails email={email} />}</aside>;
}
