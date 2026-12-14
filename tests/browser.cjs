const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const real=process.env.GITHUB_ACTIONS==="true" && process.platform==="win32";
 const root=real?require("node:path").resolve("out/extension"):process.cwd();
 function pipe(action){
  return new Promise((resolve,reject)=>{
   const code=action==="resume"?2:3;
   const socket=require("node:net").connect("\\\\.\\pipe\\FlowPilot.Status.v1");
   socket.setTimeout(3000,()=>socket.destroy(Error("IPC timeout")));
   socket.once("connect",()=>socket.write(Buffer.from([code])));
   socket.once("error",reject);
   socket.once("data",data=>{
    socket.destroy();
    if(data[0]===code)resolve();else reject(Error("IPC error"));
   });
  });
 }
 const context=await chromium.launchPersistentContext("",{
  executablePath:process.env.CHROMIUM,channel:"chromium",ignoreDefaultArgs:["--disable-extensions"],
  args:["--disable-extensions-except="+root,"--load-extension="+root]
 });
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent("serviceworker",{timeout:8000});
  const origin=new URL(worker.url()).host;
  const page=await context.newPage();
  page.setDefaultTimeout(3500);
  await page.goto("chrome-extension://"+origin+"/trainer.html");
  // Fake only the native host at the worker boundary.
  if(real)require("node:child_process").execFileSync("pwsh",["-File","native/Register-Bridge.ps1","-ExtensionId",origin,"-Executable","out/native/FlowPilot.Bridge.exe"]);
  else await worker.evaluate(()=>{
   chrome.runtime.connectNative=()=>({
    onMessage:{addListener:f=>globalThis.receive=f},
    onDisconnect:{addListener:f=>globalThis.drop=f},
    postMessage:()=>globalThis.receive({ok:true,status:"ready"}),disconnect(){}
   });
  });
  const popup=await context.newPage();
  await popup.goto("chrome-extension://"+origin+"/popup.html");
  await popup.click("#bridge");
  for(let i=0;i<30;i++){
   await popup.click("#bridgeStatus");
   if((await popup.textContent("#status")).includes("подключён"))break;
   await page.waitForTimeout(150);
  }
  assert.match(await popup.textContent("#status"),/подключён/);
  await popup.close();
  await page.bringToFront();
  await page.click("#sample");
  await page.fill("#delay","250");
  const command=real?pipe:action=>worker.evaluate(action=>globalThis.receive({protocol:1,action}),action);
  const arm=async()=>{
   await page.click("#arm");
   await page.waitForSelector("#play:enabled");
   await command("resume");
  };
  await arm();
  await command("stop");
  await page.waitForTimeout(600);
  assert.equal(await page.textContent("#section"),"Начало");
  await arm();
  await page.getByText(/Проверьте результат/).waitFor();
  assert.equal(await page.textContent("#section"),"Раздел А");
  await command("resume");
  await page.getByText(/Завершено/).waitFor();
  assert.equal(await page.textContent("#section"),"Раздел Б");
  await arm();
  await page.evaluate(()=>document.querySelector("main button").disabled=true);
  await page.getByText(/Экран изменился/).waitFor();
  await arm();
  if(real)await worker.evaluate(()=>disconnect());else await worker.evaluate(()=>globalThis.drop());
  await page.getByText(/Нет связи/).waitFor();
  console.log("Training tests passed",real?"Windows host":"mock host");
 }finally{await context.close();}
})();
