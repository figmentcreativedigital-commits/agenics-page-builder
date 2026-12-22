# Agenics Studio: one hub for the five tools

December 19, 2026. Approved December 19. Extends `docs/studio-plan.md` (December 11), which stays the plan for content types.

Full analysis: https://claude.ai/artifact/KUkn9otuftBKTQAZLcTTE8

## Decision

This repo becomes the hub. The other four Agenics tools move in as workspaces. No new platform, no more separate sites.

| Workspace | Comes from | What moves in |
| --- | --- | --- |
| Plan | The tracked-links panel already here, fed by the Agenics UTM Builder | The panel grows into the campaign record. The UTM Builder stays the one place the rules are edited (decided December 20). Its code moves in at phase 6, if at all |
| Pages | This builder | Everything, as is |
| Email | Email Brief Builder, Content Studio, the `studio-email` branch | One editor. The brief form and the rep sequence become ways to start an email. Zoho package out |
| Create | Content Studio | Social posts and captions, graphics, rep PDFs, rep hub page, saved to team storage |
| Results | Performance Report | The report, fed on a schedule, readable by campaign, behind the sign-in |

## Shared parts

Built once, used by every workspace.

- **Sign-in.** Today: one team passcode. Later: named accounts with three roles (Figment editor, client reviewer, viewer).
- **Brand kit.** One source for colors, type, logos, product marks, icons and words to avoid. Named themes if a program keeps its own look.
- **Campaign record.** Goal, audience, product, initiative, timeframe. The source of every tracked link and every report filter.
- **Storage.** One project store with server versions. A clash keeps both copies.
- **Checks.** Brand, copy, link and accessibility checks on every content type, with one "left to do" count.
- **Tests.** A suite per workspace. Work saved before a release must still open after it.

## Phases

| # | Phase | Ships | Done when | Size |
| --- | --- | --- | --- | --- |
| 0 | Make safe | The report behind the sign-in. A dated export of the Content Studio project in team storage | The report needs the passcode. The rep program exists in two places | S |
| 1 | Email, once | The email workspace merged. "Start from a brief". Zoho package | Renders in Gmail, Outlook and Apple Mail. Imports into Zoho as built. The old brief builder address points here | M |
| 2 | Content Studio moves in | Rep sequence, social, graphics, PDFs and rep hub as project content. One brand kit | Everything in today's file opens here, unchanged. Two people see the same work | L |
| 3 | Plan | Campaign record. Tracked links on email buttons, captions, PDFs and QR codes, from the same rules feed as pages | Every outbound link in a campaign comes from its record and is logged | M |
| 4 | Results | Scheduled pulls from Google Ads, Analytics and Metricool. By channel and by campaign. Client view | An update takes minutes and the numbers match the sources | L |
| 5 | People | Named accounts, roles, client review with comments and Approve | A client approves a piece here and the record shows who and when | M |
| 6 | Client settings | Agenics values out of the code, into a settings file. A second client on the same build | Two clients on one build. Neither sees the other's work | L |
| 7 | Assistant | Brief to draft set, facts library, live sweep of published pages, drafted report notes | Every flag names its rule or source. Nothing ships without a person | M each |

One-pagers, ads and distributor banners from `studio-plan.md` follow phase 2, on the same canvas as social graphics.

## Progress

| Date | What shipped |
| --- | --- |
| December 20 | Phase 0: the report at `/results`, behind a view-only passcode. The Content Studio export backed up outside its browser |
| December 20 | Phase 1, first part: the email workspace merged |
| December 20 | Phase 2, first part: a Content Studio project file opens as a project of rep emails |
| December 21 | Links in email text, merge tags swapped in at download, and the Rep note layout (logo header, say-this card, signature) |
| December 21 | One-pagers (US Letter, print to PDF) and a project tracker. The Content Studio's 8 rep PDFs and 22 tracker items come in with its emails |
| December 21 | Phase 1 done: Start from a brief, in the email workspace. The Email Brief Builder can be retired |
| December 21 | Social graphics, first part: four layouts at three sizes for Instagram and LinkedIn, PNG and .zip download |
| December 21 | Social graphics, second part: photos beside or behind the words, and a picture description in the download |
| December 21 | Social graphics, third part: a link per graphic, tracked separately for LinkedIn and Instagram |
| December 21 | Home lists the pieces: Emails, One-pagers and Social graphics show each piece from every project; a card's counts open that part; the same Content Studio file opened twice adds nothing |
| December 21 | Campaign record, first part: the five values set once per project as a sentence; emails, social links and the page's links follow it; a ledger of every outbound link with status, copy and .csv |
| December 21 | Email: the list of emails folds to the one in hand; a button's panel shows its tracked link |
| December 21 | Getting around: the bar split into where you are and the page's tools, renamed Agenics Studio, Jump to anything (⌘K), ⌥1 to ⌥6 |
| December 22 | Rep hub: built from the one-pagers, with categories, card lines, pairing with an email, a live preview and a one-file download |
| December 22 | Brand library: 34 illustrations, 34 icons and badges, logos, 7 email banners and 4 backgrounds on Home, searchable, click to copy, and in the Page and Email pickers |
| December 22 | Who else is here: faces in the bar, on tabs, on pieces and on Home's cards; a teammate's save arrives in seconds. A project brought in from the Content Studio now goes up to the cloud without needing an edit first |
| December 22 | One person in a block at a time; two people's saves merge instead of one being set aside as a copy; people told apart by an id, not a typed name; clients recognized by the presence notes |
| December 22 | Comments for the team: pinned to a block, piece or part; replies, resolve, reopen; counts in the bar, on pieces, on blocks and on Home; the server already takes comments from the view-only passcode |
| December 22 | Client review: a switch per project, a link, a read-only view for the view-only passcode with comments, replies, resolve and one-click Approve; the client shows to the team as a face in the bar |
| December 22 | Home says what the Studio makes and what comes with it; Walk me through lists three short tours (Home, inside a project, the page tools) with done and resume; Help folded into it |
| December 22 | Post list block (M17) and the Blog index layout, for the custom blog brief: featured post, topic and audience filters, search, Load more, filters in the address, every post in the HTML, Blog schema, one-paste code export |
| December 22 | Article blocks (M18 to M24) and the Article template layout: header with dates and share, key takeaways, contents, sections, sources, related posts, signup; one-paste article code with BlogPosting, BreadcrumbList and FAQPage schema. Fixed the Review button in the page tools row, which a later style had left blank |

## On par with onDiem Studio, and past it

The handoff "onDiem Studio: handoff for the Agenics web page builder" sets the bar. Where each Studio capability stands here, and the hub phase it belongs to:

| Studio capability | Here today | Still to do | Hub phase |
| --- | --- | --- | --- |
| Projects and Home | Done | Categories on Home | 2 |
| Server versions, a clash keeps both copies | Done | | |
| Link tracking | Done for links to a page, email buttons and social posts | PDFs, QR codes | 3 |
| Email builder | Done: 20 blocks, 6 layouts, start from a brief | Checklist block, a share link for an email | 1 |
| Email hand-off | Download package | Zoho package checked in Zoho; a draft straight into Zoho when access exists | 1 |
| Social graphics in every size | Four layouts at three sizes, with photos, PNG download | Stories and Facebook sizes, carousels | 2 |
| One-off graphics | None | Small once the canvas exists | 2 |
| Google Ads | None | Download only: image ad sets, search ads, Google's rules | After 2 |
| Team editing: merge by block, presence | None | The largest single piece | 5 |
| Comments pinned to the work | One note per block; a team note per email | Threads, reply, resolve | 5 |
| Walkthroughs and tooltips | One 18-step tour with read-aloud | A walkthrough per task | 7 |
| Words check and talking points | Layout and color checks | Checks on words, from the brand voice guide | 7 |
| Canva in and out | None | Left out for now. Depends on fonts | |
| Animated stickers, app screens | None | Left out. They are onDiem's own | |

Out of date in the handoff: Agenics email is moving to Zoho, not Salesforce Marketing Cloud; the Agenics UTM Builder now exists; and this repo should be private before client data or integrations go further.

Where the hub goes past Studio, using what is Agenics' own:

- **Results in the same tool.** Studio has no reporting.
- **The rep program.** A numbered sequence with state versions and dealer merge tags.
- **One-pagers and sell sheets.** Print PDFs with distributor versions and QR codes to tracked links.
- **A facts library.** Agenics copy rests on cited figures (CDC, ADA, state rules). A claim with no source is flagged.
- **Web pages.** Studio has no page tab. Pages, design tips and the Squarespace brief stay the center.

## Rules for client settings (phase 6)

- No client name in the code. Anything that says Agenics moves to the settings file.
- Data is separated by client from the first database table.
- Fonts are per client. Neue Kabel can't be bundled, so each settings file names its fallbacks.

## Rules that don't change

Each phase has its own branch and pull request, a Vercel preview, every QA suite passing and approval before merging. Nothing publishes to agenics.com. Keys and passcodes are set in Vercel by Figment, never in the repo.

## Open

1. Closed December 20: the Performance Report and Email Brief Builder are single pages with no repo, copied from their live sites. The UTM Builder is a colleague's and stays where it is.
2. Whose browser holds the current Content Studio work. Needed for the phase 0 export.
3. The Content Studio's blues differ from the Corporate standards. A rep program theme, or a fix.
4. Which Zoho product sends Agenics email.
5. A database (Postgres on Vercel). Not needed for the campaign record's first part: it is saved with the project. Needed once campaigns span projects or feed Results (phase 4).
7. From the Content Studio, not in the Studio yet: illustrations on one-pagers, social graphics and hub cards (the library has them; those tools can't place them yet), replaceable logos and product wordmarks, the dealer links table, the script signature, and Canva export.
8. Next: tell people when there is something to read. A comment or an approval should reach the other side by email or Slack, and Home should show what is waiting on whom. After that, named accounts, so an approval is tied to a person and not to a typed name. Also next for adoption: task walkthroughs as onDiem Studio has them (make an email, track the links, put a project up for review), with steps that wait for you to try and a button that does the step for you, and a tip on every button.
9. The rep hub is downloaded and placed by hand. A hub the Studio hosts itself, with real PDF files, needs PDFs made on the server.
6. Still to do in phase 3: save the ledger to the UTM log, tracked links and QR codes on one-pagers, a campaign's dates, and a view across projects.
