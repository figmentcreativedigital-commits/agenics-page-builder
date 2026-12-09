/**
 * The Agenics UTM Builder, seen from the page builder's server (server only).
 *
 * UTM_ENGINE_URL (optional) points at another copy of the UTM tool, such as a test copy or the
 * QA suite's stand-in. UTM_LOG_KEY is the key the UTM tool expects from the builder
 * (BUILDER_LOG_KEY there). It's set in Vercel for Production only, so previews never write to
 * the live log. Neither ever reaches the browser.
 */
import { DEFAULT_ENGINE_URL } from "./utm-rules";

export function engineUrl(): string {
  const v = (process.env.UTM_ENGINE_URL ?? "").trim().replace(/\/+$/, "");
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(v) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(v)) return v;
  return DEFAULT_ENGINE_URL;
}

export const logKey = () => (process.env.UTM_LOG_KEY ?? "").trim();
