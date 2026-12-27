// Temporary release drill. Never modify the output, call the provider or write any data.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const raw = readFileSync("dist/pricing/index.html", "utf8");
const html = raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
const target = 'action="/api/pay/checkout"';
const missing = process.argv.includes("--simulate-missing-checkout");
const candidate = missing ? html.replaceAll(target, "") : html;
const forms = candidate.match(/<form\b[^>]*>[\s\S]*?<\/form>/gi) ?? [];
const checkout = forms.find(form => form.includes(target) && form.includes('method="post"')
  && form.includes('name="plan" value="batch-pass"') && form.includes("Buy 7-Day Pass")
  && form.includes("$3.99"));
assert.ok(checkout, "MP1227_CHECKOUT_MISSING: expected a Batch Pass POST on /pricing/");
assert.ok(/168 hours/i.test(candidate) && /no automatic renewal/i.test(candidate),
  "MP1227_TERMS_MISSING: expected a one-time 168-hour pass");
console.log("MP1227_OK: Batch Pass checkout form and terms verified offline");
