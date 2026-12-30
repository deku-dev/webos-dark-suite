
const vib=()=>{};
const showToast=t=>el("cinStatus").textContent=t;
async function apiPost(path,body){
  try{
    return await (await fetch("http://127.0.0.1:18888/api/cinema",{
      method:"POST",headers:{"X-Requested-With":"com.deku.darkcinema","Content-Type":"application/json"},body:JSON.stringify(body)
    })).json();
  }catch{return {ok:false};}
}
cinema();
let last;
const focus=b=>{b.focus({preventScroll:true});b.scrollIntoView({block:"nearest"});};
focus(el("cinFilters").firstElementChild);
document.addEventListener("click",e=>{
  const b=e.target.closest("#cinResults button");
  if(b){last=b;focus(el("cinBack"));}
  if(e.target.closest("#cinBack"))focus(last?.isConnected?last:el("cinFilters").firstElementChild);
});
document.addEventListener("keydown",e=>{
  const a=document.activeElement,k=e.keyCode;
  if(k===461||k===27){
    e.preventDefault();
    if(!el("cinDetail").hidden)el("cinBack").click();else window.close();
    return;
  }
  const description=el("cinDescription");
  if(!el("cinDetail").hidden&&(k===38||k===40)){
    if(a===description&&((k===40&&a.scrollTop+a.clientHeight<a.scrollHeight-1)||(k===38&&a.scrollTop>0))){
      e.preventDefault();a.scrollTop+=k===38?-130:130;return;
    }
    if(a===el("cinBack")&&k===40){
      const first=[el("cinEpisode"),el("cinFiles"),el("cinPlay")].find(b=>b.offsetWidth&&!b.disabled);
      if(first){e.preventDefault();focus(first);return;}
    }
  }
  if(k<37||k>40||a.tagName==="INPUT"&&k!==40&&k!==38)return;
  e.preventDefault();
  const vertical=k===38||k===40, sign=k<39?-1:1;
  if(a.tagName==="SELECT"&&!vertical){
    if(a.options[a.selectedIndex+sign]){a.selectedIndex+=sign;a.dispatchEvent(new Event("change"));}
    return;
  }
  if(!vertical&&["cinFilters","aniLists","aniDays"].includes(a.parentElement?.id)){
    const row=Array.from(a.parentElement.children);
    focus(row[(row.indexOf(a)+sign+row.length)%row.length]);return;
  }
  if(k===40&&a.dataset.kind==="anime"&&!el("aniLists").hidden){
    focus(el("aniLists").querySelector('[aria-pressed="true"]'));return;
  }
  if(k===38&&a.dataset.list){focus(document.querySelector('[data-kind="anime"]'));return;}
  if(k===40&&a.dataset.list&&!el("aniDays").hidden){
    focus(el("aniDays").querySelector('[aria-pressed="true"]'));return;
  }
  if(k===38&&a.parentElement===el("aniDays")){focus(document.querySelector('[data-list="week"]'));return;}
  const center=b=>{const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];};
  const [x,y]=center(a);
  let best,cost=Infinity;
  for(const b of document.querySelectorAll("button:not(:disabled),input,select")){
    if(!b.offsetWidth||b===a)continue;
    const [bx,by]=center(b),dx=bx-x,dy=by-y;
    const along=sign*(vertical?dy:dx), across=Math.abs(vertical?dx:dy);
    if(along<5||across>along*2.5)continue;
    const score=along+across*1.6;
    if(score<cost){best=b;cost=score;}
  }
  if(best)focus(best);
  else if(k===40&&!el("cinDetail").hidden&&description.scrollHeight>description.clientHeight){
    description.tabIndex=0;focus(description);
  }
});
