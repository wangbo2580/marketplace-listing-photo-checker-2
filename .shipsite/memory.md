# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-01 · Maker chose build: On /, both tool paths terminate in a fresh/headless browser: (1) resize-export renders a "Download resized copy (PNG)" link alongside the input-format link whos — why: QA run_a69a7b9d-4ed blocked on six findings that reduce to two frontend defects in ListingChecker/lib/rules, not on any product decision: the visual-check hang is a client preprocessing promise that never resolves in a fresh/headless contex (from run_a69a7b9d-4ed-infra-qa)
- 2026-11-30 · Maker chose build: On /, all three declared tools are registered and honest: (1) the visual-check panel is wrapped in an element with data-capability="visual-check"; (2) the resiz — why: QA run_32a336df-0b3-infra-qa blocked on registration and delivery gaps, not on product decisions: the free core works and all 17 parity rows held. ListingChecker.tsx renders three working tools but registers only technical-check, examples s (from run_32a336df-0b3-infra-qa)
- 2026-11-30 · Rule-change alerts are a sold entitlement, not optional: Pro gets "Rule-change alerts for your selected platforms" (D17), Studio gets priority alerts (D18, PRD sp4) — the worker must hold per-user platform selections and — why: QA run_32a336df-0b3 found the contract selling alerts with no mechanism or mention anywhere in worker.mjs/lib/components — subscribers would pay for something undelivered; next runs must not treat alerts as copy-only. (from run_32a336df-0b3-infra-qa)

## Open issues
- 2026-12-01 · Visual check hung in fresh/headless browser: the client-side downscale/pre-process promise never resolved there (server POST /api/check/visual answered in ~7 s; interactive session fine). Fix in flight must not leave the — why: QA run_a69a7b9d-4ed measured the split repro: interactive Chromium ~10 s, direct API 7.4 s, headless/fresh contexts 208–267 s with nothing — the failure follows the browser context, not the server. (from run_a69a7b9d-4ed-infra-qa)
- 2026-11-30 · check_design 的 changes/prose 调用会用传入内容整体覆盖对应部分：只发单字段修复时，prose 会丢掉其余章节（组件规范、Beating the top three、首屏对比前三）触发 findings。 — why: 第 2 轮实测：prose 被覆盖成一条备注后校验报三条 findings，必须整份重发。 (from run_0946da08-8d4-design)
- 2026-11-30 · visual_recipe.css 的 url() 只允许 /images/… 或 #id：select 自绘箭头不能写 data: SVG payload（会被剥离），改用 .selectwrap::after 纯 CSS border 三角实现。 — why: 平台 sanitize 剥离 data:/外部 url，第 1 轮唯一遗留 advice 即由此而来。 (from run_0946da08-8d4-design)

## Lessons
- 2026-12-01 · resize-export must offer the resized copy in every format the visitor or step asks for, not only the input's format: render the input-format link and a canvas.toBlob('image/png') PNG link side by side; a single link whos — why: QA run_a69a7b9d-4ed: JPEG sample in → only "Download resized copy" (JPEG) offered, PNG step failed in Chromium and WebKit. (from run_a69a7b9d-4ed-infra-qa)
- 2026-11-30 · free_first_entry_points greps the source for the literal attribute name, comments included: a code comment that merely mentions `data-shipsite-checkout` fails the gate even when the built pages contain no checkout contro — why: Turn 2's check failed while dist/ was clean — the only literal left was in a PricingPlans.tsx comment; rewording the comment ("checkout anchor", no attribute text) cleared it and the check passed. (from run_a69a7b9d-4ed)
- 2026-11-30 · ListingChecker's two marketplace selects (technical-check and resize-export panels) must render option values as the book's platform NAMES ("eBay", "Etsy", …), never the lowercase ids ("ebay"): the acceptance samples and — why: lib/marketplace-rules.json ids are lowercase while site-config toolSpecs declare capitalized option values; a select with value={p.id} made the resize-export sample fail with tool_input_missing:marketplace until the name-valued select was added (run after 32a3 (from run_a69a7b9d-4ed)
- 2026-11-30 · A tool surface's data-state must use the platform terminal vocabulary: "success" or "error" (validation_error/runtime_error also map to error). Internal phase names like "checked" read as non-terminal and the sample prob — why: ListingChecker reported its correct FAIL report but the sample failed as "expected state success, observed working" until data-state mapped checked→success; the CSS keyed the checked state's show/hide rules off the old value and needed the success selectors ad (from run_32a336df-0b3)
- 2026-11-30 · The tool-sample harness finds a tool's primary action only via `.capability-actions button.primary`, `[data-jtbd-action]`, or `.capability-actions button[type="submit"]`; a `data-primary` attribute alone reads as "missin — why: technical-check's primary button carried only data-primary; once the earlier free-first failure stopped masking the samples layer, `one-photo-fails-resolution` failed as "observed idle; no result shown" while a hand-play of the same input produced the full FAI (from run_32a336df-0b3)
- 2026-11-30 · Pricing launches with checkout ENABLED on all paid tiers (Pro first month $4 charged per tag, $9 struck, parity T7/P1): never replace paid cards' checkout anchors or the header Sign in control with "Coming soon" buttons. (from run_32a336df-0b3)
- 2026-11-30 · Ad-hoc screenshot/static servers must send image/svg+xml (and real mimes) for .svg: a server that defaults to application/octet-stream makes the brand logo render as a broken image, a phantom defect. Use .cache/shot.mjs  — why: Turn 13: pricing screenshots showed a broken-image logo; the SVG and dist copy were fine — the throwaway node server's mime map lacked .svg. (from run_32a336df-0b3)
