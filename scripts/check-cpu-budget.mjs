// Run against a local production build. Count browser work separately from server CPU.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const { routes } = JSON.parse(await readFile('.next/prerender-manifest.json', 'utf8'));
const visits = [['/', 1366], ['/', 390], ['/desk', 390], ['/desk/godlier-than-god', 1366]];
for (const [path] of visits) {
  assert.equal(routes[path]?.compute, 'static', path);
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [path, width] of visits) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const origin = 'http://127.0.0.1:' + (process.env.PORT || 3000);
    const dynamic = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.origin === origin && (url.searchParams.has('_rsc') || url.pathname.startsWith('/api/'))) {
        dynamic.push(url.pathname);
      }
    });
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200);
    await page.waitForSelector('[data-site-nav-ready]');
    await page.waitForTimeout(3000);
    console.log(path, width, dynamic);
    assert.deepEqual(dynamic.filter(url => url !== '/api/scraplet'), []);
    assert.ok(dynamic.length <= Number(path === '/'));
    await page.close();
  }
} finally {
  await browser.close();
}
