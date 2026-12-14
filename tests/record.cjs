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
