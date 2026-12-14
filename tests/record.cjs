const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
(async()=>{
 const root=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"flow-test-"));
 for(const f of fs.readdirSync(".").filter(f=>/\.(js|html)$/.test(f)))fs.copyFileSync(f,path.join(root,f));
 // Stand in for the toolbar activeTab grant in this temporary test profile only.
 const manifest=require("../manifest.json");
 manifest.host_permissions=["http://127.0.0.1/*"];
 fs.writeFileSync(path.join(root,"manifest.json"),JSON.stringify(manifest));
 const context=await chromium.launchPersistentContext("",{
  channel:"chromium",ignoreDefaultArgs:["--disable-extensions"],
  args:["--disable-extensions-except="+root,"--load-extension="+root]
 });
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent("serviceworker",{timeout:8000});
  const popup=await context.newPage();
  popup.setDefaultTimeout(4000);
  await popup.goto(new URL("popup.html",worker.url()).href);
  const page=await context.newPage();
  await page.route("http://127.0.0.1/**",route=>route.fulfill({contentType:"text/html",body:"<main><button>SYNTHETIC</button></main>"}));
  await page.goto("http://127.0.0.1/");
  await page.bringToFront();
  await popup.evaluate(()=>document.querySelector("#start").click());
  await popup.waitForFunction(()=>document.querySelector("#status").textContent!=="");
  assert.equal(await popup.textContent("#status"),"Запись включена");
  await page.click("main button:first-child");
  await popup.evaluate(()=>document.querySelector("#stop").click());
  await popup.waitForSelector("#steps option",{state:"attached"});
  await popup.evaluate(()=>{document.querySelector("#steps").selectedIndex=0;document.querySelector("#inspect").click();});
  await popup.getByText(/Совпадений: 1/).waitFor();
  const recorded=await worker.evaluate(()=>chrome.storage.local.get("events"));
  await popup.setInputFiles("#scenario",{name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({version:3,...recorded}))});
  await popup.getByText(/Сценарий загружен/).waitFor();
  const {real,setupBridge,expectProgress}=require("./bridge-helper.cjs");
  const command=await setupBridge(worker);
  const click=id=>popup.evaluate(id=>document.getElementById(id).click(),id);
  await click("bridge");
  for(let i=0;i<40;i++){
   await click("bridgeStatus");
   if((await popup.textContent("#status")).includes("подключён"))break;
   await page.waitForTimeout(150);
  }
  assert.match(await popup.textContent("#status"),/подключён/);
  await popup.evaluate(()=>document.getElementById("guideDelay").value="200");
  await page.evaluate(()=>{
   globalThis.presses=0;
   document.addEventListener("click",()=>globalThis.presses++);
  });
  const arm=async(start=true)=>{
   await popup.evaluate(()=>document.getElementById("status").textContent="");
   await click("guide");
   await popup.waitForFunction(()=>document.getElementById("status").textContent!=="");
   assert.match(await popup.textContent("#status"),/Готово/);
   if(start)await command("resume");
  };
  const cue=visible=>page.waitForFunction(expected=>
    (document.querySelector("button").getAnimations().length>0)===expected,visible,{timeout:3000});
  await page.evaluate(()=>document.querySelector("button").remove());
  await arm();
  await expectProgress(worker,7,1,1);
  await arm();
  await page.waitForTimeout(300);
  await page.evaluate(()=>document.querySelector("main").append(document.createElement("button")));
  await cue(true);
  await command("stop");
  await cue(false);
  await page.evaluate(()=>document.querySelector("button").disabled=true);
  await arm();
  await page.waitForTimeout(450);
  await cue(false);
  await expectProgress(worker,8,1,1);
  await page.evaluate(()=>document.querySelector("button").disabled=false);
  await arm();
  await cue(true);
  await expectProgress(worker,3,1,1);
  await popup.bringToFront();
  await page.waitForTimeout(300);
  await page.bringToFront();
  await cue(false);
  await command("resume");
  await page.waitForTimeout(350);
  await cue(false);
  console.log("Delayed target, disabled target, tab loss and stale F8 passed");
  await arm();
  await command("stop");
  await page.waitForTimeout(450);
  await cue(false);
  await arm(false);
  await page.evaluate(()=>{
   const button=document.querySelector("button");
   button.replaceWith(button.cloneNode(true));
  });
  await command("resume");
  await page.waitForTimeout(450);
  await cue(false);
  await arm();
  await page.evaluate(()=>{
   const button=document.querySelector("button");
   button.replaceWith(button.cloneNode(true));
  });
  await page.waitForTimeout(450);
  await cue(false);
  await arm();
  await cue(true);
  await command("resume");
  await cue(false);
  await expectProgress(worker,4,1,1);
  await arm();
  await cue(true);
  await page.evaluate(()=>{
   const button=document.querySelector("button");
   button.replaceWith(button.cloneNode(true));
  });
  await page.waitForTimeout(150);
  await command("resume");
  await page.waitForTimeout(300);
  await cue(false);
  await arm();
  await cue(true);
  if(real)await worker.evaluate(()=>disconnect());else await worker.evaluate(()=>globalThis.drop());
  await cue(false);
  assert.equal(await page.evaluate(()=>globalThis.presses),0);
  await page.reload();
  await popup.evaluate(()=>document.querySelector("#next").click());
  await popup.getByText(/Страница изменилась/).waitFor();
  const {events}=await worker.evaluate(()=>chrome.storage.local.get("events"));
  assert.equal(events.length,1);
  assert.equal(events[0].selector,"html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > button:nth-of-type(1)");
  assert(!JSON.stringify(events).includes("SYNTHETIC"));
  console.log("Synthetic recording and inspection passed");
 }finally{await context.close();fs.rmSync(root,{recursive:true,force:true});}
})();
