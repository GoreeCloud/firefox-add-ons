const {test}=require("node:test"), assert=require("node:assert/strict"), C=require("../core.js");
test("starter library is valid",()=>{assert.equal(C.starters.length,6);C.starters.forEach(p=>assert.deepEqual(C.normalize(p),p));});
test("variables deduplicate and render literally",()=>{assert.deepEqual(C.variables("{{topic}} {{topic}} {{other}}"),["topic","other"]);assert.equal(C.fill("{{topic}} {{other}}",{topic:"$& <script>"}),"$& <script> {{other}}");});
test("search includes tags and favorites",()=>{assert.equal(C.filter(C.starters,"research","",false).length,1);assert.equal(C.filter(C.starters,"","",true).length,0);});
test("backup roundtrip and duplicate IDs",()=>{assert.deepEqual(C.parseBackup(C.backup(C.starters)),C.starters);assert.notEqual(C.parseBackup(C.backup([C.starters[0],C.starters[0]]))[1].id,C.starters[0].id);});
test("rejects malformed and oversize data",()=>{assert.throws(()=>C.parseBackup('{"version":1,"prompts":[]}'));assert.throws(()=>C.parseBackup("x".repeat(1048577)));assert.throws(()=>C.normalize({title:"",body:"test"}));assert.throws(()=>C.normalize({title:"x",body:"x".repeat(20001)}));});

test("stale edits and deletion cannot overwrite concurrent changes",()=>{
 const old=C.starters[0], changed={...old,title:"Changed"};
 const next=C.mutate(C.starters,{kind:"edit",expected:old,prompt:changed});
 assert.throws(()=>C.mutate(next,{kind:"edit",expected:old,prompt:{...old,title:"Stale"}}),/another tab/);
 assert.throws(()=>C.mutate(next,{kind:"delete",expected:old}),/another tab/);
 assert.throws(()=>C.mutate(next,{kind:"replace",expected:C.starters,prompts:[]}),/another tab/);
 assert.equal(next[0].title,"Changed");
});
test("serialized writer preserves simultaneous independent changes and survives rejected edits",async()=>{
 let raw;
 const storage={async get(k){await new Promise(r=>setTimeout(r,2));return {[k]:raw};},async set(v){await new Promise(r=>setTimeout(r,2));raw=structuredClone(v.key);}};
 const write=C.writer(storage,"key");
 const a={id:"a",title:"A",body:"One"},b={id:"b",title:"B",body:"Two"};
 await Promise.all([write({kind:"create",prompt:a}),write({kind:"create",prompt:b})]);
 assert.ok(raw.some(p=>p.id==="a"));assert.ok(raw.some(p=>p.id==="b"));
 await assert.rejects(write({kind:"create",prompt:a}));
 await write({kind:"favorite",id:"a"});
 assert.equal(raw.find(p=>p.id==="a").favorite,true);
});
test("reject corrupt storage and preserve backup recoverability",()=>{
 assert.throws(()=>C.library([C.starters[0],C.starters[0]]),/duplicate/);
 assert.throws(()=>C.library(null),/Invalid stored/);
 const large=Array.from({length:60},(_,i)=>({id:"p"+i,title:"Large",body:"x".repeat(20000),tags:[],favorite:false}));
 assert.throws(()=>C.backup(large),/backup limit/);
 assert.deepEqual(C.parseBackup(C.backup(C.starters)),C.starters);
});
