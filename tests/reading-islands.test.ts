import { expect, it } from 'vitest';
import { readingDocument, readingEntry } from '../scripts/reading-islands.mjs';

const shell = (content: string) => `<!doctype html><html><head>
<title>Reading</title><link rel="stylesheet" href="/styles.css">
<link rel="preload" as="script" href="/_next/static/runtime.js">
<script src="/_next/static/runtime.js"></script></head><body>
<script>const root = document.documentElement; matchMedia('(prefers-color-scheme: dark)')</script>
<nav data-site-nav><a href="/desk">Desk</a></nav><main>${content}</main>
<script>self.__next_f.push([0])</script></body></html>`;

it('keeps article HTML, metadata and the theme bootstrap and replaces the framework loader', () => {
  const article =
    '<article><p>A &amp; B</p><code>&lt;script&gt;</code></article>';
  const result = readingDocument(shell(article), 'essay', '/essay.js', [
    '/shared.js',
  ]);
  expect(result).toContain(article);
  expect(result).toContain('<title>Reading</title>');
  expect(result).toContain('styles.css');
  expect(result).toContain('prefers-color-scheme');
  expect(result).toContain('data-island="visit"');
  expect(result).toContain('rel="modulepreload" href="/shared.js"');
  expect(result).toContain('type="module" src="/essay.js"');
  expect(result).not.toMatch(/runtime.js|__next_f|data-island="pet"/);
});

it('puts the streamed shelf back in document order even with scripting disabled', () => {
  const result = readingDocument(
    shell(`
    <section data-operator-console></section>
    <!--$?--><template id="B:3"></template><!--/$-->
    <button data-scrapbook-pet>Pet</button>
    <div hidden id="S:3"><section data-home-now-shelf>Latest</section></div>
  `),
    'tools',
    '/tools.js'
  );
  expect(result).toMatch(
    /data-island="operator".*data-island="recent".*Latest.*data-island="pet"/s
  );
  expect(result).not.toMatch(/hidden|template/);
});

it('stops the build on unrecognized interactive scripts or missing anchors', () => {
  expect(() =>
    readingDocument(
      shell('<article><script>extra()</script></article>'),
      'essay',
      '/essay.js'
    )
  ).toThrow(/Unexpected script/);
  expect(() => readingDocument(shell(''), 'home', '/home.js')).toThrow(
    /Expected one/
  );
});

it('requires a known route template and a complete static page', () => {
  const page = {
    srcRoute: '/knowledge/[...slug]',
    compute: 'static',
    routeType: 'page',
  };
  expect(readingEntry(page)).toBe('essay');
  expect(readingEntry({ ...page, srcRoute: '/space/records/[slug]' })).toBe(
    'essay'
  );
  for (const compute of ['blocking', 'resuming']) {
    expect(readingEntry({ ...page, compute })).toBeUndefined();
  }
  expect(readingEntry({ ...page, routeType: 'route' })).toBeUndefined();
  for (const srcRoute of [
    '/space',
    '/machine-health/access',
    '/practice',
    '/unknown',
  ]) {
    expect(readingEntry({ ...page, srcRoute })).toBeUndefined();
  }
});

it('retains the route template for analytics and limits history to reading entries', () => {
  const output = readingDocument(
    shell('<h1>Journal</h1>'),
    'document',
    '/doc.js',
    [],
    '/journal'
  );
  expect(output).toContain('data-reading-route="/journal"');
  expect(output).not.toContain('data-island="visit"');
});
