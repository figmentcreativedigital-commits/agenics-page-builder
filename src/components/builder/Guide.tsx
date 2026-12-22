"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { loadPrefs, savePrefs, speechSupported } from "@/lib/speech";
import { TOUR_LIST, tourProgress, tourSteps, type TourId, type TourProgress } from "@/lib/tour";
import { Icon } from "./ui";

/* ============================================================
   WALK ME THROUGH

   One button, on Home and in every project, that lists the tours:
   which are done, how long each takes, and where one was left
   part-way. A tour for another place takes you there first, so the
   menu is the same wherever it is opened. A dot marks the button
   until it has been opened once. Inside a project the same menu
   holds the shortcuts and the spec sheet, so there is one place
   to ask for help, not two.
   ============================================================ */

const OPENED_KEY = "agenics-page-builder:guide-opened";
const opened = () => {
  try {
    return localStorage.getItem(OPENED_KEY) === "1";
  } catch {
    return true;
  }
};

export function GuideMenu({ onStart, label = false, running = false, more }: { onStart: (id: TourId, at?: number) => void; label?: boolean; running?: boolean; /** Other help for this screen, under the tours */ more?: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  // Rendered in the browser only (the Studio shows once its saved state is read), so storage is safe to read here
  const [fresh, setFresh] = useState(() => typeof window !== "undefined" && !opened());
  const [progress, setProgress] = useState<TourProgress>({ done: [], last: null });
  const [read, setRead] = useState(false);
  const [canRead] = useState(() => speechSupported());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current?.querySelector<HTMLElement>(":scope > button")?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Opens under its button, then moves over if that would put it off the side of a narrow screen
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = list.current;
    if (!open || !el) return;
    el.style.right = "0px";
    const r = el.getBoundingClientRect();
    if (r.left < 12) el.style.right = `${r.left - 12}px`;
  }, [open]);

  const start = (id: TourId, at?: number) => {
    setOpen(false);
    onStart(id, at);
  };
  const done = TOUR_LIST.filter((t) => progress.done.includes(t.id)).length;
  const last = progress.last;
  const lastTour = last ? TOUR_LIST.find((t) => t.id === last.id) : null;

  return (
    <div className="pb-menu pb-guide" ref={ref} data-tour="guide">
      <button
        type="button"
        className={`${label ? "pb-topbtn" : "pb-topicon"} pb-guide__btn ${fresh ? "is-new" : ""} ${running ? "is-on" : ""}`}
        aria-label="Walk me through"
        title={more ? "Walk me through: short tours, shortcuts and the spec sheet" : "Walk me through: short tours of the Studio"}
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            // Fresh each time it opens: a tour may have been finished since
            setProgress(tourProgress());
            setRead(loadPrefs().on);
          }
          setOpen((o) => !o);
          if (fresh) {
            setFresh(false);
            try {
              localStorage.setItem(OPENED_KEY, "1");
            } catch {
              /* ignore */
            }
          }
        }}
      >
        <Icon name="help" size={label ? 16 : 20} />
        {label ? <span className="pb-mid">Walk me through</span> : null}
      </button>
      {open ? (
        <div ref={list} className="pb-menu__list pb-guide__list" role="group" aria-label="Walk me through">
          <div className="pb-guide__head">
            <b>Walk me through</b>
            <span>
              {done} of {TOUR_LIST.length} done
            </span>
          </div>
          <div className="pb-guide__bar" aria-hidden="true">
            <i style={{ width: `${(done / TOUR_LIST.length) * 100}%` }} />
          </div>
          {last && lastTour ? (
            <button type="button" className="pb-guide__row pb-guide__row--resume" onClick={() => start(last.id, last.at)}>
              <span>
                <b>Pick up: {lastTour.label}</b>
                <small>
                  Card {last.at + 1} of {tourSteps(last.id).length}
                </small>
              </span>
              <em>Resume</em>
            </button>
          ) : null}
          {TOUR_LIST.map((t) => {
            const isDone = progress.done.includes(t.id);
            return (
              <button key={t.id} type="button" className={`pb-guide__row ${isDone ? "is-done" : ""}`} onClick={() => start(t.id)}>
                <span>
                  <b>{t.label}</b>
                  <small>{t.desc}</small>
                </span>
                <em>{isDone ? <span className="pb-guide__tick">Done</span> : `${t.mins} min`}</em>
              </button>
            );
          })}
          {more ? <div className="pb-guide__more" role="menu" aria-label="More help">{more(() => setOpen(false))}</div> : null}
          {canRead ? (
            <label className="pb-guide__opt">
              <span>Read tours aloud</span>
              <input
                type="checkbox"
                role="switch"
                checked={read}
                onChange={(e) => {
                  setRead(e.target.checked);
                  savePrefs({ ...loadPrefs(), on: e.target.checked });
                }}
              />
            </label>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
