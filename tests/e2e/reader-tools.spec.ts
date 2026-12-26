import { expect, test } from '@playwright/test';

const essay = '/desk/godlier-than-god';

test('reading preferences persist and resume stays specific to an essay', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Leo Li’s Scrapbook');
  await expect(page.locator('[data-home-now-kind="Writing"]')).toBeInViewport();
  await page.goto(essay);
  const body = page.locator('[data-essay-body]');
  await expect(body.locator('p').first()).toBeInViewport();
  const large = page.getByRole('button', { name: 'Large', exact: true });
  await large.click();
  await expect(body).toHaveCSS('font-size', '24px');
  await body.locator('p').nth(10).evaluate(p => p.scrollIntoView());
  await expect(page.getByRole('button', { name: /Resume/ })).toBeAttached();
  await page.goto('/desk/the-error-object-is-an-input-boundary');
  await expect(large).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Resume/ })).toHaveCount(0);
  await page.goto(essay);
  await page.getByRole('button', { name: /Resume/ }).click();
  await expect(body.locator(':focus')).toBeInViewport();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-reader-tools]')).toBeHidden();
  await expect(page.locator('[data-site-nav]')).toBeHidden();
  await expect(body).toBeVisible();
});
