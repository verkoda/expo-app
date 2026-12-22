// Local, synthetic regression tests for EXPO v0.29.
// Run: node --test tests/asset-refinements.test.cjs
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const js=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
function extract(start,end){const a=js.indexOf(start),b=js.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return js.slice(a,b)}
const helpers=[
 extract('function isSpare','const mxTaskOptions'),
 extract('function validBackup','function backupNotice'),
 extract('function assetLabel','function render(){'),
 extract('function moveAssetTo','function commitAssetDrag'),
 extract('function updateAssetDrop','function assetDragFrame')
].join('\n');
const json=x=>JSON.parse(JSON.stringify(x));
function fixture(){return {schemaVersion:8,fields:[{id:'asset',label:'Asset',type:'text'},{id:'owner',label:'Assigned personnel',type:'text'}],slots:[{asset:'DEMO A',owner:'Example A',done:false},{asset:'DEMO B',owner:'Example B',done:true},{asset:'DEMO C',owner:'Example C',done:false}],tasks:[],loxJobs:[],fuelJobs:[],history:[{date:'2026-01-01',text:'Fictional archive'}],ink:[],scratchNotes:[]}}
function context(data=fixture()){
 const c=vm.createContext({data,active:1,mxGroups:[],assetRailHorizontal:{matches:false},window:{innerWidth:1000,innerHeight:800},nav:{getBoundingClientRect:()=>({bottom:100})},esc:x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))});
 vm.runInContext(helpers,c);return c;
}
test('scripts parse and manifest identity remains relative',()=>{
 new vm.Script(js);new vm.Script(sw);
 const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../manifest.json')));
 assert.equal(manifest.id,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');
 assert.match(html,/V0\.29 · FOR REFERENCE USE ONLY/);assert.match(sw,/RELEASE='0\.29',CACHE='swings-demo-v029-night-notes'/);
});
test('move from first to last keeps selected object and field/history references',()=>{
 const c=context(),slots=c.data.slots,selected=slots[1],fields=c.data.fields,history=c.data.history;
 assert.deepEqual(json(c.moveAssetTo(slots,0,2,1)),{selected:0,moved:true});
 assert.deepEqual(slots.map(x=>x.asset),['DEMO B','DEMO C','DEMO A']);assert.equal(slots[0],selected);
 assert.equal(c.data.fields,fields);assert.equal(c.data.history,history);assert.equal(selected.owner,'Example B');assert.equal(selected.done,true);
});
test('moving selected asset upward keeps its identity and designation',()=>{
 const c=context(),selected=c.data.slots[2];selected.expoSpare='1';
 assert.deepEqual(json(c.moveAssetTo(c.data.slots,2,0,2)),{selected:0,moved:true});assert.equal(c.data.slots[0],selected);assert.equal(selected.expoSpare,'1');
});
test('out of bounds and same-position drops are no-ops',()=>{
 const c=context(),before=json(c.data);for(const [from,to] of [[0,0],[0,-1],[2,3],[1.5,2],[-1,2]])assert.equal(c.moveAssetTo(c.data.slots,from,to,1).moved,false);
 assert.deepEqual(c.data,before);
});
function mockRows(horizontal=false){
 return Array.from({length:3},(_,i)=>{
  const flags=new Set();return {flags,classList:{toggle:(key,on)=>on?flags.add(key):flags.delete(key)},getBoundingClientRect:()=>horizontal?{left:100+i*160,right:250+i*160,top:150,bottom:210}:{left:20,right:220,top:120+i*64,bottom:180+i*64}};
 });
}
test('vertical drag calculates exact insertion and direction indicator',()=>{
 const c=context(),rows=mockRows(),d={rail:{querySelectorAll:()=>rows},from:0,x:120,y:305};c.updateAssetDrop(d);assert.equal(d.to,2);assert.ok(rows[2].flags.has('drop-after'));
 d.from=2;d.y=122;c.updateAssetDrop(d);assert.equal(d.to,0);assert.ok(rows[0].flags.has('drop-before'));assert.ok(!rows[2].flags.has('drop-after'));
 d.from=1;d.y=212;c.updateAssetDrop(d);assert.equal(d.to,1);assert.ok(rows.every(r=>r.flags.size===0));
});
test('horizontal portrait drag calculates insertion in both directions',()=>{
 const c=context(),rows=mockRows(true);c.assetRailHorizontal.matches=true;const d={rail:{querySelectorAll:()=>rows},from:0,x:553,y:180};
 c.updateAssetDrop(d);assert.equal(d.to,2);d.from=2;d.x=105;c.updateAssetDrop(d);assert.equal(d.to,0);
});
test('legacy schema 8 and optional spare metadata round-trip in backup validator',()=>{
 const c=context(),b=c.makeBackup(c.data,'dark','2026-01-01T00:00:00Z');assert.ok(c.validBackup(b));c.data.slots[1].expoSpare='1';assert.ok(c.validBackup(json(b)));assert.ok(c.isSpare(json(b).data.slots[1]));assert.equal(c.data.slots[1].owner,'Example B');assert.equal(c.data.slots[1].done,true);
 const restored=new Map();c.commitRestore({getItem:k=>restored.get(k)??null,setItem:(k,v)=>restored.set(k,v),removeItem:k=>restored.delete(k)},json(b));
 assert.deepEqual(JSON.parse(restored.get('swings-v2')),json(c.data));
});
test('spare appears on completed asset rail and summary without replacing personnel',()=>{
 const c=context();c.data.slots[1].expoSpare='1';const row=c.renderAssetRow(c.data.slots[1],1);
 assert.match(row,/asset-select on/);assert.match(row,/Complete/);assert.match(row,/spare-badge">SPARE/);assert.match(row,/data-asset-grip="1"/);assert.match(c.summary(),/Record 2 COMPLETE · SPARE/);assert.match(c.summary(),/Assigned personnel: Example B/);
 delete c.data.slots[1].expoSpare;assert.ok(!c.isSpare(c.data.slots[1]));assert.doesNotMatch(c.renderAssetRow(c.data.slots[1],1),/spare-badge/);
});
test('existing field editor, old long press menu and clear shift remain in source',()=>{
 assert.match(js,/case'up':if\(i>0\)/);assert.match(js,/case'down':if\(i<data.fields.length-1\)/);assert.match(js,/data-action="assetdelete"/);assert.match(js,/assetmove:-1/);assert.match(js,/assetmove:1/);assert.match(js,/data.slots=\[\{done:false\}\]/);assert.match(js,/localStorage.getItem\('swings-v2'\)/);
});
function workerHarness({badInstall=false,wrongRelease=false}={}){
 const events={},deleted=[],store=new Map([['swings-demo-v028-phone-rail',new Map()]]),freshCache='swings-demo-v029-night-notes';
 const files={'./':html,'./index.html':html,'./manifest.json':fs.readFileSync(path.join(__dirname,'../manifest.json'),'utf8'),'./icon.svg?v=7':'synthetic','./expo-icon-180.png?v=7':'synthetic','./expo-icon-192.png?v=7':'synthetic','./expo-icon-512.png?v=7':'synthetic'};
 if(wrongRelease)files['./index.html']=html.replace('V0.29','V0.28');
 let skipped=false,claimed=false;
 const env={self:{registration:{scope:'http://example.test/SWINGS/'},addEventListener:(k,v)=>events[k]=v,skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}}},Request:class{constructor(url){this.url=url}},caches:{open:async k=>{if(!store.has(k))store.set(k,new Map());const map=store.get(k);return {addAll:async requests=>{for(const r of requests){if(badInstall&&r.url.includes('512'))throw Error('synthetic failure');map.set(r.url,new Response(files[r.url]))}},match:async key=>map.get(typeof key==='string'?key:key.url)?.clone(),put:async(key,r)=>map.set(key,r)}},keys:async()=>[...store.keys()],delete:async k=>{deleted.push(k);return store.delete(k)}},Response,URL};
 const c=vm.createContext(env);vm.runInContext(sw,c);
 return {store,deleted,freshCache,get skipped(){return skipped},get claimed(){return claimed},async event(name,extra={}){let result;events[name]({...extra,waitUntil:p=>result=p});return result}};
}
test('worker stages correct release and only activates after validating full cache',async()=>{
 const w=workerHarness();await w.event('install');assert.ok(w.skipped);assert.ok(w.store.has('swings-demo-v028-phone-rail'));assert.ok(w.store.has(w.freshCache));await w.event('activate');assert.ok(w.claimed);assert.ok(!w.store.has('swings-demo-v028-phone-rail'));
 let reply;await w.event('message',{data:{type:'EXPO_CACHE_STATUS'},ports:[{postMessage:x=>reply=x}]});assert.deepEqual(json(reply),{release:'0.29',ready:true});
});
test('worker rejects failed staging and retains previous release cache',async()=>{
 const w=workerHarness({badInstall:true});await assert.rejects(w.event('install'));assert.ok(!w.skipped);assert.ok(!w.store.has(w.freshCache));assert.ok(w.store.has('swings-demo-v028-phone-rail'));
});
test('worker rejects mixed-version HTML and retains previous release cache',async()=>{
 const w=workerHarness({wrongRelease:true});await assert.rejects(w.event('install'));assert.ok(!w.skipped);assert.ok(w.store.has('swings-demo-v028-phone-rail'));
});

function gestureHarness(){
 const handlers={},timers=new Map(),commits=[],menus=[],flags=new Set();let next=0;
 const rows=mockRows(true),rail={querySelectorAll:q=>q==='[data-asset-row]'?rows:[row],getBoundingClientRect:()=>({left:100,right:580,top:150,bottom:210}),scrollLeft:0};
 const row={dataset:{assetRow:'0'},classList:{add:k=>flags.add(k),remove:(...k)=>k.forEach(f=>flags.delete(f))}};
 let captured=false;
 const card={classList:{contains:k=>k==='asset-select'},closest:q=>q==='.sidebar'?rail:q==='.asset-row'?row:null,setPointerCapture:()=>{captured=true},hasPointerCapture:()=>captured,releasePointerCapture:()=>{captured=false}};
 const c=vm.createContext({window:{matchMedia:()=>({matches:true}),innerWidth:1000,innerHeight:800,addEventListener(){}},document:{addEventListener:(k,v)=>(handlers[k]??=[]).push(v)},nav:{getBoundingClientRect:()=>({bottom:100})},assetButton:()=>card,cancelAssetPress(){},closeAssetMenu(){},openAssetMenu:b=>menus.push(b),suppressAssetClickUntil:0,requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout:fn=>{timers.set(++next,fn);return next},clearTimeout:id=>timers.delete(id),Date});
 vm.runInContext(extract('let assetDrag=null','document.addEventListener(\'click\',async e=>'),c);
 vm.runInContext('commitAssetDrag=(from,to)=>commits.push([from,to])',Object.assign(c,{commits}));
 const touch=(type,x,y)=>{let stopped=false;const t={identifier:1,clientX:x,clientY:y};for(const f of handlers[type]||[])f({touches:type==='touchend'?[]:[t],changedTouches:[t],cancelable:true,preventDefault(){stopped=true}});return stopped};
 const hold=()=>{for(const f of [...timers.values()])f()};
 return {c,flags,card,rail,commits,menus,touch,hold,get captured(){return captured}};
}
test('mobile quick tap does not consume touchend or open menu',()=>{
 const h=gestureHarness();h.touch('touchstart',175,180);assert.equal(h.captured,false);assert.equal(h.touch('touchend',175,180),false);assert.equal(h.menus.length,0);assert.equal(h.commits.length,0);
});
test('quick horizontal swipe cancels hold and does not consume native scrolling',()=>{
 const h=gestureHarness();h.touch('touchstart',175,180);assert.equal(h.touch('touchmove',210,180),false);h.hold();assert.equal(h.flags.has('dragging'),false);h.touch('touchend',300,180);assert.equal(h.commits.length,0);
});
test('stationary long press opens asset menu without reordering',()=>{
 const h=gestureHarness();h.touch('touchstart',175,180);h.hold();assert.ok(h.flags.has('dragging'));assert.equal(h.touch('touchend',175,180),true);assert.equal(h.menus.length,1);assert.equal(h.commits.length,0);
});
test('held touch drag consumes movement and commits correct horizontal insertion',()=>{
 const h=gestureHarness();h.touch('touchstart',175,180);h.hold();assert.equal(h.touch('touchmove',565,180),true);h.touch('touchend',565,180);assert.deepEqual(json(h.commits),[[0,2]]);assert.equal(h.menus.length,0);
});
test('held drag outside rail does not commit and cancellation releases state',()=>{
 const h=gestureHarness();h.touch('touchstart',175,180);h.hold();h.touch('touchmove',900,180);h.touch('touchend',900,180);assert.equal(h.commits.length,0);assert.equal(h.flags.has('dragging'),false);
 h.touch('touchstart',175,180);h.hold();h.touch('touchcancel',175,180);assert.equal(h.flags.has('dragging'),false);assert.equal(h.commits.length,0);
});
test('phone-specific CSS fits five cards and uses a sticky wrapper below nav; wide rail retained',()=>{
 assert.match(html,/\.asset-selector\{display:contents\}/);
 assert.match(html,/\.asset-selector\{display:block;position:sticky;top:var\(--expo-nav-height,50px\)/);
 assert.match(html,/flex:0 0 calc\(\(100% - 24px\)\/5\)/);
 assert.match(html,/\.asset-selector \.sidebar>\.asset-add,\.sidebar \.asset-row \.asset-grip\{display:none\}/);
 assert.match(html,/\.asset-select\.complete:after\{background:#80b88b\}/);
 assert.match(html,/\.record-index\{display:none\}/);
 assert.match(js,/data-action="slot:\$\{i\}"/);
});
