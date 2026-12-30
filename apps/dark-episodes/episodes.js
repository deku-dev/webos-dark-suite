const $=s=>document.querySelector(s);
const rows=[...document.querySelectorAll("section button")];
let list=[],numbers=[],ep=0,voice=0,row=0,generation=0,frame,release;
function available(){return list.filter(v=>v.number===numbers[ep]);}
function draw(){
  $("#episode span").textContent="‹　"+numbers[ep]+"　›";
  $("#voice span").textContent="‹　"+available()[voice].data.dubbing+"　›";
  rows[row].focus();
}
function change(delta){
  if(row===0){
    const dub=available()[voice].data.dubbing;
    ep=(ep+delta+numbers.length)%numbers.length;
    voice=Math.max(0,available().findIndex(v=>v.data.dubbing===dub));
  }else if(row===1)voice=(voice+delta+available().length)%available().length;
  draw();
}
function back(){
  if(!frame)return window.close();
  frame.remove();$("nav").hidden=true;frame=null;
  $("main").hidden=false;draw();
}
function watch(){
  if(frame)return;
  $("footer").textContent="← →　Змінити　　↑ ↓　Вибрати　　OK　Підтвердити　　Назад　Вийти";
  const video=available()[voice];
  try{localStorage.setItem("last."+release,String(video.video_id));}catch{}
  frame=document.createElement("iframe");
  frame.sandbox="allow-scripts allow-same-origin";
  frame.allow="fullscreen";
  frame.src=video.iframe_url;
  $("main").hidden=true;document.body.insertBefore(frame,$("nav"));
  $("nav").hidden=false;
  $("#next").hidden=ep+1>=numbers.length;
  $("#next").textContent="Наступна серія  ·  "+numbers[ep+1]+"  ›";
  frame.focus();
}
$("#exit").onclick=back;
$("#next").onclick=e=>{
  if(!frame||ep+1>=numbers.length||e.detail>1)return;
  const dub=available()[voice].data.dubbing;
  back();
  row=0;change(1);
  if(available()[voice].data.dubbing!==dub){
    row=1;draw();
    $("footer").textContent="Для цієї серії немає попередньої озвучки. Обери іншу.";
    return;
  }
  row=2;watch();
};
rows.forEach((b,i)=>b.onclick=e=>{
  row=i;
  if(i===2)watch();else change(e.detail&&e.clientX<b.getBoundingClientRect().left+b.offsetWidth/2?-1:1);
});
document.addEventListener("keydown",e=>{
  const k=e.keyCode;
  if(k===461||k===27){e.preventDefault();back();return;}
  if(frame||$("section").hidden||k<37||k>40)return;
  e.preventDefault();
  if(k===37||k===39)change(k===37?-1:1);
  else{row=Math.max(0,Math.min(2,row+(k===38?-1:1)));draw();}
});
async function start(params){
  if(frame)back();
  const gen=++generation;
  $("section").hidden=true;$("#title").textContent="Завантаження серій…";
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),13000);
  try{
    release=(typeof params==="string"?JSON.parse(params):params).release;
    if(!/^[1-9][0-9]{0,7}$/.test(release))throw Error();
    const get=async suffix=>(await (await fetch("https://api.yani.tv/anime/"+release+suffix,{signal:controller.signal})).json()).response;
    const [meta,videos]=await Promise.all([get(""),get("/videos")]);
    if(gen!==generation)return;
    list=videos.filter(v=>/^https:\/\/kodikplayer\.com\/(season|video)\//.test(v.iframe_url)&&v.data?.dubbing&&v.number!=null);
    if(!list.length){$("#title").textContent="Для цього релізу немає доступних серій Kodik";return;}
    numbers=[...new Set(list.map(v=>v.number))].sort((a,b)=>Number(a)-Number(b));
    let last;
    try{last=list.find(v=>String(v.video_id)===localStorage.getItem("last."+release));}catch{}
    ep=last?numbers.indexOf(last.number):0;voice=Math.max(0,available().indexOf(last));row=0;
    $("#title").textContent=meta.title;
    $("footer").textContent="← →　Змінити　　↑ ↓　Вибрати　　OK　Підтвердити　　Назад　Вийти";
    $("section").hidden=false;draw();
  }catch{if(gen===generation)$("#title").textContent="Не вдалося завантажити серії. Спробуй ще раз.";}
  finally{clearTimeout(timer);}
}
document.addEventListener("webOSRelaunch",e=>start(e.detail?.release?e.detail:window.PalmSystem?.launchParams));
start(window.PalmSystem?.launchParams);
