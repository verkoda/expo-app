// Synthetic Chromium browser regression. Run: node tests/phone-rail.browser.cjs
// Requires Playwright and Chromium (CHROMIUM_PATH can override /usr/bin/chromium).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'application/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.join(root,pathname==='/SWINGS/'?'index.html':pathname.replace('/SWINGS/',''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',mime[path.extname(file)]||'text/plain');res.setHeader('Cache-Control','no-store');res.end(fs.readFileSync(file));
});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/SWINGS/';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const context=await browser.newContext({viewport:{width:440,height:900},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url);await page.locator('.asset-select').first().waitFor();
 await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('swings-v2'))||fresh();d.slots=Array.from({length:5},(_,i)=>({asset:String(9001+i),owner:'Example '+(i+1),done:i===1,...(i===2?{expoSpare:'1'}:{})}));localStorage.setItem('swings-v2',JSON.stringify(d));});
 await page.reload();await page.locator('.asset-select').nth(4).waitFor();
 const rail=page.locator('.sidebar'),cards=page.locator('.asset-select'),selector=page.locator('.asset-selector');
 for(const width of [320,375,390,440,650]){
  await page.setViewportSize({width,height:900});await pause(70);
  const dims=await rail.evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,rows:[...el.querySelectorAll('.asset-row')].map(row=>({l:row.getBoundingClientRect().left,r:row.getBoundingClientRect().right})),left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}));
  assert.ok(dims.scroll<=dims.client+1,JSON.stringify({width,dims}));
  assert.equal(dims.rows.length,5);assert.ok(dims.rows[4].r<=dims.right+1);assert.equal(await page.locator('.asset-grip').first().isVisible(),false);
 }
 console.log('PASS five cards fit at 320, 375, 390, 440, 650 px');
 await page.setViewportSize({width:440,height:900});
 assert.equal(await page.locator('.asset-select.complete').count(),1);assert.equal(await page.locator('.spare-badge').count(),1);
 await cards.nth(2).tap();assert.equal(await page.locator('.asset-select.on .asset-name').textContent(),'9003');assert.equal(await page.locator('.record-tail').textContent(),'9003');
 await page.evaluate(()=>window.scrollTo(0,600));await pause(150);
 const navBox=await page.locator('#nav').boundingBox(),sticky=await selector.boundingBox();assert.ok(Math.abs(navBox.y+navBox.height-sticky.y)<2,JSON.stringify({navBox,sticky}));
 await cards.nth(1).tap();assert.equal(await page.locator('.record-tail').textContent(),'9002');assert.ok((await page.evaluate(()=>scrollY))>100);
 assert.ok(Math.abs((await page.locator('#nav').boundingBox()).height-(await selector.boundingBox()).y)<2);
 console.log('PASS sticky selector and tap switching while scrolled; completed/spare states');
 await page.evaluate(()=>window.scrollTo(0,0));await page.locator('.asset-selector-head .asset-add').tap();assert.equal(await cards.count(),6);
 assert.ok(await rail.evaluate(el=>el.scrollWidth>el.clientWidth));
 await page.locator('[data-field="asset"]').fill('9006');assert.equal(await page.locator('.record-tail').textContent(),'9006');
 await page.locator('[data-field="owner"]').fill('Example Six');assert.equal(await page.locator('.asset-select.on .asset-person').textContent(),'Example Six');
 await page.locator('[data-field="owner"]').blur();
 const cdp=await context.newCDPSession(page);
 async function touch(type,x,y){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})}
 async function center(i){const b=await cards.nth(i).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}}
 await rail.evaluate(e=>e.scrollLeft=0);await pause(60);
 const p0=await center(0),p3=await center(3);
 await touch('touchStart',p0.x,p0.y);await pause(430);
 assert.equal(await page.locator('.asset-row.dragging').count(),1);
 for(let f=0.2;f<=1.01;f+=0.2){await touch('touchMove',p0.x+(p3.x-p0.x)*f,p0.y);await pause(30)}
 await touch('touchEnd',p3.x,p3.y);await pause(100);
 const order=await cards.locator('.asset-name').allTextContents();assert.notEqual(order[0],'9001',order.join(','));assert.ok(order.indexOf('9001')>=2,order.join(','));
 assert.equal(await page.locator('.asset-select.on .asset-name').textContent(),'9006');
 console.log('PASS native touch hold/drag reorders and preserves selected aircraft');
 await rail.evaluate(e=>e.scrollLeft=0);await pause(60);
 const p1=await center(1);await touch('touchStart',p1.x,p1.y);await pause(430);await touch('touchEnd',p1.x,p1.y);await pause(60);
 assert.equal(await page.locator('.asset-menu').isVisible(),true);assert.equal(await page.locator('.asset-menu .delete-asset').isVisible(),true);
 await page.locator('[data-action="assetcancel"]').tap();
 await rail.evaluate(e=>e.scrollLeft=0);const p4=await center(4);await touch('touchStart',p4.x,p4.y);
 for(let f=.2;f<=1.01;f+=.2){await touch('touchMove',p4.x-240*f,p4.y);await pause(20)}
 await touch('touchEnd',p4.x-240,p4.y);await pause(250);assert.ok((await rail.evaluate(e=>e.scrollLeft))>10);
 assert.deepEqual(await cards.locator('.asset-name').allTextContents(),order);
 console.log('PASS stationary hold opens options, quick swipe scrolls without reordering');
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');await page.locator('#theme-toggle').click();
 await page.setViewportSize({width:1024,height:768});await pause(100);
 assert.equal(await page.locator('.asset-grip').first().isVisible(),true);assert.equal(await page.locator('.asset-selector-head').isVisible(),false);assert.equal(await page.locator('.record-index').isVisible(),true);
 const layout=await page.locator('.split').evaluate(el=>getComputedStyle(el).gridTemplateColumns);assert.ok(layout.includes(' '));
 assert.equal(await page.locator('.split>.panel').evaluate(el=>getComputedStyle(el).overflowY),'auto');
 console.log('PASS light/dark and tablet landscape legacy rail, heading and scrolling');
 await page.setViewportSize({width:440,height:900});await page.reload();await page.locator('#offline-status[data-state="ready"]').waitFor({timeout:15000});
 assert.deepEqual(await cards.locator('.asset-name').allTextContents(),order);
 await context.setOffline(true);await page.close();const offline=await context.newPage();await offline.goto(url);await offline.locator('#offline-status[data-state="ready"]').waitFor({timeout:10000});
 assert.deepEqual(await offline.locator('.asset-name').allTextContents(),order);
 assert.equal(await offline.locator('.record-tail').textContent(),order[0]);
 console.log('PASS reload persistence and offline cold launch with fictional records');
 assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
