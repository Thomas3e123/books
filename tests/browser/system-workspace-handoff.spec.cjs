const {test,expect}=require('@playwright/test');

test('GRV-SF weekly forecast handoff reaches GRV-C and prefills without saving a labor record',async({page})=>{
  await page.goto('/system-workspaces/grv-sf/index.html');
  await expect(page.locator('#gravity-handoff-center')).toBeVisible();
  const form=page.locator('form[data-module="handoff"]');
  await form.locator('[name="date"]').fill('2026-12-02');
  await form.locator('[name="forecastRef"]').fill('Browser verification forecast');
  await form.locator('[name="recipient"]').fill('GRV-C labor owner');
  await form.locator('[name="version"]').fill('verification-v1');
  await form.locator('[name="targetWorkspace"]').selectOption('GRV-C');
  await form.locator('[name="weekStarting"]').fill('2026-12-07');
  await form.locator('[name="forecastSales"]').fill('25000');
  await form.locator('[name="salesBasis"]').fill('Net sales');
  await form.locator('[name="forecastSource"]').fill('POS weekly report, verified 2026-12-02');
  await form.locator('[name="received"]').selectOption('Pending');
  await form.getByRole('button',{name:'Save handoff'}).click();

  const queue=await page.evaluate(()=>JSON.parse(localStorage.getItem('gravity_workspace_handoff_queue_v1')||'[]'));
  expect(queue).toHaveLength(1);
  expect(queue[0].targetSystem).toBe('GRV-C');
  expect(queue[0].status).toBe('pending');
  expect(queue[0].forecast.sales).toBe(25000);

  await page.goto('/system-workspaces/grv-c/index.html');
  await expect(page.locator('#gravity-handoff-center')).toBeVisible();
  const card=page.locator('#gravity-handoff-center .gh-card').filter({hasText:'Browser verification forecast'});
  await expect(card.getByRole('button',{name:'Use in labor budget'})).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await card.getByRole('button',{name:'Use in labor budget'}).click();
  await expect(page.locator('form[data-module="laborBudget"] [name="weekStarting"]')).toHaveValue('2026-12-07');
  await expect(page.locator('form[data-module="laborBudget"] [name="forecastSales"]')).toHaveValue('25000');
  await expect(page.locator('form[data-module="laborBudget"] [name="forecastSource"]')).toHaveValue(/GRV-SF/);
  await expect(page.getByText('0 budget reviews',{exact:true})).toBeVisible();
});
