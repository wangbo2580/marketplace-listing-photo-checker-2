// Run from the repository root with node checks/listing-rules.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const source = new URL("../lib/rules.ts", import.meta.url);
const { outputText } = ts.transpileModule(readFileSync(source, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
});
const rules = {};
new Function("exports", "require", outputText)(rules, createRequire(source));
const { PLATFORMS, checkListing, presetFor, forUploader } = rules;
assert.equal(new Set(PLATFORMS.map(p => p.id)).size, 8);
const MB = 1024 ** 2;
let tested = 0;
function expect(platform, rule, verdict, {w=2000,h=2000,mb=0.5,n=1,method="unknown",readable=true} = {}) {
  const photos = Array.from({length:n}, (_,i) => ({
    id:String(i), name:"test.jpg", bytes:mb*MB, width:w, height:h, format:"JPEG", readable
  }));
  const report = checkListing(forUploader(presetFor(platform),method), photos);
  const row = report.rows.find(r => r.rule.id === rule);
  assert.equal(row?.verdict,verdict,platform + " " + rule + " " + JSON.stringify({w,h,mb,n,method}));
  tested++;
}
for (const n of [11,20,21]) expect("etsy","max-count",n>20?"fail":"pass",{n});
expect("etsy","max-file-size","advice",{mb:2});
expect("etsy","recommend-pixels","advice",{w:2500,h:1000});
expect("etsy","recommend-pixels","pass");
expect("etsy","aspect-first","advice",{h:600});
expect("etsy","aspect-first","pass",{h:635});
expect("ebay","min-pixels","fail",{w:499,h:400});
expect("ebay","min-pixels","pass",{w:500,h:400});
expect("ebay","max-count","pass",{n:24});
expect("ebay","max-file-size","pass",{mb:9,method:"us"});
expect("ebay","max-file-size","review",{mb:9});
expect("ebay","max-file-size","fail",{mb:9,method:"export"});
expect("ebay","max-file-size","fail",{mb:13});
expect("ebay","formats","review",{readable:false});
expect("poshmark","aspect-cover","pass",{w:1200,h:1600});
expect("poshmark","aspect-cover","advice",{w:1200,h:1200});
for (const edge of [4800,5000]) expect("shopify","max-pixels","pass",{w:edge,h:edge});
expect("shopify","max-pixels","fail",{w:5001,h:5001});
expect("shopify","max-file-size","fail",{mb:20});
console.log(tested, "rule assertions passed");
