"use client";

import { CAMPAIGN_KEYS, campaignLine, campaignOf, differs, labelFor, missing } from "@/lib/campaign";
import { useEmailUi } from "@/lib/email/ui";
import { activePage, useBuilder } from "@/lib/store";
import { useRules } from "@/lib/tracking";
import type { EmailTracking } from "@/lib/types";

const EMPTY: EmailTracking = { goal: "", audience: "", product: "", initiative: "", timeframe: "" };

/**
 * How one email or graphic is tracked. With a campaign set there is nothing to fill in: the
 * piece follows it, and can differ in a value or opt out. Without one, the piece can carry
 * values of its own, as it did before campaigns.
 */
export function PieceTracking({
  own,
  off,
  noun,
  startLabel,
  stopLabel,
  onChange,
}: {
  own?: EmailTracking;
  off?: boolean;
  /** "email" or "link". */
  noun: string;
  startLabel: string;
  stopLabel: string;
  onChange: (patch: { tracking?: EmailTracking; untracked?: boolean }, key: string) => void;
}) {
  const tax = useRules((s) => s.taxonomy);
  const page = useBuilder((s) => activePage(s));
  const c = page ? campaignOf(page) : undefined;
  const openCampaign = () => useEmailUi.getState().set({ workspace: "campaign", selected: null });
  const steps = CAMPAIGN_KEYS.map((k) => tax.steps.find((s) => s.key === k)).filter((s): s is NonNullable<typeof s> => !!s);

  if (c && off) {
    return (
      <>
        <p className="pb-hint">This {noun} is left out of the campaign&apos;s tracking.</p>
        <button type="button" className="pb-btn pb-btn--sm" onClick={() => onChange({ untracked: undefined }, "tracking")}>
          Track it with the campaign
        </button>
      </>
    );
  }

  if (c) {
    const gaps = missing({ ...c, ...Object.fromEntries(CAMPAIGN_KEYS.filter((k) => own?.[k]).map((k) => [k, own![k]])) });
    const isDifferent = differs(c, own);
    return (
      <>
        <p className="pb-camp__follows">
          <span className="pb-camp__dot" aria-hidden="true" />
          <span>
            <b>{isDifferent ? "Follows the campaign, with changes" : "Follows the campaign"}</b>
            <span>{campaignLine(tax, c)}</span>
          </span>
        </p>
        {gaps.length ? (
          <p className="pb-warn">
            The campaign still needs {gaps.map((k) => (tax.steps.find((s) => s.key === k)?.label ?? k).toLowerCase()).join(", ")}.{" "}
            <button type="button" className="pb-linkbtn" onClick={openCampaign}>
              Finish it
            </button>
          </p>
        ) : null}
        <details className="pb-camp__own" open={isDifferent || undefined}>
          <summary>Different for this {noun}</summary>
          {steps.map((s) => (
            <label key={s.key} className="pb-field">
              <span className="pb-field__label">{s.label}</span>
              <select
                value={own?.[s.key as keyof EmailTracking] ?? ""}
                onChange={(e) => {
                  const next = { ...EMPTY, ...own, [s.key]: e.target.value };
                  onChange({ tracking: CAMPAIGN_KEYS.some((k) => next[k]) ? next : undefined }, `track:${s.key}`);
                }}
              >
                <option value="">Same as the campaign{c[s.key as keyof EmailTracking] ? ` (${labelFor(tax, s.key, c[s.key as keyof EmailTracking])})` : ""}</option>
                {s.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" onClick={() => onChange({ untracked: true }, "tracking")}>
            Leave this {noun} out of tracking
          </button>
        </details>
      </>
    );
  }

  if (!own) {
    return (
      <>
        <p className="pb-hint">Set the campaign once and every {noun} in the project is tracked by it.</p>
        <div className="pb-camp__start">
          <button type="button" className="pb-btn pb-btn--sm pb-btn--primary" onClick={openCampaign}>
            Set the campaign
          </button>
          <button type="button" className="pb-btn pb-btn--sm" onClick={() => onChange({ tracking: { ...EMPTY } }, "tracking")}>
            {startLabel}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {steps.map((s) => (
        <label key={s.key} className="pb-field">
          <span className="pb-field__label">{s.label}</span>
          <select value={own[s.key as keyof EmailTracking]} onChange={(e) => onChange({ tracking: { ...own, [s.key]: e.target.value } }, `track:${s.key}`)}>
            <option value="">Not set</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <p className="pb-hint">
        These are for this {noun} only.{" "}
        <button type="button" className="pb-linkbtn" onClick={openCampaign}>
          Set them once for the project
        </button>
      </p>
      <button type="button" className="pb-btn pb-btn--sm pb-btn--ghost" onClick={() => onChange({ tracking: undefined }, "tracking")}>
        {stopLabel}
      </button>
    </>
  );
}
