const status=document.getElementById("status"),list=document.getElementById("steps");
async function tab(){return (await chrome.tabs.query({active:true,currentWindow:true}))[0];}
async function run(fn){try{await fn()}catch(e){status.textContent="Ошибка операции. Проверьте настройки и формат сценария."}}
async function send(action,extra={}){const t=await tab();return chrome.tabs.sendMessage(t.id,{action,...extra});}
async function inject(t){t??=await tab();
 const [result]=await chrome.scripting.executeScript({target:{tabId:t.id},files:["scenario.js","recorder.js"]});
 if(!result.documentId)throw Error();
 return result.documentId;
}
async function control(action,documentId){
 if(!(await chrome.runtime.sendMessage({action,documentId}))?.ok)throw Error();
}
async function refresh(){
 const {events=[]}=await chrome.storage.local.get("events");
 const clean=FlowScenario.parse({version:2,events});
 list.replaceChildren();for(const [i,e] of clean.entries()){const o=document.createElement("option");o.value=String(i);o.textContent=(i+1)+". "+e.action+" / "+e.tag;list.append(o);}return clean;}
document.getElementById("start").onclick=()=>run(async()=>{const t=await tab(),documentId=await inject(t);await control("claim",documentId);await chrome.tabs.sendMessage(t.id,{action:"start"},{documentId});status.textContent="Запись включена";});
document.getElementById("stop").onclick=()=>run(async()=>{await control("release");const r=await send("stop");await refresh();status.textContent=r.ok?"Запись остановлена":"Ошибка сохранения записи";});
document.getElementById("clear").onclick=()=>run(async()=>{try{await send("stop")}catch{}await control("clear");await refresh();status.textContent="Запись очищена";});
document.getElementById("export").onclick=()=>run(async()=>{try{await send("stop")}catch{}await control("release");const events=await refresh();const u=URL.createObjectURL(FlowScenario.encode({version:2,events}));const a=document.createElement("a");a.href=u;a.download="flowpilot-structure-v2.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status.textContent="Экспортировано: "+events.length;});
document.getElementById("inspect").onclick=()=>run(async()=>{const i=list.selectedIndex;const {events=[]}=await chrome.storage.local.get("events");if(i<0||!events[i])throw Error("Выберите шаг");await inject();const r=await send("inspect",{selector:events[i].selector});status.textContent=r.ok?"Совпадений: "+r.count+"; видим: "+(r.visible?"да":"нет"):"Некорректный селектор";});
run(refresh);
let imported=null, cursor=0, boundTab=null;
async function persistCheck(){await chrome.storage.session.set({flowpilotCheck:{imported,cursor,boundTab}});}
const restoreCheck=(async()=>{const {flowpilotCheck:s}=await chrome.storage.session.get('flowpilotCheck');if(s&&Number.isInteger(s.cursor)&&s.cursor>=0&&s.cursor<=s.imported?.length){imported=FlowScenario.parse({version:3,events:s.imported});cursor=s.cursor;boundTab=s.boundTab;status.textContent='Проверено: '+cursor+' / '+(imported?.length??0);}})();
let checking=false;
document.getElementById("scenario").onchange=()=>run(async()=>{await restoreCheck;const f=document.getElementById("scenario").files[0];if(!f)return;if(f.size>20*1024*1024)throw Error("Файл слишком большой");const d=JSON.parse(await f.text());const validated=FlowScenario.parse(d);imported=validated.filter(e=>e.enabled);cursor=0;boundTab=(await tab()).id;await persistCheck();status.textContent="Сценарий загружен: "+imported.length+" активных шагов";});
document.getElementById("next").onclick=()=>run(async()=>{await restoreCheck;if(checking)return;checking=true;try{if(!imported)throw Error("Импортируйте сценарий");if(cursor>=imported.length){status.textContent="Проверка завершена";return;}const t=await tab();if(t.id!==boundTab)throw Error("Вкладка изменилась");await chrome.scripting.executeScript({target:{tabId:t.id},files:["scenario.js","recorder.js"]});const step=imported[cursor];const result=await chrome.tabs.sendMessage(t.id,{action:"inspect",selector:step.selector});if(!result.ok||result.count!==1||!result.visible){status.textContent="Шаг "+(cursor+1)+": остановка — элемент отсутствует, скрыт или неоднозначен. Откройте нужный экран вручную и повторите проверку.";return;}cursor++;await persistCheck();status.textContent="Шаг "+cursor+" из "+imported.length+": найден один видимый элемент. Действие не выполнено.";}finally{checking=false;}});
document.getElementById("resetCheck").onclick=()=>run(async()=>{await restoreCheck;if(checking)return;cursor=0;await persistCheck();status.textContent="Проверка сброшена";});

async function bridgeCommand(action){const r=await chrome.runtime.sendMessage({action});status.textContent=r?.ready?"Bridge подключён":r?.connected?"Bridge подключается — проверьте статус":"Bridge отключён";}
document.getElementById("bridge").onclick=()=>run(()=>bridgeCommand("bridge-connect"));
document.getElementById("bridgeStatus").onclick=()=>run(()=>bridgeCommand("bridge-status"));
document.getElementById("bridgeOff").onclick=()=>run(()=>bridgeCommand("bridge-disconnect"));
