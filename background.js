"use strict";
importScripts("scenario.js","storage.js");
let port=null, ready=false, trainer=null, handshakeTimer;

function stopTrainer(){
 const old=trainer;
 trainer=null;
 old?.disconnect();
}
function disconnect(){
 clearTimeout(handshakeTimer);
 const old=port;
 port=null;
 ready=false;
 stopTrainer();
 old?.disconnect();
}
function connect(){
 const current=chrome.runtime.connectNative("com.flowpilot.bridge");
 port=current;
 handshakeTimer=setTimeout(()=>{if(port===current&&!ready)disconnect();},5000);
 current.onDisconnect.addListener(()=>{
  void chrome.runtime.lastError;
  if(port!==current)return;
  port=null;
  disconnect();
 });
 current.onMessage.addListener(message=>{
  if(port!==current)return;
  if(!ready){
   if(message?.protocol!==1||message.ok!==true||message.status!=="ready")return disconnect();
   clearTimeout(handshakeTimer);
   ready=true;
   return;
  }
  if(message?.protocol!==1||!["stop","resume"].includes(message.action)||
     Object.keys(message).length!==2)return disconnect();
  try{trainer?.postMessage({action:message.action});}catch{stopTrainer();}
 });
 current.postMessage({action:"ping"});
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(s.id!==chrome.runtime.id||s.url!==chrome.runtime.getURL("popup.html"))return;
 if(m.action==="bridge-connect"){
  if(!port)try{connect();}catch{disconnect();}
 }else if(m.action==="bridge-disconnect")disconnect();
 else if(m.action!=="bridge-status")return;
 reply({connected:!!port,ready});
});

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
