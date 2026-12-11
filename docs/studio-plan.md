# Bringing onDiem Studio to the Agenics builder: phase plan

December 11, 2026. Phase 0 of the handoff "onDiem Studio: handoff for the Agenics web page builder".
Studio read at commit 760a742 (51 commits, December 11). Builder read at main 8ecd5c0.

**Status:** approved December 11. Phase 1 built December 11, waiting for review on its preview.

## Scope (decided December 11)

| Content type | In | Notes |
| --- | --- | --- |
| Web page | Already built | Stays the center of a project. Squarespace build brief as today. |
| Email | Yes | Download package for Zoho first. Direct hand-off later, once someone has Zoho access. |
| Social graphics | Yes | Every network size, More sizes, captions, PNG. |
| Google Ads | Yes, download only | Image ad sets and search ads with Google's checks. No account connection. |
| Distributor display banners | Ask | Agenics already makes these (Henry Schein, DPS) in 8 standard sizes. Fits in the ads phase. |
| One-pagers (sell sheets) | Yes | New. Not in Studio. Modeled on the FY26 sell sheets: US Letter, print-ready PDF, distributor versions, QR code to a tracked link. |
| Playground | Ask | Small once the social canvas exists. |
| Canva in and out | Ask | Depends on fonts. |
| Animated stickers | No | onDiem's motion pack. |
| HubSpot | No | Replaced by Zoho. |

## Gap list

| Capability | Builder today | Missing | Builder files that change |
| --- | --- | --- | --- |
| Projects and Home | A list of pages (Pages panel) | A project that holds a page, emails, graphics, ads and one-pagers. Home with cards, thumbnails, type filter, sort, product line label. | `types.ts`, `upgrade.ts`, `store.ts`, `cloud.ts`, new `projects.ts`, new Home screen |
| Team save | Cloud save with passcode. The newer copy wins (`cloud.ts`). | Server-issued version numbers. A clash keeps both copies instead of overwriting. | `cloud.ts`, `api/cloud/*`, `team-server.ts` |
| Team editing | None | Merge block by block, both versions on a clash, presence | `cloud.ts`, new `merge.ts`, new `presence` route |
| Comments | One note per block, in the brief | Pinned threads, reply, resolve, counts on cards | new `comments.ts`, new route, Inspector and top bar |
| Guide | One 18-step tour with read-aloud | Walkthroughs per task, "Do it for me", tooltips, new-feature dots | `tour.ts`, `Tour.tsx` |
| Link tracking | Done (December 10): tracked links to the page from the UTM tool | Tag email buttons, captions and ad links from the same project settings | `tracking.ts`, each new content type |
| Email | None | Typed email blocks, table HTML export, subject and preview text, Zoho merge tags, locked footer, phone view | new `email/*` |
| Social and Playground | None | Graphic canvas, sizes, refit, safe zones, captions, PNG | new `graphics/*` |
| One-pagers | None | Printable one-page layouts in the Agenics look, PDF | new `onepager/*` |
| Copy help | Review checks and design tips (layout and color) | Words check and talking points | `checks.ts`, new `voice.ts` |
| Google Ads | None | Image ad sets from one photo, search ads, Google's rules, zip and Editor CSV | new `ads/*` |
| Canva | None | PDF out (server, headless Chrome), PDF in (browser, pdf.js) | new route and module |

## Data model

A project replaces the page as the thing that is saved:

```
Project {
  id, name, productLine, createdAt, updatedAt, version (from the server)
  tracking: PageTracking            // moves up from the page
  page?: PageDoc                    // today's page, unchanged inside
  emails: EmailDoc[]                // blocks with permanent uid, subject, preview text, footer
  graphics: GraphicDoc[]            // size + elements with permanent id, caption
  onePagers: OnePagerDoc[]
  ads: AdDoc[]                      // image ad sets and search ads
}
```

The upgrade wraps each saved page in a project of its own, with the same id, so page files, share links, versions and My blocks keep working. What a project "contains" (the chips on Home) is computed from its data. An untouched template doesn't count.

## Zoho and Squarespace

**Squarespace.** Squarespace has no API for creating pages. Its developer platform covers templates and commerce only ([developers.squarespace.com](https://developers.squarespace.com/)). Pages keep today's route: the build brief, files and Code Block snippets, placed by a person. Not a blocker.

**Zoho.** Which Zoho product Agenics uses is not known yet. What the documentation says:

- Zoho Campaigns can import a finished HTML email by upload or paste ([Import HTML](https://help.zoho.com/portal/en/kb/campaigns/user-guide/email-campaigns/create-campaign/articles/how-to-import-html)). This is the route for phase 6, and needs no account access from the builder.
- Its API creates a campaign from a `content_url`, an address where the HTML already lives, not the HTML itself ([Create Campaign](https://www.zoho.com/campaigns/help/api/create-campaign.html), same in [Marketing Automation](https://www.zoho.com/marketingautomation/help/developers/create-campaign.html)). Whether the result stays a draft is not documented. Not confirmed.
- Users report Zoho's import adding its own theme, header, footer and width. To check against the real account before we call the package done.
- Merge tags (first name with a fallback) and the unsubscribe and address footer need Zoho's exact syntax. Not confirmed until we know the product.

Plan: phase 6 ships a Zoho-ready download (HTML with images at full web addresses, plus a zip). Phase 7 (a draft straight into Zoho) waits for Zoho access.

## Brand kit (Dropbox, read December 11)

Source: Dropbox `/Figment Creative Team Folder/Clients/Agenics Labs` (Branding, Projects/FY26). Read only.

- **Guides:** Corporate, Dental and Medical Graphic Standards, and Branding Tiers. Colors, type and logo rules match what the builder already has (`globals.css`: Cyan, Navy, Silver, AG Gray, Charcoal).
- **Fonts:** the Corporate guide says both Raleway and Neue Kabel come from Adobe Fonts. No font files or license are in the kit. Raleway is also free under the SIL Open Font License, so it can be bundled. Neue Kabel can't, so exports and Canva files use Trebuchet MS for body text and say so.
- **Email type is already decided by the guide:** "within email marketing platforms" use Tahoma in place of Raleway and Trebuchet in place of Neue Kabel. Body text in email is Charcoal.
- **Numbers:** headlines use Raleway's numerals without descenders. To check the builder does this.
- **Logos:** Agenics (PNG, vertical, color and reversed), product logotypes (MyCheck, StandardCheck, RapidCheck, SimCheck in color, reversed and sized; AffirmCritical, AffirmUtility, AffirmHemo). The builder has the Agenics logo only. Product logotypes to add.
- **Icons:** test attribute badges (24 hours, 2/3/5 days, 99.9%, EPA, R2A, HPC and more), treatment product icons (bottle, cartridge, filter, straw, tablet, paddle, mail-in, system) in blue and white, dental specialty icons, the Agenics arrow. To add as a picture library.
- **Past work to model on (FY26):**
  - Sell sheets (June): US Letter, print with bleed and crop marks. Logo band at the top, product name and a two-line headline, an intro paragraph, product photo, three features with the arrow icon, a QR code with "Scan here for more information", and a teal contact band at the bottom. Each one also has versions for Benco, Darby and Henry Schein.
  - Distributor display banners (Henry Schein, DPS): 160×600, 300×600, 300×250, 336×280, 728×90, 970×250, 320×50, 320×480. Photo or water texture on the left, offer and button on the right.
  - Print ads: full page, half page, a two-page advertorial for Benco.

## Fonts

- Raleway (headlines): SIL Open Font License. Can be bundled into exports and Canva files.
- Neue Kabel (body): Adobe Fonts only, no license file in the brand kit. Exports and Canva files use Trebuchet MS for body text and say so. Emails use Tahoma and Trebuchet, as the brand guide says.

## Phases

Changed from the handoff: content types move ahead of team editing, because that's what the team asked for. The one risk in that order is two people overwriting each other's work, so phase 1 brings server version numbers and "keep both copies on a clash", which is the cheap half of phase 2.

| # | Phase | Ships | Done when | Size |
| --- | --- | --- | --- | --- |
| 1 | Projects and Home | Project container, the brand kit's product logos and icons as a picture library, Home cards, filter, sort, product line. Server versions, and a clash keeps both copies. Preview copies get their own storage. | Every existing page, page file and share link opens as before, inside a project | M |
| 2 | Email | Email blocks, Agenics look, subject and preview text, footer, phone view, tracked buttons, Zoho-ready HTML and zip | Renders in Gmail, Outlook and Apple Mail, and imports into Zoho as it looks in the builder (checked by a person) | L |
| 3 | Social graphics (and Playground) | Canvas, sizes, More sizes, safe zones, captions with tracked links, PNG | Every template resizes into every size with nothing lost or overlapping | L |
| 4 | One-pagers | Sell sheet templates in the FY26 look, distributor versions (logo and contact swapped), QR code to a tracked link, print PDF with bleed and crop marks, and a screen PDF | The PDF prints at US Letter with bleed and crop marks, text stays text, and every QR code scans to its tracked link | M |
| 5 | Ads, download only | Google image ad sets and search ads with Google's rules, plus distributor display banners in 8 sizes if wanted. Zip and Ads Editor CSV | Every image is exactly its crop; every rule fires on a sample | M |
| 6 | Team editing | Merge block by block, presence | Two browsers edit one project and neither loses a keystroke | L |
| 7 | Comments | Pins, threads, resolve, counts on cards | A comment reaches a teammate in seconds and never creates a version | M |
| 8 | Copy help | Words check (house style and the team's words to avoid), talking points | Every flag names the rule it comes from | M |
| 9 | Guide | Walkthroughs per task, tooltips | Every walkthrough runs to the end at every screen size | M |
| 10 | Canva (if wanted) | PDF out, PDF in | A round trip keeps text editable in both | M |
| 11 | Sweep | Every button at five sizes, accessibility, README | No open failures | S |

Later, when access exists: Zoho draft hand-off, Google Ads sending (paused).

Each phase: its own branch and pull request, a Vercel preview, every QA suite passing, your approval before merging.

## Decided December 11

- Sell sheets point to agenics.com (not agenics.net).
- Distributor display banners (8 sizes) and print ads (full and half page) join the ads phase.
- Playground and Canva are left out for now.
- Product photos: Claude pulls what it can from the PDFs; the team exports the rest on request.
- Phase order approved. Phase 1 started December 11.

## Open questions

1. Which Zoho product sends Agenics' email. Needed before the email package is final, not before.
2. A second Blob store for preview copies: Figment creates it in Vercel (Member role is enough).
