const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),path=require("path");
(async()=>{
const browser=await chromium.launch({headless:true});
try{
const p=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
const base=process.env.TV_URL || "http://192.168.1.100:8888";
p.on("pageerror",e=>console.log(e.message));
let body;
await p.route("**/r/cinema",r=>{body=r.request().postDataJSON();return r.fulfill({json:{ok:true}})});
if(!process.env.LIVE)for(const name of ["index.html","app.js","style.css"])
 await p.route(base+(name==="index.html"?"/":"/"+name+"*"),r=>r.fulfill({path:path.resolve("remote-ui",name)}));
await p.goto(base+"/",{waitUntil:"domcontentloaded"});
await p.click("[data-tab=tabCinema]");
for(const q of ["Титосэ внутри бутылки рамунэ. Часть 2","2 сезон Титосэ","титосэ"]){
 await p.fill("#cinTerm",q);await p.press("#cinTerm","Enter");
 const first=p.locator("#cinResults button").first();
 await first.waitFor({timeout:18000});
 console.log(q,await first.innerText());
 assert.match(await first.innerText(),/Часть 2/);
}
await p.locator("#cinResults button").first().click();
await p.click("#cinPlay");await p.waitForTimeout(400);
assert.deepEqual(body,{source:"yani",release:23364});
console.log("Verified title, part and episode picker request");
}finally{await browser.close()}
})();