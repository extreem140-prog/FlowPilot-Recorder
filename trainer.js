"use strict";
const byId=id=>document.getElementById(id);
const state=byId("state"), play=byId("play");
const targets=[...document.querySelectorAll("main > button")];
const example=targets.map((_,i)=>({action:"click",selector:
 "html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > button:nth-of-type("+(i+1)+")",tag:"button"}));
targets.forEach((button,i)=>button.onclick=()=>byId("section").textContent=i?"Раздел Б":"Раздел А");
const date=new Date(),month=date.getMonth();
date.setFullYear(date.getFullYear()+1);
if(date.getMonth()!==month)date.setDate(0);
byId("date").textContent=date.toLocaleDateString("ru");
let steps=[],port=null,index=0,timer,interval,layout,running=false;
function stop(reason="Остановлено. Подготовьте сценарий заново."){
 clearTimeout(timer);
 running=false;
 play.disabled=true;
 const old=port;
 port=null;
 old?.disconnect();
 state.textContent=reason;
}
function load(data){
 const next=FlowScenario.parse(data).filter(s=>s.enabled);
 if(!next.length||next.some(s=>!["click","wait","checkpoint"].includes(s.action) ||
    !example.some(e=>e.selector===s.selector)))throw Error();
 steps=next;
 state.textContent="Учебных шагов: "+steps.length;
}
byId("sample").onclick=()=>{
 stop();
 load({version:3,events:[example[0],{...example[1],action:"checkpoint"},example[1]]});
};
byId("file").onchange=async e=>{
 stop();
 steps=[];
 const file=e.target.files[0];
 try{
  if(!file||file.size>20*1024*1024)throw Error();
  const data=JSON.parse(await file.text());
  stop();
  load(data);
 }catch{steps=[];stop("Допустимы только шаги учебного примера.");}
 e.target.value="";
};
function rect(b){
 const {x,y,width,height}=b.getBoundingClientRect();
 return [x,y,width,height];
}
function tick(retries=2){
 if(!port||!running)return;
 if(document.hidden||!document.hasFocus())return stop();
 const step=steps[index];
 if(!step)return stop("Завершено. Шагов: "+index);
 const i=example.findIndex(e=>e.selector===step.selector);
 const button=targets[i],matches=document.querySelectorAll(step.selector);
 if(!matches.length&&retries>0){
  timer=setTimeout(()=>tick(retries-1),200);
  return;
 }
 const box=rect(button);
 if(matches.length!==1||matches[0]!==button||button.matches(":disabled")||
    !button.checkVisibility({opacityProperty:true,visibilityProperty:true})||
    box.some((n,j)=>n!==layout[i][j])||
    document.elementFromPoint(box[0]+box[2]/2,box[1]+box[3]/2)!==button)
  return stop("Экран изменился. Проверьте учебную страницу.");
 index++;
 state.textContent="Шаг "+index+" из "+steps.length;
 if(step.action==="checkpoint"){
  running=false;
  play.disabled=false;
  state.textContent+=". Проверьте результат вручную и продолжите.";
  return;
 }
 if(step.action==="click")button.click();
 timer=setTimeout(()=>tick(),interval);
}
function resume(){
 if(!port||play.disabled||running)return;
 running=true;
 play.disabled=true;
 timer=setTimeout(()=>tick(),interval);
}
byId("arm").onclick=()=>{
 stop();
 interval=byId("delay").valueAsNumber;
 if(!steps.length||!Number.isInteger(interval)||interval<200||interval>5000)
  return stop("Выберите сценарий и паузу 200–5000 мс.");
 index=0;
 layout=targets.map(rect);
 const connection=chrome.runtime.connect({name:"training"});
 port=connection;
 connection.onDisconnect.addListener(()=>{
  void chrome.runtime.lastError;
  if(port===connection)stop("Нет связи. Подключите Windows и подготовьте заново.");
 });
 connection.onMessage.addListener(m=>{
  if(port!==connection)return;
  if(m.action==="armed"){play.disabled=false;state.textContent="Готово к запуску";}
  else if(m.action==="resume")resume();
  else stop();
 });
};
play.onclick=resume;
byId("stop").onclick=()=>stop();
for(const event of ["blur","pagehide","hashchange","popstate","resize","visibilitychange"])
 addEventListener(event,()=>{if(port)stop();});
