const status=document.getElementById("status"),list=document.getElementById("steps");
async function tab(){return (await chrome.tabs.query({active:true,currentWindow:true}))[0];}
async function run(fn){try{await fn()}catch(e){status.textContent="Ошибка операции. Проверьте настройки и формат сценария."}}
async function send(action,extra={}){const t=await tab();return chrome.tabs.sendMessage(t.id,{action,...extra});}
async function inject(t){t??=await tab();
 const [result]=await chrome.scripting.executeScript({target:{tabId:t.id},files:["scenario.js","recorder.js","guide.js"]});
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
document.getElementById("start").onclick=()=>run(async()=>{await control("guide-stop");const t=await tab(),documentId=await inject(t);await control("claim",documentId);await chrome.tabs.sendMessage(t.id,{action:"start"},{documentId});status.textContent="Запись включена";});
document.getElementById("stop").onclick=()=>run(async()=>{await control("release");const r=await send("stop");await refresh();status.textContent=r.ok?"Запись остановлена":"Ошибка сохранения записи";});
document.getElementById("clear").onclick=()=>run(async()=>{try{await send("stop")}catch{}await control("clear");await refresh();status.textContent="Запись очищена";});
document.getElementById("export").onclick=()=>run(async()=>{try{await send("stop")}catch{}await control("release");const events=await refresh();const u=URL.createObjectURL(FlowScenario.encode({version:2,events}));const a=document.createElement("a");a.href=u;a.download="flowpilot-structure-v2.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status.textContent="Экспортировано: "+events.length;});
document.getElementById("inspect").onclick=()=>run(async()=>{const i=list.selectedIndex;const {events=[]}=await chrome.storage.local.get("events");if(i<0||!events[i])throw Error("Выберите шаг");const t=await tab(),documentId=await inject(t);const r=await chrome.tabs.sendMessage(t.id,{action:"inspect",selector:FlowScenario.normalize(events[i]).selector},{documentId});status.textContent=r.ok?"Совпадений: "+r.count+"; видим: "+(r.visible?"да":"нет"):"Некорректный селектор";});
run(refresh);
let imported=null, cursor=0, boundTab=null,boundDocument=null;
async function persistCheck(){await chrome.storage.session.set({flowpilotCheck:{imported,cursor,boundTab,boundDocument}});}
const restoreCheck=(async()=>{const {flowpilotCheck:s}=await chrome.storage.session.get('flowpilotCheck');if(s&&typeof s.boundDocument==="string"&&Number.isInteger(s.cursor)&&s.cursor>=0&&s.cursor<=s.imported?.length){imported=FlowScenario.parse({version:3,events:s.imported});cursor=s.cursor;boundTab=s.boundTab;boundDocument=s.boundDocument;status.textContent='Проверено: '+cursor+' / '+(imported?.length??0);}})().catch(()=>chrome.storage.session.remove("flowpilotCheck"));
let checking=false;
document.getElementById("scenario").onchange=()=>run(async()=>{await restoreCheck;const f=document.getElementById("scenario").files[0];if(!f)return;
await control("guide-stop");
imported=null;boundTab=null;boundDocument=null;cursor=0;
await chrome.storage.session.remove("flowpilotCheck");
document.getElementById("scenario").value="";
if(f.size>20*1024*1024)throw Error("Файл слишком большой");const d=JSON.parse(await f.text());const validated=FlowScenario.parse(d);const target=await tab(),doc=await inject(target);imported=validated.filter(e=>e.enabled);cursor=0;boundTab=target.id;boundDocument=doc;await persistCheck();status.textContent="Сценарий загружен: "+imported.length+" активных шагов";});
document.getElementById("next").onclick=()=>run(async()=>{await restoreCheck;if(checking)return;checking=true;try{if(!imported)throw Error("Импортируйте сценарий");if(cursor>=imported.length){status.textContent="Проверка завершена";return;}const t=await tab();if(t.id!==boundTab)throw Error("Вкладка изменилась");if(await inject(t)!==boundDocument){status.textContent="Страница изменилась. Загрузите сценарий заново.";return;}const step=imported[cursor];const result=await chrome.tabs.sendMessage(t.id,{action:"inspect",selector:step.selector},{documentId:boundDocument});if(!result.ok||result.count!==1||!result.visible){status.textContent="Шаг "+(cursor+1)+": остановка — элемент отсутствует, скрыт или неоднозначен. Откройте нужный экран вручную и повторите проверку.";return;}cursor++;await persistCheck();status.textContent="Шаг "+cursor+" из "+imported.length+": найден один видимый элемент. Действие не выполнено.";}finally{checking=false;}});
document.getElementById("resetCheck").onclick=()=>run(async()=>{await restoreCheck;if(checking)return;cursor=0;await persistCheck();status.textContent="Проверка сброшена";});

async function bridgeCommand(action){const r=await chrome.runtime.sendMessage({action});status.textContent=r?.ready?"Bridge подключён":r?.connected?"Bridge подключается — проверьте статус":"Bridge отключён";}
document.getElementById("bridge").onclick=()=>run(()=>bridgeCommand("bridge-connect"));
document.getElementById("bridgeStatus").onclick=()=>run(()=>bridgeCommand("bridge-status"));
document.getElementById("bridgeOff").onclick=()=>run(()=>bridgeCommand("bridge-disconnect"));

const delayField=document.getElementById("guideDelay"), retriesField=document.getElementById("guideRetries");
function validTiming(delay,retries){
 return Number.isInteger(delay)&&delay>=200&&delay<=5000&&Number.isInteger(retries)&&retries>=0&&retries<=5;
}
run(async()=>{
 const {timing}=await chrome.storage.local.get("timing");
 if(timing&&validTiming(timing.delay,timing.retries)){
  delayField.value=timing.delay;
  retriesField.value=timing.retries;
 }
});
document.getElementById("guideStop").onclick=()=>run(async()=>{
 await control("guide-stop");
 status.textContent="Сопровождение остановлено.";
});
document.getElementById("guide").onclick=()=>run(async()=>{
 await restoreCheck;
 const delay=delayField.valueAsNumber,retries=retriesField.valueAsNumber;
 if(!validTiming(delay,retries)){status.textContent="Пауза 200–5000 мс, повторы 0–5.";return;}
 if(!imported?.length){status.textContent="Загрузите сценарий с активными шагами.";return;}
 const t=await tab();
 if(t.id!==boundTab||await inject(t)!==boundDocument){
  status.textContent="Страница изменилась. Загрузите сценарий заново.";return;
 }
 await chrome.tabs.sendMessage(t.id,{action:"stop"},{documentId:boundDocument});
 await control("release");
 await chrome.storage.local.set({timing:{delay,retries}});
 const result=await chrome.runtime.sendMessage({action:"guide-prepare",tabId:t.id,documentId:boundDocument,steps:imported,delay,retries});
 status.textContent=result?.ok?"Готово. Закройте меню и нажмите клавишу запуска.":"Подключите Windows и повторите подготовку.";
});
