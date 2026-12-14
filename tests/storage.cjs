const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
let listener;
function area(){
 const data={};
 return {get:async()=>structuredClone(data),set:async x=>Object.assign(data,x),remove:async k=>delete data[k]};
}
const storage={local:area(),session:area()};
const context={chrome:{storage,runtime:{id:"test",getURL:x=>x,onMessage:{addListener:f=>listener=f}}}};
for(const file of ["scenario.js","storage.js"])vm.runInNewContext(fs.readFileSync(file,"utf8"),context);
function send(action,documentId){
 const item={tag:"button",selector:"button:nth-of-type(1)",action:"click",extra:"SYNTHETIC"};
 return new Promise(resolve=>listener({action,item,documentId:"A"},{id:"test",frameId:0,documentId,url:documentId?"fixture":"popup.html"},resolve));
}
(async()=>{
 await send("claim");
 assert.equal((await send("append","B")).ok,false);
 await Promise.all([send("append","A"),send("append","A")]);
 const {events}=await storage.local.get();
 assert.equal(events.length,2);
 assert.equal(events[0].extra,undefined);
 await Promise.all([send("append","A"),send("clear"),send("append","A")]);
 assert.equal((await storage.local.get()).events,undefined);
 console.log("Storage tests passed");
})();
