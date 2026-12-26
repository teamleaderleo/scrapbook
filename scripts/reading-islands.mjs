import { build } from 'esbuild';
import { parse, parseFragment, serialize } from 'parse5';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
function replace(node, ...children) {
  const parent = node.parentNode;
  const index = parent.childNodes.indexOf(node);
  if (index < 0) throw new Error('Detached island');
  parent.childNodes.splice(index, 1, ...children);
  for (const child of children) child.parentNode = parent;
}
function wrap(node, name) {
  const [wrapper] = parseFragment(
    `<div style="display:contents" data-island="${name}"></div>`
  ).childNodes;
  replace(node, wrapper);
  wrapper.childNodes.push(node);
  node.parentNode = wrapper;
}

// Explicit allowlist of public route templates. A static render alone does
// not establish that the page can be served without its Next client tree.
const templates = new Map([
  ['/', 'home'],
  ['/tools', 'tools'],
  ['/desk/[slug]', 'essay'],
  ['/knowledge/[...slug]', 'essay'],
  ['/space/records/[slug]', 'essay'],
  ['/work/preflight', 'essay'],
  ['/atelier', 'document'],
  ['/journal', 'document'],
  ['/sigil-lab', 'document'],
  ['/work/impact', 'document'],
  ['/space/records', 'document'],
  ['/desk', 'browse'],
  ['/knowledge', 'browse'],
  ['/operator', 'operator'],
  ['/activity-lab', 'activity'],
  ['/work', 'work'],
  ['/time', 'time'],
]);

export function readingEntry(meta) {
  if (meta.compute === 'static' && meta.routeType === 'page') {
    return templates.get(meta.srcRoute);
  }
}

// Transform only complete, public production documents. RSC payloads, route
// handlers, dev and regeneration retain the ordinary Next implementation.
export function readingDocument(
  html,
  page,
  entry,
  imports = [],
  route = '/desk/[slug]'
) {
  const tree = parse(html);
  const nodes = [];
  function walk(node) {
    nodes.push(node);
    node.childNodes?.forEach(walk);
  }
  walk(tree);
  const one = predicate => {
    const matches = nodes.filter(predicate);
    if (matches.length !== 1)
      throw new Error(`Expected one ${predicate}, found ${matches.length}`);
    return matches[0];
  };
  const marked = name => one(n => attr(n, name) !== undefined);
  const body = one(n => n.tagName === 'body');
  const nav = marked('data-site-nav');
  body.attrs.push({ name: 'data-reading-route', value: route });
  // Keep the original synchronous theme bootstrap for first paint.
  const theme = one(
    n =>
      n.tagName === 'script' &&
      n.childNodes[0]?.value.includes('document.documentElement') &&
      n.childNodes[0].value.includes('prefers-color-scheme') &&
      !n.childNodes[0].value.includes('__next_f')
  );
  if (page === 'home') marked('data-writing-index');
  if (page === 'tools') {
    const shelf = marked('data-home-now-shelf');
    const container = shelf.parentNode;
    // Resolve the single streamed shelf at its original Suspense slot.
    const id = attr(container, 'id');
    if (id?.startsWith('S:')) {
      replace(
        one(
          n => n.tagName === 'template' && attr(n, 'id') === 'B:' + id.slice(2)
        ),
        ...container.childNodes
      );
      replace(container);
    }
    const [recent] = parseFragment(
      '<div style="display:contents" data-island="recent"></div>'
    ).childNodes;
    replace(shelf, recent, shelf);
    wrap(marked('data-operator-console'), 'operator');
    wrap(marked('data-scrapbook-pet'), 'pet');
  } else if (page === 'essay') {
    if (route !== '/work/preflight') one(n => n.tagName === 'article');
    body.childNodes.push(
      ...parseFragment('<div hidden data-island="visit"></div>').childNodes
    );
  }
  if (page === 'operator') wrap(marked('data-operator-console'), 'operator');
  if (page === 'activity') wrap(marked('data-activity-study'), 'activity');
  if (page === 'time') wrap(marked('data-time-visualizer'), 'time');
  if (page === 'browse') marked('data-browse-items');
  if (page === 'work') {
    const practices = nodes.filter(n => attr(n, 'data-work-deep-dive'));
    if (!practices.length) throw new Error('Missing practice controls');
    for (const node of practices) wrap(node, 'practice');
  }
  wrap(nav, 'nav');
  for (const node of nodes) {
    if (node.tagName === 'script' && node !== theme) {
      const src = attr(node, 'src');
      const text = node.childNodes[0]?.value ?? '';
      if (
        src
          ? !src.startsWith('/_next/static/')
          : !/^(?:\(?self\.__next_f|\$R[BX]|requestAnimationFrame\(function\(\)\{\$RT)/.test(
              text
            )
      ) {
        throw new Error('Unexpected script in reading document');
      }
      replace(node);
    } else if (
      node.tagName === 'link' &&
      (attr(node, 'as') === 'script' || attr(node, 'rel') === 'modulepreload')
    ) {
      replace(node);
    } else if (
      node.tagName === 'template' &&
      attr(node, 'id')?.startsWith('B:')
    ) {
      if (node.parentNode.childNodes.includes(node)) replace(node);
    } else if (
      node.nodeName === '#comment' &&
      /^(?:\/?[&$][?!]?| )$/.test(node.data)
    ) {
      replace(node);
    }
  }
  const head = one(n => n.tagName === 'head');
  for (const href of imports) {
    head.childNodes.push(
      ...parseFragment(`<link rel="modulepreload" href="${href}">`).childNodes
    );
  }
  body.childNodes.push(
    ...parseFragment(`<script type="module" src="${entry}"></script>`)
      .childNodes
  );
  const output = serialize(tree);
  if (
    output.includes('__next_f.push') ||
    /<div hidden[^>]* id="S:/.test(output)
  ) {
    throw new Error('Unresolved streamed content');
  }
  return output;
}

export async function buildReadingPages(root) {
  const next = path.join(root, '.next');
  const { routes } = JSON.parse(
    await readFile(path.join(next, 'prerender-manifest.json'), 'utf8')
  );
  const result = await build({
    absWorkingDir: root,
    entryPoints: [...new Set(templates.values())].map(
      name => `components/reading/${name}.tsx`
    ),
    outdir: '.next/static/reading',
    entryNames: '[name]-[hash]',
    bundle: true,
    minify: true,
    splitting: true,
    format: 'esm',
    target: 'es2020',
    metafile: true,
    jsx: 'automatic',
    loader: { '.css': 'empty' }, // already linked by Next
    alias: {
      'next/link': './components/reading/browser.tsx',
      'next/navigation': './components/reading/browser.tsx',
      'react-dom/client': 'preact/compat/client',
      'react-dom': 'preact/compat',
      'react/jsx-runtime': 'preact/jsx-runtime',
      react: 'preact/compat',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_SCRAPLET_PROJECT_REF': JSON.stringify(
        process.env.NEXT_PUBLIC_SCRAPLET_PROJECT_REF ?? ''
      ),
    },
  });
  // Fetch independent dependencies in parallel. Dynamic dialog imports
  // stay out of the document and its initial script budget.
  const entries = {};
  const asset = file => '/_next/static/reading/' + path.basename(file);
  const outputs = result.metafile.outputs;
  function collect(file, files = new Set()) {
    if (files.has(file)) return files;
    files.add(file);
    for (const dependency of outputs[file].imports) {
      if (dependency.kind === 'import-statement')
        collect(dependency.path, files);
    }
    return files;
  }
  for (const [file, info] of Object.entries(result.metafile.outputs)) {
    if (!info.entryPoint?.startsWith('components/reading/')) continue;
    const page = path.basename(info.entryPoint, '.tsx');
    const files = [...collect(file)];
    const bytes = files.reduce((sum, name) => sum + outputs[name].bytes, 0);
    let compressed = 0;
    for (const name of files)
      compressed += gzipSync(await readFile(path.join(root, name))).length;
    console.log(
      `${page} initial JS: ${bytes} decoded, ${compressed} gzip bytes`
    );
    if (
      compressed > (page === 'tools' || page === 'time' ? 100000 : 50000) ||
      bytes > 300000
    ) {
      throw new Error(`Reading budget exceeded for ${page}`);
    }
    entries[page] = { src: asset(file), imports: files.slice(1).map(asset) };
  }
  if (!entries.home || !entries.tools || !entries.essay)
    throw new Error('Missing reading bundles');
  let count = 0;
  for (const [route, meta] of Object.entries(routes)) {
    const page = readingEntry(meta);
    if (!page) continue;
    if (!/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(route)) {
      throw new Error(`Unexpected reading path: ${route}`);
    }
    const file = path.join(
      next,
      'server/app',
      route === '/' ? 'index.html' : route.slice(1) + '.html'
    );
    const html = readingDocument(
      await readFile(file, 'utf8'),
      page,
      entries[page].src,
      entries[page].imports,
      meta.srcRoute
    );
    await writeFile(file, html);
    count++;
  }
  if (count < 2 || routes['/']?.compute !== 'static')
    throw new Error('Missing static reading pages');
  console.log(`Built ${count} reading documents`);
}
