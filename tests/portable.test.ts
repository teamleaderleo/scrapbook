import { expect, it } from 'vitest';
import { pack } from '../scripts/portable/build.mjs';
import { unpack } from '../scripts/portable/serve.mjs';
import { articleShell, renderBody } from '../scripts/portable/preview.mjs';

it('round trips binary assets, route names and Unicode with a single dictionary', () => {
  const resources = new Map([
    ['/', { type: 'text/html', body: Buffer.from('🦊\n東京') }],
    ['/favicon.ico', { type: 'image/x-icon', body: Buffer.from([0, 10, 255]) }],
  ]);
  const compressed = pack(resources, 1);
  expect(unpack(compressed)).toEqual(resources);
  expect(() => unpack(compressed.subarray(0, 5))).toThrow();
});

it('preserves article siblings and rejects unknown templates', () => {
  const wrap = articleShell('<article><div class="prose"><div>Old</div></div><aside>Related</aside></article>');
  expect(wrap('<p>New</p>').toString()).toBe(
    '<article><div class="prose"><p>New</p></div><aside>Related</aside></article>'
  );
  expect(() => articleShell('<article>Unknown</article>')).toThrow();
});

it('tracks offset shifts through edits and falls back for Markdown syntax', () => {
  let result = renderBody('# Title\n\nOne.\n\nTwo.');
  for (const [text, patched] of [
    ['First paragraph.\n\nTwo.', true],
    ['First paragraph.\n\nSecond.', true],
    ['A.\n\nSecond.', true],
    ['A.\n\n**Second.**', false],
    ['<em>Markup</em>\n\nThird.', false],
    ['Repeat.\n\nRepeat.', false],
    ['Repeat.\n\nChanged.', false],
  ] as const) {
    result = renderBody(text, result);
    expect(result.patched).toBe(patched);
    expect(result.html).toEqual(renderBody(text).html);
  }
});
