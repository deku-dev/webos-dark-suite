const http=require('http'),fs=require('fs');
http.createServer((q,r)=>{
 const path=q.url.split('?')[0];
 console.log(q.method,path);
 if(path==='/api/episode')return r.end(JSON.stringify({url:'http://127.0.0.1:18889/anime.ts?t='+Date.now()}));
 if(path==='/anime.ts'){
    r.writeHead(200,{'Content-Type':'video/mp2t','Connection':'close'});
    for(let i=0;i<8;i++)r.write(fs.readFileSync('test'+i+'.ts'));
    return r.end()
 }
 if(path==='/playlist.m3u8'){
   const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=650000,RESOLUTION=640x360\ntest.m3u8\n';
   r.writeHead(200,{'Content-Type':'application/vnd.apple.mpegurl','Content-Length':master.length});
   return r.end(master)
 }
 if(path==='/api/drives')return r.end('{"drives":[]}');
 if(!/^\/test(?:\.m3u8|[0-7]\.ts)$/.test(path)){r.writeHead(404);return r.end()}
 const data=fs.readFileSync(path.slice(1));
 r.writeHead(200,{'Content-Type':path.endsWith('ts')?'video/mp2t':'application/vnd.apple.mpegurl','Content-Length':data.length});
 r.end(data);
}).listen(18889,'127.0.0.1');
setTimeout(()=>process.exit(),180000);
