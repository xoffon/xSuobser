const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const nodes=new Map();
const node=()=>({innerHTML:'',textContent:'',value:'',hidden:false,disabled:false,style:{},classList:{toggle(){}},addEventListener(){},focus(){}});
const document={getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)},querySelector(){return node()},querySelectorAll(){return []},addEventListener(){}};
const context=vm.createContext({console,window:{addEventListener(){}},document,crypto:require('node:crypto').webcrypto,setTimeout,assert});
vm.runInContext(fs.readFileSync(path.join(root,'frontend/data.js'),'utf8'),context);
const app=fs.readFileSync(path.join(root,'frontend/app.js'),'utf8').replace(/\ninit\(\);\s*$/, '\n');
vm.runInContext(app,context);
(async()=>{
await vm.runInContext(`(async()=>{
 const a=await call("open_archive"); S.rows=a.reviews; S.weights=a.weights; S.criteria=a.criteria; S.ready=true;
 assert.equal(a.criteria.length,13);
 assert.equal(a.reviews.length,6);
 load(a.reviews[0]);renderEditor();renderInspector();
 assert.equal(($("main").innerHTML.match(/data-criterion="/g)||[]).length,13);
 assert.equal(($("main").innerHTML.match(/note-indicator no-note/g)||[]).length,12);
 assert.ok($("inspector").innerHTML.includes("criterion-note"));
 let r=await call("new_review");r.title="Test Film";r.year=2024;r.genres=["Test"];r.ratings["1.1"].note="Not var";r.contains_spoilers=true;r.summary="GİZLİ";
 assert.equal(overall(r),null);r.ratings["1.2"].score=0;assert.equal(overall(r),0);
 r=await call("save_review",{review:r});assert.equal(r.ratings["1.1"].score,null);assert.equal(r.ratings["1.2"].score,0);
 const all=await call("open_archive");assert.equal(all.reviews.length,7);
 for(const metric of ["overall",...S.criteria.map(c=>c.code)]){
   for(const ascending of [true,false]){
     const o=await call("get_ranking",{metric,ascending,query:"",genre:"",year:null,profile:""});
     assert.ok(o.rows.every((x,i)=>i===0||(ascending?o.rows[i-1].score<=x.score:o.rows[i-1].score>=x.score)));
     assert.equal(o.rows.length+o.missing,7);
   }
 }
 const f=await call("get_ranking",{metric:"1.2",ascending:true,query:"Test Film",genre:"Test",year:2024,profile:"default"});
 assert.equal(f.rows.length,1);assert.equal(f.rows[0].score,0);
 const none=await call("get_ranking",{metric:"1.1",ascending:false,query:"Test Film",genre:"",year:null,profile:""});
 assert.equal(none.missing,1);assert.equal(none.rows.length,0);
 const filtered=await call("export_preview",{review:r,all:false,format:"json",hide:true});
 assert.ok(!filtered.includes("GİZLİ")&&!filtered.includes("Not var"));
 assert.ok((await call("export_preview",{review:r,all:false,format:"md",hide:false})).includes("GİZLİ"));
 S.compare=[a.reviews[0].id,a.reviews[1].id,""];renderCompare();assert.equal(($("main").innerHTML.match(/class="criterion-label"/g)||[]).length,14);
 S.tab="rank";renderRanking();await refreshRanking();assert.ok($("rank-results").innerHTML.includes("rank-table"));
 S.draft=r;S.baseline=clone(r);S.draft.title="<script>alert(1)</script>";assert.equal(dirty(),true);renderEditor();assert.ok(!$("main").innerHTML.includes("<script>"));
 await call("remove_review",{id:r.id});assert.equal((await call("open_archive")).reviews.length,6);
})()`,context);
console.log("PASS: 13 criteria, optional notes/scores, zero, 28 ranking orders, filters, export spoilers, comparison, escaping, save/remove demo.");
})().catch(e=>{console.error(e);process.exitCode=1});
