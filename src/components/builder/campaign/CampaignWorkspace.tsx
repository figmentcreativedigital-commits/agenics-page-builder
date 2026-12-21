"use client";

import { useEffect, useMemo, useState } from "react";
import { CAMPAIGN_KEYS, type CampaignKey, type LedgerRow, STATUS_WORDS, campaignOf, coverage, labelFor, ledger, ledgerTable, missing, suggestCampaign } from "@/lib/campaign";
import { useEmailUi } from "@/lib/email/ui";
import { download } from "@/lib/exporters";
import { slugify } from "@/lib/path";
import { activePage, useBuilder } from "@/lib/store";
import { SITE, loadRules, toCsv, toTsv, useRules } from "@/lib/tracking";
import { EMPTY_INPUT, finalUrlFor } from "@/lib/utm-rules";
import { Icon } from "../ui";

type Filter = "all" | "attention" | "tracked" | "elsewhere";

const KIND_WORD = { page: "Web page", email: "Email", social: "Social graphic" } as const;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** One blank in the campaign sentence: a real select, sized to what it says. */
function Slot({ k, value, onPick }: { k: CampaignKey; value: string; onPick: (v: string) => void }) {
  const step = useRules((s) => s.taxonomy.steps.find((x) => x.key === k));
  if (!step) return null;
  const shown = value ? step.options.find((o) => o.value === value)?.label ?? value : `choose ${step.label.toLowerCase()}`;
  return (
    <span className={`pb-camp__slot ${value ? "" : "is-empty"}`}>
      {/* The words set the width; the select lies over them */}
      <span className="pb-camp__size" aria-hidden="true">
        {shown}
      </span>
      <select aria-label={step.label} value={value} onChange={(e) => onPick(e.target.value)}>
        <option value="">{`choose ${step.label.toLowerCase()}`}</option>
        {step.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

function Status({ row }: { row: LedgerRow }) {
  return (
    <span className={`pb-camp__status is-${row.status}`}>
      <i aria-hidden="true" />
      {STATUS_WORDS[row.status]}
      {row.own && row.status !== "off" ? <small>own values</small> : null}
    </span>
  );
}

/**
 * Campaign: the project's goal, audience, product, initiative and timeframe as one sentence
 * to finish, and under it every link that leaves the project, with the link to use. Set the
 * five once here and every email button and social link carries them.
 */
export function CampaignWorkspace() {
  const page = useBuilder((s) => activePage(s));
  const setCampaign = useBuilder((s) => s.setCampaign);
  const showToast = useBuilder((s) => s.showToast);
  const tax = useRules((s) => s.taxonomy);
  const [filter, setFilter] = useState<Filter>("all");
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    void loadRules();
  }, []);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const rows = useMemo(() => (page ? ledger(tax, page) : []), [tax, page]);
  if (!page) return null;

  const c = campaignOf(page);
  const value = (k: CampaignKey) => c?.[k] ?? "";
  const gaps = missing(c);
  const hints = suggestCampaign(tax, page, c);
  const hintKeys = CAMPAIGN_KEYS.filter((k) => hints[k]);
  const cov = coverage(rows);
  const shown = rows.filter((r) => (filter === "all" ? true : filter === "attention" ? r.status === "incomplete" || r.status === "untracked" : filter === "tracked" ? r.status === "tracked" : r.status === "elsewhere" || r.status === "off"));
  const groups: { id: string; kind: LedgerRow["kind"]; piece: string; rows: LedgerRow[] }[] = [];
  for (const r of shown) {
    const last = groups[groups.length - 1];
    if (last && last.id === `${r.kind}:${r.pieceId}`) last.rows.push(r);
    else groups.push({ id: `${r.kind}:${r.pieceId}`, kind: r.kind, piece: r.piece, rows: [r] });
  }
  const sample = c ? finalUrlFor(tax, { ...EMPTY_INPUT, baseUrl: `${SITE}/`, ...c, channel: "email", placement: "email_body", action: "learn_more" }) : "";
  const sampleTags = sample.includes("?") ? sample.slice(sample.indexOf("?") + 1).split("&") : [];

  const open = (r: Pick<LedgerRow, "kind" | "pieceId">) => {
    const ui = useEmailUi.getState();
    if (r.kind === "email") ui.set({ workspace: "email", emailId: r.pieceId, selected: null });
    else if (r.kind === "social") ui.set({ workspace: "social", graphicId: r.pieceId, selected: null });
    else ui.set({ workspace: "page", selected: null });
  };
  const copyOne = async (r: LedgerRow) => {
    if (await copyText(r.url)) setCopied(r.key);
    else showToast("Couldn't copy. Select the link and copy it.");
  };
  const copyAll = async () => showToast((await copyText(toTsv(ledgerTable(shown)))) ? `Copied ${shown.length} ${shown.length === 1 ? "link" : "links"}. Paste into a sheet.` : "Couldn't copy.");
  const csv = () => download(new Blob([toCsv(ledgerTable(shown))], { type: "text/csv" }), `agenics-links-${slugify(page.name) || "project"}.csv`);

  const filters: { id: Filter; label: string; n: number }[] = [
    { id: "all", label: "All", n: rows.length },
    { id: "attention", label: "Needs attention", n: cov.attention },
    { id: "tracked", label: "Tracked", n: cov.tracked },
    { id: "elsewhere", label: "Not tracked on purpose", n: cov.off + cov.elsewhere },
  ];
  const share = (n: number) => (cov.total ? n / cov.total : 0);

  return (
    <main className="pb-camp" aria-labelledby="camp-title">
      <div className="pb-camp__in">
        <header className="pb-camp__head">
          <p className="pb-camp__eyebrow">Campaign</p>
          <h2 id="camp-title">{page.name || "Untitled"}</h2>
          <p className="pb-camp__sentence">
            The goal is <Slot k="goal" value={value("goal")} onPick={(v) => setCampaign({ goal: v })} />, for <Slot k="audience" value={value("audience")} onPick={(v) => setCampaign({ audience: v })} />, about{" "}
            <Slot k="product" value={value("product")} onPick={(v) => setCampaign({ product: v })} />. It runs as <Slot k="initiative" value={value("initiative")} onPick={(v) => setCampaign({ initiative: v })} /> in{" "}
            <Slot k="timeframe" value={value("timeframe")} onPick={(v) => setCampaign({ timeframe: v })} />.
          </p>
          {hintKeys.length ? (
            <p className="pb-camp__hints">
              <span>From this project:</span>
              {hintKeys.map((k) => (
                <button key={k} type="button" className="pb-camp__hint" onClick={() => setCampaign({ [k]: hints[k] })}>
                  <Icon name="plus" size={13} /> {labelFor(tax, k, hints[k]!)}
                </button>
              ))}
              {hintKeys.length > 1 ? (
                <button type="button" className="pb-linkbtn" onClick={() => setCampaign(hints)}>
                  Use all {hintKeys.length}
                </button>
              ) : null}
            </p>
          ) : null}
          <div className="pb-camp__sample" aria-live="polite">
            {!c ? (
              <p>Finish the sentence once. Every email button and social link in this project then carries these, with nothing to set on each piece.</p>
            ) : gaps.length ? (
              <p>
                <b>
                  {gaps.length} still to choose: {gaps.map((k) => (tax.steps.find((s) => s.key === k)?.label ?? k).toLowerCase()).join(", ")}.
                </b>{" "}
                Links are tagged with what is set so far, and Google Analytics groups them best when all five are in.
              </p>
            ) : (
              <p>
                <b>Set.</b> A button in an email now goes out as:
              </p>
            )}
            {sampleTags.length ? (
              <code>
                {`${SITE}/?`}
                {sampleTags.map((t, i) => (
                  // A changed tag is a new element, so it fades in where the change happened
                  <span key={t}>
                    {i ? "&" : ""}
                    {t}
                  </span>
                ))}
              </code>
            ) : null}
          </div>
        </header>

        <section className="pb-camp__links" aria-labelledby="camp-links">
          <div className="pb-camp__bar">
            <div>
              <h3 id="camp-links">Every link that leaves this project</h3>
              <p className="pb-camp__count" role="status">
                {cov.total ? `${cov.tracked} of ${cov.total} tracked` : "No links to agenics.com to track yet"}
                {cov.attention ? `, ${cov.attention} ${cov.attention === 1 ? "needs" : "need"} attention` : ""}
                {cov.off ? `, ${cov.off} left out on purpose` : ""}
              </p>
            </div>
            {rows.length ? (
              <div className="pb-camp__actions">
                <button type="button" className="pb-btn pb-btn--sm" onClick={copyAll}>
                  <Icon name="copy" size={14} /> Copy {filter === "all" ? "all" : "these"}
                </button>
                <button type="button" className="pb-btn pb-btn--sm" onClick={csv}>
                  <Icon name="download" size={14} /> Download .csv
                </button>
              </div>
            ) : null}
          </div>
          {cov.total ? (
            <div className="pb-camp__meter" aria-hidden="true">
              <i className="is-attention" style={{ transform: `scaleX(${share(cov.tracked + cov.attention)})` }} />
              <i className="is-tracked" style={{ transform: `scaleX(${share(cov.tracked)})` }} />
            </div>
          ) : null}
          {rows.length ? (
            <div className="pb-seg pb-camp__filter" role="group" aria-label="Show links">
              {filters.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label} <span>{f.n}</span>
                </button>
              ))}
            </div>
          ) : null}

          {!rows.length ? (
            <div className="pb-camp__empty">
              <p>
                <b>No links yet.</b> They show up here on their own as the project grows.
              </p>
              <ul>
                <li>
                  <button type="button" className="pb-linkbtn" onClick={() => useEmailUi.getState().set({ workspace: "email", selected: null })}>
                    Email
                  </button>
                  : every button that goes to a web address.
                </li>
                <li>
                  <button type="button" className="pb-linkbtn" onClick={() => useEmailUi.getState().set({ workspace: "social", selected: null })}>
                    Social
                  </button>
                  : a graphic&apos;s link, once for LinkedIn and once for Instagram.
                </li>
                <li>
                  <button type="button" className="pb-linkbtn" onClick={() => useEmailUi.getState().set({ workspace: "page", selected: null })}>
                    Page
                  </button>
                  : the tracked links made in Page settings.
                </li>
              </ul>
            </div>
          ) : !shown.length ? (
            <div className="pb-camp__empty">
              <p>
                <b>{filter === "attention" ? "Nothing needs attention." : "No links here."}</b>{" "}
                <button type="button" className="pb-linkbtn" onClick={() => setFilter("all")}>
                  Show all {rows.length}
                </button>
              </p>
            </div>
          ) : (
            <div className="pb-camp__scroll">
              <table className="pb-camp__table">
                <caption className="sr-only">Links in this project, by piece</caption>
                <thead>
                  <tr>
                    <th scope="col">Link</th>
                    <th scope="col">Status</th>
                    <th scope="col">Link to use</th>
                    <th scope="col">
                      <span className="sr-only">Copy</span>
                    </th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.id}>
                    <tr className="pb-camp__group">
                      <th colSpan={4} scope="rowgroup">
                        <button type="button" onClick={() => open({ kind: g.kind, pieceId: g.rows[0].pieceId })} title="Open it">
                          <span>{KIND_WORD[g.kind]}</span>
                          {g.piece}
                          <span className="pb-camp__go" aria-hidden="true"><Icon name="chevronDown" size={14} /></span>
                        </button>
                      </th>
                    </tr>
                    {g.rows.map((r) => (
                      <tr key={r.key}>
                        <td>
                          <b>{r.label}</b>
                          {r.kind !== "email" ? null : <small>{r.address.replace(/^https?:\/\//, "")}</small>}
                        </td>
                        <td>
                          <Status row={r} />
                          {r.problems.length ? <small className="pb-camp__why">{r.problems.join("; ")}</small> : null}
                          {r.status === "untracked" ? <small className="pb-camp__why">Finish the campaign above to tag it.</small> : null}
                          {r.status === "elsewhere" ? <small>{/^\{\{[^}]+\}\}$/.test(r.address) ? "The email tool fills this in for each person." : "Only links to agenics.com carry tags."}</small> : null}
                        </td>
                        <td>
                          <code title={r.url}>{r.url}</code>
                        </td>
                        <td>
                          <button type="button" className="pb-camp__copy" aria-label={`Copy the link for ${r.piece}, ${r.label}`} onClick={() => copyOne(r)}>
                            <Icon name={copied === r.key ? "check" : "copy"} size={15} />
                            <span>{copied === r.key ? "Copied" : "Copy"}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
