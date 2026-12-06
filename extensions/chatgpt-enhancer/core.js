/* SPDX-License-Identifier: MIT */
(function (root) {
  "use strict";
  const MAX = 500, LIMIT = 20000, LEGACY = "gcce.settings.v1";
  const retiredStarters = [
    ["Explain clearly", "Learning", "Explain {{topic}} in plain language. Give an example, then check my understanding."],
    ["Improve writing", "Writing", "Improve the clarity and flow of this text without changing its meaning:\n{{text}}"],
    ["Code review", "Development", "Review this {{language}} code for correctness, security, and maintainability. Prioritize findings and suggest tests.\n{{code}}"],
    ["Project plan", "Planning", "Create an actionable plan for {{goal}}. Include dependencies, milestones, risks, and acceptance criteria."],
    ["Research brief", "Research", "Research {{topic}}. Distinguish verified facts, assumptions, and unknowns. Cite reliable sources when available."],
    ["Summarize", "Productivity", "Summarize {{text}} into key points, decisions, and next actions."]
  ].map(([title, tags, body], i) => ({id:"starter-"+i,title,tags:[tags],body,favorite:false,pinned:false,folder:""}));
  // Historical catalog retained solely for exact-match migration of old defaults.
  const previousStarters = [
    ["continue-autonomous", "Continue with advanced autonomy", "Operations/Execution", "Autonomy", "Continue with advanced autonomy. Inspect current verified state, resolve blockers, prioritize by impact and risk, execute independent work in parallel where supported, validate results, synchronize relevant records, and report evidence, limitations, and next priorities. Do not bypass approvals or security boundaries."],
    ["continue-parallel", "Continue intelligently in parallel", "Operations/Execution", "Autonomy", "Continue intelligently in parallel, maximizing safe concurrent execution and overall progress. Reuse working systems, verify dependencies, finish actionable priorities, and synchronize only verified changes."],
    ["implement-features", "Implement more features", "Development/Implementation", "Development", "Implement the next high-value features and capabilities for the current GoreeCloud project. Inspect existing code, docs, tasks and tests first; preserve compatibility, integrate MIPS appropriately, test and document the changes."],
    ["native-app", "Build a native GoreeCloud application", "Development/Architecture", "Development", "Design and implement {{application}} in its authorized repository {{repository}}. Audit relevant open-source alternatives and licenses; reuse verified components, define architecture, data ownership, privacy, security, interoperability, recovery and acceptance gates. Use the approved native stack and GoreeCloud UI."],
    ["audit-code", "Audit code and dependencies", "Development/Quality", "Audit", "Audit the relevant source, dependencies, permissions and provenance for correctness, security, privacy, performance, accessibility and maintainability. Prioritize evidence-backed findings, safely fix actionable issues, add regression tests and document unresolved risks."],
    ["fix-blockers", "Fix blockers", "Development/Quality", "Debugging", "Investigate remaining blockers using current logs, tests, code and documentation. Reproduce each failure, identify root causes, implement scoped fixes, retest and record verified outcomes. Avoid unrelated changes or speculative success claims."],
    ["premium-ui", "Implement premium GoreeCloud UI", "Design/Interface", "Design", "Review the current interface against the authoritative GoreeCloud UI design language. Reuse verified tokens and components, remove generic card-heavy layouts, consolidate unnecessary text and spacing, improve responsiveness and accessibility, and validate actual implementation fidelity."],
    ["accessibility", "Audit accessibility and polish", "Design/Quality", "Design", "Audit keyboard navigation, focus, contrast, text scaling, responsive layouts, touch targets, screen-reader semantics and reduced motion. Implement and test practical fixes without unnecessary redesign."],
    ["document", "Document and synchronize", "Documentation/Standards", "Documentation", "Update the relevant authoritative GoreeCloud OpenCloud documents with verified new or corrected information. Reuse existing records, preserve revisions, verify readback and synchronize relevant GitHub, Vikunja and Plane records without exposing private information."],
    ["cli-registry", "Register verified CLI commands", "Documentation/CLI", "Documentation", "Review the GoreeCloud CLI registry before execution. Verify host, version, syntax, permissions and risk; document sanitized commands, purpose, non-secret authentication, results, troubleshooting and rollback in the appropriate existing registry. Read back changes and avoid duplicates."],
    ["github-pr", "Prepare and validate a GitHub PR", "Development/GitHub", "GitHub", "Inspect the authorized repository, branch, history, issues, pull requests and workflows. Implement the scoped change on a suitable branch, run required checks, review the diff for secrets and licensing, push using the approved identity, update the PR and confirm CI evidence."],
    ["linux-audit", "Audit Linux system health", "Infrastructure/Linux", "Linux", "Inspect the authorized Linux host, available RAM/storage, services, package state and logs. Prioritize safe, evidence-backed fixes, protect production and user data, verify dependencies and document rollback. Do not remove active workloads or bypass privilege controls."],
    ["deploy", "Deploy using GoreeCloud Containers", "Infrastructure/Deployment", "Containers", "Inspect the authorized host and existing deployment. Prefer GoreeCloud Containers for testing and releases; verify resource capacity, required configuration, permissions, secrets, domains, health checks and rollback. Track missing platform capabilities and test before any production cutover."],
    ["security", "Wardveil security audit", "Security/Wardveil", "Security", "Perform a scoped Wardveil cybersecurity review: inspect dependencies, configurations, permissions, exposed services, vulnerabilities, suspicious code and logs. Protect secrets, respect GoreeShield privacy controls, prioritize verified risks, remediate safely and retest."],
    ["privacy", "GoreeShield privacy review", "Security/GoreeShield", "Privacy", "Review {{application}} for data minimization, consent, retention, tracking, access, transparency, export and deletion. Keep privacy governance distinct from Wardveil cybersecurity. Implement verified privacy improvements and record remaining tradeoffs."],
    ["mesh", "Integrate through GoreeCloud Mesh", "Infrastructure/Integration", "Integration", "Inspect existing integrations and MIPS requirements. Design and implement scoped interoperability through GoreeCloud Mesh with GoreeCloud Identity, GoreeShield and Wardveil controls. Verify authentication, failure handling, data contracts and recovery without duplicating working systems."],
    ["research", "Research open-source alternatives", "Planning/Research", "Research", "Research modern open-source alternatives to {{application}}. Compare features, architecture, licenses, maintenance, security, privacy and interoperability using authoritative evidence. Identify reusable components and a realistic implementation path without copying unverified code."],
    ["plan", "Plan next project priorities", "Planning/Projects", "Planning", "Review the authoritative project documents, GitHub, relevant Vikunja and Plane records, and verified current state. Prioritize actionable work by urgency, dependencies, impact and risk. Define acceptance tests and execute safe next steps within the current interaction."],
    ["stabilize", "Stabilize next release", "Release/Qualification", "Release", "Freeze unnecessary feature expansion. Identify and finish remaining acceptance blockers, run unit, integration, runtime, migration, accessibility, security and recovery checks as relevant, verify reproducible artifacts and update release evidence. Do not designate Stable without meeting required gates."],
    ["release", "Prepare official signed release", "Release/Distribution", "Release", "Review the verified release gates, version, provenance, licenses, package integrity and signing requirements. Qualify upgrades, restart, recovery and installation on authorized targets. Publish only when required approvals and evidence are satisfied; retain rollback artifacts and synchronize documentation."],
    ["recovery", "Verify backups and recovery", "Infrastructure/Recovery", "Recovery", "Inspect relevant backups, retention and integrity. Perform an isolated restore with least privilege and independently verify restored data and application behavior. Preserve production, report evidence and gaps, and document the recovery procedure."],
  ].map(([id,title,folder,tag,body])=>({id:"gc-"+id,title,folder,tags:[tag],body,favorite:false,pinned:false}));
  const starters=[{...previousStarters[0],title:"Continue with advanced autonomy.",body:"Continue with advanced autonomy.",tags:[...previousStarters[0].tags]}];
  const PREVIOUS_REV="gcStarterCatalogV2", STARTER_REV="gcStarterCatalogV3", PREF="gcPreferencesV1";
  function preferences(raw){return {wide:typeof raw?.wide==="boolean"?raw.wide:true,wrap:typeof raw?.wrap==="boolean"?raw.wrap:true,projectEditor:typeof raw?.projectEditor==="boolean"?raw.projectEditor:true};}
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
  function upgradeCatalog(data,key){
    const items=fromStorage(data,key);
    if(data[STARTER_REV]===true)return items;
    const retired=new Map([...retiredStarters,...previousStarters.slice(1)].map(p=>[p.id,JSON.stringify(normalize(p))]));
    const keep=items.filter(p=>retired.get(p.id)!==JSON.stringify(p)).map(p=>{
      const prior=previousStarters[0];
      if(p.id===prior.id&&p.title===prior.title&&p.body===prior.body)
        return {...p,title:starters[0].title,body:starters[0].body};
      return p;
    });
    const ids=new Set(keep.map(p=>p.id));
    // A previously initialized library may have intentionally deleted its default.
    // Do not resurrect it. Older/pre-catalog libraries receive the sole starter.
    const next=[...keep,...(data[PREVIOUS_REV]===true?[]:starters.filter(p=>!ids.has(p.id)).map(p=>({...p,tags:[...p.tags]})))];
    if(next.length>MAX)throw Error("Starter upgrade exceeds library limit; export and reduce library before retrying");
    backup(next);return next;
  }
  function writer(storage,key){
    let queue=Promise.resolve();
    return op=>{
      const result=queue.then(async()=>{
        const data=await storage.get([key,LEGACY,PREVIOUS_REV,STARTER_REV,PREF]);
        if(op?.kind==="preference"){
          if(!["wide","wrap","projectEditor"].includes(op.key)||typeof op.value!=="boolean")throw Error("Invalid preference");
          const prefs={...preferences(data[PREF]),[op.key]:op.value};
          await storage.set({[PREF]:prefs});return prefs;
        }
        const items=upgradeCatalog(data,key);
        if(op?.kind==="initialize"&&data[STARTER_REV]===true)return items;
        const next=op?.kind==="initialize"?items:mutate(items,op);
        await storage.set({[key]:next,[PREVIOUS_REV]:true,[STARTER_REV]:true});
        return next;
      });
      queue=result.catch(()=>{});
      return result;
    };
  }
  // Only structure whitespace outside fenced code. Never silently discard text.
  function formatInstructions(value){
    if(typeof value!=="string")throw Error("Invalid instructions");
    const lines=value.replace(/\r\n?/g,"\n").split("\n"),out=[];
    let fence=null;
    for(const line of lines){
      const match=line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
      if(fence){
        out.push(line);
        if(match&&match[1][0]===fence[0]&&match[1].length>=fence.length&&!match[2].trim())fence=null;
        continue;
      }
      if(match){fence=match[1];out.push(line);continue;}
      if(!line.trim()){if(out.length&&out.at(-1)!=="")out.push("");continue;}
      if(/^ {0,3}#{1,6}\s+\S/.test(line)&&out.length&&out.at(-1)!=="")out.push("");
      out.push(line);
    }
    if(!fence&&out.at(-1)==="")out.pop();
    return out.join("\n");
  }
  function instructionLimit(nativeLimit){
    return Number.isInteger(nativeLimit)&&nativeLimit>=0?Math.min(8000,nativeLimit):8000;
  }
  function instructionRevisionPrompt(text,limit){
    return "Revise, organize and structure the project instructions below into clear sections. Preserve every substantive requirement, constraint, priority, exception and intent. Remove only genuine redundancy. Do not invent new requirements. Return only the revised instructions as plain Markdown (no enclosing code fence or commentary), using no more than "+instructionLimit(limit)+" UTF-16 characters (including spaces and line breaks). Concisely merge genuine duplicates, use descriptive headings and actionable language. If the constraints cannot fit safely, explain the conflict instead of pretending the result is complete.\n\n--- BEGIN PROJECT INSTRUCTIONS ---\n"+text+"\n--- END PROJECT INSTRUCTIONS ---";
  }
  function dockPosition(rect,viewportWidth,viewportHeight,width,height){
    const margin=8,gap=8;
    if(!rect||rect.width<=0||rect.height<=0||rect.bottom<=0||rect.top>=viewportHeight||rect.right<=0||rect.left>=viewportWidth)return null;
    const clamp=(v,min,max)=>Math.max(min,Math.min(Math.max(min,max),v));
    const aligned=clamp(rect.bottom-height,margin,viewportHeight-height-margin);
    if(rect.right+gap+width<=viewportWidth-margin)return {left:rect.right+gap,top:aligned,placement:"right"};
    if(rect.left-gap-width>=margin)return {left:rect.left-gap-width,top:aligned,placement:"left"};
    const left=clamp(rect.right-width,margin,viewportWidth-width-margin);
    if(rect.top-gap-height>=margin)return {left,top:rect.top-gap-height,placement:"above"};
    if(rect.bottom+gap+height<=viewportHeight-margin)return {left,top:rect.bottom+gap,placement:"below"};
    return null;
  }
  const api={formatInstructions,instructionLimit,instructionRevisionPrompt,dockPosition,MAX,LIMIT,LEGACY,STARTER_REV,PREF,PREVIOUS_REV,retiredStarters,previousStarters,starters,preferences,upgradeCatalog,normalize,folderPath,folders,variables,fill,filter,parseBackup,backup,library,mutate,writer,fromStorage,legacySnippets};
  if(typeof module!=="undefined") module.exports=api; else root.GCEnhancer=api;
})(globalThis);
