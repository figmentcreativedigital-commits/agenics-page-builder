import { NextResponse } from "next/server";
import { isTaxonomy } from "@/lib/utm-rules";
import { engineUrl } from "@/lib/utm-server";

/**
 * The UTM tool's lists and rules, fetched live. When the tool can't be reached the answer is
 * still 200, with taxonomy null, and the browser uses its saved or built-in copy.
 */
export async function GET() {
  const engine = engineUrl();
  const headers = { "Cache-Control": "no-store" };
  try {
    const res = await fetch(`${engine}/api/taxonomy`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const taxonomy = res.ok ? await res.json() : null;
    if (!isTaxonomy(taxonomy)) {
      return NextResponse.json({ taxonomy: null, error: "The UTM tool's answer wasn't in the expected form.", engineUrl: engine }, { headers });
    }
    return NextResponse.json({ taxonomy, engineUrl: engine }, { headers });
  } catch {
    return NextResponse.json({ taxonomy: null, error: "The UTM tool didn't answer.", engineUrl: engine }, { headers });
  }
}
