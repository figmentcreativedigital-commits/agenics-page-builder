"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageRenderer } from "@/components/page/PageRenderer";
import "@/components/page/page.css";
import { emailInCampaign } from "@/lib/campaign";
import { addComment, ago, anchorFor, configureComments, isHere, loadComments, replyTo, setResolved, useComments, type Thread } from "@/lib/comments";
import { hrefs } from "@/lib/email/export";
import { renderEmail, resolveSrc } from "@/lib/email/render";
import { renderSheet } from "@/lib/onepager/render";
import { initials, toneFor } from "@/lib/presence";
import type { ReviewCard } from "@/lib/review-server";
import { SIZES, drawGraphic, type Logos } from "@/lib/social/draw";
import type { GraphicDoc, PageDoc } from "@/lib/types";
import "./review.css";

type Part = "page" | "email" | "sheets" | "social";
interface Piece {
  part: Part;
  id: string | null;
  name: string;
  sub: string;
}

const NAME_KEY = "agenics-page-builder:review-name";
const TEAM_NAME_KEY = "agenics-page-builder:cloud-name";
const WHO_KEY = "agenics-page-builder:person";
const readName = () => {
  try {
    return (localStorage.getItem(NAME_KEY) || localStorage.getItem(TEAM_NAME_KEY) || "").trim().slice(0, 40);
  } catch {
    return "";
  }
};
const rand = (n: number) => Array.from({ length: n }, () => "abcdefghijkmnopqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]).join("");
const sid = rand(16);
const who = () => {
  try {
    let w = localStorage.getItem(WHO_KEY);
    if (!w || !/^[A-Za-z0-9]{8,40}$/.test(w)) localStorage.setItem(WHO_KEY, (w = rand(14)));
    return w;
  } catch {
    return sid;
  }
};

async function call<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json" } });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: body as T } : { ok: false, status: res.status, error: body.error ?? "Something went wrong." };
  } catch {
    return { ok: false, status: 0, error: "Could not reach the server. Check your connection." };
  }
}

const piecesOf = (p: PageDoc): Piece[] => [
  ...(p.modules.length ? [{ part: "page" as const, id: null, name: "Web page", sub: p.slug ? `/${p.slug}` : "" }] : []),
  ...(p.emails ?? []).map((e) => ({ part: "email" as const, id: e.id, name: e.name || "Untitled email", sub: e.subject })),
  ...(p.sheets ?? []).map((s) => ({ part: "sheets" as const, id: s.id, name: s.name || "Untitled one-pager", sub: s.audience })),
  ...(p.graphics ?? []).map((g) => ({ part: "social" as const, id: g.id, name: g.name || "Untitled graphic", sub: g.big })),
];
const GROUP: Record<Part, string> = { page: "Web page", email: "Emails", sheets: "One-pagers", social: "Social graphics" };
const NOUN: Record<Part, string> = { page: "page", email: "email", sheets: "one-pager", social: "graphic" };

/* ------------------------------------------------------------------ */
/* The pieces, read-only                                               */
/* ------------------------------------------------------------------ */

function useNotes(pid: string, part: Part, piece: string | null) {
  const key = useComments((s) => {
    const n: Record<string, number> = {};
    for (const t of s.threads[pid] ?? []) if (!t.resolved && t.anchor.block && t.anchor.part === part && (t.anchor.piece ?? null) === piece) n[t.anchor.block] = (n[t.anchor.block] ?? 0) + 1;
    return JSON.stringify(n);
  });
  return useMemo(() => JSON.parse(key) as Record<string, number>, [key]);
}

/** An email or one-pager in a frame: a click on a block picks it, so a comment can be pinned there. */
function Framed({ html, width, title, onPick }: { html: string; width: number; title: string; onPick: (uid: string | null) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(900);
  const [room, setRoom] = useState(width);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onLoad = () => {
    const d = frame.current?.contentDocument;
    if (!d) return;
    setH(Math.max(d.documentElement.scrollHeight, d.body.scrollHeight));
    d.addEventListener("click", (e) => {
      e.preventDefault();
      pick.current((e.target as HTMLElement).closest("[data-uid]")?.getAttribute("data-uid") ?? null);
    });
  };
  const scale = Math.min(1, room / width);
  return (
    <div ref={box} className="rv-framed" style={{ height: h * scale }}>
      <iframe ref={frame} title={title} srcDoc={html} onLoad={onLoad} style={{ width, height: h, transform: `scale(${scale})` }} />
    </div>
  );
}

let logosOnce: Promise<{ dark?: HTMLImageElement; light?: HTMLImageElement }> | null = null;
const loadImg = (src: string) =>
  new Promise<HTMLImageElement | undefined>((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(undefined);
    img.src = src;
  });
const loadLogos = () => (logosOnce ??= Promise.all([loadImg("/brand/agenics-logo-reversed-cyan.svg"), loadImg("/brand/agenics-logo-color.svg")]).then(([dark, light]) => ({ dark, light })));

function Graphic({ g }: { g: GraphicDoc }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const s = SIZES[0];
  useEffect(() => {
    let on = true;
    void Promise.all([loadLogos(), g.photo?.src ? loadImg(g.photo.src) : Promise.resolve(undefined)]).then(([brand, photo]) => {
      const c = canvas.current;
      if (!on || !c) return;
      c.width = s.w;
      c.height = s.h;
      drawGraphic(c.getContext("2d")!, g, s.w, s.h, { ...brand, photo } as Logos);
    });
    return () => {
      on = false;
    };
  }, [g, s]);
  return (
    <div className="rv-graphic">
      <canvas ref={canvas} role="img" aria-label={`${g.name}: ${[g.eyebrow, g.big, g.line].filter(Boolean).join(". ")}`} />
      {g.caption ? (
        <div className="rv-caption">
          <b>Post text</b>
          <p>{g.caption}</p>
        </div>
      ) : null}
    </div>
  );
}

function WebPage({ page }: { page: PageDoc }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(1280);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const zoom = Math.min(1, room / 1280);
  return (
    <div ref={box} className="rv-webpage">
      <div style={{ width: 1280, zoom }} inert>
        <PageRenderer page={page} editing={false} specs={false} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Comments beside the piece                                           */
/* ------------------------------------------------------------------ */

function Face({ name, client }: { name: string; client: boolean }) {
  return (
    <span className={`rv-face ${client ? "is-client" : ""}`} style={{ background: toneFor(name) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function ThreadView({ t, pid, label, canPost, onGo }: { t: Thread; pid: string; label: string; canPost: boolean; onGo?: () => void }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!reply.trim() || busy) return;
    setBusy(true);
    if (await replyTo(pid, t.id, reply)) setReply("");
    setBusy(false);
  };
  const flip = async () => {
    setBusy(true);
    await setResolved(pid, t.id, !t.resolved);
    setBusy(false);
  };
  return (
    <li className={`rv-thread ${t.resolved ? "is-done" : ""}`}>
      {onGo ? (
        <button type="button" className="rv-thread__on" onClick={onGo}>
          {label}
        </button>
      ) : (
        <p className="rv-thread__on">{label}</p>
      )}
      <ol>
        {t.messages.map((m) => (
          <li key={m.id}>
            <Face name={m.name} client={m.role === "client"} />
            <div>
              <p className="rv-thread__by">
                <b>{m.name}</b>
                {m.role === "team" ? <span>Figment</span> : null}
                <time dateTime={new Date(m.at).toISOString()}>{ago(m.at)}</time>
              </p>
              <p className="rv-thread__text">{m.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {t.resolved ? (
        <p className="rv-thread__done">
          Resolved by {t.resolved.by}, {ago(t.resolved.at)}
          <button type="button" className="rv-link" disabled={busy || !canPost} onClick={flip}>
            Reopen
          </button>
        </p>
      ) : (
        <div className="rv-thread__reply">
          <label className="rv-sr" htmlFor={`rv-reply-${t.id}`}>
            Reply to {t.messages[0]?.name}
          </label>
          <textarea
            id={`rv-reply-${t.id}`}
            rows={1}
            value={reply}
            placeholder={canPost ? "Reply…" : "Add your name above to reply"}
            disabled={!canPost}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
            }}
          />
          <div className="rv-row">
            <button type="button" className="rv-btn rv-btn--sm" disabled={!reply.trim() || busy || !canPost} onClick={send}>
              Reply
            </button>
            <button type="button" className="rv-btn rv-btn--sm rv-btn--ghost" disabled={busy || !canPost} onClick={flip}>
              Resolve
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* One project                                                         */
/* ------------------------------------------------------------------ */

function Project({ page, name, setName, onBack }: { page: PageDoc; name: string; setName: (n: string) => void; onBack: () => void }) {
  const pieces = useMemo(() => piecesOf(page), [page]);
  const [at, setAt] = useState(0);
  const [block, setBlock] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [typedName, setTypedName] = useState(name);
  const piece = pieces[Math.min(at, pieces.length - 1)];
  const threads = useComments((s) => s.threads[page.id]);
  const error = useComments((s) => s.error);
  const noted = useNotes(page.id, piece?.part ?? "page", piece?.id ?? null);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const stage = useRef<HTMLDivElement>(null);

  // Comments: now, and every few seconds while this is on screen
  useEffect(() => {
    void loadComments(page.id);
    const t = setInterval(() => document.visibilityState === "visible" && void loadComments(page.id), 10_000);
    return () => clearInterval(t);
  }, [page.id]);
  // Tell the team who is reviewing what
  useEffect(() => {
    if (!piece) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/presence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sid, who: who(), name: name || "A reviewer", pid: page.id, part: piece.part, piece: piece.id }) }).catch(() => undefined);
    };
    beat();
    const t = setInterval(beat, 8_000);
    const leave = () => navigator.sendBeacon?.("/api/presence", new Blob([JSON.stringify({ sid, leave: true })], { type: "application/json" }));
    window.addEventListener("pagehide", leave);
    return () => {
      clearInterval(t);
      window.removeEventListener("pagehide", leave);
    };
  }, [page.id, piece, name]);

  const go = (i: number) => {
    setAt(i);
    setBlock(null);
    stage.current?.scrollTo({ top: 0 });
  };

  const html = useMemo(() => {
    if (!piece) return "";
    if (piece.part === "email") {
      const raw = page.emails?.find((e) => e.id === piece.id);
      if (!raw) return "";
      const email = emailInCampaign(page, raw);
      return renderEmail(email, { editor: true, selected: block, noted, origin, href: hrefs(email), src: (img) => resolveSrc(img, origin) }).doc;
    }
    if (piece.part === "sheets") {
      const sheet = page.sheets?.find((s) => s.id === piece.id);
      return sheet ? renderSheet(sheet, { origin, editor: true, selected: block, noted }) : "";
    }
    return "";
  }, [page, piece, block, noted, origin]);

  if (!piece) {
    return (
      <div className="rv-empty">
        <h1>{page.name}</h1>
        <p>There is nothing in this project to review yet.</p>
        <button type="button" className="rv-btn" onClick={onBack}>
          Back to the list
        </button>
      </div>
    );
  }

  const anchor = anchorFor(page, piece.part, piece.id, block);
  const mine = (threads ?? []).filter((t) => isHere(t, piece.part, piece.id, null));
  const shown = (all ? threads ?? [] : mine).slice().sort((a, b) => Number(!!a.resolved) - Number(!!b.resolved) || b.at - a.at);
  const openCount = (p: Piece) => (threads ?? []).filter((t) => !t.resolved && isHere(t, p.part, p.id, null)).length;
  const canPost = !!name;
  const send = async (words: string) => {
    if (!words.trim() || busy || !canPost) return;
    setBusy(true);
    if (await addComment(page.id, anchor, words)) setText("");
    setBusy(false);
  };
  const labelOf = (t: Thread) => anchorFor(page, t.anchor.part, t.anchor.piece, t.anchor.block).label || t.anchor.label;
  const groups = (["page", "email", "sheets", "social"] as Part[]).map((part) => ({ part, items: pieces.map((p, i) => ({ p, i })).filter((x) => x.p.part === part) })).filter((g) => g.items.length);

  return (
    <div className="rv-project">
      <nav className="rv-pieces" aria-label="What is in this project">
        <button type="button" className="rv-link rv-back" onClick={onBack}>
          ← All projects
        </button>
        <h1>{page.name}</h1>
        {/* On a narrow screen the same list is one menu */}
        <label className="rv-jump">
          <span className="rv-sr">Go to</span>
          <select value={at} onChange={(e) => go(Number(e.target.value))}>
            {groups.map((g) => (
              <optgroup key={g.part} label={GROUP[g.part]}>
                {g.items.map(({ p, i }) => (
                  <option key={i} value={i}>
                    {p.name}
                    {openCount(p) ? ` (${openCount(p)})` : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="rv-pieces__list">
          {groups.map((g) => (
            <section key={g.part} aria-label={GROUP[g.part]}>
              <h2>
                {GROUP[g.part]} <span>{g.items.length}</span>
              </h2>
              <ul>
                {g.items.map(({ p, i }) => (
                  <li key={i}>
                    <button type="button" aria-current={i === at} onClick={() => go(i)}>
                      <span>
                        <b>{p.name}</b>
                        {p.sub ? <small>{p.sub}</small> : null}
                      </span>
                      {openCount(p) ? (
                        <i title={`${openCount(p)} open`}>
                          {openCount(p)}
                          <span className="rv-sr"> open comments</span>
                        </i>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </nav>

      <main className="rv-stage" ref={stage} aria-label={piece.name}>
        <div className="rv-stage__bar">
          <div>
            <small>
              {GROUP[piece.part].replace(/s$/, "")} · {at + 1} of {pieces.length}
            </small>
            <b>{piece.name}</b>
            {piece.part === "email" && piece.sub ? <span>Subject: {piece.sub}</span> : null}
          </div>
          <div className="rv-row">
            <button type="button" className="rv-btn rv-btn--sm rv-btn--ghost" disabled={at <= 0} onClick={() => go(at - 1)}>
              Previous
            </button>
            <button type="button" className="rv-btn rv-btn--sm rv-btn--ghost" disabled={at >= pieces.length - 1} onClick={() => go(at + 1)}>
              Next
            </button>
          </div>
        </div>
        <div className="rv-stage__in">
          {piece.part === "email" ? <Framed key={piece.id} html={html} width={680} title={piece.name} onPick={setBlock} /> : null}
          {piece.part === "sheets" ? <Framed key={piece.id} html={html} width={816} title={piece.name} onPick={setBlock} /> : null}
          {piece.part === "social" ? <Graphic key={piece.id} g={page.graphics!.find((g) => g.id === piece.id)!} /> : null}
          {piece.part === "page" ? <WebPage page={page} /> : null}
        </div>
      </main>

      <aside className="rv-comments" aria-label="Comments">
        <h2>Comments</h2>
        {!name ? (
          <form
            className="rv-name"
            onSubmit={(e) => {
              e.preventDefault();
              if (typedName.trim()) setName(typedName.trim().slice(0, 40));
            }}
          >
            <label htmlFor="rv-name">Your name, so the team knows who said what</label>
            <div className="rv-row">
              <input id="rv-name" value={typedName} maxLength={40} autoComplete="name" onChange={(e) => setTypedName(e.target.value)} />
              <button type="submit" className="rv-btn rv-btn--sm" disabled={!typedName.trim()}>
                Save
              </button>
            </div>
          </form>
        ) : null}
        <div className="rv-new">
          <label htmlFor="rv-new">
            Comment on <b>{anchor.label}</b>
          </label>
          <textarea
            id="rv-new"
            rows={3}
            value={text}
            disabled={!canPost}
            placeholder={piece.part === "email" || piece.part === "sheets" ? "What should change? Click a part of it first to point at that part." : "What should change?"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send(text);
            }}
          />
          <div className="rv-row">
            <button type="button" className="rv-btn" disabled={!text.trim() || busy || !canPost} onClick={() => send(text)}>
              Comment
            </button>
            <button type="button" className="rv-btn rv-btn--ok" disabled={busy || !canPost || !!block} title={block ? "Approve the whole piece: click outside the selected part first" : undefined} onClick={() => send(`Approved${text.trim() ? `: ${text.trim()}` : "."}`)}>
              Approve this {NOUN[piece.part]}
            </button>
          </div>
          {block ? (
            <p className="rv-hint">
              Pointing at one part.{" "}
              <button type="button" className="rv-link" onClick={() => setBlock(null)}>
                Comment on the whole {NOUN[piece.part]} instead
              </button>
            </p>
          ) : null}
          {error ? (
            <p className="rv-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <label className="rv-all">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show the whole project&apos;s comments ({(threads ?? []).length})
        </label>
        <ul className="rv-threads" aria-live="polite">
          {threads === undefined ? (
            <li className="rv-skel" aria-label="Loading comments">
              <i />
              <i />
            </li>
          ) : shown.length ? (
            shown.map((t) => {
              const i = pieces.findIndex((p) => p.part === t.anchor.part && p.id === (t.anchor.piece ?? null));
              const elsewhere = i >= 0 && i !== at;
              return (
                <ThreadView
                  key={t.id}
                  t={t}
                  pid={page.id}
                  label={labelOf(t)}
                  canPost={canPost}
                  onGo={
                    elsewhere || t.anchor.block
                      ? () => {
                          if (elsewhere) setAt(i);
                          setBlock(t.anchor.block);
                        }
                      : undefined
                  }
                />
              );
            })
          ) : (
            <li className="rv-none">No comments on this {NOUN[piece.part]} yet. Say what should change, or approve it.</li>
          )}
        </ul>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The door and the list                                               */
/* ------------------------------------------------------------------ */

type View = { at: "checking" } | { at: "locked"; error: string } | { at: "list"; projects: ReviewCard[] } | { at: "project"; page: PageDoc } | { at: "closed"; error: string } | { at: "down"; error: string };

export function ReviewApp() {
  const [view, setView] = useState<View>({ at: "checking" });
  const [name, setNameState] = useState("");
  const [code, setCode] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const nameRef = useRef("");

  const setName = (n: string) => {
    nameRef.current = n;
    setNameState(n);
    try {
      localStorage.setItem(NAME_KEY, n);
    } catch {
      /* private window: the name lasts for this visit */
    }
  };

  const open = useCallback(async (id: string | null, push = true) => {
    if (push) history.pushState(null, "", id ? `/review?p=${encodeURIComponent(id)}` : "/review");
    if (id) {
      const r = await call<{ page: PageDoc }>(`/api/review/${encodeURIComponent(id)}`);
      if (r.ok) setView({ at: "project", page: r.data.page });
      else if (r.status === 401) setView({ at: "locked", error: "" });
      else if (r.status === 404) setView({ at: "closed", error: r.error });
      else setView({ at: "down", error: r.error });
      return;
    }
    const r = await call<{ projects: ReviewCard[] }>("/api/review");
    if (r.ok) setView({ at: "list", projects: r.data.projects });
    else if (r.status === 401) setView({ at: "locked", error: "" });
    else setView({ at: "down", error: r.error });
  }, []);

  useEffect(() => {
    const n = readName();
    nameRef.current = n;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once, after the page is in the browser
    setNameState(n);
    setTyped(n);
    // Comments here need no cloud save, and carry the reviewer's name
    configureComments({ enabled: () => true, name: () => nameRef.current });
    const fromUrl = () => void open(new URLSearchParams(location.search).get("p"), false);
    fromUrl();
    window.addEventListener("popstate", fromUrl);
    return () => window.removeEventListener("popstate", fromUrl);
  }, [open]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    const r = await call<{ ok: true }>("/api/review", { method: "POST", body: JSON.stringify({ passcode: code }) });
    setBusy(false);
    if (!r.ok) {
      setView({ at: "locked", error: r.error });
      return;
    }
    if (typed.trim()) setName(typed.trim().slice(0, 40));
    setCode("");
    setView({ at: "checking" });
    void open(new URLSearchParams(location.search).get("p"), false);
  };

  return (
    <div className="rv">
      <header className="rv-top">
        <a href="/review" onClick={(e) => { e.preventDefault(); void open(null); }} aria-label="Agenics Studio review: all projects">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/agenics-logo-reversed-cyan.svg" alt="Agenics Labs" />
          <span>Review</span>
        </a>
        <span className="rv-top__spacer" />
        {name && view.at !== "locked" ? <span className="rv-top__who">Reviewing as {name}</span> : null}
        <a className="rv-top__link" href="/results">
          Results
        </a>
      </header>

      {view.at === "checking" ? (
        <div className="rv-list" aria-busy="true" aria-label="Loading">
          <div className="rv-skel rv-skel--cards">
            <i />
            <i />
            <i />
          </div>
        </div>
      ) : null}

      {view.at === "locked" ? (
        <form className="rv-door" onSubmit={signIn}>
          <h1>Review</h1>
          <p>See what the Figment team has put up for you, and say what should change.</p>
          <label htmlFor="rv-who">Your name</label>
          <input id="rv-who" value={typed} maxLength={40} autoComplete="name" onChange={(e) => setTyped(e.target.value)} />
          <label htmlFor="rv-code">Passcode</label>
          <input id="rv-code" type="password" value={code} autoComplete="current-password" onChange={(e) => setCode(e.target.value)} aria-describedby={view.error ? "rv-code-err" : undefined} />
          {view.error ? (
            <p id="rv-code-err" className="rv-error" role="alert">
              {view.error}
            </p>
          ) : null}
          <button type="submit" className="rv-btn" disabled={!code.trim() || busy}>
            {busy ? "Checking…" : "Open"}
          </button>
          <p className="rv-hint">It is the same passcode as the Results report.</p>
        </form>
      ) : null}

      {view.at === "list" ? (
        <main className="rv-list">
          <h1>Up for review</h1>
          {view.projects.length ? (
            <ul>
              {view.projects.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => void open(p.id)}>
                    <b>{p.name}</b>
                    <span>{[p.page ? "a web page" : "", p.emails ? `${p.emails} ${p.emails === 1 ? "email" : "emails"}` : "", p.sheets ? `${p.sheets} ${p.sheets === 1 ? "one-pager" : "one-pagers"}` : "", p.graphics ? `${p.graphics} ${p.graphics === 1 ? "graphic" : "graphics"}` : ""].filter(Boolean).join(", ")}</span>
                    <small>
                      Put up {new Date(p.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      {p.by ? ` by ${p.by}` : ""}
                    </small>
                    {p.open ? <i>{p.open} open {p.open === 1 ? "comment" : "comments"}</i> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rv-empty">
              <p>
                <b>Nothing is up for review right now.</b> When the team puts a project up, it shows here. They will tell you when.
              </p>
            </div>
          )}
        </main>
      ) : null}

      {view.at === "closed" || view.at === "down" ? (
        <div className="rv-empty">
          <h1>{view.at === "closed" ? "Not up for review" : "Something went wrong"}</h1>
          <p>{view.error}</p>
          <button type="button" className="rv-btn" onClick={() => void open(null)}>
            See what is up for review
          </button>
        </div>
      ) : null}

      {view.at === "project" ? <Project key={view.page.id} page={view.page} name={name} setName={setName} onBack={() => void open(null)} /> : null}
    </div>
  );
}
