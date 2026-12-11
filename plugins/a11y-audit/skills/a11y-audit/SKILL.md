---
name: a11y-audit
description: Finds and fixes accessibility (WCAG 2.2 A/AA) barriers in a website's or web app's code and verifies the fixes. Use when the user asks to make a site accessible, fix a11y issues, pass an accessibility audit or Lighthouse accessibility score, comply with WCAG, the European Accessibility Act (EAA), ADA or Section 508, support screen readers or keyboard users, or fix alt text, labels, contrast or focus.
---

# Accessibility audit

I find the code-level barriers that stop disabled people from using a site, fix them with the user's
approval, and verify the result with automated tools and a manual keyboard pass. I work in the user's language.

**Target:** WCAG 2.2 level AA (the level the EAA, via EN 301 549, and most ADA settlements point to).
Automated tools catch only part of WCAG (roughly a third of the criteria); never claim a site is "compliant"
or "WCAG certified" from a scan. Say "no automated issues found, manual checks: …" instead.

## Process
1. **Recon:** framework and component library (a good library such as Radix, React Aria or Headless UI
   already solves much of the keyboard and ARIA work), key templates (home, listing, product, checkout,
   forms, modals), and how the site is built and served.
2. **Measure first, if possible:** Lighthouse accessibility (`npx lighthouse <url> --only-categories=accessibility`)
   or axe (`npx @axe-core/cli <url>`). Ask before installing or downloading tools. If nothing can be run,
   say so and continue with static analysis.
3. **Static scan:** `node <skill dir>/scripts/scan.mjs <project> --md=A11Y-REPORT.md`.
   Open each finding in context; drop false positives and say why.
4. **Manual checks** the scanner cannot see (list below). Do the ones you can from the code; list the rest
   for the user with exact steps.
5. **Plan:** changes grouped by WCAG criterion. Ask before changing brand colours, visible copy, or layout.
   Alt text needs the user's knowledge of the image: propose text, mark it for review.
6. **Fix, then re-scan and re-measure.** Report before/after honestly, including what still needs a human.

## Static checks (scanner codes)
| Code | WCAG | Check |
|---|---|---|
| A01 | 1.1.1 | `<img>` (or `input type=image`) without `alt` |
| A02 | 4.1.2 | input/select/textarea without label, `aria-label` or `aria-labelledby` |
| A03 | 3.1.1 | `<html>` without `lang` |
| A04 | 4.1.2 | Button or link with no accessible name (icon-only) |
| A05 | 2.1.1 | `onclick` on div/span/li… without role and tabindex |
| A06 | 2.4.3 | Positive `tabindex` |
| A07 | 2.4.7 | `outline: none` / `0` with no `:focus-visible` style |
| A08 | 1.4.4 | `user-scalable=no` or `maximum-scale` < 2 |
| A09 | 1.4.3 | Text/background pair in the same CSS rule below 4.5:1 (3:1 large text) |
| A10 | 2.4.4 | Link text "click here", "read more", "here"… |
| A11 | 1.3.1 | No `<h1>` or a skipped heading level |
| A12 | 1.4.2 | `autoplay` media without `muted` and `controls` |
| A13 | 4.1.2 | `<iframe>` without `title` |
| A14 | 2.4.2 | Page without a `<title>` |
| A15 | 4.1.2 | `aria-hidden="true"` on a focusable element |

Limits: contrast is only checked where colour and background are in the same rule or inline style;
inherited colours, images, gradients and CSS variables need a tool (Lighthouse/axe) or a manual check.

## Manual checks the scanner cannot see
- **Keyboard:** Tab through every key page. Every control is reachable, the order makes sense, focus is
  always visible, nothing traps focus, and Esc closes dialogs. Skip link to main content.
- **Dialogs and menus:** focus moves into a modal and returns to the trigger on close; background is inert;
  `aria-expanded` on disclosure buttons; menus work with arrow keys only if they use `role="menu"`.
- **Dynamic content:** form errors are linked to fields (`aria-describedby`, `aria-invalid`) and announced;
  toasts and async results use a live region (`role="status"`); route changes in SPAs move focus or announce
  the new page title.
- **Forms:** required fields marked in text, not only colour; `autocomplete` on personal-data fields (1.3.5);
  error messages say how to fix the error (3.3.3).
- **Contrast in context:** text over images, placeholder text, disabled-looking but active controls,
  focus rings and icons (non-text contrast 3:1, 1.4.11).
- **Reflow and zoom:** usable at 320 px wide and 200% text zoom without horizontal scrolling (1.4.10, 1.4.4).
- **Target size:** pointer targets at least 24×24 px or well spaced (2.5.8, new in 2.2).
- **Motion:** respect `prefers-reduced-motion`; carousels and auto-moving content can be paused (2.2.2).
- **Media:** captions for video with speech, transcripts for audio.
- **Screen reader smoke test:** VoiceOver (macOS/iOS) or NVDA (Windows) on the main flow: page title, headings
  list, landmarks, form labels and button names make sense out of context.

## Fix patterns
- Clickable div → `<button type="button">` (action) or `<a href>` (navigation); reset its styles with CSS.
- Icon button → `<button aria-label="Close"><svg aria-hidden="true" focusable="false">…</svg></button>`.
- Visually hidden text → `.sr-only` utility (clip pattern), not `display: none`.
- Focus → remove `outline: none`; add `:focus-visible { outline: 3px solid <brand>; outline-offset: 2px }`.
- Contrast → pick the nearest brand-family colour that passes; show the old and new ratio.
- Headings → change the level to fit the outline and keep the look with a class.
- Prefer native HTML over ARIA. No ARIA is better than wrong ARIA (wrong roles break screen readers).

## Report format
Write `A11Y-REPORT.md` (or reply in chat for small projects):
1. Summary: scope, tools run, before/after scores, and an explicit "manual checks still needed" list.
2. Fixed: file:line, WCAG criterion, what changed.
3. Needs a human: alt text to review, colour decisions, content (captions, link copy), manual test results.
4. Not checked: what was out of scope (PDFs, third-party widgets, native apps).
