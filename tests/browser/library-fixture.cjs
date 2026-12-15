// The local static server does not run the production library function.
async function acceptLibraryRegistration(page) {
  await page.route('**/api/library/register', async route => {
    const req=route.request();
    const body=req.postDataJSON();
    const valid=req.method()==='POST' && body.email.endsWith('@example.invalid') &&
      body.first_name && body.role && body.primary_need &&
      body.founding_year_feedback_expectation==='understood' && !body['bot-field'];
    await route.fulfill({status:valid?200:400,json:{ok:Boolean(valid)}});
  });
}
module.exports={acceptLibraryRegistration};
