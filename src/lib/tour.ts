import type { Workspace } from "./email/ui";
import type { Viewport } from "./types";

/* ============================================================
   THE GUIDED TOURS ("Walk me through")

   Three short tours, each about one place, so nobody sits through
   what they aren't looking at:
   - home: the projects page. Offered the first time Home opens.
   - studio: a project's bar and its parts. Offered the first time
     a project opens.
   - page: the page tools. Also the Tour button at the foot of the
     left rail, and the last card of the studio tour.
   All three are in the Walk me through menu, on Home and in every
   project, with which are done and where one was left off.
   Steps point at parts of
   the tool by selector (most carry a data-tour attribute so a
   restyle can't break them). A step whose target isn't on screen
   is skipped, so editing the tool never strands the tour.

   Plain language throughout: the reader may never have used a
   page builder.
   ============================================================ */

export type TourTab = "add" | "layers" | "pages" | "review" | "history";

export interface TourStep {
  id: string;
  /** Selector, or several in preference order; the first visible match wins.
      No target = a card in the middle of the screen. */
  target?: string | string[];
  title: string;
  body: string;
  /** Keyboard shortcuts worth knowing at this step, shown as keys. */
  keys?: string[];
  /** Only shown when the page has at least one block (skipped on an empty page). */
  needsBlock?: boolean;
  /** Set the tool up before pointing: open a side panel, select a block, go to a part of the project.
      A step for a part the project doesn't have (no tab for it in the bar) is skipped. */
  setup?: { tab?: TourTab; select?: "first" | "none"; viewport?: Viewport; workspace?: Workspace; homeView?: "projects" | "brand" };
  /** On a last card: another tour worth taking next, offered as a second button. */
  more?: { tour: TourId; label: string };
  /** Where the card sits. Default: below the target, else above it. */
  place?: "top" | "bottom" | "left" | "right" | "center";
}

export interface TourChapter {
  id: string;
  label: string;
  steps: TourStep[];
}

export type TourId = "home" | "studio" | "page";

const PAGE: TourChapter[] = [
  {
    id: "welcome",
    label: "Welcome",
    steps: [
      {
        id: "welcome",
        title: "The page tools",
        body: "You build Agenics web pages here from approved blocks, so every page stays on brand. This tour shows you around in about two minutes, and the speaker at the top reads it aloud. Use Next and Back or the arrow keys. Escape ends it, and the Tour button at the bottom left brings it back any time.",
        setup: { select: "none", viewport: "desktop", workspace: "page" },
        place: "center",
      },
    ],
  },
  {
    id: "page",
    label: "Your page",
    steps: [
      {
        id: "canvas",
        target: '[data-tour="canvas"]',
        title: "This is your page",
        body: "It's drawn the way visitors will see it, with the real Agenics fonts, colors and layouts. Click any text on it and type to change it.",
        setup: { select: "none" },
        place: "center",
      },
      {
        id: "textbar",
        target: ".pb-ctx",
        title: "The bar above the page",
        body: "While you type, this bar names the text you're in and counts it against its limit. In paragraphs it has bold, italic and link. Color offers the brand colors that read well on that background. Headlines keep the color the brand sets.",
        keys: ["⌘B", "⌘I", "⌘K"],
        setup: { select: "none" },
      },
      {
        id: "block",
        needsBlock: true,
        target: ".pb-frame.is-selected",
        title: "Pages are made of blocks",
        body: "A hero, a list of steps, a call to action: each one is a block. Click a block to select it. The cyan outline always shows what you're working on.",
        setup: { select: "first" },
        place: "right",
      },
      {
        id: "toolbar",
        needsBlock: true,
        target: ".pb-frame.is-selected > .pb-frame__bar",
        title: "The block toolbar",
        body: "Drag the handle to move the block, or use the arrows. Duplicate or delete it here too. The ⋯ menu copies the block, or saves it to My blocks so you can reuse it. Right-click a block for the same actions.",
        keys: ["⌘D", "⌘C", "⌘V", "Delete", "⇧F10"],
        setup: { select: "first" },
      },
      {
        id: "settings",
        needsBlock: true,
        target: '[data-tour="settings"]',
        title: "Settings for the selected block",
        body: "Pick a layout and a background, switch optional pieces on or off, and fill in links. Every change shows on the page straight away.",
        setup: { select: "first" },
        place: "left",
      },
    ],
  },
  {
    id: "panels",
    label: "Side panels",
    steps: [
      {
        id: "add",
        target: '[data-tour="panel"]',
        title: "Add",
        body: "Every block, grouped by what it's for. Drag one onto the page, or click it to add it below the block you've selected. On the page, a + appears between two blocks to add one right there. The panel then closes to give the page room. Blocks you save appear at the top under My blocks. Click an icon on this rail again to close its panel.",
        setup: { tab: "add" },
        place: "right",
      },
      {
        id: "layers",
        target: '[data-tour="panel"]',
        title: "Layers",
        body: "A map of the whole page. Each block shows its real background color, so you can see how the page alternates. Drag to reorder. Tidy backgrounds alternates the colors in one click.",
        setup: { tab: "layers" },
        place: "right",
      },
      {
        id: "pages",
        target: '[data-tour="panel"]',
        title: "Pages",
        body: "Every project you can open, the same list as Home. New page starts from a ready layout or a finished example. Everything saves as you work.",
        setup: { tab: "pages" },
        place: "right",
      },
      {
        id: "history",
        target: '[data-tour="panel"]',
        title: "History",
        body: "Versions save on their own. Name one before a big change. You can view any version and restore it, and a restore can be undone.",
        setup: { tab: "history" },
        place: "right",
      },
    ],
  },
  {
    id: "check",
    label: "Check and share",
    steps: [
      {
        id: "devices",
        target: '[data-tour="devices"]',
        title: "Desktop, tablet and phone",
        body: "See the page at each screen size. Every view uses the real screen width, scaled to fit, so what you see is what visitors get.",
      },
      {
        id: "view",
        target: '[data-tour="view"]',
        title: "Zoom, guides and focus",
        body: "Zoom in to read closely or fit the page to your screen. Guides adds the size limit on every text and image slot. Focus mode hides the side panels so the page gets the whole screen.",
        keys: ["⌘+", "⌘−", "⌘0", "⌘\\"],
      },
      {
        id: "review",
        target: '[data-tour="review"]',
        title: "Review",
        body: "A short list of what's left: missing links, text over its limit, images without a description, and design tips with one-click fixes. Click an item to jump to it. When the button says Ready, the page is done.",
        setup: { tab: "review" },
      },
      {
        id: "preview",
        target: '[data-tour="preview"]',
        title: "Preview",
        body: "Hides the tools so you see only the page.",
        keys: ["P"],
      },
      {
        id: "share",
        target: '[data-tour="share"]',
        title: "Share a preview link",
        body: "Makes a link anyone can open on any device, without editing access. After changes, update it and the link stays the same.",
      },
      {
        id: "export",
        target: '[data-tour="export"]',
        title: "Export",
        body: "When the page is approved, Export makes the handoff package for the website build: the brief, the images and the page file.",
      },
      {
        id: "help",
        target: '[data-tour="guide"]',
        title: "Help",
        body: "Walk me through has every tour, the keyboard shortcuts and the spec sheet.",
        keys: ["?"],
      },
    ],
  },
  {
    id: "done",
    label: "Finish",
    steps: [
      {
        id: "done",
        target: '[data-tour="tour"]',
        title: "You're ready",
        body: "Open Pages and start a new page, or practice on one of the examples. Anything you do can be undone. To see this tour again, click Tour, here at the bottom of the rail.",
        keys: ["⌘Z"],
        setup: { tab: "pages", select: "none" },
        place: "right",
      },
    ],
  },
];

const HOME: TourChapter[] = [
  {
    id: "welcome",
    label: "Welcome",
    steps: [
      {
        id: "home-welcome",
        title: "Welcome to Agenics Studio",
        body: "Everything for Agenics marketing is made here, on brand: web pages, emails, one-pagers and social graphics. A project holds the pieces for one campaign. This is Home, where every project lives. The tour takes under a minute. Use Next and Back or the arrow keys, and Escape ends it.",
        setup: { homeView: "projects" },
        place: "center",
      },
    ],
  },
  {
    id: "projects",
    label: "Your projects",
    steps: [
      {
        id: "home-makes",
        target: '[data-tour="home-makes"]',
        title: "What you can make",
        body: "Each of these is a kind of work the Studio does. Click one to see every piece of that kind, from every project.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-builtin",
        target: ".pb-home__builtin",
        title: "What comes with it",
        body: "Every piece uses the Agenics brand without you setting it. Every link is tracked from one campaign name. The team works in the same projects, and clients can read, comment and approve.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-new",
        target: '[data-tour="home-new"]',
        title: "Start something new",
        body: "New project starts from a ready layout, a finished example, or an email.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-card",
        target: '[data-tour="home-card"]',
        title: "A project",
        body: "Click a card to open it. The tags show the product line and what's inside. Click a count, like 3 emails, to go straight to those. The three dots at the corner duplicate or delete the project.",
        setup: { homeView: "projects" },
        place: "right",
      },
      {
        id: "home-find",
        target: '[data-tour="home-find"]',
        title: "Find what you need",
        body: "Type a name, or show one kind of work or one product line. Home never remembers a filter, so nothing looks missing next time.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-open",
        target: '[data-tour="home-open"]',
        title: "Open a file",
        body: "Bring in a page file a teammate sent you, or a project file from the Content Studio. Opening the same file twice never makes a second copy.",
        setup: { homeView: "projects" },
      },
    ],
  },
  {
    id: "around",
    label: "Around the Studio",
    steps: [
      {
        id: "home-save",
        target: ".pb-home__top .pb-saved",
        title: "Where your work is saved",
        body: "Work saves by itself, in this browser. Turn on cloud save and the whole team sees the same projects, who is in them, and each other's comments.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-brand",
        target: '[data-tour="home-switch"]',
        title: "The brand library",
        body: "The approved icons, illustrations, logos and email banners, with a find box. Download one here, or pick it from inside any project.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-results",
        target: '[data-tour="home-results"]',
        title: "Results",
        body: "The performance report. It has its own passcode, so clients can read it without getting into the Studio.",
        setup: { homeView: "projects" },
      },
      {
        id: "home-done",
        target: '[data-tour="guide"]',
        title: "That's Home",
        body: "Walk me through has every tour, and shows which you've done. Open a project and a second short one shows you around inside it.",
        setup: { homeView: "projects" },
      },
    ],
  },
];

const STUDIO: TourChapter[] = [
  {
    id: "welcome",
    label: "Welcome",
    steps: [
      {
        id: "studio-welcome",
        title: "Inside a project",
        body: "A project holds everything for one campaign, and each kind of piece has its own tab. This tour walks along the bar at the top, in about a minute. Use Next and Back or the arrow keys, and Escape ends it.",
        place: "center",
      },
    ],
  },
  {
    id: "bar",
    label: "The bar",
    steps: [
      {
        id: "studio-home",
        target: ".pb-top--work .pb-brand",
        title: "Back to Home",
        body: "The logo takes you back to all projects. Nothing is lost: work saves as you go.",
      },
      {
        id: "studio-name",
        target: ".pb-top--work .pb-docname",
        title: "The project's name",
        body: "Click the name to change it. Beside it is the save state. With cloud save on, the whole team works in this same project.",
      },
      {
        id: "studio-tabs",
        target: ".pb-worksw",
        title: "Everything in this project",
        body: "One tab for each kind of piece, with a count of how many there are. A tab appears once the project has that kind of piece. The next cards go through the ones this project has.",
        keys: ["⌥1", "to", "⌥7"],
      },
    ],
  },
  {
    id: "parts",
    label: "The parts",
    steps: [
      {
        id: "studio-campaign",
        target: '.pb-worksw [data-ws="campaign"]',
        title: "Campaign",
        body: "Name the campaign once, in one sentence. Every link that leaves the project is then tracked the same way. The ledger lists each link, and the meter shows how many are covered.",
        setup: { workspace: "campaign" },
      },
      {
        id: "studio-page",
        target: '.pb-worksw [data-ws="page"]',
        title: "Page",
        body: "The web page, built from approved blocks. Its own tools sit in the row under this bar, and it has a tour of its own.",
        setup: { workspace: "page" },
      },
      {
        id: "studio-email",
        target: '.pb-worksw [data-ws="email"]',
        title: "Email",
        body: "Every email in the project, listed on the left. Click one to work on it. Subject, preview text and links are checked as you go, and Download gives the finished file.",
        setup: { workspace: "email" },
      },
      {
        id: "studio-sheets",
        target: '.pb-worksw [data-ws="sheets"]',
        title: "One-pagers",
        body: "Single sheets for reps and customers, laid out to print on one page or save as a PDF.",
        setup: { workspace: "sheets" },
      },
      {
        id: "studio-social",
        target: '.pb-worksw [data-ws="social"]',
        title: "Social",
        body: "Graphics for LinkedIn and Instagram, drawn at the right size on the brand's backgrounds.",
        setup: { workspace: "social" },
      },
      {
        id: "studio-tracker",
        target: '.pb-worksw [data-ws="tracker"]',
        title: "Tracker",
        body: "What is left to do on this project, and what is done.",
        setup: { workspace: "tracker" },
      },
      {
        id: "studio-hub",
        target: '.pb-worksw [data-ws="hub"]',
        title: "Rep hub",
        body: "The page dealer reps open to get the one-pagers. It builds itself from the one-pagers in this project and downloads as one file.",
        setup: { workspace: "hub" },
      },
    ],
  },
  {
    id: "together",
    label: "Working together",
    steps: [
      {
        id: "studio-people",
        target: ".pb-people",
        title: "Who is here",
        body: "A face for each person in this project now, and a mark on the tab they are in. The block someone is working on carries their name, and is theirs until they move on.",
      },
      {
        id: "studio-comments",
        target: '[data-tour="comments"]',
        title: "Comments and client review",
        body: "A comment pins to whatever you have selected: a block, a piece or a whole tab. The same panel puts the project up for client review and gives you the link to send.",
        keys: ["C"],
      },
      {
        id: "studio-jump",
        target: ".pb-jump",
        title: "Jump to anything",
        body: "Type a few letters to go to any email, graphic, project or action without clicking through tabs.",
        keys: ["⌘K"],
      },
      {
        id: "studio-guide",
        target: '[data-tour="guide"]',
        title: "Walk me through",
        body: "Every tour is here, with which you've done and where you left off, plus the keyboard shortcuts and the spec sheet. Anything you do in the Studio can be undone.",
        keys: ["⌘Z"],
      },
    ],
  },
  {
    id: "done",
    label: "Finish",
    steps: [
      {
        id: "studio-done",
        title: "You're ready",
        body: "Pick a tab and start. If you'll be building the web page, the page tools have a two-minute tour of their own.",
        more: { tour: "page", label: "Tour the page tools" },
        place: "center",
      },
    ],
  },
];

export const TOURS: Record<TourId, TourChapter[]> = { home: HOME, studio: STUDIO, page: PAGE };

/** The Walk me through menu, in the order someone new would take them. */
export const TOUR_LIST: { id: TourId; label: string; desc: string; mins: number }[] = [
  { id: "home", label: "Tour of Home", desc: "Projects, files and the brand library.", mins: 1 },
  { id: "studio", label: "Inside a project", desc: "The tabs, comments and working together.", mins: 1 },
  { id: "page", label: "The page tools", desc: "Blocks, panels, review and export.", mins: 2 },
];

export type FlatStep = TourStep & { chapter: string; label: string };

const flat = (chapters: TourChapter[]): FlatStep[] => chapters.flatMap((c) => c.steps.map((s) => ({ ...s, chapter: c.id, label: c.label })));

const FLAT: Record<TourId, FlatStep[]> = { home: flat(HOME), studio: flat(STUDIO), page: flat(PAGE) };

export const tourSteps = (id: TourId): FlatStep[] => FLAT[id];

/** Every card of every tour, for the narrator. */
export const ALL_TOUR_STEPS: FlatStep[] = [...FLAT.home, ...FLAT.studio, ...FLAT.page];

/* The page tour keeps the key it has always had, so nobody who took it is offered it again. */
const SEEN_KEY = "agenics-page-builder:tour";
const keyFor = (id: TourId) => (id === "page" ? SEEN_KEY : `${SEEN_KEY}:${id}`);

/** Offered already (taken or turned down): never opens by itself again. */
export function tourSeen(id: TourId): boolean {
  try {
    return localStorage.getItem(keyFor(id)) === "seen";
  } catch {
    return true; // storage blocked: don't nag on every load
  }
}

export function markTourSeen(id: TourId) {
  try {
    localStorage.setItem(keyFor(id), "seen");
  } catch {
    /* ignore */
  }
}

/* Which tours are finished, and where one was left part-way, for the Walk me through menu. */
const PROGRESS_KEY = "agenics-page-builder:tours";
export interface TourProgress {
  done: TourId[];
  last: { id: TourId; at: number } | null;
}

export function tourProgress(): TourProgress {
  try {
    const p = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "null") as Partial<TourProgress> | null;
    const done = (Array.isArray(p?.done) ? p.done : []).filter((d): d is TourId => d in FLAT);
    const last = p?.last && p.last.id in FLAT && p.last.at > 0 && p.last.at < FLAT[p.last.id].length ? p.last : null;
    return { done, last };
  } catch {
    return { done: [], last: null };
  }
}

function saveProgress(p: TourProgress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function tourFinished(id: TourId) {
  const p = tourProgress();
  saveProgress({ done: p.done.includes(id) ? p.done : [...p.done, id], last: p.last?.id === id ? null : p.last });
}

/** Left part-way: the menu offers to pick it up at this card. */
export function tourPaused(id: TourId, at: number) {
  const p = tourProgress();
  saveProgress({ ...p, last: at > 0 ? { id, at } : p.last?.id === id ? null : p.last });
}
