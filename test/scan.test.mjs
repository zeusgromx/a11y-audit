import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scan, summary, contrast, parseColor } from '../plugins/a11y-audit/skills/a11y-audit/scripts/scan.mjs';

const SCANNER = 'plugins/a11y-audit/skills/a11y-audit/scripts/scan.mjs';
const codes = (r) => [...new Set(r.findings.map((f) => f.code))].sort();
const at = (r, code) => r.findings.filter((f) => f.code === code).map((f) => `${f.file}:${f.line}`);
function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'a11y-'));
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
  return dir;
}
const page = (body, head = '<title>T</title>') => `<!DOCTYPE html>\n<html lang="en">\n<head>${head}</head>\n<body>\n<h1>Page</h1>\n${body}\n</body>\n</html>\n`;

test('broken-shop: every check except A12 fires, at the right lines', () => {
  const r = scan('examples/broken-shop');
  assert.deepEqual(codes(r), ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11', 'A13', 'A14', 'A15']);
  assert.deepEqual(at(r, 'A01'), ['index.html:27', 'index.html:28', 'index.html:29', 'index.html:30']);
  assert.deepEqual(at(r, 'A02'), ['index.html:35', 'index.html:36']);
  assert.deepEqual(at(r, 'A04'), ['index.html:13', 'index.html:14']);
  assert.deepEqual(at(r, 'A05'), ['index.html:10', 'index.html:37']);
  assert.deepEqual(at(r, 'A09'), ['css/style.css:13', 'css/style.css:14', 'css/style.css:20', 'css/style.css:31']);
  assert.equal(summary(r.findings), '27 findings in 14 checks: 17 high, 6 medium, 4 low.');
});

test('fixed-shop: no findings', () => {
  assert.deepEqual(scan('examples/fixed-shop').findings, []);
});

test('contrast math matches WCAG reference values', () => {
  assert.equal(contrast([0, 0, 0], [255, 255, 255]).toFixed(1), '21.0');
  assert.equal(contrast(parseColor('#777'), parseColor('#fff')).toFixed(2), '4.48');
  assert.equal(contrast(parseColor('#767676'), parseColor('white')).toFixed(2), '4.54');
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), [10, 20, 30]);
  assert.equal(parseColor('rgba(0,0,0,.5)'), null);
});

test('contrast: large text needs 3:1, inline styles are checked', () => {
  const dir = fixture({
    'a.css': '.big { color: #888; background: #fff; font-size: 24px; }\n.small { color: #888; background: #fff; }\n',
    'index.html': page('<p style="color:#aaa;background:#fff">x</p>'),
  });
  assert.deepEqual(at(scan(dir), 'A09'), ['a.css:2', 'index.html:6']);
});

test('labels: for/id, wrapping label and aria-label pass; placeholder alone fails', () => {
  const dir = fixture({ 'index.html': page([
    '<label for="a">A</label><input id="a">',
    '<label>B <input name="b"></label>',
    '<input aria-label="C">',
    '<input type="hidden" name="d"><input type="submit">',
    '<input placeholder="Search">',
    '<textarea></textarea>',
  ].join('\n')) });
  assert.deepEqual(at(scan(dir), 'A02'), ['index.html:10', 'index.html:11']);
});

test('alt: alt="" and role=presentation are fine, missing alt is not; input type=image needs alt', () => {
  const dir = fixture({ 'index.html': page('<img src="a.png" alt="">\n<img src="b.png" role="presentation">\n<img src="c.png">\n<input type="image" src="go.png">') });
  assert.deepEqual(at(scan(dir), 'A01'), ['index.html:8', 'index.html:9']);
});

test('JSX: htmlFor, onClick on div, icon button, tabIndex, alt', () => {
  const dir = fixture({ 'src/Card.tsx': [
    'export const Card = ({ p }) => (',
    '  <div className="card" onClick={() => open(p)}>',
    '    <img src={p.img} />',
    '    <label htmlFor="qty">Qty</label><input id="qty" />',
    '    <button onClick={add}><CartIcon /></button>',
    '    <button onClick={add}>{p.cta}</button>',
    '    <span tabIndex={2}>x</span>',
    '  </div>',
    ');',
  ].join('\n') });
  const r = scan(dir);
  assert.deepEqual(codes(r), ['A01', 'A04', 'A05', 'A06']);
  assert.deepEqual(at(r, 'A04'), ['src/Card.tsx:5']);
});

test('focus: outline none is fine when :focus-visible is styled or the selector excludes it', () => {
  const ok1 = fixture({ 'a.css': 'button:focus { outline: none; }\nbutton:focus-visible { box-shadow: 0 0 0 3px #00f; }\n' });
  const ok2 = fixture({ 'a.css': ':focus:not(:focus-visible) { outline: 0; }\n' });
  const bad = fixture({ 'a.css': '*:focus { outline: 0 }\n' });
  assert.deepEqual(scan(ok1).findings, []);
  assert.deepEqual(scan(ok2).findings, []);
  assert.deepEqual(at(scan(bad), 'A07'), ['a.css:1']);
});

test('media, frames, zoom and aria-hidden', () => {
  const dir = fixture({ 'index.html': page([
    '<video src="a.mp4" autoplay></video>',
    '<video src="b.mp4" autoplay muted controls></video>',
    '<iframe src="x"></iframe>',
    '<div aria-hidden="true"><svg></svg></div>',
    '<button aria-hidden="true" tabindex="-1">x</button>',
  ].join('\n'), '<title>T</title><meta name="viewport" content="width=device-width, maximum-scale=5">') });
  const r = scan(dir);
  assert.deepEqual(codes(r), ['A12', 'A13']);
});

test('headings: skipped levels flagged, going back up is fine', () => {
  const dir = fixture({ 'index.html': page('<h2>a</h2>\n<h4>b</h4>\n<h2>c</h2>\n<h3>d</h3>') });
  assert.deepEqual(at(scan(dir), 'A11'), ['index.html:7']);
});

test('comments are ignored', () => {
  const dir = fixture({ 'index.html': page('<!-- <img src="old.png"> -->\n<!--\n<input>\n-->') });
  assert.deepEqual(scan(dir).findings, []);
});

test('CLI: exit code 2 on high findings, 0 when clean, writes markdown', () => {
  const md = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'a11y-md-')), 'r.md');
  assert.throws(() => execFileSync(process.execPath, [SCANNER, 'examples/broken-shop', `--md=${md}`]), (e) => e.status === 2);
  assert.match(fs.readFileSync(md, 'utf8'), /## A01 · HIGH · WCAG 1\.1\.1/);
  const out = execFileSync(process.execPath, [SCANNER, 'examples/fixed-shop', '--short']).toString();
  assert.match(out, /No static accessibility issues found/);
});
