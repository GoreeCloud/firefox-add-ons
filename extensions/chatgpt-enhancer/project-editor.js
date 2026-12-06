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
 const notice=document.createElement("div");notice.className="gc-revision-notice";notice.setAttribute("role","status");
 let original=null,applied=null,busy=false,armed=false,generation=0;
 const valid=()=>field.isConnected&&!field.disabled&&!field.readOnly&&counters.get(field)===entry&&!!field.closest(DIALOG)&&!field.closest("[hidden],[aria-hidden='true'],[inert]");
 const change=value=>{
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,value);
  field.dispatchEvent(new Event("input",{bubbles:true}));field.dispatchEvent(new Event("change",{bubbles:true}));
 };
 const update=()=>{
  open.disabled=busy||original!==null||!valid()||!field.value.trim();
  paste.hidden=original===null||applied!==null;
  copyRequest.hidden=original===null||applied!==null;
  copyRequest.disabled=busy||!valid()||field.value!==original;
  paste.disabled=busy||!valid()||field.value!==original;
  undo.hidden=applied===null;
  undo.disabled=!valid()||field.value!==applied;
  cancel.hidden=original===null;
  cancel.textContent=applied===null?"Cancel revision":"Finish revision";
 };
 const close=(restore=false)=>{generation++;original=null;applied=null;armed=false;busy=false;notice.textContent="";update();if(restore&&open.isConnected)open.focus();};
 const open=button("Revise instructions with ChatGPT",async()=>{
  if(!valid()||busy||!navigator.userActivation?.isActive)return;
  if(original!==null){notice.textContent="Finish or cancel the current revision first.";return;}
  original=field.value;busy=true;const request=++generation;
  notice.textContent="Copying the revision request and opening a Temporary Chat. Nothing is sent until you press Send.";update();
  let copied=false;
  try{await navigator.clipboard.writeText(C.instructionRevisionPrompt(original,limitFor(field)));copied=true;}catch{}
  if(request!==generation||!valid()||field.value!==original){if(request===generation){close();notice.textContent="Original instructions changed. Restart revision.";}return;}
  let result;
  try{result=await browser.runtime.sendMessage({type:"gc-start-revision",text:original,limit:limitFor(field)});}catch{}
  if(request!==generation||!valid())return;
  busy=false;
  if(result?.ok)notice.textContent="In the new chat, review and send the request. Copy the revised answer, return here, then choose Paste revision.";
  else if(result?.opened){notice.textContent=copied?"Automatic insertion unavailable. In the new Temporary Chat, press Ctrl+V to paste the copied revision request, then Send.":"Automatic insertion unavailable. Use Copy revision request, then paste into the new Temporary Chat.";}
  else{notice.textContent=copied?"Revision chat unavailable. Request copied; open a Temporary Chat and paste it there.":"Could not prepare revision chat. Use Copy revision request to retry manually."; }
  update();
 });
 const copyRequest=button("Copy revision request",async()=>{
  if(!valid()||busy||original===null||field.value!==original)return;
  try{await navigator.clipboard.writeText(C.instructionRevisionPrompt(original,limitFor(field)));notice.textContent="Revision request copied. Paste into a Temporary Chat and send when ready.";}
  catch{notice.textContent="Clipboard unavailable. Original instructions unchanged.";}
 });
 const paste=button("Paste revision",()=>{
  if(!valid()||field.value!==original||applied!==null)return;
  armed=true;field.focus();field.select();
  notice.textContent="Press Ctrl+V (or use Paste) to replace the instructions with your copied revision. Over-limit text will be rejected. Review before Save.";
 });
 const undo=button("Undo revision",()=>{
  if(!valid()||field.value!==applied)return;
  const value=original;change(value);close();field.focus();
 });
 const cancel=button("Finish / cancel revision",()=>close());
 // Intercept only a user-initiated paste armed by the explicit Paste revision action.
 // Read only the clipboard payload of that event; never grant clipboard-read access.
 const onPaste=e=>{
  if(!armed)return;
  e.preventDefault();e.stopImmediatePropagation();armed=false;
  if(!valid()||field.value!==original){notice.textContent="Original instructions changed. Restart revision.";update();return;}
  const value=e.clipboardData?.getData("text/plain");
  if(!value||!value.trim()||value.length>limitFor(field)){notice.textContent="Revision is empty or exceeds the "+limitFor(field)+" character limit. Original unchanged.";update();return;}
  applied=value;change(value);
  if(field.value!==value){notice.textContent="The page changed the pasted revision. Review the native editor.";update();return;}
  notice.textContent="Revision applied to the original editor. Review the wording and use the native Save button when ready.";update();
 };
 field.addEventListener("paste",onPaste);
 wrapper.append(open,paste,undo,cancel,copyRequest,notice);
 return {wrapper,update,close:()=>{field.removeEventListener("paste",onPaste);close();}};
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
