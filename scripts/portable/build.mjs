import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { readingEntry } from '../reading-islands.mjs';
import { unpack } from './serve.mjs';

export async function collect() {
  const files = new Map();
  const app = '.next/server/app';
  const { routes } = JSON.parse(await readFile('.next/prerender-manifest.json', 'utf8'));
  const styles = new Set();
  for (const route of Object.keys(routes).sort()) {
    if (!readingEntry(routes[route])) continue;
    if (!/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(route)) throw new Error(route);
    const html = await readFile(app + (route === '/' ? '/index' : route) + '.html', 'utf8');
    if (!html.includes('data-reading-route=') || html.includes('__next_f.push'))
      throw new Error('Run pnpm build with islands enabled before exporting ' + route);
    for (const [, css] of html.matchAll(/href="\/_next\/static\/chunks\/([\w.-]+\.css)"/g))
      styles.add(css);
    files.set(route, {
      type: 'text/html; charset=utf-8',
      body: Buffer.from(html.replace(/<link [^>]*href="https:\/\/vitals\.vercel-insights\.com"[^>]*>/g, '')),
    });
  }
  if (!files.has('/') || !styles.size) throw new Error('Missing built documents or CSS');
  async function asset(name, type) {
    const body = await readFile('.next/static/' + name);
    files.set('/_next/static/' + name, { type, body });
    return body.toString();
  }
  for (const name of (await readdir('.next/static/reading')).sort()) {
    if (name.endsWith('.js')) await asset('reading/' + name, 'text/javascript');
  }
  for (const css of styles) {
    const text = await asset('chunks/' + css, 'text/css');
    for (const [, font] of text.matchAll(/url\(['"]?\.\.\/media\/([\w.-]+\.woff2)/g))
      await asset('media/' + font, 'font/woff2');
  }
  for (const [route, type] of [
    ['/api/site-search', 'application/json'],
    ['/feed.xml', 'application/rss+xml'],
    ['/operator.txt', 'text/plain; charset=utf-8'],
    ['/favicon.ico', 'image/x-icon'],
  ]) files.set(route, { type, body: await readFile(app + route + '.body') });
  return files;
}

export function pack(files, quality = 9) {
  const index = Array.from(files, ([route, file]) => [route, file.type, file.body.length]);
  // One stream lets Brotli reuse identical markup across every document.
  return brotliCompressSync(Buffer.concat([
    Buffer.from(JSON.stringify(index) + '\n'),
    ...Array.from(files.values(), file => file.body),
  ]), { params: {
    [constants.BROTLI_PARAM_QUALITY]: quality,
    [constants.BROTLI_PARAM_LGWIN]: 23,
  } });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await collect();
  const bytes = pack(files);
  const decoded = unpack(bytes);
  for (const [route, file] of files) {
    if (decoded.get(route)?.type !== file.type || !decoded.get(route).body.equals(file.body))
      throw new Error('Round trip failed for ' + route);
  }
  const server = await readFile(new URL('serve.mjs', import.meta.url));
  const pages = [...files.values()].filter(f => f.type.startsWith('text/html'));
  await mkdir('out/portable', { recursive: true });
  await writeFile('out/portable/scrapbook.br', bytes);
  await writeFile('out/portable/serve.mjs', server);
  console.log(pages.length, 'pages,', files.size, 'resources,', bytes.length + server.length, 'bytes with server');
}
