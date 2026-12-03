const {test,expect}=require('@playwright/test');
const fs=require('node:fs');

test('First visitor follows the problem-first route into Gravity Assist, saves work, and returns',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#gravity-first-visit')).toBeHidden();
  await page.locator('a.btn[href="#problem-path"]').first().click();
  await expect(page).toHaveURL(/#problem-path$/);
  const recurring=page.locator('#problem-path a[href="/operating-systems#implementation-verification"]');
  await expect(recurring).toBeVisible();
  await recurring.click();
  await expect(page).toHaveURL(/\/operating-systems#implementation-verification$/);
  const assistLink=page.locator('header.site-header #site-nav a[href="/gravity-assist"]');
  if(!await assistLink.isVisible()) await page.locator('header.site-header [data-menu-toggle]').click();
  await assistLink.click();
  await expect(page).toHaveURL(/\/gravity-assist$/);
  const open=page.getByRole('link',{name:'Help Me Choose a Starting Point'});
  await expect(open).toBeVisible();
  await open.click();
  await expect(page).toHaveURL(/\/gravity-assist$/);
  await page.locator('[data-route="shift"]').click();
  const route=page.locator('#assist-route a[href="/gravity-shift-lab"]');
  await expect(route).toBeVisible();
  await route.click();
  await expect(page).toHaveURL(/\/gravity-shift-lab$/);
  await page.locator('#lab-week').fill('2026-11-08');
  await page.locator('#lab-save').evaluate(el=>el.click());
  await expect(page.locator('#lab-status')).toContainText('Week saved on this device');
  await page.reload();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gravityShiftLabSchedulesV3')||'{}'));
  expect(saved['2026-11-08']).toBeTruthy();
  const downloadEvent=page.waitForEvent('download');
  await page.locator('#lab-backup').click();
  const backup=await downloadEvent;
  expect(backup.suggestedFilename()).toMatch(/\.json$/);
  expect(fs.readFileSync(await backup.path(),'utf8')).toContain('2026-11-08');
  // The dedicated visible return link is outside the workspace's hidden mobile/overlay sections.
  await page.locator('#gravity-assist-return a[href="/gravity-assist"]').click();
  await expect(page).toHaveURL(/\/gravity-assist$/);
  await expect(page.locator('#assist-task-grid [data-route="shift"]')).toBeVisible();
});

test('Start Here offers a tool-first path without removing approved free downloads',async({page})=>{
  await page.goto('/start-here');
  const hero=page.locator('.page-hero');
  const actions=hero.locator('.hero-actions a');
  await expect(actions).toHaveCount(1);
  const downloads=page.locator('#setup-downloads a');
  await expect(downloads).toHaveCount(2);
  await expect(actions.first()).toHaveAttribute('href','/gravity-assist');
  await expect(downloads.nth(0)).toHaveAttribute('href',/Gravity_Start_Here_v2\.6_2026-10-10\.pdf$/);
  await expect(downloads.nth(1)).toHaveAttribute('href',/GRAVITY_CUSTOMER_INSTALLATION_PACKAGE_v1\.5_2026-09-17\.zip$/);
  await expect(downloads.nth(0)).toHaveAttribute('download');
  await expect(downloads.nth(1)).toHaveAttribute('download');
  await expect(page.getByRole('link',{name:'Download PDF'}).first()).toHaveAttribute('href',/Gravity_System_Overview_v1\.8_2026-10-10\.pdf$/);
  await expect(hero).toContainText('You do not need to download a program');
});
