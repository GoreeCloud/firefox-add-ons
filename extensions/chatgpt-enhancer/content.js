/* SPDX-License-Identifier: MIT */
(async () => {
"use strict";
// A temporary add-on reload can leave a DOM node whose old listeners are dead.
if(globalThis.__gcEnhancerMount?.isConnected)return;
const C=globalThis.GCEnhancer, KEY="gcPromptsV1", PREF="gcPreferencesV1";
let data=await browser.storage.local.get([KEY,PREF,C.LEGACY]);
let prompts=C.fromStorage(data,KEY), startupWarning="";
try{
 const init=await browser.runtime.sendMessage({type:"gc-library-mutate",op:{kind:"initialize"}});
 if(!init?.ok)throw Error(init?.error||"Starter upgrade failed");
 prompts=C.library(init.prompts);
}catch(e){startupWarning=e.message||"Starter upgrade failed";}
let prefs=C.preferences(data[PREF]), view="library", selected=null, using=false, priorFocus=null;
let libraryQuery="", libraryTag="", libraryFavorites=false, libraryFolder="all", expandedPrompt=null;

const host=document.createElement("div");host.id="gc-enhancer-host";
// Isolate the stacking context from host-page utility rules; only controls receive input.
for(const [key,value] of Object.entries({position:"fixed",inset:"0",zIndex:"2147483647",pointerEvents:"none",display:"block",margin:"0",padding:"0",border:"0",transform:"none",overflow:"visible"})){
 host.style.setProperty(key.replace(/[A-Z]/g,x=>"-"+x.toLowerCase()),value,"important");
}
const shadow=host.attachShadow({mode:"closed"});
const css=document.createElement("style");
css.textContent=[
":host{all:initial;color-scheme:light dark;font:14px system-ui,sans-serif;--bg:#FFFFFF;--fg:#202020;--muted:#525252;--line:#D2D2D2;--soft:#EEEEEE;--accent:#303030;--on:#FFFFFF;--focus:#404040;--negative:#B3261E;}",
"@media(prefers-color-scheme:dark){:host{--bg:#1C1C1C;--fg:#F4F4F4;--muted:#D5D5D5;--line:#595959;--soft:#292929;--accent:#E0E0E0;--on:#202020;--focus:#D0D0D0;--negative:#FFB4AB;}}",
"*{box-sizing:border-box}button,input,textarea,select{font:inherit;color:inherit}button{cursor:pointer;border:1px solid var(--line);background:var(--soft);border-radius:9px;padding:8px 11px;min-height:34px}button:hover{border-color:var(--accent)}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--focus);outline-offset:2px}button.primary{background:var(--accent);color:var(--on);border-color:var(--accent)}",
// Launcher subset from GoreeCloud/gc-ui 0e11c62, MIT: control-lg, radius-full, icon-lg, motion-fast, ease and shadow-2.
".launcher{position:absolute;z-index:1;right:16px;bottom:82px;width:52px;height:52px;min-height:52px;display:grid;place-items:center;padding:0;border-radius:9999px;border:1px solid var(--gc-launch-line);background:var(--gc-launch-surface);color:var(--gc-launch-text);box-shadow:0 10px 32px rgba(0,0,0,.13);pointer-events:auto;transition:transform 120ms cubic-bezier(.2,.8,.2,1),background 120ms cubic-bezier(.2,.8,.2,1)}.launcher svg{width:24px;height:24px;pointer-events:none}.launcher:hover{background:var(--gc-launch-hover);transform:translateY(-2px);border-color:var(--gc-launch-line)}.launcher:active{transform:scale(.96)}.launcher:focus-visible{outline:2px solid var(--gc-launch-focus);outline-offset:3px}",
":host{--gc-launch-surface:#FFFFFF;--gc-launch-text:#202020;--gc-launch-line:#D2D2D2;--gc-launch-hover:#EEEEEE;--gc-launch-focus:#404040}@media(prefers-color-scheme:dark){:host{--gc-launch-surface:#1C1C1C;--gc-launch-text:#F4F4F4;--gc-launch-line:#595959;--gc-launch-hover:#292929;--gc-launch-focus:#D0D0D0}}@media(prefers-reduced-motion:reduce){.launcher{transition:none}.launcher:hover,.launcher:active{transform:none}}@media(forced-colors:active){.launcher{box-shadow:none}}",
".panel{position:absolute;z-index:2;pointer-events:auto;right:12px;top:12px;bottom:12px;width:min(410px,calc(100vw - 24px));display:flex;flex-direction:column;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:18px;box-shadow:0 12px 50px #0004;overflow:hidden} [hidden]{display:none!important}",
"header,nav,.toolbar,.row{display:flex;align-items:center;gap:8px}header{padding:15px 16px 10px;justify-content:space-between}h2{font-size:17px;margin:0}small,.sub{color:var(--muted);font-size:12px}nav{padding:0 16px 12px;border-bottom:1px solid var(--line)}nav button{flex:1}nav [aria-pressed=true]{border-color:var(--accent);color:var(--accent);font-weight:650}",
".body{padding:14px 16px;overflow:auto;flex:1;min-height:0}input:not([type=checkbox]),textarea,select{width:100%;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:9px;min-height:38px}textarea{resize:vertical;min-height:110px}label{display:block;font-weight:600;margin:10px 0 5px}.toolbar{margin:9px 0;flex-wrap:wrap}.toolbar select{flex:1;width:auto}.stack{display:grid;gap:9px}.item{padding:12px;background:var(--bg);border:1px solid var(--line);border-radius:12px;overflow-wrap:anywhere}.item strong{font-size:14px}.item p{color:var(--muted);margin:7px 0;white-space:pre-wrap;max-height:65px;overflow:hidden;font-size:12px}.item .row{flex-wrap:wrap}.status{padding:9px 16px;border-top:1px solid var(--line);font-size:12px;min-height:36px;color:var(--muted)}.grow{flex:1}.tag{display:inline-block;margin:0 5px 4px 0;padding:2px 6px;border-radius:6px;background:var(--soft);font-size:11px}.section{margin:10px 0 20px}.section h3{font-size:14px;margin:0 0 8px}.full{width:100%;text-align:left}.empty{color:var(--muted);padding:20px 0;text-align:center}",
"@media(forced-colors:active){button,.panel,.item,input,textarea{border:1px solid ButtonText}.primary{forced-color-adjust:auto}}"
 ,
"/* Neutral gc-ui tokens and glyphs: 0e11c62 (MIT). */ nav{gap:0;padding:0 16px;border-bottom:1px solid var(--line)}nav button{background:transparent;border:0;border-radius:0;border-bottom:2px solid transparent;min-height:44px}nav [aria-pressed=true]{border:0;border-bottom:2px solid var(--accent);color:var(--fg)}.body{padding:12px 16px}.library-list{display:block;margin-top:6px;border-top:1px solid var(--line)}.library-list .item{padding:8px 0;border:0;border-bottom:1px solid var(--line);border-radius:0;display:block}.prompt-main{display:flex;align-items:center;gap:4px}.prompt-select{display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:44px;background:transparent;border:0;text-align:left;padding:4px 6px;border-radius:12px}.prompt-select:hover,.icon-button:hover{background:var(--soft)}.prompt-label{min-width:0;flex:1;display:grid;gap:3px}.prompt-label strong,.prompt-label small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}.prompt-label small{font-weight:400}.icon-button{width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;background:transparent;border:0;border-radius:12px}.icon-button svg,.prompt-select svg{width:20px;height:20px;flex-shrink:0}.icon-button[aria-pressed=true] svg{fill:currentColor}.prompt-actions{display:flex;flex-wrap:wrap;gap:4px;padding:4px 0 8px 6px}.prompt-actions button{min-height:44px;background:transparent;border:0;text-align:left}.prompt-actions button:hover{background:var(--soft)}.prompt-actions [data-action=delete]{color:var(--negative)}.prompt-detail{padding:4px 6px 0}.prompt-detail p{max-height:none;margin:0 0 4px;font-size:13px}.toolbar{gap:8px}.toolbar select{min-width:0}.panel button:focus-visible{outline-color:var(--focus)}",
"dialog{color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:18px;padding:20px;width:min(340px,calc(100vw - 32px));max-height:calc(100vh - 32px);box-shadow:0 20px 56px rgba(0,0,0,.2);pointer-events:auto}dialog::backdrop{background:rgba(0,0,0,.52)}dialog h3{margin:0 0 8px;font-size:17px}dialog p{margin:0 0 20px;line-height:1.5;overflow-wrap:anywhere}dialog .row{justify-content:flex-end}dialog button{min-height:44px}dialog .danger{color:var(--negative);border-color:var(--negative)}@media(forced-colors:active){.icon-button,.prompt-select,dialog{border:1px solid ButtonText}}"
 ,".composer-dock{position:absolute;right:16px;bottom:82px;display:flex;align-items:center;gap:6px;pointer-events:none;z-index:1}.composer-dock .launcher{position:static;min-width:44px;width:44px;height:44px;min-height:44px}.composer-dock .temporary-shortcut{position:static;pointer-events:auto;border:1px solid var(--gc-launch-line);background:var(--gc-launch-surface);color:var(--gc-launch-text);border-radius:9999px;width:44px;height:44px;min-height:44px;min-width:44px;box-shadow:0 6px 18px rgba(0,0,0,.12)}.composer-dock .temporary-shortcut:hover{background:var(--gc-launch-hover)}.dock-notice{position:absolute;bottom:calc(100% + 6px);right:0;width:min(250px,calc(100vw - 24px));padding:9px 12px;border-radius:12px;background:var(--bg);color:var(--fg);border:1px solid var(--line);font-size:12px;line-height:1.4;box-shadow:0 8px 24px #0002}.composer-dock[data-placement=above] .dock-notice{bottom:calc(100% + 6px)}"
].join("\n");
shadow.append(css);
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const btn=(txt,fn,cls)=>{const b=el("button",txt,cls);b.type="button";b.addEventListener("click",()=>Promise.resolve().then(fn).catch(e=>status(e.message||"Action failed")));return b;};
const launch=el("button",null,"launcher");launch.type="button";
launch.setAttribute("aria-label","Open ChatGPT Enhancer prompts");launch.setAttribute("aria-expanded","false");launch.setAttribute("aria-controls","gc-enhancer-panel");launch.title="Prompts (Alt+Shift+G)";
const glyph=document.createElementNS("http://www.w3.org/2000/svg","svg");
for(const [key,value] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",focusable:"false"}))glyph.setAttribute(key,value);
// aiPrompt glyph from GoreeCloud/gc-ui 0e11c62 (MIT).
for(const d of ["M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 8h10m-10 4h6","M16 11v3m-1.5-1.5h3"]){const path=document.createElementNS(glyph.namespaceURI,"path");path.setAttribute("d",d);glyph.append(path);}
const dock=el("div",null,"composer-dock");dock.setAttribute("role","group");dock.setAttribute("aria-label","GoreeCloud composer shortcuts");
const dockNotice=el("div",null,"dock-notice");dockNotice.hidden=true;dockNotice.setAttribute("role","status");
launch.append(glyph);dock.append(launch,dockNotice);shadow.append(dock);
launch.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();openPanel();});
const panel=el("section",null,"panel");panel.hidden=true;panel.id="gc-enhancer-panel";panel.setAttribute("role","region");panel.setAttribute("aria-label","ChatGPT Enhancer");shadow.append(panel);
const header=el("header"), heading=el("div");heading.append(el("h2","ChatGPT Enhancer"),el("small","GoreeCloud · Local workspace"));header.append(heading,btn("Close",toggle));panel.append(header);
const nav=el("nav"), body=el("div",null,"body"), feedback=el("div","Stored on this device · Alt+Shift+G","status");feedback.setAttribute("role","status");if(startupWarning)feedback.textContent=startupWarning;
const tabs=[["library","Prompts"],["chat","Chat tools"],["settings","Settings"]];
for(const [key,title] of tabs){const b=btn(title,()=>{view=key;selected=null;using=false;render();});b.dataset.view=key;nav.append(b);}
panel.append(nav,body,feedback);
function status(msg){feedback.textContent=msg;}
const dialog=el("dialog");dialog.setAttribute("aria-labelledby","gc-dialog-title");dialog.setAttribute("aria-describedby","gc-dialog-text");shadow.append(dialog);
let resolveDialog=null, dialogFocus=null;
function confirmAction(title,text,action,danger=false){
 if(dialog.open)return Promise.resolve(false);
 dialogFocus=shadow.activeElement;
 const h=el("h3",title);h.id="gc-dialog-title";const detail=el("p",text);detail.id="gc-dialog-text";
 const row=el("div",null,"row");const cancel=btn("Cancel",()=>dialog.close("cancel"));cancel.setAttribute("autofocus","");
 const accept=btn(action,()=>dialog.close("accept"),danger?"danger":"primary");row.append(cancel,accept);dialog.replaceChildren(h,detail,row);
 return new Promise(resolve=>{resolveDialog=resolve;try{dialog.showModal();cancel.focus();}catch{resolveDialog=null;resolve(false);status("Confirmation unavailable");}});
}
dialog.addEventListener("cancel",e=>{e.preventDefault();e.stopPropagation();dialog.close("cancel");});
dialog.addEventListener("close",()=>{const resolve=resolveDialog;resolveDialog=null;if(dialogFocus?.isConnected)dialogFocus.focus();resolve?.(dialog.returnValue==="accept");});
function iconButton(label,paths,fn,pressed){
 const b=btn(null,fn,"icon-button");b.setAttribute("aria-label",label);b.title=label;
 if(pressed!==undefined)b.setAttribute("aria-pressed",String(pressed));
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");for(const [k,v] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",focusable:"false"}))svg.setAttribute(k,v);
 for(const d of paths){const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",d);svg.append(path);}b.append(svg);return b;
}

// Native Temporary Chat only. Never infer privacy from a guessed URL.
function visibleControl(node){
 return node.isConnected&&!node.disabled&&node.getAttribute("aria-disabled")!=="true"&&!node.closest("[hidden],[aria-hidden='true'],[inert]")&&node.getClientRects().length>0&&getComputedStyle(node).visibility==="visible";
}
let noticeTimer=0;
function dockMessage(message){
 dockNotice.textContent=message;dockNotice.hidden=false;
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{dockNotice.hidden=true;},8000);
}
async function startTemporary(){
 // A content-page script cannot use the extension as an arbitrary tab opener.
 if(!navigator.userActivation?.isActive){dockMessage("Use the Temporary Chat button or Alt+Shift+L.");return;}
 let result;
 try{result=await browser.runtime.sendMessage({type:"gc-start-temporary-chat"});}catch{result={ok:false,error:"Temporary Chat unavailable — refresh ChatGPT and retry."};}
 if(!result?.ok&&!result?.opened){const msg=result?.error||"Temporary Chat unavailable";if(panel.hidden)dockMessage(msg);else status(msg);}
}
const temporaryShortcut=iconButton("Start Temporary Chat (Alt+Shift+L)",["M3 10h18M5 10l2-6h10l2 6","M3 15h2m6 0h2m6 0h2","M5 15a3 3 0 1 0 6 0m2 0a3 3 0 1 0 6 0"],startTemporary);
temporaryShortcut.classList.add("temporary-shortcut");dock.insertBefore(temporaryShortcut,dockNotice);
let dockFrame=0,observedAnchor=null,anchorResize=null,dockObserver=null;
function scheduleDock(){if(!dockFrame)dockFrame=requestAnimationFrame(()=>{dockFrame=0;placeDock();});}
function placeDock(){
 if(!host.isConnected){dockObserver?.disconnect();anchorResize?.disconnect();window.removeEventListener("resize",scheduleDock);window.removeEventListener("scroll",scheduleDock,true);return;}
 const field=composer();
 let anchor=field;
 const form=field?.closest("form");
 if(form){const r=form.getBoundingClientRect();if(r.width>0&&r.height>0&&r.height<=320)anchor=form;}
 if(anchor!==observedAnchor){anchorResize?.disconnect();observedAnchor=anchor;if(anchor&&anchorResize)anchorResize.observe(anchor);}
 const r=anchor?.getBoundingClientRect();
 const pos=C.dockPosition(r,innerWidth,innerHeight,94,44);
 // If a visible composer leaves no non-overlapping space, keep the keyboard
 // and toolbar shortcuts available instead of covering the native composer.
 const onScreen=r&&r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
 dock.style.visibility=onScreen&&!pos?"hidden":"visible";
 if(pos){dock.style.left=pos.left+"px";dock.style.top=pos.top+"px";dock.style.right="auto";dock.style.bottom="auto";dock.dataset.placement=pos.placement;}
 else{dock.style.removeProperty("left");dock.style.removeProperty("top");dock.style.removeProperty("right");dock.style.removeProperty("bottom");dock.dataset.placement="fallback";}
}
function watchDock(){
 if(typeof ResizeObserver!=="undefined")anchorResize=new ResizeObserver(scheduleDock);
 window.addEventListener("resize",scheduleDock);window.addEventListener("scroll",scheduleDock,true);
 dockObserver=new MutationObserver(records=>{
  if(records.some(m=>m.target!==host&&!host.contains(m.target)))scheduleDock();
 });
 dockObserver.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["id","role","contenteditable","hidden","aria-hidden","inert","data-chatgpt-composer"]});
 placeDock();
}
function openPanel(){
 if(!panel.hidden)return;
 priorFocus=document.activeElement;
 panel.hidden=false;dock.hidden=true;launch.hidden=true;launch.setAttribute("aria-expanded","true");
 try{render();}catch(e){body.replaceChildren(el("p","Unable to open the prompt library. Refresh ChatGPT and try again."));status("Panel rendering failed");}
 header.querySelector("button").focus();
}
function closePanel(restore=true){
 if(panel.hidden||dialog.open)return;
 panel.hidden=true;dock.hidden=false;launch.hidden=false;scheduleDock();launch.setAttribute("aria-expanded","false");
 if(restore){if(priorFocus?.isConnected&&priorFocus!==host)priorFocus.focus();else launch.focus();}
}
function toggle(restore=true){if(panel.hidden)openPanel();else closePanel(restore);}
shadow.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden&&!dialog.open){e.stopPropagation();toggle();}});
browser.runtime.onMessage.addListener((m,sender)=>{
 if(m?.type==="gc-toggle-library"){toggle();return Promise.resolve(true);}
 if(m?.type==="gc-revision-draft"&&sender?.id===browser.runtime.id&&!sender.tab)return Promise.resolve(prepareRevisionDraft(m.text));
});
async function persist(op){
 const result=await browser.runtime.sendMessage({type:"gc-library-mutate",op});
 if(!result?.ok)throw Error(result?.error||"Library write failed");
 prompts=C.library(result.prompts);
}
browser.storage.onChanged.addListener((changes,area)=>{if(area!=="local")return;if(changes[KEY]){prompts=changes[KEY].newValue===undefined?C.fromStorage({[C.LEGACY]:data[C.LEGACY]},KEY):C.library(changes[KEY].newValue);if(!panel.hidden&&view==="library"&&!selected&&!using&&!dialog.open)render();}if(changes[PREF]){prefs=C.preferences(changes[PREF].newValue);applyPrefs();}});
function applyPrefs(){document.documentElement.classList.toggle("gc-wide",prefs.wide);document.documentElement.classList.toggle("gc-wrap",prefs.wrap);GCProjectEditor.setEnabled(prefs.projectEditor);}
applyPrefs();
function field(label,value="",multi=false){const l=el("label",label),i=el(multi?"textarea":"input");i.value=value;l.append(i);return [l,i];}
function searchBox(placeholder){const i=el("input");i.type="search";i.placeholder=placeholder;i.setAttribute("aria-label",placeholder);return i;}
// Keep focus and search selection across storage-driven library replacement.
function libraryFocus(){
 const node=shadow.activeElement;if(!node||!body.contains(node))return null;
 const row=node.closest("[data-prompt-id]");
 if(row&&node.dataset.action)return {id:row.dataset.promptId,action:node.dataset.action};
 if(node.dataset.focus)return {key:node.dataset.focus,start:node.selectionStart,end:node.selectionEnd};
 return null;
}
function restoreLibraryFocus(saved){
 if(!saved||panel.hidden||view!=="library"||selected||using)return;
 let node;
 if(saved.id)node=[...body.querySelectorAll("[data-prompt-id]")].find(n=>n.dataset.promptId===saved.id)?.querySelector('[data-action="'+saved.action+'"]');
 else node=[...body.querySelectorAll("[data-focus]")].find(n=>n.dataset.focus===saved.key);
 node??=body.querySelector('[data-focus="search"]');
 if(!node)return;
 node.focus({preventScroll:true});
 if(saved.key==="search"&&typeof saved.start==="number")node.setSelectionRange(saved.start,saved.end);
}
function refreshLibrary(){if(!panel.hidden&&view==="library"&&!selected&&!using&&!dialog.open)render();}
function render(){const saved=body.querySelector(".library-list")&&view==="library"&&!selected?libraryFocus():null;using=false;body.replaceChildren();for(const b of nav.children)b.setAttribute("aria-pressed",String(b.dataset.view===view));if(view==="library"){if(selected)editor(selected);else library();}else if(view==="chat")chatTools();else settings();restoreLibraryFocus(saved);}
function library(){
 const search=searchBox("Search titles, tags or prompts");const tools=el("div",null,"toolbar"), tags=el("select"), all=el("option","All tags");all.value="";tags.append(all);tags.setAttribute("aria-label","Filter by tag");
 for(const t of [...new Set(prompts.flatMap(p=>p.tags))].sort()){const o=el("option",t);o.value=t;tags.append(o);}
 search.dataset.focus="search";tags.dataset.focus="tag";search.value=libraryQuery;tags.value=libraryTag;if(tags.selectedIndex<0)tags.value="";
 const fav=el("input");fav.type="checkbox";fav.dataset.focus="favorites";fav.checked=libraryFavorites;const f=el("label","Favorites ");f.style.margin="0";f.append(fav);tools.append(tags,f,btn("+ New",()=>{selected={id:crypto.randomUUID(),title:"",body:"",tags:[],favorite:false};render();},"primary"));
 const folder=el("select");folder.setAttribute("aria-label","Filter by folder");folder.dataset.focus="folder";
 for(const [value,label] of [["all","All folders"],["root","Unfiled"],...C.folders(prompts).map(path=>["path:"+path,"  ".repeat(path.split("/").length-1)+path.split("/").at(-1)])]){const o=el("option",label);o.value=value;folder.append(o);}
 folder.value=libraryFolder;if(folder.selectedIndex<0)folder.value="all";
 const count=el("small"), list=el("div",null,"library-list");body.append(search,folder,tools,count,list);
 const draw=()=>{
 const saved=list.contains(shadow.activeElement)?libraryFocus():null;
 libraryQuery=search.value;libraryTag=tags.value;libraryFavorites=fav.checked;libraryFolder=folder.value;list.replaceChildren();
 const items=C.filter(prompts,search.value,tags.value,fav.checked,folder.value==="all"?null:folder.value==="root"?"":folder.value.slice(5));
 count.textContent=items.length+" prompts";if(!items.length)list.append(el("p","No matching prompts","empty"));
 for(const p of items){
  const item=el("article",null,"item"),top=el("div",null,"prompt-main");
  const open=btn(null,()=>copyAndInsert(p.body),"prompt-select");open.dataset.action="use";open.setAttribute("aria-label","Use prompt: "+p.title);open.title="Copy and append to composer";
  const label=el("span",null,"prompt-label");label.append(el("strong",(p.pinned?"Pinned · ":"")+p.title),el("small",p.folder||p.tags.join(" · ")||"Unfiled"));open.append(label);
  const favorite=iconButton(p.favorite?"Remove favorite":"Add favorite",["m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"],async()=>{await persist({kind:"favorite",id:p.id});refreshLibrary();},p.favorite);favorite.dataset.action="favorite";
  const more=iconButton("More actions: "+p.title,["M5 12h.01M12 12h.01M19 12h.01"],()=>{expandedPrompt=expandedPrompt===p.id?null:p.id;draw();});
  more.dataset.action="more";more.setAttribute("aria-expanded",String(expandedPrompt===p.id));item.dataset.promptId=p.id;
  top.append(open,favorite,more);item.append(top);
  if(expandedPrompt===p.id){
   const detail=el("div",null,"prompt-detail");detail.append(el("p",p.body));item.append(detail);
   const actions=el("div",null,"prompt-actions");
   const add=(key,label,fn)=>{const button=btn(label,fn);button.dataset.action=key;actions.append(button);};
   add("preview","Preview / fill variables",()=>use(p));
   add("edit","Edit",()=>{selected={...p};render();});
   add("pin",p.pinned?"Unpin":"Pin",async()=>{await persist({kind:"pin",id:p.id,pinned:!p.pinned});refreshLibrary();status(p.pinned?"Prompt unpinned":"Prompt pinned");});
   add("duplicate","Duplicate",async()=>{await persist({kind:"duplicate",expected:p});refreshLibrary();status("Prompt duplicated");});
   add("delete","Delete",async()=>{if(await confirmAction("Delete prompt?","Remove “"+p.title+"” from this local library. This cannot be undone.","Delete",true)){await persist({kind:"delete",expected:p});expandedPrompt=null;refreshLibrary();status("Prompt deleted");}});
   item.append(actions);
  }
  list.append(item);
 }
 restoreLibraryFocus(saved);
};
 search.addEventListener("input",draw);tags.addEventListener("change",draw);fav.addEventListener("change",draw);folder.addEventListener("change",draw);draw();
}
function editor(p){body.append(btn("Back to library",()=>{selected=null;render();}));const [a,title]=field("Title",p.title),[b,tags]=field("Tags (comma separated)",p.tags.join(", ")),[c,content]=field("Prompt · use {{variable}} for placeholders",p.body,true);const [f,folder]=field("Folder path (e.g. Development/Reviews)",p.folder||"");folder.maxLength=240;title.maxLength=120;content.maxLength=C.LIMIT;body.append(a,b,c,f,btn("Save prompt",async()=>{const n=C.normalize({...p,title:title.value,tags:tags.value.split(","),body:content.value,folder:folder.value});await persist(p.title?{kind:"edit",expected:p,prompt:n}:{kind:"create",prompt:n});selected=null;render();status("Prompt saved");},"primary"));}
function use(p){using=true;body.replaceChildren();body.append(btn("Back to library",render),el("h2",p.title));const values=Object.create(null), inputs=[];for(const k of C.variables(p.body)){const [l,i]=field(k,"",true);i.maxLength=C.LIMIT;body.append(l);inputs.push([k,i]);}
 const [label,preview]=field("Preview / edit before inserting",p.body,true);body.append(label);const refresh=()=>{for(const [k,i] of inputs)values[k]=i.value;preview.value=C.fill(p.body,values);};for(const [,i] of inputs)i.addEventListener("input",refresh);if(inputs.length)refresh();
 body.append(btn("Copy and insert",()=>copyAndInsert(preview.value),"primary"),btn("Copy prompt",()=>copy(preview.value)));
}
function composer(){
 const groups=['#prompt-textarea[contenteditable=true],textarea#prompt-textarea','form[data-chatgpt-composer] [contenteditable=true][role=textbox],form[data-chatgpt-composer] textarea','main form [contenteditable=true][role=textbox],main form textarea,[role=main] form [contenteditable=true][role=textbox],[role=main] form textarea'];
 for(const selector of groups){
  const candidates=[...document.querySelectorAll(selector)].filter(n=>visibleControl(n)&&!n.readOnly&&!n.closest('[role="dialog"],dialog,.gc-project-revision,#gc-enhancer-host'));
  if(candidates.length)return candidates.length===1?candidates[0]:null;
 }
 return null;
}
// No request is submitted. The user reviews the prepared draft and presses Send.
function revisionDestination(){
 const u=new URL(location.href);
 return u.origin==="https://chatgpt.com"&&u.pathname==="/"&&u.searchParams.getAll("temporary-chat").length===1&&u.searchParams.get("temporary-chat")==="true"&&!u.hash;
}
function emptyRevisionComposer(node){
 if(node instanceof HTMLTextAreaElement)return node.value==="";
 // ProseMirror represents an empty document as one paragraph with a trailing
 // BR. Ignore layout newlines only when no actual text or rich content exists.
 return node.textContent===""&&[...node.querySelectorAll("*")].every(n=>n.tagName==="P"||n.tagName==="BR");
}
function prepareRevisionDraft(text){
 if(!revisionDestination()||typeof text!=="string"||!text.trim()||text.length>40000)return "blocked";
 const node=composer();
 if(!node)return "waiting";
 if(!emptyRevisionComposer(node))return "blocked";
 node.focus();
 if(composer()!==node||!emptyRevisionComposer(node)||!revisionDestination())return "blocked";
 if(node instanceof HTMLTextAreaElement){
  if(node.maxLength>=0&&text.length>node.maxLength)return "blocked";
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(node,text);
  node.dispatchEvent(new Event("input",{bubbles:true}));
  if(node.value!==text)return "blocked";
 }else{
  const range=document.createRange();range.selectNodeContents(node);range.collapse(false);
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  if(!document.execCommand("insertText",false,text))return "blocked";
  // Rich-text editors may use extra layout newlines. Verify actual wording
  // without mistaking a successful execCommand return value for insertion.
  if(node.innerText.replace(/\s+/g," ").trim()!==text.replace(/\s+/g," ").trim())return "blocked";
 }
 dockMessage("Revision request prepared. Review and press Send when ready.");
 return "inserted";
}
// One explicit selection, one clipboard write and at most one draft mutation.
let inserting=false;
const draftText=node=>node instanceof HTMLTextAreaElement?node.value:node.innerText??"";
async function copyAndInsert(text){
 if(inserting)return;
 if(typeof text!=="string"||!text.trim())throw Error("Prompt is empty");
 if(text.length>100000)throw Error("Rendered prompt is too long");
 inserting=true;
 const node=composer(), source=location.href, original=node?draftText(node):null;
 let copied=false;
 try{
  try{await navigator.clipboard.writeText(text);copied=true;}catch{}
  const prefix=copied?"Copied. ":"Clipboard unavailable. ";
  if(!node||!node.isConnected||composer()!==node||location.href!==source||draftText(node)!==original){
   status(prefix+"Composer unavailable or changed; draft untouched.");return;
  }
  const suffix=(original.length?"\n\n":"")+text;
  if(node instanceof HTMLTextAreaElement&&node.maxLength>=0&&original.length+suffix.length>node.maxLength){
   status(prefix+"Composer length limit exceeded; draft untouched.");return;
  }
  node.focus();
  if(!node.isConnected||composer()!==node||location.href!==source||draftText(node)!==original){
   status(prefix+"Composer changed; draft untouched.");return;
  }
  if(node instanceof HTMLTextAreaElement){
   const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set;
   setter.call(node,original+suffix);
   node.setSelectionRange(node.value.length,node.value.length);
   node.dispatchEvent(new Event("input",{bubbles:true}));
   if(node.value!==original+suffix){status(prefix+"Composer changed after insertion; review before sending.");return;}
  }else{
   const range=document.createRange();range.selectNodeContents(node);range.collapse(false);
   const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
   if(!document.execCommand("insertText",false,suffix)){
    status(prefix+"Insertion unavailable; review the draft.");return;
   }
  }
  closePanel(false);node.focus();
  dockMessage(copied?"Copied and inserted. Review before sending.":"Inserted; clipboard unavailable. Review before sending.");
 }finally{inserting=false;}
}
async function copy(text){try{await navigator.clipboard.writeText(text);status("Copied");}catch{throw Error("Clipboard unavailable; select text and copy manually.");}}
function messages(){return globalThis.GCConversation.scan(document);}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=el("a");a.href=url;a.download=name;shadow.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function chatTools(){
 const actions=el("div",null,"stack");
 const last=()=>{const m=messages().filter(n=>n.role==="assistant").at(-1);if(!m)throw Error("No loaded assistant response");return copy(m.text);};
 const exportChat=(markdown)=>{const m=messages();if(!m.length)throw Error("No loaded messages");download(markdown?"chatgpt-conversation.md":"chatgpt-conversation.txt",markdown?GCConversation.markdown(m):m.map(n=>n.role.toUpperCase()+"\\n"+n.text).join("\\n\\n"),markdown?"text/markdown":"text/plain");status("Export requested");};
 actions.append(btn("Start Temporary Chat",startTemporary),btn("Copy last loaded response",last),btn("Download loaded conversation (.txt)",()=>exportChat(false)),btn("Download Markdown (.md)",()=>exportChat(true)),btn("Focus composer",()=>{const c=composer();if(!c)throw Error("Composer unavailable");toggle(false);c.focus();}));
 const s=searchBox("Search loaded conversation"), list=el("div",null,"stack"), summary=el("small"), controls=el("div",null,"toolbar");
 const filter=el("select");filter.setAttribute("aria-label","Filter conversation role");
 for(const [value,label] of [["all","All messages"],["user","Your messages"],["assistant","Assistant"]]){const opt=el("option",label);opt.value=value;filter.append(opt);}
 controls.append(filter,btn("Refresh",()=>draw()));
 const diagnostic=el("details");diagnostic.append(el("summary","Compatibility diagnostics"),el("p","Only structural counts. No chat text, identifiers or URLs."));const report=el("pre");report.style.whiteSpace="pre-wrap";diagnostic.append(report,btn("Copy diagnostic counts",()=>copy(report.textContent)));
 body.append(actions,el("h3","Conversation outline"),s,controls,summary,diagnostic,list);
 const draw=()=>{
  list.replaceChildren();const q=s.value.trim().toLowerCase();const all=messages();
  const m=all.filter(n=>(filter.value==="all"||n.role===filter.value)&&(!q||n.text.toLowerCase().includes(q)));
  summary.textContent=m.length+" of "+all.length+" loaded messages";
  report.textContent=JSON.stringify(GCConversation.diagnostics(document,all),null,2);
  if(!m.length)list.append(el("p",all.length?"No matching loaded messages":"No supported loaded messages found. Use Refresh or copy the diagnostic counts for troubleshooting.","empty"));
  for(const n of m){list.append(btn((n.role==="user"?"You: ":"Assistant: ")+n.text.slice(0,140),()=>{if(!n.node.isConnected)throw Error("Message changed. Refresh outline.");closePanel(false);n.node.scrollIntoView({block:"center",behavior:"instant"});},"full"));}
 };
 s.addEventListener("input",draw);filter.addEventListener("change",draw);draw();
}
function settings(){body.append(el("h3","Reading preferences"));for(const [key,label] of [["wide","Wide conversation (best effort)"],["wrap","Wrap long code lines"],["projectEditor","Expand Project Instructions editor"]]){const l=el("label",label+" "),i=el("input");i.type="checkbox";i.checked=!!prefs[key];l.append(i);i.addEventListener("change",async()=>{try{const result=await browser.runtime.sendMessage({type:"gc-library-mutate",op:{kind:"preference",key,value:i.checked}});if(!result?.ok)throw Error(result?.error||"Preference write failed");prefs=C.preferences(result.prefs);applyPrefs();}catch(e){i.checked=!!prefs[key];status("Setting could not be saved");}});body.append(l);}
 body.append(el("h3","Library backup"),btn("Export prompts",()=>{download("goreecloud-prompts.json",C.backup(prompts),"application/json");status("Backup export requested");}));const file=el("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Choose current or legacy prompt library backup");body.append(file,btn("Merge backup (keep existing)",async()=>{const f=file.files[0];if(!f)throw Error("Choose a backup file");if(f.size>1024*1024)throw Error("Backup exceeds 1 MiB");const next=C.parseBackup(await f.text());if(await confirmAction("Merge backup?","Add "+next.length+" prompts. Existing prompts are retained; conflicting IDs get new IDs.","Merge")){await persist({kind:"merge",prompts:next});status("Library merged");}}),btn("Replace library from backup (current or legacy)",async()=>{const f=file.files[0];if(!f)throw Error("Choose a backup file");if(f.size>1024*1024)throw Error("Backup exceeds 1 MiB");const next=C.parseBackup(await f.text());const expected=prompts.slice();if(await confirmAction("Replace library?","Replace the local library with "+next.length+" prompts. Export your current library first.","Replace",true)){await persist({kind:"replace",expected,prompts:next});status("Library imported");}}),el("h3","Privacy & scope"),el("p","Prompts and settings remain in Firefox local extension storage. Chat tools read loaded messages only when opened. Nothing is sent by this extension. Inserting a prompt never submits it. Exported files are not encrypted. Legacy snippets are available when no new library exists; older drafts and preferences are not imported or deleted. Independent extension; not affiliated with OpenAI."));}
// Replace stale extension hosts after a new content-script instance initializes.
for(const old of document.querySelectorAll("#gc-enhancer-host"))old.remove();
document.documentElement.append(host);
globalThis.__gcEnhancerMount=host;
watchDock();
})();
