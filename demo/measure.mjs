// Runs the Lighthouse accessibility audit (axe-core based) on both demo sites.
//   node demo/measure.mjs        → demo/lighthouse-results.json
// Needs Chrome installed. Uses `npx lighthouse@13.8.0`. The accessibility score is deterministic, so one run each.
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './serve.mjs';

// Async on purpose: the demo server runs in this process and must keep answering while Lighthouse runs.
const run = promisify(exec);
const LH = 'lighthouse@13.8.0';
const sites = [['broken-shop', 4311], ['fixed-shop', 4312]];
const results = { tool: LH, date: new Date().toISOString().slice(0, 10), category: 'accessibility', sites: {} };

for (const [name, port] of sites) {
  const server = await serve(`examples/${name}`, port);
  const out = path.join(os.tmpdir(), `lh-a11y-${name}.json`);
  await run(`npx --yes ${LH} http://127.0.0.1:${port}/ --only-categories=accessibility --output=json --output-path="${out}" --chrome-flags="--headless=new --disable-gpu --no-first-run" --quiet`, { maxBuffer: 1 << 26 });
  server.close();
  const r = JSON.parse(fs.readFileSync(out, 'utf8'));
  const refs = r.categories.accessibility.auditRefs.filter((x) => x.weight > 0);
  const failed = refs.filter((x) => r.audits[x.id].score === 0).map((x) => ({ id: x.id, title: r.audits[x.id].title, items: r.audits[x.id].details?.items?.length ?? 0 }));
  results.sites[name] = { score: Math.round(r.categories.accessibility.score * 100), passed: refs.filter((x) => r.audits[x.id].score === 1).length, failed };
  console.log(name, results.sites[name].score, failed.map((f) => f.id).join(' '));
}
fs.writeFileSync('demo/lighthouse-results.json', JSON.stringify(results, null, 2) + '\n');
console.log('saved demo/lighthouse-results.json');
