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
_(none yet)_

## Open issues
- 2026-11-30 · check_design 的 changes/prose 调用会用传入内容整体覆盖对应部分：只发单字段修复时，prose 会丢掉其余章节（组件规范、Beating the top three、首屏对比前三）触发 findings。 — why: 第 2 轮实测：prose 被覆盖成一条备注后校验报三条 findings，必须整份重发。 (from run_0946da08-8d4-design)
- 2026-11-30 · visual_recipe.css 的 url() 只允许 /images/… 或 #id：select 自绘箭头不能写 data: SVG payload（会被剥离），改用 .selectwrap::after 纯 CSS border 三角实现。 — why: 平台 sanitize 剥离 data:/外部 url，第 1 轮唯一遗留 advice 即由此而来。 (from run_0946da08-8d4-design)

## Lessons
_(none yet)_
