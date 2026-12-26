import { expect, test } from '@playwright/test';
import { botDeskEntries } from '../../lib/bot-desk';
import { operatorPhrases } from '../../lib/operator-phrases';

test.skip(
  process.env.PLAYWRIGHT_PRODUCTION !== '1',
  'Requires built documents'
);

const essay = '/desk/godlier-than-god';

test('reading documents work before scripts load', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  try {
    await page.goto('/');
    const links = page.locator('main a');
    const expected = botDeskEntries
      .filter(entry => entry.publicationState === 'Published')
      .map(entry => `/desk/${entry.slug}`);
    expect(await links.evaluateAll(items => items.map(item => item.getAttribute('href')))).toEqual(expected);
    await expect(page.locator('main button')).toHaveCount(0);
    await page.goto('/tools');
    await expect(page.locator('[data-home-now-shelf]')).toBeVisible();
    await page.goto(essay);
    await expect(page.locator('article p').first()).toBeVisible();
  } finally {
    await page.close();
  }
});

test('direct visits start with islands and load dialogs on intent', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/scraplet', route =>
    route.fulfill({ json: { pets: 12 } })
  );
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  for (const path of [essay, '/', '/tools']) {
    await page.goto(path);
    await expect(page.locator('[data-site-nav-ready]')).toBeVisible();
    await expect(
      page.locator('script[src*="/_next/static/reading/"]')
    ).toHaveCount(1);
    const scripts = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname)
        .filter(name => name.endsWith('.js'))
    );
    expect(scripts.join(' ')).not.toMatch(
      /\/_next\/static\/chunks\/|site-atlas-groups|site-search-dialog/
    );
  }
  const recent = page.getByRole('region', { name: 'Recently opened' });
  await expect(recent.locator(`a[href="${essay}"]`)).toBeVisible();
  const copy = page.locator('[data-operator-phrase="go-do-stuff"]');
  await copy.click();
  await expect(copy).toHaveAttribute('data-copy-state', 'copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    operatorPhrases.find(item => item.id === 'go-do-stuff')!.text
  );
  await page.locator('[data-theme-toggle]').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  const atlas = page.locator('[data-site-atlas-trigger]');
  await atlas.click();
  await expect(page.locator('[data-site-atlas]')).toBeVisible();
  await expect(page.locator('[data-site-atlas-link="operator"]')).toHaveAttribute('href', '/operator');
  await expect(page.locator('[data-site-atlas-link="tool-shelf"]')).toHaveAttribute('href', '/tools');
  await page.keyboard.press('Escape');
  await expect(atlas).toBeFocused();
  await page.keyboard.press('Control+k');
  await page.getByRole('searchbox').fill('godlier');
  await page.getByRole('dialog').locator(`a[href="${essay}"]`).click();
  await expect(page).toHaveURL(essay);
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('article p').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('indexes contain links without scripting', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  try {
    await page.goto('/desk');
    await expect(page.locator(`main a[href="${essay}"]`)).toBeVisible();
    await page.goto('/knowledge');
    await expect(
      page.locator('main a[href="/knowledge/ai-systems"]')
    ).toBeVisible();
  } finally {
    await page.close();
  }
});

test('static filters survive navigation, reload and clearing', async ({
  page,
}) => {
  for (const [url, label, query] of [
    ['/desk', 'Search writing', 'godlier'],
    ['/knowledge', 'Search concepts', 'virtual'],
  ]) {
    await page.goto(url);
    await expect(page.locator('[data-site-nav-ready]')).toBeVisible();
    const input = page.getByRole('searchbox', { name: label });
    const list = page.locator('[data-browse-items]');
    const links = list.locator('li a');
    const count = await links.count();
    expect(count).toBeGreaterThan(1);
    await input.fill(query);
    await expect(page).toHaveURL(new RegExp('q=' + query));
    await expect.poll(() => links.count()).toBeLessThan(count);
    await links.first().click();
    await expect(page.locator('article').first()).toBeVisible();
    await expect(page.locator('[data-island="visit"]')).toHaveCount(1);
    await page.goBack();
    await expect(input).toHaveValue(query);
    await page.reload();
    await expect(input).toHaveValue(query);
    await list.getByRole('button', { name: 'Clear filters' }).click();
    await expect(links).toHaveCount(count);
  }
});

test('rehearsal notes survive a reload and stay separate per prompt', async ({
  page,
}) => {
  await page.goto('/work');
  await expect(page.locator('[data-site-nav-ready]')).toBeVisible();
  const practice = page.locator('[data-work-deep-dive="preflight"]');
  const draft = practice.locator('textarea');
  await practice.locator('summary').click();
  await draft.fill('Stored only on this device');
  await practice.getByRole('button', { name: 'Decision' }).click();
  await expect(draft).toHaveValue('');
  await page.reload();
  await expect(page.locator('[data-site-nav-ready]')).toBeVisible();
  if (!(await draft.isVisible())) await practice.locator('summary').click();
  await expect(draft).toHaveValue('Stored only on this device');
  await practice.getByRole('button', { name: 'Clear' }).click();
  await expect(draft).toHaveValue('');
});
