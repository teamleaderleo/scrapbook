import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import { parse } from 'parse5';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import { botDeskEntries } from '../../lib/bot-desk.ts';
import { collect } from './build.mjs';
import { serve } from './serve.mjs';

export function articleShell(html) {
  const targets = [];
  function visit(node) {
    if (node.tagName === 'article') {
      const first = node.childNodes.find(n => n.tagName);
      if (first?.tagName === 'div' && first.attrs.some(a =>
        a.name === 'class' && a.value.split(' ').includes('prose')))
        targets.push(first.sourceCodeLocation);
    }
    node.childNodes?.forEach(visit);
  }
  visit(parse(html, { sourceCodeLocationInfo: true }));
  if (targets.length !== 1 || !targets[0]?.endTag)
    throw new Error('Expected exactly one Workbench article body');
  const prefix = html.slice(0, targets[0].startTag.endOffset);
  const suffix = html.slice(targets[0].endTag.startOffset);
  return body => Buffer.from(prefix + body + suffix);
}

function content(raw) {
  return matter(raw, {}).content.trim().replace(/^#\s+.+\n+/, '');
}

// Only patch a paragraph the Markdown parser previously identified as one
// literal text node. Any new syntax, multiple edits or ambiguous HTML falls
// back to the normal whole-article renderer.
export function renderBody(raw, previous) {
  const source = content(raw);
  const plain = /^[A-Za-z][\p{L}\p{N} ,.!?:;’“”()–—-]*$/u;
  if (previous) {
    const delta = source.length - previous.source.length;
    let first = 0;
    while (first < source.length && source[first] === previous.source[first]) first++;
    const span = previous.spans.find(([start, end]) => start <= first && first <= end);
    if (span) {
      const [start, end] = span;
      const before = previous.source.slice(start, end);
      const after = source.slice(start, end + delta);
      const old = '<p>' + before + '</p>';
      const at = previous.html.indexOf(old);
      if (end + delta >= start && plain.test(after) && !after.endsWith(' ') &&
          source.slice(end + delta) === previous.source.slice(end) &&
          at >= 0 && at === previous.html.lastIndexOf(old)) {
        return {
          source,
          html: previous.html.replace(old, '<p>' + after + '</p>'),
          spans: previous.spans.map(([a, b]) => [
            a > start ? a + delta : a, b >= end ? b + delta : b,
          ]),
          patched: true,
        };
      }
    }
  }
  const spans = [];
  function paragraph({ node, ...props }) {
    const position = node.position;
    if (position && node.children.length === 1 && node.children[0].type === 'text') {
      const { start, end } = position;
      const text = source.slice(start.offset, end.offset);
      if (plain.test(text) && text === node.children[0].value && start.column === 1)
        spans.push([start.offset, end.offset]);
    }
    return createElement('p', props);
  }
  const html = renderToStaticMarkup(createElement(Markdown, { components: { p: paragraph } }, source));
  return { source, html, spans, patched: false };
}

// Body-only preview. Titles, summaries, topics, related links and the search
// index come from the last production build and do not read Markdown bodies.
export function refreshArticles(sources) {
  const cache = new Map();
  return async (route, file) => {
    const path = sources.get(route);
    if (!path) return;
    const raw = await readFile(path, 'utf8');
    const previous = cache.get(route);
    if (previous?.raw === raw) return;
    const shell = previous?.shell ?? articleShell(file.body.toString());
    const result = renderBody(raw, previous?.result);
    file.body = shell(result.html);
    cache.set(route, { raw, shell, result });
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sources = new Map(botDeskEntries.map(entry => ['/desk/' + entry.slug, 'public/' + entry.sourcePath]));
  serve(await collect(), refreshArticles(sources));
}
