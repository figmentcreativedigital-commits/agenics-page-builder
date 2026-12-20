"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { renderEmail } from "@/lib/email/render";
import { TEMPLATES, emailFrom } from "@/lib/email/templates";
import type { EmailDoc } from "@/lib/types";

/** A small picture of an email: the real HTML, scaled down to the box. */
export function EmailThumb({ email, className = "pb-email__thumb" }: { email: EmailDoc; className?: string }) {
  const html = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return renderEmail(email, { editor: true, origin }).doc;
  }, [email]);
  const box = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0.35);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={box} className={className} aria-hidden="true">
      <iframe srcDoc={html} title="" tabIndex={-1} style={{ transform: `scale(${scale})` }} />
    </span>
  );
}

/** The five email templates as cards, each with a picture of the email it makes. */
export function EmailTemplates({ onPick }: { onPick: (templateId: string) => void }) {
  const samples = useMemo(() => TEMPLATES.map((t) => ({ t, email: emailFrom(t.id, "") })), []);
  return (
    <div className="pb-email__templates">
      {samples.map(({ t, email }) => (
        <button key={t.id} type="button" className="pb-gcard pb-email__tcard" onClick={() => onPick(t.id)}>
          <EmailThumb email={email} />
          <b>{t.name}</b>
          <small>{t.use}</small>
        </button>
      ))}
    </div>
  );
}
