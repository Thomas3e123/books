const { test, expect } = require('@playwright/test');

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('first-time visitors can tap Menu and follow links on two pages', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#gravity-first-visit')).toBeHidden();
  for (const path of ['/gravity-assist', '/help-center']) {
    const menu = page.locator('header.site-header [data-menu-toggle]');
    await menu.tap();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    const link = page.locator('#site-nav a[href="' + path + '"]');
    await link.tap();
    await expect(page).toHaveURL(new RegExp(path + '$'));
  }
});

test('visitors can navigate when the menu script is unavailable', async ({ page }) => {
  await page.route('**/assets/js/site.js*', route => route.abort());
  await page.goto('/');
  await expect(page.locator('header.site-header [data-menu-toggle]')).toBeHidden();
  await page.locator('#site-nav a[href="/gravity-assist"]').tap();
  await expect(page).toHaveURL(/\/gravity-assist$/);
});

test('fresh homepage shows the headline and Start Here action with the cookie choice present', async ({page}) => {
  await page.goto('/');
  if (!await page.locator('.gravity-cookie-choice').count()) {
    await page.addStyleTag({url:'/assets/css/gravity-cookie-choice.css'});
    await page.addScriptTag({url:'/assets/js/gravity-cookie-choice.js'});
  }
  await expect(page.getByRole('button',{name:'Decline analytics'})).toBeVisible();
  const hero=page.locator('main .hero');
  await expect(hero.locator('h1')).toBeInViewport({ratio:1});
  const action=hero.getByRole('link',{name:'Start free — no card'});
  await expect(action).toBeInViewport({ratio:1});
  await expect(action).toHaveAttribute('href','/start-here');
  await expect(page.locator('#problem-path .home-problem-card')).toHaveCount(4);
  await expect(page.locator('#problem-path a[href="/gravity-aware?tool=food#gravity-quick-tools"]')).toBeVisible();
  await action.tap();
  await expect(page).toHaveURL(/\/start-here$/);
  await expect(page.locator('main h1')).toContainText('Start with one restaurant problem');
});
