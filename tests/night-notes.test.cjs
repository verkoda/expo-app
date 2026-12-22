// Fictional data only. Run: node --test tests/night-notes.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const js=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const extract=(a,b)=>{const start=js.indexOf(a),end=js.indexOf(b,start);assert.ok(start>=0&&end>start);return js.slice(start,end)};
const plain=x=>JSON.parse(JSON.stringify(x));
function context(){
 const data={schemaVersion:8,fields:[{id:'asset',label:'Tail',type:'text'}],slots:[{asset:'0002',condition:'1',inspection:'TH',reading:'26/18',notes:'Fictional example.',done:true}],tasks:[],loxJobs:[],fuelJobs:[],history:[],ink:[],scratchNotes:[]};
 const c=vm.createContext({data,esc:x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k])),btn:(l,a)=>'<button data-action="'+a+'">'+l+'</button>',summary:()=> 'Detailed fixture'});
 vm.runInContext([extract('function localReportDate','const fresh='),extract('function validBackup','function backupNotice'),extract('function tailValue','const mxTaskOptions')].join('\n'),c);
 c.upgradeNight(data);data.roster=['0001','0002','0003'];data.night.date='2026-12-21';
 return c;
}
test('migration preserves existing records and supports schema 8/9 backup envelopes',()=>{
 const c=context(),d=c.data;assert.equal(d.schemaVersion,9);assert.equal(d.slots[0].asset,'0002');assert.ok(c.validBackup(c.makeBackup(d,'dark')));const old=plain(d);delete old.roster;delete old.night;delete old.noChange;old.schemaVersion=8;assert.ok(c.validBackup(c.makeBackup(old,'dark')));assert.equal(c.upgradeNight(old).schemaVersion,9);assert.equal(old.slots[0].notes,'Fictional example.');
 const bad=plain(d);bad.roster.push('0001');assert.equal(c.validBackup(c.makeBackup(bad,'dark')),false);
});
test('roster order retained, temporary tails appended, leading zeroes retained and duplicates deduplicated',()=>{
 const c=context(),d=c.data;d.slots.push({asset:'0004',done:false},{asset:'0002',done:false});d.tasks.push({name:'0005',done:true,task:'Example task'});assert.deepEqual(plain(c.allTails(d)),['0001','0002','0003','0004','0005']);d.roster.reverse();assert.deepEqual(plain(c.allTails(d)),['0003','0002','0001','0004','0005']);
});
test('inspection completion never inferred from record mark-complete, explicit completion generates desired formatting',()=>{
 const c=context(),d=c.data;assert.match(c.reportSource(d,'0002').text,/TH \(completion not confirmed\)/);d.slots[0].expoInspectionComplete='1';assert.match(c.reportSource(d,'0002').text,/C-1, TH C\/W, 26\/18\. Fictional example\./);
});
test('untouched rows require confirmation, one confirmation uses preference for both terms',()=>{
 const c=context(),d=c.data;assert.equal(c.reportReady(d),false);c.confirmUntouched(d);assert.equal(c.reportReady(d),true);assert.match(c.nightText(d),/0001 — No change/);d.noChange='DNT';assert.match(c.nightText(d),/0001 — DNT/);assert.doesNotMatch(c.nightText(d),/0002 — DNT/);
});
test('custom remarks retained; upstream change invalidates stale status or override',()=>{
 const c=context(),d=c.data;c.confirmUntouched(d);c.setNightEdit(d,'0002','custom','Reviewed example');assert.match(c.nightText(d),/0002 — Reviewed example/);d.slots[0].notes='Updated fictional note';assert.equal(c.reportReady(d),false);assert.equal(c.reportRows(d)[1].stale,true);c.setNightEdit(d,'0002','custom','Reviewed updated example');assert.equal(c.reportReady(d),true);
 d.tasks.push({name:'0001',task:'Example',done:true});assert.equal(c.reportRows(d)[0].stale,true);assert.equal(c.reportReady(d),false);
});
test('MX-only tail and populated missing tail handled; scratch notes and shift-wide remarks included',()=>{
 const c=context(),d=c.data;d.tasks.push({name:'0003',task:'Example task',done:false,notes:'Fictional follow-up'});c.confirmUntouched(d);assert.match(c.nightText(d),/0003 — Example task pending\. Fictional follow-up/);assert.equal(c.reportReady(d),true);d.slots.push({asset:'',notes:'Unassigned example',done:false});assert.equal(c.reportReady(d),false);d.slots.pop();d.scratchNotes.push({time:'12:00',text:'Fictional scratch'});d.night.remarks='Fictional general note';assert.match(c.nightText(d),/ProSuper Night Notes 20261221/);assert.match(c.nightText(d),/Notes:\nFictional scratch\nFictional general note/);
});
test('dropdown respects existing assignments and temporary records; no roster allows existing manual entry',()=>{
 const c=context(),d=c.data;const control=c.tailControl('data-field="asset"','0002',['0001']);assert.match(control,/<select/);assert.match(control,/0002" selected/);assert.doesNotMatch(control,/value="0001"/);assert.match(control,/data-temporary/);d.roster=[];assert.match(c.tailControl('data-field="asset"','0002'),/<input/);
});
test('clear-shift action resets report state but leaves roster/wording untouched; backup round-trips report edits',()=>{
 const c=context(),d=c.data;c.confirmUntouched(d);d.noChange='DNT';const backup=plain(c.makeBackup(d,'light'));assert.ok(c.validBackup(backup));assert.equal(backup.data.noChange,'DNT');assert.equal(backup.data.night.edits.length,2);
 const reset=extract("case'reset':","case'fieldadd':");assert.match(reset,/data.night=newNight\(\)/);assert.doesNotMatch(reset,/data\.(roster|noChange)=/);const roster=d.roster;d.night=c.newNight();assert.equal(d.roster,roster);assert.equal(d.noChange,'DNT');assert.equal(d.night.edits.length,0);
});
test('escaping report preview and roster protects HTML, print hides controls',()=>{
 const c=context(),d=c.data;d.roster.push('<demo>');c.setNightEdit(d,'<demo>','custom','<unsafe>');assert.match(c.renderNight(),/&lt;demo&gt;/);assert.match(c.renderNight(),/&lt;unsafe&gt;/);assert.match(c.renderRoster(),/&lt;demo&gt;/);assert.match(html,/@page nightReport\{size:letter portrait/);
});
