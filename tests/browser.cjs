const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const {real,setupBridge,expectProgress}=require("./bridge-helper.cjs");
 const root=real?require("node:path").resolve("out/extension"):process.cwd();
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
  const command=await setupBridge(worker);
  await page.click("#record");
  await page.click("main button:first-child");
  await page.click("main button:nth-child(2)");
  await page.click("#finish");
  await page.click("#record");
  await page.click("main button:nth-child(2)");
  await page.click("#stop");
  const recorded=page.waitForEvent("download");
  await page.click("#export");
  const training=JSON.parse(require("node:fs").readFileSync(await (await recorded).path(),"utf8"));
  assert.equal(training.events.length,2);
  assert.equal(training.events[0].selector.endsWith("button:nth-of-type(1)"),true);
  assert.equal(training.events[1].selector.endsWith("button:nth-of-type(2)"),true);
  assert.deepEqual(Object.keys(training.events[0]).sort(),["action","enabled","selector","tag"]);
  const popup=await context.newPage();
  await popup.goto("chrome-extension://"+origin+"/popup.html");
  const editor=await context.newPage();
  await editor.goto("chrome-extension://"+origin+"/editor.html");
  const item={action:"click",tag:"button",selector:"html:nth-of-type(1) > body:nth-of-type(1) > main:nth-of-type(1) > button:nth-of-type(1)",extra:"SYNTHETIC"};
  const fixture={name:"example.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({version:3,events:[item]}))};
  await editor.setInputFiles("#file",fixture);
  await editor.getByText("Пауза",{exact:true}).click();
  await editor.locator("#rows tr").first().locator("input").uncheck();
  await editor.locator("#rows tr").first().getByText("↓").click();
  const download=editor.waitForEvent("download");
  await editor.click("#save");
  const output=JSON.parse(require("node:fs").readFileSync(await (await download).path(),"utf8"));
  assert.equal(output.events[0].extra,undefined);
  assert.equal(output.events[1].action,"checkpoint");
  assert.equal(output.events[1].enabled,false);
  await editor.setInputFiles("#file",{...fixture,buffer:Buffer.from(JSON.stringify(training))});
  await editor.getByText("Импортировано: 2").waitFor();
  const rows=editor.locator("#rows tr");
  await rows.first().locator("[draggable]").dragTo(rows.last());
  assert.match(await rows.first().locator(".path").textContent(),/button:nth-of-type\(2\)$/);
  await editor.click("#undo");
  assert.match(await rows.first().locator(".path").textContent(),/button:nth-of-type\(1\)$/);
  await rows.last().getByText("Удалить").click();
  assert.equal(await rows.count(),1);
  await editor.click("#undo");
  assert.equal(await rows.count(),2);
  await editor.locator("#rows tr").last().getByText("Пауза",{exact:true}).click();
  const edited=editor.waitForEvent("download");
  await editor.click("#save");
  const editedData=require("node:fs").readFileSync(await (await edited).path());
  await editor.close();
  await popup.bringToFront();
  await popup.click("#bridge");
  for(let i=0;i<30;i++){
   await popup.click("#bridgeStatus");
   if((await popup.textContent("#status")).includes("подключён"))break;
   await page.waitForTimeout(150);
  }
  assert.match(await popup.textContent("#status"),/подключён/);
  await popup.close();
  await page.bringToFront();
  await page.setInputFiles("#file",{...fixture,buffer:Buffer.from('{"version":3,"events":[]}')});
  await page.getByText(/Допустимы только/).waitFor();
  assert(await page.isDisabled("#arm"));
  await page.setInputFiles("#file",{...fixture,buffer:editedData});
  await page.getByText("Учебных шагов: 3").waitFor();
  await page.fill("#delay","250");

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
  await expectProgress(worker,3,2,3);
  await command("resume");
  await page.getByText(/Завершено/).waitFor();
  assert.equal(await page.textContent("#section"),"Раздел Б");
  await expectProgress(worker,4,3,3);
  await arm();
  await page.evaluate(()=>document.querySelector("main button").type="submit");
  await page.getByText(/Экран изменился/).waitFor();
  assert.equal(await page.textContent("#section"),"Начало");
  await page.evaluate(()=>document.querySelector("main button").type="button");
  await page.click("#sample");
  await arm();
  await page.evaluate(()=>document.querySelector("main button").disabled=true);
  await page.getByText(/Экран изменился/).waitFor();
  await arm();
  if(real)await worker.evaluate(()=>disconnect());else await worker.evaluate(()=>globalThis.drop());
  await page.getByText(/Нет связи/).waitFor();
  console.log("Training tests passed",real?"Windows host":"mock host");
 }finally{await context.close();}
})();
