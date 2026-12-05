/* SPDX-License-Identifier: MIT */
(function (root) {
  "use strict";
  const MAX = 500, LIMIT = 20000;
  const starters = [
    ["Explain clearly", "Learning", "Explain {{topic}} in plain language. Give an example, then check my understanding."],
    ["Improve writing", "Writing", "Improve the clarity and flow of this text without changing its meaning:\n{{text}}"],
    ["Code review", "Development", "Review this {{language}} code for correctness, security, and maintainability. Prioritize findings and suggest tests.\n{{code}}"],
    ["Project plan", "Planning", "Create an actionable plan for {{goal}}. Include dependencies, milestones, risks, and acceptance criteria."],
    ["Research brief", "Research", "Research {{topic}}. Distinguish verified facts, assumptions, and unknowns. Cite reliable sources when available."],
    ["Summarize", "Productivity", "Summarize {{text}} into key points, decisions, and next actions."]
  ].map(([title, tags, body], i) => ({id:"starter-"+i,title,tags:[tags],body,favorite:false}));
  function normalize(p) {
    if (!p || typeof p !== "object" || typeof p.title !== "string" || typeof p.body !== "string") throw Error("Invalid prompt");
    const title=p.title.trim(), body=p.body;
    if (!title || title.length>120 || !body.trim() || body.length>LIMIT) throw Error("Title or prompt length is invalid");
    const tags=Array.isArray(p.tags)?[...new Set(p.tags.filter(t=>typeof t==="string").map(t=>t.trim().slice(0,40)).filter(Boolean))].slice(0,12):[];
    return {id:typeof p.id==="string"&&/^[\w-]{1,80}$/.test(p.id)?p.id:crypto.randomUUID(),title,body,tags,favorite:p.favorite===true};
  }
  function variables(body) {return [...new Set(Array.from(body.matchAll(/\{\{([A-Za-z][\w -]{0,39})\}\}/g),m=>m[1]))];}
  function fill(body, values) {return body.replace(/\{\{([A-Za-z][\w -]{0,39})\}\}/g,(all,k)=>Object.hasOwn(values,k)?String(values[k]):all);}
  function filter(items, query, tag, favorites) {
    const q=query.toLowerCase().trim();
    return items.filter(p=>(!favorites||p.favorite)&&(!tag||p.tags.includes(tag))&&(!q||[p.title,p.body,...p.tags].join(" ").toLowerCase().includes(q)));
  }
  function parseBackup(text) {
    if (typeof text!=="string"||new TextEncoder().encode(text).length>1024*1024) throw Error("Backup exceeds 1 MiB");
    const v=JSON.parse(text);
    if(v.format!=="goreecloud-chatgpt-prompts"||v.version!==1||!Array.isArray(v.prompts)||v.prompts.length>MAX) throw Error("Unsupported backup");
    const ids=new Set();
    return v.prompts.map(p=>{const n=normalize(p);if(ids.has(n.id)) n.id=crypto.randomUUID();ids.add(n.id);return n;});
  }
  function backup(prompts){return JSON.stringify({format:"goreecloud-chatgpt-prompts",version:1,prompts},null,2);}
  const api={MAX,LIMIT,starters,normalize,variables,fill,filter,parseBackup,backup};
  if(typeof module!=="undefined") module.exports=api; else root.GCEnhancer=api;
})(globalThis);
