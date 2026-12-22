/*
  Two people saved the same project. Instead of setting one person's whole project aside as a
  copy, the two versions are merged against the version both started from:

  - what only one of them changed is kept from that one, down to a single field of a single
    block, so two people in different emails, or different blocks of one email, both keep
    their work;
  - lists of things with an id (emails, one-pagers, graphics, blocks, sections, tracker rows,
    tracked links) are matched by id, so adding, deleting and reordering merge too;
  - where both changed the very same thing differently, the teammate's version stays (they
    saved first) and it is noted. For an email, one-pager or graphic, this browser's version
    is kept beside it as "(your version)", so nothing typed is lost.

  Pure functions: no store, no network.
*/

import type { PageDoc } from "./types";

type J = unknown;
type Obj = Record<string, J>;

const isObj = (v: J): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a: J, b: J) => a === b || JSON.stringify(a) === JSON.stringify(b);
const keyOf = (v: J): string | undefined => (isObj(v) ? (typeof v.uid === "string" ? v.uid : typeof v.id === "string" ? v.id : undefined) : undefined);
const keyedList = (v: J): v is Obj[] => Array.isArray(v) && v.every((x) => keyOf(x) !== undefined);

export interface Clash {
  /** Where it is: keys, with a list item named by its id. */
  path: string[];
}

/** Fields that say when and who, not what: never a clash. */
const LATEST = new Set(["updatedAt"]);
const THEIRS = new Set(["editedBy", "createdAt"]);

export function merge3(base: J, local: J, remote: J, path: string[], clashes: Clash[]): J {
  if (same(local, remote)) return remote;
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;

  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out: Obj = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const inL = k in local;
      const inR = k in remote;
      if (LATEST.has(k)) {
        out[k] = Math.max(Number(local[k]) || 0, Number(remote[k]) || 0);
        continue;
      }
      if (THEIRS.has(k)) {
        if (inR) out[k] = remote[k];
        else if (inL) out[k] = local[k];
        continue;
      }
      if (inR && !inL) {
        // Removed here and untouched there: it stays removed. Otherwise theirs is kept
        if (k in b && same(remote[k], b[k])) continue;
        out[k] = remote[k];
      } else if (inL && !inR) {
        if (k in b && same(local[k], b[k])) continue;
        out[k] = local[k];
      } else out[k] = merge3(b[k], local[k], remote[k], [...path, k], clashes);
    }
    return out;
  }

  if (keyedList(local) && keyedList(remote) && (base === undefined || keyedList(base))) {
    const bm = new Map((keyedList(base) ? base : []).map((x) => [keyOf(x)!, x]));
    const lm = new Map(local.map((x) => [keyOf(x)!, x]));
    const out: Obj[] = [];
    const seen = new Set<string>();
    // Their order, with each item merged
    for (const r of remote) {
      const id = keyOf(r)!;
      seen.add(id);
      const l = lm.get(id);
      if (l) out.push(merge3(bm.get(id), l, r, [...path, id], clashes) as Obj);
      else if (bm.has(id) && same(r, bm.get(id))) continue; // deleted here, untouched there
      else out.push(r);
    }
    // What is only here: new here, or changed here and deleted there. Each goes after its neighbor
    local.forEach((l, i) => {
      const id = keyOf(l)!;
      if (seen.has(id)) return;
      if (bm.has(id) && same(l, bm.get(id))) return; // deleted there, untouched here
      let at = 0;
      for (let j = i - 1; j >= 0; j--) {
        const k = out.findIndex((x) => keyOf(x) === keyOf(local[j]));
        if (k >= 0) {
          at = k + 1;
          break;
        }
      }
      out.splice(at, 0, l);
    });
    return out;
  }

  // The same thing, changed two ways
  clashes.push({ path });
  return remote;
}

const PIECES = { emails: "email", sheets: "one-pager", graphics: "graphic" } as const;
type PieceList = keyof typeof PIECES;

export interface MergeResult {
  page: PageDoc;
  /** Did this browser's changes alter the result (so it needs saving), or did theirs cover everything? */
  changed: boolean;
  /** Plain lines for the person, about the clashes. Empty when everything merged cleanly. */
  notes: string[];
}

const strip = (p: PageDoc): PageDoc => {
  const out = { ...p };
  delete out.cloud;
  return out;
};

/** Merge this browser's project with the teammate's saved one, given what both started from. */
export function mergePage(base: PageDoc, local: PageDoc, remote: PageDoc, newId: () => string): MergeResult {
  const clashes: Clash[] = [];
  const merged = merge3(strip(base), strip(local), strip(remote), [], clashes) as PageDoc;
  const notes: string[] = [];
  const done = new Set<string>();
  for (const c of clashes) {
    const [list, id] = c.path;
    const key = `${list}:${id}`;
    if (done.has(key)) continue;
    done.add(key);
    if (list in PIECES && id) {
      // Both changed the same spot in this piece: theirs stays, this browser's whole version is kept beside it
      const mine = (local[list as PieceList] as { id: string; name: string }[] | undefined)?.find((x) => x.id === id);
      const arr = merged[list as PieceList] as { id: string; name: string }[] | undefined;
      const at = arr?.findIndex((x) => x.id === id) ?? -1;
      if (mine && arr && at >= 0) {
        arr.splice(at + 1, 0, { ...structuredClone(mine), id: newId(), name: `${mine.name} (your version)` });
        notes.push(`You and a teammate changed the same part of the ${PIECES[list as PieceList]} “${mine.name}”. Theirs is in place; yours is kept right after it as “${mine.name} (your version)”.`);
      }
    } else if (list === "modules" && id) {
      const mod = remote.modules.find((m) => m.uid === id);
      notes.push(`You and a teammate changed the same thing in a ${mod ? mod.type.replace(/-/g, " ") : "page"} block. Theirs is in place.`);
    } else notes.push(`You and a teammate both changed ${list === "campaign" ? "the campaign" : list === "hub" ? "the rep hub's settings" : list === "tasks" ? "the same tracker row" : `the project's ${list ?? "settings"}`}. Theirs is in place.`);
  }
  return { page: merged, changed: !same(merged, strip(remote)), notes };
}
