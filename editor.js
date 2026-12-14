"use strict";
const $=id=>document.getElementById(id);
let steps=[];
const {normalize,parse}=FlowScenario;
function message(t){$("status").textContent=t;}
function button(label,fn,disabled=false){const b=document.createElement("button");b.textContent=label;b.disabled=disabled;b.onclick=fn;return b;}
const labels={click:"Щелчок",dblclick:"Двойной щелчок","field-change":"Изменение поля",wait:"Ожидание",checkpoint:"Проверка вручную"};
let dragging=null;
const historyStack=[];
function remember(){
 if(historyStack.length>=30)historyStack.shift();
 // Step objects are replaced on change, so undo only needs a shallow array.
 historyStack.push(steps.slice());
}
function move(from,to){
 if(from===to||from<0||to<0||to>=steps.length)return;
 remember();
 const [item]=steps.splice(from,1);
 steps.splice(to,0,item);
 render(to);
 message("Шаг перемещён на позицию "+(to+1));
}
function insert(i,action){
 if(steps.length>=5000)return message("Достигнут предел 5000 шагов.");
 remember();
 steps.splice(i,0,{...steps[i],action,enabled:true});
 render(i);
 message("Добавлено: "+labels[action]);
}
function render(focusIndex){
 dragging=null;
 const body=$("rows");
 body.replaceChildren();
 $("undo").disabled=!historyStack.length;
 steps.forEach((s,i)=>{
  const tr=document.createElement("tr");
  for(const value of [i+1,labels[s.action]+" / "+s.tag,s.selector]){
   const td=document.createElement("td");
   td.textContent=value;
   tr.append(td);
  }
  const handle=tr.children[0];
  handle.draggable=true;
  handle.title="Перетащите шаг за номер";
  handle.ondragstart=e=>{
   dragging=i;
   e.dataTransfer.effectAllowed="move";
   e.dataTransfer.setData("application/x-flowpilot-step","move");
  };
  handle.ondragend=()=>{dragging=null;};
  tr.ondragover=e=>{
   if(dragging===null)return;
   e.preventDefault();
   tr.classList.add("target");
  };
  tr.ondragleave=()=>tr.classList.remove("target");
  tr.ondrop=e=>{
   e.preventDefault();
   tr.classList.remove("target");
   if(dragging!==null)move(dragging,i);
  };
  tr.children[2].className="path";
  const td=document.createElement("td"),c=document.createElement("input");
  c.type="checkbox";
  c.checked=s.enabled;
  c.setAttribute("aria-label","Включить шаг "+(i+1));
  c.onchange=()=>{
   remember();
   steps[i]={...steps[i],enabled:c.checked};
   $("undo").disabled=false;
  };
  td.append(c,button("Пауза",()=>insert(i,"checkpoint")),button("Ожидание",()=>insert(i,"wait")),
   button("↑",()=>move(i,i-1),i===0),button("↓",()=>move(i,i+1),i===steps.length-1),
   button("Удалить",()=>{
    remember();
    steps.splice(i,1);
    render(Math.min(i,steps.length-1));
    message("Удалён шаг "+(i+1));
   }));
  tr.append(td);
  body.append(tr);
 });
 body.children[focusIndex]?.querySelector("input").focus();
}
$("undo").onclick=()=>{
 if(!historyStack.length)return;
 steps=historyStack.pop();
 render();
 message("Последняя правка отменена.");
};
$("file").onchange=async()=>{try{const f=$("file").files[0];if(!f)return;if(f.size>20*1024*1024)throw Error("Файл слишком большой");const next=parse(JSON.parse(await f.text()));historyStack.length=0;steps=next;render();message("Импортировано: "+steps.length);}catch(e){message("Ошибка импорта: недопустимый формат");}finally{$("file").value="";}};
$("check").onclick=()=>{try{steps.forEach(normalize);message("Структура корректна. Включено: "+steps.filter(s=>s.enabled).length+". Это не проверка соответствия реальному интерфейсу.");}catch(e){message("Ошибка проверки сценария");}};
$("save").onclick=()=>{try{const events=steps.map(normalize);const u=URL.createObjectURL(FlowScenario.encode({version:3,events}));const a=document.createElement("a");a.href=u;a.download="flowpilot-scenario.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){message("Ошибка проверки сценария");}};