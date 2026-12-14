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
    postMessage:()=>globalThis.receive({ok:true,status:"ready",protocol:1}),disconnect(){}
   });
  });
  return real?pipe:action=>worker.evaluate(action=>globalThis.receive({protocol:1,action}),action);
}
module.exports={real,setupBridge};
