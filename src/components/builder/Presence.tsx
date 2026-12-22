"use client";

import { useMemo } from "react";
import { useEmailUi, type Workspace } from "@/lib/email/ui";
import { byPerson, initials, partWord, toneFor, usePresence, type Person } from "@/lib/presence";
import { activePage, useBuilder } from "@/lib/store";
import type { PageDoc } from "@/lib/types";

/** The name of the piece a person has open, when it is one of this project's. */
function pieceName(page: PageDoc | undefined, p: Person): string {
  if (!page || !p.piece) return "";
  const hit = p.part === "email" ? page.emails?.find((e) => e.id === p.piece) : p.part === "sheets" ? page.sheets?.find((s) => s.id === p.piece) : p.part === "social" ? page.graphics?.find((g) => g.id === p.piece) : undefined;
  return hit?.name ?? "";
}

/** "Harmony is editing in Email: Rep 03…" */
export function whereLine(page: PageDoc | undefined, p: Person): string {
  const piece = pieceName(page, p);
  return `${p.name}${p.role === "client" ? " (client)" : ""} is ${p.act ? "editing " : p.role === "client" ? "reviewing " : ""}${partWord(p.part)}${piece ? `: ${piece}` : ""}`;
}

function Face({ p, small }: { p: Person; small?: boolean }) {
  return (
    <span className={`pb-face ${small ? "pb-face--sm" : ""} ${p.act ? "is-act" : ""} ${p.role === "client" ? "is-client" : ""}`} style={{ background: toneFor(p.who) }} aria-hidden="true">
      {initials(p.name)}
    </span>
  );
}

const useHere = (pid: string | undefined) => {
  const people = usePresence((s) => s.people);
  return pid ? byPerson(people.filter((p) => p.pid === pid)) : [];
};

/** In the bar: who else is in this project. A face goes to where that person is. */
export function PeopleHere() {
  const page = useBuilder((s) => activePage(s));
  const here = useHere(page?.id);
  if (!page || !here.length) return null;
  const go = (p: Person) => {
    if (p.part === "home") return;
    useBuilder.getState().setPreview(false);
    useEmailUi.getState().set({ workspace: p.part as Workspace, selected: null, ...(p.part === "email" && p.piece ? { emailId: p.piece } : {}), ...(p.part === "sheets" && p.piece ? { sheetId: p.piece } : {}), ...(p.part === "social" && p.piece ? { graphicId: p.piece } : {}) });
  };
  const shown = here.slice(0, 4);
  return (
    <div className="pb-people" role="group" aria-label={`${here.length} ${here.length === 1 ? "other person" : "other people"} in this project`}>
      {shown.map((p) => (
        <button key={p.sid} type="button" className="pb-people__one" aria-label={`${whereLine(page, p)}. Go there.`} title={`${whereLine(page, p)}. Click to go there.`} onClick={() => go(p)}>
          <Face p={p} />
        </button>
      ))}
      {here.length > shown.length ? (
        <span className="pb-people__more" title={here.slice(shown.length).map((p) => whereLine(page, p)).join("\n")}>
          +{here.length - shown.length}
        </span>
      ) : null}
      <span className="sr-only" role="status">
        {here.map((p) => whereLine(page, p)).join(". ")}
      </span>
    </div>
  );
}

/** On a part's tab: a mark when someone else is in that part. */
export function PartMark({ part }: { part: Workspace }) {
  const pid = useBuilder((s) => s.activeId) ?? undefined;
  const here = useHere(pid).filter((p) => p.part === part);
  if (!here.length) return null;
  return <i className="pb-partmark" title={`${here.map((p) => p.name).join(", ")} ${here.length === 1 ? "is" : "are"} here`} aria-label={`${here.map((p) => p.name).join(", ")} ${here.length === 1 ? "is" : "are"} here`} role="img" />;
}

/** In a list of emails, one-pagers or graphics: the faces of whoever has that one open. */
export function PieceFaces({ part, piece }: { part: Workspace; piece: string }) {
  const pid = useBuilder((s) => s.activeId) ?? undefined;
  const here = useHere(pid).filter((p) => p.part === part && p.piece === piece);
  if (!here.length) return null;
  return (
    <span className="pb-piecefaces" title={here.map((p) => `${p.name}${p.act ? " is editing this" : " has this open"}`).join(", ")}>
      {here.slice(0, 3).map((p) => (
        <Face key={p.sid} p={p} small />
      ))}
      <span className="sr-only">{here.map((p) => `${p.name}${p.act ? " is editing this" : " has this open"}`).join(", ")}</span>
    </span>
  );
}

/** Over the piece in hand: said plainly when someone else is in it too. */
export function AlsoHere({ part, piece }: { part: Workspace; piece: string | null }) {
  const pid = useBuilder((s) => s.activeId) ?? undefined;
  const here = useHere(pid).filter((p) => p.part === part && (piece === null || p.piece === piece));
  if (!here.length) return null;
  const names = here.map((p) => p.name);
  const list = names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join(" and ");
  const editing = here.some((p) => p.act);
  return (
    <p className={`pb-also ${editing ? "is-act" : ""}`} role="status">
      <span className="pb-also__faces">
        {here.slice(0, 3).map((p) => (
          <Face key={p.sid} p={p} small />
        ))}
      </span>
      <span>
        <b>{list}</b> {here.length === 1 ? "is" : "are"} {editing ? "editing" : "in"} this too. Their saves show up here in a few seconds.
      </span>
    </p>
  );
}

/** On a project's card on Home. */
export function CardFaces({ pid }: { pid: string }) {
  const here = useHere(pid);
  if (!here.length) return null;
  const names = here.map((p) => p.name).join(", ");
  return (
    <span className="pb-cardfaces" title={`In it now: ${names}`}>
      {here.slice(0, 4).map((p) => (
        <Face key={p.sid} p={p} small />
      ))}
      <span>{here.length === 1 ? `${names} is in it now` : `${here.length} people in it now`}</span>
    </span>
  );
}

/** The blocks teammates hold in this piece: block id to the holder's name. Stable while nothing changes. */
export function useHeld(part: Workspace, piece: string | null): Record<string, string> {
  const pid = useBuilder((s) => s.activeId);
  const key = usePresence((s) =>
    s.people
      .filter((p) => p.role === "team" && p.block && p.pid === pid && p.part === part && (p.piece ?? null) === piece)
      .map((p) => `${p.block}\u0000${p.name}`)
      .sort()
      .join("\u0001"),
  );
  return useMemo(() => Object.fromEntries(key ? key.split("\u0001").map((x) => x.split("\u0000") as [string, string]) : []), [key]);
}
