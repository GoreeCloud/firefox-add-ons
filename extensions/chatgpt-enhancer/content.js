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
let libraryQuery="", libraryTag="", libraryFavorites=false, libraryFolder="all";

const host=document.createElement("div");host.id="gc-enhancer-host";
// Isolate the stacking context from host-page utility rules; only controls receive input.
for(const [key,value] of Object.entries({position:"fixed",inset:"0",zIndex:"2147483647",pointerEvents:"none",display:"block",margin:"0",padding:"0",border:"0",transform:"none",overflow:"visible"})){
 host.style.setProperty(key.replace(/[A-Z]/g,x=>"-"+x.toLowerCase()),value,"important");
}
const shadow=host.attachShadow({mode:"closed"});
const css=document.createElement("style");
css.textContent=[
":host{all:initial;color-scheme:light dark;font:14px system-ui,sans-serif;--bg:#fff;--fg:#1d2633;--muted:#58677b;--line:#d7dfe8;--soft:#f1f5f9;--accent:#245bc4;--on:#fff;}",
"@media(prefers-color-scheme:dark){:host{--bg:#18212c;--fg:#f2f5fa;--muted:#b4c1d2;--line:#3a485b;--soft:#253142;--accent:#a9c5ff;--on:#132342;}}",
"*{box-sizing:border-box}button,input,textarea,select{font:inherit;color:inherit}button{cursor:pointer;border:1px solid var(--line);background:var(--soft);border-radius:9px;padding:8px 11px;min-height:34px}button:hover{border-color:var(--accent)}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}button.primary{background:var(--accent);color:var(--on);border-color:var(--accent)}",
// Launcher subset from GoreeCloud/gc-ui 0e11c62, MIT: control-lg, radius-full, icon-lg, motion-fast, ease and shadow-2.
".launcher{position:absolute;z-index:1;right:16px;bottom:82px;width:52px;height:52px;min-height:52px;display:grid;place-items:center;padding:0;border-radius:9999px;border:1px solid var(--gc-launch-line);background:var(--gc-launch-surface);color:var(--gc-launch-text);box-shadow:0 10px 32px rgba(0,0,0,.13);pointer-events:auto;transition:transform 120ms cubic-bezier(.2,.8,.2,1),background 120ms cubic-bezier(.2,.8,.2,1)}.launcher svg{width:24px;height:24px;pointer-events:none}.launcher:hover{background:var(--gc-launch-hover);transform:translateY(-2px);border-color:var(--gc-launch-line)}.launcher:active{transform:scale(.96)}.launcher:focus-visible{outline:2px solid var(--gc-launch-focus);outline-offset:3px}",
":host{--gc-launch-surface:#FFFFFF;--gc-launch-text:#202020;--gc-launch-line:#D2D2D2;--gc-launch-hover:#EEEEEE;--gc-launch-focus:#404040}@media(prefers-color-scheme:dark){:host{--gc-launch-surface:#1C1C1C;--gc-launch-text:#F4F4F4;--gc-launch-line:#595959;--gc-launch-hover:#292929;--gc-launch-focus:#D0D0D0}}@media(prefers-reduced-motion:reduce){.launcher{transition:none}.launcher:hover,.launcher:active{transform:none}}@media(forced-colors:active){.launcher{box-shadow:none}}",
".panel{position:absolute;z-index:2;pointer-events:auto;right:12px;top:12px;bottom:12px;width:min(410px,calc(100vw - 24px));display:flex;flex-direction:column;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:18px;box-shadow:0 12px 50px #0004;overflow:hidden} [hidden]{display:none!important}",
"header,nav,.toolbar,.row{display:flex;align-items:center;gap:8px}header{padding:15px 16px 10px;justify-content:space-between}h2{font-size:17px;margin:0}small,.sub{color:var(--muted);font-size:12px}nav{padding:0 16px 12px;border-bottom:1px solid var(--line)}nav button{flex:1}nav [aria-pressed=true]{border-color:var(--accent);color:var(--accent);font-weight:650}",
".body{padding:14px 16px;overflow:auto;flex:1;min-height:0}input:not([type=checkbox]),textarea,select{width:100%;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:9px;min-height:38px}textarea{resize:vertical;min-height:110px}label{display:block;font-weight:600;margin:10px 0 5px}.toolbar{margin:9px 0;flex-wrap:wrap}.toolbar select{flex:1;width:auto}.stack{display:grid;gap:9px}.item{padding:12px;background:var(--bg);border:1px solid var(--line);border-radius:12px;overflow-wrap:anywhere}.item strong{font-size:14px}.item p{color:var(--muted);margin:7px 0;white-space:pre-wrap;max-height:65px;overflow:hidden;font-size:12px}.item .row{flex-wrap:wrap}.status{padding:9px 16px;border-top:1px solid var(--line);font-size:12px;min-height:36px;color:var(--muted)}.grow{flex:1}.tag{display:inline-block;margin:0 5px 4px 0;padding:2px 6px;border-radius:6px;background:var(--soft);font-size:11px}.section{margin:10px 0 20px}.section h3{font-size:14px;margin:0 0 8px}.full{width:100%;text-align:left}.empty{color:var(--muted);padding:20px 0;text-align:center}",
"@media(forced-colors:active){button,.panel,.item,input,textarea{border:1px solid ButtonText}.primary{forced-color-adjust:auto}}"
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
launch.append(glyph);shadow.append(launch);
launch.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();openPanel();});
const panel=el("section",null,"panel");panel.hidden=true;panel.id="gc-enhancer-panel";panel.setAttribute("role","region");panel.setAttribute("aria-label","ChatGPT Enhancer");shadow.append(panel);
const header=el("header"), heading=el("div");heading.append(el("h2","ChatGPT Enhancer"),el("small","GoreeCloud · Local workspace"));header.append(heading,btn("Close",toggle));panel.append(header);
const nav=el("nav"), body=el("div",null,"body"), feedback=el("div","Stored on this device · Alt+Shift+G","status");feedback.setAttribute("role","status");if(startupWarning)feedback.textContent=startupWarning;
const tabs=[["library","Prompts"],["chat","Chat tools"],["settings","Settings"]];
for(const [key,title] of tabs){const b=btn(title,()=>{view=key;selected=null;using=false;render();});b.dataset.view=key;nav.append(b);}
panel.append(nav,body,feedback);
function status(msg){feedback.textContent=msg;}
function openPanel(){
 if(!panel.hidden)return;
 priorFocus=document.activeElement;
 panel.hidden=false;launch.hidden=true;launch.setAttribute("aria-expanded","true");
 try{render();}catch(e){body.replaceChildren(el("p","Unable to open the prompt library. Refresh ChatGPT and try again."));status("Panel rendering failed");}
 header.querySelector("button").focus();
}
function closePanel(restore=true){
 if(panel.hidden)return;
 panel.hidden=true;launch.hidden=false;launch.setAttribute("aria-expanded","false");
 if(restore){if(priorFocus?.isConnected&&priorFocus!==host)priorFocus.focus();else launch.focus();}
}
function toggle(restore=true){if(panel.hidden)openPanel();else closePanel(restore);}
shadow.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){e.stopPropagation();toggle();}});
browser.runtime.onMessage.addListener(m=>{if(m?.type==="gc-toggle-library"){toggle();return Promise.resolve(true);}});
async function persist(op){
 const result=await browser.runtime.sendMessage({type:"gc-library-mutate",op});
 if(!result?.ok)throw Error(result?.error||"Library write failed");
 prompts=C.library(result.prompts);
}
browser.storage.onChanged.addListener((changes,area)=>{if(area!=="local")return;if(changes[KEY]){prompts=changes[KEY].newValue===undefined?C.fromStorage({[C.LEGACY]:data[C.LEGACY]},KEY):C.library(changes[KEY].newValue);if(!panel.hidden&&view==="library"&&!selected&&!using)render();}if(changes[PREF]){prefs=C.preferences(changes[PREF].newValue);applyPrefs();}});
function applyPrefs(){document.documentElement.classList.toggle("gc-wide",prefs.wide);document.documentElement.classList.toggle("gc-wrap",prefs.wrap);}
applyPrefs();
function field(label,value="",multi=false){const l=el("label",label),i=el(multi?"textarea":"input");i.value=value;l.append(i);return [l,i];}
function searchBox(placeholder){const i=el("input");i.type="search";i.placeholder=placeholder;i.setAttribute("aria-label",placeholder);return i;}
function render(){using=false;body.replaceChildren();for(const b of nav.children)b.setAttribute("aria-pressed",String(b.dataset.view===view));if(view==="library"){if(selected)editor(selected);else library();}else if(view==="chat")chatTools();else settings();}
function library(){
 const search=searchBox("Search titles, tags or prompts");const tools=el("div",null,"toolbar"), tags=el("select"), all=el("option","All tags");all.value="";tags.append(all);tags.setAttribute("aria-label","Filter by tag");
 for(const t of [...new Set(prompts.flatMap(p=>p.tags))].sort()){const o=el("option",t);o.value=t;tags.append(o);}
 search.value=libraryQuery;tags.value=libraryTag;if(tags.selectedIndex<0)tags.value="";
 const fav=el("input");fav.type="checkbox";fav.checked=libraryFavorites;const f=el("label","Favorites ");f.style.margin="0";f.append(fav);tools.append(tags,f,btn("+ New",()=>{selected={id:crypto.randomUUID(),title:"",body:"",tags:[],favorite:false};render();},"primary"));
 const folder=el("select");folder.setAttribute("aria-label","Filter by folder");
 for(const [value,label] of [["all","All folders"],["root","Unfiled"],...C.folders(prompts).map(path=>["path:"+path,"  ".repeat(path.split("/").length-1)+path.split("/").at(-1)])]){const o=el("option",label);o.value=value;folder.append(o);}
 folder.value=libraryFolder;if(folder.selectedIndex<0)folder.value="all";
 const count=el("small"), list=el("div",null,"stack");body.append(search,folder,tools,count,list);
 const draw=()=>{libraryQuery=search.value;libraryTag=tags.value;libraryFavorites=fav.checked;libraryFolder=folder.value;list.replaceChildren();const items=C.filter(prompts,search.value,tags.value,fav.checked,folder.value==="all"?null:folder.value==="root"?"":folder.value.slice(5));count.textContent=items.length+" prompts";if(!items.length)list.append(el("p","No matching prompts","empty"));for(const p of items){const card=el("article",null,"item");const top=el("div",null,"row");top.append(el("strong",p.title,"grow"),btn(p.favorite?"★":"☆",async()=>{await persist({kind:"favorite",id:p.id});draw();}));top.lastChild.setAttribute("aria-label",p.favorite?"Remove favorite":"Add favorite");if(p.pinned)top.firstChild.textContent="Pinned · "+p.title;card.append(top);if(p.folder)card.append(el("small",p.folder));for(const t of p.tags)card.append(el("span",t,"tag"));card.append(el("p",p.body));const actions=el("div",null,"row");actions.append(btn("Use prompt",()=>use(p),"primary"),btn("Edit",()=>{selected={...p};render();}),btn("Delete",async()=>{if(confirm("Delete this saved prompt?")){await persist({kind:"delete",expected:p});draw();status("Prompt deleted");}}),btn(p.pinned?"Unpin":"Pin",async()=>{await persist({kind:"pin",id:p.id,pinned:!p.pinned});draw();status(p.pinned?"Prompt unpinned":"Prompt pinned");}),btn("Duplicate",async()=>{await persist({kind:"duplicate",expected:p});draw();status("Prompt duplicated");}));card.append(actions);list.append(card);}};
 search.addEventListener("input",draw);tags.addEventListener("change",draw);fav.addEventListener("change",draw);folder.addEventListener("change",draw);draw();
}
function editor(p){body.append(btn("Back to library",()=>{selected=null;render();}));const [a,title]=field("Title",p.title),[b,tags]=field("Tags (comma separated)",p.tags.join(", ")),[c,content]=field("Prompt · use {{variable}} for placeholders",p.body,true);const [f,folder]=field("Folder path (e.g. Development/Reviews)",p.folder||"");folder.maxLength=240;title.maxLength=120;content.maxLength=C.LIMIT;body.append(a,b,c,f,btn("Save prompt",async()=>{const n=C.normalize({...p,title:title.value,tags:tags.value.split(","),body:content.value,folder:folder.value});await persist(p.title?{kind:"edit",expected:p,prompt:n}:{kind:"create",prompt:n});selected=null;render();status("Prompt saved");},"primary"));}
function use(p){using=true;body.replaceChildren();body.append(btn("Back to library",render),el("h2",p.title));const values=Object.create(null), inputs=[];for(const k of C.variables(p.body)){const [l,i]=field(k,"",true);i.maxLength=C.LIMIT;body.append(l);inputs.push([k,i]);}
 const [label,preview]=field("Preview / edit before inserting",p.body,true);body.append(label);const refresh=()=>{for(const [k,i] of inputs)values[k]=i.value;preview.value=C.fill(p.body,values);};for(const [,i] of inputs)i.addEventListener("input",refresh);if(inputs.length)refresh();
 body.append(btn("Insert into composer",()=>{if(!preview.value.trim())throw Error("Prompt is empty");if(preview.value.length>100000)throw Error("Rendered prompt is too long");insert(preview.value);toggle(false);},"primary"),btn("Copy prompt",()=>copy(preview.value)));
}
function composer(){return document.querySelector('#prompt-textarea[contenteditable=true], textarea#prompt-textarea, form [contenteditable=true][role=textbox], form textarea');}
function insert(text){const node=composer();if(!node||node.closest("#gc-enhancer-host"))throw Error("ChatGPT composer not found. Copy the prompt instead.");const old=node.value??node.innerText??"";if(old.trim()&&!confirm("Append this prompt to the existing draft?"))throw Error("Draft unchanged");node.focus();if(node instanceof HTMLTextAreaElement){const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set;setter.call(node,old.trim()?old+"\n\n"+text:text);node.dispatchEvent(new Event("input",{bubbles:true}));}else{const r=document.createRange();r.selectNodeContents(node);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);if(!document.execCommand("insertText",false,(old.trim()?"\n\n":"")+text))throw Error("Insertion unavailable. Copy the prompt instead.");}status("Inserted; review before sending.");}
async function copy(text){try{await navigator.clipboard.writeText(text);status("Copied");}catch{throw Error("Clipboard unavailable; select text and copy manually.");}}
function messages(){return [...document.querySelectorAll("main [data-message-author-role]")].filter(n=>["user","assistant"].includes(n.dataset.messageAuthorRole));}
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=el("a");a.href=url;a.download=name;shadow.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function chatTools(){const actions=el("div",null,"stack");actions.append(btn("Copy last loaded response",()=>{const m=messages().filter(n=>n.dataset.messageAuthorRole==="assistant").at(-1);if(!m)throw Error("No loaded assistant response");return copy(m.innerText);}),btn("Download loaded conversation (.txt)",()=>{const m=messages();if(!m.length)throw Error("No loaded messages");download("chatgpt-conversation.txt",m.map(n=>n.dataset.messageAuthorRole.toUpperCase()+"\n"+n.innerText).join("\n\n"),"text/plain");status("Export requested");}),btn("Focus composer",()=>{const c=composer();if(!c)throw Error("Composer unavailable");toggle(false);c.focus();}));
 const s=searchBox("Search loaded conversation"), list=el("div",null,"stack");body.append(actions,el("h3","Conversation outline"),s,list);const draw=()=>{list.replaceChildren();const q=s.value.trim().toLowerCase();const m=messages().filter(n=>q?n.innerText.toLowerCase().includes(q):n.dataset.messageAuthorRole==="user");if(!m.length)list.append(el("p","No matching loaded messages","empty"));for(const n of m){list.append(btn((n.dataset.messageAuthorRole==="user"?"You: ":"Assistant: ")+n.innerText.slice(0,140),()=>{toggle();n.scrollIntoView({block:"center",behavior:"instant"});},"full"));}};s.addEventListener("input",draw);draw();}
function settings(){body.append(el("h3","Reading preferences"));for(const [key,label] of [["wide","Wide conversation (best effort)"],["wrap","Wrap long code lines"]]){const l=el("label",label+" "),i=el("input");i.type="checkbox";i.checked=!!prefs[key];l.append(i);i.addEventListener("change",async()=>{try{const result=await browser.runtime.sendMessage({type:"gc-library-mutate",op:{kind:"preference",key,value:i.checked}});if(!result?.ok)throw Error(result?.error||"Preference write failed");prefs=C.preferences(result.prefs);applyPrefs();}catch(e){i.checked=!!prefs[key];status("Setting could not be saved");}});body.append(l);}
 body.append(el("h3","Library backup"),btn("Export prompts",()=>{download("goreecloud-prompts.json",C.backup(prompts),"application/json");status("Backup export requested");}));const file=el("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Choose current or legacy prompt library backup");body.append(file,btn("Merge backup (keep existing)",async()=>{const f=file.files[0];if(!f)throw Error("Choose a backup file");if(f.size>1024*1024)throw Error("Backup exceeds 1 MiB");const next=C.parseBackup(await f.text());if(confirm("Merge "+next.length+" prompts? Existing prompts are retained; conflicting IDs get new IDs.")){await persist({kind:"merge",prompts:next});status("Library merged");}}),btn("Replace library from backup (current or legacy)",async()=>{const f=file.files[0];if(!f)throw Error("Choose a backup file");if(f.size>1024*1024)throw Error("Backup exceeds 1 MiB");const next=C.parseBackup(await f.text());const expected=prompts.slice();if(confirm("Replace the local library with "+next.length+" prompts?")){await persist({kind:"replace",expected,prompts:next});status("Library imported");}}),el("h3","Privacy & scope"),el("p","Prompts and settings remain in Firefox local extension storage. Chat tools read loaded messages only when opened. Nothing is sent by this extension. Inserting a prompt never submits it. Exported files are not encrypted. Legacy snippets are available when no new library exists; older drafts and preferences are not imported or deleted. Independent extension; not affiliated with OpenAI."));}
// Replace stale extension hosts after a new content-script instance initializes.
for(const old of document.querySelectorAll("#gc-enhancer-host"))old.remove();
document.documentElement.append(host);
globalThis.__gcEnhancerMount=host;
})();
