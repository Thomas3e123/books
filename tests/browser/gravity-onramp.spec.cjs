const {test,expect}=require('@playwright/test');

test('Homepage and first visit guide open the Leak Finder before the full system',async({page})=>{
  const flow='/gravity-aware?tool=food#gravity-quick-tools';
  const welcomeLink=page.locator('[data-welcome-path="food-cost"]');
  await page.goto('/');
  await page.getByRole('link',{name:'New here? See how Gravity works'}).click();
  await expect(welcomeLink).toHaveAttribute('href',flow);
  await welcomeLink.click();
  await expect(page.locator('#gravity-quick-title')).toHaveText('Food-Cost Leak Finder');
  await page.goto('/');
  await page.getByRole('link',{name:'Choose your problem',exact:true}).click();
  await expect(page).toHaveURL(/#problem-path$/);
  const foodCost=page.locator('#problem-path').getByRole('link',{name:'Start the Food-Cost Leak Finder'});
  await expect(foodCost).toHaveAttribute('href',flow);
  await foodCost.click();
  await expect(page.locator('#gravity-quick-title')).toHaveText('Food-Cost Leak Finder');
  const selects=page.locator('#gravity-quick-form select');
  expect(await selects.count()).toBeGreaterThan(0);
  for(const option of ['0','2']){
    for(const select of await selects.all())await select.selectOption(option);
    await page.getByRole('button',{name:'Generate next steps'}).click();
    await expect(page.getByRole('link',{name:'Open the full Food Cost & Inventory system'})).toHaveAttribute('href','/operating-systems#food-cost-inventory');
  }
});

test('Visitors unsure where to start can open the systems check below the four homepage choices',async({page})=>{
  await page.goto('/');
  const choices=page.locator('#problem-path');
  await expect(choices.locator('.home-problem-card')).toHaveCount(4);
  const shortcut=choices.getByRole('link',{name:'Take the five-question check'});
  await expect(shortcut).toBeVisible();
  await expect(shortcut).toHaveAttribute('href','/gravity-aware?tool=systems#gravity-quick-tools');
  await shortcut.click();
  await expect(page.locator('#gravity-quick-title')).toHaveText('Five-question system check');
  await expect(page.locator('#gravity-quick-form select')).toHaveCount(5);
});

test('Five-question audit requires all answers, without pretending incomplete evidence is a diagnosis',async({page})=>{
  await page.goto('/gravity-aware?tool=systems#gravity-quick-tools');
  await page.getByRole('button',{name:'Generate next steps'}).click();
  await expect(page.locator('#gravity-quick-result')).toContainText('Answer each question before continuing.');
  await expect(page.locator('#gravity-quick-result')).not.toContainText('Priority:');
});

test('Five-question audit explains when all controls are unknown and avoids ranking them as proven weaknesses',async({page})=>{
  await page.goto('/gravity-aware?tool=systems#gravity-quick-tools');
  const selects=page.locator('#gravity-quick-form select');
  await expect(selects).toHaveCount(5);
  for(let i=0;i<5;i++)await selects.nth(i).selectOption('2');
  await page.getByRole('button',{name:'Generate next steps'}).click();
  await expect(page.locator('#gravity-quick-result')).toContainText('Evidence is insufficient');
  await expect(page.locator('#gravity-quick-result')).toContainText('No weakest system can be established');
  await page.getByRole('link',{name:'Continue to the 20-question owner check'}).click();
  await expect(page).toHaveURL(/#awareness-check$/);
});

test('A single concern produces the relevant control and clear evidence-first guidance',async({page})=>{
  await page.goto('/gravity-aware?tool=systems#gravity-quick-tools');
  const selects=page.locator('#gravity-quick-form select');
  for(let i=0;i<5;i++)await selects.nth(i).selectOption(i===2?'1':'0');
  await page.getByRole('button',{name:'Generate next steps'}).click();
  await expect(page.locator('#gravity-quick-result')).toContainText('Priority: Food cost');
  await expect(page.locator('#gravity-quick-result')).toContainText('prove the cause');
  await expect(page.locator('#gravity-quick-result a')).toHaveAttribute('href','/operating-systems#food-cost-inventory');
});

test('The native 30-day plan presents a provisional plan rather than a verified solution',async({page})=>{
  await page.goto('/gravity-aware?tool=plan#gravity-quick-tools');
  await expect(page.locator('#gravity-quick-title')).toHaveText('30-Day Install Plan');
  await expect(page.locator('#gravity-quick-form fieldset')).toHaveCount(1);
  await page.locator('#gravity-quick-form select').selectOption({label:'SOP standards'});
  await page.getByRole('button',{name:'Generate next steps'}).click();
  await expect(page.locator('#gravity-quick-result')).toContainText('not yet validated');
  await expect(page.locator('#gravity-quick-result')).toContainText('measurable proof');
  await expect(page.locator('#gravity-quick-result a')).toHaveAttribute('href','/gravity-sop-foundry');
});

test('The first visit shows the homepage and visitors can open the guide on demand',async({page})=>{
  await page.goto('/');
  const welcome=page.locator('#gravity-first-visit');
  await expect(welcome).toBeHidden();
  await page.getByRole('link',{name:'New here? See how Gravity works'}).click();
  await expect(welcome.locator('h2')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(welcome.locator('[data-welcome-path="registration"]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(welcome.getByRole('button',{name:'Close guide'})).toBeFocused();
  await welcome.getByRole('link',{name:/broader check/i}).click();
  await expect(page.locator('#gravity-quick-form select')).toHaveCount(5);
  await expect(page.getByRole('combobox',{name:'Do managers complete and review shift handoffs?'})).toBeVisible();
  await page.goto('/');
  await expect(welcome).toBeHidden();
  await page.goto('/?welcome=1');
  await page.keyboard.press('Escape');
  await expect(page.locator('main h1')).toBeFocused();
});
