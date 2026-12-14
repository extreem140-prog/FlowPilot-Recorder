"use strict";
importScripts("scenario.js","storage.js");
let port=null, ready=false;
function disconnect(){const p=port;port=null;ready=false;if(p)p.disconnect();}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(s.id!==chrome.runtime.id||s.url!==chrome.runtime.getURL("popup.html"))return;
 if(m.action==="bridge-connect"){
  if(!port){try{const p=chrome.runtime.connectNative("com.flowpilot.bridge");port=p;ready=false;p.onMessage.addListener(x=>{if(port===p)ready=x?.ok===true&&x.status==="ready";});p.onDisconnect.addListener(()=>{void chrome.runtime.lastError;if(port===p){port=null;ready=false;}});p.postMessage({action:"ping"});}catch{disconnect();}}
  reply({connected:!!port,ready});
 }else if(m.action==="bridge-disconnect"){disconnect();reply({connected:false,ready:false});}
 else if(m.action==="bridge-status"){reply({connected:!!port,ready});}
});
