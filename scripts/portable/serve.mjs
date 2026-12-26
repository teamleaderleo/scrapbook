// The distributed reader needs only this file, scrapbook.br and Node.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { brotliDecompressSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

export function unpack(compressed) {
  const bytes = brotliDecompressSync(compressed, { maxOutputLength: 32 * 1024 * 1024 });
  const boundary = bytes.indexOf(10);
  const files = new Map();
  let offset = boundary + 1;
  for (const [route, type, length] of JSON.parse(bytes.toString('utf8', 0, boundary))) {
    if (!Number.isSafeInteger(length) || length < 0 || files.has(route))
      throw new Error('Invalid reader index');
    files.set(route, { type, body: bytes.subarray(offset, offset + length) });
    offset += length;
  }
  if (offset !== bytes.length) throw new Error('Incomplete reader');
  return files;
}

export function serve(files, refresh = () => {}, port = 4173) {
  const server = createServer(async (req, res) => {
    if (req.headers.host !== '127.0.0.1:' + server.address().port)
      return res.writeHead(400).end();
    const route = req.url.split('?')[0];
    if (route === '/api/scraplet') return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    if (['/_vercel/insights/script.js', '/_vercel/speed-insights/script.js'].includes(route))
      return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end();
    const file = files.get(route);
    if (!file) {
      // Only explicit visits to rooms outside the edition go online.
      if (req.headers['sec-fetch-mode'] === 'navigate' && /^\/[a-zA-Z0-9]/.test(route))
        return res.writeHead(302, { Location: 'https://www.teamleaderleo.com' + req.url }).end();
      return res.writeHead(404).end();
    }
    try {
      await refresh(route, file);
      res.writeHead(200, {
        'Content-Type': file.type,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Content-Length': file.body.length,
      }).end(file.body);
    } catch (error) {
      console.error(error);
      res.writeHead(500).end('Refresh failed. Check the preview terminal.');
    }
  });
  return server.listen(port, '127.0.0.1', () =>
    console.log('Scrapbook at http://127.0.0.1:' + server.address().port));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  serve(unpack(readFileSync(new URL('scrapbook.br', import.meta.url))), undefined, Number(process.argv[2] ?? 4173));
