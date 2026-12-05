/* SPDX-License-Identifier: MIT */
(function (root) {
  "use strict";
  const MAX = 500, LIMIT = 20000, LEGACY = "gcce.settings.v1";
  const starters = [
    ["Explain clearly", "Learning", "Explain {{topic}} in plain language. Give an example, then check my understanding."],
    ["Improve writing", "Writing", "Improve the clarity and flow of this text without changing its meaning:\n{{text}}"],
    ["Code review", "Development", "Review this {{language}} code for correctness, security, and maintainability. Prioritize findings and suggest tests.\n{{code}}"],
    ["Project plan", "Planning", "Create an actionable plan for {{goal}}. Include dependencies, milestones, risks, and acceptance criteria."],
    ["Research brief", "Research", "Research {{topic}}. Distinguish verified facts, assumptions, and unknowns. Cite reliable sources when available."],
    ["Summarize", "Productivity", "Summarize {{text}} into key points, decisions, and next actions."]
  ].map(([title, tags, body], i) => ({id:"starter-"+i,title,tags:[tags],body,favorite:false,pinned:false,folder:""}));
  function folderPath(value){
    if(value===undefined||value==="")return "";
    if(typeof value!=="string"||value.length>240)throw Error("Invalid folder path");
    const parts=value.split("/").map(x=>x.trim());
    if(parts.length>6||parts.some(x=>!x||x==="."||x===".."||x.length>60||/[\x00-\x1f\x7f]/.test(x)))throw Error("Use up to six nonempty folder names separated by /");
    return parts.join("/");
  }
  function folders(items){
    const paths=new Set();
    for(const p of items){
      const parts=folderPath(p.folder).split("/").filter(Boolean);
      for(let i=1;i<=parts.length;i++)paths.add(parts.slice(0,i).join("/"));
    }
    return [...paths].sort((a,b)=>a.localeCompare(b));
  }
  function normalize(p) {
    if (!p || typeof p !== "object" || typeof p.title !== "string" || typeof p.body !== "string") throw Error("Invalid prompt");
    const title=p.title.trim(), body=p.body;
    if (!title || title.length>120 || !body.trim() || body.length>LIMIT) throw Error("Title or prompt length is invalid");
    const tags=Array.isArray(p.tags)?[...new Set(p.tags.filter(t=>typeof t==="string").map(t=>t.trim().slice(0,40)).filter(Boolean))].slice(0,12):[];
    return {id:typeof p.id==="string"&&/^[\w-]{1,80}$/.test(p.id)?p.id:crypto.randomUUID(),title,body,tags,favorite:p.favorite===true,pinned:p.pinned===true,folder:folderPath(p.folder)};
  }
  function variables(body) {return [...new Set(Array.from(body.matchAll(/\{\{([A-Za-z][\w -]{0,39})\}\}/g),m=>m[1]))];}
  function fill(body, values) {return body.replace(/\{\{([A-Za-z][\w -]{0,39})\}\}/g,(all,k)=>Object.hasOwn(values,k)?String(values[k]):all);}
  function filter(items, query, tag, favorites, folder=null) {
    const q=query.toLowerCase().trim();
    return items.filter(p=>(!favorites||p.favorite)&&(!tag||p.tags.includes(tag))&&(folder===null||(folder===""?!p.folder:p.folder===folder||p.folder?.startsWith(folder+"/")))&&(!q||[p.title,p.body,p.folder||"",...p.tags].join(" ").toLowerCase().includes(q))).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
  }
  function legacySnippets(settings){
    if(!settings||!Array.isArray(settings.snippets)||settings.snippets.length>50)throw Error("Invalid legacy prompt library");
    const prompts=settings.snippets.map((p,i)=>{
      if(!p||typeof p.name!=="string"||typeof p.body!=="string"||p.name.length>80||p.body.length>8000)throw Error("Invalid legacy prompt");
      if(p.tags!==undefined&&(!Array.isArray(p.tags)||p.tags.length>8||p.tags.some(t=>typeof t!=="string"||t.length>32)))throw Error("Invalid legacy tags");
      return normalize({id:"legacy-"+(i+1),title:p.name,body:p.body,tags:p.tags||[],favorite:false});
    });
    backup(prompts);
    return prompts;
  }
  function fromStorage(data,key){
    if(data[key]!==undefined)return library(data[key]);
    if(data[LEGACY]!==undefined)return legacySnippets(data[LEGACY]);
    return library(undefined);
  }
  function parseBackup(text) {
    if (typeof text!=="string"||new TextEncoder().encode(text).length>1024*1024) throw Error("Backup exceeds 1 MiB");
    const v=JSON.parse(text);
    if(v&&v.formatVersion===1&&v.product==="GoreeCloud ChatGPT Enhancer"&&v.geckoId==="chatgpt-enhancer@goreecloud.com"){
      return legacySnippets(v.settings);
    }
    if(!v||v.format!=="goreecloud-chatgpt-prompts"||v.version!==1||!Array.isArray(v.prompts)||v.prompts.length>MAX) throw Error("Unsupported backup");
    const ids=new Set();
    return v.prompts.map(p=>{const n=normalize(p);if(ids.has(n.id)) n.id=crypto.randomUUID();ids.add(n.id);return n;});
  }
  function backup(prompts){
    const text=JSON.stringify({format:"goreecloud-chatgpt-prompts",version:1,prompts},null,2);
    if(new TextEncoder().encode(text).length>1024*1024) throw Error("Library exceeds 1 MiB backup limit");
    return text;
  }
  function library(raw){
    if(raw===undefined)return starters.map(p=>({...p,tags:[...p.tags]}));
    if(!Array.isArray(raw)||raw.length>MAX)throw Error("Invalid stored library; restore from backup");
    const seen=new Set();
    return raw.map(p=>{
      const n=normalize(p);
      if(n.id!==p.id||seen.has(n.id))throw Error("Invalid or duplicate stored prompt ID");
      seen.add(n.id);return n;
    });
  }
  function mutate(raw, op){
    const items=library(raw);
    if(!op||typeof op!=="object")throw Error("Invalid library operation");
    let next;
    if(op.kind==="create"){
      const p=normalize(op.prompt);
      if(items.some(x=>x.id===p.id))throw Error("Prompt already exists");
      next=[p,...items];
    }else if(op.kind==="edit"||op.kind==="delete"){
      const expected=normalize(op.expected);
      const current=items.find(x=>x.id===expected.id);
      if(!current||JSON.stringify(current)!==JSON.stringify(expected))throw Error("Prompt changed in another tab; reopen it before retrying");
      if(op.kind==="delete")next=items.filter(x=>x.id!==expected.id);
      else {
        const p=normalize(op.prompt);
        if(p.id!==expected.id)throw Error("Prompt ID cannot change");
        next=items.map(x=>x.id===p.id?p:x);
      }
    }else if(op.kind==="favorite"){
      if(!items.some(x=>x.id===op.id))throw Error("Prompt no longer exists");
      next=items.map(x=>x.id===op.id?{...x,favorite:!x.favorite}:x);
    }else if(op.kind==="pin"){
      if(!items.some(x=>x.id===op.id)||typeof op.pinned!=="boolean")throw Error("Invalid pin operation");
      next=items.map(x=>x.id===op.id?{...x,pinned:op.pinned}:x);
    }else if(op.kind==="duplicate"){
      const expected=normalize(op.expected);
      const current=items.find(x=>x.id===expected.id);
      if(!current||JSON.stringify(current)!==JSON.stringify(expected))throw Error("Prompt changed in another tab; reopen it before retrying");
      const copy=normalize({...current,id:crypto.randomUUID(),title:current.title.slice(0,113)+" (copy)",favorite:false,pinned:false});
      next=[copy,...items];
    }else if(op.kind==="merge"){
      const incoming=library(op.prompts);
      const used=new Set(items.map(x=>x.id));
      const additional=[];
      for(const p of incoming){
        const existing=items.find(x=>x.id===p.id);
        if(existing&&JSON.stringify(existing)===JSON.stringify(p))continue;
        let id=p.id;
        while(used.has(id))id=crypto.randomUUID();
        used.add(id);additional.push({...p,id});
      }
      next=[...additional,...items];
    }else if(op.kind==="replace"){
      if(JSON.stringify(items)!==JSON.stringify(library(op.expected)))throw Error("Library changed in another tab; review before replacing");
      next=library(op.prompts);
    }else throw Error("Unknown library operation");
    if(next.length>MAX)throw Error("Library limit reached");
    backup(next);
    return next;
  }
  function writer(storage,key){
    let queue=Promise.resolve();
    return op=>{
      const result=queue.then(async()=>{
        const data=await storage.get([key,LEGACY]);
        const next=mutate(fromStorage(data,key),op);
        await storage.set({[key]:next});
        return next;
      });
      queue=result.catch(()=>{});
      return result;
    };
  }
  const api={MAX,LIMIT,LEGACY,starters,normalize,folderPath,folders,variables,fill,filter,parseBackup,backup,library,mutate,writer,fromStorage,legacySnippets};
  if(typeof module!=="undefined") module.exports=api; else root.GCEnhancer=api;
})(globalThis);
