import catalog from "./brand/catalog.json";
import type { ImageVal } from "./types";

/** Agenics photography that ships with the builder, offered in the photo library. */
export const AGENICS_PHOTOS: (Required<Pick<ImageVal, "src" | "w" | "h" | "alt" | "name" | "type">> & { label: string })[] = [
  {
    label: "Loading a sterilizer",
    src: "/examples/st108/st108-hero-sterilizer-16x9.jpg",
    w: 2119,
    h: 1192,
    alt: "Gloved hand loading instrument trays into a sterilizer",
    name: "st108-hero-sterilizer-16x9.jpg",
    type: "image/jpeg",
  },
  {
    label: "Sterilizer chamber",
    src: "/examples/st108/st108-sterilizer-chamber-3x2.jpg",
    w: 1254,
    h: 837,
    alt: "Open sterilizer with wrapped instrument packs loaded on its racks",
    name: "st108-sterilizer-chamber-3x2.jpg",
    type: "image/jpeg",
  },
  {
    label: "AffirmCritical kit",
    src: "/examples/st108/st108-affirm-critical-kit-1x1.png",
    w: 1200,
    h: 1200,
    alt: "AffirmCritical test kit with sample vials, instructions and mailer",
    name: "st108-affirm-critical-kit-1x1.png",
    type: "image/png",
  },
  {
    label: "AffirmUtility kit",
    src: "/examples/st108/st108-affirm-utility-kit-1x1.png",
    w: 1200,
    h: 1200,
    alt: "AffirmUtility test kit with sample vials, instructions and mailer",
    name: "st108-affirm-utility-kit-1x1.png",
    type: "image/png",
  },
];

/**
 * Logos and icons from the Agenics brand kit (Dropbox: Agenics Labs/Branding), as transparent
 * PNGs. White versions are for dark backgrounds; the library shows them on navy.
 */
const KIT: (Required<Pick<ImageVal, "src" | "w" | "h" | "alt" | "name" | "type" | "cutout">> & { label: string; dark?: boolean })[] = [
  { label: "MyCheck logo", src: "/brand/kit/mycheck.png", w: 914, h: 200, alt: "MyCheck", name: "mycheck.png", type: "image/png", cutout: true },
  { label: "RapidCheck logo", src: "/brand/kit/rapidcheck.png", w: 1156, h: 210, alt: "RapidCheck", name: "rapidcheck.png", type: "image/png", cutout: true },
  { label: "SimCheck logo", src: "/brand/kit/simcheck.png", w: 984, h: 167, alt: "SimCheck", name: "simcheck.png", type: "image/png", cutout: true },
  { label: "StandardCheck logo", src: "/brand/kit/standardcheck.png", w: 1486, h: 167, alt: "StandardCheck", name: "standardcheck.png", type: "image/png", cutout: true },
  { label: "MyCheck logo, white", src: "/brand/kit/mycheck-reversed.png", w: 914, h: 210, alt: "MyCheck", name: "mycheck-reversed.png", type: "image/png", cutout: true, dark: true },
  { label: "RapidCheck logo, white", src: "/brand/kit/rapidcheck-reversed.png", w: 1156, h: 210, alt: "RapidCheck", name: "rapidcheck-reversed.png", type: "image/png", cutout: true, dark: true },
  { label: "SimCheck logo, white", src: "/brand/kit/simcheck-reversed.png", w: 984, h: 210, alt: "SimCheck", name: "simcheck-reversed.png", type: "image/png", cutout: true, dark: true },
  { label: "StandardCheck logo, white", src: "/brand/kit/standardcheck-reversed.png", w: 1486, h: 210, alt: "StandardCheck", name: "standardcheck-reversed.png", type: "image/png", cutout: true, dark: true },
  { label: "AffirmCritical logo", src: "/brand/kit/affirm-critical.png", w: 1318, h: 166, alt: "AffirmCritical", name: "affirm-critical.png", type: "image/png", cutout: true },
  { label: "AffirmUtility logo", src: "/brand/kit/affirm-utility.png", w: 1226, h: 210, alt: "AffirmUtility", name: "affirm-utility.png", type: "image/png", cutout: true },
  { label: "AffirmHemo logo", src: "/brand/kit/affirm-hemo.png", w: 1904, h: 210, alt: "AffirmHemo", name: "affirm-hemo.png", type: "image/png", cutout: true },
  { label: "Agenics arrow", src: "/brand/kit/agenics-arrow.png", w: 612, h: 792, alt: "Agenics arrow", name: "agenics-arrow.png", type: "image/png", cutout: true },
  { label: "Agenics arrow, white", src: "/brand/kit/agenics-arrow-white.png", w: 613, h: 792, alt: "Agenics arrow", name: "agenics-arrow-white.png", type: "image/png", cutout: true, dark: true },
  { label: "Treatment system icon", src: "/brand/kit/icon-system.png", w: 652, h: 668, alt: "Water treatment system icon", name: "icon-system.png", type: "image/png", cutout: true },
  { label: "Cartridge icon", src: "/brand/kit/icon-cartridge.png", w: 653, h: 292, alt: "Treatment cartridge icon", name: "icon-cartridge.png", type: "image/png", cutout: true },
  { label: "Filter icon", src: "/brand/kit/icon-filter.png", w: 387, h: 544, alt: "Filter icon", name: "icon-filter.png", type: "image/png", cutout: true },
  { label: "Bottle icon", src: "/brand/kit/icon-bottle.png", w: 238, h: 564, alt: "Treatment bottle icon", name: "icon-bottle.png", type: "image/png", cutout: true },
  { label: "Tablet icon", src: "/brand/kit/icon-tablet.png", w: 327, h: 612, alt: "Treatment tablet icon", name: "icon-tablet.png", type: "image/png", cutout: true },
  { label: "Straw icon", src: "/brand/kit/icon-straw.png", w: 236, h: 728, alt: "Treatment straw icon", name: "icon-straw.png", type: "image/png", cutout: true },
  { label: "Paddle icon", src: "/brand/kit/icon-paddle.png", w: 282, h: 615, alt: "Treatment paddle icon", name: "icon-paddle.png", type: "image/png", cutout: true },
  { label: "Mail-in test icon", src: "/brand/kit/icon-mail-in.png", w: 400, h: 484, alt: "Mail-in test icon", name: "icon-mail-in.png", type: "image/png", cutout: true },
];

/* The brand library's icons, badges and illustrations (lib/brand/catalog.json), in navy and in
   white, so the pickers offer what the library shows. Eight icons the kit already has at a
   larger size are left to the kit. */
const IN_KIT = new Set(["bottle", "cartridge", "filter", "mailin", "paddle", "straw", "system", "tablet"]);
const fromLibrary: typeof KIT = [
  ...catalog.icons
    .filter((i) => !IN_KIT.has(i.key))
    .flatMap((i) => [
      { label: i.label, src: `/brand/library/icons/navy/icon-${i.key}.png`, w: i.w, h: i.h, alt: i.label, name: `icon-${i.key}.png`, type: "image/png", cutout: true },
      { label: `${i.label}, white`, src: `/brand/library/icons/white/icon-${i.key}.png`, w: i.w, h: i.h, alt: i.label, name: `icon-${i.key}-white.png`, type: "image/png", cutout: true, dark: true },
    ]),
  ...catalog.art.flatMap((a) => [
    { label: a.label, src: `/brand/library/art/navy/${a.key}.png`, w: 600, h: 600, alt: a.label, name: `${a.key}.png`, type: "image/png", cutout: true },
    { label: `${a.label}, white`, src: `/brand/library/art/white/${a.key}.png`, w: 600, h: 600, alt: a.label, name: `${a.key}-white.png`, type: "image/png", cutout: true, dark: true },
  ]),
];

export const BRAND_GRAPHICS: typeof KIT = [...KIT, ...fromLibrary];

