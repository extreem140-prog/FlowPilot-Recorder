const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const ctx=vm.createContext({document:{getElementById:()=>({})}});
vm.runInContext(fs.readFileSync("editor.js","utf8"),ctx);
const normalize=e=>{ctx.sample=e;return vm.runInContext("normalize(sample)",ctx)};
const good={action:"click",selector:"html:nth-of-type(1) > button:nth-of-type(2)",tag:"button"};
assert.equal(normalize(good).tag,"button");
assert.equal(JSON.stringify(normalize({...good,value:"SYNTHETIC_SECRET"})).includes("SYNTHETIC_SECRET"),false);
for(const patch of [{selector:"secret123:nth-of-type(1)",tag:"secret123"},{selector:"button:nth-of-type(10000)"},{selector:"button:nth-of-type(0)"},{selector:"#patient"},{tag:"input"},{action:"SYNTHETIC_SECRET"},{selector:"button:nth-of-type(1)\n"}])assert.throws(()=>normalize({...good,...patch}));
console.log("Scenario validation tests passed");
