"use strict";
importScripts("scenario.js","storage.js");
let guideTab=null;
let port=null, ready=false, trainer=null, handshakeTimer;

function stopTrainer(){
 if(guideTab!==null)badge(guideTab,"","Сопровождение остановлено");
 guideTab=null;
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
 if(m.action==="guide-stop"){stopTrainer();reply({ok:true});return;}
 if(m.action==="guide-prepare"){
  if(!ready){reply({ok:false});return;}
  try{
   const steps=FlowScenario.parse({version:3,events:m.steps}).filter(s=>s.enabled);
   if(!steps.length||!Number.isInteger(m.tabId)||typeof m.documentId!=="string")throw Error();
   stopTrainer();
   const client=chrome.tabs.connect(m.tabId,{documentId:m.documentId,name:"flow-guide"});
   trainer=client;
   guideTab=m.tabId;
   let acknowledged=false;
   const timeout=setTimeout(()=>{
    if(trainer===client&&!acknowledged){stopTrainer();reply({ok:false});}
   },3000);
   client.onMessage.addListener(msg=>{
    if(trainer!==client)return;
    if(msg.result==="armed"&&!acknowledged){
     clearTimeout(timeout);
     acknowledged=true;
     badge(m.tabId,"▶","Сопровождение готово");
     reply({ok:true});
    }else if(["manual","waiting"].includes(msg.result)&&steps[msg.index]){
     const manual=msg.result==="manual";
     badge(m.tabId,manual?String(msg.index+1):"…",
       "Шаг "+(msg.index+1)+" из "+steps.length+(manual?". Проверьте цель вручную.":". Ожидание."));
    }else{
     if(!acknowledged)reply({ok:false});
     const done=msg.result==="done",unsafe=msg.result==="unsafe";
     stopTrainer();
     badge(m.tabId,done?"✓":unsafe?"!":"",done?"Проверка завершена":unsafe?"Цель изменилась или недоступна":"Остановлено");
    }
   });
   client.onDisconnect.addListener(()=>{
    void chrome.runtime.lastError;
    clearTimeout(timeout);
    if(!acknowledged)reply({ok:false});
    if(trainer===client)stopTrainer();
   });
   client.postMessage({action:"prepare",steps,delay:m.delay,retries:m.retries});
   return true;
  }catch{stopTrainer();reply({ok:false});return;}
 }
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

function badge(tabId,text,title){
 chrome.action.setBadgeText({tabId,text}).catch(()=>{});
 chrome.action.setTitle({tabId,title}).catch(()=>{});
}

// The document can be frozen before it receives a visibility event.
chrome.tabs.onActivated.addListener(({tabId})=>{
 if(guideTab!==null&&tabId!==guideTab)stopTrainer();
});
chrome.tabs.onRemoved.addListener(tabId=>{
 if(tabId===guideTab)stopTrainer();
});
