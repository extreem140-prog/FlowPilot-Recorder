(()=>{"use strict";
if(globalThis.__flowPilotV2)return;globalThis.__flowPilotV2=true;
let active=false,start=0,queue=Promise.resolve(),failure=false;
const tags=FlowScenario.tags;
function tag(e){return tags.has(e.localName)?e.localName:null;}
function path(e){const parts=[];while(e&&e.nodeType===1){const t=tag(e);if(!t)return null;let n=1,p=e;while((p=p.previousElementSibling))if(p.localName===t)n++;parts.unshift(t+":nth-of-type("+n+")");e=e.parentElement;}return parts.join(" > ");}
function capture(ev){if(!active||!ev.isTrusted||!(ev.target instanceof Element))return;const e=ev.target.closest("button,a,input,select,textarea,[role=button],[role=checkbox]")||ev.target;if(e.isContentEditable||e.closest("input[type=password], [contenteditable=true]"))return;const selector=path(e);if(!selector)return;const item={action:ev.type==="change"?"field-change":ev.type,selector,tag:tag(e)};if(!FlowScenario.valid(selector))return;
 const write=chrome.runtime.sendMessage({action:"append",item}).catch(()=>null);
 queue=queue.then(async()=>{if(!(await write)?.ok){failure=true;active=false;}});
}
addEventListener("pagehide",()=>active=false);
document.addEventListener("visibilitychange",()=>{if(document.hidden)active=false;});
for(const name of ["click","change","dblclick"])document.addEventListener(name,capture,true);
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.action==="start"){active=true;failure=false;start=performance.now();reply({ok:true});}else if(m.action==="stop"){active=false;queue.then(()=>reply({ok:!failure}));return true;}else if(m.action==="inspect"){try{if(!FlowScenario.valid(m.selector))throw Error();const matches=document.querySelectorAll(m.selector);reply({ok:true,count:matches.length,visible:matches.length===1&&matches[0].getClientRects().length>0&&!matches[0].matches(':disabled')&&matches[0].checkVisibility({opacityProperty:true,visibilityProperty:true})});}catch{reply({ok:false});}}});
})();