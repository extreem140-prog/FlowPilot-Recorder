"use strict";
importScripts("scenario.js","storage.js");
let port=null, ready=false;
function disconnect(){stopTrainer();const p=port;port=null;ready=false;if(p)p.disconnect();}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(s.id!==chrome.runtime.id||s.url!==chrome.runtime.getURL("popup.html"))return;
 if(m.action==="bridge-connect"){
  if(!port){try{const p=chrome.runtime.connectNative("com.flowpilot.bridge");port=p;ready=false;p.onMessage.addListener(x=>{if(port!==p)return;if(x?.protocol===1&&["stop","resume"].includes(x.action)){if(ready)trainer?.postMessage({action:x.action});return;}ready=x?.ok===true&&x.status==="ready";});p.onDisconnect.addListener(()=>{void chrome.runtime.lastError;if(port===p){stopTrainer();port=null;ready=false;}});p.postMessage({action:"ping"});}catch{disconnect();}}
  reply({connected:!!port,ready});
 }else if(m.action==="bridge-disconnect"){disconnect();reply({connected:false,ready:false});}
 else if(m.action==="bridge-status"){reply({connected:!!port,ready});}
});

let trainer=null;
function stopTrainer(){
 const old=trainer;
 trainer=null;
 old?.disconnect();
}
chrome.runtime.onConnect.addListener(client=>{
 if(client.sender?.id!==chrome.runtime.id ||
    client.sender.url!==chrome.runtime.getURL("trainer.html") ||
    client.sender.frameId!==0 || client.name!=="training" || !ready){
  client.disconnect();
  return;
 }
 stopTrainer();
 trainer=client;
 client.onDisconnect.addListener(()=>{if(trainer===client)trainer=null;});
 client.postMessage({action:"armed"});
});
