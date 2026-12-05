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
