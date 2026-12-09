# Phase 0: link tracking plan

December 9, 2026. Covers only the UTM integration (handoff phase 5, done first).

**Status:** part A is live on the UTM tool. Part B is built on the builder's `utm-tracking` branch, with the `tracking` QA suite. Not merged.

## What changes from the handoff

| Handoff says | This plan does | Why |
| --- | --- | --- |
| "Agenics has no engine. Start with an Agenics taxonomy file inside the builder." | The builder reads its rules live from the Agenics UTM Builder (https://agenics-utm-engine.vercel.app), with a built-in copy for when it can't be reached. | The engine now exists. One place to add a value, the same way onDiem Studio reads from the onDiem engine. |
| Phase 5 comes after projects (phase 1). | Phase 5 comes first and works on today's pages. | It's what's wanted now. When projects arrive, a page's tracking moves up to its project with one upgrade. |
| Tracked links live on email buttons, captions and ads. | Until those exist, each page has a list of tracked links, one per channel. | Email, social and ads are phases 6, 8 and 11. They will reuse the same tracked link record. |

## How onDiem Studio does it (read from the live page, module `studio-utm`)

The Studio repo is private and wasn't available, so this comes from the live app's link tracking module. The test suites (`qa/utm.mjs`, `qa/dest.mjs`) weren't readable.

- **Rules from the engine.** Studio fetches `/api/taxonomy` from the engine (5 second timeout), keeps the last good copy in the browser, and falls back to a copy built into the page. A label shows "Live from UTM engine" or "Offline copy".
- **Same rules, copied.** Studio re-implements the engine's `buildUTMParams` against that data. Nothing checks that the two stay the same.
- **Campaign set once.** Goal, audience, initiative, market, timeframe and channel are set once per campaign. Each button adds its own placement, action, variant and keyword.
- **Default destination.** A campaign can have a default address. A button whose address Studio chose is marked "auto" and follows the default. A button someone set by hand never moves, and "Use for all" puts every button back on the default.
- **Addresses.** Anything that isn't a full `http(s)://` address is refused with a note. Existing `utm_` parameters are stripped from a pasted address.
- **Round trip.** "Open in UTM Engine" opens the engine with every field filled in through the address. The engine's "Send to Studio" posts the result back to the Studio tab, which only accepts it from the engine's own address.
- **Logging.** "Log to sheet" posts each link straight from the browser to the Google Apps Script address, which the engine's public `/api/taxonomy` hands out. The response is never read (`no-cors`), so failures look like success. **We don't copy this.** It's the same gap the Agenics UTM Builder already fixed.

## What the Agenics builder has today

- A page has a web address (`slug`, shown as `agenics.com/<slug>` in Page settings), so the destination for every tracked link is known: `https://www.agenics.com/<slug>`.
- Links inside the page (buttons and paragraph links) point at pages, files, addresses or sections. They are internal links and **must not get UTMs**: a UTM on a link from agenics.com to agenics.com starts a new GA4 session and wipes out the real source. The plan never touches them.
- Saved pages upgrade through `src/lib/upgrade.ts`; fixtures from the last release prove old pages still open (`qa/capture-fixtures.mjs`, `upgrade` suite).
- Cloud save has a team passcode (httpOnly cookie, `src/lib/team-server.ts`) and the saver's typed name (`editedBy`).
- 11 QA suites drive a production build in Chromium and print PASS or FAIL in plain sentences.
- Next.js 16 and React 19. AGENTS.md says to read the docs bundled in `node_modules/next/dist/docs` before writing code. That happens before any code is written.

## The plan

### Part A: the UTM tool (agenics-utm-engine)

1. **`GET /api/taxonomy`**, public and read-only, `Access-Control-Allow-Origin: *`, cached for 5 minutes. It returns:
   - `version: 1` and the spec version (now `0.2-draft`)
   - every step, with its label, description, whether it's required, and its options with descriptions
   - every channel, with its source, medium, partner type and whether it's social
   - partners by type, the channels that exclude each other, the organic medium, the suggested base URLs
   - the campaign and content formulas
   - **examples**: a set of selections with the exact URL the engine builds for each, made by the engine's own code

   It never includes the Sheet address or the secret.
2. **A key for the log.** `/api/log` accepts rows from the builder's server only when they carry a key (`BUILDER_LOG_KEY`, set in Vercel, Production only). The UTM tool's own pages keep working as they do now. Each builder row's `note` says which page it came from.
3. **"Open in UTM tool" (one way).** The generator accepts its fields through the address (`?base=&goal=&audience=...`), so the builder can open it filled in. Nothing comes back to the builder for now (decided December 9). A return trip can be added later.

### Part B: the page builder

1. **Data.** `PageDoc` gets an optional `tracking` field:
   ```ts
   tracking?: {
     goal: string; audience: string; product: string; initiative: string; timeframe: string;
     links: TrackedLink[];
   };
   type TrackedLink = {
     id: string;                 // permanent, like a block's uid
     label: string;              // "June newsletter, hero button"
     channel: string; partner?: string; social?: "paid" | "organic";
     placement: string; action: string; variant?: string; size?: string; term?: string;
     destination: { auto: true } | { url: string };   // auto = the page's own address
   };
   ```
   No `tracking` field means tracking is off. Old pages, page files, share links, versions and My blocks open exactly as before. Fixtures are recorded before the change anyway, and the `upgrade` suite runs on them.
2. **Rules.** `src/lib/tracking.ts` reads the taxonomy (live, then the last good copy in the browser, then the built-in copy) and builds links with the engine's rules, rewritten against the taxonomy data. A QA check runs every engine example through it and fails if any URL differs, so the two can't drift silently.
3. **Panel.** A **Tracking** section in Page settings:
   - **Off:** one line on what it does, and **Track links to this page**.
   - **On:** the five campaign fields as dropdowns. Product is suggested from the page's product line (Dental Water, ST108) and marked as a suggestion. Then the list of links. **Add a link** offers starting points ("Email button", "LinkedIn post, organic", "Display ad 728x90", "Kit insert QR") that fill in channel, placement and action.
   - Each link shows its tagged URL, with **Copy**. Its destination is the page's address unless someone typed another. A typed address never changes on its own, and **Use the page address** puts it back.
   - A label shows "Live from the UTM tool" or "Built-in copy".
   - Below the list: **Copy all** (a table that pastes into Sheets), **Save to UTM log**, and **Open in UTM tool**.
4. **Saving to the log.** A new server route, `/api/tracking/log`, is team-only (passcode cookie). It checks every row again and forwards it to the UTM tool's `/api/log` with the key (`UTM_LOG_KEY`, Vercel, Production only). Preview deployments have no key, so they say "Logging is not set up here" and never write to the live log. It shows "Saved (n)" only after the Sheet confirms. `created_by` is the cloud save name, or a name typed once.
5. **Review.** New items: the campaign is missing goal or audience, a link has no address because the page has no web address yet, or a typed address isn't a full `https://` address. Each item says what to do.
6. **Exports.** The brief gets a "Tracked links" table. The zip gets `tracked-links.csv`. The page file carries `tracking`. Pages without tracking export exactly as now, so the recorded baselines stay valid.
7. **Undo.** Every tracking change is one undo step, like any other edit.
8. **Tests.** A new `tracking` suite uses a stand-in UTM tool (a small local server for the taxonomy and log; `UTM_ENGINE_URL` points at it). It checks:
   - defaults applied, and hand-set links never move
   - bad addresses refused, and the page's own buttons never tagged
   - the built-in copy used when the engine is down
   - the parity check against the engine's examples
   - a save shown only after confirmation, and a preview with no key refused
   - every export carrying the links

   It runs with every other suite, plus `npm run build` and `npm run lint`.
9. **Guide.** Not added yet: the tour suite caps the tour at 18 steps and it has 18. The Tracking section carries `data-tour="tracking"` so a step can point at it once one is retired or the cap is raised.

### Settings to add in Vercel (a person adds them; never in chat or code)

| Project | Setting | Environments |
| --- | --- | --- |
| agenics-utm-engine | `BUILDER_LOG_KEY` | Production |
| agenics-page-builder | `UTM_LOG_KEY` (same value) | Production |
| agenics-page-builder | `UTM_ENGINE_URL` (optional; defaults to the live tool) | Preview and Development, only to point at a test copy |

### Order of work

1. UTM tool: `/api/taxonomy` with examples, the log key, prefill. Ship it to the tool's live site first (it changes nothing for today's users).
2. Builder, on a branch: tracking data and rules with the parity check, then the panel, then log saving, then Review, exports and the tour step. Each lands with its checks.
3. A Vercel preview of the builder for review. Merge to main only after approval.

## Still open

- **Push access**: confirmed December 9.
- **Repository visibility.** The builder repo is public. The handoff recommends private before integrations. The log key lives in Vercel, so nothing secret goes in the code either way.
- **The taxonomy is still a draft** (spec v0.2). Walter's sign-off on its open decisions applies to the builder too.
- **Who owns the UTM tool's repo** (now under `harmonyls`). Moving it to the Figment org doesn't change its address.
