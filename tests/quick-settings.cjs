"use strict";
// No TV, real Luna calls, UDP or SSAP connections in these tests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const http = require("node:http");
const source = fs.readFileSync(path.join(__dirname, "../server/darkplayer-server.js"), "utf8");
const settings = source.slice(source.indexOf("function readJsonBody("), source.indexOf("const STATIC_MIME"));
const sample = require("./settings-sample.json");
const available = Object.values(sample).flatMap(group => group.items);
const values = Object.fromEntries(available.map(item => [item.key, item.value]));
values.adjustments = {blackAndWhite:"off",colorInversion:"off"};
values.audioBalance = "0"; // This LG firmware stores sound ranges as strings.
const state = {backlight:80, pictureMode:"expert2", sleepTimer:"off", soundOutput:"tv_speaker"};
let last, pin, lastWrite, failure = false;
function callLuna(uri, args, cb) {
  const method = uri.split("/").pop();
  let reply = {returnValue:true};
  switch (method) {
    case "getSystemSettings":
      reply.settings = {...values, ...state};
      reply.dimension = {dynamicRange:"sdr"};
      break;
    case "getSystemSettingDesc":
      reply.results = available.filter(i => args.keys.includes(i.key)).map(i => ({
        key:i.key,ui:{active:true,visible:true},vtype:i.type === "range" ? "Range" : "ArrayExt",
        values:i.type === "range" ? {range:{min:i.min,max:i.max,interval:i.step}}
          : {arrayExt:[...i.options.map(o=>({value:o.value,active:true,visible:true})),
            {value:"hidden",active:true,visible:false},{value:"disabled",active:false,visible:true}]}
      }));
      reply.errorKey = args.keys.filter(k => !reply.results.some(r=>r.key===k));
      if (reply.errorKey.length) reply.returnValue = false;
      break;
    case "getSystemSettingValues":
      reply.values = {arrayExt:["vivid","normal","eco","cinema","sports","game","filmMaker","expert1","expert2","hdrGame","photo"].map(value =>
        ({value,visible:value !== "hdrGame",active:value !== "photo"}))};
      break;
    case "getSoundOutput": reply.soundOutput = state.soundOutput; break;
    case "setSystemSettings":
      lastWrite = args;
      if (failure) reply.returnValue = false;
      else Object.assign(state, args.settings);
      break;
    case "changeSoundOutput": state.soundOutput = args.output; break;
    case "createToast": pin = args.message.slice(-4); break;
    case "requestReboot": case "removeAllRecents": break;
    default: throw Error(uri);
  }
  last = method;
  cb(null, reply);
}
const ctx = vm.createContext({callLuna, crypto});
vm.runInContext(settings, ctx);
const server = http.createServer((req,res) => {
  if (req.url === "/r/settings") return ctx.quickSettings(req,res);
  const parsed = new URL(req.url,"http://127.0.0.1");
  if (["/r/settings/panel","/api/settings/panel"].includes(parsed.pathname))
    return ctx.quickSettings(req,res,parsed.searchParams.get("group") ?? "",parsed.pathname.startsWith("/api/"));
  if (req.url.startsWith("/r/")) return res.end(JSON.stringify({ok:true,appId:"com.deku.darklauncher",volume:12}));
  const file = req.url.split("?")[0];
  if (!["/", "/style.css", "/app.js"].includes(file)) { res.writeHead(404); return res.end(); }
  res.setHeader("Content-Type", (file === "/" ? "text/html" : file.endsWith("js") ? "application/javascript" : "text/css") + "; charset=utf-8");
  res.end(fs.readFileSync(path.join(__dirname,"../remote-ui",file === "/" ? "index.html" : file)));
});
server.listen(0,"127.0.0.1", async () => {
  ctx.REMOTE_PORT = server.address().port;
  ctx.PORT = ctx.REMOTE_PORT;
  const root = "http://127.0.0.1:" + ctx.REMOTE_PORT;
  const url = root + "/r/settings";
  const post = (key,value,origin=root) => fetch(url,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({key,value})});
  try {
    const initial = await (await fetch(url)).json();
    assert.deepEqual(initial.groups.map(g=>g.id),Object.keys(sample));
    const phone = url + "/panel?group=";
    const tv = root + "/api/settings/panel?group=";
    const set = (key,value,origin=root) => ({method:"POST",headers:{Origin:origin,"Content-Type":"application/json;charset=UTF-8"},body:JSON.stringify({key,value})});
    for (const group in sample) {
      const remote = await (await fetch(phone+group)).json();
      const local = await fetch(tv+group,{headers:{Origin:"null"}});
      assert.equal(local.headers.get("Access-Control-Allow-Origin"),"null");
      assert.deepEqual(await local.json(),remote);
      assert.equal(remote.ok,true);
      assert.deepEqual(remote.items.map(i=>i.key),sample[group].items.map(i=>i.key));
      assert(!remote.items.some(i=>i.options?.some(o=>["hidden","disabled"].includes(o.value))));
    }
    assert.equal((await fetch(tv+"access",{method:"OPTIONS",headers:{Origin:"null"}})).status,204);
    assert.equal((await fetch(tv+"picture",set("backlight",60,"https://elsewhere.test"))).status,403);
    assert.equal((await fetch(phone+"picture",set("backlight",60,"null"))).status,403);
    assert.equal((await fetch(tv+"system",set("clean","removeAllRecents","null"))).status,400);
    assert.equal((await fetch(tv+"system",set("requestCode",true,"null"))).status,400);
    for (const group of ["","__proto__","power","constructor"]) assert.equal((await fetch(phone+group)).status,400);
    for (const [key,value] of [["sleepTimer","off"],["constructor",1],["contrast","9"],["tint",-51],["sharpness",51],["gamma","hidden"],["gamma","disabled"]])
      assert.equal((await fetch(phone+"picture",set(key,value))).status,400);
    assert.equal(lastWrite,undefined);
    assert.equal((await fetch(phone+"sound",set("audioBalance",-15))).status,200);
    assert.equal(lastWrite.category,"sound");
    assert.equal(lastWrite.settings.audioBalance,"-15");
    assert.equal((await fetch(tv+"picture",set("contrast",45,"null"))).status,200);
    assert.equal(lastWrite.settings.contrast,45);
    values.adjustments.blackAndWhite = "on";
    assert.equal((await fetch(phone+"access",set("highContrast","on"))).status,400);
    values.adjustments.blackAndWhite = "off";
    assert.equal((await fetch(phone+"system",set("screenSaverTimer","10"))).status,200);
    assert.equal(lastWrite.settings.checkChangedScreenSaverTimerByUser,"user");
    assert.equal(initial.modes.length,9);
    assert.equal(initial.backlight,80);
    assert.equal((await post("backlight",22,"http://elsewhere.test")).status,403);
    for (const [k,v] of [["backlight",101],["backlight",-1],["backlight",null],["backlight","33"],["backlight",1.5],["pictureMode","hdrGame"],["pictureMode","photo"],["sleepTimer","100"],["soundOutput","other"],["unknown","test"],["clean",true]]) {
      assert.equal((await post(k,v)).status,400);
    }
    assert.equal((await post("reboot","0000")).status,400);
    await post("requestCode");
    assert.equal((await post("reboot",pin)).status,200);
    assert.equal(last,"requestReboot");
    assert.equal((await post("reboot",pin)).status,400);
    await post("clean","removeAllRecents");
    assert.equal(last,"removeAllRecents");
    failure = true;
    assert.equal((await post("backlight",3)).status,502);
    failure = false;
    for (const [k,v] of Object.entries({backlight:0,pictureMode:"game",sleepTimer:"20",soundOutput:"bt_soundbar"})) {
      assert.equal((await post(k,v)).status,200);
      assert.equal(state[k],v);
    }
    Object.assign(state,{backlight:80,pictureMode:"expert2",sleepTimer:"off",soundOutput:"tv_speaker"});
    console.log("Settings API tests passed");
    if (process.argv[2]) await require(path.resolve(process.argv[2]))(root,state);
  } finally { server.close(); }
});
