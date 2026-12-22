"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cloudName, useCloud } from "@/lib/cloud";
import { addComment, ago, anchorFor, anchorLabel, isHere, loadComments, loadCounts, replyTo, setResolved, useComments, type Thread } from "@/lib/comments";
import { useEmailUi, type Workspace } from "@/lib/email/ui";
import { initials, toneFor } from "@/lib/presence";
import { activePage, useBuilder } from "@/lib/store";
import { Icon } from "./ui";
import { useWhere } from "./useWhere";

const cloudOn = (s: string) => ["syncing", "saved", "error", "offline"].includes(s);
const EMPTY: Thread[] = [];

function Bubble() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 4.5h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9l-4 3v-3H3.5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

/** In the bar: opens the comments, with the number still open in this project. */
export function CommentsButton() {
  const pid = useBuilder((s) => s.activeId);
  const status = useCloud((s) => s.status);
  const n = useComments((s) => (pid ? s.counts[pid] ?? 0 : 0));
  const open = useComments((s) => s.open);
  useEffect(() => {
    if (pid && cloudOn(status)) void loadComments(pid);
  }, [pid, status]);
  if (!pid || !cloudOn(status)) return null;
  return (
    <button type="button" data-tour="comments" className={`pb-topicon pb-cbtn ${open ? "is-on" : ""}`} aria-label={n ? `Comments, ${n} open` : "Comments"} aria-expanded={open} title="Comments (C)" onClick={() => useComments.setState({ open: !open })}>
      <Bubble />
      {n ? <span className="pb-cbtn__n">{n}</span> : null}
    </button>
  );
}

/** Open comments on one email, one-pager or graphic, shown in its row. */
export function PieceNotes({ part, piece }: { part: Workspace; piece: string }) {
  const pid = useBuilder((s) => s.activeId);
  const n = useComments((s) => (pid ? (s.threads[pid] ?? EMPTY).filter((t) => !t.resolved && t.anchor.part === part && t.anchor.piece === piece).length : 0));
  if (!n) return null;
  return (
    <span className="pb-piecenotes" title={`${n} open ${n === 1 ? "comment" : "comments"}`}>
      <Bubble />
      {n}
      <span className="sr-only"> open {n === 1 ? "comment" : "comments"}</span>
    </span>
  );
}

/** Open comments per block in this piece: block id to how many. Stable while nothing changes. */
export function useNoted(part: Workspace, piece: string | null): Record<string, number> {
  const pid = useBuilder((s) => s.activeId);
  const key = useComments((s) => {
    const n: Record<string, number> = {};
    for (const t of pid ? s.threads[pid] ?? EMPTY : EMPTY) if (!t.resolved && t.anchor.block && t.anchor.part === part && (t.anchor.piece ?? null) === piece) n[t.anchor.block] = (n[t.anchor.block] ?? 0) + 1;
    return JSON.stringify(n);
  });
  return useMemo(() => JSON.parse(key) as Record<string, number>, [key]);
}

/** On a project's card on Home. */
export function CardNotes({ pid }: { pid: string }) {
  const n = useComments((s) => s.counts[pid] ?? 0);
  if (!n) return null;
  return (
    <span className="pb-chip pb-chip--notes">
      {n} open {n === 1 ? "comment" : "comments"}
    </span>
  );
}

/** Home asks once for every project's open count. */
export function useHomeCounts() {
  const status = useCloud((s) => s.status);
  useEffect(() => {
    if (cloudOn(status)) void loadCounts();
  }, [status]);
}

/** Whether clients can see this project. The team flips it; the review view lists only what is on. */
function ReviewSwitch() {
  const page = useBuilder((s) => activePage(s));
  const update = useBuilder((s) => s.updatePage);
  const showToast = useBuilder((s) => s.showToast);
  if (!page) return null;
  const on = !!page.review?.on;
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/review?p=${page.id}`;
  return (
    <div className={`pb-clientreview ${on ? "is-on" : ""}`}>
      <div className="pb-clientreview__row">
        <span id="pb-review-label">
          <b>{on ? "Up for client review" : "Client review is off"}</b>
          <small>{on ? "Anyone with the view-only passcode can read this project and comment. They can't change it." : "Only the team can see this project."}</small>
        </span>
        <button type="button" role="switch" aria-checked={on} aria-labelledby="pb-review-label" className={`pb-switch ${on ? "is-on" : ""}`} onClick={() => update({ review: { on: !on, at: Date.now(), by: cloudName() } })}>
          <i />
        </button>
      </div>
      {on ? (
        <button
          type="button"
          className="pb-linkbtn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              showToast("Copied the review link. Send it with the view-only passcode.");
            } catch {
              showToast(link);
            }
          }}
        >
          Copy the review link
        </button>
      ) : null}
    </div>
  );
}

function Who({ name, role }: { name: string; role: "team" | "client" }) {
  return (
    <span className={`pb-face pb-face--sm ${role === "client" ? "is-client" : ""}`} style={{ background: toneFor(name) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function ThreadCard({ t, pid, here }: { t: Thread; pid: string; here: boolean }) {
  const page = useBuilder((s) => activePage(s));
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const { label, gone } = anchorLabel(page ?? undefined, t.anchor);
  const go = () => {
    useBuilder.getState().setPreview(false);
    const a = t.anchor;
    useEmailUi.getState().set({ workspace: a.part, ...(a.part === "email" && a.piece ? { emailId: a.piece } : {}), ...(a.part === "sheets" && a.piece ? { sheetId: a.piece } : {}), ...(a.part === "social" && a.piece ? { graphicId: a.piece } : {}), selected: a.part === "page" ? null : a.block });
    if (a.part === "page") {
      useBuilder.getState().select(a.block);
      if (a.block) requestAnimationFrame(() => document.getElementById(`mod-${a.block}`)?.scrollIntoView({ block: "center" }));
    }
  };
  const send = async () => {
    if (!reply.trim() || busy) return;
    setBusy(true);
    if (await replyTo(pid, t.id, reply)) {
      setReply("");
      setWriting(false);
    }
    setBusy(false);
  };
  const flip = async () => {
    setBusy(true);
    await setResolved(pid, t.id, !t.resolved);
    setBusy(false);
  };
  return (
    <li className={`pb-thread ${t.resolved ? "is-done" : ""} ${here ? "is-here" : ""}`}>
      <button type="button" className="pb-thread__on" onClick={go} disabled={gone} title={gone ? "This was removed since the comment was made" : "Go to it"}>
        {label}
        {gone ? " (removed)" : ""}
      </button>
      <ol className="pb-thread__msgs">
        {t.messages.map((m) => (
          <li key={m.id}>
            <Who name={m.name} role={m.role} />
            <div>
              <p className="pb-thread__by">
                <b>{m.name}</b>
                {m.role === "client" ? <span className="pb-thread__client">Client</span> : null}
                <time dateTime={new Date(m.at).toISOString()} title={new Date(m.at).toLocaleString()}>
                  {ago(m.at)}
                </time>
              </p>
              <p className="pb-thread__text">{m.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {t.resolved ? (
        <p className="pb-thread__done">
          <Icon name="check" size={14} /> Resolved by {t.resolved.by}, {ago(t.resolved.at)}
          <button type="button" className="pb-linkbtn" disabled={busy} onClick={flip}>
            Reopen
          </button>
        </p>
      ) : writing ? (
        <div className="pb-thread__reply">
          <textarea
            aria-label={`Reply to ${t.messages[0]?.name ?? "this comment"}`}
            rows={2}
            autoFocus
            value={reply}
            placeholder="Reply…"
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
              if (e.key === "Escape") {
                e.stopPropagation();
                setWriting(false);
              }
            }}
          />
          <div className="pb-thread__acts">
            <button type="button" className="pb-btn pb-btn--sm pb-btn--primary" disabled={!reply.trim() || busy} onClick={send}>
              Reply
            </button>
            <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" onClick={() => setWriting(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="pb-thread__acts">
          <button type="button" className="pb-btn pb-btn--sm" onClick={() => setWriting(true)}>
            Reply
          </button>
          <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" disabled={busy} onClick={flip}>
            <Icon name="check" size={14} /> Resolve
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * Comments, beside the work. A comment is about what is in hand when it is written: the
 * block selected, else the email, one-pager or graphic open, else the part of the project.
 * The work stays usable while this is open.
 */
export function CommentsDrawer() {
  const open = useComments((s) => s.open);
  const error = useComments((s) => s.error);
  const page = useBuilder((s) => activePage(s));
  const { pid, part, piece, block } = useWhere();
  const threads = useComments((s) => (pid ? s.threads[pid] : undefined));
  const [show, setShow] = useState<"open" | "done">("open");
  const [scope, setScope] = useState<"here" | "all">("all");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    if (pid) void loadComments(pid);
    const t = setInterval(() => pid && void loadComments(pid), 30_000);
    requestAnimationFrame(() => box.current?.focus());
    return () => clearInterval(t);
  }, [open, pid]);

  if (!open || !page || !pid) return null;
  const anchor = anchorFor(page, part, piece, block);
  const all = threads ?? [];
  const openN = all.filter((t) => !t.resolved).length;
  const doneN = all.length - openN;
  const hereN = all.filter((t) => !t.resolved && isHere(t, part, piece, null)).length;
  const list = all
    .filter((t) => (show === "open" ? !t.resolved : !!t.resolved))
    .filter((t) => scope === "all" || isHere(t, part, piece, null))
    .sort((a, b) => Number(isHere(b, part, piece, block)) - Number(isHere(a, part, piece, block)) || b.at - a.at);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await addComment(pid, anchor, text)) {
      setText("");
      setShow("open");
    }
    setBusy(false);
  };

  return (
    <aside className="pb-comments" aria-label="Comments" onKeyDown={(e) => e.key === "Escape" && useComments.setState({ open: false })}>
      <header className="pb-comments__head">
        <h2>Comments</h2>
        <button type="button" className="pb-topicon pb-topicon--light" aria-label="Close comments" onClick={() => useComments.setState({ open: false })}>
          <Icon name="close" size={16} />
        </button>
      </header>

      <ReviewSwitch />

      <div className="pb-comments__new">
        <label htmlFor="pb-comment-new">
          Comment on <b>{anchor.label}</b>
        </label>
        <textarea
          id="pb-comment-new"
          ref={box}
          rows={3}
          value={text}
          placeholder={block ? "What should change in this block?" : "What should change here?"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
          }}
        />
        <div className="pb-thread__acts">
          <button type="button" className="pb-btn pb-btn--sm pb-btn--primary" disabled={!text.trim() || busy} onClick={send}>
            Comment
          </button>
          <span className="pb-hint">{block ? "Pinned to the selected block." : "Select a block first to pin it there."} ⌘Enter sends.</span>
        </div>
        {error ? (
          <p className="pb-warn" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="pb-comments__filters">
        <div className="pb-seg" role="group" aria-label="Which comments">
          <button type="button" aria-pressed={show === "open"} onClick={() => setShow("open")}>
            Open <span>{openN}</span>
          </button>
          <button type="button" aria-pressed={show === "done"} onClick={() => setShow("done")}>
            Resolved <span>{doneN}</span>
          </button>
        </div>
        <label className="pb-comments__scope">
          <input type="checkbox" checked={scope === "here"} onChange={(e) => setScope(e.target.checked ? "here" : "all")} /> Only here ({hereN})
        </label>
      </div>

      <ul className="pb-comments__list" aria-live="polite">
        {threads === undefined ? (
          <li className="pb-comments__skel" aria-label="Loading comments">
            <i />
            <i />
            <i />
          </li>
        ) : list.length ? (
          list.map((t) => <ThreadCard key={t.id} t={t} pid={pid} here={isHere(t, part, piece, block)} />)
        ) : (
          <li className="pb-comments__none">
            {show === "open" ? (scope === "here" && openN ? `Nothing open here. ${openN} elsewhere in the project.` : "No open comments. Select a block, press C, and say what should change.") : "Nothing resolved yet."}
          </li>
        )}
      </ul>
    </aside>
  );
}
