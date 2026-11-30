#!/usr/bin/env node
// Builds the checker's three sample images (public/images/samples/):
//   sample-clean.jpg      the listing photo as the seller shot it (passes)
//   sample-watermark.jpg  the same photo with a shop watermark overlaid (fails)
//   sample-small.jpg      a 320 px copy, below the 500 px minimum (fails)
//
// The source photograph is pinned so every build gets the same pixels:
//   "Houston sneakers" (Unsplash), CC0, via Wikimedia Commons:
//   https://commons.wikimedia.org/wiki/File:Houston_sneakers_(Unsplash).jpg
// CC0 lets the samples be used and adapted commercially with no strings; the
// credit shown next to the samples on the page lives in lib/ui-strings.ts
// (exampleCredit).
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const FILE_TITLE = "Houston sneakers (Unsplash).jpg";
const SOURCE_URL =
  "https://commons.wikimedia.org/wiki/Special:FilePath/" +
  encodeURIComponent(FILE_TITLE) +
  "?width=1600";
const UA = "MarketplaceListingPhotoChecker-build/1.0 (site build; license compliance contact via site)";

const out = "public/images/samples";
await mkdir(out, { recursive: true });

const res = await fetch(SOURCE_URL, { headers: { "User-Agent": UA } });
if (!res.ok) throw new Error(`source fetch failed: HTTP ${res.status}`);
const base = sharp(Buffer.from(await res.arrayBuffer())).jpeg({ quality: 92 });
const meta = await base.metadata();
const W = meta.width ?? 1600;
const H = meta.height ?? 1200;
console.log(`source ${W}x${H}`);

await base.clone().toFile(`${out}/sample-clean.jpg`);

// Watermark overlay: a shop tag across the middle plus a handle in the
// corner — the kind of mark marketplaces reject. Drawn as SVG, composited.
const rows = ["VINTAGE FINDS", "VINTAGE FINDS", "VINTAGE FINDS"];
const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <g transform="rotate(-16 ${W / 2} ${H / 2})" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" fill="#ffffff" opacity="0.62">
    ${rows
      .map(
        (t, i) =>
          `<text x="${W / 2}" y="${H / 2 - 150 + i * 150}" text-anchor="middle" font-size="${Math.round(W / 12)}">${t}</text>`,
      )
      .join("\n    ")}
  </g>
  <text x="${W - 36}" y="${H - 30}" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-weight="600" font-size="${Math.round(W / 44)}" fill="#ffffff" opacity="0.88">@vintage.finds</text>
</svg>`;
await sharp(`${out}/sample-clean.jpg`)
  .composite([{ input: Buffer.from(svg) }])
  .jpeg({ quality: 84 })
  .toFile(`${out}/sample-watermark.jpg`);

await sharp(`${out}/sample-clean.jpg`)
  .resize({ width: 320 })
  .jpeg({ quality: 80 })
  .toFile(`${out}/sample-small.jpg`);

for (const f of ["sample-clean.jpg", "sample-watermark.jpg", "sample-small.jpg"]) {
  const m = await sharp(`${out}/${f}`).metadata();
  console.log(`${f} ${m.width}x${m.height} ${(await (await import("node:fs/promises")).stat(`${out}/${f}`)).size} bytes`);
}
await writeFile("public/images/samples/CREDITS.txt",
  `sample-*.jpg are derived (variants: watermark overlay, 320 px copy) from:\n` +
  `"Houston sneakers", Unsplash, via Wikimedia Commons.\n` +
  `Licence: CC0 1.0 (public-domain dedication) — https://creativecommons.org/publicdomain/zero/1.0\n` +
  `Source: ${SOURCE_URL}\n`);
console.log("done");
