const {test,expect}=require('@playwright/test');

test('AI prompt directory advertises the same count as the shipped data index',async({page})=>{
  const response=await page.request.get('/assets/data/restaurant-ai-prompts-400.json');
  expect(response.ok()).toBe(true);
  const prompts=await response.json();
  expect(Array.isArray(prompts)).toBe(true);
  expect(prompts).toHaveLength(400);
  const ids=new Set(prompts.map(p=>p.id));
  expect(ids.size).toBe(400);
  await page.goto('/restaurant-ai-prompt-search');
  await expect(page.locator('.ai-prompt-count strong')).toHaveText('400');
  await expect(page).toHaveTitle(/400 Restaurant AI Prompts/);
  await expect(page.locator('main')).toContainText('Search all 400');
});

test('AI prompt search loads the current 400-prompt JSON, not obsolete indices',async({page})=>{
  const hits=[];
  await page.route('**/assets/data/restaurant-ai-prompts-*.json',route=>{
    hits.push(route.request().url());
    return route.continue();
  });
  await page.goto('/restaurant-ai-prompt-search');
  await expect.poll(()=>hits.length).toBeGreaterThan(0);
  expect(hits.every(url=>url.includes('restaurant-ai-prompts-400.json'))).toBe(true);
});

test('Standalone Gravity Guide no longer reports the obsolete 250-prompt edition',async({page})=>{
  const response=await page.request.get('/gravity-guide.js');
  expect(response.ok()).toBe(true);
  const js=await response.text();
  expect(js).toContain('400 prompts');
  expect(js).toContain('Search 400 Prompts');
  expect(js).not.toContain('250 prompts');
  expect(js).not.toContain('Search 250 Prompts');
});
