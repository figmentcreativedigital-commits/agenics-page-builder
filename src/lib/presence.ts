"use client";

import { create } from "zustand";
import { cloudName, syncNow, useCloud } from "./cloud";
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
  name: string;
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
}

interface PresenceState {
  people: Person[];
  /** False until the first answer: nobody is shown as absent before we know. */
  known: boolean;
}
export const usePresence = create<PresenceState>(() => ({ people: [], known: false }));

const BEAT = 8_000;
const sid = (() => {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 16; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
})();

let where: Where = { pid: null, part: "home", piece: null };
let timer: ReturnType<typeof setTimeout> | null = null;
let soon: ReturnType<typeof setTimeout> | null = null;
let lastEdit = 0;
let lastSync = 0;
let started = false;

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
      body: JSON.stringify({ sid, name: cloudName(), pid: where.pid, part: where.part, piece: where.piece, act: Date.now() - lastEdit < 6_000, v: page?.cloud?.at ?? 0 }),
    });
    if (res.ok) {
      const { people } = (await res.json()) as { people: Person[] };
      usePresence.setState({ people, known: true });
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
  timer = setTimeout(() => void beat(), BEAT);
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
  if (next.pid === where.pid && next.part === where.part && next.piece === where.piece) return;
  where = next;
  if (started) nudge();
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
  for (const p of [...people].sort((a, b) => Number(b.act) - Number(a.act) || b.at - a.at)) if (!out.has(p.name)) out.set(p.name, p);
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "?") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
};

/** A steady color per person, from the brand's own darks: every one carries white initials at 4.5:1 or better. */
const TONES = ["#004278", "#4A4A4C", "#1B5A8C", "#00355F", "#646B70"];
export const toneFor = (name: string) => TONES[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];

const PART_WORD: Record<string, string> = { home: "on Home", page: "in Page", email: "in Email", sheets: "in One-pagers", social: "in Social", tracker: "in Tracker", campaign: "in Campaign", hub: "in Rep hub" };
export const partWord = (part: string) => PART_WORD[part] ?? "here";
