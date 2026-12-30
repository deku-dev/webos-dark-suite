// From tv/ with playwright-core installed. The playback POST is intercepted.
require('fs').mkdirSync('.build/cinema',{recursive:true});
const {chromium}=require("playwright-core"),path=require("path");
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 p.on('requestfailed',r=>console.log(r.url().split('?')[0].slice(0,70),r.failure().errorText));
 p.on('pageerror',e=>console.error(e.message));
 p.on('console',v=>{if(v.type()==='error')console.log(v.text().slice(0,110))});
 const origin=process.env.TV_URL || "http://192.168.1.100:8888";
 if(!process.env.LIVE)for(const name of ["index.html","app.js","style.css"]){
 await p.route(origin+(name==='index.html'?'/':'/'+name+'*'),r=>r.fulfill({path:path.resolve('remote-ui',name)}));}
 let sent;
 await p.route(origin+'/r/cinema',r=>{sent=r.request().postDataJSON();return r.fulfill({json:{ok:true}})});
 await p.goto(origin+'/',{waitUntil:"domcontentloaded"});
 await p.click('[data-tab=tabCinema]');
 await p.waitForTimeout(2300);
 await p.screenshot({path:'.build/cinema/home.png'});
 const assert=require('node:assert/strict');
 await p.click('[data-kind=series]');
 await p.locator('#cinResults button').first().click();
 await p.click('#cinPlay');await p.waitForTimeout(150);assert.equal(sent.source,'youtube');
 await p.click('#cinBack');await p.click('[data-kind=anime]');
 for(const mode of ["airing","done","top","week","fresh"]){
   await p.click("[data-list="+mode+"]");
   await p.waitForSelector("#cinResults button",{timeout:17000});
   const labels=await p.locator("#cinResults small").allTextContents();
   console.log(mode,labels.length,labels[0]);
   if(mode==="airing"||mode==="done"){
     assert(labels.every(x=>x.includes(mode==="airing"?"Виходить":"Завершено")));
     if(await p.isVisible("#cinMore")){
       await p.click("#cinMore");
       await p.waitForFunction(n=>document.querySelectorAll("#cinResults button").length>n,labels.length,{timeout:17000});
     }
   }
   if(mode==="week"){
     await p.click("#aniDays button:nth-child(2)");
     assert((await p.locator("#cinResults small").allTextContents()).every(x=>x.startsWith("Пн")));
     for(const width of [320,390,440]){
       await p.setViewportSize({width,height:820});
       assert(await p.evaluate(()=>document.querySelector("#tabCinema").scrollWidth<=document.querySelector("#tabCinema").clientWidth+1));
     }
   }
 }
 await p.fill('#cinTerm','Наруто');await p.press('#cinTerm','Enter');
 await p.waitForSelector('#cinResults button',{timeout:16000});
 await p.waitForTimeout(1200);await p.screenshot({path:'.build/cinema/anime.png'});
 await p.locator('#cinResults button').first().click();
 await p.waitForSelector('#cinEpisode',{timeout:16000});
 await p.waitForTimeout(600);await p.screenshot({path:'.build/cinema/episode.png'});
 await p.click('#cinPlay');await p.waitForTimeout(150);
 assert.equal(sent.source,'anime');assert(sent.quality>0);assert(sent.episode);assert.equal(sent.auto,true);assert.equal(sent.skip,false);console.log('anime',sent.release,sent.quality);
 await p.click('#cinBack');await p.click('[data-kind=all]');
 await p.fill('#cinTerm','New York City Scenics');
 await p.press('#cinTerm','Enter');
 await p.waitForFunction(()=>!document.querySelector('#cinNote').innerText.includes('Шукаємо'));
 console.log(await p.locator('#cinNote').textContent());
 await p.getByText('New York City Scenics',{exact:true}).first().click({timeout:4000});
 await p.waitForSelector('#cinPlay',{timeout:16000});
 await p.click('#cinSave');await p.waitForTimeout(550);
 await p.screenshot({path:'.build/cinema/detail.png'});
 await p.click('#cinPlay');await p.waitForTimeout(100);console.log(sent);
 await p.click('#cinBack');await p.click('[data-kind=recent]');
 assert.equal(await p.locator('#cinResults button').count(),3);
 await p.click('[data-kind=saved]');console.log("saved",await p.locator('#cinResults button').count());
 for(const w of [320,390,440]){await p.setViewportSize({width:w,height:720});console.log(w,await p.evaluate(()=>[...document.querySelectorAll('.tabbar,.tbtn,#tabCinema,#cinFilters')].every(x=>x.scrollWidth<=x.clientWidth+1)))}
 }finally{await b.close()}
})().catch(e=>{console.log(e.message);process.exitCode=1});
