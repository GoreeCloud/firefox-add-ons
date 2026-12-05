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
 const storage={async get(k){await new Promise(r=>setTimeout(r,2));return {key:raw};},async set(v){await new Promise(r=>setTimeout(r,2));raw=structuredClone(v.key);}};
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

test("legacy snippets retain content, preserve empty library and never import drafts",()=>{
 const legacy={snippets:[{id:"old",name:"Original",body:"Keep this exactly",tags:["Private"]}],draftRecovery:true};
 const input={[C.LEGACY]:legacy,"gcce.drafts.v1":{"secret":"not imported"}};
 const original=structuredClone(input);
 const result=C.fromStorage(input,"new");
 assert.deepEqual(result,[{id:"legacy-1",title:"Original",body:"Keep this exactly",tags:["Private"],favorite:false,pinned:false,folder:""}]);
 assert.deepEqual(input,original);
 assert.deepEqual(C.fromStorage({...input,new:[]},"new"),[]);
 assert.deepEqual(C.fromStorage({[C.LEGACY]:{snippets:[]}},"new"),[]);
 const envelope={formatVersion:1,product:"GoreeCloud ChatGPT Enhancer",geckoId:"chatgpt-enhancer@goreecloud.com",settings:legacy};
 assert.deepEqual(C.parseBackup(JSON.stringify(envelope)),result);
 assert.throws(()=>C.parseBackup(JSON.stringify({...envelope,geckoId:"other"})));
 assert.throws(()=>C.legacySnippets({snippets:[{name:"bad",body:""}]}));
});
test("first mutation retains legacy prompts and never overwrites legacy keys",async()=>{
 const data={[C.LEGACY]:{snippets:[{name:"Old",body:"Legacy body"}]},"gcce.drafts.v1":{"secret":"retain"}};
 const original=structuredClone(data);
 const storage={async get(){return structuredClone(data)},async set(v){Object.assign(data,structuredClone(v))}};
 const write=C.writer(storage,"new");
 await write({kind:"create",prompt:{id:"fresh",title:"Fresh",body:"New prompt"}});
 assert.equal(data.new.length,2);
 assert.equal(data.new[1].body,"Legacy body");
 assert.deepEqual(data[C.LEGACY],original[C.LEGACY]);
 assert.deepEqual(data["gcce.drafts.v1"],original["gcce.drafts.v1"]);
});

test("pin prioritizes filtered results and older backups default to unpinned",()=>{
 const p=C.starters[4];const next=C.mutate(C.starters,{kind:"pin",id:p.id,pinned:true});
 assert.equal(C.filter(next,"","",false)[0].id,p.id);
 assert.equal(C.parseBackup(C.backup(next)).find(x=>x.id===p.id).pinned,true);
 assert.equal(C.normalize({title:"old",body:"old",id:"old"}).pinned,false);
 assert.equal(C.mutate(next,{kind:"pin",id:p.id,pinned:false}).find(x=>x.id===p.id).pinned,false);
});
test("duplicate preserves content but creates independent unpinned ID",()=>{
 const p={...C.starters[0],favorite:true,pinned:true};
 const next=C.mutate([p],{kind:"duplicate",expected:p});
 assert.notEqual(next[0].id,p.id);assert.equal(next[0].body,p.body);
 assert.equal(next[0].favorite,false);assert.equal(next[0].pinned,false);
 assert.deepEqual(next[1],p);
 assert.throws(()=>C.mutate([{...p,title:"Updated"}],{kind:"duplicate",expected:p}),/another tab/);
});
test("merge preserves existing items, skips identical IDs, remaps conflicting IDs",()=>{
 const p=C.starters[0], conflicting={...p,body:"Different body"};
 const next=C.mutate([p],{kind:"merge",prompts:[conflicting,C.starters[1]]});
 assert.equal(next.length,3);assert.deepEqual(next[2],p);
 assert.notEqual(next[0].id,p.id);assert.equal(next[0].body,"Different body");
 assert.equal(C.mutate([p],{kind:"merge",prompts:[p]}).length,1);
});

test("nested folder paths normalize, group descendants and roundtrip",()=>{
 const a=C.normalize({...C.starters[0],folder:" Work / Reviews "});
 const b=C.normalize({...C.starters[1],folder:"Work/Design"});
 const c=C.starters[2];
 assert.equal(a.folder,"Work/Reviews");
 assert.deepEqual(C.folders([a,b,c]),["Work","Work/Design","Work/Reviews"]);
 assert.equal(C.filter([a,b,c],"","",false,"Work").length,2);
 assert.deepEqual(C.filter([a,b,c],"","",false,""),[c]);
 assert.deepEqual(C.parseBackup(C.backup([a,b,c])),[a,b,c]);
 for(const path of ["../Work","Work//Design","Work/","a/b/c/d/e/f/g","bad\u0000path"])assert.throws(()=>C.folderPath(path));
});
