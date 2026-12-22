"use client";

import { create } from "zustand";
import { cloudName, syncNow, useCloud } from "./cloud";
import { lastComment, loadComments } from "./comments";
import type { Workspace } from "./email/ui";
import { useBuilder } from "./store";

/*
  Who else is here. While cloud save is on, this tab tells the server every few seconds where
  it is (project, part, piece) and hears back where everyone else is. Nothing is sent from a
  hidden tab, and nothing at all when cloud save is off. A teammate's newer save is fetched
  as soon as their note shows it, not at the next minute.
*/

export interface Person {
  sid: string;
  /** One id per browser: two people who typed the same name are still two people. */
  who: string;
  name: string;
  role: "team" | "client";
  /** The block they hold. Nobody else can edit it until they move on. */
  block: string | null;
  since: number;
  cmt: number;
  /** The project they are in; empty on Home. */
  pid: string;
  part: Workspace | "home";
  /** The email, one-pager or graphic they have open. */
  piece: string | null;
  /** They changed something in the last few seconds. */
  act: boolean;
  v: number;
  at: number;
}

export interface Where {
  pid: string | null;
  part: Workspace | "home";
  piece: string | null;
  /** The block selected here. */
  block: string | null;
}

interface PresenceState {
  people: Person[];
  /** False until the first answer: nobody is shown as absent before we know. */
  known: boolean;
}
export const usePresence = create<PresenceState>(() => ({ people: [], known: false }));

const BEAT = 8_000;
/** With someone else in the same piece, holds need to travel fast. */
const BEAT_SHARED = 2_500;
/** A block left selected and untouched this long is let go, so someone who has stopped working in it never keeps others out. */
const HOLD_IDLE = 45_000;

const WHO_KEY = "agenics-page-builder:person";
const makeId = (n: number) => {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < n; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
};
/** This browser's person id. Kept, so the same person is the same face tomorrow. */
export function whoAmI(): string {
  try {
    let w = localStorage.getItem(WHO_KEY);
    if (!w || !/^[A-Za-z0-9]{8,40}$/.test(w)) {
      w = makeId(14);
      localStorage.setItem(WHO_KEY, w);
    }
    return w;
  } catch {
    return sid;
  }
}
const sid = makeId(16);

let where: Where = { pid: null, part: "home", piece: null, block: null };
let since = 0;
let lastTouch = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let soon: ReturnType<typeof setTimeout> | null = null;
let lastEdit = 0;
let lastSync = 0;
let started = false;
const seenCmt = new Map<string, number>();

const on = () => ["syncing", "saved", "error"].includes(useCloud.getState().status);

async function beat() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!on() || document.visibilityState === "hidden") return;
  const page = where.pid ? useBuilder.getState().pages.find((p) => p.id === where.pid) : undefined;
  try {
    const res = await fetch("/api/presence", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sid, who: whoAmI(), name: cloudName(), pid: where.pid, part: where.part, piece: where.piece, block: where.block && Date.now() - lastTouch < HOLD_IDLE ? where.block : null, since, cmt: lastComment(), act: Date.now() - lastEdit < 6_000, v: page?.cloud?.at ?? 0 }),
    });
    if (res.ok) {
      const { people } = (await res.json()) as { people: Person[] };
      usePresence.setState({ people, known: true });
      yieldIfBeaten(people);
      // Someone in this project commented since this tab last fetched: get the comments
      // (told by the time on their note changing, not by comparing two computers' clocks)
      let fresh = false;
      for (const p of people) {
        if (p.pid !== where.pid || !p.cmt || seenCmt.get(p.sid) === p.cmt) continue;
        seenCmt.set(p.sid, p.cmt);
        fresh = true;
      }
      if (where.pid && fresh) void loadComments(where.pid);
      // A teammate in a project we hold has saved a newer version: get it now
      const newer = people.some((p) => {
        const mine = useBuilder.getState().pages.find((x) => x.id === p.pid);
        return !!mine && p.v > (mine.cloud?.at ?? 0);
      });
      if (newer && Date.now() - lastSync > 5_000) {
        lastSync = Date.now();
        void syncNow();
      }
    }
  } catch {
    /* offline: the next beat tries again */
  }
  const shared = !!where.pid && usePresence.getState().people.some((p) => p.pid === where.pid && p.part === where.part && p.piece === where.piece);
  timer = setTimeout(() => void beat(), shared ? BEAT_SHARED : BEAT);
}

/* ------------------------------------------------------------------ */
/* Holds: one person in a block at a time                              */
/* ------------------------------------------------------------------ */

/** Who holds this block in the piece this tab is in, if anyone else does. */
export function holderOf(block: string | null | undefined, people = usePresence.getState().people): Person | undefined {
  if (!block || !where.pid) return undefined;
  return people.find((p) => p.role === "team" && p.block === block && p.pid === where.pid && p.part === where.part && p.piece === where.piece);
}

let letGo: (() => void) | null = null;
/** The builder says how to drop the selection here, for when someone else turns out to hold the block. */
export function onYield(fn: () => void) {
  letGo = fn;
}

/** Two people took the same block inside one beat: the one who took it first keeps it. */
function yieldIfBeaten(people: Person[]) {
  const other = holderOf(where.block, people);
  if (!other || !where.block) return;
  if (other.since < since || (other.since === since && other.sid < sid)) {
    letGo?.();
    useBuilder.getState().showToast(`${other.name} was in that block first, so it is theirs for now. It frees up when they move on.`);
  }
}

/**
 * May this tab select the block? No when a teammate holds it: says so and returns false.
 * Selecting nothing, or a block nobody holds, is always fine.
 */
export function maySelect(block: string | null | undefined): boolean {
  const other = holderOf(block);
  if (!other) return true;
  useBuilder.getState().showToast(`${other.name} is editing that block. It frees up when they move on.`);
  return false;
}

/** Tell the server soon, without sending a note for every keystroke. */
function nudge(ms = 500) {
  if (soon) clearTimeout(soon);
  soon = setTimeout(() => void beat(), ms);
}

function leave() {
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    navigator.sendBeacon?.("/api/presence", new Blob([JSON.stringify({ sid, leave: true })], { type: "application/json" }));
  } catch {
    /* the note goes stale by itself in 30 seconds */
  }
}

/** Where this tab is now. Called by the builder whenever that changes. */
export function here(next: Where) {
  if (next.pid === where.pid && next.part === where.part && next.piece === where.piece && next.block === where.block) return;
  if (next.block !== where.block) {
    since = Date.now();
    lastTouch = since;
  }
  where = next;
  // Taking or leaving a block is told at once: it is what keeps two people out of the same one
  if (started) nudge(next.block !== null ? 120 : 400);
}

/** Start reporting. Safe to call more than once. */
export function startPresence() {
  if (started || typeof window === "undefined") return;
  started = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
    else void beat();
  });
  window.addEventListener("pagehide", leave);
  // An edit shows as "editing" on the next note, sent soon after it
  let saved = useBuilder.getState().savedAt;
  useBuilder.subscribe((s) => {
    if (s.savedAt === saved) return;
    saved = s.savedAt;
    const first = Date.now() - lastEdit > 6_000;
    lastEdit = Date.now();
    lastTouch = lastEdit;
    if (first) nudge(300);
  });
  // Cloud save switching on (the passcode was entered) starts the notes; off stops showing people
  useCloud.subscribe((s, prev) => {
    if (s.status === prev.status) return;
    if (on()) nudge(100);
    else usePresence.setState({ people: [], known: false });
  });
  void beat();
}

/* ------------------------------------------------------------------ */
/* Reading it                                                          */
/* ------------------------------------------------------------------ */

/** One row per person: someone with two tabs open counts once, in the tab they touched last. */
export function byPerson(people: Person[]): Person[] {
  const out = new Map<string, Person>();
  for (const p of [...people].sort((a, b) => Number(b.act) - Number(a.act) || b.at - a.at)) if (!out.has(p.who)) out.set(p.who, p);
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name) || a.who.localeCompare(b.who));
}

export const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "?") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
};

/** A steady color per person, from the brand's own darks: every one carries white initials at 4.5:1 or better. */
const TONES = ["#004278", "#4A4A4C", "#1B5A8C", "#00355F", "#646B70"];
export const toneFor = (who: string) => TONES[[...who].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];

const PART_WORD: Record<string, string> = { home: "on Home", page: "in Page", email: "in Email", sheets: "in One-pagers", social: "in Social", tracker: "in Tracker", campaign: "in Campaign", hub: "in Rep hub" };
export const partWord = (part: string) => PART_WORD[part] ?? "here";
