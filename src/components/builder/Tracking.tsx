"use client";

import { useEffect, useState } from "react";
import { cloudName, setCloudName, useCloud } from "@/lib/cloud";
import { activePage, useBuilder } from "@/lib/store";
import {
  STARTERS,
  TABLE_COLUMNS,
  emptyTracking,
  linkInput,
  linkProblems,
  loadRules,
  newLink,
  pageAddress,
  suggestProduct,
  toTsv,
  trackedUrl,
  trackingRows,
  useRules,
  utmToolUrl,
} from "@/lib/tracking";
import { cleanAddress, partnersFor, stepOf, type TaxStep } from "@/lib/utm-rules";
import type { PageDoc, PageTracking, TrackedLink } from "@/lib/types";
import { pageTracking } from "@/lib/campaign";
import { useEmailUi } from "@/lib/email/ui";
import { Icon } from "./ui";

const CAMPAIGN = ["goal", "audience", "product", "initiative", "timeframe"] as const;

function StepSelect({ step, value, onChange, id, blank = "Choose…" }: { step?: TaxStep; value: string; onChange: (v: string) => void; id: string; blank?: string }) {
  if (!step) return null;
  const known = !value || step.options.some((o) => o.value === value);
  return (
    <label className="pb-field" htmlFor={id}>
      <span className="pb-field__label">
        {step.label}
        {!step.required && <span className="pb-count">optional</span>}
      </span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{blank}</option>
        {!known && <option value={value}>{value} (not in the UTM tool&apos;s list)</option>}
        {step.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function RulesLabel() {
  const { source, savedAt, mismatches, loading } = useRules();
  const text = loading
    ? "Checking the UTM tool…"
    : source === "live"
      ? "Live from the UTM tool"
      : source === "saved"
        ? `Saved copy from ${new Date(savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })} (the UTM tool didn't answer)`
        : "Built-in copy (the UTM tool didn't answer)";
  return (
    <>
      <p className="pb-trk__source" data-source={source}>
        <i aria-hidden="true" /> {text}
      </p>
      {mismatches.length > 0 && (
        <p className="pb-warn" role="alert">
          The builder builds {mismatches.length} of the UTM tool&apos;s example links differently. Check links in the UTM tool before using them.
        </p>
      )}
    </>
  );
}

function LinkCard({ page, t, link, open, onToggle }: { page: PageDoc; t: PageTracking; link: TrackedLink; open: boolean; onToggle: () => void }) {
  const setTracking = useBuilder((s) => s.setTracking);
  const showToast = useBuilder((s) => s.showToast);
  const { taxonomy: tax, engineUrl } = useRules();
  const typed = "url" in link.destination;
  const [draft, setDraft] = useState(typed ? (link.destination as { url: string }).url : "");
  const [addrError, setAddrError] = useState("");

  const patch = (p: Partial<TrackedLink>, key?: string) =>
    setTracking((cur) => (cur ? { ...cur, links: cur.links.map((l) => (l.id === link.id ? { ...l, ...p } : l)) } : cur), key && `trk:${link.id}:${key}`);
  const clear = (k: keyof TrackedLink) =>
    setTracking((cur) =>
      cur
        ? {
            ...cur,
            links: cur.links.map((l) => {
              if (l.id !== link.id) return l;
              const n = { ...l };
              delete n[k];
              return n;
            }),
          }
        : cur,
    );

  const ch = tax.channels.find((c) => c.key === link.channel);
  const partners = partnersFor(tax, link.channel);
  const url = trackedUrl(tax, page, t, link);
  const problems = linkProblems(tax, page, t, link);
  const id = (k: string) => `trk-${link.id}-${k}`;

  const setChannel = (channel: string) => {
    const next: TrackedLink = { ...link, channel };
    delete next.partner;
    delete next.social;
    const c = tax.channels.find((x) => x.key === channel);
    if (c?.social) next.social = "paid";
    setTracking((cur) => (cur ? { ...cur, links: cur.links.map((l) => (l.id === link.id ? next : l)) } : cur));
  };

  const applyAddress = () => {
    const r = cleanAddress(draft);
    if ("error" in r) {
      setAddrError(r.error);
      return;
    }
    setAddrError(r.url !== draft.trim() ? "Tracking codes already in the address were removed." : "");
    setDraft(r.url);
    patch({ destination: { url: r.url } });
  };

  return (
    <li className={`pb-trk__link ${open ? "is-open" : ""}`} data-link={link.id}>
      <button type="button" className="pb-trk__linkhead" aria-expanded={open} aria-controls={id("body")} onClick={onToggle}>
        <span>
          <b>{link.label || "Untitled link"}</b>
          <small>{ch ? ch.label : "No channel yet"}</small>
        </span>
        {problems.length > 0 && <span className="pb-trk__dot" aria-label="Needs attention" title="Needs attention" />}
        <Icon name="chevronDown" size={16} />
      </button>
      <div className="pb-trk__url">
        <code aria-label="Tracked link">{url || "No address yet: give the page a web address."}</code>
        <button
          type="button"
          className="pb-btn pb-btn--sm"
          disabled={!url}
          onClick={async () => showToast((await copyText(url)) ? "Copied the tracked link" : "Couldn't copy. Select the link and copy it.")}
        >
          <Icon name="copy" size={14} /> Copy
        </button>
      </div>
      {open && (
        <div className="pb-trk__body" id={id("body")}>
          <label className="pb-field" htmlFor={id("label")}>
            <span className="pb-field__label">What it&apos;s for</span>
            <input id={id("label")} value={link.label} placeholder="June newsletter, hero button" maxLength={80} onChange={(e) => patch({ label: e.target.value }, "label")} />
          </label>
          <StepSelect id={id("channel")} step={stepOf(tax, "channel")} value={link.channel} onChange={setChannel} />
          {ch?.partnerType && (
            <label className="pb-field" htmlFor={id("partner")}>
              <span className="pb-field__label">{ch.partnerType[0].toUpperCase() + ch.partnerType.slice(1)}</span>
              <select id={id("partner")} value={link.partner ?? ""} onChange={(e) => (e.target.value ? patch({ partner: e.target.value }) : clear("partner"))}>
                <option value="">Choose…</option>
                {partners.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {ch?.social && (
            <fieldset className="pb-trk__seg">
              <legend>Paid or organic</legend>
              {(["paid", "organic"] as const).map((m) => (
                <label key={m}>
                  <input type="radio" name={id("social")} checked={(link.social ?? "paid") === m} onChange={() => patch({ social: m })} />
                  {m === "paid" ? "Paid" : "Organic"}
                </label>
              ))}
            </fieldset>
          )}
          <StepSelect id={id("placement")} step={stepOf(tax, "placement")} value={link.placement} onChange={(v) => patch({ placement: v })} />
          <StepSelect id={id("action")} step={stepOf(tax, "action")} value={link.action} onChange={(v) => patch({ action: v })} />
          <StepSelect id={id("variant")} step={stepOf(tax, "variant")} value={link.variant ?? ""} onChange={(v) => (v ? patch({ variant: v }) : clear("variant"))} blank="None" />
          {(link.channel === "display" || link.size) && (
            <StepSelect id={id("size")} step={stepOf(tax, "size")} value={link.size ?? ""} onChange={(v) => (v ? patch({ size: v }) : clear("size"))} blank="None" />
          )}
          <label className="pb-field" htmlFor={id("term")}>
            <span className="pb-field__label">
              Keyword <span className="pb-count">optional</span>
            </span>
            <input id={id("term")} value={link.term ?? ""} maxLength={100} onChange={(e) => (e.target.value ? patch({ term: e.target.value }, "term") : clear("term"))} />
          </label>

          <fieldset className="pb-trk__dest">
            <legend>Where it goes</legend>
            <label>
              <input type="radio" name={id("dest")} checked={!typed} onChange={() => patch({ destination: { auto: true } })} />
              This page{pageAddress(page) ? `: ${pageAddress(page).replace("https://", "")}` : " (no web address yet)"}
            </label>
            <label>
              <input
                type="radio"
                name={id("dest")}
                checked={typed}
                onChange={() => {
                  const start = draft || pageAddress(page) || "https://www.agenics.com/";
                  setDraft(start);
                  patch({ destination: { url: start } });
                }}
              />
              Another address
            </label>
            {typed && (
              <span className="pb-trk__addr">
                <input
                  aria-label="Another address"
                  value={draft}
                  aria-invalid={!!addrError && !addrError.startsWith("Tracking codes")}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={applyAddress}
                  onKeyDown={(e) => e.key === "Enter" && applyAddress()}
                />
                {addrError && <span className="pb-warn">{addrError}</span>}
                <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" onClick={() => patch({ destination: { auto: true } })}>
                  Use the page address
                </button>
              </span>
            )}
          </fieldset>

          {problems.length > 0 && <p className="pb-warn">To save it to the UTM log: {problems.join(", ")}.</p>}
          <div className="pb-trk__row">
            <a className="pb-btn pb-btn--sm" href={utmToolUrl(engineUrl, page, t, link)} target="_blank" rel="noopener noreferrer">
              <Icon name="link" size={14} /> Open in UTM tool
            </a>
            <button
              type="button"
              className="pb-btn pb-btn--sm pb-btn--danger"
              onClick={() => {
                setTracking((cur) => (cur ? { ...cur, links: cur.links.filter((l) => l.id !== link.id) } : cur));
                showToast(`Removed “${link.label || "Untitled link"}”`, true);
              }}
            >
              <Icon name="trash" size={14} /> Remove
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "done"; n: number } | { kind: "error"; msg: string; rejected?: string[] };

function SaveToLog({ page, t }: { page: PageDoc; t: PageTracking }) {
  const tax = useRules((s) => s.taxonomy);
  const status = useCloud((s) => s.status);
  // The cloud save name, until someone types another (pages render in the browser only)
  const [typed, setName] = useState<string | null>(null);
  const name = typed ?? (typeof window === "undefined" ? "" : cloudName());
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const member = status === "saved" || status === "syncing" || status === "offline" || status === "error";
  const ready = t.links.filter((l) => !linkProblems(tax, page, t, l).length);

  if (!member) {
    return (
      <p className="pb-trk__hint">
        <b>Save to UTM log</b> is for the team: turn on cloud save in the top bar first.
      </p>
    );
  }

  const save = async () => {
    const who = name.trim();
    if (!who) {
      setState({ kind: "error", msg: "Add your name, so the log says who saved the links." });
      return;
    }
    setCloudName(who);
    setState({ kind: "saving" });
    const where = page.slug ? `agenics.com/${page.slug}` : page.name;
    const rows = ready.map((l) => ({ ...linkInput(page, t, l), note: `Page builder: ${page.name} (${where}), ${l.label || "Untitled link"}` }));
    try {
      const res = await fetch("/api/tracking/log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ createdBy: who, rows }) });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; written?: number; error?: string; rejected?: string[] } | null;
      if (res.ok && data?.ok && typeof data.written === "number") setState({ kind: "done", n: data.written });
      else setState({ kind: "error", msg: data?.error ?? `Nothing was saved (error ${res.status}).`, rejected: data?.rejected });
    } catch {
      setState({ kind: "error", msg: "Couldn't reach the builder's server. Nothing was saved." });
    }
  };

  return (
    <div className="pb-trk__save">
      <label className="pb-field" htmlFor="trk-name">
        <span className="pb-field__label">Your name, for the log</span>
        <input id="trk-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </label>
      <button type="button" className="pb-btn pb-btn--primary pb-btn--block" disabled={!ready.length || state.kind === "saving"} onClick={save}>
        {state.kind === "saving" ? "Saving…" : `Save to UTM log (${ready.length})`}
      </button>
      {ready.length < t.links.length && (
        <p className="pb-trk__hint">
          {t.links.length - ready.length} link{t.links.length - ready.length > 1 ? "s" : ""} can&apos;t be saved yet: open {t.links.length - ready.length > 1 ? "them" : "it"} to see why.
        </p>
      )}
      <div role="status" aria-live="polite">
        {state.kind === "done" && (
          <p className="pb-trk__ok">
            <Icon name="check" size={14} /> Saved {state.n} link{state.n === 1 ? "" : "s"} to the UTM log.
          </p>
        )}
        {state.kind === "error" && (
          <p className="pb-warn">
            {state.msg}
            {state.rejected?.length ? ` ${state.rejected.join("; ")}` : ""}
          </p>
        )}
      </div>
    </div>
  );
}

/** Page settings › Tracking: links to this page from email, social, ads and print. */
export function TrackingSection() {
  const page = useBuilder((s) => activePage(s));
  const setTracking = useBuilder((s) => s.setTracking);
  const setCampaign = useBuilder((s) => s.setCampaign);
  const showToast = useBuilder((s) => s.showToast);
  const tax = useRules((s) => s.taxonomy);
  const [openId, setOpenId] = useState<string | null>(null);
  const [starter, setStarter] = useState("email");
  useEffect(() => {
    void loadRules();
  }, []);
  if (!page) return null;
  // The links are the page's; the five campaign values are the project's
  const t = pageTracking(page);

  if (!t) {
    return (
      <section className="pb-trk" data-tour="tracking" aria-labelledby="trk-title">
        <h3 id="trk-title">Tracking</h3>
        <p>Make tracked links to this page for email, social, ads and QR codes, so Google Analytics shows which ones bring visitors. The page&apos;s own buttons stay untagged.</p>
        <button type="button" className="pb-btn pb-btn--block" onClick={() => setTracking(() => ({ ...emptyTracking(), product: suggestProduct(page) }))}>
          <Icon name="link" size={16} /> Track links to this page
        </button>
      </section>
    );
  }

  const suggested = suggestProduct(page);
  const productStep = stepOf(tax, "product");
  const add = () => {
    const link = newLink(starter);
    setTracking((cur) => (cur ? { ...cur, links: [...cur.links, link] } : cur));
    setOpenId(link.id);
  };
  const copyAll = async () => {
    const tsv = toTsv([[...TABLE_COLUMNS], ...trackingRows(tax, page)]);
    showToast((await copyText(tsv)) ? `Copied ${t.links.length} link${t.links.length === 1 ? "" : "s"}. Paste into a sheet.` : "Couldn't copy.");
  };

  return (
    <section className="pb-trk" data-tour="tracking" aria-labelledby="trk-title">
      <div className="pb-trk__head">
        <h3 id="trk-title">Tracking</h3>
        <button
          type="button"
          className="pb-btn pb-btn--sm pb-btn--ghost"
          onClick={() => {
            setTracking(() => undefined);
            showToast("Tracking turned off for this page", true);
          }}
        >
          Turn off
        </button>
      </div>
      <RulesLabel />
      <h4 className="pb-trk__sub">Campaign</h4>
      <p className="pb-trk__hint">
        One campaign for the whole project: its emails and social links use it too.{" "}
        <button type="button" className="pb-linkbtn" onClick={() => useEmailUi.getState().set({ workspace: "campaign", selected: null })}>
          See every link
        </button>
      </p>
      {CAMPAIGN.map((k) => (
        <div key={k}>
          <StepSelect
            id={`trk-${k}`}
            step={stepOf(tax, k)}
            value={t[k]}
            onChange={(v) => setCampaign({ [k]: v })}
          />
          {k === "product" && suggested && t.product !== suggested && (
            <button type="button" className="pb-trk__suggest" onClick={() => setCampaign({ product: suggested })}>
              Suggested from this page: {productStep?.options.find((o) => o.value === suggested)?.label ?? suggested}
            </button>
          )}
          {k === "product" && suggested && t.product === suggested && <p className="pb-trk__hint">Suggested from this page.</p>}
        </div>
      ))}

      <h4 className="pb-trk__sub">Links ({t.links.length})</h4>
      {!page.slug && <p className="pb-warn">Give the page a web address above, so its links have somewhere to go.</p>}
      {t.links.length > 0 && (
        <ul className="pb-trk__links">
          {t.links.map((l) => (
            <LinkCard key={l.id} page={page} t={t} link={l} open={openId === l.id} onToggle={() => setOpenId(openId === l.id ? null : l.id)} />
          ))}
        </ul>
      )}
      <div className="pb-trk__add">
        <label className="pb-field" htmlFor="trk-starter">
          <span className="pb-field__label">Start from</span>
          <select id="trk-starter" value={starter} onChange={(e) => setStarter(e.target.value)}>
            {STARTERS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="pb-btn" onClick={add}>
          <Icon name="plus" size={14} /> Add a link
        </button>
      </div>
      {t.links.length > 0 && (
        <>
          <button type="button" className="pb-btn pb-btn--block" onClick={copyAll}>
            <Icon name="copy" size={16} /> Copy all
          </button>
          <SaveToLog page={page} t={t} />
        </>
      )}
    </section>
  );
}
