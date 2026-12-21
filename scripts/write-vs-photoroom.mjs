// Writes content/marketplace-photo-checker-vs-photoroom.json (owner growth record
// strat-2026-12-21-3d38ee36). Kept as a script so the copy is reviewable in one place.
import { writeFileSync } from "node:fs";

const content = {
  title: "Marketplace Photo Checker vs Photoroom: Which One Checks Listing Photos?",
  description:
    "Marketplace photo checker vs Photoroom: see the same real product photo checked rule by rule with each rule's source and checked date, and learn when to edit with Photoroom and when to check here.",
  h1: "Marketplace photo checker vs Photoroom",
  heroText:
    "Photoroom retouches a listing photo. This checker tells you whether a marketplace will accept it. Run one photo below and read every pass or fail next to the rule's published source.",
  ctas: [
    { label: "Check a photo with the rules below", href: "#checker", primary: true, action: "link" },
  ],
  sections: [
    {
      id: "verdict",
      title: "Verdict first: use this site to check platform rules, use Photoroom only to retouch",
      body:
        "For the question \"does this photo meet the marketplace's photo rules?\" the answer comes from a checker, because the answer has to cite a published rule. Photoroom is an AI photo editor: it removes and replaces backgrounds, relights, upscales and resizes exports. Neither its export dialog nor its listing templates quote a marketplace's minimum pixel size, file size cap, format list or photo count limit, and it returns no per-rule verdict. When you search for a Photoroom alternative for listing photos, what you usually need at the moment of listing is not another editor but a verification step: pick the marketplace, drop in the finished photo, and get pass or fail per rule.",
      items: [
        {
          title: "Use this checker when",
          body:
            "The photo is finished and you want to know whether a specific marketplace will take it: size, shape, format, file size and photo count on the free technical check, and the background, watermark and text-overlay rules on a review. Every line names its source and the date it was checked.",
        },
        {
          title: "Use Photoroom when",
          body:
            "The photo itself still needs work: a clean white or studio backdrop, a shadow, a brighter exposure, a batch with one consistent look, or a resize for a channel. That is editing, and it is what Photoroom is built for.",
        },
        {
          title: "What this page does not claim",
          body:
            "Photoroom's export settings were not measured here. Where a Photoroom result would be needed to make a comparison, this page says so instead of quoting a number we did not verify. Everything the checker reports below is computed from the preset rules in this site's own rulebook, each with its source and checked date.",
        },
      ],
    },
    {
      id: "same-photo",
      title: "The same real product photo, checked here",
      body:
        "Below is the site's own sample product photo, run through the checker's preset rules at load time. Nothing in this table is typed in by hand: each verdict is the checker's real result for this file against the rulebook. Change the marketplace in the tool above and run your own photo to get the same kind of answer for your file.",
    },
    {
      id: "rule-by-rule",
      title: "Rule by rule: verdict, source and checked date, beside the editing output",
      body:
        "A checker's job is to name the rule, the verdict, the source and the date. An editor's job is to change pixels. The table lists every technical rule in the selected preset with the verdict it returns for the sample photo and where the rule comes from; the last column states plainly whether the editing step has anything to say about that rule.",
    },
    {
      id: "when-to-use-which",
      title: "When to use which: check first, edit, then check again",
      body:
        "The two tools cover different moments. Run the order below and neither step duplicates the other.",
      items: [
        {
          title: "1. Check the photo you have",
          body:
            "Pick the marketplace and drop the photo into the checker above. A free technical check takes seconds and tells you which rules the file already meets. If everything passes, you are done: there is nothing for an editor to fix.",
        },
        {
          title: "2. Edit only what failed or looks weak",
          body:
            "Take the failing lines into Photoroom when the fix is visual: replace a cluttered background, brighten the item, add a shadow, or export at a larger size. Keep the marketplace's format and size limits in mind when you export, because the editor does not enforce them.",
        },
        {
          title: "3. Re-check the export before you list",
          body:
            "Editing changes the file: a new background can add a different pixel size, a JPEG re-export changes the file size, and a template can add text or a border the marketplace does not allow. Drop the exported file back into the checker on this page. Only the re-check tells you the listing photo is ready.",
        },
      ],
    },
    {
      id: "pricing-shape",
      title: "What each one costs to try",
      body:
        "The checker's technical check on this page is free and runs in your browser: no sign-in, no upload, no cap shown. Photoroom's editing is a subscription product with a free trial level. Nothing on this page changes any plan here.",
    },
  ],
  faq: [
    {
      question: "Is there a free Photoroom alternative for listing photos?",
      answer:
        "For checking, yes: this checker's technical check is free and needs no account. For editing, Photoroom's own free tier is the starting point; this site does not retouch photos, and a checker that also edited would be grading its own homework.",
    },
    {
      question: "Can Photoroom tell me if my photo meets eBay or Etsy photo requirements?",
      answer:
        "Not as a per-rule verdict. Photoroom edits and exports; it does not compare a file with a marketplace's published size, format, count and background rules, and it shows no rule source or checked date. That comparison is what the checker above does.",
    },
    {
      question: "Which marketplaces does the checker have presets for?",
      answer:
        "eBay, Etsy, Mercari, Poshmark, Vinted, Depop, Facebook Marketplace and Shopify. Each preset's rules come from the marketplace's own help pages, and every verdict on the page names its source and the date it was checked.",
    },
    {
      question: "Do I need both tools?",
      answer:
        "Often, for different moments. Edit first when the photo needs a new backdrop, retouching or a consistent look. Then check before you list, because editors can export files that no longer meet the platform's size or format rules. The last step before publishing is always the check.",
    },
    {
      question: "Does the checker edit my photos?",
      answer:
        "No. It checks and reports: dimensions, aspect ratio, formats, count on the technical check, and the background, watermark and text rules on a review. It tells you what to fix but does not retouch or generate images.",
    },
    {
      question: "Why does each verdict show a source and a date?",
      answer:
        "Because marketplaces change their rules. A verdict is only worth acting on when you can see which published rule it rests on and when that rule was last read. When a rule changes, the preset is updated and the date moves.",
    },
  ],
};

writeFileSync(
  new URL("../content/marketplace-photo-checker-vs-photoroom.json", import.meta.url),
  JSON.stringify(content, null, 2) + "\n",
);
console.log("written");
