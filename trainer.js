"use strict";
const byId=id=>document.getElementById(id);
const state=byId("state"), play=byId("play");
const targets=[...document.querySelectorAll("main > button")];
const example=targets.map((_,i)=>({action:"click",selector:
 "html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > button:nth-of-type("+(i+1)+")",tag:"button"}));
const lesson=byId("lesson");
const screens=["lesson1.html","lesson2.html","lesson3.html"];
let loading=false;
function showPage(i){
 const view=lesson.cloneNode(false);
 view.hidden=false;
 loading=true;
 view.onload=()=>{
  if(byId("lesson")!==view)return;
  loading=false;
 };
 view.src=screens[i];
 byId("lesson").replaceWith(view);
 byId("section").textContent=["Раздел А","Раздел Б","Итог"][i];
}
let draft=null,revision=0,scenario=[];
function controls(){
 const recording=draft!==null;
 byId("finish").disabled=!recording;
 for(const id of ["record","sample","route","file","delay"])byId(id).disabled=recording||!!port;
 byId("arm").disabled=byId("export").disabled=recording||!!port||!steps.length;
}
targets.forEach((button,i)=>button.onclick=event=>{
 if(event.isTrusted&&port)return stop("Ручной переход остановил выполнение.");
 if(draft!==null && event.isTrusted){
  if(i===2){
   if(draft.length>4998)return finishRecording();
   draft.push({...example[i],action:"checkpoint",enabled:true});
  }
  draft.push({...example[i],enabled:true});
  state.textContent="Записано переходов: "+draft.length;
  if(draft.length===5000)finishRecording();
 }
 showPage(i);
});
byId("record").onclick=()=>{
 stop();
 draft=[];
 controls();
 state.textContent="Запись. Выберите учебные страницы. «Стоп» отменяет новую запись.";
};
function finishRecording(){
 if(!draft?.length)return stop("Нет переходов. Запись отменена.");
 const events=draft;
 stop();
 load({version:3,events});
}
byId("finish").onclick=finishRecording;
byId("export").onclick=()=>{
 if(port||draft!==null||!steps.length)return;
 const link=document.createElement("a");
 link.href=URL.createObjectURL(FlowScenario.encode({version:3,events:scenario}));
 link.download="flowpilot-training.json";
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
const date=new Date(),month=date.getMonth();
date.setFullYear(date.getFullYear()+1);
if(date.getMonth()!==month)date.setDate(0);
byId("date").textContent=date.toLocaleDateString("ru");
let steps=[],port=null,index=0,timer,interval,layout,running=false;
function report(result,step=index){
 if(port)try{port.postMessage({result,step,total:steps.length});}catch{}
}
function stop(reason="Остановлено. Подготовьте сценарий заново.",result="stopped"){
 revision++;
 draft=null;
 clearTimeout(timer);
 running=false;
 play.disabled=true;
 report(result);
 const old=port;
 port=null;
 old?.disconnect();
 controls();
 state.textContent=reason;
}
function load(data){
 const clean=FlowScenario.parse(data);
 const next=clean.filter(s=>s.enabled);
 if(!next.length||next.some(s=>!["click","wait","checkpoint"].includes(s.action) ||
    !example.some(e=>e.selector===s.selector)))throw Error();
 // An imported scenario may disable or remove its checkpoint. Refuse to skip it.
 if(next.some((s,i)=>s.action==="click"&&s.selector===example[2].selector&&
    (next[i-1]?.action!=="checkpoint"||next[i-1].selector!==s.selector)))throw Error();
 scenario=clean;
 steps=next;
 controls();
 state.textContent="Учебных шагов: "+steps.length;
}
byId("route").onclick=()=>{
 stop();
 load({version:3,events:[example[0],example[1],{...example[2],action:"checkpoint"},example[2]]});
};
byId("sample").onclick=()=>{
 stop();
 load({version:3,events:[example[0],{...example[1],action:"checkpoint"},example[1]]});
};
byId("file").onchange=async e=>{
 stop();
 const current=revision;
 steps=[];scenario=[];
 controls();
 const file=e.target.files[0];
 e.target.value="";
 state.textContent="Чтение сценария…";
 try{
  if(!file||file.size>20*1024*1024)throw Error();
  const data=JSON.parse(await file.text());
  if(revision===current)load(data);
 }catch{if(revision===current)stop("Допустимы только учебные шаги. Перед итогом нужна включённая пауза для этой кнопки.");}
};
function rect(b){
 const {x,y,width,height}=b.getBoundingClientRect();
 return [x,y,width,height];
}
function tick(retries=2){
 if(!port||!running)return;
 if(document.hidden||!document.hasFocus())return stop();
 if(loading){
  if(retries===0)return stop("Не удалось открыть учебную страницу.","missing");
  timer=setTimeout(()=>tick(retries-1),200);
  return;
 }
 const step=steps[index];
 if(!step)return stop("Завершено. Шагов: "+index,"done");
 const i=example.findIndex(e=>e.selector===step.selector);
 const button=targets[i],matches=document.querySelectorAll(step.selector);
 if(!matches.length&&retries>0){
  timer=setTimeout(()=>tick(retries-1),200);
  return;
 }
 const box=rect(button);
 if(matches.length!==1||matches[0]!==button||button.matches(":disabled")||button.type!=="button"||button.form||button.closest("[inert]")||
    !button.checkVisibility({opacityProperty:true,visibilityProperty:true})||
    box.some((n,j)=>n!==layout[i][j])||
    document.elementFromPoint(box[0]+box[2]/2,box[1]+box[3]/2)!==button)
  return stop("Экран изменился. Проверьте учебную страницу.","unsafe");
 index++;
 state.textContent="Шаг "+index+" из "+steps.length;
 if(step.action==="checkpoint"){
  report("manual");
  running=false;
  play.disabled=false;
  state.textContent+=". Проверьте результат вручную и продолжите.";
  timer=setTimeout(()=>stop("Время проверки истекло. Подготовьте сценарий заново.","timeout"),120000);
  return;
 }
 if(step.action==="click")button.click();
 report("waiting");
 timer=setTimeout(()=>tick(),interval);
}
function resume(){
 if(!port||play.disabled||running)return;
 clearTimeout(timer);
 running=true;
 report("waiting",Math.min(index+1,steps.length));
 play.disabled=true;
 timer=setTimeout(()=>tick(),interval);
}
byId("arm").onclick=()=>{
 stop();
 interval=byId("delay").valueAsNumber;
 if(!steps.length||!Number.isInteger(interval)||interval<200||interval>5000)
  return stop("Выберите сценарий и паузу 200–5000 мс.");
 index=0;
 loading=false;
 byId("lesson").hidden=true;
 byId("section").textContent="Начало";
 const connection=chrome.runtime.connect({name:"training"});
 port=connection;
 controls();
 layout=targets.map(rect);
 connection.onDisconnect.addListener(()=>{
  void chrome.runtime.lastError;
  if(port===connection)stop("Нет связи. Подключите Windows и подготовьте заново.");
 });
 connection.onMessage.addListener(m=>{
  if(port!==connection)return;
  if(m.action==="armed"){report("armed");play.disabled=false;state.textContent="Готово к запуску";}
  else if(m.action==="resume")resume();
  else stop();
 });
};
play.onclick=resume;
byId("stop").onclick=()=>stop();
for(const event of ["blur","pagehide","hashchange","popstate","resize","visibilitychange"])
 addEventListener(event,()=>{if(port||draft!==null)stop();});
