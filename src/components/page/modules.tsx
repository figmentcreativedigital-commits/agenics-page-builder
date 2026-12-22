"use client";

import { Fragment, useEffect, useRef } from "react";
import { POSTS_CSS, POSTS_JS, PAGE_SIZE, audiencesOf, newestFirst, showDate, slugTag, tagSet, tagsOf, validDate, type PostVal } from "@/lib/blog";
import { ART_CSS, ART_JS, artBlockHtml, tocOf } from "@/lib/article";
import { useImageUrl } from "@/lib/images";
import { getAt, publicHref } from "@/lib/path";
import { activePage } from "@/lib/store";
import type { ImageVal, ModuleInstance } from "@/lib/types";
import { useBuilder } from "@/lib/store";
import type { ModuleType } from "@/lib/types";
import { Btn, IconSlot, Img, ItemAdd, ItemRemove, Note, Paras, Section, T, useMod, useShown } from "./edit";

/* eslint-disable @typescript-eslint/no-explicit-any */

const list = (data: any, key: string): any[] => (getAt(data, key) as any[]) ?? [];

function RingIcon({ dark = false }: { dark?: boolean }) {
  // Echoes the Agenics mark: concentric rings with a check
  return (
    <svg className="agx-ringicon" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="20" fill="none" stroke={dark ? "#FFFFFF" : "var(--ag-silver)"} strokeWidth="3" />
      <circle cx="22" cy="22" r="13" fill="var(--ag-navy)" />
      <path d="M16.5 22.5l3.8 3.8 7.4-8" fill="none" stroke="var(--ag-cyan)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" className="agx-pathicon">
      <circle cx="32" cy="32" r="30" fill="var(--ag-cyan)" />
      <circle cx="32" cy="32" r="22" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
      <path d="M25 39l13-13m-8 0h8v8" fill="none" stroke="var(--ag-navy)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* M01 ---------------------------------------------------------------- */
function Hero() {
  const { variant } = useMod();
  const body = (
    <div className="agx-hero__body">
      <T path="eyebrow" as="p" className="agx-eyebrow agx-eyebrow--cyan" />
      <T path="h1" as="h1" className="agx-h1" />
      <T path="sub" as="p" className="agx-hero__sub" />
      <T path="body" as="p" className="agx-hero__more" />
      <div className="agx-btns">
        <Btn path="cta1" variant="cyan" />
        <Btn path="cta2" variant="outline-light" />
      </div>
    </div>
  );
  if (variant === "split") {
    return (
      <Section base="agx-hero agx-hero--split" label="Hero">
        <div className="agx-hero__split">
          {body}
          <Img path="image" className="agx-hero__splitimg" />
        </div>
      </Section>
    );
  }
  return (
    <Section base="agx-hero" label="Hero">
      <Img path="image" className="agx-hero__media" position="72% 50%" controls="chip" />
      <div className="agx-hero__shade" aria-hidden="true" />
      <div className="agx-wrap agx-hero__inner">{body}</div>
    </Section>
  );
}

/* M02 ---------------------------------------------------------------- */
function Trust() {
  const { data } = useMod();
  return (
    <Section base="agx-trust" label="Proof points">
      <div className="agx-wrap">
        <div className="agx-trust__grid">
          {list(data, "items").map((_, i) => (
            <div className="agx-trust__item agx-item" key={i}>
              <RingIcon />
              <div className="agx-col">
                <T path={`items.${i}.title`} as="p" className="agx-trust__title" note={i === 0} />
                <T path={`items.${i}.detail`} as="p" className="agx-trust__detail" note={i === 0} />
              </div>
              <ItemRemove group="items" index={i} />
            </div>
          ))}
        </div>
        <ItemAdd group="items" />
      </div>
    </Section>
  );
}

/* M03 ---------------------------------------------------------------- */
function Intro() {
  const { data, variant } = useMod();
  return (
    <Section label="Introduction">
      <div className="agx-wrap agx-center">
        <div className="agx-intro">
          <T path="h2" as="h2" className="agx-h2" />
          <T path="body" as="p" className="agx-lead" />
        </div>
        {variant !== "text" ? (
          <>
            <div className="agx-paths">
              {list(data, "paths").map((_, i) => (
                <div className="agx-path agx-item" key={i}>
                  <ArrowIcon />
                  <div className="agx-col">
                    <T path={`paths.${i}.title`} as="h3" className="agx-h3" note={i === 0} />
                    <T path={`paths.${i}.line`} as="p" className="agx-small" note={i === 0} />
                    <Btn path={`paths.${i}.link`} variant="link" arrow note={i === 0} />
                  </div>
                  <ItemRemove group="paths" index={i} />
                </div>
              ))}
            </div>
            <ItemAdd group="paths" />
          </>
        ) : null}
      </div>
    </Section>
  );
}

/* M04 ---------------------------------------------------------------- */
function Feature() {
  const { data, variant } = useMod();
  const benefits = useShown("benefits");
  return (
    <Section label="Feature">
      <div className={`agx-wrap agx-feature ${variant === "image-right" ? "agx-feature--right" : ""}`}>
        <div className="agx-feature__media">
          <Img path="image" className="agx-ratio-4x5 agx-rounded" />
        </div>
        <div className="agx-feature__body">
          <T path="eyebrow" as="p" className="agx-eyebrow" />
          <T path="h2" as="h2" className="agx-h2" />
          {benefits ? (
            <div className="agx-benefits">
              {list(data, "benefits").map((_, i) => (
                <div className="agx-benefit agx-item" key={i}>
                  <span className="agx-benefit__mark" aria-hidden="true" />
                  <div className="agx-col">
                    <T path={`benefits.${i}.title`} as="h3" className="agx-h3" note={i === 0} />
                    <T path={`benefits.${i}.body`} as="p" note={i === 0} />
                  </div>
                  <ItemRemove group="benefits" index={i} />
                </div>
              ))}
              <ItemAdd group="benefits" />
            </div>
          ) : null}
          <div className="agx-btns">
            <Btn path="cta" variant="outline" />
          </div>
        </div>
      </div>
    </Section>
  );
}

/* M05 ---------------------------------------------------------------- */
function Products() {
  const { data } = useMod();
  const bullets = useShown("cards.0.bullets.0");
  const cards = list(data, "cards");
  return (
    <Section label="Products">
      <div className="agx-wrap">
        <div className="agx-head agx-center">
          <T path="h2" as="h2" className="agx-h2" />
          <T path="intro" as="p" className="agx-lead" />
        </div>
        <div className={`agx-cards agx-cards--${cards.length}`}>
          {cards.map((card, i) => (
            <article className="agx-card agx-item" key={i}>
              <div className="agx-card__tile">
                <Img path={`cards.${i}.image`} className="agx-ratio-1x1" fit="contain" />
              </div>
              <div className="agx-card__body">
                <T path={`cards.${i}.type`} as="p" className="agx-kicker" note={i === 0} />
                <T path={`cards.${i}.name`} as="h3" className="agx-h3 agx-card__name" note={i === 0} />
                <T path={`cards.${i}.tagline`} as="p" note={i === 0} />
                {bullets ? (
                  <ul className="agx-bullets">
                    {(card.bullets as string[]).map((_, b) => (
                      <Fragment key={b}>
                        <li>
                          <T path={`cards.${i}.bullets.${b}`} note={i === 0 && b === 0} />
                        </li>
                      </Fragment>
                    ))}
                  </ul>
                ) : null}
                <T path={`cards.${i}.price`} as="p" className="agx-price" note={i === 0} />
                <div className="agx-btns agx-card__actions">
                  <Btn path={`cards.${i}.cta`} variant="primary" note={i === 0} />
                  <Btn path={`cards.${i}.link`} variant="link" arrow note={false} />
                </div>
              </div>
              <ItemRemove group="cards" index={i} />
            </article>
          ))}
        </div>
        <ItemAdd group="cards" />
      </div>
    </Section>
  );
}

/* M06 ---------------------------------------------------------------- */
function Steps() {
  const { data } = useMod();
  return (
    <Section label="How it works">
      <div className="agx-wrap">
        <div className="agx-head">
          <T path="h2" as="h2" className="agx-h2" />
        </div>
        <ol className="agx-steps">
          {list(data, "steps").map((_, i) => (
            <li className="agx-step agx-item" key={i}>
              <span className="agx-step__n">{i + 1}</span>
              <T path={`steps.${i}.title`} as="h3" className="agx-h3" note={i === 0} />
              <T path={`steps.${i}.body`} as="p" note={i === 0} />
              <ItemRemove group="steps" index={i} />
            </li>
          ))}
        </ol>
        <ItemAdd group="steps" />
      </div>
    </Section>
  );
}

/* M07 ---------------------------------------------------------------- */
function Proof() {
  const { data, variant } = useMod();
  const photo = useShown("image");
  return (
    <Section className="agx-sec--navy" label="Customer proof">
      <div className={`agx-wrap agx-proof ${photo ? "" : "agx-proof--solo"}`}>
        {photo ? (
          <div className="agx-proof__photo">
            <Img path="image" className="agx-ratio-1x1 agx-circle" />
          </div>
        ) : null}
        <div className="agx-proof__body">
          <blockquote className="agx-quote">
            <p>
              <span aria-hidden="true">“</span>
              <T path="quote" note={true} />
              <span aria-hidden="true">”</span>
            </p>
            <footer>
              <T path="name" as="strong" className="agx-quote__name" />
              <T path="role" as="span" className="agx-quote__role" />
            </footer>
          </blockquote>
          {variant === "stats" ? (
            <div className="agx-stats">
              {list(data, "stats").map((_, i) => (
                <div className={`agx-stat ${i === 1 ? "agx-stat--after" : ""}`} key={i}>
                  <T path={`stats.${i}.value`} as="p" className="agx-stat__value" note={i === 0} />
                  <T path={`stats.${i}.label`} as="p" className="agx-stat__label" note={i === 0} />
                </div>
              ))}
            </div>
          ) : null}
          <div className="agx-btns">
            <Btn path="link" variant="link-light" arrow />
          </div>
        </div>
      </div>
    </Section>
  );
}

/* M08 ---------------------------------------------------------------- */
function Compare() {
  const inArticle = useInArticle();
  return inArticle ? <ArtStatic label="Comparison" sec="aga-sec" /> : <CompareBlock />;
}

function CompareBlock() {
  const { data } = useMod();
  const columns = list(data, "columns");
  const notesOn = useShown("notes");
  const ctaOn = useShown("cta");
  return (
    <Section label="Comparison">
      <div className="agx-wrap">
        <div className="agx-head">
          <T path="h2" as="h2" className="agx-h2" />
          <T path="intro" as="p" className="agx-lead" />
          <Note>Live HTML table · 10 rows × 8 columns max · cells 14 words max</Note>
        </div>
        <div className="agx-tablebox">
          <table className="agx-table">
            <thead>
              <tr>
                {columns.map((_, c) => (
                  <th scope="col" key={c}>
                    <T path={`columns.${c}`} note={false} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list(data, "rows").map((row, r) => (
                <tr key={r} className="agx-item">
                  {(row.cells as string[]).map((_, c) =>
                    c === 0 ? (
                      <th scope="row" key={c}>
                        <T path={`rows.${r}.cells.${c}`} note={false} />
                        <ItemRemove group="rows" index={r} />
                      </th>
                    ) : (
                      <td key={c}>
                        <T path={`rows.${r}.cells.${c}`} note={false} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ItemAdd group="rows" />
        {notesOn ? <Paras group="notes" className="agx-tablenotes" /> : null}
        {ctaOn ? (
          <div className="agx-btns agx-tablecta">
            <Btn path="cta" variant="outline" />
          </div>
        ) : null}
      </div>
    </Section>
  );
}

/* M09 ---------------------------------------------------------------- */
function Resources() {
  const { data } = useMod();
  return (
    <Section label="Resources">
      <div className="agx-wrap">
        <div className="agx-head agx-head--row">
          <T path="h2" as="h2" className="agx-h2" />
          <Btn path="link" variant="link" arrow />
        </div>
        <div className="agx-docs">
          {list(data, "cards").map((_, i) => (
            <div className="agx-doc agx-item" key={i}>
              <Img path={`cards.${i}.image`} className="agx-ratio-5x7" />
              <div className="agx-doc__body">
                <T path={`cards.${i}.tag`} as="span" className="agx-tag" note={i === 0} />
                <T path={`cards.${i}.title`} as="h3" className="agx-doc__title" note={i === 0} />
                <T path={`cards.${i}.meta`} as="p" className="agx-meta" note={i === 0} />
                <DocLink index={i} />
              </div>
              <ItemRemove group="cards" index={i} />
            </div>
          ))}
        </div>
        <ItemAdd group="cards" />
      </div>
    </Section>
  );
}

function DocLink({ index }: { index: number }) {
  const { data, editing } = useMod();
  const href = String(getAt(data, `cards.${index}.href`) ?? "");
  if (!editing) {
    const link = publicHref(href);
    return (
      <a className="agx-link" href={link.href} {...(link.external ? { target: "_blank", rel: "noreferrer" } : {})}>
        Download PDF
      </a>
    );
  }
  return <DocLinkEdit index={index} href={href} />;
}

function DocLinkEdit({ index, href }: { index: number; href: string }) {
  const { uid } = useMod();
  const update = useBuilder((s) => s.updateField);
  return (
    <label className="agx-doclink" onClick={(e) => e.stopPropagation()}>
      <span className="agx-link">Download PDF</span>
      <input
        type="text"
        value={href}
        placeholder="Paste the PDF link"
        aria-label="PDF link"
        data-missing={!href ? "true" : undefined}
        onChange={(e) => update(uid, `cards.${index}.href`, e.target.value.trim())}
      />
    </label>
  );
}

/* M10 ---------------------------------------------------------------- */
function Faq() {
  const inArticle = useInArticle();
  return inArticle ? <ArtStatic label="Questions" sec="aga-sec" /> : <FaqBlock />;
}

function FaqBlock() {
  const { data, editing } = useMod();
  const support = useShown("help");
  return (
    <Section label="Questions">
      <div className="agx-wrap agx-faq">
        <div className="agx-faq__side">
          <T path="h2" as="h2" className="agx-h2" />
          {support ? (
            <p className="agx-small">
              <T path="help" /> <Btn path="helpLink" variant="link" note={false} />
            </p>
          ) : null}
        </div>
        <div className="agx-faq__list">
          {list(data, "items").map((_, i) =>
            editing ? (
              <div className="agx-faq__item agx-item" key={i}>
                <T path={`items.${i}.q`} as="p" className="agx-faq__q" note={i === 0} />
                <T path={`items.${i}.a`} as="p" note={i === 0} />
                <ItemRemove group="items" index={i} />
              </div>
            ) : (
              <details className="agx-faq__item" key={i} open={i === 0}>
                <summary className="agx-faq__q">{data.items[i].q}</summary>
                <p>{data.items[i].a}</p>
              </details>
            ),
          )}
          <ItemAdd group="items" />
        </div>
      </div>
    </Section>
  );
}

/* M11 ---------------------------------------------------------------- */
function CtaBand() {
  const inArticle = useInArticle();
  return inArticle ? <ArtStatic label="Next step" sec="aga-sec aga-sec--end" /> : <CtaBlock />;
}

function CtaBlock() {
  const { variant, data, editing } = useMod();
  const phone = String(data.phone ?? "");
  return (
    <Section base="agx-ctaband" label="Next step">
      <svg className="agx-wave" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 H1440 V22 C1180 62 980 4 720 24 C460 44 260 60 0 30 Z" fill="currentColor" />
      </svg>
      <div className="agx-wrap agx-center agx-ctaband__inner">
        <T path="h2" as="h2" className="agx-h2 agx-h2--light" />
        <T path="line" as="p" className="agx-ctaband__line" />
        <div className="agx-btns agx-btns--center">
          <Btn path="cta" variant="cyan" />
          {variant === "phone" ? (
            editing ? (
              <span className="agx-phone">
                Call <T path="phone" note={false} />
              </span>
            ) : phone ? (
              <a className="agx-phone" href={`tel:+1${phone.replace(/\D/g, "")}`}>
                Call {phone}
              </a>
            ) : null
          ) : null}
        </div>
        <T path="assure" as="p" className="agx-ctaband__assure" />
      </div>
    </Section>
  );
}

/* M12 ---------------------------------------------------------------- */
function Explainer() {
  const { data, variant } = useMod();
  const items = list(data, "items");
  const Tag = variant === "numbered" ? "ol" : "ul";
  return (
    <Section label="Explainer">
      <div className={`agx-wrap agx-explainer ${variant === "stacked" ? "agx-explainer--stacked" : ""}`}>
        <div className="agx-explainer__text">
          <T path="eyebrow" as="p" className="agx-eyebrow" />
          <T path="h2" as="h2" className="agx-h2" />
          <Paras className="agx-prose" />
          <div className="agx-btns">
            <Btn path="cta" variant="outline" />
          </div>
        </div>
        <div className="agx-listcard">
          <T path="listTitle" as="h3" className="agx-listcard__title" />
          <Tag className={`agx-checklist ${variant === "numbered" ? "agx-checklist--num" : ""}`}>
            {items.map((_, i) => (
              <li className="agx-item" key={i}>
                <span className="agx-checklist__mark" aria-hidden="true">
                  {variant === "numbered" ? (
                    i + 1
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </span>
                <T path={`items.${i}`} note={i === 0} />
                <ItemRemove group="items" index={i} />
              </li>
            ))}
          </Tag>
          <ItemAdd group="items" />
        </div>
      </div>
    </Section>
  );
}

/* M13 ---------------------------------------------------------------- */
function Grid() {
  const { data, variant } = useMod();
  const items = list(data, "items");
  const head = (
    <div className={`agx-grid__head ${variant === "split" ? "" : "agx-center"}`}>
      <T path="eyebrow" as="p" className="agx-eyebrow" />
      <T path="h2" as="h2" className="agx-h2" />
      <T path="intro" as="p" className="agx-lead" />
    </div>
  );
  const cells = (
    <div className={`agx-grid__items agx-grid__items--${variant}`}>
      {items.map((_, i) => (
        <div className="agx-gridcard agx-item" key={i}>
          <IconSlot path={`items.${i}.icon`} />
          <T path={`items.${i}.title`} as="h3" className="agx-h3" note={i === 0} />
          <T path={`items.${i}.body`} as="p" note={i === 0} />
          <ItemRemove group="items" index={i} />
        </div>
      ))}
    </div>
  );
  const button = (
    <div className={`agx-btns ${variant === "split" ? "" : "agx-btns--center"}`}>
      <Btn path="cta" variant="primary" />
    </div>
  );
  return (
    <Section label="Key points">
      <div className={`agx-wrap agx-grid agx-grid--${variant}`}>
        {variant === "split" ? (
          <>
            <div className="agx-grid__side">
              {head}
              {button}
            </div>
            <div>
              {cells}
              <ItemAdd group="items" />
            </div>
          </>
        ) : (
          <>
            {head}
            {cells}
            <ItemAdd group="items" />
            {button}
          </>
        )}
      </div>
    </Section>
  );
}

/* M14 ---------------------------------------------------------------- */
function Audience() {
  const { data, variant } = useMod();
  const items = list(data, "items");
  return (
    <Section label="Who it is for">
      <div className={`agx-wrap agx-aud agx-aud--${variant}`}>
        <div className="agx-aud__intro">
          {variant === "image" ? <Img path="image" className="agx-ratio-3x2 agx-rounded agx-aud__img" /> : null}
          <T path="eyebrow" as="p" className="agx-eyebrow" />
          <T path="h2" as="h2" className="agx-h2" />
          <T path="sub" as="p" className="agx-subhead" />
          <T path="body" as="p" />
          <div className="agx-btns">
            <Btn path="cta" variant="outline" />
          </div>
        </div>
        <div className="agx-aud__list">
          {items.map((_, i) => (
            <div className="agx-aud__item agx-item" key={i}>
              <IconSlot path={`items.${i}.icon`} />
              <div className="agx-col">
                <T path={`items.${i}.title`} as="h3" className="agx-h3" note={i === 0} />
                <T path={`items.${i}.body`} as="p" className="agx-aud__examples" note={i === 0} />
              </div>
              <ItemRemove group="items" index={i} />
            </div>
          ))}
          <ItemAdd group="items" />
        </div>
      </div>
    </Section>
  );
}

/* M15 ---------------------------------------------------------------- */
function Statement() {
  const { variant } = useMod();
  return (
    <Section label="Statement">
      <div className={`agx-wrap agx-stmt agx-stmt--${variant}`}>
        <div className="agx-stmt__head">
          <T path="eyebrow" as="p" className="agx-eyebrow" />
          <T path="h2" as="h2" className="agx-h2" />
        </div>
        <div className="agx-stmt__body">
          <Paras className="agx-prose" />
          <T path="statement" as="p" className="agx-stmt__line" />
          <div className={`agx-btns ${variant === "center" ? "agx-btns--center" : ""}`}>
            <Btn path="cta" variant="primary" />
          </div>
        </div>
      </div>
    </Section>
  );
}

/* M16 ---------------------------------------------------------------- */
function Story() {
  const { variant } = useMod();
  const image = useShown("image");
  return (
    <Section label="Story">
      <div className={`agx-wrap agx-story ${variant === "image-left" ? "agx-story--left" : ""} ${image ? "" : "agx-story--solo"}`}>
        <div className="agx-story__body">
          <T path="eyebrow" as="p" className="agx-eyebrow" />
          <T path="h2" as="h2" className="agx-h2" />
          <Paras className="agx-prose" />
          <div className="agx-btns">
            <Btn path="cta" variant="outline" />
          </div>
        </div>
        {image ? (
          <div className="agx-story__media">
            <Img path="image" className="agx-ratio-3x2 agx-rounded" />
          </div>
        ) : null}
      </div>
    </Section>
  );
}

/* M17 ---------------------------------------------------------------- */
function PostLink({ index }: { index: number }) {
  const { data, uid } = useMod();
  const update = useBuilder((s) => s.updateField);
  const href = String(getAt(data, `posts.${index}.href`) ?? "");
  return (
    <label className="agx-doclink" onClick={(e) => e.stopPropagation()}>
      <input
        type="text"
        value={href}
        placeholder="Paste the post's link"
        aria-label="Post link"
        data-missing={!href ? "true" : undefined}
        onChange={(e) => update(uid, `posts.${index}.href`, e.target.value.trim())}
      />
    </label>
  );
}

function SearchGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.5 13.5L17 17" />
    </svg>
  );
}

/** The post list. Editing: every post in the order written, the first one featured. Otherwise: as the
    website shows it, newest first, with the same script the exported code carries. */
function Posts() {
  const { data, editing } = useMod();
  const posts = list(data, "posts") as PostVal[];
  const featOn = useShown("featuredLabel") && posts.length > 1;
  const searchOn = useShown("searchLabel");
  const audOn = useShown("posts.0.audience");
  const excerptOn = useShown("posts.0.excerpt");
  const authorOn = useShown("posts.0.author");
  const readOn = useShown("posts.0.read");
  const audiences = audOn ? tagSet(posts, "audience") : [];
  const topics = tagSet(posts, "topic");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editing || !root.current) return;
    // The same script the website gets; it only hides and shows what is already drawn
    new Function("root", POSTS_JS)(root.current);
  }, [editing]);

  const tools = (live: boolean) => {
    const chip = (kind: string, label: string, value: string, on = false) =>
      live ? (
        <a key={value} className="agb-chip" href={value ? `?${kind}=${value}` : "?"} data-agb-chip={kind} data-value={value} aria-current={on ? "true" : undefined}>
          {label}
        </a>
      ) : (
        <span key={value} className="agb-chip" aria-current={on ? "true" : undefined}>
          {label}
        </span>
      );
    if (!searchOn && audiences.length < 2 && topics.length < 2) return null;
    return (
      <div className="agb-tools">
        {searchOn ? (
          live ? (
            <form className="agb-search" role="search" onSubmit={(e) => e.preventDefault()}>
              <label className="agb-sr" htmlFor="agb-q">
                {String(data.searchLabel || "Search articles")}
              </label>
              <SearchGlyph />
              <input id="agb-q" type="search" name="q" placeholder={String(data.searchLabel || "Search articles")} autoComplete="off" data-agb-q />
            </form>
          ) : (
            <div className="agb-search agb-search--edit">
              <SearchGlyph />
              <T path="searchLabel" as="span" className="agb-search__fake" />
            </div>
          )
        ) : null}
        {audiences.length > 1 ? (
          <div className="agb-row" role="group" aria-label="Audience">
            <span className="agb-row__label" aria-hidden="true">
              For
            </span>
            {chip("audience", "Everyone", "", true)}
            {audiences.map((a) => chip("audience", a, slugTag(a)))}
          </div>
        ) : null}
        {topics.length > 1 ? (
          <div className="agb-row" role="group" aria-label="Topic">
            <span className="agb-row__label" aria-hidden="true">
              Topic
            </span>
            {chip("topic", "All topics", "", true)}
            {topics.map((x) => chip("topic", x, slugTag(x)))}
          </div>
        ) : null}
        {!live ? <Note>Filters build themselves from each post&apos;s Topic and Audience · Preview (P) to try them</Note> : null}
      </div>
    );
  };

  if (editing) {
    const card = (i: number, featured: boolean) => (
      <div className={featured ? "agb-feat agx-item" : "agb-card agx-item"} key={i}>
        <Img path={`posts.${i}.image`} className={featured ? "agb-feat__img" : "agb-card__img"} />
        <div className={featured ? "agb-feat__body" : "agb-card__body"}>
          {featured ? <T path="featuredLabel" as="p" className="agb-feat__label" /> : null}
          <div className="agb-tags">
            <T path={`posts.${i}.topic`} as="span" className="agb-tag" note={i === 0} />
            <T path={`posts.${i}.audience`} as="span" className="agb-tag agb-tag--aud" note={i === 0} />
          </div>
          <T path={`posts.${i}.title`} as="h3" className={featured ? "agb-feat__title" : "agb-card__title"} note={i === 0} />
          <T path={`posts.${i}.excerpt`} as="p" className={featured ? "agb-feat__excerpt" : "agb-card__excerpt"} note={i === 0} />
          <p className="agb-meta agb-meta--edit">
            <T path={`posts.${i}.author`} note={i === 0} />
            <T path={`posts.${i}.date`} note={i === 0} />
            <T path={`posts.${i}.read`} note={i === 0} />
          </p>
          <PostLink index={i} />
        </div>
        <ItemRemove group="posts" index={i} />
      </div>
    );
    return (
      <Section label="Articles">
        <style>{POSTS_CSS}</style>
        <div className="agx-wrap">
          <div className="agb agb--edit">
            <div className="agb-head">
              <T path="h2" as="h2" className="agb-h2" />
              <p className="agb-count">{posts.length === 1 ? "1 article" : `${posts.length} articles`}</p>
            </div>
            {featOn ? card(0, true) : null}
            {tools(false)}
            <div className="agb-grid">{posts.map((_, i) => (featOn && i === 0 ? null : card(i, false)))}</div>
            <ItemAdd group="posts" />
            <Note>The first post is the featured one · on the website the rest sort newest first, {PAGE_SIZE} at a time</Note>
          </div>
        </div>
      </Section>
    );
  }

  const featured = featOn ? posts[0] : null;
  const sorted = newestFirst(posts.map((p, i) => ({ ...p, i })));
  const href = (p: PostVal) => {
    const l = publicHref(p.href);
    return { href: l.href, ...(l.external ? { target: "_blank", rel: "noreferrer" } : {}) };
  };
  const tags = (p: PostVal) => {
    const all = [...tagsOf(p.topic).map((x) => ({ x, aud: false })), ...(audiences.length ? audiencesOf(p, audiences).map((x) => ({ x, aud: true })) : [])];
    return all.length ? (
      <ul className="agb-tags" aria-label="Filed under">
        {all.map(({ x, aud }) => (
          <li key={`${aud}${x}`} className={aud ? "agb-tag agb-tag--aud" : "agb-tag"}>
            {x}
          </li>
        ))}
      </ul>
    ) : null;
  };
  const meta = (p: PostVal) => (
    <p className="agb-meta">
      {authorOn && p.author ? <span>{p.author}</span> : null}
      {p.date ? validDate(p.date) ? <time dateTime={p.date.trim()}>{showDate(p.date)}</time> : <span>{p.date}</span> : null}
      {readOn && p.read ? <span>{p.read}</span> : null}
    </p>
  );
  const total = posts.length;
  return (
    <Section label="Articles">
      <style>{POSTS_CSS}</style>
      <div className="agx-wrap">
        <div className="agb" data-agb data-page-size={PAGE_SIZE} ref={root}>
          <div className="agb-head">
            <h2 className="agb-h2">{String(data.h2 ?? "")}</h2>
            <p className="agb-count" data-agb-count role="status" aria-live="polite">
              {total === 1 ? "1 article" : `${total} articles`}
            </p>
          </div>
          {featured ? (
            <article className="agb-feat" data-agb-featured aria-label={String(data.featuredLabel ?? "Featured")}>
              <Img path="posts.0.image" className="agb-feat__img" />
              <div className="agb-feat__body">
                <p className="agb-feat__label">{String(data.featuredLabel ?? "")}</p>
                {tags(featured)}
                <h3 className="agb-feat__title">
                  <a {...href(featured)}>{featured.title}</a>
                </h3>
                {excerptOn && featured.excerpt ? <p className="agb-feat__excerpt">{featured.excerpt}</p> : null}
                {meta(featured)}
                <a className="agb-feat__go" {...href(featured)} aria-hidden="true" tabIndex={-1}>
                  Read the article
                </a>
              </div>
            </article>
          ) : null}
          {tools(true)}
          <ul className="agb-grid">
            {sorted.map((p) => (
              <li
                className="agb-card"
                key={p.i}
                data-agb-card
                data-topic={tagsOf(p.topic).map(slugTag).join(" ")}
                data-audience={audiences.length ? audiencesOf(p, audiences).map(slugTag).join(" ") : ""}
                data-agb-dup={featured && p.i === 0 ? "" : undefined}
                hidden={featured && p.i === 0 ? true : undefined}
              >
                <article>
                  <Img path={`posts.${p.i}.image`} className="agb-card__img" />
                  <div className="agb-card__body">
                    {tags(p)}
                    <h3 className="agb-card__title">
                      <a {...href(p)}>{p.title}</a>
                    </h3>
                    {excerptOn && p.excerpt ? <p className="agb-card__excerpt">{p.excerpt}</p> : null}
                    {meta(p)}
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <div className="agb-empty" data-agb-empty hidden>
            <p>No articles match.</p>
            <button type="button" className="agb-clear" data-agb-clear>
              Clear the filters
            </button>
          </div>
          <div className="agb-foot" data-agb-foot hidden>
            <button type="button" className="agb-more" data-agb-more>
              Load more
            </button>
            <p className="agb-count" data-agb-shown />
          </div>
        </div>
      </div>
    </Section>
  );
}

/* M18–M24: the article blocks ------------------------------------------ */
function HrefField({ path, placeholder, label }: { path: string; placeholder: string; label: string }) {
  const { data, uid } = useMod();
  const update = useBuilder((s) => s.updateField);
  const href = String(getAt(data, path) ?? "");
  return (
    <label className="agx-doclink" onClick={(e) => e.stopPropagation()}>
      <input type="text" value={href} placeholder={placeholder} aria-label={label} data-missing={!href ? "true" : undefined} onChange={(e) => update(uid, path, e.target.value.trim())} />
    </label>
  );
}

/** The page's main headings, for the Contents block. */
function useToc() {
  const page = useBuilder((s) => activePage(s));
  const { uid } = useMod();
  return page?.modules.some((m) => m.uid === uid) ? tocOf(page) : [];
}

/** In a blog post, the table, FAQ and call to action are drawn in the article's own column once editing is off. */
function useInArticle() {
  const { uid, editing } = useMod();
  return useBuilder((s) => {
    const page = activePage(s);
    return !editing && !!page && page.modules.some((m) => m.uid === uid) && page.modules.some((m) => m.type === "arthead");
  });
}

/** Out of editing: the block exactly as the article code writes it. */
function ArtStatic({ label, sec }: { label: string; sec: string }) {
  const ctx = useMod();
  const d = ctx.data as any;
  const toc = useToc();
  // A header has one picture and Related has up to three; each may be a file kept in this browser
  const pics: (ImageVal | undefined)[] = [d.image, d.posts?.[0]?.image, d.posts?.[1]?.image, d.posts?.[2]?.image];
  const u0 = useImageUrl(pics[0]?.id);
  const u1 = useImageUrl(pics[1]?.id);
  const u2 = useImageUrl(pics[2]?.id);
  const u3 = useImageUrl(pics[3]?.id);
  const stored = [u0, u1, u2, u3];
  const root = useRef<HTMLDivElement>(null);
  const mod = { uid: ctx.uid, type: ctx.type, variant: ctx.variant, data: ctx.data, hidden: ctx.hidden, anchor: ctx.anchor } as ModuleInstance;
  const html = artBlockHtml(mod, {
    toc,
    url: typeof window === "undefined" ? "" : window.location.href.split("#")[0],
    imageUrl: (im) => (im?.id ? stored[pics.findIndex((p) => p?.id === im.id)] ?? "" : im?.src ?? ""),
  });
  useEffect(() => {
    if (root.current) new Function("root", ART_JS)(root.current);
  }, [html]);
  return (
    <Section label={label} className={sec}>
      <style>{ART_CSS}</style>
      <div className="agx-wrap" ref={root} dangerouslySetInnerHTML={{ __html: html }} />
    </Section>
  );
}

function ArtEdit({ label, sec, wide = false, cls = "", children }: { label: string; sec: string; wide?: boolean; cls?: string; children: React.ReactNode }) {
  return (
    <Section label={label} className={sec}>
      <style>{ART_CSS}</style>
      <div className="agx-wrap">
        <div className={`aga ${wide ? "aga--wide" : ""} ${cls}`}>{children}</div>
      </div>
    </Section>
  );
}

function ArtHead() {
  const { editing } = useMod();
  if (!editing) return <ArtStatic label="Article header" sec="aga-sec aga-sec--top" />;
  return (
    <ArtEdit label="Article header" sec="aga-sec aga-sec--top">
      <div className="aga-crumb aga-edit-row">
        <span>Home ›</span>
        <T path="crumb" />
        <HrefField path="crumbHref" placeholder="The blog index, e.g. /blog" label="Section link" />
      </div>
      <div className="aga-tags">
        <T path="topic" as="span" className="aga-tag" />
        <T path="audience" as="span" className="aga-tag aga-tag--aud" />
      </div>
      <T path="h1" as="h1" className="aga-h1" />
      <T path="dek" as="p" className="aga-dek" />
      <div className="aga-by aga-edit-row">
        <span>By</span>
        <T path="author" />
        <T path="authorRole" />
        <span>· Published</span>
        <T path="date" />
        <span>· Updated</span>
        <T path="updated" />
        <span>·</span>
        <T path="read" />
        <Note>Dates as YYYY-MM-DD · Copy link, LinkedIn and Email buttons are added for you</Note>
      </div>
      <div className="aga-figure">
        <Img path="image" className="agx-ratio-3x2" />
      </div>
    </ArtEdit>
  );
}

function Takeaways() {
  const { data, editing } = useMod();
  if (!editing) return <ArtStatic label="Key takeaways" sec="aga-sec" />;
  return (
    <ArtEdit label="Key takeaways" sec="aga-sec" cls="aga-key">
      <T path="h2" as="h2" className="aga-h2" />
      <ul>
        {list(data, "items").map((_, i) => (
          <li className="agx-item" key={i}>
            <T path={`items.${i}`} note={i === 0} />
            <ItemRemove group="items" index={i} />
          </li>
        ))}
      </ul>
      <ItemAdd group="items" />
    </ArtEdit>
  );
}

function Contents() {
  const { editing } = useMod();
  const toc = useToc();
  if (!editing) return <ArtStatic label="Contents" sec="aga-sec" />;
  return (
    <ArtEdit label="Contents" sec="aga-sec" cls="aga-toc">
      <T path="h2" as="h2" className="aga-h2" />
      <ol>
        {toc.map((x) => (
          <li key={x.id}>{x.label}</li>
        ))}
      </ol>
      <Note>Builds itself from the main headings below · sub-headings stay out</Note>
    </ArtEdit>
  );
}

function Prose() {
  const { data, editing, variant } = useMod();
  const bulletsOn = useShown("bullets");
  if (!editing) return <ArtStatic label="Article section" sec="aga-sec" />;
  return (
    <ArtEdit label="Article section" sec="aga-sec" cls="aga-prose">
      <T path="h2" as={variant === "h3" ? "h3" : "h2"} className={variant === "h3" ? "aga-h3" : "aga-h2"} />
      <Paras group="paras" />
      {bulletsOn ? (
        <>
          <ul className="aga-list">
            {list(data, "bullets").map((_, i) => (
              <li className="agx-item" key={i}>
                <T path={`bullets.${i}`} note={i === 0} />
                <ItemRemove group="bullets" index={i} />
              </li>
            ))}
          </ul>
          <ItemAdd group="bullets" />
        </>
      ) : null}
      <T path="note" as="p" className="aga-note" />
    </ArtEdit>
  );
}

function Sources() {
  const { data, editing } = useMod();
  if (!editing) return <ArtStatic label="Sources" sec="aga-sec" />;
  return (
    <ArtEdit label="Sources" sec="aga-sec" cls="aga-src">
      <T path="h2" as="h2" className="aga-h2" />
      <ol>
        {list(data, "items").map((_, i) => (
          <li className="agx-item" key={i}>
            <T path={`items.${i}.label`} note={i === 0} />
            <HrefField path={`items.${i}.href`} placeholder="Paste the source's link" label="Source link" />
            <ItemRemove group="items" index={i} />
          </li>
        ))}
      </ol>
      <ItemAdd group="items" />
    </ArtEdit>
  );
}

function Related() {
  const { data, editing } = useMod();
  if (!editing) return <ArtStatic label="Related articles" sec="aga-sec aga-sec--end" />;
  return (
    <ArtEdit label="Related articles" sec="aga-sec aga-sec--end" wide>
      <T path="h2" as="h2" className="aga-h2" />
      <div className="aga-rel">
        {list(data, "posts").map((_, i) => (
          <div className="agx-item" key={i} style={{ border: "1px solid var(--aga-line)", borderRadius: 12, background: "#fff" }}>
            <Img path={`posts.${i}.image`} className="agx-ratio-3x2" />
            <div className="aga-rel__body">
              <T path={`posts.${i}.topic`} as="span" className="aga-tag" note={i === 0} />
              <T path={`posts.${i}.title`} as="h3" note={i === 0} />
              <small className="aga-edit-row">
                <T path={`posts.${i}.date`} note={false} />
                <T path={`posts.${i}.read`} note={false} />
              </small>
              <HrefField path={`posts.${i}.href`} placeholder="Paste the post's link" label="Post link" />
            </div>
            <ItemRemove group="posts" index={i} />
          </div>
        ))}
      </div>
      <ItemAdd group="posts" />
    </ArtEdit>
  );
}

function Signup() {
  const { editing } = useMod();
  if (!editing) return <ArtStatic label="Newsletter signup" sec="aga-sec" />;
  return (
    <ArtEdit label="Newsletter signup" sec="aga-sec" cls="aga-sign">
      <div>
        <T path="h2" as="h2" className="aga-h2" />
        <T path="line" as="p" />
      </div>
      <div>
        <div className="aga-edit-row" style={{ alignItems: "center" }}>
          <span className="agb-search--edit" style={{ flex: "1 1 160px", paddingLeft: 14 }}>
            Email address
          </span>
          <T path="button" as="span" className="agx-btn agx-btn--primary" />
        </div>
        <HrefField path="action" placeholder="Paste the form address from the email platform" label="Form address" />
      </div>
    </ArtEdit>
  );
}

export const RENDERERS: Record<ModuleType, () => React.ReactElement> = {
  hero: Hero,
  trust: Trust,
  intro: Intro,
  feature: Feature,
  products: Products,
  steps: Steps,
  proof: Proof,
  compare: Compare,
  resources: Resources,
  faq: Faq,
  cta: CtaBand,
  explainer: Explainer,
  grid: Grid,
  audience: Audience,
  statement: Statement,
  story: Story,
  posts: Posts,
  arthead: ArtHead,
  takeaways: Takeaways,
  contents: Contents,
  prose: Prose,
  sources: Sources,
  related: Related,
  signup: Signup,
};
