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
let observer=null, scheduled=0, enabled=false;
function reconcile(){
 const selected=new Set(), modals=new Set();
 if(enabled){
  for(const modal of document.querySelectorAll(DIALOG)){
   if(modal.closest("[hidden],[aria-hidden='true'],[inert]")||!projectDialog(modal))continue;
   const fields=[...modal.querySelectorAll("textarea")].filter(n=>n.closest(DIALOG)===modal&&!n.disabled&&!n.readOnly&&!n.closest("[hidden],[aria-hidden='true'],[inert]"));
   const named=fields.filter(instructionField);
   // Fail closed when multiple candidates are ambiguous. Single textarea fallback
   // requires an explicit project settings/instructions dialog title.
   const field=named.length===1?named[0]:named.length===0&&fields.length===1?fields[0]:null;
   if(field){selected.add(field);modals.add(modal);}
  }
 }
 for(const node of document.querySelectorAll("."+EDITOR))if(!selected.has(node))node.classList.remove(EDITOR);
 for(const node of document.querySelectorAll("."+MODAL))if(!modals.has(node))node.classList.remove(MODAL);
 for(const node of selected)node.classList.add(EDITOR);
 for(const node of modals)node.classList.add(MODAL);
}
function schedule(){if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;reconcile();});}
function relevant(m){
 const t=m.target.nodeType===1?m.target:m.target.parentElement;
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
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["role","aria-label","aria-labelledby","aria-hidden","hidden","inert","open","disabled","readonly","name","id","for"]});
 }
}
globalThis.GCProjectEditor=Object.freeze({setEnabled});
})();
