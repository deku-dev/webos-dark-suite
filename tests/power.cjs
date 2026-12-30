const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),path=require("path");
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
 p.setDefaultTimeout(10000);
 const origin=process.env.TV_URL || "http://192.168.1.100:8888";
 let delay=false;
 let online=true,state="Active",ok=false,calls=[],errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.addInitScript(()=>{window.wakes=0;window.AndroidBridge={wakeTv(){window.wakes++}}});
 await p.route("**/r/**",async r=>{
  let url=r.request().url();
  if(url.endsWith("/r/status")&&delay)await new Promise(done=>setTimeout(done,350));
  if(url.endsWith("/r/status"))return online?r.fulfill({json:{ok:true,powerState:state,appId:"test",volume:6}}):r.abort();
  if(url.endsWith("/r/power")){calls.push(r.request().postDataJSON().action);return r.fulfill({json:{ok,r:{returnValue:ok}}});}
  return r.fulfill({json:{}});
 });
 if(!process.env.LIVE)for(const name of ["index.html","app.js","style.css"])
 await p.route(origin+(name==="index.html"?"/":"/"+name+"*"),r=>r.fulfill({path:path.resolve("remote-ui",name)}));
 await p.goto(origin+"/");await p.waitForSelector("#btnPower[aria-label]");
 const press=async s=>{await p.tap(s);await p.waitForTimeout(120)};
 delay=true;
 await p.evaluate(()=>{
   document.getElementById("btnPower").click();
   document.dispatchEvent(new Event("visibilitychange"));
 });
 await press("#powerDialog button[value=cancel]");delay=false;
 assert.equal(await p.evaluate(()=>window.wakes),0);assert.deepEqual(calls,[]);
 await press("#btnPower");await press("#powerYes");assert.deepEqual(calls,["powerOff"]);
 assert.match(await p.locator("#btnPower").getAttribute("title"),/Вимкнути/);
 state="Screen Off";ok=true;await press("#btnPower");assert.equal(calls[1],"screenOn");
 state="Active";await press("#btnPower");await press("#powerYes");assert.equal(calls[2],"powerOff");
 online=false;await press("#btnPower");assert.equal(await p.evaluate(()=>window.wakes),1);
 await p.reload();await p.waitForSelector("#btnPower.wake");await press("#btnPower");assert.equal(await p.evaluate(()=>window.wakes),1);
 assert.equal(calls.length,3);assert.deepEqual(errors,[]);console.log("Cancel, rejection, display wake, shutdown, WoL, offline OK");
 }finally{await b.close()}
})();