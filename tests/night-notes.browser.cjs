// Isolated fictional-data browser acceptance. Run: node tests/night-notes.browser.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.js':'application/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=path.join(root,pathname==='/SWINGS/'?'index.html':pathname.replace('/SWINGS/',''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',mime[path.extname(file)]||'text/plain');res.setHeader('Cache-Control','no-store');res.end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/SWINGS/';
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},permissions:['clipboard-read','clipboard-write'],acceptDownloads:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  page.on('dialog',d=>d.type()==='prompt'?d.accept('0004'):d.accept());
  const action=a=>page.locator('[data-action="'+a+'"]');
  await page.goto(url);await page.locator('#offline-status[data-state="ready"]').waitFor();
  await action('tab:Design').click();
  for(const t of ['0001','0002','0003']){await page.locator('#roster-new').fill(t);await action('rosteradd').click()}
  await page.locator('#night-wording').selectOption('DNT');
  await action('tab:Shift').click();await page.locator('[data-field=asset]').selectOption('0002');
  await page.locator('[data-field=condition]').selectOption('1');await page.locator('[data-field=inspection]').selectOption('TH');
  await page.locator('[data-field=reading]').fill('2618');await action('inspectionconfirm').click();
  await page.locator('.asset-selector-head .asset-add').click();await page.locator('[data-field=asset]').selectOption({label:'+ Temporary tail…'});
  await page.locator('[data-field=notes]').fill('Fictional temporary aircraft note');
  await action('tab:Summary').click();await action('nightconfirm').click();
  assert.match(await page.locator('.night-paper').innerText(),/0001 — DNT/);
  assert.match(await page.locator('.night-paper').innerText(),/0002 — C-1, TH C\/W, 26\/18/);
  assert.match(await page.locator('.night-paper').innerText(),/0004 — Fictional temporary aircraft note/);
  await page.locator('#night-remarks').fill('Fictional overall remarks');
  await action('nightcopy').click();await page.locator('#night-notice').filter({hasText:'Copied.'}).waitFor();
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/Fictional overall remarks/);
  const download=page.waitForEvent('download');await action('nighttxt').click();const txt=await download;assert.match(txt.suggestedFilename(),/^EXPO-night-notes-\d{8}\.txt$/);
  assert.match(fs.readFileSync(await txt.path(),'utf8'),/0001 — DNT/);
  await page.emulateMedia({media:'print'});assert.equal(await action('nightcopy').isVisible(),false);assert.equal(await page.locator('.night-paper').isVisible(),true);assert.ok((await page.pdf({preferCSSPageSize:true})).length>1000);await page.emulateMedia({media:'screen'});
  await page.setViewportSize({width:1024,height:768});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await context.setOffline(true);await page.reload();await action('tab:Summary').click();assert.match(await page.locator('.night-paper').innerText(),/Fictional overall remarks/);
  await action('reset').click();await action('tab:Design').click();assert.equal(await page.locator('.roster-row').count(),3);assert.equal(await page.locator('#night-wording').inputValue(),'DNT');await action('tab:Summary').click();assert.doesNotMatch(await page.locator('.night-paper').innerText(),/Fictional overall remarks|0004/);assert.deepEqual(errors,[]);
  console.log('PASS roster, selectors, report, clipboard, TXT, print, layout, offline reload and Clear Shift');
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
