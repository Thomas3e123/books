const {test,expect}=require('@playwright/test');

const REGISTERED_KEY='gravity_founding_year_download_access_v1';
async function setRegistered(page){
  await page.route('**/api/library/session*',route=>route.fulfill({status:200,json:{active:true}}));
}
async function stubReportCatalog(page,articles=[]){
  await page.route('**/gravity-report/articles.json*',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify({articles})
  }));
}

test('Public Reader explains how an existing user can sign in without registering again',async({page})=>{
  await page.route('**/api/library/session*',route=>route.fulfill({status:401,json:{active:false}}));
  await stubReportCatalog(page);
  await page.goto('/book-reader');
  const gate=page.locator('#reader-gate');
  await expect(gate).toBeVisible();
  await expect(gate).toContainText('do not register again');
  await expect(gate).not.toContainText('This test website');
  await expect(gate.locator('a[href="/register?return=reader#return-access"]')).toBeVisible();
});

test('Unregistered visitors cannot see the full-book catalog',async({page})=>{
  await page.route('**/api/library/session*',route=>route.fulfill({status:401,json:{active:false}}));
  await stubReportCatalog(page);
  await page.goto('/book-reader');
  await expect(page.locator('#reader-gate')).toBeVisible();
  await expect(page.locator('#reader-available-books')).toBeHidden();
  await expect(page.locator('#reader-book optgroup[label="Gravity Books"] option')).toHaveCount(0);
  await expect(page.locator('#reader-book-buttons button')).toHaveCount(0);
});

test('Registered visitors see 15 books and can open the readable text',async({page})=>{
  await setRegistered(page);
  await stubReportCatalog(page);
  await page.goto('/book-reader');
  await expect(page.locator('#reader-gate')).toBeHidden();
  await expect(page.locator('#reader-book optgroup[label="Gravity Books"] option')).toHaveCount(15);
  await expect(page.locator('#reader-book-buttons button')).toHaveCount(15);
  await page.locator('#reader-book').selectOption('quiet-gravity');
  await expect(page.locator('#reader-book-title')).toHaveText('Quiet Gravity');
  await expect.poll(async()=>{
    const t=await page.locator('#reader-text').textContent();
    return (t||'').trim().length;
  }).toBeGreaterThan(50);
  await expect(page.locator('#reader-saved')).toContainText('Last place saved on this browser');
});

test('Registered book selection survives an unavailable catalog request using embedded fallback',async({page})=>{
  await setRegistered(page);
  await stubReportCatalog(page);
  await page.route('**/assets/reader/catalog.json*',route=>route.abort('failed'));
  await page.goto('/book-reader');
  await expect(page.locator('#reader-book optgroup[label="Gravity Books"] option')).toHaveCount(15);
  await expect(page.locator('#reader-book option[value="systems-of-service"]')).toHaveText('Systems of Service');
});

test('Public report articles remain selectable without unlocking books',async({page})=>{
  await page.route('**/api/library/session*',route=>route.fulfill({status:401,json:{active:false}}));
  await stubReportCatalog(page,[{
    slug:'example-public-edition',issue:1,title:'Example Public Report Edition',released:true
  }]);
  await page.goto('/book-reader');
  await expect(page.locator('#reader-gate')).toBeVisible();
  await expect(page.locator('#reader-book optgroup[label="Gravity Books"] option')).toHaveCount(0);
  await expect(page.locator('#reader-book option[value="gravity-report-example-public-edition"]')).toHaveText('Issue 01 · Example Public Report Edition');
});

test('Expired local marker cannot unlock books; public Report articles remain accessible',async({page})=>{
 await page.addInitScript(key=>localStorage.setItem(key,'registered'),REGISTERED_KEY);
 await page.route('**/api/library/session*',route=>route.fulfill({status:401,json:{active:false}}));
 await stubReportCatalog(page,[{slug:'public',issue:1,title:'Public Article',released:true}]);
 await page.goto('/book-reader');
 await expect(page.locator('#reader-available-books')).toBeHidden();
 await expect(page.locator('#reader-book option[value="gravity-report-public"]')).toHaveCount(1);
 expect(await page.evaluate(key=>localStorage.getItem(key),REGISTERED_KEY)).toBeNull();
});
test('A session outage retains the existing membership hint and offers a retry',async({page})=>{
 await page.addInitScript(key=>localStorage.setItem(key,'registered'),REGISTERED_KEY);
 await page.route('**/api/library/session*',route=>route.fulfill({status:503,json:{error:'Unavailable'}}));
 await stubReportCatalog(page,[{slug:'public',issue:1,title:'Public Article',released:true}]);
 await page.goto('/book-reader');
 await expect(page.locator('#reader-access-retry')).toBeVisible();
 await expect(page.locator('#reader-available-books')).toBeHidden();
 await expect(page.locator('#reader-book option[value="gravity-report-public"]')).toHaveCount(1);
 expect(await page.evaluate(key=>localStorage.getItem(key),REGISTERED_KEY)).toBe('registered');
});
