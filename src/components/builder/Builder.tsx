"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { checkPage, leftToDo } from "@/lib/checks";
import { startCloud } from "@/lib/cloud";
import { ZOOM_STEPS, stepZoom } from "@/lib/devices";
import { downloadBrief, downloadHandoffZip, downloadArticleCode, downloadPageJson, downloadPostsCode, importPageJson } from "@/lib/exporters";
import { saveVersion } from "@/lib/history";
import { setSelectGuard, activePage, useBuilder } from "@/lib/store";
import type { Viewport } from "@/lib/types";
import "../page/page.css";
import "./builder.css";
import { usePageAdvice } from "./Advice";
import { Canvas } from "./Canvas";
import { SaveStatus } from "./CloudSave";
import { Inspector, SettingsStrip } from "./Inspector";
import { LeftPanel, NewPageDialog, type Tab } from "./LeftPanel";
import { ImageLibrary } from "./ImageLibrary";
import { Home, type OpenAt } from "./Home";
import { CampaignWorkspace } from "./campaign/CampaignWorkspace";
import { Palette } from "./Palette";
import { CommentsButton, CommentsDrawer } from "./Comments";
import { useComments } from "@/lib/comments";
import { useCloud } from "@/lib/cloud";
import { AlsoHere, PartMark, PeopleHere } from "./Presence";
import { here, maySelect, onYield, startPresence } from "@/lib/presence";
import { setUiSelectGuard } from "@/lib/email/ui";
import { HubWorkspace } from "./hub/HubWorkspace";
import { EmailWorkspace } from "./email/EmailWorkspace";
import { SheetWorkspace } from "./onepager/SheetWorkspace";
import { Tracker } from "./onepager/Tracker";
import { SocialWorkspace } from "./social/SocialWorkspace";
import { useEmailUi } from "@/lib/email/ui";
import { ShareDialog } from "./ShareDialog";
import { GuideMenu } from "./Guide";
import { Tour } from "./Tour";
import { rememberInProject, startsOnHome } from "@/lib/projects";
import { tourSeen, type TourId } from "@/lib/tour";
import { Icon } from "./ui";

/** Closes a menu on a click elsewhere or on Escape. */
function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function ExportMenu() {
  const page = useBuilder((s) => activePage(s));
  const addPage = useBuilder((s) => s.addPage);
  const toast = useBuilder((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const file = useRef<HTMLInputElement>(null);
  // While the menu is open the page under it is out of reach, for the keyboard as for the mouse
  useEffect(() => {
    if (!open) return;
    const under = [...document.querySelectorAll<HTMLElement>(".pb-rail, .pb-left, .pb-canvas, .pb-right")];
    under.forEach((el) => (el.inert = true));
    return () => under.forEach((el) => (el.inert = false));
  }, [open]);

  if (!page) return null;
  const run = (fn: () => unknown) => async () => {
    setOpen(false);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Export failed");
    }
  };

  return (
    <div className="pb-menu" ref={ref} data-tour="export">
      <button type="button" className="pb-btn pb-btn--cta" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="download" size={16} /> Export
      </button>
      {/* Behind the open menu, the page is covered: a click there closes it and touches nothing else */}
      {open ? <div className="pb-menu__scrim" aria-hidden="true" onMouseDown={() => setOpen(false)} /> : null}
      {open ? (
        <div className="pb-menu__list" role="menu">
          <button type="button" role="menuitem" onClick={run(() => downloadHandoffZip(page))}>
            Handoff package (.zip)
            <small>Brief, renamed images and the page file, ready for the website build</small>
          </button>
          <button type="button" role="menuitem" onClick={run(() => downloadBrief(page))}>
            Content brief (.md)
            <small>Every word, link and image, block by block</small>
          </button>
          {page.modules.some((m) => m.type === "arthead") ? (
            <button type="button" role="menuitem" onClick={run(() => downloadArticleCode(page))}>
              Article code (.html)
              <small>One paste for a code block: the post, its schema and the copy-link button</small>
            </button>
          ) : null}
          {page.modules.some((m) => m.type === "posts") ? (
            <button type="button" role="menuitem" onClick={run(() => downloadPostsCode(page))}>
              Post list code (.html)
              <small>One paste for a code block: every post, the filters and the search</small>
            </button>
          ) : null}
          <button type="button" role="menuitem" onClick={run(() => downloadPageJson(page))}>
            Page file (.json)
            <small>Send the page to someone, or open it in another browser</small>
          </button>
          <hr />
          <button type="button" role="menuitem" onClick={() => file.current?.click()}>
            Open a page file…
            <small>A .page.json someone sent you</small>
          </button>
        </div>
      ) : null}
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          setOpen(false);
          if (!f) return;
          try {
            const p = await importPageJson(f);
            addPage(p);
            toast(`Opened “${p.name}”`);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Import failed");
          }
        }}
      />
    </div>
  );
}


/** Zoom, guides and focus mode. The button shows the zoom on screen now. */
function ViewMenu() {
  const zoom = useBuilder((s) => s.zoom);
  const shown = useBuilder((s) => s.shownZoom);
  const setZoom = useBuilder((s) => s.setZoom);
  const showSpecs = useBuilder((s) => s.showSpecs);
  const toggleSpecs = useBuilder((s) => s.toggleSpecs);
  const focusMode = useBuilder((s) => s.focusMode);
  const setFocusMode = useBuilder((s) => s.setFocusMode);
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const pct = `${Math.round(shown * 100)}%`;
  const pick = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };
  const fixed = [0.5, 0.75, 1] as const;
  return (
    <div className="pb-menu" ref={ref} data-tour="view">
      <button
        type="button"
        className={`pb-topbtn pb-zoombtn ${showSpecs || focusMode ? "is-on" : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`View, zoom ${pct}`}
        title="Zoom, guides and focus mode"
        onClick={() => setOpen((o) => !o)}
      >
        {pct}
        <Icon name="chevronDown" size={14} />
      </button>
      {open ? (
        <div className="pb-menu__list pb-menu__list--view" role="menu">
          <button type="button" role="menuitem" disabled={shown >= 1} onClick={() => setZoom(stepZoom(shown, 1))}>
            Zoom in <kbd>⌘+</kbd>
          </button>
          <button type="button" role="menuitem" disabled={shown <= ZOOM_STEPS[0]} onClick={() => setZoom(stepZoom(shown, -1))}>
            Zoom out <kbd>⌘−</kbd>
          </button>
          <button type="button" role="menuitemradio" aria-checked={zoom === "fit"} onClick={pick(() => setZoom("fit"))}>
            Fit to screen <kbd>⌘0</kbd>
          </button>
          {fixed.map((z) => (
            <button key={z} type="button" role="menuitemradio" aria-checked={zoom === z} onClick={pick(() => setZoom(z))}>
              {Math.round(z * 100)}%{z === 1 ? <small>Actual size</small> : null}
            </button>
          ))}
          <hr />
          <button type="button" role="menuitemcheckbox" aria-checked={showSpecs} onClick={pick(toggleSpecs)}>
            Guides
            <small>The size limit on every text and image slot</small>
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={focusMode} onClick={pick(() => setFocusMode(!focusMode))}>
            Focus mode <kbd>{"⌘\\"}</kbd>
            <small>Hides the side panels so the page gets the whole screen</small>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function TopBar({ onReview, onShortcuts, onShare, onTour, touring, onHome, onJump }: { onReview: () => void; onShortcuts: () => void; onShare: () => void; onTour: (id: TourId, at?: number) => void; touring: boolean; onHome: () => void; onJump: () => void }) {
  const page = useBuilder((s) => activePage(s));
  const updatePage = useBuilder((s) => s.updatePage);
  const viewport = useBuilder((s) => s.viewport);
  const setViewport = useBuilder((s) => s.setViewport);
  const preview = useBuilder((s) => s.preview);
  const setPreview = useBuilder((s) => s.setPreview);
  const canUndo = useBuilder((s) => s.past.length > 0 && s.past[s.past.length - 1].pageId === s.activeId);
  const canRedo = useBuilder((s) => s.future.length > 0 && s.future[s.future.length - 1].pageId === s.activeId);
  const undo = useBuilder((s) => s.undo);
  const redo = useBuilder((s) => s.redo);
  const workspace = useEmailUi((s) => s.workspace);
  const setUi = useEmailUi((s) => s.set);
  const emailCount = page?.emails?.length ?? 0;
  const issues = useMemo(() => (page ? checkPage(page) : []), [page]);
  // Design tips count toward what is left, as Review shows them
  const tips = usePageAdvice();
  const { errors, todo } = leftToDo(issues, tips);
  const left = issues.length + tips.length;

  const vps: { id: Viewport; label: string }[] = [
    { id: "desktop", label: "Desktop" },
    { id: "tablet", label: "Tablet" },
    { id: "phone", label: "Phone" },
  ];

  // On a narrow screen the parts scroll sideways; the chosen one is kept in sight
  useEffect(() => {
    document.querySelector('.pb-worksw [aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [workspace]);

  return (
    <header className="pb-top pb-top--work">
      <div className="pb-top__main">
      <h1 className="sr-only">Agenics Studio{page ? `: ${page.name}` : ""}</h1>
      <button type="button" className="pb-brand" aria-label="Agenics Studio home: all projects" title="All projects" onClick={onHome}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/agenics-logo-reversed-cyan.svg" alt="" />
        <span>Studio</span>
      </button>
      {page ? (
        <span className="pb-docname">
          {/* Grows with the name, so the whole name shows */}
          <span className="pb-namefit" data-value={page.name || "Untitled"}>
            <input className="pb-pagename" value={page.name} aria-label="Page name" size={1} onChange={(e) => updatePage({ name: e.target.value })} />
          </span>
          <SaveStatus />
        </span>
      ) : null}
      {page ? (
        <div className="pb-seg pb-seg--dark pb-worksw" role="group" aria-label="Work on">
          <button
            type="button"
            data-ws="campaign" aria-pressed={workspace === "campaign"}
            title="The campaign, and every link that leaves this project"
            onClick={() => {
              setPreview(false);
              setUi({ workspace: "campaign", selected: null });
            }}
          >
            <Icon name="link" size={15} /> Campaign
            <PartMark part="campaign" />
            </button>
          <button type="button" data-ws="page" aria-pressed={workspace === "page"} onClick={() => setUi({ workspace: "page", selected: null })}>
            <Icon name="desktop" size={15} /> Page
            <PartMark part="page" />
            </button>
          <button
            type="button"
            data-ws="email" aria-pressed={workspace === "email"}
            onClick={() => {
              setPreview(false);
              setUi({ workspace: "email", selected: null });
            }}
          >
            <Icon name="note" size={15} /> Email{emailCount ? <span className="pb-worksw__n">{emailCount}</span> : null}
            <PartMark part="email" />
            </button>
          {/* One-pagers and the tracker show once a project has them, or from the Email tab's side */}
          {page.sheets?.length || workspace === "sheets" || emailCount ? (
            <button
              type="button"
              data-ws="sheets" aria-pressed={workspace === "sheets"}
              onClick={() => {
                setPreview(false);
                setUi({ workspace: "sheets", selected: null });
              }}
            >
              <Icon name="copy" size={15} /> One-pagers{page.sheets?.length ? <span className="pb-worksw__n">{page.sheets.length}</span> : null}
              <PartMark part="sheets" />
            </button>
          ) : null}
          {page.graphics?.length || workspace === "social" || emailCount || page.sheets?.length ? (
            <button
              type="button"
              data-ws="social" aria-pressed={workspace === "social"}
              onClick={() => {
                setPreview(false);
                setUi({ workspace: "social", selected: null });
              }}
            >
              <Icon name="image" size={15} /> Social{page.graphics?.length ? <span className="pb-worksw__n">{page.graphics.length}</span> : null}
              <PartMark part="social" />
            </button>
          ) : null}
          {page.tasks?.length || workspace === "tracker" ? (
            <button
              type="button"
              data-ws="tracker" aria-pressed={workspace === "tracker"}
              onClick={() => {
                setPreview(false);
                setUi({ workspace: "tracker", selected: null });
              }}
            >
              <Icon name="review" size={15} /> Tracker<span className="pb-worksw__n">{page.tasks?.length ?? 0}</span>
              <PartMark part="tracker" />
            </button>
          ) : null}
          {page.sheets?.length || workspace === "hub" ? (
            <button
              type="button"
              data-ws="hub" aria-pressed={workspace === "hub"}
              title="The page dealer reps open to get the one-pagers"
              onClick={() => {
                setPreview(false);
                setUi({ workspace: "hub", selected: null });
              }}
            >
              <Icon name="grid" size={15} /> Rep hub
              <PartMark part="hub" />
            </button>
          ) : null}
        </div>
      ) : null}
      <span className="pb-spacer" />
      <PeopleHere />
      <CommentsButton />
      <button type="button" className="pb-jump" aria-label="Jump to… ⌘K: any email, graphic, project or action" title="Jump to any email, graphic, project or action (⌘K)" onClick={onJump}>
        <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" />
          <path d="M13.5 13.5L17 17" />
        </svg>
        <span>Jump to…</span>
        <kbd>⌘K</kbd>
      </button>
      {!preview || workspace !== "page" ? (
        <>
          <button type="button" className="pb-topicon" aria-label="Undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={undo}>
            <Icon name="undo" />
          </button>
          <button type="button" className="pb-topicon" aria-label="Redo" title="Redo (⌘⇧Z)" disabled={!canRedo} onClick={redo}>
            <Icon name="redo" />
          </button>
        </>
      ) : null}
      <GuideMenu
        onStart={onTour}
        running={touring}
        more={(close) => (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close();
                onShortcuts();
              }}
            >
              Keyboard shortcuts
              <small>Press ? any time</small>
            </button>
            <a role="menuitem" href="/specs" target="_blank" rel="noreferrer" onClick={close}>
              Spec sheet and brand rules
              <small>Every block, limit, color and icon</small>
            </a>
            <a role="menuitem" href="/preview" target="_blank" rel="noreferrer" onClick={close}>
              Open preview in a new tab
              <small>The page as visitors will see it</small>
            </a>
          </>
        )}
      />
      </div>
      {/* The page's own tools sit under the bar, as each other workspace keeps its tools in its own bar */}
      {workspace === "page" ? (
        <div className="pb-tools" role="toolbar" aria-label="Page tools">
      <div className="pb-seg pb-seg--dark" role="group" aria-label="Screen size" data-tour="devices">
        {vps.map((v) => (
          <button key={v.id} type="button" aria-pressed={viewport === v.id} aria-label={v.label} title={v.label} onClick={() => setViewport(v.id)}>
            <Icon name={v.id} />
          </button>
        ))}
      </div>
      {!preview ? <ViewMenu /> : null}
      <AlsoHere part="page" piece={null} />
      <span className="pb-spacer" />
      {!preview ? (
        <>
          <button
            type="button"
            data-tour="review"
            className={`pb-topbtn pb-review ${errors ? "is-err" : left ? "is-warn" : "is-ok"}`}
            onClick={onReview}
            title="Review: what is left to do"
            aria-label={left ? `Review: ${errors ? `${errors} to fix` : `${todo} to finish`}` : "Review: ready"}
          >
            <Icon name="review" size={16} />
            {left ? (
              <>
                {errors || todo}
                <span className="pb-wide">{errors ? " to fix" : " to finish"}</span>
              </>
            ) : (
              "Ready"
            )}
          </button>
        </>
      ) : null}
      <button
        type="button"
        data-tour="preview"
        className={`pb-topbtn ${preview ? "is-on" : ""}`}
        aria-pressed={preview}
        aria-label={preview ? "Back to editing" : "Preview"}
        title={preview ? "Back to editing (P)" : "Preview (P)"}
        onClick={() => setPreview(!preview)}
      >
        <Icon name="eye" size={16} /> <span className={preview ? "" : "pb-mid"}>{preview ? "Back to editing" : "Preview"}</span>
      </button>
      <button
        type="button"
        data-tour="share"
        className={`pb-topbtn ${page?.share ? "is-shared" : ""}`}
        aria-label="Share"
        onClick={onShare}
        title={page?.share ? "This page has a preview link" : "Make a link anyone can view"}
      >
        <Icon name="link" size={16} /> <span className="pb-mid">Share</span>
      </button>
      <ExportMenu />
        </div>
      ) : null}
    </header>
  );
}

function Toast() {
  const toast = useBuilder((s) => s.toast);
  const clear = useBuilder((s) => s.clearToast);
  const undo = useBuilder((s) => s.undo);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clear, 6000);
    return () => clearTimeout(t);
  }, [toast, clear]);
  if (!toast) return null;
  return (
    <div className="pb-toast" role="status">
      <span>{toast.msg}</span>
      {toast.undo ? (
        <button type="button" onClick={undo}>
          Undo
        </button>
      ) : null}
      <button type="button" aria-label="Dismiss" onClick={clear}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Undo / redo", "⌘Z · ⌘⇧Z"],
  ["Select the block above / below", "↑ · ↓"],
  ["Move the selected block", "⌥↑ · ⌥↓"],
  ["Duplicate the selected block", "⌘D"],
  ["Copy / paste a block (works across pages)", "⌘C · ⌘V"],
  ["Delete the selected block", "Delete"],
  ["Bold / italic / link, while typing a paragraph", "⌘B · ⌘I · ⌘K"],
  ["Zoom in / out · fit to screen", "⌘+ · ⌘− · ⌘0"],
  ["Focus mode: hide the side panels", "⌘\\"],
  ["Actions for the selected block", "⇧F10"],
  ["Jump to any email, graphic, project or action", "⌘K"],
  ["Preview on / off", "P"],
  ["Comment on what is selected", "C"],
  ["Go to Campaign, Page, Email, One-pagers, Social, Tracker, Rep hub", "⌥1 to ⌥7"],
  ["Deselect · close", "Esc"],
  ["This list", "?"],
];

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => (e.key === "Escape" || e.key === "?") && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="pb-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pb-dialog pb-dialog--sm" role="dialog" aria-modal="true" aria-labelledby="ks-title">
        <div className="pb-dialog__head">
          <h2 id="ks-title">Keyboard shortcuts</h2>
          <button type="button" className="pb-mini" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <dl className="pb-keys">
          {SHORTCUTS.map(([what, keys]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>
                {keys.split(" · ").map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <p className="pb-dialog__sub">On Windows, use Ctrl for ⌘ and Alt for ⌥.</p>
      </div>
    </div>
  );
}

export function Builder() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("add");
  const [newPage, setNewPage] = useState(false);
  const [keys, setKeys] = useState(false);
  const commentsOpen = useComments((s) => s.open);
  const [jump, setJump] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [tour, setTour] = useState<TourId | null>(null);
  const [tourAt, setTourAt] = useState(0);
  const [tourRun, setTourRun] = useState(0);
  const [home, setHome] = useState(false);
  const workspace = useEmailUi((s) => s.workspace);
  // Where this tab is, for teammates: the project, the part, and the piece open in it
  const emailId = useEmailUi((s) => s.emailId);
  const sheetId = useEmailUi((s) => s.sheetId);
  const graphicId = useEmailUi((s) => s.graphicId);
  const pid = useBuilder((s) => s.activeId);
  const pageBlock = useBuilder((s) => s.selectedUid);
  const uiBlock = useEmailUi((s) => s.selected);
  const firstEmail = useBuilder((s) => activePage(s)?.emails?.[0]?.id);
  const firstSheet = useBuilder((s) => activePage(s)?.sheets?.[0]?.id);
  const firstGraphic = useBuilder((s) => activePage(s)?.graphics?.[0]?.id);
  useEffect(() => {
    if (!ready) return;
    const piece = workspace === "email" ? (emailId ?? firstEmail) : workspace === "sheets" ? (sheetId ?? firstSheet) : workspace === "social" ? (graphicId ?? firstGraphic) : null;
    // The block in hand is held: teammates see the name on it and cannot edit it until this tab moves on
    const block = workspace === "page" ? pageBlock : workspace === "email" || workspace === "sheets" ? uiBlock : null;
    here(home || !pid ? { pid: null, part: "home", piece: null, block: null } : { pid, part: workspace, piece: piece ?? null, block: block ?? null });
  }, [ready, home, pid, workspace, emailId, sheetId, graphicId, firstEmail, firstSheet, firstGraphic, pageBlock, uiBlock]);
  const preview = useBuilder((s) => s.preview);
  const panels = useBuilder((s) => s.panels);
  const focusMode = useBuilder((s) => s.focusMode);

  useEffect(() => {
    Promise.resolve(useBuilder.persist.rehydrate()).then(() => {
      useBuilder.getState().seedIfEmpty();
      // A new tab opens on Home; a reload while working stays in the project
      const onHome = startsOnHome();
      setHome(onHome);
      setReady(true);
      // With cloud save on, bring in the team's pages and keep this browser's changes going up
      void startCloud();
      // A block a teammate holds can't be selected here; if two take one at once, the later lets go
      setSelectGuard(maySelect);
      setUiSelectGuard(maySelect);
      onYield(() => {
        useBuilder.getState().select(null);
        useEmailUi.getState().set({ selected: null });
      });
      startPresence();
      // First visit in this browser: offer the tour of where they are (Home, or inside a project)
      if (onHome ? !tourSeen("home") : !tourSeen("studio")) setTour(onHome ? "home" : "studio");
    });
  }, []);

  // Automatic versions: when a page is opened, then every five minutes while it changes
  useEffect(() => {
    if (!ready) return;
    const opened = new Set<string>();
    const lastAuto: Record<string, number> = {};
    const check = () => {
      const page = activePage(useBuilder.getState());
      if (!page) return;
      if (!opened.has(page.id)) {
        opened.add(page.id);
        lastAuto[page.id] = Date.now();
        saveVersion(page, "Opened", true);
      } else if (Date.now() - (lastAuto[page.id] ?? 0) > 5 * 60 * 1000) {
        lastAuto[page.id] = Date.now();
        saveVersion(page, "Auto-saved", true);
      }
    };
    check();
    return useBuilder.subscribe((s, prev) => {
      if (s.activeId !== prev.activeId || s.savedAt !== prev.savedAt) check();
    });
  }, [ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      const s = useBuilder.getState();
      const mod = e.metaKey || e.ctrlKey;
      // ⌘K: jump to anything. While typing a paragraph on the page, ⌘K is still "make a link"
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k" && !t.isContentEditable) {
        e.preventDefault();
        setJump((j) => !j);
        return;
      }
      // C: comment on what is in hand
      if (!mod && !e.altKey && !typing && e.key.toLowerCase() === "c" && !document.querySelector(".pb-home, .pb-modal") && useComments.getState().open === false && ["syncing", "saved", "error", "offline"].includes(useCloud.getState().status)) {
        e.preventDefault();
        useComments.setState({ open: true });
        return;
      }
      // ⌥1 to ⌥6 go to a part of the project, from any part: Campaign, Page, Email, One-pagers, Social, Tracker
      if (e.altKey && !mod && !typing && /^Digit[1-7]$/.test(e.code) && !document.querySelector(".pb-home, .pb-modal")) {
        e.preventDefault();
        s.setPreview(false);
        useEmailUi.getState().set({ workspace: (["campaign", "page", "email", "sheets", "social", "tracker", "hub"] as const)[+e.code.slice(5) - 1], selected: null });
        return;
      }
      // In an email, only undo and redo come from here; the email editor has its own keys
      if (useEmailUi.getState().workspace !== "page" && !document.querySelector(".pb-home")) {
        if (!typing && mod && e.key.toLowerCase() === "z" && !document.querySelector(".pb-modal")) {
          e.preventDefault();
          if (e.shiftKey) s.redo();
          else s.undo();
        }
        return;
      }
      // Zoom and focus mode work everywhere, even while typing, as in design tools
      if (mod && !e.altKey && !s.preview && ["=", "+", "-", "_", "0"].includes(e.key)) {
        e.preventDefault();
        if (e.key === "0") s.setZoom("fit");
        else s.setZoom(stepZoom(s.shownZoom, e.key === "-" || e.key === "_" ? -1 : 1));
        return;
      }
      if (mod && e.key === "\\" && !s.preview) {
        e.preventDefault();
        s.setFocusMode(!s.focusMode);
        return;
      }
      if (typing) return;
      // Home has no page to act on
      if (document.querySelector(".pb-home")) return;
      // While a dialog or a menu is open, keys belong to it: arrows and Delete never act on the page
      if (document.querySelector(".pb-modal, .pb-ctxmenu, .pb-menu__list, .pb-more__menu, .pb-colormenu, .pb-tippop")) return;
      const sel = s.selectedUid;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && e.key.toLowerCase() === "d" && sel) {
        e.preventDefault();
        s.duplicateModule(sel);
      } else if (mod && e.key.toLowerCase() === "c" && sel && !window.getSelection()?.toString()) {
        e.preventDefault();
        s.copyBlock(sel);
      } else if (mod && e.key.toLowerCase() === "v" && !s.preview) {
        e.preventDefault();
        s.pasteBlock();
      } else if ((e.key === "Delete" || e.key === "Backspace") && sel && !s.preview) {
        e.preventDefault();
        s.removeModule(sel);
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && sel) {
        e.preventDefault();
        s.moveModule(sel, e.key === "ArrowUp" ? -1 : 1);
      } else if (!mod && !e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && sel && !s.preview) {
        e.preventDefault();
        s.selectAdjacent(e.key === "ArrowUp" ? -1 : 1);
      } else if (!mod && e.key.toLowerCase() === "p") {
        s.setPreview(!s.preview);
      } else if (e.key === "?") {
        setKeys(true);
      } else if (e.key === "Escape") {
        if (s.preview) s.setPreview(false);
        else s.select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Start a tour from anywhere: one for another place goes there first. */
  const startTour = (id: TourId = "page", at = 0) => {
    setKeys(false);
    setSharing(false);
    setNewPage(false);
    setJump(false);
    useComments.setState({ open: false });
    const s = useBuilder.getState();
    if (id === "home") {
      s.setPreview(false);
      rememberInProject(false);
      useEmailUi.getState().set({ homeView: "projects" });
      setHome(true);
    } else {
      if (!activePage(s)) return s.showToast("Start a project first. The tour shows you around inside it.");
      if (home) {
        rememberInProject(true);
        setHome(false);
      }
      if (id === "page") {
        // The page tour points at both panels: bring them back
        useEmailUi.getState().set({ workspace: "page", selected: null });
        s.setFocusMode(false);
        s.setPanel("left", true);
        s.setPanel("right", true);
      }
    }
    setTourAt(at);
    setTourRun((n) => n + 1); // a click while it runs starts it again from the top
    setTour(id);
  };

  const openProject = (id?: string, emailId?: string, at?: OpenAt) => {
    const s = useBuilder.getState();
    if (id) s.setActive(id);
    // A project that is only emails (or was just started as one) opens in the Email tab
    const page = activePage(useBuilder.getState());
    const emailOnly = !!page?.emails?.length && !page.modules.length;
    useEmailUi.getState().set({
      workspace: at?.workspace ?? (emailId || emailOnly ? "email" : "page"),
      emailId: emailId ?? null,
      sheetId: at?.sheetId ?? null,
      graphicId: at?.graphicId ?? null,
      selected: null,
      view: "desktop",
    });
    rememberInProject(true);
    setHome(false);
    // Opened from Home: the project starts at the top
    requestAnimationFrame(() => document.querySelector(".pb-canvas")?.scrollTo({ top: 0 }));
    if (!tourSeen("studio")) {
      setTourAt(0);
      setTour("studio");
    } else setTour(null);
  };
  const goHome = () => {
    setTourAt(0);
    setTour(tourSeen("home") ? null : "home");
    setSharing(false);
    setKeys(false);
    useBuilder.getState().setPreview(false);
    rememberInProject(false);
    useEmailUi.getState().set({ homeView: "projects" });
    setHome(true);
  };
  const goBrand = () => {
    goHome();
    useEmailUi.getState().set({ homeView: "brand" });
  };

  if (!ready) return <div className="pb-loading">Loading the page builder…</div>;

  if (home)
    return (
      <div className="pb pb--home">
        <Home onOpen={(id, at) => openProject(id, at?.emailId, at)} onNew={() => setNewPage(true)} onTour={startTour} touring={!!tour} />
        <Toast />
        {jump ? <Palette inProject={false} onGo={(id, at) => openProject(id, at?.emailId, at)} onClose={() => setJump(false)} actions={[{ label: "Brand library", hint: "Icons, logos, banners", run: goBrand }, { label: "New project", run: () => setNewPage(true) }]} /> : null}
        {newPage ? <NewPageDialog project onClose={() => setNewPage(false)} onCreated={(_, emailId) => openProject(undefined, emailId)} /> : null}
        {tour === "home" ? <Tour key={tourRun} id="home" at={tourAt} tab={tab} setTab={setTab} onClose={() => setTour(null)} /> : null}
      </div>
    );

  return (
    <div
      className={[
        "pb",
        workspace !== "page" && "pb--email",
        preview && "pb--preview",
        commentsOpen && "has-comments",
        focusMode && "pb--focus",
        (focusMode || !panels.left) && "pb--noleft",
        (focusMode || !panels.right) && "pb--noright",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <TopBar
        onJump={() => setJump(true)}
        onReview={() => {
          useBuilder.getState().select(null);
          setTab("review");
        }}
        onShortcuts={() => setKeys(true)}
        onShare={() => setSharing(true)}
        onTour={startTour}
        touring={!!tour}
        onHome={goHome}
      />
      {workspace === "email" ? (
        <EmailWorkspace />
      ) : workspace === "sheets" ? (
        <SheetWorkspace />
      ) : workspace === "social" ? (
        <SocialWorkspace />
      ) : workspace === "hub" ? (
        <HubWorkspace />
      ) : workspace === "campaign" ? (
        <CampaignWorkspace />
      ) : workspace === "tracker" ? (
        <Tracker />
      ) : (
        <>
          {!preview ? <LeftPanel tab={tab} setTab={setTab} onNewPage={() => setNewPage(true)} onHome={goHome} onTour={() => startTour("page")} touring={tour === "page"} /> : null}
          <Canvas />
          {preview || focusMode ? null : panels.right ? <Inspector /> : <SettingsStrip />}
        </>
      )}
      <Toast />
      {newPage ? <NewPageDialog onClose={() => setNewPage(false)} /> : null}
      <CommentsDrawer />
      {keys ? <ShortcutsDialog onClose={() => setKeys(false)} /> : null}
      {jump ? (
        <Palette
          inProject
          onGo={(id, at) => openProject(id, at?.emailId, at)}
          onClose={() => setJump(false)}
          actions={[
            { label: "All projects", run: goHome },
            { label: "Brand library", hint: "Icons, logos, banners", run: goBrand },
            { label: "Share a preview link", run: () => setSharing(true) },
            { label: "Keyboard shortcuts", hint: "?", run: () => setKeys(true) },
          ]}
        />
      ) : null}
      {sharing ? <ShareDialog onClose={() => setSharing(false)} /> : null}
      <ImageLibrary />
      {tour && tour !== "home" ? <Tour key={tourRun} id={tour} at={tourAt} tab={tab} setTab={setTab} onClose={() => setTour(null)} onMore={(next) => startTour(next)} /> : null}
    </div>
  );
}
