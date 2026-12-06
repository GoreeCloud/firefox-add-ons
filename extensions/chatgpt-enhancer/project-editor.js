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
function revisionControl(field,entry){
 const wrapper=document.createElement("div");wrapper.className="gc-project-revision";
 const button=(label,action)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();action();});return b;};
 const open=button("Revise instructions",()=>start());open.setAttribute("aria-expanded","false");
 const pane=document.createElement("section");pane.hidden=true;pane.className="gc-project-revision-pane";
 const title=document.createElement("strong");title.textContent="Review revised instructions";
 const desc=document.createElement("p");desc.textContent="Local formatting preserves instruction text. Edit the proposed revision, or copy an AI revision prompt and paste its result here. Nothing is sent or saved automatically.";
 const label=document.createElement("label");label.textContent="Proposed instructions";
 const draft=document.createElement("textarea");draft.setAttribute("aria-label","Proposed instructions");label.append(draft);
 const count=document.createElement("div");count.setAttribute("role","status");count.className="gc-revision-count";
 const notice=document.createElement("div");notice.setAttribute("role","status");notice.className="gc-revision-notice";
 let original=null;
 const update=()=>{
  if(pane.hidden)return;
  const limit=limitFor(field),remaining=limit-draft.value.length;
  count.textContent=draft.value.length.toLocaleString("en-US")+" / "+limit.toLocaleString("en-US")+" characters · "+(remaining<0?(-remaining).toLocaleString("en-US")+" over limit":remaining.toLocaleString("en-US")+" remaining");
  count.dataset.over=String(remaining<0);
  apply.disabled=remaining<0||field.value!==original||!field.isConnected||field.readOnly||field.disabled;
 };
 const close=(restore=true)=>{pane.hidden=true;open.setAttribute("aria-expanded","false");draft.value="";original=null;notice.textContent="";if(restore&&open.isConnected)open.focus();};
 function start(){
  if(!pane.hidden){close();return;}
  original=field.value;draft.value=C.formatInstructions(original);pane.hidden=false;open.setAttribute("aria-expanded","true");notice.textContent="Review the proposed wording before applying.";update();draft.focus();
 }
 const format=button("Format locally",()=>{draft.value=C.formatInstructions(draft.value);notice.textContent="Formatting updated. Review the text.";update();});
 const reset=button("Restore original",()=>{draft.value=original??"";notice.textContent="Original restored in preview.";update();});
 const copy=button("Copy AI revision prompt",async()=>{
  if(original===null||field.value!==original){notice.textContent="Original instructions changed. Close and reopen the revision.";return;}
  try{await navigator.clipboard.writeText(C.instructionRevisionPrompt(draft.value,limitFor(field)));notice.textContent="Copied. Paste into a chat only if you choose to share these instructions. Review and paste the result here.";}
  catch{notice.textContent="Clipboard unavailable. Copy the proposed instructions manually.";}
 });
 const cancel=button("Cancel",()=>close());
 const apply=button("Apply to instructions",()=>{
  update();
  if(apply.disabled||counters.get(field)!==entry||!field.closest(DIALOG)||field.closest("[hidden],[aria-hidden='true'],[inert]")){notice.textContent="Cannot apply: the original field changed, disappeared, or the draft exceeds its limit.";return;}
  const value=draft.value;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,value);
  field.dispatchEvent(new Event("input",{bubbles:true}));field.dispatchEvent(new Event("change",{bubbles:true}));
  if(field.value!==value){notice.textContent="The page rejected the revision. Review the native field before saving.";update();return;}
  close(false);field.focus();updateCounter(field,entry);
 });
 apply.className="gc-revision-apply";
 const row=document.createElement("div");row.className="gc-revision-actions";row.append(format,reset,copy,cancel,apply);
 draft.addEventListener("input",update);
 pane.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();}});
 pane.append(title,desc,label,count,notice,row);wrapper.append(open,pane);
 return {wrapper,update,close};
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
  entry.revision=revisionControl(field,entry);
  entry.update=()=>{updateCounter(field,entry);entry.revision.update();};
  field.addEventListener("input",entry.update);field.addEventListener("change",entry.update);
  counters.set(field,entry);
 }
 if(field.nextElementSibling!==entry.node)field.after(entry.node);
 if(entry.node.nextElementSibling!==entry.revision.wrapper)entry.node.after(entry.revision.wrapper);
 const ids=(field.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean);
 if(!ids.includes(entry.node.id))field.setAttribute("aria-describedby",[...ids,entry.node.id].join(" "));
 entry.update();
}
function detachCounter(field,entry){
 field.removeEventListener("input",entry.update);field.removeEventListener("change",entry.update);
 const ids=(field.getAttribute("aria-describedby")||"").split(/\s+/).filter(x=>x&&x!==entry.node.id);
 if(ids.length)field.setAttribute("aria-describedby",ids.join(" "));else field.removeAttribute("aria-describedby");
 entry.revision.close(false);entry.revision.wrapper.remove();entry.node.remove();counters.delete(field);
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
 for(const node of document.querySelectorAll(".gc-project-revision"))if(![...counters.values()].some(entry=>entry.revision.wrapper===node))node.remove();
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
