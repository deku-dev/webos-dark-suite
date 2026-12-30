const el=id=>document.getElementById(id);
let pinned=false,expiry;
function arm(){
 clearTimeout(expiry);
 el("note").textContent=pinned?"Закріплено · Назад — закрити":"OK — закріпити · Назад — закрити";
 if(!pinned)expiry=setTimeout(()=>window.close(),60000);
}
async function poll(){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),5500);
 try{
  const d=await (await fetch("http://127.0.0.1:18888/api/monitor",{cache:"no-store",signal:ctl.signal})).json();
  if(!d.ok)throw Error();
  el("ram").textContent=(d.total-d.available)+" / "+d.total+" МіБ";
  el("mem").max=d.total;el("mem").value=d.total-d.available;
  const r=d.rates,v=d.video;
  el("cpu").textContent=r?r.cpu+" %":"Вимірюю…";
  el("load").value=r?r.cpu:0;
  el("net").textContent=r?"↓ "+r.down.toFixed(2)+"   ↑ "+r.up.toFixed(2)+" Мбіт/с":"Вимірюю…";
  el("video").textContent=v?[v.source,v.width&&v.height?v.width+"×"+v.height:"",v.fps?v.fps+" FPS":""].filter(Boolean).join(" · "):d.videoKnown?"Неактивний":"Немає даних";
 }catch{for(const key of ["ram","net","cpu","video"])el(key).textContent="Немає даних";el("load").value=el("mem").value=0;}
 finally{clearTimeout(timer);setTimeout(poll,2000);}
}
document.querySelector("button").onclick=()=>window.close();
document.querySelector("main").onclick=e=>{if(e.target.tagName!=="BUTTON"){pinned=!pinned;arm();}};
document.addEventListener("keydown",e=>{
 if([461,27,13].includes(e.keyCode)){
  e.preventDefault();if(e.repeat)return;
  if(e.keyCode===13){pinned=!pinned;arm();}else window.close();
 }
});
document.addEventListener("webOSRelaunch",arm);
arm();poll();