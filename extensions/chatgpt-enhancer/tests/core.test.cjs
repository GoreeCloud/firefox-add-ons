const {test}=require("node:test"), assert=require("node:assert/strict"), C=require("../core.js");
test("starter library is valid",()=>{assert.equal(C.starters.length,6);C.starters.forEach(p=>assert.deepEqual(C.normalize(p),p));});
test("variables deduplicate and render literally",()=>{assert.deepEqual(C.variables("{{topic}} {{topic}} {{other}}"),["topic","other"]);assert.equal(C.fill("{{topic}} {{other}}",{topic:"$& <script>"}),"$& <script> {{other}}");});
test("search includes tags and favorites",()=>{assert.equal(C.filter(C.starters,"research","",false).length,1);assert.equal(C.filter(C.starters,"","",true).length,0);});
test("backup roundtrip and duplicate IDs",()=>{assert.deepEqual(C.parseBackup(C.backup(C.starters)),C.starters);assert.notEqual(C.parseBackup(C.backup([C.starters[0],C.starters[0]]))[1].id,C.starters[0].id);});
test("rejects malformed and oversize data",()=>{assert.throws(()=>C.parseBackup('{"version":1,"prompts":[]}'));assert.throws(()=>C.parseBackup("x".repeat(1048577)));assert.throws(()=>C.normalize({title:"",body:"test"}));assert.throws(()=>C.normalize({title:"x",body:"x".repeat(20001)}));});
