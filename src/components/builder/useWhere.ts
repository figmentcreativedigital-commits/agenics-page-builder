"use client";

import { useEmailUi, type Workspace } from "@/lib/email/ui";
import { activePage, useBuilder } from "@/lib/store";

/** What is in hand right now: the project, the part of it, the piece open there and the block selected. */
export function useWhere(): { pid: string | null; part: Workspace; piece: string | null; block: string | null } {
  const pid = useBuilder((s) => s.activeId);
  const part = useEmailUi((s) => s.workspace);
  const emailId = useEmailUi((s) => s.emailId);
  const sheetId = useEmailUi((s) => s.sheetId);
  const graphicId = useEmailUi((s) => s.graphicId);
  const uiBlock = useEmailUi((s) => s.selected);
  const pageBlock = useBuilder((s) => s.selectedUid);
  const firstEmail = useBuilder((s) => activePage(s)?.emails?.[0]?.id);
  const firstSheet = useBuilder((s) => activePage(s)?.sheets?.[0]?.id);
  const firstGraphic = useBuilder((s) => activePage(s)?.graphics?.[0]?.id);
  const piece = part === "email" ? (emailId ?? firstEmail) : part === "sheets" ? (sheetId ?? firstSheet) : part === "social" ? (graphicId ?? firstGraphic) : null;
  const block = part === "page" ? pageBlock : part === "email" || part === "sheets" ? uiBlock : null;
  return { pid, part, piece: piece ?? null, block: block ?? null };
}
