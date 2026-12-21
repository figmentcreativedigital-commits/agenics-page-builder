"use client";

import { EmailThumb } from "./email/EmailThumb";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageRenderer } from "@/components/page/PageRenderer";
import { useCloud } from "@/lib/cloud";
import { isStudioFile, projectFromStudio } from "@/lib/email/studio-import";
import { importPageJson } from "@/lib/exporters";
import { HOME_DEFAULT, KINDS, PRODUCT_LINES, contentsOf, homeList, notStarted, productLineLabel, productLineOf, type HomeFilter } from "@/lib/projects";
import { useBuilder } from "@/lib/store";
import type { PageDoc, ProductLine } from "@/lib/types";
import { SaveStatus } from "./CloudSave";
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

function Card({ page, onOpen }: { page: PageDoc; onOpen: (id: string) => void }) {
  const [menu, setMenu] = useState(false);
  const line = productLineOf(page);
  const kinds = contentsOf(page);
  const tracked = page.tracking?.links.length ?? 0;
  return (
    <li className="pb-home__card">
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
        <span className="pb-home__chips">
          {line ? <span className="pb-chip pb-chip--line">{productLineLabel(line)}</span> : null}
          {kinds.map((k) => (
            <span key={k} className="pb-chip">
              {k === "email"
                ? `${page.emails?.length} ${page.emails?.length === 1 ? "email" : "emails"}`
                : k === "onepager"
                  ? `${page.sheets?.length} ${page.sheets?.length === 1 ? "one-pager" : "one-pagers"}`
                  : k === "social"
                    ? `${page.graphics?.length} ${page.graphics?.length === 1 ? "graphic" : "graphics"}`
                  : KINDS.find((x) => x.id === k)?.label}
            </span>
          ))}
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
export function Home({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const pages = useBuilder((s) => s.pages);
  const addPage = useBuilder((s) => s.addPage);
  const showToast = useBuilder((s) => s.showToast);
  const cloud = useCloud((s) => s.status);
  const [f, setF] = useState<HomeFilter>(HOME_DEFAULT);
  const file = useRef<HTMLInputElement>(null);
  const list = useMemo(() => homeList(pages, f), [pages, f]);
  const lines = PRODUCT_LINES.filter((l) => pages.some((p) => productLineOf(p) === l.id));
  const filtered = f.kind !== "all" || f.line !== "all" || f.query.trim() !== "";

  return (
    <div className="pb-home">
      <header className="pb-top pb-home__top">
        <span className="pb-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/agenics-logo-reversed-cyan.svg" alt="Agenics Labs" />
          <span>Page Builder</span>
        </span>
        <SaveStatus />
        <span className="pb-spacer" />
        <a className="pb-topbtn" href="/results" aria-label="Results" title="The performance report, behind its passcode">
          <Icon name="eye" size={16} /> <span className="pb-mid">Results</span>
        </a>
        <button type="button" className="pb-topbtn" aria-label="Open a page file" title="Open a .page.json someone sent you, or a Content Studio project file" onClick={() => file.current?.click()}>
          <Icon name="download" size={16} /> <span className="pb-mid">Open a page file</span>
        </button>
        <button type="button" className="pb-btn pb-btn--cta" onClick={onNew}>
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
      <main className="pb-home__main">
        <div className="pb-home__head">
          <h1>Projects</h1>
          <p>
            {cloud === "saved" || cloud === "syncing"
              ? "Everything the team has made, saved to the cloud. Open one to keep working."
              : "Everything saved in this browser. Open one to keep working."}
          </p>
        </div>
        <div className="pb-home__bar" role="search">
          <label className="pb-home__search">
            <span className="sr-only">Find a project</span>
            <input type="search" placeholder="Find a project" value={f.query} onChange={(e) => setF({ ...f, query: e.target.value })} />
          </label>
          {KINDS.length > 1 ? (
            <div className="pb-seg" role="group" aria-label="Show">
              {[{ id: "all" as const, plural: "All" }, ...KINDS].map((k) => (
                <button key={k.id} type="button" aria-pressed={f.kind === k.id} onClick={() => setF({ ...f, kind: k.id })}>
                  {k.plural}
                </button>
              ))}
            </div>
          ) : null}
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
        {list.length ? (
          <ul className="pb-home__grid" aria-label="Projects">
            {list.map((p) => (
              <Card key={p.id} page={p} onOpen={onOpen} />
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
    </div>
  );
}
