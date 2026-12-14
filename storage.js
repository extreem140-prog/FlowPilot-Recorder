"use strict";
// One writer for all documents. Session ownership survives service worker suspension.
let writes=Promise.resolve();
async function update(m,s) {
 const {owner}=await chrome.storage.session.get("owner");
 if(s.url===chrome.runtime.getURL("popup.html")){
  await chrome.storage.session.remove("owner");
  if(m.action==="clear")await chrome.storage.local.remove("events");
  if(m.action==="claim")await chrome.storage.session.set({owner:m.documentId});
  return {ok:true};
 }
 if(!owner || s.documentId!==owner || s.frameId!==0 || m.action!=="append")return {ok:false};
 const {action,selector,tag}=FlowScenario.normalize(m.item);
 if(!["click","field-change","dblclick"].includes(action))return {ok:false};
 const {events=[]}=await chrome.storage.local.get("events");
 if(events.length>=5000)return {ok:false};
 const clean=FlowScenario.parse({version:2,events}).map(({action,selector,tag})=>({action,selector,tag}));
 clean.push({action,selector,tag});
 await chrome.storage.local.set({events:clean});
 return {ok:true};
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(s.id!==chrome.runtime.id||!["claim","clear","release","append"].includes(m.action))return;
 writes=writes.then(()=>update(m,s)).then(reply,()=>reply({ok:false})).catch(()=>{});
 return true;
});
