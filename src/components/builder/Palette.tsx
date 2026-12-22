"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useBuilder } from "@/lib/store";
import type { PageDoc } from "@/lib/types";
import type { OpenAt } from "./Home";

export interface PaletteAction {
  label: string;
  hint?: string;
  run: () => void;
}

interface Row {
  key: string;
  group: string;
  kind: string;
  label: string;
  sub?: string;
  /** More words to find it by: an email's subject, a graphic's headline. */
  find?: string;
  run: () => void;
}

const PARTS: { label: string; workspace: NonNullable<OpenAt["workspace"]>; keys: string }[] = [
  { label: "Campaign", workspace: "campaign", keys: "⌥1" },
  { label: "Page", workspace: "page", keys: "⌥2" },
  { label: "Email", workspace: "email", keys: "⌥3" },
  { label: "One-pagers", workspace: "sheets", keys: "⌥4" },
  { label: "Social", workspace: "social", keys: "⌥5" },
  { label: "Tracker", workspace: "tracker", keys: "⌥6" },
  { label: "Rep hub", workspace: "hub", keys: "⌥7" },
];

/** Every word typed must be somewhere in the row. */
const matches = (q: string, hay: string) => {
  const h = hay.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => h.includes(w));
};

function rowsFor(pages: PageDoc[], activeId: string | null, inProject: boolean, q: string, go: (id: string, at?: OpenAt) => void, actions: PaletteAction[]): Row[] {
  const out: Row[] = [];
  const here = pages.find((p) => p.id === activeId);
  if (inProject && here) for (const p of PARTS) out.push({ key: `part:${p.workspace}`, group: "Go to", kind: p.keys, label: p.label, sub: here.name, run: () => go(here.id, { workspace: p.workspace }) });
  for (const a of actions) out.push({ key: `act:${a.label}`, group: "Do", kind: a.hint ?? "", label: a.label, run: a.run });
  // This project's pieces first, then every other project's
  const order = [...pages].sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : b.updatedAt - a.updatedAt));
  for (const p of order) {
    const where = p.id === activeId && inProject ? "In this project" : p.name || "Untitled";
    const group = p.id === activeId && inProject ? "In this project" : "Other projects";
    if (group === "Other projects") out.push({ key: `proj:${p.id}`, group: "Projects", kind: "Project", label: p.name || "Untitled", run: () => go(p.id) });
    for (const e of p.emails ?? []) out.push({ key: `e:${e.id}`, group, kind: "Email", label: e.name || "Untitled email", sub: where, find: `${e.subject} ${e.preview}`, run: () => go(p.id, { workspace: "email", emailId: e.id }) });
    for (const s of p.sheets ?? []) out.push({ key: `s:${s.id}`, group, kind: "One-pager", label: s.name || "Untitled one-pager", sub: where, find: s.audience, run: () => go(p.id, { workspace: "sheets", sheetId: s.id }) });
    for (const g of p.graphics ?? []) out.push({ key: `g:${g.id}`, group, kind: "Graphic", label: g.name || "Untitled graphic", sub: where, find: `${g.big} ${g.caption}`, run: () => go(p.id, { workspace: "social", graphicId: g.id }) });
  }
  const query = q.trim();
  const hit = query ? out.filter((r) => matches(query, `${r.label} ${r.kind} ${r.sub ?? ""} ${r.find ?? ""}`)) : out.filter((r) => r.group === "Go to" || r.group === "Do" || r.group === "Projects");
  // A few of each, so one long list never hides the rest
  const seen: Record<string, number> = {};
  return hit.filter((r) => (seen[r.group] = (seen[r.group] ?? 0) + 1) <= 8);
}

/**
 * Jump to anything: a part of this project, any email, one-pager or graphic in any project,
 * or an action. Type a few letters, arrow to it, Enter. Opens with ⌘K.
 */
export function Palette({ inProject, onGo, onClose, actions }: { inProject: boolean; onGo: (id: string, at?: OpenAt) => void; onClose: () => void; actions: PaletteAction[] }) {
  const pages = useBuilder((s) => s.pages);
  const activeId = useBuilder((s) => s.activeId);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const rows = useMemo(() => rowsFor(pages, activeId, inProject, q, onGo, actions), [pages, activeId, inProject, q, onGo, actions]);
  const cur = Math.min(at, Math.max(0, rows.length - 1));

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [cur]);

  const pick = (r: Row | undefined) => {
    if (!r) return;
    onClose();
    r.run();
  };

  return (
    <div className="pb-modal pb-jumpwrap" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pb-jumpbox" role="dialog" aria-modal="true" aria-label="Jump to anything">
        <input
          className="pb-jumpbox__in"
          role="combobox"
          aria-expanded="true"
          aria-controls="pb-jump-list"
          aria-activedescendant={rows[cur] ? `pb-jump-${cur}` : undefined}
          aria-label="Jump to an email, one-pager, graphic, project or action"
          placeholder="Jump to an email, a graphic, a project…"
          autoFocus
          spellCheck={false}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setAt(Math.min(rows.length - 1, cur + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setAt(Math.max(0, cur - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              pick(rows[cur]);
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }
          }}
        />
        <ul className="pb-jumpbox__list" id="pb-jump-list" role="listbox" aria-label="Results" ref={list}>
          {rows.map((r, i) => (
            <li
              key={r.key}
              id={`pb-jump-${i}`}
              role="option"
              aria-selected={i === cur}
              className={i === 0 || rows[i - 1].group !== r.group ? "is-first" : ""}
              data-group={r.group}
              onMouseMove={() => i !== cur && setAt(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(r);
              }}
            >
              <span className="pb-jumpbox__label">
                <b>{r.label}</b>
                {r.sub ? <small>{r.sub}</small> : null}
              </span>
              <span className="pb-jumpbox__kind">{r.kind}</span>
            </li>
          ))}
        </ul>
        <p className="pb-jumpbox__foot" role="status">
          {rows.length ? (
            <>
              <kbd>↑</kbd> <kbd>↓</kbd> to move, <kbd>Enter</kbd> to open, <kbd>Esc</kbd> to close
            </>
          ) : (
            `Nothing matches “${q.trim()}”. Try part of a name.`
          )}
        </p>
      </div>
    </div>
  );
}
