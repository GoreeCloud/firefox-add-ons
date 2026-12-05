/* SPDX-License-Identifier: MIT */
(() => {
"use strict";
const legacy='[data-message-author-role="user"],[data-message-author-role="assistant"]';
const turns='[data-turn="user"],[data-turn="assistant"]';
const units='[data-content-search-unit-key$=":user"],[data-content-search-unit-key$=":assistant"]';
const region='main,[role="main"],[data-turn-key],[data-testid^="conversation-turn-"]';
const excluded='nav,aside,[role="navigation"],[role="complementary"],form,[hidden],[aria-hidden="true"],[inert],#gc-enhancer-host';
function role(node){
 return node.getAttribute("data-message-author-role")||node.getAttribute("data-turn")||node.getAttribute("data-content-search-unit-key")?.split(":").at(-1);
}
function visible(node){
 if(node.closest(excluded)||!node.closest(region))return false;
 const win=node.ownerDocument.defaultView;
 for(let n=node;n;n=n.parentElement){
  const style=win.getComputedStyle(n);
  if(style.display==="none"||style.visibility==="hidden"||style.visibility==="collapse")return false;
 }
 return node.getClientRects().length>0||[...node.children].some(c=>c.getClientRects().length>0);
}
function text(node,r){
 const bubble=r==="user"?node.querySelector('[data-user-message-bubble="true"]'):null;
 return (bubble||node).innerText?.trim()||"";
}
function scan(doc){
 const selected=[], byWrapper=new Map(), selectedNodes=new Set();
 // Prefer precise content units and author nodes over broad turn wrappers.
 const candidates=[...doc.querySelectorAll(units+","+legacy+","+turns)];
 const eligible=new Map();
 for(const n of candidates){const r=role(n);if(["user","assistant"].includes(r)&&visible(n))eligible.set(n,{r,tier:n.matches(units)?0:n.matches(legacy)?1:2});}
 const superseded=new Set();
 for(const [n,v] of eligible)for(let parent=n.parentElement;parent;parent=parent.parentElement){
  const outer=eligible.get(parent);
  if(outer?.r===v.r&&outer.tier>v.tier)superseded.add(parent);
 }
 for(const node of candidates){
  const entry=eligible.get(node);if(!entry||superseded.has(node))continue;
  const r=entry.r;let nested=false;
  for(let parent=node.parentElement;parent;parent=parent.parentElement)if(selectedNodes.has(parent)&&eligible.get(parent)?.r===r){nested=true;break;}
  if(nested)continue;
  const value=text(node,r);if(!value)continue;
  const wrapper=node.closest("[data-turn-key],[data-testid^='conversation-turn-'],[data-turn-id]")||node;
  let group=byWrapper.get(wrapper);if(!group){group=new Map();byWrapper.set(wrapper,group);}const existing=group.get(r);
  selectedNodes.add(node);
  if(existing){
   if(existing.text!==value)existing.text+="\n\n"+value;
  }else{const entry={node,wrapper,role:r,text:value};selected.push(entry);group.set(r,entry);}
 }
 return selected;
}
function diagnostics(doc,found=scan(doc)){
 return {legacyRoleMarkers:doc.querySelectorAll(legacy).length,turnRoleMarkers:doc.querySelectorAll(turns).length,
 modernContentUnits:doc.querySelectorAll(units).length,modernTurnContainers:doc.querySelectorAll("[data-turn-key]").length,
 detectedUserTurns:found.filter(x=>x.role==="user").length,detectedAssistantTurns:found.filter(x=>x.role==="assistant").length};
}
function markdown(items){
 return "# Loaded conversation\n\n"+items.map((m,i)=>"## "+(i+1)+". "+(m.role==="user"?"You":"Assistant")+"\n\n"+m.text).join("\n\n---\n\n")+"\n";
}
globalThis.GCConversation=Object.freeze({scan,diagnostics,markdown});
})();
