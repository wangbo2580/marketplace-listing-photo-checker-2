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
- 2026-11-30 · Site launches free-first: keep sign-in and checkout controls OFF until the owner connects Google OAuth (SHIPSITE_SIGN_IN_*) and Waffo live keys — no data-shipsite-google-login, no data-shipsite-checkout anchor. Paid card — why: Env shows PAYMENT_PROVIDER=waffo with only PAYMENT_TEST_* keys and empty SHIPSITE_SIGN_IN_*; the build check blocks on the controls, and the site's own ui-strings (comingSoon, paidLaunchNote) plus .soonnote/data-soon CSS are the designed free-first rendering ( (from run_32a336df-0b3)

## Open issues
- 2026-11-30 · check_design 的 changes/prose 调用会用传入内容整体覆盖对应部分：只发单字段修复时，prose 会丢掉其余章节（组件规范、Beating the top three、首屏对比前三）触发 findings。 — why: 第 2 轮实测：prose 被覆盖成一条备注后校验报三条 findings，必须整份重发。 (from run_0946da08-8d4-design)
- 2026-11-30 · visual_recipe.css 的 url() 只允许 /images/… 或 #id：select 自绘箭头不能写 data: SVG payload（会被剥离），改用 .selectwrap::after 纯 CSS border 三角实现。 — why: 平台 sanitize 剥离 data:/外部 url，第 1 轮唯一遗留 advice 即由此而来。 (from run_0946da08-8d4-design)

## Lessons
- 2026-11-30 · A tool surface's data-state must use the platform terminal vocabulary: "success" or "error" (validation_error/runtime_error also map to error). Internal phase names like "checked" read as non-terminal and the sample prob — why: ListingChecker reported its correct FAIL report but the sample failed as "expected state success, observed working" until data-state mapped checked→success; the CSS keyed the checked state's show/hide rules off the old value and needed the success selectors ad (from run_32a336df-0b3)
- 2026-11-30 · The tool-sample harness finds a tool's primary action only via `.capability-actions button.primary`, `[data-jtbd-action]`, or `.capability-actions button[type="submit"]`; a `data-primary` attribute alone reads as "missin — why: technical-check's primary button carried only data-primary; once the earlier free-first failure stopped masking the samples layer, `one-photo-fails-resolution` failed as "observed idle; no result shown" while a hand-play of the same input produced the full FAI (from run_32a336df-0b3)
- 2026-11-30 · Pricing launches with checkout ENABLED on all paid tiers (Pro first month $4 charged per tag, $9 struck, parity T7/P1): never replace paid cards' checkout anchors or the header Sign in control with "Coming soon" buttons. (from run_32a336df-0b3)
- 2026-11-30 · Ad-hoc screenshot/static servers must send image/svg+xml (and real mimes) for .svg: a server that defaults to application/octet-stream makes the brand logo render as a broken image, a phantom defect. Use .cache/shot.mjs  — why: Turn 13: pricing screenshots showed a broken-image logo; the SVG and dist copy were fine — the throwaway node server's mime map lacked .svg. (from run_32a336df-0b3)
