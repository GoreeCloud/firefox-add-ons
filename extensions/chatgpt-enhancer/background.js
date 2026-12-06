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
browser.commands.onCommand.addListener(async name=>{
  if(name==="toggle-library"||name==="open-locked-chats") { const [tab]=await browser.tabs.query({active:true,currentWindow:true}); await toggle(tab,name==="open-locked-chats"?"gc-open-locked-chats":"gc-toggle-library"); }
});

// Single extension-owned writer; no site credentials or network calls.
const writeLibrary=globalThis.GCEnhancer.writer(browser.storage.local,"gcPromptsV1");
browser.runtime.onMessage.addListener((message,sender)=>{
  if(message?.type!=="gc-library-mutate")return;
  let allowed=false;
  try{allowed=sender.id===browser.runtime.id&&sender.frameId===0&&new URL(sender.url).origin==="https://chatgpt.com";}catch{}
  if(!allowed)return Promise.resolve({ok:false,error:"Unauthorized library request"});
  return writeLibrary(message.op).then(value=>message.op?.kind==="preference"?({ok:true,prefs:value}):({ok:true,prompts:value}),error=>({ok:false,error:error.message||"Library write failed"}));
});
