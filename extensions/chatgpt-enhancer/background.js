/* SPDX-License-Identifier: MIT */
// Do not open unsolicited tabs when a restored page or revoked site access
// leaves no receiver. Require a positive response from the top-frame UI.
async function toggle(tab, type="gc-toggle-library") {
  if (!tab || tab.id == null) return;
  let acknowledged=false;
  try {
    acknowledged=(await browser.tabs.sendMessage(tab.id,{type},{frameId:0}))===true;
  } catch {
    // No private page URLs or browser error details are retained.
  }
  try {
    await browser.action.setBadgeText({tabId:tab.id,text:acknowledged?"":"!"});
    await browser.action.setTitle({tabId:tab.id,title:acknowledged?"ChatGPT Enhancer":"ChatGPT Enhancer unavailable — open chatgpt.com, check site access, then refresh"});
  } catch {
    // The user may have closed or navigated the tab.
  }
}
browser.action.onClicked.addListener(tab=>toggle(tab));

// Only explicit extension gestures may open a fresh ChatGPT tab. Do not
// navigate the source tab or assume that a query parameter enables privacy.
let temporaryPending=null;
function startTemporary(){
  if(temporaryPending)return Promise.resolve({ok:false,error:"Temporary Chat is already opening"});
  const operation=(async()=>{
    let tab;
    try{tab=await browser.tabs.create({url:"https://chatgpt.com/",active:true});}
    catch{return {ok:false,error:"Could not open a new ChatGPT tab"};}
    if(tab?.id==null)return {ok:false,error:"New ChatGPT tab unavailable"};
    let result="waiting";
    for(let attempt=0;attempt<32;attempt++){
      try{result=await browser.tabs.sendMessage(tab.id,{type:"gc-activate-temporary-chat"},{frameId:0});}
      catch{result="waiting";}
      if(result==="requested"||result==="already-active"||result==="blocked")break;
      if(attempt<31)await new Promise(resolve=>setTimeout(resolve,250));
    }
    const invoked=result==="requested"||result==="already-active";
    try{
      await browser.action.setBadgeText({tabId:tab.id,text:invoked?"":"!"});
      await browser.action.setTitle({tabId:tab.id,title:invoked?"Temporary Chat control selected — verify mode before sending":"Temporary Chat not confirmed — select the native Temporary Chat control manually"});
      if(!invoked)await browser.tabs.sendMessage(tab.id,{type:"gc-temporary-chat-guidance"},{frameId:0});
    }catch{}
    return {ok:invoked,opened:true,error:invoked?undefined:"New chat opened; select Temporary Chat manually before sending"};
  })();
  temporaryPending=operation;
  return operation.finally(()=>{if(temporaryPending===operation)temporaryPending=null;});
}
browser.commands.onCommand.addListener(async name=>{
  if(name==="toggle-library"){const [tab]=await browser.tabs.query({active:true,currentWindow:true});await toggle(tab);}
  if(name==="start-temporary-chat")await startTemporary();
});

// Single extension-owned writer; no site credentials or network calls.
const writeLibrary=globalThis.GCEnhancer.writer(browser.storage.local,"gcPromptsV1");
browser.runtime.onMessage.addListener((message,sender)=>{
  if(message?.type!=="gc-library-mutate"&&message?.type!=="gc-start-temporary-chat")return;
  let allowed=false;
  try{allowed=sender.id===browser.runtime.id&&sender.frameId===0&&new URL(sender.url).origin==="https://chatgpt.com";}catch{}
  if(!allowed)return Promise.resolve({ok:false,error:message.type==="gc-library-mutate"?"Unauthorized library request":"Unauthorized Temporary Chat request"});
  if(message.type==="gc-start-temporary-chat")return startTemporary();
  return writeLibrary(message.op).then(value=>message.op?.kind==="preference"?({ok:true,prefs:value}):({ok:true,prompts:value}),error=>({ok:false,error:error.message||"Library write failed"}));
});
