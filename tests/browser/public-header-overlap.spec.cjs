const {test,expect}=require('@playwright/test');

// Regression: the 1180px fixed header container cannot accommodate the
// Gravity brand, search button and all ten desktop links on the same row.
// Check actual element rectangles, not just CSS class names or screenshots.
test('desktop public header never paints links beneath its brand or search',async({page})=>{
  for(const width of [1401,1440,1600,1920]){
    await page.setViewportSize({width,height:900});
    for(const path of ['/','/gravity-assist','/pilot-room']){
      const response=await page.goto(path);
      expect(response?.status(),path).toBe(200);
      const nav=page.locator('header.site-header #site-nav');
      const brand=page.locator('header.site-header .header-inner > .brand');
      const search=page.locator('header.site-header #gravity-site-search > button');
      await expect(nav).toBeVisible();
      await expect(search).toBeVisible();
      await expect(nav.locator('a[href]')).toHaveCount(10);
      const evidence=await page.evaluate(()=>{
        const header=document.querySelector('header.site-header');
        const nav=header.querySelector('#site-nav');
        const brand=header.querySelector('.header-inner > .brand');
        const search=header.querySelector('#gravity-site-search > button');
        const r=e=>e.getBoundingClientRect();
        const nr=r(nav),br=r(brand),sr=r(search);
        const links=[...nav.querySelectorAll('a[href]')];
        const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
        const badLinks=links.filter(link=>{
          const lr=r(link);
          if(overlap(lr,br)||overlap(lr,sr))return true;
          const x=lr.left+lr.width/2,y=lr.top+lr.height/2;
          return document.elementFromPoint(x,y)?.closest('a[href]')!==link;
        }).map(a=>a.textContent.trim());
        const linksOut=links.filter(a=>r(a).left<0||r(a).right>window.innerWidth+1);
        return {
          headerWidth:r(header).width,navTop:nr.top,brandBottom:br.bottom,
          searchBottom:sr.bottom,navOverflow:nav.scrollWidth-nav.clientWidth,
          badLinks,linksOut:linksOut.map(a=>a.textContent.trim()),
          visibleSearch:sr.width>0&&sr.height>0
        };
      });
      expect(evidence.badLinks,path+' width '+width+' — covered links').toEqual([]);
      expect(evidence.linksOut,path+' width '+width+' — links outside viewport').toEqual([]);
      expect(evidence.navTop,path+' width '+width+' — brand overlaps nav').toBeGreaterThanOrEqual(evidence.brandBottom-1);
      expect(evidence.navTop,path+' width '+width+' — Search Gravity overlaps nav').toBeGreaterThanOrEqual(evidence.searchBottom-1);
      expect(evidence.navOverflow,path+' width '+width+' — horizontal scroll').toBeLessThanOrEqual(1);
      expect(evidence.visibleSearch).toBe(true);
    }
  }
});

test('compact public navigation and site search remain separately usable',async({page})=>{
  await page.setViewportSize({width:1024,height:768});
  await page.goto('/gravity-assist');
  const toggle=page.locator('header.site-header [data-menu-toggle]');
  const nav=page.locator('header.site-header #site-nav');
  await expect(toggle).toBeVisible();
  await expect(nav).toBeHidden();
  await toggle.click();
  await expect(nav).toBeVisible();
  await expect(nav.locator('a[href]')).toHaveCount(10);
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  const search=page.locator('header.site-header #gravity-site-search > button');
  await search.click();
  await expect(page.locator('#gravity-site-search-panel')).toBeVisible();
  await page.locator('#gravity-site-search-input').fill('inventory');
  await expect(page.locator('#gravity-site-search-results a')).not.toHaveCount(0);
});

test('laptop-width navigation drops below header instead of covering its controls',async({page})=>{
  for(const width of [1181,1280,1366,1400]){
    await page.setViewportSize({width,height:768});
    const response=await page.goto('/start-here');
    expect(response?.status()).toBe(200);
    const header=page.locator('header.site-header');
    const nav=header.locator('#site-nav');
    const toggle=header.locator('[data-menu-toggle]');
    await expect(toggle).toBeVisible();
    await expect(nav).toBeHidden();
    await toggle.click();
    await expect(nav).toBeVisible();
    await expect(nav.locator('a[href]')).toHaveCount(10);
    const data=await page.evaluate(()=>{
      const h=document.querySelector('header.site-header');
      const nav=h.querySelector('#site-nav');
      const search=h.querySelector('#gravity-site-search > button');
      const toggle=h.querySelector('[data-menu-toggle]');
      const bounds=el=>el.getBoundingClientRect();
      const box=bounds(nav),head=bounds(h),searchBox=bounds(search),toggleBox=bounds(toggle);
      return {width:box.width,top:box.top,bottom:head.bottom,
        right:box.right,viewport:window.innerWidth,
        searchBottom:searchBox.bottom,toggleBottom:toggleBox.bottom};
    });
    expect(data.width,'menu should be a compact laptop dropdown at '+width).toBeLessThanOrEqual(352);
    expect(data.top,'menu should not cover search/button bar at '+width).toBeGreaterThanOrEqual(Math.max(data.bottom,data.searchBottom,data.toggleBottom)-1);
    expect(data.right,'menu should remain on-screen at '+width).toBeLessThanOrEqual(data.viewport+1);
    const link=nav.locator('a[href="/register"]');
    await link.scrollIntoViewIfNeeded();
    const hit=await link.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('a[href]')===el;
    });
    expect(hit,'Register link must be an unobstructed click target at '+width).toBe(true);
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    const search=header.locator('#gravity-site-search > button');
    await search.click();
    await expect(page.locator('#gravity-site-search-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#gravity-site-search-panel')).toBeHidden();
  }
});

test('homepage and catalog anchors never highlight three navigation buttons together',async({page})=>{
  await page.setViewportSize({width:1600,height:900});
  const cases=[
    ['/', '/','page'],
    ['/#problem-path','/#problem-path','location'],
    ['/#browse-catalog','/#browse-catalog','location'],
    ['/start-here','/start-here','page'],
    ['/gravity-assist','/gravity-assist','page']
  ];
  const links=page.locator('header.site-header #site-nav a[aria-current]');
  for(const [route,href,kind] of cases){
    await page.goto(route,{waitUntil:'domcontentloaded'});
    await expect(links,route+' must have exactly one active page or section').toHaveCount(1);
    await expect(links.first()).toHaveAttribute('href',href);
    await expect(links.first()).toHaveAttribute('aria-current',kind);
    await expect(page.locator('header.site-header #site-nav a.active')).toHaveCount(1);
  }
  await page.goto('/');
  await page.locator('header.site-header #site-nav a[href="/#problem-path"]').click();
  await expect(page).toHaveURL(/\/#problem-path$/);
  await expect(links).toHaveCount(1);
  await expect(links.first()).toHaveAttribute('href','/#problem-path');
  await page.locator('header.site-header #site-nav a[href="/#browse-catalog"]').click();
  await expect(page).toHaveURL(/\/#browse-catalog$/);
  await expect(links).toHaveCount(1);
  await expect(links.first()).toHaveAttribute('href','/#browse-catalog');
});
