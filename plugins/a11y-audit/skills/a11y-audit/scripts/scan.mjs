#!/usr/bin/env node
// Accessibility static scanner: finds code patterns that fail WCAG 2.2 (level A/AA). Zero dependencies.
//   node scan.mjs <project dir> [--short] [--json] [--md=A11Y-REPORT.md] [--color]
// Static analysis only: it finds likely barriers, it does not replace axe/Lighthouse or testing with a screen reader.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CODE_EXT = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.astro', '.php', '.css', '.scss', '.liquid', '.njk', '.hbs', '.erb']);
const MARKUP_EXT = /\.(html?|jsx|tsx|vue|svelte|astro|php|liquid|njk|hbs|erb)$/i;
const STYLE_EXT = /\.(css|scss)$/i;
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', 'out', 'coverage', 'vendor', '.venv', '.svelte-kit', '.vercel', '.output']);
const LEVEL = { high: 'HIGH', medium: 'MEDIUM', low: 'LOW' };

export const RULES = {
  A01: { level: 'high', sc: '1.1.1', title: 'Image without alt text',
    fix: 'Add alt describing what the image conveys; use alt="" only for purely decorative images.' },
  A02: { level: 'high', sc: '4.1.2', title: 'Form field without a label',
    fix: 'Give every input, select and textarea a <label for="id">, a wrapping <label>, or aria-label / aria-labelledby. Placeholder is not a label.' },
  A03: { level: 'medium', sc: '3.1.1', title: '<html> without lang',
    fix: 'Add lang to <html> (e.g. lang="en") so screen readers use the right pronunciation.' },
  A04: { level: 'high', sc: '4.1.2', title: 'Button or link without an accessible name',
    fix: 'Icon-only controls need visible text, visually hidden text, or aria-label; give the icon aria-hidden="true".' },
  A05: { level: 'high', sc: '2.1.1', title: 'Click handler on a non-interactive element',
    fix: 'Use <button> (actions) or <a href> (navigation). A div with onclick is not reachable by keyboard or announced as a control.' },
  A06: { level: 'medium', sc: '2.4.3', title: 'Positive tabindex changes focus order',
    fix: 'Remove tabindex values above 0; fix the DOM order instead. Use 0 (focusable) or -1 (programmatic focus) only.' },
  A07: { level: 'high', sc: '2.4.7', title: 'Focus outline removed without a replacement',
    fix: 'Keep a visible focus indicator: style :focus-visible (outline or box-shadow) instead of outline: none.' },
  A08: { level: 'high', sc: '1.4.4', title: 'Zoom disabled in viewport meta',
    fix: 'Remove user-scalable=no and maximum-scale below 2 from <meta name="viewport">.' },
  A09: { level: 'high', sc: '1.4.3', title: 'Text contrast below 4.5:1',
    fix: 'Darken the text or lighten the background until the ratio is at least 4.5:1 (3:1 for large text, 18.66px bold / 24px).' },
  A10: { level: 'low', sc: '2.4.4', title: 'Vague link text ("click here", "read more")',
    fix: 'Make link text describe the destination, or add visually hidden context (e.g. "Read more<span class=\'sr-only\'> about pricing</span>").' },
  A11: { level: 'medium', sc: '1.3.1', title: 'Missing <h1> or skipped heading level',
    fix: 'Give each page one <h1> and do not skip levels (h2 → h4). Style headings with CSS, not by picking a smaller level.' },
  A12: { level: 'medium', sc: '1.4.2', title: 'Autoplaying media without muted or controls',
    fix: 'Do not autoplay sound. If media must autoplay, add muted and controls (or a pause button).' },
  A13: { level: 'medium', sc: '4.1.2', title: 'iframe without title',
    fix: 'Add a title that describes the frame content (e.g. title="Store location map").' },
  A14: { level: 'medium', sc: '2.4.2', title: 'Page without a <title>',
    fix: 'Add a unique, descriptive <title> to every page.' },
  A15: { level: 'high', sc: '4.1.2', title: 'aria-hidden on a focusable element',
    fix: 'Remove aria-hidden from focusable elements, or also make them unfocusable (tabindex="-1", inert). Keyboard users would reach an invisible control.' },
};

function files(root) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith('.')) walk(p); continue; }
      if (CODE_EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
    }
  };
  walk(root);
  return out.sort();
}

const attr = (tag, name) => new RegExp(`(?:^|[\\s<])${name}\\s*=\\s*(\\{[^}]*\\}|"[^"]*"|'[^']*'|[^\\s>]+)`, 'i').exec(tag)?.[1]?.replace(/^["'{]|["'}]$/g, '');
const has = (tag, name) => new RegExp(`[\\s<]${name}(?=[\\s=>/])`, 'i').test(tag);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;
// Blank out comments but keep line numbers.
const stripComments = (t) => t.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}/g, (m) => m.replace(/[^\n]/g, ' '));
const named = (tag) => ['aria-label', 'aria-labelledby', 'title'].some((a) => (attr(tag, a) ?? '').trim());
// Visible text of an element's inner HTML; a JSX expression counts as (dynamic) text.
const innerText = (html) => {
  if (/\{[^}]+\}/.test(html.replace(/<[^>]*>/g, ''))) return '{expr}';
  const withAlts = html.replace(/<img\b[^>]*>/gi, (t) => ` ${attr(t, 'alt') ?? ''} `)
    .replace(/<[^>]*\baria-label\s*=\s*["']([^"']+)["'][^>]*>/gi, ' $1 ')
    .replace(/<([a-z]+)\b[^>]*aria-hidden\s*=\s*["']true["'][^>]*>[\s\S]*?<\/\1>/gi, ' ');
  return withAlts.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
};

// --- colour contrast (WCAG relative luminance) ---
const NAMED = { white: '#ffffff', black: '#000000', gray: '#808080', grey: '#808080', silver: '#c0c0c0', red: '#ff0000', orange: '#ffa500', yellow: '#ffff00', lime: '#00ff00', green: '#008000', blue: '#0000ff', navy: '#000080', pink: '#ffc0cb', coral: '#ff7f50', gold: '#ffd700', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', whitesmoke: '#f5f5f5' };
export function parseColor(v) {
  if (!v) return null;
  v = v.trim().toLowerCase();
  const word = /^[a-z]+$/.exec(v.split(/\s+/)[0])?.[0];
  if (word && NAMED[word]) v = NAMED[word];
  let m = /#([0-9a-f]{3,8})\b/.exec(v);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length === 8 && parseInt(h.slice(6, 8), 16) < 255) return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)/.exec(v);
  if (m) {
    if (m[4] !== undefined && parseFloat(m[4]) < (m[4].endsWith('%') ? 100 : 1)) return null;
    return [m[1], m[2], m[3]].map(Number);
  }
  return null;
}
const lum = (rgb) => {
  const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function checkContrast(decls, add, f, text, at) {
  const color = /(?:^|[;\s{"'])color\s*:\s*([^;}"']+)/i.exec(decls);
  const bg = /background(?:-color)?\s*:\s*([^;}"']+)/i.exec(decls);
  if (!color || !bg || /url\(|gradient/i.test(bg[1])) return;
  const fg = parseColor(color[1]);
  const bgc = parseColor(bg[1].split(/\s+(?![^(]*\))/).find((t) => parseColor(t)) ?? '');
  if (!fg || !bgc) return;
  const ratio = contrast(fg, bgc);
  const large = /font-size\s*:\s*(\d+(?:\.\d+)?)px/i.exec(decls);
  const bold = /font-weight\s*:\s*(bold|[6-9]00)/i.test(decls);
  const min = large && (Number(large[1]) >= 24 || (bold && Number(large[1]) >= 18.66)) ? 3 : 4.5;
  if (ratio < min) add('A09', f, lineOf(text, at + color.index), `${color[1].trim()} on ${bg[1].trim()} = ${ratio.toFixed(2)}:1 (needs ${min}:1)`);
}

export function scan(root) {
  const findings = [];
  const add = (code, file, line, evidence) =>
    findings.push({ code, ...RULES[code], file: file && path.relative(root, file).replace(/\\/g, '/'), line, evidence: evidence?.trim().replace(/\s+/g, ' ').slice(0, 140) });

  const list = files(root);
  for (const f of list) {
    const text = stripComments(fs.readFileSync(f, 'utf8'));
    const isMarkup = MARKUP_EXT.test(f);

    if (STYLE_EXT.test(f) || isMarkup) {
      // CSS rules: contrast and removed focus outlines.
      const css = STYLE_EXT.test(f) ? [{ body: text, at: 0 }] : [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => ({ body: m[1], at: m.index + m[0].indexOf(m[1]) }));
      for (const { body, at } of css) {
        const hasFocusVisible = /:focus-visible[^{]*\{[^}]*(outline|box-shadow|border)\s*:/i.test(body);
        for (const r of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
          const [, sel, decls] = r;
          const declAt = at + r.index + sel.length + 1;
          checkContrast(decls, add, f, text, declAt);
          const o = /outline\s*:\s*(none|0)\b/i.exec(decls);
          if (o && !/:not\(:focus-visible\)/.test(sel) && !hasFocusVisible) add('A07', f, lineOf(text, declAt + o.index), `${sel.trim()} { ${o[0]} }`);
        }
      }
    }
    if (!isMarkup) continue;

    // Inline styles: contrast.
    for (const m of text.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)) checkContrast(m[1], add, f, text, m.index + m[0].indexOf(m[1]));

    // Document-level checks.
    const html = /<html\b[^>]*>/i.exec(text);
    if (html && !(attr(html[0], 'lang') ?? '').trim()) add('A03', f, lineOf(text, html.index), html[0]);
    const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(text);
    if (head && !/<title\b[^>]*>\s*[^<\s][^<]*<\/title>/i.test(head[1])) add('A14', f, lineOf(text, head.index), '<head> has no non-empty <title>');
    for (const m of text.matchAll(/<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/gi)) {
      const c = attr(m[0], 'content') ?? '';
      const max = /maximum-scale\s*=\s*([\d.]+)/i.exec(c);
      if (/user-scalable\s*=\s*(no|0)\b/i.test(c) || (max && Number(max[1]) < 2)) add('A08', f, lineOf(text, m.index), m[0]);
    }

    // Headings: one h1 per page, no skipped levels (full pages only).
    if (/<body\b/i.test(text)) {
      const hs = [...text.matchAll(/<h([1-6])\b/gi)];
      if (!hs.some((h) => h[1] === '1')) add('A11', f, lineOf(text, (hs[0] ?? /<body\b/i.exec(text)).index), hs[0] ? `first heading is <h${hs[0][1]}>, page has no <h1>` : 'page has no headings');
      for (let i = 1; i < hs.length; i++) {
        if (Number(hs[i][1]) > Number(hs[i - 1][1]) + 1) add('A11', f, lineOf(text, hs[i].index), `<h${hs[i - 1][1]}> followed by <h${hs[i][1]}>`);
      }
    }

    // Images.
    for (const m of text.matchAll(/<(img|Image)\b[^>]*>/g)) {
      const t = m[0];
      if (attr(t, 'alt') === undefined && !/role\s*=\s*["'](presentation|none)["']/i.test(t) && !/aria-hidden\s*=\s*["'{]?true/i.test(t)) add('A01', f, lineOf(text, m.index), t);
    }
    for (const m of text.matchAll(/<input\b[^>]*type\s*=\s*["']image["'][^>]*>/gi)) {
      if (!(attr(m[0], 'alt') ?? '').trim() && !named(m[0])) add('A01', f, lineOf(text, m.index), m[0]);
    }

    // Form fields.
    const ids = new Set([...text.matchAll(/\b(?:for|htmlFor)\s*=\s*["'{]([^"'}]+)["'}]/g)].map((m) => m[1]));
    for (const m of text.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
      const t = m[0];
      const type = (attr(t, 'type') ?? 'text').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
      const id = attr(t, 'id');
      const before = text.slice(0, m.index);
      const wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label');
      if (!named(t) && !(id && ids.has(id)) && !wrapped) add('A02', f, lineOf(text, m.index), t);
    }

    // Buttons and links: accessible name, vague text, aria-hidden.
    for (const m of text.matchAll(/<(button|a)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const [, tagName, attrs, inner] = m;
      const open = `<${tagName}${attrs}>`;
      if (tagName.toLowerCase() === 'a' && attr(open, 'href') === undefined) continue;
      const name = innerText(inner);
      if (!name && !named(open)) add('A04', f, lineOf(text, m.index), open + inner.trim().slice(0, 60));
      if (tagName.toLowerCase() === 'a' && /^(click here|here|read more|more|learn more|link|this link|details)$/i.test(name) && !named(open))
        add('A10', f, lineOf(text, m.index), `${open}${name}</a>`);
    }
    for (const m of text.matchAll(/<(a|button|input|select|textarea|[a-z]+)\b[^>]*aria-hidden\s*=\s*["'{]?true["'}]?[^>]*>/gi)) {
      const t = m[0];
      const focusable = /^<(a|button|input|select|textarea)\b/i.test(t) || /tabindex\s*=\s*["'{]?(0|[1-9])/i.test(t);
      if (focusable && !/tabindex\s*=\s*["'{]?-1/i.test(t) && !has(t, 'inert') && !has(t, 'disabled')) add('A15', f, lineOf(text, m.index), t);
    }

    // Keyboard: click handlers on non-interactive elements, positive tabindex.
    for (const m of text.matchAll(/<(div|span|li|td|tr|p|img|section|article|header|footer|label|h[1-6])\b[^>]*\bon[cC]lick\s*=[^>]*>/g)) {
      const t = m[0];
      if (!(attr(t, 'role') && (attr(t, 'tabindex') ?? attr(t, 'tabIndex')) !== undefined)) add('A05', f, lineOf(text, m.index), t);
    }
    for (const m of text.matchAll(/\btab[iI]ndex\s*=\s*["'{]?\s*([1-9]\d*)/g)) add('A06', f, lineOf(text, m.index), m[0]);

    // Media and frames.
    for (const m of text.matchAll(/<(video|audio)\b[^>]*>/gi)) {
      if (has(m[0], 'autoplay') || has(m[0], 'autoPlay')) {
        if (!has(m[0], 'muted') || !has(m[0], 'controls')) add('A12', f, lineOf(text, m.index), m[0]);
      }
    }
    for (const m of text.matchAll(/<iframe\b[^>]*>/gi)) {
      if (!(attr(m[0], 'title') ?? '').trim() && !named(m[0]) && !/aria-hidden\s*=\s*["']true/i.test(m[0])) add('A13', f, lineOf(text, m.index), m[0]);
    }
  }

  const seen = new Set();
  const unique = findings.filter((x) => { const k = `${x.code}|${x.file}|${x.line}|${x.evidence}`; return seen.has(k) ? false : seen.add(k); });
  const order = { high: 0, medium: 1, low: 2 };
  unique.sort((a, b) => order[a.level] - order[b.level] || a.code.localeCompare(b.code) || (a.file ?? '').localeCompare(b.file ?? '') || (a.line ?? 0) - (b.line ?? 0));
  return { root, files: list.length, findings: unique };
}

function group(findings) {
  const g = new Map();
  for (const f of findings) {
    if (!g.has(f.code)) g.set(f.code, { ...f, places: [] });
    g.get(f.code).places.push(f);
  }
  return [...g.values()];
}

export function summary(findings) {
  const n = (l) => findings.filter((f) => f.level === l).length;
  return `${findings.length} findings in ${group(findings).length} checks: ${n('high')} high, ${n('medium')} medium, ${n('low')} low.`;
}

const where = (p) => (p.file ? `${p.file}${p.line ? `:${p.line}` : ''}` : 'project');

export function textReport({ root, files, findings }, color = false, short = false) {
  const c = (k, t) => (color ? `\x1b[${k}m${t}\x1b[0m` : t);
  const col = { high: '1;31', medium: '1;33', low: '1;36' };
  const out = [c('1', `Accessibility scan (WCAG 2.2) — ${path.basename(path.resolve(root))} (${files} files)`), ''];
  for (const g of group(findings)) {
    if (short) {
      const loc = `${where(g.places[0])}${g.places.length > 1 ? ` +${g.places.length - 1}` : ''}`;
      out.push(`${c(col[g.level], LEVEL[g.level].padEnd(6))} ${c('1', g.code)} ${c('35', g.sc.padEnd(5))} ${g.title.padEnd(48)} ${c('36', loc)}`);
      continue;
    }
    out.push(`${c(col[g.level], `[${LEVEL[g.level]}]`)} ${c('1', `${g.code} WCAG ${g.sc}: ${g.title}`)}`);
    for (const p of g.places.slice(0, 4)) out.push(`  ${c('36', where(p))}  ${c('2', p.evidence ?? '')}`);
    if (g.places.length > 4) out.push(c('2', `  … and ${g.places.length - 4} more`));
    out.push(`  ${c('2', 'Fix:')} ${g.fix}`, '');
  }
  if (short && findings.length) out.push('');
  out.push(findings.length ? c('1', summary(findings)) : c('1;32', 'No static accessibility issues found.'));
  if (!short) out.push(c('2', 'Static analysis finds likely barriers; confirm with axe / Lighthouse and a keyboard + screen reader pass.'));
  return out.join('\n');
}

export function mdReport(result) {
  const out = ['# Accessibility report (WCAG 2.2)', '', `Project: \`${path.basename(path.resolve(result.root))}\` · ${result.files} files scanned · ${new Date().toISOString().slice(0, 10)}`, '',
    '> Static analysis finds likely barriers; it is not a conformance claim. Confirm with axe / Lighthouse and manual keyboard and screen reader testing.', '',
    result.findings.length ? `**${summary(result.findings)}**` : '**No static accessibility issues found.**', ''];
  for (const g of group(result.findings)) {
    out.push(`## ${g.code} · ${LEVEL[g.level]} · WCAG ${g.sc} · ${g.title}`, '');
    for (const p of g.places) out.push(`- \`${where(p)}\`${p.evidence ? ` — \`${p.evidence.replace(/`/g, "'")}\`` : ''}`);
    out.push('', `**Fix:** ${g.fix}`, '');
  }
  return out.join('\n');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--'));
  if (!root || !fs.existsSync(root)) {
    console.error('Usage: node scan.mjs <project dir> [--short] [--json] [--md=A11Y-REPORT.md] [--color]');
    process.exit(1);
  }
  const result = scan(root);
  const md = args.find((a) => a.startsWith('--md='))?.slice(5);
  if (md) fs.writeFileSync(md, mdReport(result));
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else console.log(textReport(result, process.stdout.isTTY || args.includes('--color'), args.includes('--short')));
  process.exitCode = result.findings.some((f) => f.level === 'high') ? 2 : 0;
}
