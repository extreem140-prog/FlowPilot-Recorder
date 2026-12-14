const status=document.getElementById('status');
async function tab(){return (await chrome.tabs.query({active:true,currentWindow:true}))[0];}
async function run(fn){try{await fn()}catch(e){status.textContent='Ошибка: '+e.message}}
async function send(action){const t=await tab();return chrome.tabs.sendMessage(t.id,{action});}
document.getElementById('start').onclick=()=>run(async()=>{const t=await tab();await chrome.scripting.executeScript({target:{tabId:t.id},files:['recorder.js']});await send('start');status.textContent='Запись включена в текущей вкладке';});
document.getElementById('stop').onclick=()=>run(async()=>{await send('stop');status.textContent='Запись остановлена';});
document.getElementById('clear').onclick=()=>run(async()=>{try{await send('stop')}catch{} await chrome.storage.local.remove('events');status.textContent='Запись очищена';});
document.getElementById('export').onclick=()=>run(async()=>{const {events=[]}=await chrome.storage.local.get('events');const u=URL.createObjectURL(new Blob([JSON.stringify({version:1,events},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='flowpilot-structure.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status.textContent=`Экспортировано: ${events.length}`;});
