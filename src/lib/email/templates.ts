import { uid } from "../path";
import type { EmailBg, EmailBlock, EmailBlockType, EmailDoc } from "../types";
import { newBlock } from "./blocks";

/*
  Starting layouts. "Article teaser" is the layout of Agenics' own emails (December 2026): hero
  photo, cyan line, navy intro, white and light gray sections, navy closing, footer. The others
  reuse the same parts for a product launch, a newsletter, an event and a distributor offer.
  Words in [brackets] are prompts: Review flags any left in.
*/

type Part = [EmailBlockType, Record<string, unknown>?, EmailBg?];

const B = (type: EmailBlockType, data: Record<string, unknown> = {}, bg?: EmailBg): EmailBlock => {
  const b = newBlock(type, bg);
  return { ...b, data: { ...b.data, ...data } };
};

/** Why a dealer rep gets these emails. The true reason, in one line. */
export const REP_REASON = "You're receiving this because you sell Agenics Labs water tests through {{DealerName}}.";

const btn = (label: string, url = "https://www.agenics.com/") => ({ label, url });

export interface Template {
  id: string;
  name: string;
  use: string;
  parts: Part[];
}

export const TEMPLATES: Template[] = [
  {
    id: "article",
    name: "Article teaser",
    use: "Send readers to a blog post or guide. The layout of Agenics' recent emails.",
    parts: [
      ["hero"],
      ["rule"],
      ["intro", { eyebrow: "[Topic · Dental]", headline: "[The article's headline]", lead: "[What the reader learns, in one or two sentences.]", button: btn("Read the article →", "https://www.agenics.com/blog") }],
      ["heading", { eyebrow: "[Why it matters]", headline: "[The point in one line.]" }, "white"],
      ["text", { text: "[A short paragraph that sets up the problem.]\n\n[A second paragraph on what's at stake.]" }, "white"],
      ["heading", { eyebrow: "[What the record shows]", headline: "[Three facts that prove it.]" }, "gray"],
      ["columns", {}, "gray"],
      ["quote", { text: "[The line from the article you want remembered.]" }, "gray"],
      ["closing", { headline: "[The question to ask now.]", text: "[What the full article covers.]", button: btn("Read the article →", "https://www.agenics.com/blog") }],
      ["footer"],
    ],
  },
  {
    id: "product",
    name: "Product announcement",
    use: "A new test, kit or service: what it is, why it's better, where to get it.",
    parts: [
      ["hero"],
      ["rule"],
      ["intro", { eyebrow: "[New · Product name]", headline: "[What the product does for the reader]", lead: "[Who it's for and the one thing that sets it apart.]", button: btn("See the product →", "https://www.agenics.com/dental-water") }],
      ["heading", { eyebrow: "[What sets it apart]", headline: "[Same standard. Better results.]" }, "white"],
      [
        "features",
        {
          items: [
            { title: "[Feature one]", text: "[One sentence on why it matters.]", icon: "/brand/kit/icon-mail-in.png" },
            { title: "[Feature two]", text: "[One sentence on why it matters.]", icon: "/brand/kit/icon-system.png" },
            { title: "[Feature three]", text: "[One sentence on why it matters.]", icon: "/brand/kit/icon-filter.png" },
          ],
        },
        "white",
      ],
      ["stat", {}, "gray"],
      ["closing", { headline: "[Order it today.]", text: "[Where to buy it and how fast results come back.]", button: btn("Order now →", "https://www.agenics.com/dental-water"), second: btn("Talk to our team", "mailto:support@agenics.net") }],
      ["footer"],
    ],
  },
  {
    id: "newsletter",
    name: "Newsletter",
    use: "Several short stories, each with a picture and a link.",
    parts: [
      ["rule"],
      ["intro", { eyebrow: "[Agenics update · Month Year]", headline: "[This month's headline]", lead: "[What's in this issue, in a sentence.]", button: btn("Visit the resource library →", "https://www.agenics.com/blog") }],
      ["story", { eyebrow: "[Compliance]" }, "white"],
      ["divider", {}, "white"],
      ["story", { eyebrow: "[Testing]" }, "white"],
      ["divider", {}, "white"],
      ["story", { eyebrow: "[From the lab]" }, "white"],
      ["closing", { headline: "[Questions about your water?]", text: "[Our team answers within one business day.]", button: btn("Ask Agenics →", "https://www.agenics.com/") }],
      ["footer"],
    ],
  },
  {
    id: "event",
    name: "Event or webinar invite",
    use: "Date, time and place, what people will learn, and a Register button.",
    parts: [
      ["hero"],
      ["rule"],
      ["intro", { eyebrow: "[Free webinar · Dental]", headline: "[The session title]", lead: "[Who should attend and what they'll leave with.]", button: btn("Register →") }],
      ["details", {}, "gray"],
      ["heading", { eyebrow: "What you'll learn", headline: "[The promise of the session.]" }, "white"],
      ["bullets", { items: ["[First takeaway]", "[Second takeaway]", "[Third takeaway]"] }, "white"],
      ["closing", { headline: "[Save your seat.]", text: "[Can't make it live? Register and we'll send the recording.]", button: btn("Register →") }],
      ["footer"],
    ],
  },
  {
    id: "distributor",
    name: "Distributor promo",
    use: "An offer for customers of Henry Schein, Benco, Darby or DPS, with how to order.",
    parts: [
      ["rule"],
      ["intro", { eyebrow: "[For Henry Schein customers]", headline: "[The offer in one line]", lead: "[What they get, and until when.]", button: btn("Order through [distributor] →") }],
      ["stat", { label: "This month", value: "[15%]", unit: "[off kits]", text: "[The offer's terms in plain words: which products, which dates.]" }, "white"],
      ["heading", { eyebrow: "How to order", headline: "[Order the way you already do.]" }, "gray"],
      ["details", { rows: [{ label: "Distributor", value: "[Henry Schein]" }, { label: "Item number", value: "[000-0000]" }, { label: "Offer ends", value: "[Month Day, Year]" }] }, "gray"],
      ["button", { button: btn("Order now →") }, "gray"],
      ["closing", { headline: "[Need help choosing a test?]", text: "[Our team can help you pick the right kit for your practice.]", button: btn("Talk to our team", "mailto:support@agenics.net") }],
      ["footer"],
    ],
  },
  {
    id: "rep",
    name: "Rep note",
    use: "A short note to dealer reps: logo, a navy headline, one idea, a line to say and a signature.",
    parts: [
      ["logo"],
      ["rule"],
      ["intro", { eyebrow: "[For dealer reps]", headline: "[The one idea, in a line]", lead: "[What it means for their next call.]", button: { label: "", url: "" } }],
      ["text", { text: "Hi {{FirstName}},\n\n[Two or three short sentences on why this matters to their customers.]" }, "white"],
      ["bullets", { lead: "", items: ["[A fact their customer hasn't heard]", "[A second one]", "[A third]"] }, "white"],
      ["say", { label: "Say this", text: "[One sentence they can say to a customer, word for word.]" }, "white"],
      ["button", { button: btn("[Get the resource]") }, "white"],
      ["signature", { name: "[Name]", title: "[Title, Agenics Labs]", contact: "[Phone · email]" }, "white"],
      // Reps are on the list because they sell the tests, not because they subscribed
      ["footer", { reason: REP_REASON }],
    ],
  },
];

/** A new email from a starting layout. */
export function emailFrom(templateId: string, name: string): EmailDoc {
  const t = TEMPLATES.find((x) => x.id === templateId) ?? TEMPLATES[0];
  const now = Date.now();
  return {
    id: uid(),
    name: name.trim() || t.name,
    subject: "",
    preview: "",
    template: t.id,
    blocks: t.parts.map(([type, data, bg]) => B(type, data, bg)),
    createdAt: now,
    updatedAt: now,
  };
}
