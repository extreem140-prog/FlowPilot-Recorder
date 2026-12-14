"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const manifest=JSON.parse(fs.readFileSync("manifest.json","utf8"));
assert.deepEqual([...manifest.permissions].sort(),["activeTab","nativeMessaging","scripting","storage"].sort());
assert.ok(!manifest.host_permissions?.length);
assert.ok(!manifest.optional_host_permissions?.length);
assert.ok(manifest.content_security_policy.extension_pages.includes("connect-src 'none'"));
assert.ok(manifest.content_security_policy.extension_pages.includes("form-action 'none'"));
for(const file of fs.readdirSync(".").filter(name=>name.endsWith(".js"))){
 const src=fs.readFileSync(file,"utf8");
 assert.ok(!/\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|captureVisibleTab|clipboard\s*\.)/.test(src),file+": prohibited API");
}
const vm=require("node:vm");
const listeners={};let handler;let saved=[];
class Element {
 constructor(){this.localName="input";this.nodeType=1;this.parentElement=null;this.previousElementSibling=null;this.value="SYNTHETIC_PATIENT_SECRET";}
 closest(s){return s.includes("password")?null:this;}
}
const context={addEventListener(){},Element,performance:{now:()=>0},document:{addEventListener:(n,f)=>listeners[n]=f},chrome:{storage:{local:{get:async()=>({events:saved}),set:async x=>{saved=x.events;}}},runtime:{sendMessage:async m=>{saved.push(m.item);return {ok:true}},onMessage:{addListener:f=>handler=f}}}};
vm.runInNewContext(fs.readFileSync("scenario.js","utf8"),context);
vm.runInNewContext(fs.readFileSync("recorder.js","utf8"),context);
(async()=>{
 handler({action:"start"},{},()=>{});
 listeners.change({type:"change",isTrusted:true,target:new Element()});
 await new Promise(resolve=>handler({action:"stop"},{},resolve));
 assert.equal(saved.length,1);
 assert.deepEqual(Object.keys(saved[0]).sort(),["action","selector","tag"]);
 assert.ok(!JSON.stringify(saved).includes("SYNTHETIC_PATIENT_SECRET"));
 console.log("Privacy smoke tests passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
