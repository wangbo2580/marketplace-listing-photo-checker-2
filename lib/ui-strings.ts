// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to the checker",
  menuOpen: "Menu",
  menuClose: "Close menu",
  signOut: "Sign out",

  // Upload + platform
  platformLabel: "Marketplace",
  platformHint: "Every rule is read against this preset, with the date it was checked.",
  photosLabel: "Listing photos",
  dropTitle: "Drop your photos here",
  dropSub: "{formats} · up to {count} photos",
  choosePhotos: "Choose photos",
  photosAdded: "Added:",
  onePhoto: "1 photo",
  nPhotos: "{n} photos",
  replacePhotos: "Replace photos",
  clearPhotos: "Remove photos",
  pickPhoto: "Photo to review",
  pickPhotoBtn: "Choose photo",
  pickFromSet: "From your set",

  // Primary action
  checkNow: "Check my listing photos",
  checkNowShort: "Check photos",
  signIn: "Sign in",
  addPhotosFirst: "Add your photos",
  techHint: "Technical checks run free in your browser, as often as you need.",
  moreOptions: "More options",
  noPhotosYet: "Choose at least one photo first — drop photos above, or try the sample photo below.",

  // Progress
  stageReading: "Reading {name}…",
  stageResolution: "Checking resolution…",
  stageFormat: "Checking formats and file sizes…",
  stageSet: "Counting the set and ratios…",
  stageReport: "Writing your report…",
  progressLabel: "Checking your photos",

  // Report
  reportBay: "Your report appears here — one dated verdict per rule.",
  reportTitle: "Listing report",
  reportSummaryPass: "{n} of {m} photos pass every technical rule.",
  reportSummaryFail: "{n} of {m} photos break at least one rule. Each failing rule is listed below.",
  stampPass: "PASS",
  stampFail: "FAIL",
  stampReview: "REVIEW",
  stampAdvice: "ADVICE",
  allPassSummary: "Every technical rule passes for this photo.",
  unreadableNote: "Size not readable in this browser. The file still counts toward the set; open it to confirm the dimensions.",
  verifiedOn: "Verified {date}",
  guidanceLabel: "Guidance",
  sourceLabel: "Source",

  // Resize
  resizeOffer: "Get a resized copy",
  resizeReady: "Resized copy ready",
  resizeMeta: "{w} × {h} px · {kb}",
  resizeTargetNote: "Resized to {target} px on the longest side for {platform}.",
  downloadResized: "Download resized copy",
  downloadResizedPng: "Download lossless PNG copy",
  resizeRun: "Resize my photo",
  errResize: "This file can't be resized here — the browser can't decode it. Open it in an editor and export a JPG.",
  resizeBusy: "Resizing…",

  // Visual check
  visualLead: "Background, watermark and text overlays: visual checks coming soon.",
  visualRun: "Run visual check",
  visualBusy: "Reading the photo…",
  visualFindingsTitle: "Visual check findings",
  usageLine: "{left} of {limit} free checks left today",
  usageSignedLine: "{left} of {limit} checks left this month",
  proLink: "See what Pro adds",
  errNoPhoto: "Choose the photo to review first.",
  errNet: "The check service isn't answering. Your photo wasn't checked and your free check wasn't spent.",
  errTimeout: "The visual check timed out before an answer came back — please try again in a moment.",
  errNotConnected: "The visual check isn't connected right now. Your free check wasn't spent — try again later.",
  visualRetry: "Try again",
  offerProButton: "Upgrade to Pro — $9 a month",
  offerTermsLine: "$9 a month. Cancel any time in Manage plan.",
  paywallFreeLabel: "Free (no account)",
  paywallPaidLabel: "Pro — $9 a month",
  upFreeFigure: "1 a day",
  upPaidFigure: "60 a month",
  upWorkaround: "Technical checks in your browser stay free — come back tomorrow for another free visual review.",
  offerProBullet1: "60 cloud photo reviews a month — background, light and composition on every photo",
  offerProBullet2: "Works with every marketplace preset: eBay, Etsy, Mercari and more",
  offerResultTitle: "Want this check on every photo, before it goes live?",
  offerResultFree: "Technical checks in your browser stay free either way.",
  errLimit: "Visual checks without an account: 0 a day.",
  errSiteCap: "The free checks are busy right now. Try again in a little while.",
  errQuota: "This month's cloud photo reviews are used up. Pro adds 60 cloud photo reviews a month.",
  upDailyTitle: "You have used today's free visual review",
  upDailyBody: "Pro adds 60 cloud photo reviews a month — enough to check every listing before it goes live.",
  upMonthlyTitle: "This month's cloud photo reviews are used up",
  upMonthlyBody: "Pro adds 60 cloud photo reviews a month, so no listing goes out unchecked.",
  upCta: "See Pro — $9 a month",
  visualFindingsNote: "Findings are advisory. The platform makes the final call.",

  // Contact form + billing portal + legal pages' way back
  contactNameLabel: "Your name",
  contactEmailLabel: "Email",
  contactMessageLabel: "Message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactOk: "Your message is stored. Replies come by email.",
  contactErr: "The message was not stored — try again in a moment.",
  contactNet: "The message could not be sent. Check your connection and try again.",
  managePlan: "Manage or cancel your plan",
  backToChecker: "Back to the checker",

  // Examples
  exampleLead: "Try a sample photo:",
  exampleSmall: "Small photo",
  exampleWatermark: "Watermarked",
  exampleClean: "Clean photo",
  exampleCredit: "Sample photo: “Houston sneakers” (Unsplash), via Wikimedia Commons, CC0.",
  exampleCreditVisual: "Watermark sample: the same photo with a demo “VINTAGE FINDS” watermark and @vintage.finds handle overlaid. Photo © this site's demo set, released CC0 (no rights reserved).",
  exampleCreditResize: "Resize sample: compare the exported dimensions with the original. Smaller files keep their original pixel size. Demo photo: CC0 1.0, dedicated to the public domain — reuse and adapt it freely, including commercially.",
  exampleLoading: "Loading sample…",

  // Tool extras
  photoMeta: "{w} × {h} px · {format} · {size} · {i} of {n}",
  photoMetaUnreadable: "{format} · {size} · {i} of {n}",
  photoMetaSingle: "{w} × {h} px · {format} · {size}",
  photoMetaUnreadableSingle: "{format} · {size}",
  pickResize: "Photo to resize",
  resizeDone: "Resized {w0} × {h0} → {w1} × {h1} px · {format} · {kb} KB",
  visualChecking: "Checking background, watermark and text overlays…",
  errPickFirst: "Choose a photo first.",
  errBadPhoto: "That file couldn't be checked. Try exporting it as a JPG and run the check again.",

  // Aria
  ariaChecker: "Listing photo checker",
  ariaResize: "Resize tool",
  ariaDropzone: "Upload listing photos: choose files or drop them here",
  ariaReport: "Photo check report",
  ariaVisual: "Visual check findings",
  ariaProgress: "Check progress",
  dropDragOver: "Drop the photos to add them",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
