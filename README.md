# ♿ a11y-audit

**Ask your AI coding agent "make this site accessible" and get WCAG 2.2 barriers fixed in your code.**

`a11y-audit` is a Claude Code skill (works with other agents too) plus a zero-dependency scanner.
It finds the code patterns that lock people out: images without alt text, unlabeled form fields, icon buttons
with no name, clickable `<div>`s keyboards can't reach, removed focus outlines, disabled zoom, low contrast,
broken heading structure. The agent then fixes them with your approval and verifies the result with Lighthouse/axe.
It also gives you a keyboard and screen reader checklist for the things no tool can check.

![a11y-audit demo: 27 findings on an inaccessible shop, zero on the fixed version, Lighthouse accessibility 32 to 100](assets/demo.gif)

<sub>Real scanner and Lighthouse output on [`examples/broken-shop`](examples/broken-shop) and
[`examples/fixed-shop`](examples/fixed-shop) (the same page with the fixes applied).
Reproduce: `uv run --with pillow python demo/terminal-gif.py demo/scenario.json assets/demo.gif`</sub>

## Why now

- The **European Accessibility Act** has applied since 28 June 2025: e-commerce, banking, transport and many
  other digital services sold in the EU must meet EN 301 549, which maps to WCAG AA.
- In the US, thousands of web accessibility lawsuits are filed under the ADA every year, most against online stores.
- And about 1 in 6 people live with a significant disability. Accessible sites work better for everyone.

## Measured results

Same page, before and after the fixes. Lighthouse 13.8.0 accessibility audit (axe-core), run locally with
[`demo/measure.mjs`](demo/measure.mjs). Raw data is in [`demo/lighthouse-results.json`](demo/lighthouse-results.json).

| | broken-shop | fixed-shop |
|---|---:|---:|
| Lighthouse accessibility score | 32 | **100** |
| Failing Lighthouse audits | 12 | **0** |
| Scanner findings | 27 | **0** |

**Where the scanner goes further:** Lighthouse missed four real barriers on the broken shop that the scanner
flagged:

- a "Subscribe" `<div onclick>` that keyboard users can't reach (A05);
- `outline: none` on every focusable element (A07);
- an email field whose only label was its placeholder (A02);
- four identical "Read more" links (A10).

A Lighthouse score of 100 means "no automated failures", not "accessible". Automated tools cover only part of
WCAG, so the skill always ends with a manual keyboard and screen reader checklist.

## Install

> 🧰 Part of **[audit-skills](https://github.com/zeusgromx/audit-skills)**: security, performance, accessibility and privacy audits in one marketplace: `/plugin marketplace add zeusgromx/audit-skills`

### Claude Code

```
/plugin marketplace add zeusgromx/a11y-audit
/plugin install a11y-audit@a11y-audit
```

Then, in your project, ask: **"Audit this site for accessibility (WCAG 2.2 AA) and fix what you can."**

### Other agents (Codex, Cursor, Gemini CLI, …)

Copy [`SKILL.md`](plugins/a11y-audit/skills/a11y-audit/SKILL.md) and its `scripts/` folder into your agent's
skills or rules directory.

### Scanner only (no agent, CI)

Node.js 20+, no dependencies:

```bash
git clone https://github.com/zeusgromx/a11y-audit
node a11y-audit/plugins/a11y-audit/skills/a11y-audit/scripts/scan.mjs ./my-site --short
```

| Flag | |
|---|---|
| `--short` | One line per check |
| `--md=A11Y-REPORT.md` | Write a Markdown report |
| `--json` | Machine-readable output |
| `--color` | Force ANSI colors |

The exit code is `2` when there is a high-severity finding, so the scanner can gate a CI step. It reads HTML,
JSX/TSX, Vue, Svelte, Astro, PHP and common templates, plus CSS/SCSS.

## What it checks

| Code | WCAG | Check |
|---|---|---|
| A01 | 1.1.1 | `<img>` without `alt` (`alt=""` for decorative images is fine) |
| A02 | 4.1.2 | Input, select or textarea without a label (a placeholder alone does not count) |
| A03 | 3.1.1 | `<html>` without `lang` |
| A04 | 4.1.2 | Icon-only button or link without an accessible name |
| A05 | 2.1.1 | `onclick` on a `<div>`/`<span>`/`<li>` instead of a button or link |
| A06 | 2.4.3 | Positive `tabindex` |
| A07 | 2.4.7 | `outline: none` without a `:focus-visible` style |
| A08 | 1.4.4 | Zoom disabled (`user-scalable=no`, `maximum-scale` < 2) |
| A09 | 1.4.3 | Text contrast below 4.5:1 (3:1 for large text) |
| A10 | 2.4.4 | Vague link text: "click here", "read more" |
| A11 | 1.3.1 | No `<h1>`, or skipped heading levels |
| A12 | 1.4.2 | Autoplaying media without `muted` and `controls` |
| A13 | 4.1.2 | `<iframe>` without `title` |
| A14 | 2.4.2 | Page without `<title>` |
| A15 | 4.1.2 | `aria-hidden="true"` on a focusable element |

The skill also guides the agent through what static analysis can't see:

- **Keyboard:** focus order, focus traps, a skip link.
- **Dialogs and menus:** where focus goes and whether the rest of the page is inert.
- **Errors and updates:** form error announcements, live regions, focus after SPA route changes.
- **Visual checks:** reflow at 320 px, target size (new in WCAG 2.2), reduced motion, captions.
- **Screen readers:** a short VoiceOver/NVDA test.

## How it works

1. **Recon:** framework, component library, key templates (forms, modals, checkout).
2. **Measure:** Lighthouse or axe if available. The agent asks before installing tools.
3. **Scan:** `scan.mjs` lists likely barriers with file:line and the WCAG criterion. The agent checks each one in context.
4. **Plan:** brand colours, visible copy and alt text are proposed for your review, not silently changed.
5. **Fix, re-scan, re-measure:** a report covering what was fixed, what needs a human, and what was not checked.

## Limits

- This is static analysis with regex heuristics. Expect some false positives and misses, and please report
  them as [issues](https://github.com/zeusgromx/a11y-audit/issues) with a minimal snippet.
- Contrast is checked only when the text colour and background are in the same CSS rule or inline style.
  Inherited colours, CSS variables and text over images need Lighthouse/axe or a manual check.
- No tool can certify WCAG conformance. This one makes the audit faster; it does not replace testing with
  disabled users.

## Contributing

New checks are welcome. Each one should come with a failing example and a fixed example. Framework-specific
patterns (React Native Web, Angular, Blade), false-positive reports and translations of the manual checklist are
also welcome. Run `npm test` before opening a PR.

## Related

- [web-vitals-audit](https://github.com/zeusgromx/web-vitals-audit): find and fix Core Web Vitals problems
  (Lighthouse performance 71 → 99 on its demo).
- [security-25](https://github.com/zeusgromx/security-25): a 25-point security audit skill.

## License

[MIT](LICENSE). If it helped, a ⭐ helps other developers find it.
