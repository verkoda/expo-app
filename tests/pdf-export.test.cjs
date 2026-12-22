// Synthetic PDF tests. Run: node --test tests/pdf-export.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),js=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const start=js.indexOf('const PDF_WINANSI='),end=js.indexOf('let pendingNightPdf=',start);
const c=vm.createContext({TextEncoder,Blob,Uint8Array,atob,document:{createElement(){throw Error('Vector must not allocate canvas')}}});vm.runInContext(js.slice(start,end),c);
const fixture='ProSuper Night Notes 20261221\n\n0001 — DNT\n0002 — C-1, TH C/W, 26/18. Fictional café “review”.\n\nNotes:\nSynthetic (test) \\ example.\n\nFOR REFERENCE USE ONLY — CUI PROHIBITED';
test('WinAnsi handles smart punctuation and accents without silently replacing unsupported Unicode',()=>{
 assert.equal(c.pdfAnsiHex('—é“”'),'97e99394');assert.equal(c.pdfAnsiHex('漢'),null);assert.equal(c.pdfAnsiHex('A(\\)'),'41285c29');
});
test('wrap preserves long unbroken tokens and all words across pagination',()=>{
 const token='A'.repeat(170),pages=c.pdfReportPages('Heading\n'+token+'\n'+Array.from({length:100},(_,i)=>'Fictional '+i).join('\n'),s=>s.length<=77);
 assert.equal(pages.length,3);assert.equal(pages.flat().slice(1,4).map(r=>r.text).join(''),token);assert.equal(pages.flat().at(-1).text,'Fictional 99');assert.throws(()=>c.pdfReportPages('X'.repeat(160001),()=>true),/Report too large/);
});
test('vector PDF has valid header, cross-reference offsets, pages and complete report text',async()=>{
 const p=c.buildNightPdf(fixture),buf=Buffer.from(await p.blob.arrayBuffer());assert.equal(p.pages,1);assert.equal(p.vector,true);assert.equal(p.blob.type,'application/pdf');assert.equal(buf.subarray(0,8).toString(),'%PDF-1.4');
 const string=buf.toString('latin1'),at=Number(string.match(/startxref\n(\d+)\n%%EOF/)[1]);assert.equal(string.slice(at,at+4),'xref');
 const offsets=string.slice(at).split('\n').slice(3,3+Number(string.slice(at).split('\n')[1].split(' ')[1])-1);
 offsets.forEach((line,i)=>assert.equal(string.slice(Number(line.slice(0,10)),Number(line.slice(0,10))+(''+(i+1)).length+6),(i+1)+' 0 obj'));
 assert.match(string,/\/MediaBox \[0 0 612 792\]/);assert.match(string,/\/Count 1/);assert.ok(string.includes('<'+c.pdfAnsiHex('0001 — DNT')+'>'));
});
test('actual vector PDF opens and text extracts using Poppler (when installed)',async t=>{
 if(cp.spawnSync('pdfinfo',['-v']).error||cp.spawnSync('pdftotext',['-v']).error){t.skip('Poppler is unavailable');return}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'expo-test-pdf-')),file=path.join(dir,'synthetic.pdf');
 try{
  const p=c.buildNightPdf(fixture+'\n'+Array.from({length:98},(_,i)=>'Fictional note '+i).join('\n'));fs.writeFileSync(file,Buffer.from(await p.blob.arrayBuffer()));
  const info=cp.execFileSync('pdfinfo',[file],{encoding:'utf8'}),out=cp.execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
  assert.match(info,/Pages:\s+3/);assert.match(info,/Page size:\s+612 x 792 pts/);assert.match(out,/ProSuper Night Notes 20261221/);assert.match(out,/0001 — DNT/);assert.match(out,/café “review”/);assert.match(out,/Fictional note 97/);assert.match(out,/FOR REFERENCE USE ONLY — CUI PROHIBITED/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('PDF uses explicit file save controls, not native print; input change clears pending export',()=>{
 assert.match(js,/btn\('Export PDF','nightpdf'\)/);assert.doesNotMatch(js,/window\.print\(\)/);assert.match(js,/navigator\.share\(\{files:\[p\.file\]/);assert.match(js,/pendingNightPdf\.text!==nightText\(data\)/);assert.match(js,/night-remarks'\)\{clearNightPdf\(\)/);
});
