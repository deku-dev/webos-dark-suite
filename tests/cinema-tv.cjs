const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
  const p=await b.newPage({viewport:{width:1920,height:1080}});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  const open=name=>p.goto("file:///"+path.resolve("apps/dark-"+name+"/index.html").replaceAll("\\","/"),{waitUntil:"domcontentloaded"});
  await p.route("https://**",r=>r.abort());
  await open("cinema");
  assert.equal(await p.locator("#cinResults button").count(),32);
  await p.keyboard.press("ArrowDown");
  assert(await p.locator("#cinResults button:focus").count());
  await p.keyboard.press("Enter");
  assert(await p.locator("#cinPlay").isVisible());
  await p.keyboard.press("Escape");
  assert(await p.locator("#cinResults button:focus").count());
  const episodes=[1,2,3].map(n=>({ordinal:n,id:"ep"+n,hls_720:"https://cache.libria.fun/test.m3u8"}));
  const entry={name:{main:"Test"},id:1,is_blocked_by_geo:false,is_blocked_by_copyrights:false,episodes};
  await p.route("https://anilibria.top/api/v1/**",r=>r.fulfill({json:r.request().url().includes("catalog/releases")?{data:[entry]}:entry}));
  const commands=[];
  await p.route("**/api/cinema",r=>{
    const body=r.request().postDataJSON();
    if(body.source!=="positions")commands.push(body);
    return r.fulfill({json:{ok:true,latest:true,items:[{key:"ep2",t:83,d:190}]}});
  });
  await p.click("[data-kind=anime]");
  await p.keyboard.press("ArrowDown");await p.keyboard.press("ArrowRight");
  assert(await p.locator("[data-list=airing]:focus").count());
  await p.keyboard.press("Enter");
  await p.locator("#cinResults button").first().click({timeout:3000});
  await p.waitForSelector("#cinRestart",{timeout:3000});
  assert.equal(await p.inputValue("#cinEpisode"),"ep2");
  assert.match(await p.innerText("#cinPlay"),/1:23/);
  assert(await p.locator("#cinRestart").evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight));
  await p.keyboard.press("ArrowDown");assert(await p.locator("#cinEpisode:focus").count());
  await p.click("#cinNext");
  assert.equal(await p.inputValue("#cinEpisode"),"ep3");
  assert(await p.isHidden("#cinRestart"));
  await p.click("#cinPrev");
  await p.click("#cinRestart");await p.waitForTimeout(150);
  assert.equal(commands[0].restart,true);assert.equal(commands[0].episode,"ep2");
  await p.click("#cinPlay");await p.waitForTimeout(150);
  assert.equal(commands[1].restart,undefined);
  let events=[];
  await p.route("**/api/overlay",r=>{
    const m=r.request().method();
    if(m==="POST")events.push(r.request().postDataJSON());
    return r.fulfill({json:{ok:true,backlight:50,pictureMode:"normal",soundOutput:"tv_speaker",sleepTimer:"off",modes:["normal","eco"]}});
  });
  await open("overlay");await p.waitForSelector("section button",{timeout:2500});
  await p.keyboard.press("ArrowRight");assert.equal(events.length,0);
  await p.keyboard.press("Enter");await p.waitForTimeout(100);
  assert.deepEqual(events,[{key:"backlight",value:55}]);assert.deepEqual(errors,[]);
  console.log("Cinema TV navigation and overlay confirmation OK");
 }finally{await b.close();}
})();