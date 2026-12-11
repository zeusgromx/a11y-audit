// Prints the saved Lighthouse accessibility results (demo/lighthouse-results.json) as a before/after summary.
import fs from 'node:fs';

const r = JSON.parse(fs.readFileSync(new URL('./lighthouse-results.json', import.meta.url), 'utf8'));
const color = process.stdout.isTTY || process.argv.includes('--color');
const c = (k, t) => (color ? `\x1b[${k}m${t}\x1b[0m` : t);
const { 'broken-shop': a, 'fixed-shop': b } = r.sites;
const g = (s) => (s >= 90 ? '1;32' : s >= 50 ? '1;33' : '1;31');
console.log(c('1', `Lighthouse ${r.tool.split('@')[1]} · accessibility (axe-core)`), '\n');
console.log(`  ${'broken-shop'.padEnd(14)}${c(g(a.score), String(a.score).padStart(3))} / 100   ${c('2', `${a.failed.length} failing audits`)}`);
console.log(`  ${'fixed-shop'.padEnd(14)}${c(g(b.score), String(b.score).padStart(3))} / 100   ${c('2', `${b.failed.length} failing audits`)}`, '\n');
console.log(c('2', '  Fixed:'));
for (const f of a.failed) if (!b.failed.some((x) => x.id === f.id)) {
  const t = f.title.replace(/`/g, '');
  console.log(`  ${c('32', '+')} ${f.id.padEnd(18)} ${c('2', t.length > 66 ? t.slice(0, 65) + '…' : t)}`);
}
