const {test}=require("node:test"), assert=require("node:assert/strict"), C=require("../core.js");
test("starter library is valid",()=>{assert.equal(C.starters.length,1);assert.equal(C.starters[0].title,"Continue with advanced autonomy.");assert.equal(C.starters[0].body,"Continue with advanced autonomy.");C.starters.forEach(p=>assert.deepEqual(C.normalize(p),p));});
test("variables deduplicate and render literally",()=>{assert.deepEqual(C.variables("{{topic}} {{topic}} {{other}}"),["topic","other"]);assert.equal(C.fill("{{topic}} {{other}}",{topic:"$& <script>"}),"$& <script> {{other}}");});
test("search includes tags and favorites",()=>{assert.equal(C.filter(C.starters,"","Autonomy",false).length,1);assert.equal(C.filter(C.starters,"","",true).length,0);});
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
 assert.equal(data.new.length,2+C.starters.length);
 assert.equal(data.new[1].body,"Legacy body");
 assert.deepEqual(data[C.LEGACY],original[C.LEGACY]);
 assert.deepEqual(data["gcce.drafts.v1"],original["gcce.drafts.v1"]);
});

test("pin prioritizes filtered results and older backups default to unpinned",()=>{
 const p=C.previousStarters[4];const next=C.mutate(C.previousStarters,{kind:"pin",id:p.id,pinned:true});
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
 const next=C.mutate([p],{kind:"merge",prompts:[conflicting,C.previousStarters[1]]});
 assert.equal(next.length,3);assert.deepEqual(next[2],p);
 assert.notEqual(next[0].id,p.id);assert.equal(next[0].body,"Different body");
 assert.equal(C.mutate([p],{kind:"merge",prompts:[p]}).length,1);
});

test("nested folder paths normalize, group descendants and roundtrip",()=>{
 const a=C.normalize({...C.starters[0],folder:" Work / Reviews "});
 const b=C.normalize({...C.previousStarters[1],folder:"Work/Design"});
 const c=C.normalize({...C.previousStarters[2],folder:""});
 assert.equal(a.folder,"Work/Reviews");
 assert.deepEqual(C.folders([a,b,c]),["Work","Work/Design","Work/Reviews"]);
 assert.equal(C.filter([a,b,c],"","",false,"Work").length,2);
 assert.deepEqual(C.filter([a,b,c],"","",false,""),[c]);
 assert.deepEqual(C.parseBackup(C.backup([a,b,c])),[a,b,c]);
 for(const path of ["../Work","Work//Design","Work/","a/b/c/d/e/f/g","bad\u0000path"])assert.throws(()=>C.folderPath(path));
});

test("reading defaults enable both while preserving explicit opt-outs",()=>{
 assert.deepEqual(C.preferences(undefined),{wide:true,wrap:true,projectEditor:true});
 assert.deepEqual(C.preferences({wide:false}),{wide:false,wrap:true,projectEditor:true});
 assert.deepEqual(C.preferences({wide:true,wrap:false}),{wide:true,wrap:false,projectEditor:true});
});
test("one-time starter migration removes exact retired defaults and preserves modified and custom prompts",()=>{
 const edited={...C.retiredStarters[1],body:"My custom writing prompt"};
 const custom=C.normalize({id:"mine",title:"My prompt",body:"Private custom text"});
 const pinned={...C.retiredStarters[2],pinned:true};
 const data={key:[C.retiredStarters[0],edited,pinned,custom]};
 const snapshot=structuredClone(data);
 const next=C.upgradeCatalog(data,"key");
 assert.equal(next.length,3+C.starters.length);
 assert.ok(!next.some(p=>p.id===C.retiredStarters[0].id));
 assert.deepEqual(next.slice(0,3),[edited,pinned,custom]);
 assert.deepEqual(data,snapshot);
 assert.equal(C.upgradeCatalog({key:[],[C.STARTER_REV]:true},"key").length,0);
 assert.equal(C.upgradeCatalog({key:[]},"key").length,C.starters.length);
});
test("serialized initialization persists once; deleted new defaults never reappear",async()=>{
 const data={key:[C.retiredStarters[0]]};let writes=0;
 const storage={async get(){return structuredClone(data)},async set(v){writes++;Object.assign(data,structuredClone(v))}};
 const write=C.writer(storage,"key");
 const [a,b]=await Promise.all([write({kind:"initialize"}),write({kind:"initialize"})]);
 assert.deepEqual(a,b);assert.equal(writes,1);
 await write({kind:"delete",expected:a[0]});
 assert.equal((await write({kind:"initialize"})).length,C.starters.length-1);
 assert.ok(!data.key.some(p=>p.id===a[0].id));
 assert.equal(writes,2);
});
test("concurrent independent preference changes preserve both explicit values",async()=>{
 const data={};const storage={async get(){return structuredClone(data)},async set(v){Object.assign(data,structuredClone(v))}};
 const write=C.writer(storage,"key");
 await Promise.all([write({kind:"preference",key:"wide",value:false}),write({kind:"preference",key:"wrap",value:false})]);
 assert.deepEqual(data[C.PREF],{wide:false,wrap:false,projectEditor:true});assert.equal(data.key,undefined);
 await assert.rejects(write({kind:"preference",key:"other",value:true}));
});
test("over-capacity starter migration fails without modifying stored library",async()=>{
 const data={key:Array.from({length:500},(_,i)=>C.normalize({id:"custom-"+i,title:"Custom",body:"Keep"}))};
 let wrote=false;const write=C.writer({async get(){return data},async set(){wrote=true}},"key");
 await assert.rejects(write({kind:"initialize"}),/limit/);
 assert.equal(wrote,false);assert.equal(data.key.length,500);
});

test("project editor preference defaults on and honors opt-out",async()=>{
 assert.equal(C.preferences(undefined).projectEditor,true);
 assert.equal(C.preferences({projectEditor:false}).projectEditor,false);
 const data={};const storage={async get(){return structuredClone(data)},async set(v){Object.assign(data,structuredClone(v))}};
 const write=C.writer(storage,"key");
 await Promise.all([write({kind:"preference",key:"wide",value:false}),write({kind:"preference",key:"projectEditor",value:false})]);
 assert.deepEqual(data[C.PREF],{wide:false,wrap:true,projectEditor:false});
});

function backgroundFixture({reply=true,noReply=false,fail=false,activeTab={id:7},badgeFails=false,createTab=false}={}){
 const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
 const listeners={},data={},calls=[];let reads=0,writes=0;
 const browser={
  runtime:{id:"chatgpt-enhancer@goreecloud.com",onMessage:{addListener(fn){listeners.message=fn;}}},
  action:{onClicked:{addListener(fn){listeners.action=fn;}},
   async setBadgeText(value){calls.push(["badge",structuredClone(value)]);if(badgeFails)throw Error("Closed tab");},
   async setTitle(value){calls.push(["title",structuredClone(value)]);}},
  tabs:{
   async query(){return activeTab?[activeTab]:[];},
   async sendMessage(id,message,options){calls.push(["message",id,structuredClone(message),structuredClone(options)]);if(fail)throw Error("No receiver");return noReply?undefined:reply;},
   async create(options){if(createTab){calls.push(["create",structuredClone(options)]);return {id:42};}calls.push(["unexpected tab creation"]);throw Error("Unexpected tab creation");}
  },
  commands:{onCommand:{addListener(fn){listeners.command=fn;}}},
  storage:{local:{async get(){reads++;return structuredClone(data);},async set(v){writes++;Object.assign(data,structuredClone(v));}}}
 };
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../background.js"),"utf8"),{browser,GCEnhancer:C,URL,setTimeout:fn=>fn()});
 return {message:listeners.message,action:listeners.action,command:listeners.command,calls,data,counts:()=>({reads,writes})};
}
const trustedSender={id:"chatgpt-enhancer@goreecloud.com",frameId:0,url:"https://chatgpt.com/c/fixture"};
test("background rejects foreign IDs, frames, origins and malformed senders before storage access",async()=>{
 const b=backgroundFixture(),op={type:"gc-library-mutate",op:{kind:"initialize"}};
 for(const sender of [
  undefined,null,{}, {...trustedSender,id:"unrelated@example.invalid"},
  {...trustedSender,frameId:1},{...trustedSender,frameId:undefined},
  {...trustedSender,url:"https://chatgpt.com.example.invalid/"},
  {...trustedSender,url:"http://chatgpt.com/"},
  {...trustedSender,url:"https://example.invalid/?site=chatgpt.com"},
  {...trustedSender,url:"about:blank"},{...trustedSender,url:"not a URL"},
  {...trustedSender,url:"moz-extension://synthetic/"}
 ]){
  const r=await b.message(op,sender);assert.equal(r.ok,false);assert.equal(r.error,"Unauthorized library request");
 }
 assert.equal(b.message({type:"unknown"},trustedSender),undefined);
 assert.equal(b.message(null,trustedSender),undefined);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
test("background allows scoped top-frame request and rejects invalid mutations without writes",async()=>{
 const b=backgroundFixture(),send=op=>b.message({type:"gc-library-mutate",op},trustedSender);
 assert.equal((await send({kind:"initialize"})).prompts.length,1);
 const snapshot=structuredClone(b.data),before=b.counts().writes;
 for(const op of [null,{}, {kind:"unknown"},{kind:"preference",key:"__proto__",value:true},
  {kind:"preference",key:"wide",value:"false"},{kind:"create",prompt:{id:"bad",title:"",body:"x"}}]){
  assert.equal((await send(op)).ok,false);assert.equal(b.counts().writes,before);assert.deepEqual(b.data,snapshot);
 }
 assert.equal((await send({kind:"preference",key:"wide",value:false})).prefs.wide,false);
 assert.equal(b.counts().writes,before+1);
});
test("imports discard unexpected prototype keys and preserve literal markup as text",()=>{
 const prompt=JSON.parse('{"id":"safe","title":"Example","body":"<img src=x onerror=alert(1)>","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
 const [p]=C.parseBackup(JSON.stringify({format:"goreecloud-chatgpt-prompts",version:1,prompts:[prompt]}));
 assert.deepEqual(Object.keys(p).sort(),["body","favorite","folder","id","pinned","tags","title"]);
 assert.equal(p.body,prompt.body);assert.equal(Object.prototype.polluted,undefined);
 assert.equal(C.fill("{{constructor}} {{topic}}",Object.create({constructor:"inherited",topic:"inherited"})),"{{constructor}} {{topic}}");
});
test("backup cap measures UTF-8 bytes and storage-write failure does not poison queue",async()=>{
 const text="😀".repeat(300000);assert.ok(text.length<1048576);
 assert.throws(()=>C.parseBackup(text),/1 MiB/);
 const data={};let fail=true;
 const storage={async get(){return structuredClone(data);},async set(v){if(fail){fail=false;throw Error("Synthetic quota failure");}Object.assign(data,structuredClone(v));}};
 const write=C.writer(storage,"new");
 await assert.rejects(write({kind:"create",prompt:{id:"failed",title:"Failed",body:"Not stored"}}),/quota/);
 assert.deepEqual(data,{});
 await write({kind:"create",prompt:{id:"ok",title:"Recovered",body:"Stored"}});
 assert.ok(data.new.some(p=>p.id==="ok"));assert.ok(!data.new.some(p=>p.id==="failed"));
});

test("shortcut and toolbar acknowledge only top-frame delivery and clear badge on success",async()=>{
 const b=backgroundFixture();
 await b.command("toggle-library");
 await b.action({id:9});
 assert.deepEqual(b.calls,[
  ["message",7,{type:"gc-toggle-library"},{frameId:0}],
  ["badge",{tabId:7,text:""}],["title",{tabId:7,title:"ChatGPT Enhancer"}],
  ["message",9,{type:"gc-toggle-library"},{frameId:0}],
  ["badge",{tabId:9,text:""}],["title",{tabId:9,title:"ChatGPT Enhancer"}]
 ]);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
test("shortcut failure is visible and never opens duplicate tabs",async()=>{
 for(const options of [{fail:true},{noReply:true},{reply:false},{reply:null},{reply:0}]){
  const b=backgroundFixture(options);await b.command("toggle-library");
  assert.equal(b.calls.length,3);
  assert.deepEqual(b.calls[1],["badge",{tabId:7,text:"!"}]);
  assert.match(b.calls[2][1].title,/check site access, then refresh/);
  assert.deepEqual(b.counts(),{reads:0,writes:0});
 }
});
test("shortcut handles missing or closed tab and unrelated commands",async()=>{
 const b=backgroundFixture({activeTab:null});await b.command("toggle-library");await b.action({});await b.command("unrelated");assert.deepEqual(b.calls,[]);
 const closed=backgroundFixture({fail:true,badgeFails:true});await closed.command("toggle-library");assert.equal(closed.calls.length,2);
});

test("instruction formatting preserves text, fenced code and meaningful trailing spaces",()=>{
 const fence=String.fromCharCode(96).repeat(3);
 const input="\nMission  \r\n\r\n\r\n# Rules\r\n- Keep all constraints\r\n## Example\r\n"+fence+"js\n  keep();  \n\n\n"+fence+"\n\n\nEnd\n\n";
 const want="Mission  \n\n# Rules\n- Keep all constraints\n\n## Example\n"+fence+"js\n  keep();  \n\n\n"+fence+"\n\nEnd";
 assert.equal(C.formatInstructions(input),want);
 assert.equal(C.formatInstructions(want),want);
 assert.equal(C.formatInstructions("x".repeat(8001)).length,8001);
 assert.equal(C.formatInstructions(fence+"\n\n\n"),fence+"\n\n\n");
});
test("revision prompt and cap preserve original text and honor smaller native limit",()=>{
 assert.equal(C.instructionLimit(-1),8000);
 assert.equal(C.instructionLimit(9000),8000);
 assert.equal(C.instructionLimit(4000),4000);
 assert.equal(C.instructionLimit(0),0);
 const text="Keep all rules, including 😀.";
 const prompt=C.instructionRevisionPrompt(text,4000);
 assert.ok(prompt.includes(text));assert.match(prompt,/4000 UTF-16/);
 assert.match(prompt,/instead of pretending/);
});
test("composer shortcuts select an adjacent non-overlapping placement",()=>{
 const right={left:100,right:400,top:400,bottom:480,width:300,height:80};
 assert.deepEqual(C.dockPosition(right,1000,700,94,44),{left:408,top:436,placement:"right"});
 const left={left:300,right:790,top:300,bottom:380,width:490,height:80};
 assert.equal(C.dockPosition(left,800,600,94,44).placement,"left");
 const narrow={left:8,right:352,top:450,bottom:530,width:344,height:80};
 assert.deepEqual(C.dockPosition(narrow,360,600,94,44),{left:258,top:398,placement:"above"});
 assert.equal(C.dockPosition({...narrow,top:8,bottom:592,height:584},360,600,94,44),null);
 assert.equal(C.dockPosition({...narrow,top:650,bottom:730},360,600,94,44),null);
});
test("Temporary Chat opens exactly the founder-provided URL without native control messages",async()=>{
 const b=backgroundFixture({createTab:true});
 await b.command("start-temporary-chat");
 assert.deepEqual(b.calls,[["create",{url:"https://chatgpt.com/?temporary-chat=true",active:true}]]);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
test("Temporary Chat rejects foreign senders and ignores caller-provided destination",async()=>{
 const b=backgroundFixture({createTab:true});
 const request={type:"gc-start-temporary-chat",url:"https://example.invalid/"};
 for(const sender of [null,{...trustedSender,frameId:1},{...trustedSender,url:"https://example.invalid/"}]){
  assert.equal((await b.message(request,sender)).ok,false);
 }
 assert.deepEqual(b.calls,[]);
 const result=await b.message(request,trustedSender);
 assert.equal(result.ok,true);assert.equal(result.opened,true);
 assert.deepEqual(b.calls,[["create",{url:"https://chatgpt.com/?temporary-chat=true",active:true}]]);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
test("Temporary Chat reports a failed tab creation without retrying",async()=>{
 const b=backgroundFixture();
 const result=await b.message({type:"gc-start-temporary-chat"},trustedSender);
 assert.equal(result.ok,false);
 assert.equal(b.calls.length,1);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
test("obsolete Locked chats command is inert",async()=>{
 const b=backgroundFixture();await b.command("open-locked-chats");assert.deepEqual(b.calls,[]);
});

test("V3 replaces untouched long autonomy text and removes only exact retired V2 defaults",()=>{
 const edited={...C.previousStarters[1],body:"My wording"};
 const pinned={...C.previousStarters[2],pinned:true};
 const favorite={...C.previousStarters[3],favorite:true};
 const custom=C.normalize({id:"custom",title:"Mine",body:"Private text"});
 const autonomy={...C.previousStarters[0],pinned:true};
 const data={key:[autonomy,edited,pinned,favorite,custom,...C.previousStarters.slice(4)],[C.PREVIOUS_REV]:true};
 const before=structuredClone(data);
 const next=C.upgradeCatalog(data,"key");
 assert.deepEqual(next,[{...autonomy,title:"Continue with advanced autonomy.",body:"Continue with advanced autonomy."},edited,pinned,favorite,custom]);
 assert.deepEqual(data,before);
});
test("V3 preserves an edited autonomy prompt and does not resurrect a deleted one",()=>{
 const custom={...C.previousStarters[0],body:"My customized autonomy",title:"My title",folder:"Personal"};
 assert.deepEqual(C.upgradeCatalog({key:[custom,...C.previousStarters.slice(1)],[C.PREVIOUS_REV]:true},"key"),[custom]);
 assert.deepEqual(C.upgradeCatalog({key:[],[C.PREVIOUS_REV]:true},"key"),[]);
});
test("V3 initializes fresh and persists migration once without reseeding on downgrade",async()=>{
 const data={key:structuredClone(C.previousStarters),[C.PREVIOUS_REV]:true};let writes=0;
 const write=C.writer({async get(){return structuredClone(data)},async set(v){writes++;Object.assign(data,structuredClone(v))}},"key");
 assert.deepEqual(await write({kind:"initialize"}),C.starters);
 assert.deepEqual(await write({kind:"initialize"}),C.starters);
 assert.equal(writes,1);assert.equal(data[C.PREVIOUS_REV],true);assert.equal(data[C.STARTER_REV],true);
 await write({kind:"delete",expected:data.key[0]});
 assert.deepEqual(await write({kind:"initialize"}),[]);
 assert.deepEqual(C.upgradeCatalog({},"key"),C.starters);
});

test("revision handoff is scoped, bounded and never stored or submitted",async()=>{
 const b=backgroundFixture({createTab:true,reply:"inserted"});
 const request={type:"gc-start-revision",text:"Keep every constraint.",limit:8000};
 assert.equal((await b.message(request,{...trustedSender,frameId:1})).ok,false);
 assert.equal((await b.message({...request,limit:8001},trustedSender)).ok,false);
 assert.equal((await b.message({...request,text:""},trustedSender)).ok,false);
 assert.deepEqual(b.calls,[]);
 assert.equal((await b.message(request,trustedSender)).ok,true);
 assert.deepEqual(b.calls[0],["create",{url:"https://chatgpt.com/?temporary-chat=true",active:true}]);
 assert.equal(b.calls[1][0],"message");assert.equal(b.calls[1][1],42);
 assert.equal(b.calls[1][2].type,"gc-revision-draft");
 assert.match(b.calls[1][2].text,/Keep every constraint/);
 assert.deepEqual(b.calls[1][3],{frameId:0});assert.equal(b.calls.length,2);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
test("revision handoff stops on blocked destination",async()=>{
 const b=backgroundFixture({createTab:true,reply:"blocked"});
 const r=await b.message({type:"gc-start-revision",text:"Rules",limit:8000},trustedSender);
 assert.equal(r.ok,false);assert.equal(r.opened,true);assert.equal(b.calls.length,2);
 assert.deepEqual(b.counts(),{reads:0,writes:0});
});
