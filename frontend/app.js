"use strict";
const $=id=>document.getElementById(id);
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fold=s=>String(s??"").toLowerCase().replace(/ı/g,"i").replace(/\u0307/g,"");
const t=i18n.t, num=i18n.number;
const h=(key,args)=>esc(t(key,args));
const criterionLabel=c=>c?t("criterion."+c.code+".label"):"";
const criterionHint=c=>t("criterion."+c.code+".hint");
const systemLanguage=()=>navigator.language;
const languageStorage=()=>window.localStorage;
i18n.initialize(systemLanguage(),languageStorage);
const unique=a=>[...new Map(a.map(x=>[fold(x),x])).values()];
const parseGenres=s=>unique(s.split(",").map(v=>v.trim()).filter(Boolean));
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const optional=s=>String(s??"").trim()?String(s):null;
const profileName=s=>["default","sanat","bilimkurgu","gise"].includes(s)?t("profile."+s):s;
const desktop=!!window.__TAURI__?.core?.invoke;
let S={rows:[],weights:clone(DEFAULT_WEIGHTS),criteria:CRITERIA,draft:null,baseline:null,criterion:"1.1",tab:"edit",inspector:"notes",
  archiveQuery:"",archiveGenre:"",archiveSort:"recent",rank:{metric:"overall",ascending:false,query:"",genre:"",year:null,profile:""},
  compare:["","",""],export:{format:"md",all:false,hide:true,content:null},directory:"",busy:false,ready:false};
let demoRows=[],demoWeights=clone(DEFAULT_WEIGHTS),rankRequest=0,exportRequest=0,modalResolve=null,profileDraft=null,profileSelected="";
function profileOf(r,w=S.weights){return r?.profile??w.active_profile}
function weightsOf(r,w=S.weights){return w.profiles[profileOf(r,w)]??{}}
function rated(r,c){return r?.ratings?.[c]?.score??null}
function noted(r,c){return !!r?.ratings?.[c]?.note?.trim()}
function overall(r,w=S.weights){
 if(!r)return null;
 if(!has(w.profiles,profileOf(r,w)))return null;
 const map=weightsOf(r,w);let n=0,d=0;
 for(const c of S.criteria){const score=rated(r,c.code),weight=map[c.code]??1;if(score!==null&&weight>0){n+=score*weight;d+=weight}}
 return d>0?n/d:null;
}
function matches(r,q){const f=fold(q.trim());return [r.title,...r.genres,r.summary,...Object.values(r.ratings??{}).map(x=>x.note)].some(x=>fold(x).includes(f))}
function demoFilm(id,title,year,genres,profile,scores,summary){
 const ratings=Object.fromEntries(CRITERIA.map((c,i)=>[c.code,{score:scores[i]??null,note:null}]));
 return {id,slug:title.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+year,title,year,watched_date:"2026-11-"+String(id).padStart(2,"0"),genres,profile,ratings,summary,contains_spoilers:false};
}
function seedDemo(){
 demoRows=[
 demoFilm("12","Past Lives",2023,["Drama","Romantik"],"default",[9,9.5,null,9,8.5,9.5,9,8.5,8,8,9.5,8.5,9],"Söylenmeyen cümlelerin ağırlığı üzerine incelikli bir hikâye. Karakterlerin motivasyonu ve filmin dingin ritmi birbirini tamamlıyor."),
 demoFilm("10","Dune: Part Two",2024,["Bilim Kurgu","Macera"],"bilimkurgu",[8.5,8.5,10,9,10,8.5,8,8.5,9.5,10,8.5,8.5,9],"Ölçek, atmosfer ve dünyanın kuralları güçlü."),
 demoFilm("08","The Wind Rises",2013,["Animasyon","Drama"],"sanat",[8.5,9,8.5,9,9.5,8.5,8,8,9,9,9,9,9],"Hayaller ve sorumluluk arasındaki çatışma."),
 demoFilm("06","Arrival",2016,["Bilim Kurgu","Drama"],"bilimkurgu",[9.5,8.5,9,9,9,9,8.5,8,9,8.5,9.5,9.5,9.5],"Dil ve zamanın anlatıdaki işlevi."),
 demoFilm("04","Perfect Days",2023,["Drama"],"sanat",[8,9,7,9,9,9.5,8.5,8,8.5,8,9.5,8.5,9],"Günlük hayatın küçük ayrıntıları."),
 demoFilm("02","The Truman Show",1998,["Drama","Komedi"],"default",[9.5,9,9,9,8,9,9,8.5,8,9,9.5,9.5,9],"Gerçeklik, özgürlük ve seçimler.")
 ];
 demoRows[0].ratings["1.1"].note="Hikâyenin gücü dramatik olayların büyüklüğünden değil, karakterlerin seçebilecekleri ve seçemedikleri yollar arasındaki gerilimden geliyor. Son sahnenin etkisi, önceki sahnelerde kurulan bu çatışma sayesinde güçlü.";
}
seedDemo();
async function call(cmd,args={}){
 if(desktop)return window.__TAURI__.core.invoke(cmd,args);
 switch(cmd){
 case "open_archive":return {reviews:clone(demoRows),weights:clone(demoWeights),criteria:CRITERIA,directory:""};
 case "new_review":return {id:crypto.randomUUID?.()??"demo-"+Date.now(),slug:"",title:"",year:new Date().getFullYear(),watched_date:today(),genres:[],profile:demoWeights.active_profile,ratings:Object.fromEntries(CRITERIA.map(c=>[c.code,{score:null,note:null}])),summary:null,contains_spoilers:false};
 case "save_review":{let r=clone(args.review);r.title=r.title.trim();r.slug=fold(r.title).replace(/[^\p{L}\p{N}]+/gu,"-")+"-"+r.year;const i=demoRows.findIndex(x=>x.id===r.id);if(i<0)demoRows.push(r);else demoRows[i]=r;return clone(r)}
 case "remove_review":demoRows=demoRows.filter(x=>x.id!==args.id);return null;
 case "save_weights":demoWeights=clone(args.weights);return clone(demoWeights);
 case "suggest_profile":for(const g of args.review.genres){const v=fold(g);if(["bilim kurgu","bilimkurgu","sci-fi","science fiction"].includes(v))return "bilimkurgu";if(["drama","sanat","arthouse"].includes(v))return "sanat";if(["aksiyon","macera","gişe","gise","action"].includes(v))return "gise"}return demoWeights.active_profile;
 case "get_ranking":{
  const rows=demoRows.filter(r=>matches(r,args.query)&&(!args.genre||r.genres.some(g=>fold(g)===fold(args.genre)))&&(!args.year||r.year===args.year)&&(!args.profile||profileOf(r,demoWeights)===args.profile));
  const items=rows.map(r=>({id:r.id,title:r.title,score:args.metric==="overall"?overall(r,demoWeights):rated(r,args.metric)})).filter(r=>r.score!==null);
  items.sort((a,b)=>(args.ascending?a.score-b.score:b.score-a.score)||fold(a.title).localeCompare(fold(b.title))||a.id.localeCompare(b.id));
  let previous=null,rank=0;return {rows:items.map((r,i)=>{if(previous!==r.score)rank=i+1;previous=r.score;return {id:r.id,score:r.score,rank}}),missing:rows.length-items.length};
 }
 case "export_preview":return demoExport(args);
 case "export_save":{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([args.content],{type:"text/plain"}));a.download="xSuobser-demo."+args.format;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);return t("demo.exported");}
 case "open_archive_folder":throw message("error.demoFolder");
 default:throw message("error.unknownCommand",{command:cmd});
 }
}
function demoExport(a){
 let rows=clone(a.all?demoRows:[a.review]); if(a.hide)for(const r of rows)if(r.contains_spoilers){r.summary=null;for(const x of Object.values(r.ratings))x.note=null}
 if(a.format==="json")return JSON.stringify(rows,null,2);
 if(a.format==="md")return rows.map(r=>"# "+r.title+" ("+r.year+")\n\n"+t("score.overall")+": "+num(overall(r,demoWeights))+"\n\n"+(r.summary??"—")+"\n\n"+CRITERIA.map(c=>"## "+criterionLabel(c)+" · "+num(rated(r,c.code),1)+"\n"+(r.ratings[c.code]?.note??"—")).join("\n\n")).join("\n\n---\n\n");
 const csv=x=>'"'+String(x??"").replace(/"/g,'""')+'"';
 return [["id","title","year","genres","weighted_score","summary",...CRITERIA.flatMap(c=>[c.code+"_score",c.code+"_note"])],...rows.map(r=>[r.id,r.title,r.year,r.genres.join("; "),overall(r,demoWeights)?.toFixed(2),r.summary,...CRITERIA.flatMap(c=>[rated(r,c.code),r.ratings[c.code]?.note])])].map(r=>r.map(csv).join(",")).join("\n");
}
const message=(key,args={})=>({key,args});
function errorMessage(error){
 if(typeof error?.key==="string"&&error.key.startsWith("error."))return error;
 const detail=error?.message??(typeof error==="string"?error:"");
 return detail?message("error.details",{detail}):message("error.generic");
}
const text=value=>typeof value==="string"?value:t(value.key,value.args);
const errorText=error=>text(errorMessage(error));
let statusMessage=message("archive.opening"),fatalError=null;
function status(value,error=false){
 statusMessage=value;
 $("status").textContent=text(value);
 document.querySelector(".statusbar").classList.toggle("error",error);
}
function localizeStatic(){
 document.documentElement.lang=i18n.active;
 for(const [attribute,selector] of [["textContent","data-i18n"],["placeholder","data-i18n-placeholder"],["aria-label","data-i18n-aria-label"]]){
  for(const el of document.querySelectorAll("["+selector+"]")){
   const label=t(el.getAttribute(selector));
   if(attribute==="textContent")el.textContent=label;
   else el.setAttribute(attribute,label);
  }
 }
 $("mode").textContent=desktop?"xSuobser · 1.2.0":t("demo.mode");
 $("status").textContent=text(statusMessage);
 if(fatalError)$("fatal-message").textContent=errorText(fatalError);
}
let nativeMenu=Promise.resolve();
function localizeNativeMenu(){
 if(!desktop)return;
 const locale=i18n.active;
 nativeMenu=nativeMenu.then(()=>window.__TAURI__.core.invoke("localize_menu",{locale}))
  .catch(error=>status(errorMessage(error),true));
}
function renderSettings(saved=true){
 $("dialog-content").innerHTML='<h2 id="dialog-title">'+h("settings.title")+'</h2>'+
  '<div class="field"><label for="language">'+h("settings.language")+'</label><select id="language">'+
  options([["",t("settings.system")],...i18n.languages.map(({code,name})=>[code,name])],i18n.preference)+
  '</select></div>'+(saved?"":'<p role="alert">'+h("settings.unavailable")+'</p>')+
  '<div class="dialog-actions"><button class="primary" data-action="dialog-choice" data-choice="cancel">'+h("action.close")+'</button></div>';
}
function changeLanguage(selected){
 const scroll=["archive-list","main","inspector"].map(id=>[id,$(id).scrollTop]);
 const fields=[...document.querySelectorAll("#inspector textarea, #inspector input:not([type=checkbox])")]
  .map(el=>[el.id,el.value,el.selectionStart,el.selectionEnd,el.scrollTop]);
 const saved=i18n.choose(selected,systemLanguage(),languageStorage);
 localizeStatic();
 localizeNativeMenu();
 render();
 for(const [id,value,start,end,top] of fields){
  const el=$(id);el.value=value;
  if(start!==null)el.setSelectionRange(start,end);
  el.scrollTop=top;
 }
 for(const [id,top] of scroll)$(id).scrollTop=top;
 renderSettings(saved);
 $("language").focus();
}
function busy(v){S.busy=v;$("busy").hidden=!v}
function dirty(){return !!S.draft&&JSON.stringify(S.draft)!==JSON.stringify(S.baseline)}
function updateDirty(){
 $("dirty").textContent=dirty()?t("status.unsaved"):S.draft?t("status.saved"):"";
 $("dirty").classList.toggle("unsaved",dirty());
 $("save").disabled=!S.draft||!S.ready;
}
function normalize(r){const d=clone(r);d.profile=d.profile??S.weights.active_profile;d.ratings=d.ratings??{};for(const c of S.criteria)d.ratings[c.code]??={score:null,note:null};return d}
function load(r,c="1.1"){S.draft=normalize(r);S.baseline=clone(S.draft);S.criterion=c==="overall"?"1.1":c;S.inspector="notes";S.tab="edit"}
function reviewPayload(){
 if(!S.draft)throw message("error.noFilm");
 const r=clone(S.draft);r.title=r.title.trim();r.year=Number(r.year);
 if(!r.title||!Number.isInteger(r.year)||r.year<1880||r.year>2200)throw message("error.titleYear");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(r.watched_date))throw message("error.dateRequired");
 const parsed=new Date(r.watched_date+"T00:00:00Z");if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==r.watched_date)throw message("error.invalidDate");
 r.summary=optional(r.summary);for(const x of Object.values(r.ratings))x.note=optional(x.note);
 return r;
}
async function init(){
 if(S.busy)return;busy(true);
 try{const data=await call("open_archive");S.rows=data.reviews;S.weights=data.weights;S.criteria=data.criteria;S.directory=data.directory;S.ready=true;$("fatal").hidden=true;
 const latest=[...S.rows].sort((a,b)=>b.watched_date.localeCompare(a.watched_date))[0];if(latest)load(latest);else{S.draft=null;S.baseline=null}
 S.compare=[S.rows[0]?.id??"",S.rows[1]?.id??"",""];
 status(message(desktop?"archive.open":"demo.open"));render();
 }catch(e){fatalError=errorMessage(e);$("fatal-message").textContent=errorText(fatalError);$("fatal").hidden=false;S.ready=false;status(errorMessage(e),true)}
 finally{busy(false)}
}
function options(items,value){return items.map(([k,v])=>'<option value="'+esc(k)+'"'+(String(k)===String(value)?" selected":"")+'>'+esc(v)+'</option>').join("")}
function profileOptions(value){return options(Object.keys(S.weights.profiles).map(p=>[p,profileName(p)]),value)}
function chips(gs){return (gs??[]).map(g=>'<span class="genre-pill">'+esc(g)+'</span>').join("")}
function allGenres(){return unique(S.rows.flatMap(r=>r.genres)).sort((a,b)=>fold(a).localeCompare(fold(b)))}
function filmName(r){return r?.title?.trim()||t("archive.new")}
function renderArchive(){
 $("count").textContent=num(S.rows.length,0);
 $("archive-genre").innerHTML=options([["",t("archive.allGenres")],...allGenres().map(g=>[g,g])],S.archiveGenre);
 $("archive-sort").value=S.archiveSort;
 const rows=S.rows.filter(r=>matches(r,S.archiveQuery)&&(!S.archiveGenre||r.genres.some(g=>fold(g)===fold(S.archiveGenre))));
 rows.sort((a,b)=>{let o=0;switch(S.archiveSort){case "high":o=(overall(b)??-1)-(overall(a)??-1);break;case "title":o=fold(a.title).localeCompare(fold(b.title));break;case "year":o=b.year-a.year;break;default:o=b.watched_date.localeCompare(a.watched_date)}return o||a.id.localeCompare(b.id)});
 $("archive-list").innerHTML=rows.length?rows.map(r=>'<button class="film '+(S.draft?.id===r.id?"active":"")+'" data-action="open" data-id="'+esc(r.id)+'"><span><span class="film-title">'+esc(r.title)+'</span><div class="film-meta">'+num(r.year,0)+' · '+esc(r.genres.join(", ")||t("archive.noGenre"))+'</div></span><span class="film-score">'+num(overall(r))+'</span></button>').join(""):'<div class="empty"><small>'+(!S.rows.length?t("archive.first"):t("archive.noMatches"))+'</small></div>';
}
function render(){
 document.querySelectorAll(".nav-item").forEach(el=>el.classList.toggle("active",el.dataset.tab===S.tab));
 $("workspace").classList.toggle("wide",S.tab!=="edit");
 renderArchive();updateDirty();
 if(S.tab==="edit"){renderEditor();renderInspector()}
 else if(S.tab==="rank")renderRanking();
 else if(S.tab==="compare")renderCompare();
 else if(S.tab==="export")renderExport();
}
function renderEditor(){
 if(!S.draft){$("main").innerHTML='<div class="empty"><h2>'+h("archive.yours")+'</h2><p>'+h("archive.firstReview")+'</p><button class="primary" data-action="new">＋ '+h("archive.new")+'</button></div>';return}
 const d=S.draft;const map=weightsOf(d);
 $("main").innerHTML='<div class="film-heading"><div class="heading-info"><h1 id="film-title">'+esc(filmName(d))+'</h1><div class="film-meta-line" id="film-meta">'+num(Number(d.year),0)+' '+chips(d.genres)+'</div></div><div class="score-hero"><div class="score-box"><div class="score-caption">'+h("score.overall")+'</div><div id="overall" class="score-large"></div></div><div class="score-box"><div class="score-caption">'+h("score.rated")+'</div><div id="coverage" class="coverage-num"></div><div class="coverage-track"><i id="coverage-fill"></i></div></div></div></div>'+
 '<div class="criteria-toolbar"><h2>'+h("score.review")+'</h2><div class="profile-control"><label for="review-profile">'+h("profile.label")+'</label><select id="review-profile">'+profileOptions(profileOf(d))+'</select></div></div>'+
 '<div class="criteria-table" aria-label="'+h("score.criteria")+'"><div class="criteria-grid criteria-header"><span>#</span><span>'+h("score.criterion")+'</span><span class="right">'+h("score.weightShort")+'</span><span>'+h("score.label")+'</span><span class="right">/10</span><span>'+h("score.status")+'</span><span>'+h("score.note")+'</span></div>'+
 S.criteria.map(c=>{const v=rated(d,c.code);const n=noted(d,c.code);return '<div class="criteria-grid criterion '+(S.criterion===c.code?"selected ":"")+(v===null?"unscored":"")+'" tabindex="0" role="group" aria-label="'+esc(criterionLabel(c))+'" data-criterion="'+esc(c.code)+'"><span class="code-num">'+esc(c.code)+'</span><span class="criterion-name">'+esc(criterionLabel(c))+'</span><span class="weight">'+num(map[c.code]??1)+'</span><input type="range" min="0" max="10" step="0.5" aria-label="'+h("score.item",{criterion:criterionLabel(c)})+'" data-score="'+esc(c.code)+'" value="'+(v??5)+'" '+(v===null?"disabled":"")+' style="--pct:'+((v??0)*10)+'%"><span class="point">'+num(v,1)+'</span><button class="na '+(v===null?"enable":"")+'" data-action="toggle-score" data-code="'+esc(c.code)+'">'+h(v===null?"score.enable":"score.na")+'</button><span class="note-indicator '+(n?"":"no-note")+'" title="' +h(n?"score.hasNote":"score.noNote")+'">'+(n?"●":"·")+'</span></div>'}).join("")+'</div>'+
 '<div class="table-foot"><span>'+h("score.help")+'</span><span>'+h("score.steps",{step:num(0.5,1)})+'</span></div>';
 refreshScores();
}
function refreshScores(){
 if(!S.draft||S.tab!=="edit")return;
 const v=overall(S.draft);if($("overall"))$("overall").innerHTML=num(v)+' <span>/ 10</span>';
 const n=S.criteria.filter(c=>rated(S.draft,c.code)!==null).length;
 if($("coverage"))$("coverage").textContent=num(n,0)+" / "+num(S.criteria.length,0);
 if($("coverage-fill"))$("coverage-fill").style.width=(n/S.criteria.length*100)+"%";
 updateDirty();
}
function updateRow(code){
 const row=[...document.querySelectorAll(".criterion")].find(x=>x.dataset.criterion===code);
 if(!row||!S.draft)return;
 const v=rated(S.draft,code);const n=noted(S.draft,code);const input=row.querySelector("input");
 row.classList.toggle("unscored",v===null);
 input.disabled=v===null;input.value=v??5;input.style.setProperty("--pct",(v??0)*10+"%");
 row.querySelector(".point").textContent=num(v,1);const b=row.querySelector(".na");b.textContent=v===null?t("score.enable"):t("score.na");b.classList.toggle("enable",v===null);
 const indicator=row.querySelector(".note-indicator");indicator.textContent=n?"●":"·";indicator.classList.toggle("no-note",!n);indicator.title=n?t("score.hasNote"):t("score.noNote");
 refreshScores();
}
function selectCriterion(code){
 if(!S.draft||!S.criteria.some(c=>c.code===code))return;
 if(S.criterion===code&&S.inspector==="notes")return;
 S.criterion=code;S.inspector="notes";document.querySelectorAll(".criterion").forEach(r=>r.classList.toggle("selected",r.dataset.criterion===code));renderInspector();
}
function renderInspector(){
 if(!S.draft){$("inspector").innerHTML='<div class="empty"><small>'+h("film.choose")+'</small></div>';return}
 const d=S.draft;const c=S.criteria.find(c=>c.code===S.criterion)??S.criteria[0];
 let content='<div class="inspector-tabs"><button class="'+(S.inspector==="notes"?"active":"")+'" data-action="inspector" data-tab="notes">'+h("notes.tab")+'</button><button class="'+(S.inspector==="info"?"active":"")+'" data-action="inspector" data-tab="info">'+h("notes.info")+'</button></div>';
 if(S.inspector==="notes")content+='<div class="note-heading"><span class="code">'+esc(c.code)+'</span><h2>'+esc(criterionLabel(c))+'</h2></div><p class="hint">'+esc(criterionHint(c))+'</p><div class="field"><label for="criterion-note">'+h("notes.label")+'</label><textarea id="criterion-note" rows="7" placeholder="'+h("notes.placeholder")+'">'+esc(d.ratings[c.code]?.note)+'</textarea></div><div class="divider"></div><div class="field"><label for="general-note"><h2>'+h("notes.summary")+'</h2></label><textarea class="general" id="general-note" rows="6" placeholder="'+h("notes.summaryPlaceholder")+'">'+esc(d.summary)+'</textarea></div><label class="check-label"><input id="spoilers" type="checkbox" '+(d.contains_spoilers?"checked":"")+'> '+h("notes.spoilers")+'</label>';
 else content+='<div class="field"><label for="film-name">'+h("film.title")+'</label><input id="film-name" value="'+esc(d.title)+'" placeholder="'+h("film.title")+'"></div><div class="info-grid"><div class="field"><label for="film-year">'+h("film.productionYear")+'</label><input id="film-year" type="number" min="1880" max="2200" value="'+esc(d.year)+'"></div><div class="field"><label for="film-date">'+h("film.watchedDate")+'</label><input id="film-date" type="date" value="'+esc(d.watched_date)+'"><small class="hint" id="film-date-local">'+esc(i18n.date(d.watched_date))+'</small></div></div><div class="field"><label for="film-genres">'+h("film.genreList")+'</label><input id="film-genres" value="'+esc(d.genres.join(", "))+'" placeholder="'+h("film.genreExample")+'"></div><div class="field"><label for="info-profile">'+h("profile.weight")+'</label><select id="info-profile">'+profileOptions(profileOf(d))+'</select></div><button data-action="suggest">'+h("film.suggest")+'</button><div class="divider"></div><label class="check-label"><input id="spoilers" type="checkbox" '+(d.contains_spoilers?"checked":"")+'> '+h("notes.spoilers")+'</label>'+(S.rows.some(r=>r.id===d.id)?'<div class="divider"></div><button class="danger" data-action="remove">'+h("archive.remove")+'</button>':"");
 $("inspector").innerHTML=content;
}
function updateHeading(){if($("film-title"))$("film-title").textContent=filmName(S.draft);if($("film-meta"))$("film-meta").innerHTML=num(Number(S.draft.year),0)+" "+chips(S.draft.genres);updateDirty()}
function renderRanking(){
 const r=S.rank;
 $("main").innerHTML='<div class="view-title"><div><h1>'+h("nav.rank")+'</h1><p>'+h("rank.desc")+'</p></div></div><div class="section-card"><div class="filter-line"><select class="metric" id="rank-metric" aria-label="'+h("rank.metric")+'">'+options([["overall",t("score.overall")],...S.criteria.map(c=>[c.code,c.code+" · "+criterionLabel(c)])],r.metric)+'</select><div class="seg"><button data-action="rank-dir" data-dir="down" class="'+(!r.ascending?"active":"")+'">'+h("rank.down")+'</button><button data-action="rank-dir" data-dir="up" class="'+(r.ascending?"active":"")+'">'+h("rank.up")+'</button></div><input id="rank-query" aria-label="'+h("archive.search")+'" placeholder="'+h("archive.search")+'" value="'+esc(r.query)+'"></div><div class="filter-line"><select id="rank-genre" aria-label="'+h("archive.genre")+'">'+options([["",t("archive.allGenres")],...allGenres().map(g=>[g,g])],r.genre)+'</select><select id="rank-year" aria-label="'+h("film.year")+'">'+options([["",t("rank.allYears")],...[...new Set(S.rows.map(r=>r.year))].sort((a,b)=>b-a).map(y=>[y,num(y,0)])],r.year??"")+'</select><select id="rank-profile" aria-label="'+h("profile.label")+'">'+options([["",t("rank.allProfiles")],...Object.keys(S.weights.profiles).map(p=>[p,profileName(p)])],r.profile)+'</select><button data-action="rank-clear" class="secondary">'+h("rank.clear")+'</button></div></div><div id="rank-results"></div>';refreshRanking();
}
async function refreshRanking(){
 const token=++rankRequest,r=clone(S.rank);
 try{const data=await call("get_ranking",r);if(token!==rankRequest||S.tab!=="rank")return;
 const rows=data.rows.map(x=>({...x,review:S.rows.find(r=>r.id===x.id)})).filter(x=>x.review);
 const label=r.metric==="overall"?t("score.overall"):criterionLabel(S.criteria.find(c=>c.code===r.metric));
 const avg=rows.length?rows.reduce((s,x)=>s+x.score,0)/rows.length:null;
 $("rank-results").innerHTML='<div class="rank-summary"><div><small>'+h("rank.ranked")+'</small><strong>' +num(rows.length,0)+'</strong></div><div><small>'+h("rank.unrated")+'</small><strong>' +num(data.missing,0)+'</strong></div><div><small>'+h("rank.average")+'</small><strong>'+num(avg)+'</strong></div></div><h2 style="margin-bottom:10px">'+esc(label)+'</h2>'+
 (rows.length?'<table class="rank-table"><colgroup><col style="width:7%"><col style="width:39%"><col style="width:13%"><col style="width:28%"><col style="width:13%"></colgroup><thead><tr><th>'+h("rank.position")+'</th><th>'+h("film.film")+'</th><th>'+h("film.year")+'</th><th>'+h("rank.distribution")+'</th><th style="text-align:right">'+h("score.label")+'</th></tr></thead><tbody>'+rows.map(x=>'<tr><td class="rank-pos">' +num(x.rank,0)+'</td><td><button class="rank-film" data-action="rank-open" data-id="'+esc(x.id)+'">'+esc(x.review.title)+'</button><div class="film-meta">'+esc(x.review.genres.join(", "))+' · '+esc(profileName(profileOf(x.review)))+'</div></td><td>'+num(x.review.year,0)+'</td><td><div class="rank-bar"><i style="width:'+Math.max(0,Math.min(100,x.score*10))+'%"></i></div></td><td class="rank-score">'+num(x.score)+'</td></tr>').join("")+'</tbody></table>':'<div class="empty section-card">'+h("rank.empty")+'</div>')+'<p class="hint">'+h("rank.help")+' '+h(r.metric==="overall"?"rank.overallHelp":"rank.rawHelp")+'</p>';
 }catch(e){if(token===rankRequest&&$("rank-results"))$("rank-results").innerHTML='<div class="empty">'+esc(errorText(e))+'</div>'}
}
function renderCompare(){
 const chosen=S.compare.map(id=>S.rows.find(r=>r.id===id)||null);
 const slots=S.compare.map((id,i)=>'<div class="compare-slot"><small>'+h("compare.slot",{number:num(i+1,0)})+'</small><select data-compare="'+i+'" aria-label="'+h("compare.slotLabel",{number:num(i+1,0)})+'">'+options([["",t("compare.select")],...S.rows.filter(r=>r.id===id||!S.compare.includes(r.id)).map(r=>[r.id,r.title+" ("+num(r.year,0)+")"])],id)+'</select><strong>'+num(overall(chosen[i]))+'</strong><small>'+esc(chosen[i]?profileName(profileOf(chosen[i])):"—")+'</small></div>').join("");
 function line(label,values){const finite=values.filter(v=>v!==null);const max=finite.length>1?Math.max(...finite):null;return '<tr><td class="criterion-label">'+esc(label)+'</td>'+values.map(v=>'<td class="'+(v!==null&&v===max?"best":"")+'"><div class="compare-score"><span>'+num(v,1)+'</span>'+(v!==null?'<div class="rank-bar"><i style="width:'+v*10+'%"></i></div>':"")+'</div></td>').join("")+'</tr>'}
 $("main").innerHTML='<div class="view-title"><div><h1>'+h("compare.title")+'</h1><p>'+h("compare.desc")+'</p></div></div><div class="compare-controls">'+slots+'</div>'+
 '<table class="compare-table"><colgroup><col style="width:37%"><col><col><col></colgroup><thead><tr><th>'+h("score.criterion")+'</th>'+chosen.map(r=>'<th>'+esc(r?.title??"—")+'</th>').join("")+'</tr></thead><tbody>'+line(t("score.overall"),chosen.map(r=>overall(r)))+S.criteria.map(c=>line(criterionLabel(c),chosen.map(r=>rated(r,c.code)))).join("")+'</tbody></table><p class="hint">'+h("compare.help")+'</p>';
}
function renderExport(){
 const ex=S.export;
 $("main").innerHTML='<div class="view-title"><div><h1>'+h("export.title")+'</h1><p>'+h("export.desc")+'</p></div></div><div class="section-card"><div class="filter-line"><label class="check-label"><input id="export-all" type="checkbox" '+(ex.all?"checked":"")+' > '+h("export.all")+'</label><label class="check-label"><input id="export-hide" type="checkbox" '+(ex.hide?"checked":"")+' > '+h("export.hide")+'</label><select id="export-format" aria-label="'+h("export.format")+'">'+options([["md","Markdown"],["json","JSON"],["csv","CSV"]],ex.format)+'</select></div><div class="filter-line"><button class="primary" data-action="export-save" id="export-save" disabled>'+h("export.save")+'</button><button data-action="export-copy" id="export-copy" disabled>'+h("export.copy")+'</button></div></div><textarea id="export-preview" readonly class="export-area" aria-label="'+h("export.preview")+'" placeholder="'+h("export.preparing")+'"></textarea>';refreshExport();
}
async function refreshExport(){
 const token=++exportRequest;S.export.content=null;
 try{const ex=S.export;const content=await call("export_preview",{review:ex.all?null:reviewPayload(),all:ex.all,format:ex.format,hide:ex.hide,locale:i18n.active});if(token!==exportRequest||S.tab!=="export")return;
 S.export.content=content;$("export-preview").value=content;$("export-save").disabled=false;$("export-copy").disabled=false;
 }catch(e){if(token===exportRequest&&$("export-preview"))$("export-preview").value=errorText(e)}
}
function dialog(title,body,actions){
 if(modalResolve)modalResolve("cancel");
 const d=$("dialog");$("dialog-content").innerHTML='<h2 id="dialog-title">'+esc(title)+'</h2><p>'+esc(body)+'</p><div class="dialog-actions">'+actions.map(([id,label,cls])=>'<button class="'+esc(cls??"")+'" data-action="dialog-choice" data-choice="'+esc(id)+'">'+esc(label)+'</button>').join("")+'</div>';
 if(!d.open)d.showModal();return new Promise(resolve=>{modalResolve=resolve});
}
function closeDialog(choice){const resolve=modalResolve;modalResolve=null;if($("dialog").open)$("dialog").close();resolve?.(choice)}
$("dialog").addEventListener("cancel",e=>{e.preventDefault();profileDraft=null;closeDialog("cancel")});
async function save(){
 if(!S.draft)return false;
 try{const review=reviewPayload();busy(true);const saved=await call("save_review",{review});
 const i=S.rows.findIndex(r=>r.id===saved.id);if(i<0)S.rows.push(saved);else S.rows[i]=saved;
 S.draft=normalize(saved);S.baseline=clone(S.draft);status(message("status.savedFilm",{title:saved.title}));render();return true;
 }catch(e){status(errorMessage(e),true);return false}finally{busy(false)}
}
async function guard(){
 if(!dirty())return true;
 const c=await dialog(t("status.unsavedTitle"),t("status.unsavedBody"),[["cancel",t("action.cancel"),"secondary"],["discard",t("status.discard"),"secondary"],["save",t("status.saveContinue"),"primary"]]);
 if(c==="save")return await save();return c==="discard";
}
async function selectFilm(id,metric="overall"){
 const r=S.rows.find(r=>r.id===id);if(!r)return;
 if(S.draft?.id===id){S.tab="edit";if(metric!=="overall")S.criterion=metric;S.inspector="notes";render();return}
 if(!await guard())return;load(r,metric);status(r.title);render();
}
async function makeNew(){
 if(!await guard())return;
 try{busy(true);S.draft=normalize(await call("new_review"));S.baseline=null;S.criterion="1.1";S.tab="edit";S.inspector="info";status(message("archive.new"));render();$("film-name")?.focus()}catch(e){status(errorMessage(e),true)}finally{busy(false)}
}
function showProfiles(){
 profileDraft=clone(S.weights);profileSelected=profileDraft.active_profile;renderProfiles();if(!$("dialog").open)$("dialog").showModal();
}
function renderProfiles(){
 const m=profileDraft.profiles[profileSelected]??{};
 $("dialog-content").innerHTML='<h2 id="dialog-title">'+h("profile.title")+'</h2><p>'+h("profile.desc")+'</p><div class="filter-line"><select id="profile-selected" aria-label="'+h("profile.weight")+'">'+options(Object.keys(profileDraft.profiles).map(p=>[p,profileName(p)]),profileSelected)+'</select><input id="profile-new" placeholder="'+h("profile.name")+'"><button data-action="profile-add">'+h("profile.add")+'</button></div><label class="check-label" style="margin-top:12px"><input id="profile-active" type="checkbox" '+(profileDraft.active_profile===profileSelected?"checked":"")+' > '+h("profile.active")+'</label><div class="weights-grid">'+S.criteria.map(c=>'<label class="weight-row"><span>'+esc(c.code+" "+criterionLabel(c))+'</span><input type="number" min="0" max="1000000" step="0.05" data-weight="'+esc(c.code)+'" value="'+(m[c.code]??1)+'"></label>').join("")+'</div><div class="dialog-actions"><button data-action="profile-reset">'+h("profile.default")+'</button><button data-action="profile-cancel">'+h("action.cancel")+'</button><button class="primary" data-action="profile-save">'+h("profile.save")+'</button></div>';
}
async function handle(action,el){
 if(S.busy)return;
 switch(action){
 case "retry":await init();break;
 case "tab":S.tab=el.dataset.tab;render();break;
 case "open":await selectFilm(el.dataset.id);break;
 case "rank-open":await selectFilm(el.dataset.id,S.rank.metric);break;
 case "new":await makeNew();break;
 case "save":await save();break;
 case "inspector":S.inspector=el.dataset.tab;renderInspector();break;
 case "toggle-score":{const c=el.dataset.code;const x=S.draft.ratings[c];x.score=x.score===null?5:null;selectCriterion(c);updateRow(c);break}
 case "suggest":try{S.draft.profile=await call("suggest_profile",{review:{...reviewPayload(),profile:null}});renderEditor();renderInspector();updateDirty()}catch(e){status(errorMessage(e),true)}break;
 case "remove":{const id=S.draft?.id;if(!id)return;const c=await dialog(t("archive.removeTitle"),t("archive.removeBody"),[["cancel",t("action.cancel"),"secondary"],["remove",t("archive.remove"),"danger"]]);if(c!=="remove")break;try{busy(true);await call("remove_review",{id});S.rows=S.rows.filter(r=>r.id!==id);S.compare=S.compare.map(x=>x===id?"":x);if(S.rows.length)load(S.rows[0]);else{S.draft=null;S.baseline=null}status(message("archive.removed"));render()}catch(e){status(errorMessage(e),true)}finally{busy(false)}break}
 case "folder":try{await call("open_archive_folder")}catch(e){status(errorMessage(e),true)}break;
 case "rank-dir":S.rank.ascending=el.dataset.dir==="up";renderRanking();break;
 case "rank-clear":S.rank={...S.rank,query:"",genre:"",year:null,profile:""};renderRanking();break;
 case "export-save":if(S.export.content!==null)try{const path=await call("export_save",{content:S.export.content,format:S.export.format,locale:i18n.active});if(path)status(message("export.done",{path}))}catch(e){status(errorMessage(e),true)}break;
 case "export-copy":if(S.export.content!==null){try{await navigator.clipboard.writeText(S.export.content);status(message("export.copied"))}catch{const area=$("export-preview");area.focus();area.select();if(document.execCommand("copy"))status(message("export.copied"));else status(message("export.manual"))}}break;
 case "dialog-choice":closeDialog(el.dataset.choice);break;
 case "profiles":showProfiles();break;
 case "settings":renderSettings();$("dialog").showModal();break;
 case "profile-add":{const p=$("profile-new").value.trim();if(!p||has(profileDraft.profiles,p)||["__proto__","constructor","prototype"].includes(p)){status(message("error.duplicateProfile"),true);break}profileDraft.profiles[p]={};profileSelected=p;renderProfiles();break}
 case "profile-reset":profileDraft.profiles[profileSelected]={};renderProfiles();break;
 case "profile-cancel":profileDraft=null;closeDialog("cancel");break;
 case "profile-save":try{for(const m of Object.values(profileDraft.profiles))for(const v of Object.values(m))if(!Number.isFinite(v)||v<0||v>1000000)throw message("error.weight");busy(true);S.weights=await call("save_weights",{weights:profileDraft});profileDraft=null;closeDialog("save");status(message("profile.saved"));render()}catch(e){status(errorMessage(e),true)}finally{busy(false)}break;
 }
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(b){handle(b.dataset.action,b).catch(err=>status(errorMessage(err),true));return}const row=e.target.closest("[data-criterion]");if(row&&!e.target.matches("input"))selectCriterion(row.dataset.criterion)});
document.addEventListener("keydown",e=>{
 if(e.target.matches(".criterion")&&(e.key==="Enter"||e.key===" ")){e.preventDefault();selectCriterion(e.target.dataset.criterion)}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="s"&&!$("dialog").open){e.preventDefault();if(!S.busy)save()}
});
document.addEventListener("pointerdown",e=>{if(e.target.dataset.score)selectCriterion(e.target.dataset.score)});
document.addEventListener("input",e=>{
 const t=e.target;
 if(t.id==="archive-search"){S.archiveQuery=t.value;renderArchive();return}
 if(t.id==="rank-query"){S.rank.query=t.value;refreshRanking();return}
 if(t.dataset.weight&&profileDraft){const n=t.value===""?NaN:Number(t.value);profileDraft.profiles[profileSelected][t.dataset.weight]=n;return}
 if(!S.draft)return;
 if(t.dataset.score){S.draft.ratings[t.dataset.score].score=Number(t.value);updateRow(t.dataset.score);return}
 switch(t.id){
 case "criterion-note":S.draft.ratings[S.criterion].note=optional(t.value);updateRow(S.criterion);break;
 case "general-note":S.draft.summary=optional(t.value);updateDirty();break;
 case "film-name":S.draft.title=t.value;updateHeading();break;
 case "film-year":S.draft.year=t.value;updateHeading();break;
 case "film-date":S.draft.watched_date=t.value;$("film-date-local").textContent=i18n.date(t.value);updateDirty();break;
 case "film-genres":S.draft.genres=parseGenres(t.value);updateHeading();break;
 }
});
document.addEventListener("change",e=>{
 const t=e.target;switch(t.id){
 case "language":changeLanguage(t.value);break;
 case "archive-genre":S.archiveGenre=t.value;renderArchive();break;
 case "archive-sort":S.archiveSort=t.value;renderArchive();break;
 case "rank-metric":S.rank.metric=t.value;refreshRanking();break;
 case "rank-genre":S.rank.genre=t.value;refreshRanking();break;
 case "rank-year":S.rank.year=t.value?Number(t.value):null;refreshRanking();break;
 case "rank-profile":S.rank.profile=t.value;refreshRanking();break;
 case "review-profile":case "info-profile":if(S.draft){S.draft.profile=t.value;renderEditor();renderInspector();updateDirty()}break;
 case "spoilers":if(S.draft){S.draft.contains_spoilers=t.checked;updateDirty()}break;
 case "export-all":S.export.all=t.checked;renderExport();break;
 case "export-hide":S.export.hide=t.checked;renderExport();break;
 case "export-format":S.export.format=t.value;renderExport();break;
 case "profile-selected":profileSelected=t.value;renderProfiles();break;
 case "profile-active":if(t.checked)profileDraft.active_profile=profileSelected;else t.checked=true;break;
 default:if(t.dataset.compare!==undefined){S.compare[Number(t.dataset.compare)]=t.value;renderCompare()}
 }
});
if(desktop){
 try{
 const win=window.__TAURI__.window.getCurrentWindow();
 win.onCloseRequested(async e=>{e.preventDefault();try{if(S.busy)return;if(profileDraft){const c=await dialog(t("profile.unsavedTitle"),t("profile.unsavedBody"),[["cancel",t("action.cancel")],["discard",t("action.continue"),"primary"]]);if(c!=="discard"){renderProfiles();$("dialog").showModal();return}profileDraft=null}if(await guard())await win.destroy()}catch(error){status(errorMessage(error),true)}}).catch(e=>status(message("error.closeGuard",{detail:String(e)}),true));
 }catch(e){status(message("error.closeGuard",{detail:String(e)}),true)}
}else{window.addEventListener("beforeunload",e=>{if(dirty()){e.preventDefault();e.returnValue=""}})}
// Resize without changing archive data. Keep at least 470px for the center.
let drag=null;
function resizePanel(side,desired){
 const w=$("workspace"), width=w.clientWidth;
 const other=side==="left"?($("inspector").offsetWidth||0):$("archive").offsetWidth;
 const min=side==="left"?170:255,max=Math.max(min,width-other-470);
 w.style.setProperty(side==="left"?"--left-width":"--right-width",Math.max(min,Math.min(max,desired))+"px");
}
document.addEventListener("pointerdown",e=>{
 const side=e.target.dataset.resize;if(!side)return;
 const panel=$(side==="left"?"archive":"inspector");
 drag={side,x:e.clientX,start:panel.offsetWidth,handle:e.target};
 e.target.setPointerCapture(e.pointerId);e.target.classList.add("dragging");e.preventDefault();
});
document.addEventListener("pointermove",e=>{if(drag)resizePanel(drag.side,drag.start+(e.clientX-drag.x)*(drag.side==="left"?1:-1))});
function endDrag(){if(drag){drag.handle.classList.remove("dragging");drag=null}}
document.addEventListener("pointerup",endDrag);document.addEventListener("pointercancel",endDrag);
document.addEventListener("keydown",e=>{const side=e.target.dataset.resize;if(side&&["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();resizePanel(side,$(side==="left"?"archive":"inspector").offsetWidth+(e.key==="ArrowRight"?12:-12)*(side==="left"?1:-1))}});
window.addEventListener("resize",()=>{for(const v of ["--left-width","--right-width"])$("workspace").style.removeProperty(v)});
localizeStatic();
localizeNativeMenu();
init();
