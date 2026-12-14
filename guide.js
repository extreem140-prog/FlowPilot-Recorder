// Isolated world. Only position and visibility checks, scrolling and a visual cue.
// Never dispatch input, focus a control or read its value, text or destination.
(()=>{
 "use strict";
 if(globalThis.flowGuideInstalled)return;
 globalThis.flowGuideInstalled=true;
 let session=null;
 chrome.runtime.onConnect.addListener(channel=>{
  if(channel.name!=="flow-guide"||channel.sender?.id!==chrome.runtime.id)return;
  session?.();
  let steps,index=0,delay,retries,timer,animation,frame,closed=false,phase="init";
  const events=new AbortController();
  session=finish;
  function finish(result="stopped"){
   if(closed)return;
   closed=true;
   session=null;
   events.abort();
   clearTimeout(timer);
   cancelAnimationFrame(frame);
   animation?.cancel();
   try{channel.postMessage({result});}catch{}
   channel.disconnect();
  }
  function listen(target,name){
   target.addEventListener(name,()=>finish("inactive"),{signal:events.signal,capture:true});
  }
  for(const name of ["pagehide","hashchange","popstate","visibilitychange","resize"])listen(window,name);
  if(window.navigation)listen(window.navigation,"navigate");
  window.addEventListener("blur",()=>{if(phase!=="armed")finish();},{signal:events.signal});
  channel.onDisconnect.addListener(()=>{void chrome.runtime.lastError;finish();});
  function visible(el){
   return !el.closest('[inert],[aria-disabled="true"],[aria-hidden="true"],input[type=password]') &&
    !el.matches(":disabled") && el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  }
  function position(el){
   const {x,y,width,height}=el.getBoundingClientRect();
   return [x,y,width,height];
  }
  function accessible(el,box){
   const [x,y,w,h]=box;
   return w>0&&h>0&&el.contains(document.elementFromPoint(x+w/2,y+h/2));
  }
  function active(){
   return !closed&&!document.hidden&&document.hasFocus();
  }
  function advance(){
   clearTimeout(timer);
   cancelAnimationFrame(frame);
   animation?.cancel();
   if(++index===steps.length)return finish("done");
   if(pinTarget())schedule();
  }
  let initial;
  function pinTarget(){
   // The native acknowledgement precedes delivery of F8 to the document.
   // Bind the node before reporting readiness, never after the command arrives.
   const targets=document.querySelectorAll(steps[index].selector);
   if(targets.length>1)return finish("unsafe");
   initial=targets[0];
   return true;
  }
  function schedule(){
   phase="waiting";
   channel.postMessage({result:"waiting",index});
   timer=setTimeout(()=>find(retries),delay);
  }
  function find(left){
   if(!active())return finish();
   const step=steps[index];
   const matches=document.querySelectorAll(step.selector);
   if(initial&&matches[0]!==initial)return finish("unsafe");
   if(!matches.length&&left>0){
    timer=setTimeout(()=>find(left-1),delay);
    return;
   }
   const el=matches[0];
   if(!matches.length)return finish("missing");
   if(matches.length!==1)return finish("unsafe");
   if(!visible(el))return finish("blocked");
   el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
   const box=position(el);
   function stable(){
    return active()&&el.isConnected&&document.querySelector(step.selector)===el&&
     visible(el)&&position(el).every((n,j)=>n===box[j])&&accessible(el,box);
   }
   if(!stable())return finish("unsafe");
   if(step.action==="wait")return advance();
   animation=el.animate([{outline:"4px solid #005fcc",outlineOffset:"3px"}],
    {duration:1,fill:"forwards"});
   phase="manual";
   channel.postMessage({result:"manual",index});
   function watch(){
    if(!stable())return finish("unsafe");
    frame=requestAnimationFrame(watch);
   }
   watch();
   timer=setTimeout(()=>finish("timeout"),120000);
   check=stable;
  }
  let check;
  channel.onMessage.addListener(m=>{
   if(closed)return;
   try{
    if(m.action==="prepare"&&phase==="init"){
     steps=FlowScenario.parse({version:3,events:m.steps}).filter(s=>s.enabled);
     delay=m.delay;retries=m.retries;
     if(!steps.length||document.hidden||!Number.isInteger(delay)||delay<200||delay>5000||
        !Number.isInteger(retries)||retries<0||retries>5)return finish();
     if(!pinTarget())return;
     phase="armed";
     channel.postMessage({result:"armed"});
    }else if(m.action==="resume"&&active()){
     if(phase==="armed")schedule();
     else if(phase==="manual"){
      if(!check())return finish("unsafe");
      advance();
     }
    }else finish();
   }catch{finish("unsafe");}
  });
 });
})();
