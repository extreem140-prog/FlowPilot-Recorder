const real=process.env.GITHUB_ACTIONS==="true" && process.platform==="win32";
 function pipe(action,attempt=0){
  return new Promise((resolve,reject)=>{
   const code=action==="resume"?2:3;
   const socket=require("node:net").connect("\\\\.\\pipe\\FlowPilot.Status.v1");
   socket.setTimeout(3000,()=>socket.destroy(Error("IPC timeout")));
   socket.once("connect",()=>socket.write(Buffer.from([code])));
   socket.once("error",err=>{
    if(["EBUSY","ENOENT"].includes(err.code)&&attempt<10)
     setTimeout(()=>resolve(pipe(action,attempt+1)),25);
    else reject(err);
   });
   socket.once("data",data=>{
    socket.destroy();
    if(data[0]===code)resolve();else reject(Error("IPC error"));
   });
  });
 }
async function setupBridge(worker){
  const origin=new URL(worker.url()).host;
  if(real)require("node:child_process").execFileSync("pwsh",["-File","native/Register-Bridge.ps1","-ExtensionId",origin,"-Executable","out/native/FlowPilot.Bridge.exe"]);
  else await worker.evaluate(()=>{
   chrome.runtime.connectNative=()=>({
    onMessage:{addListener:f=>globalThis.receive=f},
    onDisconnect:{addListener:f=>globalThis.drop=f},
    postMessage:m=>m.action==="progress-v1"?(globalThis.progress=m):globalThis.receive({ok:true,status:"ready",protocol:1,progress:1}),disconnect(){}
   });
  });
  return real?pipe:action=>worker.evaluate(action=>globalThis.receive({protocol:1,action}),action);
}
async function expectProgress(worker,state,step,total){
 for(let attempt=0;attempt<30;attempt++){
  let actual;
  if(real){
   actual=await new Promise((resolve,reject)=>{
    const socket=require("node:net").connect("\\\\.\\pipe\\FlowPilot.Progress.v1");
    let bytes=Buffer.alloc(0);
    socket.setTimeout(2000,()=>socket.destroy(Error("Progress timeout")));
    socket.once("connect",()=>socket.write(Buffer.from([1])));
    socket.once("error",e=>["EBUSY","ENOENT"].includes(e.code)?resolve(null):reject(e));
    socket.on("data",data=>{
     bytes=Buffer.concat([bytes,data]);
     if(bytes.length===5){
      resolve([bytes[0],bytes.readUInt16LE(1),bytes.readUInt16LE(3)]);
      socket.destroy();
     }
    });
    socket.on("close",()=>resolve(null));
   });
  }else actual=await worker.evaluate(()=>{
   const m=globalThis.progress;
   return m?[m.state,m.step,m.total]:null;
  });
  if(actual&&actual[0]===state&&actual[1]===step&&actual[2]===total)return;
  await new Promise(r=>setTimeout(r,60));
 }
 throw Error("Missing expected progress state "+state);
}
module.exports={real,setupBridge,expectProgress};
