// On-device QA only. Serve a generated, silent H.264 MKV and VTT on loopback.
const fs=require('fs'),http=require('http');
const size=fs.statSync('sample.mkv').size;
const root='/tmp/usb/test/ssd';
const clips=['Тестова сцена.mkv','Тестова сцена 2.mkv'].map(name=>({
  path:root+'/'+name,kind:'video',name,ext:'MKV',size,sub:root+'/sample.vtt'
}));
http.createServer((q,r)=>{
 const route=q.url.split('?')[0];
 if(route==='/api/drives')return r.end(JSON.stringify({drives:[{name:'Dark Player QA',path:root,count:2}]}));
 if(route==='/api/list')return r.end(JSON.stringify({path:root,items:clips}));
 if(route==='/api/sub')return r.end('WEBVTT\n\n00:00:00.100 --> 00:00:45.000\nТест субтитрів\n\n');
 if(route!='/api/stream'&&route!='/sample.mkv'){r.writeHead(404);return r.end()}
 const m=/bytes=(\d+)-(\d*)/.exec(q.headers.range||'');
 const start=m?+m[1]:0, end=m&&m[2]?Math.min(+m[2],size-1):size-1;
 const h={'Content-Type':'video/x-matroska','Content-Length':end-start+1,'Accept-Ranges':'bytes'};
 if(m)h['Content-Range']='bytes '+start+'-'+end+'/'+size;
 r.writeHead(m?206:200,h); if(q.method==='HEAD')return r.end();
 const f=fs.createReadStream('sample.mkv',{start,end});r.on('close',()=>f.destroy());f.pipe(r);
}).listen(18889,'127.0.0.1');
setTimeout(()=>process.exit(),1800000);
