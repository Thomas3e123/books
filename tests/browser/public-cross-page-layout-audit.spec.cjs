const {test,expect}=require('@playwright/test');

// Read-only coverage of principal public website routes. Small-site changes
// often pass Home alone while a different page's content causes clipping.
// These assert layout geometry / actual hit testing, not screenshot guesses.
const publicRoutes=[
  '/','/start-here','/operating-systems','/gravity-assist','/gravity-aware',
  '/gravity-report','/gravity-report-guests','/gravity-handbook-creator',
  '/windows-programs','/pilot-room','/knowledge-center','/help-center',
  '/pricing','/register','/books','/contact','/gravity-cloud-vault','/privacy'
];
const mobileWidths=[320,390];
for(const width of mobileWidths){
  for(const route of publicRoutes){
    test('no horizontal clipping at '+width+'px: '+route,async({page})=>{
      await page.setViewportSize({width,height:844});
      const response=await page.goto(route,{waitUntil:'domcontentloaded'});
      expect(response?.status(),route+' failed to load').toBe(200);
      await expect(page.locator('body')).toBeVisible();
      // Give any dynamic header labels and card copy a chance to render.
      await page.waitForTimeout(75);
      const report=await page.evaluate(()=>{
        const root=document.documentElement, body=document.body;
        const width=window.innerWidth, actual=Math.max(root.scrollWidth,body.scrollWidth);
        const offenders=[...document.querySelectorAll('body *')]
          .filter(e=>{
            const style=getComputedStyle(e);
            if(style.display==='none'||style.visibility==='hidden'||style.position==='fixed')return false;
            const r=e.getBoundingClientRect();
            return r.width>0&&(r.right>width+2||r.left<-2);
          }).slice(0,10).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,70),id:e.id}));
        return {width,actual,offenders};
      });
      expect(report.actual,route+' width '+width+' overflow '+JSON.stringify(report.offenders)).toBeLessThanOrEqual(width+2);
    });
  }
}
for(const width of [1024,1366,1600]){
 test('all main public menus remain usable at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:900});
  for(const route of ['/','/gravity-assist','/help-center','/pilot-room','/gravity-report-guests']){
    const response=await page.goto(route,{waitUntil:'domcontentloaded'});
    expect(response?.status(),route).toBe(200);
    const header=page.locator('header.site-header');
    await expect(header).toBeVisible();
    const nav=header.locator('#site-nav');
    const toggle=header.locator('[data-menu-toggle]');
    const search=header.locator('#gravity-site-search > button');
    await expect(search).toBeVisible();
    if(width<=1400){
      await expect(toggle).toBeVisible();
      await toggle.click();
      await expect(nav).toBeVisible();
    }else{
      await expect(nav).toBeVisible();
    }
    const useful=nav.locator('a[href="/start-here"]');
    await expect(useful).toBeVisible();
    await useful.scrollIntoViewIfNeeded();
    const result=await useful.evaluate(el=>{
      const r=el.getBoundingClientRect();
      const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return {correct:top?.closest('a[href]')===el,left:r.left,right:r.right,width:innerWidth};
    });
    expect(result.correct,route+' '+width+' start-here link obstructed').toBe(true);
    expect(result.left).toBeGreaterThanOrEqual(-1);
    expect(result.right).toBeLessThanOrEqual(width+1);
    if(width<=1400){
      await page.keyboard.press('Escape');
      await expect(nav).toBeHidden();
    }
    await search.click();
    await expect(page.locator('#gravity-site-search-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#gravity-site-search-panel')).toBeHidden();
  }
 });
}
