/* SPDX-License-Identifier: MIT */
async function toggle(tab) {
  if (!tab || tab.id == null) return;
  try { await browser.tabs.sendMessage(tab.id, {type:"gc-toggle-library"}); }
  catch { await browser.tabs.create({url:"https://chatgpt.com/"}); }
}
browser.action.onClicked.addListener(toggle);
browser.commands.onCommand.addListener(async name=>{
  if(name==="toggle-library") { const [tab]=await browser.tabs.query({active:true,currentWindow:true}); await toggle(tab); }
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
