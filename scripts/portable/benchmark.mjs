import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { botDeskEntries } from '../../lib/bot-desk.ts';
import { collect } from './build.mjs';
import { refreshArticles } from './preview.mjs';
import { serve } from './serve.mjs';

const entry = botDeskEntries.find(item => item.slug === (process.argv[2] ?? 'godlier-than-god'));
if (!entry) throw new Error('Unknown Workbench slug');
const route = '/desk/' + entry.slug;
const files = await collect();
const raw = await readFile('public/' + entry.sourcePath, 'utf8');
const paragraph = raw.split('\n\n').find(line => /^[A-Za-z][a-zA-Z ,.:!?-]+$/.test(line));
if (!paragraph) throw new Error('Choose an essay with a plain paragraph');
const dir = await mkdtemp(path.join(tmpdir(), 'scrapbook-'));
const filename = path.join(dir, 'article.md');
const server = serve(files, refreshArticles(new Map([[route, filename]])), 0);
try {
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + route;
  const timings = [];
  for (let i = 0; i < 35; i++) {
    const marker = 'Paragraph revision ' + i;
    const revision = raw.replace(paragraph, paragraph + ' ' + marker);
    const start = performance.now();
    await writeFile(filename, revision);
    const response = await fetch(url);
    const html = await response.text();
    const elapsed = performance.now() - start;
    if (!response.ok || !html.includes(marker + '</p>'))
      throw new Error('Stale or invalid preview');
    if (i >= 5) timings.push(elapsed);
  }
  timings.sort((a, b) => a - b);
  console.log(route, '30 warm edits, write to complete HTTP response (ms)', {
    median: (timings[14] + timings[15]) / 2, p95: timings[28], max: timings[29],
  });
} finally {
  server.close();
  await rm(dir, { recursive: true, force: true });
}
