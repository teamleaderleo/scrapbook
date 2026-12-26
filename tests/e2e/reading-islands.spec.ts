import { expect, test } from '@playwright/test';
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
  for (const path of [essay, '/']) {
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
