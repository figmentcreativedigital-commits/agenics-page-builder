"use client";

/*
  Cloud save. Pages live in this browser (localStorage) and, once someone enters the
  team passcode, also in the project's private Blob store, so everyone on the team
  (Figment and Agenics) sees the same pages on any computer. Sync is simple and predictable:

  - The server numbers every save (a version). Each copy remembers the version it last saved
    or downloaded, and whether it changed since (lib/types: PageDoc.cloud).
  - A copy that changed goes up with the version it started from. If a teammate saved in
    between, nothing is overwritten: this browser keeps its work as "(your version)" beside
    theirs, and says so. (Merging both into one comes with team editing.)
  - A page nobody has changed since it was made (an example, or a template just opened)
    stays in its own browser, so the team never collects a copy of the examples per person.
  - Each save carries the name of whoever made it, shown on the page's card.
  - A deleted page leaves a marker, so other computers drop their copy too.
  - Uploaded images go up once (the same upload sharing uses); another computer
    fetches the bytes the first time it opens the page.
*/

import { mergePage } from "./merge";
import { uid } from "./path";
import { create } from "zustand";
import { getImageBlob, putImage } from "./images";
import { uploadImage } from "./share";
import { useBuilder } from "./store";
import type { PageDoc } from "./types";

export type CloudStatus = "checking" | "local" | "locked" | "syncing" | "saved" | "offline" | "error";

interface CloudState {
  status: CloudStatus;
  lastSync: number;
  message: string;
}

export const useCloud = create<CloudState>(() => ({ status: "checking", lastSync: 0, message: "" }));

/** Nobody has changed this page since it was made: an example or a template just opened. */
const untouched = (p: PageDoc) => p.updatedAt === p.createdAt;

/* The name that goes with this browser's saves */
const NAME_KEY = "agenics-page-builder:cloud-name";
export function cloudName(): string {
  try {
    return (localStorage.getItem(NAME_KEY) ?? "").trim().slice(0, 40);
  } catch {
    return "";
  }
}
export function setCloudName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim().slice(0, 40));
  } catch {
    /* private window: saves go up without a name */
  }
}

type Remote = { id: string; v?: number; updatedAt: number; deleted?: boolean };
const versionOf = (r: Remote) => r.v ?? r.updatedAt;

/** Changed here since its last save or download. A copy never saved counts once someone edits it. */
export const changedHere = (p: PageDoc) => (p.cloud ? p.updatedAt > p.cloud.at : !untouched(p));

class CloudError extends Error {
  constructor(
    message: string,
    public code?: string,
    public status = 0,
  ) {
    super(message);
  }
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  } catch {
    throw new CloudError("offline", "offline");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new CloudError(body.error ?? `Error ${res.status}`, body.code, res.status);
  return body as T;
}

const active = () => ["syncing", "saved", "offline", "error"].includes(useCloud.getState().status);

/** Every uploaded image id in a page, shown or hidden. */
function uploadIds(page: PageDoc): string[] {
  const out = new Set<string>();
  const walk = (n: unknown) => {
    if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      const o = n as Record<string, unknown>;
      if ("alt" in o && typeof o.id === "string" && o.id) out.add(o.id);
      Object.values(o).forEach(walk);
    }
  };
  page.modules.forEach((m) => walk(m.data));
  // Pictures uploaded into the project's emails travel the same way
  (page.emails ?? []).forEach((e) => e.blocks.forEach((b) => walk(b.data)));
  // And a social graphic's photo
  (page.graphics ?? []).forEach((g) => walk(g.photo));
  return [...out];
}

/* ------------------------------------------------------------------ */
/* Push and pull                                                       */
/* ------------------------------------------------------------------ */

/** Ids removed because another computer deleted them: not deleted again from here. */
const droppedRemotely = new Set<string>();
const pushed = new Map<string, number>();

async function push(local: PageDoc, retry = false) {
  // The save carries this browser's name; the local copy gets it too, without counting as an edit
  const by = cloudName();
  const page: PageDoc = by ? { ...local, editedBy: by } : { ...local };
  delete page.cloud;
  const uploads: Record<string, string> = {};
  for (const id of uploadIds(page)) {
    try {
      uploads[id] = await uploadImage(id);
    } catch {
      /* a missing image is skipped; the page still saves */
    }
  }
  try {
    const { v } = await api<{ v: number }>(`/api/pages/${encodeURIComponent(page.id)}`, {
      method: "PUT",
      body: JSON.stringify({ page, uploads, base: local.cloud?.v ?? 0 }),
    });
    pushed.set(page.id, local.updatedAt);
    bases.set(page.id, bare(page));
    useBuilder.getState().stampCloud(local.id, { v, at: local.updatedAt }, by || undefined);
  } catch (e) {
    if (e instanceof CloudError && e.code === "conflict") {
      await clash(local.id);
      // The merged project is this browser's to save; once, so two tabs can't trade saves forever
      const merged = useBuilder.getState().pages.find((p) => p.id === local.id);
      if (merged && changedHere(merged) && !retry) await push(merged, true);
    }
    else if (e instanceof CloudError && e.code === "deleted") {
      // Deleted elsewhere while this copy had changes: keep the changes as a project of their own
      keep(local.id, "was deleted on another computer");
      drop(local.id);
    } else throw e;
  }
}

/** The version of each project this browser and the cloud last agreed on: what a merge starts from. */
const bases = new Map<string, PageDoc>();
const bare = (p: PageDoc): PageDoc => {
  const out = { ...p };
  delete out.cloud;
  return out;
};

/**
 * A teammate saved first. Merge the two versions against the one both started from, so each
 * person's work stays where it was. Without that starting point (a tab reloaded mid-change),
 * fall back to keeping this browser's project as a copy and taking theirs.
 */
async function clash(id: string) {
  const local = useBuilder.getState().pages.find((p) => p.id === id);
  const base = bases.get(id);
  if (!local || !base) {
    keep(id, "was saved by someone else while you were editing");
    await pull(id);
    return;
  }
  const got = await fetchPage(id);
  // Typed while the fetch was in the air: merge what is here now
  const now = useBuilder.getState().pages.find((p) => p.id === id) ?? local;
  const { page, changed, notes } = mergePage(base, now, got.page, uid);
  bases.set(id, bare(got.page));
  pushed.set(id, got.page.updatedAt);
  // Theirs is the saved version; with this browser's changes folded in, the result is newer and goes up next
  useBuilder.getState().upsertPage({ ...page, updatedAt: changed ? Math.max(Date.now(), got.page.updatedAt + 1) : got.page.updatedAt, cloud: { v: got.v ?? got.page.updatedAt, at: got.page.updatedAt } });
  if (notes.length) useBuilder.getState().showToast(notes.slice(0, 2).join(" ") + (notes.length > 2 ? ` And ${notes.length - 2} more.` : ""));
}

function keep(id: string, why: string) {
  const s = useBuilder.getState();
  const src = s.pages.find((p) => p.id === id);
  const copy = s.keepAsCopy(id, "(your version)");
  if (src && copy) s.showToast(`“${src.name}” ${why}. Your changes are safe in “${copy.name}”.`);
}

/** The team's saved version of a project, with any pictures this browser has not seen. */
async function fetchPage(id: string) {
  const got = await api<{ page: PageDoc; uploads: Record<string, string>; v?: number }>(`/api/pages/${encodeURIComponent(id)}`);
  await Promise.all(
    Object.entries(got.uploads ?? {}).map(async ([imgId, url]) => {
      if (await getImageBlob(imgId)) return;
      try {
        const res = await fetch(url);
        if (res.ok) await putImage(imgId, await res.blob());
      } catch {
        /* the image shows as missing until the next sync */
      }
    }),
  );
  return got;
}

async function pull(id: string) {
  const { page, uploads, v } = await api<{ page: PageDoc; uploads: Record<string, string>; v?: number }>(`/api/pages/${encodeURIComponent(id)}`);
  bases.set(page.id, bare(page));
  // Fetch image bytes this browser has never seen; the page shows them as they arrive
  await Promise.all(
    Object.entries(uploads ?? {}).map(async ([imgId, url]) => {
      if (await getImageBlob(imgId)) return;
      try {
        const res = await fetch(url);
        if (res.ok) await putImage(imgId, await res.blob());
      } catch {
        /* the image shows as missing until the next sync */
      }
    }),
  );
  pushed.set(page.id, page.updatedAt);
  const isNew = !useBuilder.getState().pages.some((p) => p.id === page.id);
  useBuilder.getState().upsertPage({ ...page, cloud: { v: v ?? page.updatedAt, at: page.updatedAt } });
  if (isNew) arrived.push(page.name);
}

/** Pages that arrived from the team during this sync, to announce once it finishes. */
const arrived: string[] = [];
function announce() {
  if (!arrived.length) return;
  const names = arrived.splice(0);
  useBuilder.getState().showToast(names.length === 1 ? `New from the team: “${names[0]}”. Find it under Pages.` : `${names.length} pages from the team were added. Find them under Pages.`);
}

function drop(id: string) {
  droppedRemotely.add(id);
  pushed.delete(id);
  useBuilder.getState().dropPage(id);
}

let running = false;
let again = false;

/** Bring this browser and the cloud level with each other. */
export async function syncNow(): Promise<void> {
  if (!active()) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  useCloud.setState({ status: "syncing" });
  try {
    const { pages: remote } = await api<{ pages: Remote[] }>("/api/pages");
    const local = () => new Map(useBuilder.getState().pages.map((p) => [p.id, p]));
    for (const r of remote) {
      const l = local().get(r.id);
      const v = versionOf(r);
      if (r.deleted) {
        if (!l) continue;
        // Deleted elsewhere: drop it here too, keeping any changes not yet saved as a copy
        if (l.cloud && changedHere(l)) keep(l.id, "was deleted on another computer");
        drop(r.id);
        continue;
      }
      if (!l) {
        await pull(r.id);
        continue;
      }
      if (!l.cloud) {
        // Saved before versions existed: the copy with the later change wins, as it did then
        if (l.updatedAt === r.updatedAt) {
          useBuilder.getState().stampCloud(l.id, { v, at: l.updatedAt });
          pushed.set(l.id, l.updatedAt);
        }
        else if (l.updatedAt < r.updatedAt) await pull(r.id);
        else useBuilder.getState().stampCloud(l.id, { v, at: 0 }); // newer here: goes up below
        continue;
      }
      if (v > l.cloud.v) {
        if (changedHere(l)) await clash(l.id);
        else await pull(r.id);
      } else {
        pushed.set(r.id, l.cloud.at);
        // In step with the cloud: this is what a later merge starts from
        if (!changedHere(l) && !bases.has(l.id)) bases.set(l.id, bare(l));
      }
    }
    const byId = new Map(remote.map((r) => [r.id, r]));
    for (const p of useBuilder.getState().pages) {
      if (byId.get(p.id)?.deleted) continue;
      if (changedHere(p)) await push(p);
    }
    useCloud.setState({ status: "saved", lastSync: Date.now(), message: "" });
    announce();
  } catch (e) {
    if (e instanceof CloudError && e.code === "locked") useCloud.setState({ status: "locked", message: "" });
    else if (e instanceof CloudError && e.code === "offline") useCloud.setState({ status: "offline", message: "" });
    else useCloud.setState({ status: "error", message: e instanceof Error ? e.message : "Cloud save stopped." });
  } finally {
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Watching edits                                                      */
/* ------------------------------------------------------------------ */

const timers = new Map<string, ReturnType<typeof setTimeout>>();
let watching = false;

function watch() {
  if (watching) return;
  watching = true;
  useBuilder.subscribe((s, prev) => {
    if (!active() || s.pages === prev.pages) return;
    const now = new Set(s.pages.map((p) => p.id));
    for (const p of prev.pages) {
      if (now.has(p.id)) continue;
      if (droppedRemotely.delete(p.id)) continue;
      // A page that never went up has nothing to delete for everyone else
      if (!pushed.has(p.id) && !p.cloud) continue;
      pushed.delete(p.id);
      void api(`/api/pages/${encodeURIComponent(p.id)}`, { method: "DELETE" }).catch(() => undefined);
    }
    for (const p of s.pages) {
      if (!changedHere(p) || (pushed.get(p.id) ?? 0) >= p.updatedAt) continue;
      clearTimeout(timers.get(p.id));
      timers.set(
        p.id,
        setTimeout(async () => {
          timers.delete(p.id);
          const page = useBuilder.getState().pages.find((x) => x.id === p.id);
          if (!page || !changedHere(page) || (pushed.get(page.id) ?? 0) >= page.updatedAt) {
            // Nothing left to send (it went up with an earlier save)
            if (!timers.size && useCloud.getState().status === "syncing") useCloud.setState({ status: "saved", lastSync: Date.now(), message: "" });
            return;
          }
          useCloud.setState({ status: "syncing" });
          try {
            await push(page);
            if (!timers.size) useCloud.setState({ status: "saved", lastSync: Date.now(), message: "" });
          } catch (e) {
            const offline = e instanceof CloudError && e.code === "offline";
            useCloud.setState({ status: offline ? "offline" : "error", message: offline ? "" : e instanceof Error ? e.message : "" });
          }
        }, 1500),
      );
    }
  });
  window.addEventListener("focus", () => void syncNow());
  window.addEventListener("online", () => void syncNow());
  setInterval(() => void syncNow(), 60_000);
}

/* ------------------------------------------------------------------ */
/* Start, unlock, sign out                                             */
/* ------------------------------------------------------------------ */

let started: Promise<void> | null = null;

/** Check whether cloud save is set up and unlocked here; if so, sync before the first paint of pages. */
export function startCloud(): Promise<void> {
  if (started) return started;
  started = (async () => {
    let team: { configured: boolean; storage: boolean; member: boolean };
    try {
      team = await api("/api/team");
    } catch {
      useCloud.setState({ status: "offline" });
      return;
    }
    if (!team.configured || !team.storage) {
      useCloud.setState({ status: "local" });
      return;
    }
    if (!team.member) {
      useCloud.setState({ status: "locked" });
      return;
    }
    useCloud.setState({ status: "syncing" });
    watch();
    await syncNow();
  })();
  return started;
}

/** Enter the team passcode. Returns an error message, or null when cloud save is on. */
export async function unlock(passcode: string): Promise<string | null> {
  try {
    await api("/api/team", { method: "POST", body: JSON.stringify({ passcode }) });
  } catch (e) {
    return e instanceof Error && e.message !== "offline" ? e.message : "Could not reach the server. Check your connection.";
  }
  useCloud.setState({ status: "syncing" });
  watch();
  await syncNow();
  return null;
}

/** Stop cloud save on this browser. Pages stay here. */
export async function signOut(): Promise<void> {
  await api("/api/team", { method: "DELETE" }).catch(() => undefined);
  useCloud.setState({ status: "locked" });
}
