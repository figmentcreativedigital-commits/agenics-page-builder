"use client";

import { EmailThumb } from "./email/EmailThumb";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageRenderer } from "@/components/page/PageRenderer";
import { useCloud } from "@/lib/cloud";
import { hubTopUp, isStudioFile, projectFromStudio } from "@/lib/email/studio-import";
import { useEmailUi, type Workspace } from "@/lib/email/ui";
import { BrandLibrary } from "./BrandLibrary";
import { CardFaces } from "./Presence";
import { CardNotes, useHomeCounts } from "./Comments";
import { importPageJson } from "@/lib/exporters";
import { HOME_DEFAULT, KINDS, PRODUCT_LINES, contentsOf, homeList, notStarted, productLineLabel, productLineOf, type HomeFilter } from "@/lib/projects";
import { useBuilder } from "@/lib/store";
import type { PageDoc, ProductLine } from "@/lib/types";
import { SaveStatus } from "./CloudSave";
import { GuideMenu } from "./Guide";
import type { TourId } from "@/lib/tour";
import { Icon } from "./ui";

const day = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** The top of the page as it looks, drawn small. Drawn once the card scrolls into view. */
function Thumb({ page }: { page: PageDoc }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [scale, setScale] = useState(0.2);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / 1280);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setSeen(true), { rootMargin: "200px" });
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);
  const top = useMemo(() => ({ ...page, modules: page.modules.slice(0, 2) }), [page]);
  return (
    <div className="pb-home__thumb" ref={box} aria-hidden="true" inert>
      {seen && !page.modules.length && page.emails?.length ? (
        <EmailThumb email={page.emails[0]} className="pb-home__emailthumb" />
      ) : seen && page.modules.length ? (
        <div className="pb-home__thumbpage" style={{ transform: `scale(${scale})` }}>
          <PageRenderer page={top} editing={false} specs={false} />
        </div>
      ) : (
        <span className="pb-home__thumbempty">{page.modules.length ? "" : "Empty page"}</span>
      )}
    </div>
  );
}

function CardMenu({ page, onClose }: { page: PageDoc; onClose: () => void }) {
  const dup = useBuilder((s) => s.duplicatePage);
  const del = useBuilder((s) => s.deletePage);
  const setLine = useBuilder((s) => s.setProductLine);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    ref.current?.querySelector<HTMLElement>("[role=menuitem], [role=menuitemradio]")?.focus();
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const pick = (line: ProductLine | null) => {
    setLine(page.id, line);
    onClose();
  };
  return (
    <div className="pb-menu__list pb-home__menu" role="menu" ref={ref} aria-label={`More for ${page.name}`}>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          dup(page.id);
          onClose();
        }}
      >
        Duplicate
      </button>
      <hr />
      <p className="pb-home__menuhead">Product line</p>
      {PRODUCT_LINES.map((l) => (
        <button key={l.id} type="button" role="menuitemradio" aria-checked={page.productLine === l.id} onClick={() => pick(l.id)}>
          {l.label}
        </button>
      ))}
      <button type="button" role="menuitemradio" aria-checked={!page.productLine} onClick={() => pick(null)}>
        From the page
        <small>{productLineOf({ ...page, productLine: undefined }) ? productLineLabel(productLineOf({ ...page, productLine: undefined })) : "None found"}</small>
      </button>
      <hr />
      {confirm ? (
        <>
          <p className="pb-home__menuhead">Delete “{page.name}”? Teammates with cloud save lose it too.</p>
          <button
            type="button"
            role="menuitem"
            className="is-danger"
            onClick={() => {
              del(page.id);
              onClose();
            }}
          >
            Yes, delete
          </button>
          <button type="button" role="menuitem" onClick={() => setConfirm(false)}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" role="menuitem" className="is-danger" onClick={() => setConfirm(true)}>
          Delete…
        </button>
      )}
    </div>
  );
}

/** Where in a project to land: a workspace, and the email, one-pager or graphic to show there. */
export interface OpenAt {
  workspace?: Workspace;
  emailId?: string;
  sheetId?: string;
  graphicId?: string;
}
type Open = (id: string, at?: OpenAt) => void;

/** One email, one-pager or graphic, wherever it lives. */
interface Item {
  key: string;
  title: string;
  sub: string;
  page: PageDoc;
  at: OpenAt;
}

/** Every email, one-pager or graphic in these projects, so the work itself shows on Home and not only the project that holds it. */
function itemsOf(pages: PageDoc[], kind: HomeFilter["kind"], query: string): Item[] {
  const out: Item[] = [];
  for (const page of pages) {
    if (kind === "email") for (const e of page.emails ?? []) out.push({ key: e.id, title: e.name || "Untitled email", sub: e.subject, page, at: { workspace: "email", emailId: e.id }});
    if (kind === "onepager") for (const s of page.sheets ?? []) out.push({ key: s.id, title: s.name || "Untitled one-pager", sub: s.audience, page, at: { workspace: "sheets", sheetId: s.id }});
    if (kind === "social") for (const g of page.graphics ?? []) out.push({ key: g.id, title: g.name || "Untitled graphic", sub: g.big, page, at: { workspace: "social", graphicId: g.id }});
  }
  const q = query.trim().toLowerCase();
  // Kept in each project's own order (a sequence stays a sequence); projects go newest or oldest first
  const order = new Map(pages.map((p, i) => [p.id, i]));
  return out.filter((i) => !q || `${i.title} ${i.sub} ${i.page.name}`.toLowerCase().includes(q)).sort((a, b) => (order.get(a.page.id) ?? 0) - (order.get(b.page.id) ?? 0));
}

/** What the Studio makes. Each is also the filter for it, so the page explains itself with its own controls. */
const MAKES: { id: HomeFilter["kind"]; label: string; desc: string; icon: "grid" | "desktop" | "note" | "copy" | "image" }[] = [
  { id: "all", label: "All projects", desc: "Every project, newest first.", icon: "grid" },
  { id: "page", label: "Web pages", desc: "Built from approved blocks.", icon: "desktop" },
  { id: "email", label: "Emails", desc: "On brand, checked, ready to send.", icon: "note" },
  { id: "onepager", label: "One-pagers", desc: "Print-ready sheets for reps.", icon: "copy" },
  { id: "social", label: "Social graphics", desc: "Sized for LinkedIn and Instagram.", icon: "image" },
];

/** What comes with every piece, for someone deciding whether this is where the work should happen. */
const BUILT_IN: { label: string; desc: string; icon: "check" | "link" | "review" | "eye" }[] = [
  { label: "Brand built in", desc: "Agenics colors, type and approved art.", icon: "check" },
  { label: "Every link tracked", desc: "Name the campaign once.", icon: "link" },
  { label: "Made together", desc: "Team save, who is here, comments.", icon: "review" },
  { label: "Client review", desc: "Clients read, comment and approve.", icon: "eye" },
];

function Card({ page, onOpen, first = false }: { page: PageDoc; onOpen: Open; first?: boolean }) {
  const [menu, setMenu] = useState(false);
  const line = productLineOf(page);
  const kinds = contentsOf(page);
  const tracked = page.tracking?.links.length ?? 0;
  return (
    <li className="pb-home__card" data-tour={first ? "home-card" : undefined}>
      {/* The picture opens the project by mouse; the name is the button for keyboards and screen readers */}
      <div className="pb-home__open" onClick={() => onOpen(page.id)}>
        <Thumb page={page} />
      </div>
      <div className="pb-home__info">
        <button type="button" className="pb-home__name" onClick={() => onOpen(page.id)}>
          {page.name || "Untitled"}
        </button>
        <small className="pb-home__meta">
          Edited {day(page.updatedAt)}
          {page.editedBy ? ` by ${page.editedBy}` : ""}
        </small>
        <CardFaces pid={page.id} />
        <CardNotes pid={page.id} />
        <span className="pb-home__chips">
          {line ? <span className="pb-chip pb-chip--line">{productLineLabel(line)}</span> : null}
          {kinds.map((k) =>
            k === "page" ? (
              <span key={k} className="pb-chip">
                {KINDS.find((x) => x.id === k)?.label}
              </span>
            ) : (
            <button key={k} type="button" className="pb-chip pb-chip--go" title="Open these" onClick={() => onOpen(page.id, { workspace: k === "email" ? "email" : k === "onepager" ? "sheets" : "social" })}>
              {k === "email"
                ? `${page.emails?.length} ${page.emails?.length === 1 ? "email" : "emails"}`
                : k === "onepager"
                  ? `${page.sheets?.length} ${page.sheets?.length === 1 ? "one-pager" : "one-pagers"}`
                  : k === "social"
                    ? `${page.graphics?.length} ${page.graphics?.length === 1 ? "graphic" : "graphics"}`
                  : KINDS.find((x) => x.id === k)?.label}
            </button>
            ),
          )}
          {page.tasks?.length ? (
            <button type="button" className="pb-chip pb-chip--go" title="Open the tracker" onClick={() => onOpen(page.id, { workspace: "tracker" })}>
              {page.tasks.length} to track
            </button>
          ) : null}
          {notStarted(page) ? <span className="pb-chip pb-chip--muted">Not started</span> : null}
          {tracked ? <span className="pb-chip">{tracked === 1 ? "1 tracked link" : `${tracked} tracked links`}</span> : null}
          {page.share ? <span className="pb-chip">Shared</span> : null}
        </span>
      </div>
      <div className="pb-home__more">
        <button type="button" className="pb-topicon pb-topicon--light" aria-label={`More for ${page.name}`} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <Icon name="more" />
        </button>
        {menu ? <CardMenu page={page} onClose={() => setMenu(false)} /> : null}
      </div>
    </li>
  );
}

/**
 * Home: every project, as cards. Opens on everything, newest first, every time; the editor
 * remembers zoom and panels, Home never remembers a filter (a remembered filter makes work
 * look missing).
 */
export function Home({ onOpen, onNew, onTour, touring = false }: { onOpen: Open; onNew: () => void; onTour: (id: TourId, at?: number) => void; touring?: boolean }) {
  const pages = useBuilder((s) => s.pages);
  const addPage = useBuilder((s) => s.addPage);
  const showToast = useBuilder((s) => s.showToast);
  const cloud = useCloud((s) => s.status);
  const [f, setF] = useState<HomeFilter>(HOME_DEFAULT);
  const file = useRef<HTMLInputElement>(null);
  const list = useMemo(() => homeList(pages, f), [pages, f]);
  // Emails, One-pagers and Social graphics show the pieces themselves, from every project
  const byItem = f.kind === "email" || f.kind === "onepager" || f.kind === "social";
  const items = useMemo(() => (byItem ? itemsOf(homeList(pages, { ...f, query: "" }), f.kind, f.query) : []), [pages, f, byItem]);
  const itemWord = KINDS.find((k) => k.id === f.kind)?.plural.toLowerCase() ?? "items";
  useHomeCounts();
  const homeView = useEmailUi((s) => s.homeView);
  const setHomeView = (homeView: "projects" | "brand") => useEmailUi.getState().set({ homeView });
  const lines = PRODUCT_LINES.filter((l) => pages.some((p) => productLineOf(p) === l.id));
  const counts: Record<HomeFilter["kind"], number> = useMemo(
    () => ({
      all: pages.length,
      page: pages.filter((p) => p.modules.length > 0).length,
      email: pages.reduce((n, p) => n + (p.emails?.length ?? 0), 0),
      onepager: pages.reduce((n, p) => n + (p.sheets?.length ?? 0), 0),
      social: pages.reduce((n, p) => n + (p.graphics?.length ?? 0), 0),
    }),
    [pages],
  );
  const filtered = f.kind !== "all" || f.line !== "all" || f.query.trim() !== "";

  return (
    <div className="pb-home">
      <header className="pb-top pb-home__top">
        <span className="pb-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/agenics-logo-reversed-cyan.svg" alt="Agenics Labs" />
          <span>Studio</span>
        </span>
        <SaveStatus />
        <div className="pb-seg pb-seg--dark pb-worksw" role="group" aria-label="Hub" data-tour="home-switch">
          <button type="button" aria-pressed={homeView === "projects"} onClick={() => setHomeView("projects")}>
            Projects
          </button>
          <button type="button" aria-pressed={homeView === "brand"} title="Icons, illustrations, logos and email banners" onClick={() => setHomeView("brand")}>
            Brand library
          </button>
        </div>
        <span className="pb-spacer" />
        <GuideMenu onStart={onTour} label running={touring} />
        <a className="pb-topbtn" data-tour="home-results" href="/results" aria-label="Results" title="The performance report, behind its passcode">
          <Icon name="eye" size={16} /> <span className="pb-mid">Results</span>
        </a>
        <button type="button" className="pb-topbtn" data-tour="home-open" aria-label="Open a page file" title="Open a .page.json someone sent you, or a Content Studio project file" onClick={() => file.current?.click()}>
          <Icon name="download" size={16} /> <span className="pb-mid">Open a page file</span>
        </button>
        <button type="button" className="pb-btn pb-btn--cta" data-tour="home-new" onClick={onNew}>
          <Icon name="plus" size={16} /> New project
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            try {
              // A Content Studio project file brings in the rep emails; anything else is a page file
              const parsed = await picked.text().then(JSON.parse).catch(() => null);
              if (isStudioFile(parsed)) {
                const got = projectFromStudio(parsed);
                // The same file opened twice would make a second copy of everything, so open the one that is here
                const names = new Set(got.page.emails?.map((e) => e.name));
                const have = pages.find((p) => p.name === got.page.name && (p.emails?.length ?? 0) > 0 && (p.emails ?? []).filter((e) => names.has(e.name)).length >= names.size / 2);
                if (have) {
                  // Nothing is added twice, but the file can fill in what the project lacks for the rep hub
                  const up = hubTopUp(have, got.page);
                  if (up.filled || up.hub) {
                    onOpen(have.id, { workspace: "hub" });
                    const st = useBuilder.getState();
                    if (up.filled) st.editSheets(() => up.sheets);
                    if (up.hub) st.setHub(up.hub);
                    showToast(`“${have.name}” is already here. Nothing was added twice; the rep hub details were filled in for ${up.filled} ${up.filled === 1 ? "one-pager" : "one-pagers"}.`);
                    return;
                  }
                  onOpen(have.id, { workspace: "email" });
                  showToast(`“${have.name}” is already here, so it was opened and nothing was added. To bring the file in fresh, delete or rename that project first.`);
                  return;
                }
                onOpen(addPage(got.page));
                const more = [got.sheets ? `${got.sheets} one-pagers` : "", got.graphics ? `${got.graphics} social graphics` : "", got.tasks ? `${got.tasks} tracker items` : ""].filter(Boolean);
                showToast(`Brought in ${[`${got.emails} emails`, ...more].join(", ").replace(/, ([^,]*)$/, " and $1")} from the Content Studio.`);
                return;
              }
              onOpen(addPage(await importPageJson(picked)));
            } catch (err) {
              showToast(err instanceof Error ? err.message : "That file could not be opened.");
            }
          }}
        />
      </header>
      {homeView === "brand" ? (
        <BrandLibrary />
      ) : (
      <main className="pb-home__main">
        <div className="pb-home__head">
          <h1>What are we making?</h1>
          <p>
            On-brand marketing for Agenics Labs.{" "}
            {cloud === "saved" || cloud === "syncing" ? "Everything the team has made is saved to the cloud." : "Everything here is saved in this browser."}{" "}
            <button type="button" className="pb-home__tourlink" onClick={() => onTour("home")}>
              New here? Take the 1-minute tour
            </button>
          </p>
        </div>
        {KINDS.length > 1 ? (
          <div className="pb-home__makes" role="group" aria-label="Show" data-tour="home-makes">
            {MAKES.map((k) => (
              <button key={k.id} type="button" aria-pressed={f.kind === k.id} onClick={() => setF({ ...f, kind: k.id })}>
                <i aria-hidden="true">
                  <Icon name={k.icon} size={18} />
                </i>
                <b>
                  {k.label} <span className="pb-home__n">{counts[k.id]}</span>
                </b>
                <small>{k.desc}</small>
              </button>
            ))}
          </div>
        ) : null}
        <ul className="pb-home__builtin" aria-label="Built in">
          {BUILT_IN.map((b) => (
            <li key={b.label}>
              <Icon name={b.icon} size={15} />
              <span>
                <b>{b.label}.</b> {b.desc}
              </span>
            </li>
          ))}
        </ul>
        <div className="pb-home__bar" role="search" data-tour="home-find">
          <h2>{f.kind === "all" ? "Projects" : KINDS.find((k) => k.id === f.kind)?.plural}</h2>
          <label className="pb-home__search">
            <span className="sr-only">Find a project</span>
            <input type="search" placeholder="Find a project" value={f.query} onChange={(e) => setF({ ...f, query: e.target.value })} />
          </label>
          {lines.length ? (
            <div className="pb-seg" role="group" aria-label="Product line">
              <button type="button" aria-pressed={f.line === "all"} onClick={() => setF({ ...f, line: "all" })}>
                All lines
              </button>
              {lines.map((l) => (
                <button key={l.id} type="button" aria-pressed={f.line === l.id} onClick={() => setF({ ...f, line: l.id })}>
                  {l.label}
                </button>
              ))}
            </div>
          ) : null}
          <label className="pb-home__sort">
            Sort
            <select value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as HomeFilter["sort"] })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
        {byItem && items.length ? (
          <>
            <p className="pb-home__count" role="status">
              {items.length} {items.length === 1 ? itemWord.replace(/s$/, "") : itemWord} in {new Set(items.map((i) => i.page.id)).size === 1 ? "1 project" : `${new Set(items.map((i) => i.page.id)).size} projects`}
            </p>
            <ul className="pb-home__items" aria-label={KINDS.find((k) => k.id === f.kind)?.plural}>
              {items.map((i) => (
                <li key={i.key}>
                  <button type="button" onClick={() => onOpen(i.page.id, i.at)}>
                    <b>{i.title}</b>
                    {i.sub && !i.title.toLowerCase().includes(i.sub.toLowerCase()) ? <span>{i.sub}</span> : null}
                    <small>In {i.page.name || "Untitled"}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : !byItem && list.length ? (
          <ul className="pb-home__grid" aria-label="Projects">
            {list.map((p, n) => (
              <Card key={p.id} page={p} onOpen={onOpen} first={n === 0} />
            ))}
          </ul>
        ) : filtered ? (
          <div className="pb-home__empty">
            <p>No projects match.</p>
            <button type="button" className="pb-btn" onClick={() => setF(HOME_DEFAULT)}>
              Show all projects
            </button>
          </div>
        ) : (
          <div className="pb-home__empty">
            <p>No projects yet.</p>
            <button type="button" className="pb-btn pb-btn--primary" onClick={onNew}>
              <Icon name="plus" size={16} /> Start a project
            </button>
          </div>
        )}
      </main>
      )}
    </div>
  );
}
