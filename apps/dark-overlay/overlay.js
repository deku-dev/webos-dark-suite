const url="http://127.0.0.1:18888/api/overlay";
const keys=["backlight","pictureMode","soundOutput","sleepTimer"];
const titles=["Підсвітка","Режим зображення","Вихід звуку","Таймер сну"];
const labels={normal:"Стандартний",vivid:"Яскравий",cinema:"Кіно",eco:"Еко",game:"Ігри",sports:"Спорт",filmMaker:"Filmmaker",expert1:"Експерт 1",expert2:"Експерт 2",tv_speaker:"Динаміки ТВ",bt_soundbar:"Bluetooth",external_arc:"HDMI ARC",off:"Вимкнено"};
const hint=document.querySelector("footer");
let active=0,data,draft,busy,timer;
function arm(){clearTimeout(timer);timer=setTimeout(()=>window.close(),18000);}
function render(){
  const buttons=keys.map((key,i)=>{
    const b=document.createElement("button"),v=i===active?draft:data[key];
    b.innerHTML="<small>"+titles[i]+"</small><b></b>";
    b.lastChild.textContent="‹  "+(labels[v]??(i===3?v+" хв":i===0?v+"%":v))+"  ›";
    b.onclick=e=>{
      const r=b.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
      if(!e.detail)apply();else if(x<.28||x>.72){select(i);change(x<.28?-1:1);}
      else if(active===i)apply();else select(i);
    };
    return b;
  });
  document.querySelector("section").replaceChildren(...buttons);
  buttons[active].focus();
  hint.textContent=draft!==data[keys[active]]?"OK  ·  Застосувати":"◀ ▶  Змінити    ·    Назад  Закрити";
}
function select(i){if(active!==i){active=i;draft=data[keys[i]];render();}}
function change(dir){
  if(busy)return;
  if(!active)draft=Math.max(0,Math.min(100,Number(draft)+dir*5));
  else{
    const options=[null,data.modes,data.soundChoices,data.sleepChoices][active];
    if(options.length)draft=options[(options.indexOf(draft)+dir+options.length)%options.length];
  }
  render();
}
async function request(body){
  busy=true;
  try{
    const result=await (await fetch(url,body?{method:"POST",headers:{"X-Requested-With":"com.deku.darkoverlay","Content-Type":"application/json"},body:JSON.stringify(body)}:{})).json();
    if(!result.ok)throw Error();
    if(body)return await request();
    data=result;draft=data[keys[active]];render();
  }catch{hint.textContent="Недоступно. OK  ·  Повторити";}
  finally{busy=false;}
}
function apply(){
  if(busy)return;
  if(!data)return request();
  if(draft!==data[keys[active]])request({key:keys[active],value:draft});
}
document.getElementById("close").onclick=()=>window.close();
document.addEventListener("keydown",e=>{
  arm();const k=e.keyCode;
  if([461,27].includes(k)){e.preventDefault();window.close();return;}
  if(![13,37,38,39,40].includes(k))return;
  e.preventDefault();
  if(busy)return;
  if(k===13)apply();
  else if(data&&[38,40].includes(k))select((active+(k===38?3:1))%4);
  else if(data)change(k===37?-1:1);
});
document.addEventListener("click",arm);
document.addEventListener("webOSRelaunch",()=>{arm();if(!busy)request();});
arm();request();
