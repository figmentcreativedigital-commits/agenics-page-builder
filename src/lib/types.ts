export type ModuleType =
  | "hero"
  | "trust"
  | "intro"
  | "feature"
  | "products"
  | "steps"
  | "proof"
  | "compare"
  | "resources"
  | "faq"
  | "cta"
  | "explainer"
  | "grid"
  | "audience"
  | "statement"
  | "story"
  | "posts"
  | "arthead"
  | "takeaways"
  | "contents"
  | "prose"
  | "sources"
  | "related"
  | "signup";

export type CtaVal = { label: string; href: string };

export type ImageVal = {
  id: string | null;
  alt: string;
  /** A file served by the app (worked examples). Uploads use `id` instead. */
  src?: string;
  w?: number;
  h?: number;
  name?: string;
  type?: string;
  /** Has a transparent background (a cut-out). Measured on upload; library photos say so. */
  cutout?: boolean;
  /** The part of the photo to keep in view when the slot crops it, in % of width and height. */
  focus?: { x: number; y: number };
  /** 1 = fit the slot; up to 2 = zoomed in around the focal point. */
  zoom?: number;
};

// Module content is a plain JSON tree; each module's shape is defined by its defaults in lib/modules.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ModuleData = Record<string, any>;

/** Brand-safe section backgrounds. Each module lists the ones it allows. */
export type Bg = "white" | "silver" | "cyan" | "navy";
export type Space = "compact" | "regular" | "roomy";

export interface ModuleStyle {
  bg?: Bg;
  space?: Space;
}

export interface ModuleInstance {
  uid: string;
  type: ModuleType;
  variant: string;
  data: ModuleData;
  /** Elements removed from this module (field patterns or group keys). Content is kept so they can be restored. */
  hidden?: string[];
  style?: ModuleStyle;
  /** Section id for in-page links, e.g. "what-is-st108" → #what-is-st108 */
  anchor?: string;
  /** Note for the team; shown on the canvas and listed in the brief. */
  note?: string;
  /** Text colors picked in the builder, by field path ("sub", "cards.2.body"). Unset = the background's default. */
  colors?: Record<string, TextColor>;
}

/** A brand color picked for a piece of body text. Headlines keep the color the brand sets. */
export type TextColor = "navy" | "gray" | "charcoal" | "white" | "cyan";

/** A shared preview link for a page. The secret lets this browser update or turn off the link. */
export interface ShareInfo {
  id: string;
  secret: string;
  url: string;
  publishedAt: number;
}

export interface PageDoc {
  id: string;
  name: string;
  slug: string;
  seoTitle: string;
  metaDescription: string;
  recipe: string;
  modules: ModuleInstance[];
  createdAt: number;
  updatedAt: number;
  share?: ShareInfo;
  /** With cloud save: the name of whoever saved the page last. */
  editedBy?: string;
  /** Design tips someone chose to keep as is (ids from lib/advice). */
  keep?: string[];
  /** Tracked links that point at this page (email, social, ads, QR). No field = tracking is off. */
  tracking?: PageTracking;
  /** The project's campaign: set once, used by every tracked link in it (lib/campaign). */
  campaign?: Campaign;
  /** The rep hub page's settings (lib/hub). The resources on it are the one-pagers. */
  hub?: HubSettings;
  /** Up for review: people with the view-only passcode can open it read-only and comment. */
  review?: { on: boolean; at: number; by: string };
  /** The product line the project is for (see lib/projects). Unset: worked out from the page. */
  productLine?: ProductLine;
  /**
   * Cloud save's mark: the version the server gave this project's last save or download (v),
   * and this copy's updatedAt at that moment (at). Changes after it have not gone up yet.
   * Never counts as an edit, and never leaves this browser in a file or a link.
   */
  cloud?: { v: number; at: number };
  /** The project's emails (lib/email). No field = none yet. */
  emails?: EmailDoc[];
  /** What each merge tag in this project's emails is sent as, e.g. DealerName → the email tool's own tag (lib/email/merge). */
  mergeTags?: Record<string, string>;
  /** One-pagers: printable US Letter sheets (lib/onepager). */
  sheets?: SheetDoc[];
  /** Social graphics: one design, drawn at every size (lib/social). */
  graphics?: GraphicDoc[];
  /** The project's tracker: what still has to be made, by whom (lib/onepager/tasks). */
  tasks?: TaskItem[];
}

/* ------------------------------------------------------------------ */
/* One-pagers (lib/onepager)                                            */
/* ------------------------------------------------------------------ */

export type SheetSectionType = "hero" | "stats" | "steps" | "text" | "list" | "table" | "quote" | "say" | "zones" | "cards" | "sources" | "note";

export interface SheetSection {
  /** Permanent, like a page block's uid. */
  uid: string;
  type: SheetSectionType;
  data: Record<string, unknown>;
}

export interface SheetDoc {
  id: string;
  name: string;
  /** Who it is for, e.g. "Customer-facing leave-behind". Only the team sees it. */
  audience: string;
  sections: SheetSection[];
  /** On the rep hub. Off only when false. */
  hub?: boolean;
  /** Its category on the hub (lib/hub HUB_CATS). */
  hubCat?: string;
  /** The line on its hub card. When not set, the one-pager's own subhead is used. */
  hubDesc?: string;
  /** The email it goes with. */
  emailId?: string;
  createdAt: number;
  updatedAt: number;
}

/** The rep hub page: its title, intro and the folder the PDFs are uploaded to. */
export interface HubSettings {
  title: string;
  intro: string;
  base: string;
}

export interface GraphicDoc {
  id: string;
  name: string;
  layout: "headline" | "stat" | "quote" | "steps";
  theme: "navy" | "white" | "light";
  /** The small label above the main words. */
  eyebrow: string;
  /** The main words, or the number on a Big number graphic. */
  big: string;
  /** The line under them. On a Steps graphic: the steps, with | between them. */
  line: string;
  /** The post's text. Not drawn on the graphic. */
  caption: string;
  /** A photo, and where it goes: behind the words under a navy wash, or beside them. */
  photo?: EmailImage;
  photoPlace?: "behind" | "beside";
  /** Where the post sends people, and the campaign its tracked links belong to (lib/social/links). */
  link?: string;
  tracking?: EmailTracking;
  /** Left out of the campaign's tracking on purpose. */
  untracked?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type TaskStatus = "Not started" | "In progress" | "Complete";

export interface TaskItem {
  id: string;
  item: string;
  /** New, Update, Setup, Website fix, Finish draft: free text. */
  type: string;
  owner: string;
  status: TaskStatus;
  /** What "done" means for this item. */
  done: string;
}

/* ------------------------------------------------------------------ */
/* Email (lib/email)                                                    */
/* ------------------------------------------------------------------ */

/** A picture in an email: a web address (https, or a builder file like /brand/kit/…), or an upload in this browser (id). */
export interface EmailImage {
  src?: string;
  id?: string | null;
  alt: string;
  name?: string;
}

export interface EmailLink {
  label: string;
  url: string;
}

export type EmailBg = "white" | "gray" | "navy";

export type EmailBlockType =
  | "logo"
  | "hero"
  | "rule"
  | "intro"
  | "heading"
  | "text"
  | "bullets"
  | "stat"
  | "features"
  | "columns"
  | "quote"
  | "say"
  | "story"
  | "details"
  | "button"
  | "image"
  | "divider"
  | "signature"
  | "closing"
  | "footer";

export interface EmailBlock {
  /** Permanent, like a page block's uid. */
  uid: string;
  type: EmailBlockType;
  bg?: EmailBg;
  data: Record<string, unknown>;
}

/** Link tracking for every button in one email. Off when the field is missing. */
/** A project's campaign. Values are keys from the Agenics UTM Builder's lists. */
export type Campaign = EmailTracking;

export interface EmailTracking {
  goal: string;
  audience: string;
  product: string;
  initiative: string;
  timeframe: string;
}

export interface EmailDoc {
  id: string;
  name: string;
  subject: string;
  preview: string;
  /** Which starting layout it came from (lib/email/templates). */
  template: string;
  blocks: EmailBlock[];
  tracking?: EmailTracking;
  /** Left out of the campaign's tracking on purpose. */
  untracked?: boolean;
  /** A note for the team: what's still to do, or which segment it goes to. Never sent. */
  note?: string;
  createdAt: number;
  updatedAt: number;
}

/** Agenics' product lines, as on the brand guides (Dental, Medical) and the ST108 work. */
export type ProductLine = "dental" | "sterile" | "medical" | "company";

/**
 * The campaign a page's tracked links belong to, and the links. Values are keys from the
 * Agenics UTM Builder's lists. The page's own buttons are never tagged: a UTM on a link from
 * agenics.com to agenics.com starts a new visit in GA4 and loses where the visitor came from.
 */
export interface PageTracking {
  goal: string;
  audience: string;
  product: string;
  initiative: string;
  timeframe: string;
  links: TrackedLink[];
}

export interface TrackedLink {
  /** Permanent, like a block's uid. */
  id: string;
  /** What the link is for, e.g. "June newsletter, hero button". */
  label: string;
  channel: string;
  partner?: string;
  social?: "paid" | "organic";
  placement: string;
  action: string;
  variant?: string;
  size?: string;
  term?: string;
  /** auto: the page's own address, and it follows the page. url: an address someone typed; it never moves on its own. */
  destination: { auto: true } | { url: string };
}

export type Limit = { chars?: number; words?: number };

export type ImageKind = "hero" | "feature" | "landscape" | "product" | "headshot" | "doc";

export type Viewport = "desktop" | "tablet" | "phone";
