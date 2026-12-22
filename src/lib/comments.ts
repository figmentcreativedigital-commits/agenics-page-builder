"use client";

import { create } from "zustand";
import { cloudName, useCloud } from "./cloud";
import type { Workspace } from "./email/ui";
import type { PageDoc } from "./types";

/*
  Comments on a project, kept on the server apart from the project (api/comments). This is
  the browser's copy of them: fetched when a project opens, when a teammate's note says they
  have just commented, and after every comment made here.
*/

export interface Anchor {
  part: Workspace;
  piece: string | null;
  block: string | null;
  label: string;
}
export interface Message {
  id: string;
  name: string;
  role: "team" | "client";
  text: string;
  at: number;
}
export interface Thread {
  id: string;
  anchor: Anchor;
  at: number;
  resolved: { by: string; at: number } | null;
  messages: Message[];
}

interface State {
  /** Threads by project. Undefined until fetched. */
  threads: Record<string, Thread[] | undefined>;
  /** Open threads per project, for Home. */
  counts: Record<string, number>;
  /** The drawer: closed, or open on everything or on what is in hand. */
  open: boolean;
  error: string;
}
export const useComments = create<State>(() => ({ threads: {}, counts: {}, open: false, error: "" }));

const cloudOn = () => ["syncing", "saved", "error", "offline"].includes(useCloud.getState().status);
/** Who is commenting and whether comments are reachable. The Studio answers from cloud save; the review view sets its own. */
let cfg: { enabled: () => boolean; name: () => string } = { enabled: cloudOn, name: cloudName };
export const configureComments = (c: Partial<typeof cfg>) => {
  cfg = { ...cfg, ...c };
};
const on = () => cfg.enabled();
const loadedAt = new Map<string, number>();
let lastWrite = 0;
/** When this browser last commented: teammates' tabs fetch when they see it move. */
export const lastComment = () => lastWrite;

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Comments could not be reached.");
  return body as T;
}

const inflight = new Map<string, Promise<void>>();
export function loadComments(pid: string): Promise<void> {
  if (!on()) return Promise.resolve();
  const going = inflight.get(pid);
  if (going) return going;
  const p = (async () => {
    try {
      const { threads, now } = await call<{ threads: Thread[]; now: number }>(`/api/comments?pid=${encodeURIComponent(pid)}`);
      loadedAt.set(pid, now);
      useComments.setState((s) => ({ threads: { ...s.threads, [pid]: threads }, counts: { ...s.counts, [pid]: threads.filter((t) => !t.resolved).length }, error: "" }));
    } catch (e) {
      useComments.setState({ error: e instanceof Error ? e.message : "Comments could not be reached." });
    } finally {
      inflight.delete(pid);
    }
  })();
  inflight.set(pid, p);
  return p;
}

export async function loadCounts(): Promise<void> {
  if (!on()) return;
  try {
    const { counts } = await call<{ counts: Record<string, number> }>("/api/comments");
    useComments.setState({ counts });
  } catch {
    /* Home shows no counts until the next try */
  }
}

async function post(pid: string, body: Record<string, unknown>): Promise<boolean> {
  try {
    await call("/api/comments", { method: "POST", body: JSON.stringify({ pid, name: cfg.name(), ...body }) });
    lastWrite = Date.now();
    await loadComments(pid);
    return true;
  } catch (e) {
    useComments.setState({ error: e instanceof Error ? e.message : "That didn't save. Try again." });
    return false;
  }
}

export const addComment = (pid: string, anchor: Anchor, text: string) => post(pid, { anchor, text });
export const replyTo = (pid: string, tid: string, text: string) => post(pid, { tid, text });
export const setResolved = (pid: string, tid: string, resolved: boolean) => post(pid, { tid, action: resolved ? "resolve" : "reopen" });

/* ------------------------------------------------------------------ */
/* What a comment is about                                             */
/* ------------------------------------------------------------------ */

const PART_NAME: Record<string, string> = { page: "the page", email: "Email", sheets: "One-pagers", social: "Social", tracker: "the tracker", campaign: "the campaign", hub: "the rep hub" };
const words = (type: string) => type.replace(/[-_]/g, " ");

/** Where a comment made right now would land: the block in hand, else the piece, else the part. */
export function anchorFor(page: PageDoc, part: Workspace, piece: string | null, block: string | null): Anchor {
  if (part === "email") {
    const e = page.emails?.find((x) => x.id === piece);
    const b = e?.blocks.find((x) => x.uid === block);
    return { part, piece: e?.id ?? null, block: b?.uid ?? null, label: e ? `${e.name}${b ? ` · ${words(b.type)} block` : ""}` : "Email" };
  }
  if (part === "sheets") {
    const s = page.sheets?.find((x) => x.id === piece);
    const b = s?.sections.find((x) => x.uid === block);
    return { part, piece: s?.id ?? null, block: b?.uid ?? null, label: s ? `${s.name}${b ? ` · ${words(b.type)} section` : ""}` : "One-pagers" };
  }
  if (part === "social") {
    const g = page.graphics?.find((x) => x.id === piece);
    return { part, piece: g?.id ?? null, block: null, label: g?.name ?? "Social" };
  }
  if (part === "page") {
    const m = page.modules.find((x) => x.uid === block);
    return { part, piece: null, block: m?.uid ?? null, label: m ? `Page · ${words(m.type)} block` : "The page" };
  }
  return { part, piece: null, block: null, label: PART_NAME[part] ? PART_NAME[part][0].toUpperCase() + PART_NAME[part].slice(1) : "The project" };
}

/** The same label, from what the piece is called now; the stored label if it is gone. */
export function anchorLabel(page: PageDoc | undefined, a: Anchor): { label: string; gone: boolean } {
  if (!page) return { label: a.label, gone: false };
  const now = anchorFor(page, a.part, a.piece, a.block);
  const gone = (!!a.piece && !now.piece) || (!!a.block && !now.block);
  return { label: gone ? a.label : now.label, gone };
}

/** Is this thread about what is in hand: the same piece, and the same block when one is selected? */
export const isHere = (t: Thread, part: Workspace, piece: string | null, block: string | null) => t.anchor.part === part && (t.anchor.piece ?? null) === (piece ?? null) && (!block || t.anchor.block === block);

export const ago = (at: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
