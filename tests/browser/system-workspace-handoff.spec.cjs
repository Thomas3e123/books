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

test('GRV-FM repair assignment sends selected case details and syncs receiver status',async({page})=>{
  await page.goto('/facilities-house-pilot.html');
  await page.getByRole('button',{name:'Report a problem'}).click();
  const intake=page.locator('#intake-form');
  await intake.locator('[name="location"]').fill('Fictional QA kitchen');
  await intake.locator('[name="asset"]').fill('Fictional QA walk-in unit 77');
  await intake.locator('[name="reportedBy"]').fill('Fictional QA reporter');
  await intake.locator('[name="reportedAt"]').fill('2026-12-02T10:00');
  await intake.locator('[name="serviceImpact"]').selectOption({label:'Limited service impact'});
  await intake.locator('[name="symptom"]').fill('Fictional test only; no real defect.');
  await intake.locator('[name="immediateControl"]').fill('None; test only.');
  await intake.locator('[name="requestedAction"]').fill('Verify the system handoff flow only.');
  await intake.getByRole('button',{name:'Save intake and show next step'}).click();

  const assignment=page.locator('#assignment-form');
  await assignment.locator('[name="owner"]').fill('Fictional QA owner');
  await assignment.locator('[name="dueDate"]').fill('2026-12-04');
  await assignment.locator('[name="priority"]').fill('Test only');
  await assignment.locator('[name="approvalDecision"]').selectOption({label:'Not required'});
  await assignment.locator('[name="authorizedWork"]').fill('No work authorized; verify handoff flow only.');
  await assignment.locator('[name="handoffFS"]').check();
  await assignment.locator('[name="handoffOwner"]').fill('Fictional QA receiving owner');
  await assignment.locator('[name="handoffStatus"]').selectOption({label:'Sent — awaiting confirmation'});
  await assignment.getByRole('button',{name:'Save assignment'}).click();

  const queue=await page.evaluate(()=>JSON.parse(localStorage.getItem('gravity_workspace_handoff_queue_v1')||'[]'));
  expect(queue).toHaveLength(1);
  expect(queue[0].sourceSystem).toBe('GRV-FM');
  expect(queue[0].targetSystem).toBe('GRV-FS');
  expect(queue[0].status).toBe('pending');
  expect(queue[0].summary).toContain('Fictional QA walk-in unit 77');
  expect(queue[0].dueDate).toBe('2026-12-04');

  await page.goto('/system-workspaces/grv-fs/index.html');
  const incoming=page.locator('#gravity-handoff-center .gh-card').filter({hasText:'Fictional QA walk-in unit 77'});
  await expect(incoming).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await incoming.getByRole('button',{name:'Accept for follow-up'}).click();

  await page.goto('/facilities-house-pilot.html');
  const caseCard=page.locator('#case-list .case-card').filter({hasText:'Fictional QA walk-in unit 77'});
  await caseCard.getByRole('button',{name:'Open case'}).click();
  await expect(page.locator('#assignment-form [name="handoffStatus"]')).toHaveValue('Confirmed');
  await expect(page.locator('#answer-card')).toContainText('Confirmed');
});

test('GRV-F weekly food-cost result handoff prefills a separate GRV-P snapshot',async({page})=>{
  await page.goto('/system-workspaces/grv-f/index.html');
  await page.locator('#costForm [name="period"]').fill('2026-12-01');
  await page.locator('#costForm [name="beginning"]').fill('2000');
  await page.locator('#costForm [name="purchases"]').fill('8000');
  await page.locator('#costForm [name="ending"]').fill('2000');
  await page.locator('#costForm [name="adjustments"]').fill('0');
  await page.locator('#costForm [name="sales"]').fill('25000');
  await page.locator('#costForm [name="target"]').fill('30');
  await page.locator('#costForm [name="source"]').fill('Fictional POS and invoice review');
  await page.getByRole('button',{name:'Calculate and save week'}).click();
  await page.getByRole('button',{name:'Send week ending 2026-12-01 food-cost result to GRV-P'}).click();

  const queue=await page.evaluate(()=>JSON.parse(localStorage.getItem('gravity_workspace_handoff_queue_v1')||'[]'));
  expect(queue).toHaveLength(1);
  expect(queue[0].sourceSystem).toBe('GRV-F');
  expect(queue[0].targetSystem).toBe('GRV-P');
  expect(queue[0].status).toBe('pending');
  expect(queue[0].foodCost.foodCostPct).toBe(32);

  await page.goto('/system-workspaces/grv-p/index.html');
  const card=page.locator('#gravity-handoff-center .gh-card').filter({hasText:'Food cost for week ending 2026-12-01'});
  await expect(card.getByRole('button',{name:'Prefill performance snapshot'})).toBeVisible();
  await card.getByRole('button',{name:'Prefill performance snapshot'}).click();
  const snapshot=page.locator('form[data-module="snapshot"]');
  await expect(snapshot.locator('[name="period"]')).toHaveValue('2026-12-01');
  await expect(snapshot.locator('[name="netSales"]')).toHaveValue('25000');
  await expect(snapshot.locator('[name="foodCostPct"]')).toHaveValue('32.00');
  await expect(snapshot.locator('[name="basis"]')).toHaveValue('');
  await expect(snapshot.locator('[name="notes"]')).toHaveValue(/Confirm that the date/);
  const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('gravity_workspace_grv-p_v1')||'{"records":{}}').records.snapshot||[]);
  expect(records).toHaveLength(0);
  const updated=await page.evaluate(()=>JSON.parse(localStorage.getItem('gravity_workspace_handoff_queue_v1')||'[]'));
  expect(updated[0].status).toBe('accepted');
});
