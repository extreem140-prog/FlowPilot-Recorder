const status=document.getElementById("status"),list=document.getElementById("steps");
async function tab(){return (await chrome.tabs.query({active:true,currentWindow:true}))[0];}
async function run(fn){try{await fn()}catch(e){status.textContent="Ошибка: "+e.message}}
async function send(action,extra={}){const t=await tab();return chrome.tabs.sendMessage(t.id,{action,...extra});}
async function inject(){const t=await tab();await chrome.scripting.executeScript({target:{tabId:t.id},files:["recorder.js"]});}
async function refresh(){const {events=[]}=await chrome.storage.local.get("events");list.replaceChildren();for(const [i,e] of events.entries()){const o=document.createElement("option");o.value=String(i);o.textContent=(i+1)+". "+e.action+" / "+e.tag;list.append(o);}return events;}
document.getElementById("start").onclick=()=>run(async()=>{await inject();await send("start");status.textContent="Запись включена";});
document.getElementById("stop").onclick=()=>run(async()=>{const r=await send("stop");await refresh();status.textContent=r.ok?"Запись остановлена":"Ошибка сохранения записи";});
document.getElementById("clear").onclick=()=>run(async()=>{try{await send("stop")}catch{}await chrome.storage.local.remove("events");await refresh();status.textContent="Запись очищена";});
document.getElementById("export").onclick=()=>run(async()=>{try{await send("stop")}catch{}const events=await refresh();const u=URL.createObjectURL(new Blob([JSON.stringify({version:2,events},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="flowpilot-structure-v2.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status.textContent="Экспортировано: "+events.length;});
document.getElementById("inspect").onclick=()=>run(async()=>{const i=list.selectedIndex;const {events=[]}=await chrome.storage.local.get("events");if(i<0||!events[i])throw Error("Выберите шаг");await inject();const r=await send("inspect",{selector:events[i].selector});status.textContent=r.ok?"Совпадений: "+r.count+"; видим: "+(r.visible?"да":"нет"):"Некорректный селектор";});
run(refresh);