"use client";

import { useHeld } from "../Presence";
import { useNoted } from "../Comments";

import { useEffect, useMemo, useRef, useState } from "react";
import { getImageBlob } from "@/lib/images";
import { hrefs } from "@/lib/email/export";
import { renderEmail, resolveSrc } from "@/lib/email/render";
import { useRules } from "@/lib/tracking";
import type { EmailDoc, EmailImage } from "@/lib/types";

/** Object URLs for the pictures uploaded into this email, so the editor can show them. */
function useUploads(email: EmailDoc): Record<string, string> {
  const ids = useMemo(
    () =>
      [...new Set(email.blocks.map((b) => (b.data as { image?: EmailImage }).image).filter((i): i is EmailImage => !!i?.id && !i.src).map((i) => i.id as string))].sort().join(","),
    [email.blocks],
  );
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    (async () => {
      const next: Record<string, string> = {};
      for (const id of ids ? ids.split(",") : []) {
        const blob = await getImageBlob(id);
        if (blob) {
          next[id] = URL.createObjectURL(blob);
          made.push(next[id]);
        }
      }
      if (live) setUrls(next);
    })();
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ids]);
  return urls;
}

/**
 * The email as it goes out, drawn in a frame so no builder style touches it. Clicking a block
 * selects it; links don't navigate. Phone draws the same HTML 390 pixels wide, so the email's
 * own phone rules apply.
 */
export function EmailFrame({
  email,
  selected,
  phone,
  onSelect,
}: {
  email: EmailDoc;
  selected: string | null;
  phone: boolean;
  onSelect: (uid: string | null) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const uploads = useUploads(email);
  const pick = useRef(onSelect);
  useEffect(() => {
    pick.current = onSelect;
  }, [onSelect]);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  // Links show with their UTM tags, as they go out (a change to the rules redraws them)
  const tax = useRules((s) => s.taxonomy);
  const held = useHeld("email", email.id);
  const noted = useNoted("email", email.id);
  const html = useMemo(
    () =>
      renderEmail(email, {
        editor: !phone,
        selected: phone ? null : selected,
        held,
        noted,
        origin,
        href: hrefs(email),
        src: (img) => (img.id && !img.src ? uploads[img.id] ?? "" : resolveSrc(img, origin)),
      }).doc.replace("<body style=\"margin: 0; padding: 0; background-color: #F4F5F7;\">", '<body style="margin: 0; padding: 0; background-color: transparent;">'),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tax: hrefs reads the current rules
    [email, selected, phone, uploads, origin, tax, held, noted],
  );

  useEffect(() => {
    const el = frame.current;
    const doc = el?.contentDocument;
    if (!el || !doc) return;
    doc.open();
    doc.write(html);
    doc.close();
    const fit = () => {
      el.style.height = `${Math.max(200, doc.documentElement.scrollHeight)}px`;
    };
    fit();
    doc.querySelectorAll("img").forEach((img) => img.addEventListener("load", fit));
    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      if (phone) return;
      const row = (e.target as Element | null)?.closest?.("[data-uid]");
      pick.current(row?.getAttribute("data-uid") ?? null);
    };
    doc.addEventListener("click", onClick);
    const ro = new ResizeObserver(fit);
    ro.observe(doc.documentElement);
    return () => {
      doc.removeEventListener("click", onClick);
      ro.disconnect();
    };
  }, [html, phone]);

  // Keep the selected block in view
  useEffect(() => {
    if (!selected || phone) return;
    const row = frame.current?.contentDocument?.querySelector(`[data-uid="${selected}"]`);
    if (!row || !frame.current) return;
    const box = frame.current.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const scroller = frame.current.closest(".pb-email__canvas");
    if (scroller && (box.top + r.top < 80 || box.top + r.bottom > window.innerHeight)) {
      scroller.scrollBy({ top: box.top + r.top - 120, behavior: "smooth" });
    }
  }, [selected, phone]);

  return (
    <iframe
      ref={frame}
      className={`pb-email__frame ${phone ? "is-phone" : ""}`}
      title={phone ? "The email on a phone" : "The email. Click a part to change it."}
      style={{ width: phone ? 390 : 640 }}
    />
  );
}
