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

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['small phone', { width: 320, height: 640 }], ['landscape phone', { width: 844, height: 390 }], ['short tablet', { width: 1024, height: 400 }]]) {
  test('a second tap on the Menu button closes the menu on a ' + name, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const path of ['/gravity-code', '/pricing']) {
      await page.goto(path);
      for (const scroll of [0, 700]) {
        await page.evaluate(y => window.scrollTo(0, y), scroll);
        const menu = page.locator('header.site-header [data-menu-toggle]');
        const nav = page.locator('#site-nav');
        await menu.tap();
        await expect(nav).toBeVisible();
        const last = nav.locator('a[href="/register"]');
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 0.95 }); // allows sub-pixel rounding
        await menu.tap();
        await expect(nav).toBeHidden();
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        expect(new URL(page.url()).pathname).toBe(path);
      }
    }
  });
}
