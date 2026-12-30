// Exercise the production route with a fake application manager and a local UDP peer.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const js = fs.readFileSync(path.join(__dirname,'../server/darkplayer-server.js'),'utf8');
const file = '/tmp/usb/test/ssd/Тестова сцена 2.mkv';
const legacy = 'com.deku.darkplayer', native = legacy+'.native';
let fg, rejected, launches;
function callLuna(uri, params, answer) {
  if(uri.endsWith('/getForegroundAppInfo')) return answer(null,{returnValue:true,appId:fg});
  assert(uri.endsWith('/launch'));
  assert.equal(params.params.playFile,file);
  launches.push(params.id);
  answer(null,{returnValue:params.id !== rejected});
}
const env = {callLuna,Buffer,setTimeout,clearTimeout,dgram,
  sendJson:(resolve,status,body)=>resolve([status,body.ok])};
vm.runInNewContext(js.slice(js.indexOf('function playUsbFile('),js.indexOf('const remoteServer =')),env);
async function verify(from,expected,refuse,ok=true) {
  fg=from;rejected=refuse;launches=[];
  const result=await new Promise(resolve=>env.playUsbFile(file,resolve));
  assert.deepEqual(result,[ok?200:502,ok]);
  assert.deepEqual(launches,expected);
}
(async()=>{
  await verify('hdmi',[native]);
  await verify('hdmi',[native,legacy],native);
  await verify(legacy,[legacy]);
  await verify(legacy,[legacy],legacy,false);
  const peer=dgram.createSocket('udp4');
  await new Promise((resolve,reject)=>peer.once('error',reject).bind(18891,'127.0.0.1',resolve));
  try {
    for(const ack of ['1','0']){
      peer.once('message',(msg,src)=>{
        assert.equal(msg.toString(),file);
        peer.send(ack,src.port,src.address);
      });
      await verify(native,[],null,ack==='1');
    }
  } finally {peer.close();}
  console.log('Player routing tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
