// Local-only silent 8 second TS fragments for the -Fixture player.
const http=require("http"),fs=require("fs");
const base="http://127.0.0.1:18889";
http.createServer((req,res)=>{
 const url=new URL(req.url,base),path=url.searchParams.get("path")||"";
 console.log(url.pathname,path);
 if(url.pathname==="/api/drives")return res.end('{"drives":[]}');
 if(url.pathname==="/api/episode"){
   const part=Math.min(7,Math.floor(Number(path.split("/").pop())/8000));
   return res.end(JSON.stringify({duration:64000,offset:part*8000,url:base+"/ts?path="+part}));
 }
 if(url.pathname==="/api/advance")return res.end(JSON.stringify({kind:"video",ext:"HLS",name:"QA 2",path:"anime/1/b"}));
 if(url.pathname!=="/ts"||!/^[0-7]$/.test(path)){res.writeHead(404);return res.end();}
 res.writeHead(200,{"Content-Type":"video/mp2t","Transfer-Encoding":"chunked","Connection":"close"});
 if(req.method!=="HEAD")for(let part=+path;part<8;part++)res.write(fs.readFileSync("test"+part+".ts"));
 res.end();
}).listen(18889,"127.0.0.1");
setTimeout(()=>process.exit(),90000);
