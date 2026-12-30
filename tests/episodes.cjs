const {chromium}=require("playwright-core"), assert=require("node:assert/strict"),path=require("path");
(async()=>{
 const b=await chromium.launch();
 try{
 const p=await b.newPage({viewport:{width:360,height:800}});
 const base=process.env.TV_URL || "http://192.168.1.100:8888";
 await p.addInitScript(()=>{
   window.PalmSystem={launchParams:'{"release":23364}'};
   window.AndroidBridge={setGyroSensitivity:x=>window.speed=x,
     setGyroEnabled:x=>window.moving=x,setGyroComfort:x=>window.comfort=x};
   if(location.protocol==="http:" && sessionStorage.hybrid){
     window.AndroidBridge.configureHybrid=(...a)=>window.hybrid=a;
   }
   if(location.protocol==="http:" && sessionStorage.legacy){
     delete window.AndroidBridge.setGyroComfort;
     window.AndroidBridge.udpMove=(x,y)=>window.delta=[x,y];
   }
 });
 if(!process.env.LIVE)for(const name of ["index.html","app.js","style.css"])
   await p.route(base+(name==="index.html"?"/":"/"+name+"*"),r=>r.fulfill({path:path.resolve("remote-ui",name)}));
 await p.goto(base+"/");
 assert.deepEqual(await p.locator(".seg-3 button").evaluateAll(b=>b.map(x=>x.id)),["modeGyro","modeDpad","modePad"]);
 assert(await p.isVisible("#gyroClutch"));
 assert(await p.isHidden("#dpadWrap"));
 await p.evaluate(()=>sessionStorage.hybrid="1");
 await p.reload();
 assert.deepEqual(await p.evaluate(()=>window.hybrid),[true,2,4,7]);
 assert.equal(await p.locator("#gyroCenter").count(),0);
 const touch=type=>p.locator("#gyroClutch").evaluate((el,type)=>{
   const t=new Touch({identifier:1,target:el,clientX:type==="touchmove"?30:0});
   el.dispatchEvent(new TouchEvent(type,{changedTouches:[t],touches:[t]}));
 },type);
 await p.evaluate(()=>{
   window.clicks=0;
   window.AndroidBridge.udpClick=()=>window.clicks++;
   window.AndroidBridge.udpMove=()=>window.slip=true;
 });
 await p.locator("#gyroClutch").evaluate(el=>{
   for(let i=0;i<2;i++){
     const t=new Touch({identifier:i,target:el});
     for(const type of ["touchstart","touchend"])
       el.dispatchEvent(new TouchEvent(type,{changedTouches:[t]}));
   }
 });
 assert.equal(await p.evaluate(()=>window.clicks),1);
 await touch("touchstart");await touch("touchend");
 for(let i=0;i<2;i++){
   await touch("touchstart");await p.waitForTimeout(165);await touch("touchmove");
   assert.equal(await p.evaluate(()=>window.moving),true);
   assert(!await p.evaluate(()=>window.slip));
   await touch("touchend");assert.equal(await p.evaluate(()=>window.moving),false);
 }
 assert.equal(await p.evaluate(()=>window.clicks),1);
 await p.click("#gyroLockBtn");await touch("touchstart");await p.waitForTimeout(155);
 assert.equal(await p.evaluate(()=>window.moving),false);
 await touch("touchmove");assert(!await p.evaluate(()=>window.slip));
 await touch("touchend");assert.equal(await p.evaluate(()=>window.moving),true);
 await p.click("#modeDpad");assert.equal(await p.evaluate(()=>window.moving),false);
 await p.click("#modePad");assert(await p.isVisible("#touchpad"));
 await p.click("#modeGyro");
 await p.click("#gyroComfort");
 assert.deepEqual(await p.evaluate(()=>window.hybrid),[false,2,4,7]);
 assert(await p.isHidden("#gyroCenter"));
 await p.click("#gyroComfort");assert.equal(await p.evaluate(()=>window.comfort),false);
 await p.click("#gyroComfort");assert.deepEqual(await p.evaluate(()=>window.hybrid),[true,2,4,7]);
 await p.evaluate(()=>sessionStorage.removeItem("hybrid"));await p.reload();
 assert.equal(await p.locator("#tabRemote #gyroSens").count(),0);
 await p.click("[data-tab=tabSettings]");
 await p.click("#gyroQuick");assert.equal(await p.evaluate(()=>window.speed),2.2);
 await p.reload();assert.equal(await p.evaluate(()=>window.speed),2.2);
 await p.click("[data-tab=tabSettings]");await p.click("#gyroQuick");assert.equal(await p.evaluate(()=>window.speed),1);
 await p.locator("#gyroSens").press("End");assert.equal(await p.evaluate(()=>window.speed),3.5);
 await p.click("[data-tab=tabRemote]");
 assert.equal(await p.evaluate(()=>window.comfort),true);
 await p.click("#gyroComfort");assert.equal(await p.evaluate(()=>window.comfort),false);
 await p.click("#gyroLockBtn");assert.equal(await p.evaluate(()=>window.moving),true);
 await touch("touchstart");assert.equal(await p.evaluate(()=>window.moving),false);
 await p.waitForTimeout(150);
 await touch("touchend");assert.equal(await p.evaluate(()=>window.moving),true);
 await p.click("#gyroLockBtn");assert.equal(await p.evaluate(()=>window.moving),false);
 await p.reload();assert.equal(await p.evaluate(()=>window.comfort),false);
 // Previous APK, without setGyroComfort. A swipe must not start the sensor.
 await p.evaluate(()=>sessionStorage.legacy="1");
 let version="old";
 await p.route("**/r/ui-version",r=>r.fulfill({json:{uiVersion:version}}));
 await p.reload();await p.click("#modeGyro");
 assert(await p.isHidden("#gyroComfort"));
 await p.evaluate(()=>window.showApkUpdate("1.5.0"));
 assert.equal(await p.locator("#tabSettings #apkUpdateBar").count(),1);
 assert(await p.isHidden("#apkUpdateBar"));
 await touch("touchstart");
 await p.locator("#gyroClutch").evaluate(el=>{
   el.dispatchEvent(new TouchEvent("touchmove",{touches:[new Touch({identifier:1,target:el,clientX:24,clientY:3})]}));
 });
 await p.waitForTimeout(160);
 assert.deepEqual(await p.evaluate(()=>window.delta),[48,6]);
 assert(!await p.evaluate(()=>window.moving));
 await touch("touchend");
 version="new";
 await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
 await p.waitForURL("**/?v=new",{timeout:9000});
 assert(await p.isVisible("#gyroClutch"));
 console.log("Gyro and UI reload OK");
 await p.setViewportSize({width:1920,height:1080});
 await p.route("https://api.yani.tv/**",r=>r.fulfill({json:{response:r.request().url().endsWith("/videos")?
 [[1,"A"],[2,"B"],[2,"A"],[3,"B"]].map(([number,dubbing],i)=>({number,video_id:i,data:{dubbing},iframe_url:"https://kodikplayer.com/season/"+i})):{title:"Test"}}}));
 await p.route("https://kodikplayer.com/**",r=>r.fulfill({body:"Player"}));
 await p.goto(require("url").pathToFileURL(path.resolve("apps/dark-episodes/index.html")).href);
 await p.click("#play");await p.click("#next");
 assert.match(await p.locator("iframe").getAttribute("src"),/season\/2$/);
 await p.click("#next");assert.equal(await p.locator("iframe").count(),0);
 await p.click("#play");assert(await p.isHidden("#next"));await p.click("#exit");
 assert.match(await p.innerText("#episode"),/3/);console.log("Next, dub, last and exit OK");
 }finally{await b.close()}
})();
