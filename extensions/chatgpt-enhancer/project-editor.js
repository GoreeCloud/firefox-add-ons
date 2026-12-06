/* SPDX-License-Identifier: MIT */
(() => {
"use strict";
const DIALOG='[role="dialog"],dialog';
const EDITOR="gc-project-instructions-editor", MODAL="gc-project-instructions-dialog";
const norm=s=>(s||"").trim().replace(/\s+/g," ").toLowerCase();
const instructionName=s=>["instructions","project instructions"].includes(norm(s));
const projectName=s=>["project settings","edit project","project instructions","edit project instructions"].includes(norm(s));
function names(node){
 const doc=node.ownerDocument;
 const refs=(node.getAttribute("aria-labelledby")||"").split(/\s+/).filter(Boolean);
 return [node.getAttribute("aria-label"),...refs.map(id=>doc.getElementById(id)?.textContent)];
}
function projectDialog(dialog){
 if(names(dialog).some(projectName))return true;
 return [...dialog.querySelectorAll('h1,h2,h3,h4,[role="heading"]')].some(n=>n.closest(DIALOG)===dialog&&projectName(n.textContent));
}
function instructionField(node){
 return [...names(node),...Array.from(node.labels||[],l=>l.textContent),node.getAttribute("name"),node.getAttribute("id")].some(instructionName)
 || ["project-instructions","project_instructions","projectinstructions"].includes(norm(node.getAttribute("name")))
 || ["project-instructions","project_instructions","projectinstructions"].includes(norm(node.id));
}
const C=globalThis.GCEnhancer, counters=new Map();
const limitFor=field=>C.instructionLimit(field.maxLength);
let observer=null, scheduled=0, enabled=false, sequence=0;
function updateCounter(field,entry){
 const limit=limitFor(field);
 const count=field.value.length, remaining=limit-count;
 const state=remaining<0?"over":remaining===0?"full":remaining<=Math.min(800,Math.floor(limit*.1))?"near":"normal";
 const value=count.toLocaleString("en-US")+" / "+limit.toLocaleString("en-US")+" characters";
 const detail=remaining<0?(-remaining).toLocaleString("en-US")+" over limit":remaining===0?"Limit reached":remaining.toLocaleString("en-US")+" remaining"+(state==="near"?" · Near limit":"");
 if(entry.value.textContent!==value)entry.value.textContent=value;
 if(entry.detail.textContent!==detail)entry.detail.textContent=detail;
 entry.node.dataset.state=state;
 // Announce threshold transitions only, not every keystroke.
 if(entry.state!==state){
  entry.live.textContent=state==="near"?"Approaching instruction character limit.":state==="full"?"Instruction character limit reached.":state==="over"?"Instructions exceed the character limit.":"";
  entry.state=state;
 }
}
function attachCounter(field){
 let entry=counters.get(field);
 if(!entry){
  const node=document.createElement("div");node.className="gc-project-character-counter";
  do{node.id="gc-project-character-counter-"+(++sequence);}while(document.getElementById(node.id));
  const value=document.createElement("span"),detail=document.createElement("span"),live=document.createElement("span");
  live.className="gc-project-counter-sr";live.setAttribute("role","status");live.setAttribute("aria-live","polite");
  node.append(value,detail,live);
  entry={node,value,detail,live,state:null};
  entry.update=()=>updateCounter(field,entry);
  field.addEventListener("input",entry.update);field.addEventListener("change",entry.update);
  counters.set(field,entry);
 }
 if(field.nextElementSibling!==entry.node)field.after(entry.node);
 const ids=(field.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean);
 if(!ids.includes(entry.node.id))field.setAttribute("aria-describedby",[...ids,entry.node.id].join(" "));
 entry.update();
}
function detachCounter(field,entry){
 field.removeEventListener("input",entry.update);field.removeEventListener("change",entry.update);
 const ids=(field.getAttribute("aria-describedby")||"").split(/\s+/).filter(x=>x&&x!==entry.node.id);
 if(ids.length)field.setAttribute("aria-describedby",ids.join(" "));else field.removeAttribute("aria-describedby");
 entry.node.remove();counters.delete(field);
}
function reconcile(){
 const selected=new Set(), modals=new Set();
 if(enabled){
  for(const modal of document.querySelectorAll(DIALOG)){
   if(modal.closest("[hidden],[aria-hidden='true'],[inert]")||!projectDialog(modal))continue;
   const fields=[...modal.querySelectorAll("textarea")].filter(n=>n.closest(DIALOG)===modal&&!n.closest(".gc-project-revision")&&!n.disabled&&!n.readOnly&&!n.closest("[hidden],[aria-hidden='true'],[inert]"));
   const named=fields.filter(instructionField);
   // Fail closed when multiple candidates are ambiguous. Single textarea fallback
   // requires an explicit project settings/instructions dialog title.
   const field=named.length===1?named[0]:named.length===0&&fields.length===1?fields[0]:null;
   if(field){selected.add(field);modals.add(modal);}
  }
 }
 for(const node of document.querySelectorAll("."+EDITOR))if(!selected.has(node))node.classList.remove(EDITOR);
 for(const node of document.querySelectorAll("."+MODAL))if(!modals.has(node))node.classList.remove(MODAL);
 for(const [field,entry] of counters)if(!selected.has(field))detachCounter(field,entry);
 // Remove stale visual counters left behind by an invalidated extension instance.
 for(const node of document.querySelectorAll(".gc-project-character-counter")){
  if(![...counters.values()].some(entry=>entry.node===node)){
   const field=node.previousElementSibling;
   if(field?.tagName==="TEXTAREA"){
    const ids=(field.getAttribute("aria-describedby")||"").split(/\s+/).filter(x=>x&&x!==node.id);
    if(ids.length)field.setAttribute("aria-describedby",ids.join(" "));else field.removeAttribute("aria-describedby");
   }
   node.remove();
  }
 }
 // Remove obsolete controls left by an older temporary add-on instance.
 for(const node of document.querySelectorAll(".gc-project-revision"))node.remove();
 for(const node of selected){node.classList.add(EDITOR);attachCounter(node);}
 for(const node of modals)node.classList.add(MODAL);
}
function schedule(){if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;reconcile();});}
function relevant(m){
 const t=m.target.nodeType===1?m.target:m.target.parentElement;
 if(t?.closest(".gc-project-character-counter,.gc-project-revision"))return false;
 if(t?.closest(DIALOG))return true;
 return [...m.addedNodes,...m.removedNodes].some(n=>n.nodeType===1&&(n.matches(DIALOG)||n.querySelector(DIALOG)));
}
function setEnabled(value){
 enabled=value===true;
 if(observer){observer.disconnect();observer=null;}
 if(scheduled){cancelAnimationFrame(scheduled);scheduled=0;}
 reconcile();
 if(enabled){
  observer=new MutationObserver(records=>{if(records.some(relevant))schedule();});
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["role","aria-label","aria-labelledby","aria-hidden","hidden","inert","open","disabled","readonly","name","id","for","maxlength","aria-describedby"]});
 }
}
globalThis.GCProjectEditor=Object.freeze({setEnabled});
})();
