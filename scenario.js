"use strict";
globalThis.FlowScenario = (() => {
 const tags = new Set("html body div span a button input select textarea label fieldset legend table tbody thead tr td th ul ol li section article main nav form dialog p svg path i strong small h1 h2 h3".split(" "));
 function valid(selector) {
  return typeof selector==="string" && selector.length<=12000 && selector.split(" > ").every(part=>{
   const match=/^([a-z][a-z0-9]*):nth-of-type\([1-9][0-9]{0,3}\)(?![\s\S])/.exec(part);
   return match && tags.has(match[1]);
  });
 }
 function normalize(e) {
  if(!e || !["click","field-change","dblclick","wait","checkpoint"].includes(e.action) ||
     !valid(e.selector) || e.tag!==e.selector.split(" > ").pop().split(":")[0] ||
     ("enabled" in e && typeof e.enabled!=="boolean")) throw Error("Недопустимый шаг");
  return {action:e.action,selector:e.selector,tag:e.tag,enabled:e.enabled!==false};
 }
 function parse(data) {
  if(![1,2,3].includes(data?.version)||!Array.isArray(data.events)||data.events.length>5000)
   throw Error("Неверный формат");
  return data.events.map(normalize);
 }
 function encode(data){
  const blob=new Blob([JSON.stringify({version:data.version,events:parse(data)})],{type:"application/json"});
  if(blob.size>20*1024*1024)throw Error("Слишком большой файл");
  return blob;
 }
 return {valid,normalize,parse,encode,tags};
})();
