const el=id=>document.getElementById(id);
const cinema = (() => {
    const root = el("tabCinema"), results = el("cinResults"), files = el("cinFiles");
    const term = el("cinTerm"), note = el("cinNote"), more = el("cinMore");
    const status = el("cinStatus"), save = el("cinSave"), play = el("cinPlay");
    const library = "darkCinema.saved.v1";
    const episodes=el("cinEpisode");
    const animeBase="https://anilibria.top";
    const official=[
      ["FTG43MjzI9Q", "Потяг у 31 грудня", "FILM.UA Group", "feature_films"],
      ["3Ww6zLBdG4w", "Каховський об'єкт", "FILM.UA Group", "feature_films"],
      ["VjlSDlqWiFw", "Ціна правди", "FILM.UA Group", "feature_films"],
      ["CQ814w_dXIM", "Велика прогулянка", "FILM.UA Group", "feature_films"],
      ["m6OfGhFhYLw", "Коза Ностра. Мама їде", "FILM.UA Group", "feature_films"],
      ["mUmIzMYxa2k", "Скажене весілля 3", "FILM.UA Group", "feature_films"],
      ["WMcM_KByZlk", "Фортеця Хаджибей", "FILM.UA Group", "feature_films"],
      ["HJPm0LYf6bM", "Чому я живий", "FILM.UA Group", "feature_films"],
      ["ue4wesJebhM", "Красуня на всю голову", "Телеканал 1+1", "feature_films"],
      ["uvAo8SqQ9mM", "Новорічна зміна", "Серіали ICTV", "feature_films"],
      ["iUIblK2zN8Q", "Микита Кожум'яка", "FILM.UA Group", "animationandcartoons"],
      ["08fEEWr16pU", "Каяра", "Телеканал ПЛЮСПЛЮС", "animationandcartoons"],
      ["GCnECurqYuk", "Пес Патрон, усі серії", "Patron The Dog", "series"],
      ["cyx_vqi2f-I", "Прикордонники, усі серії", "FILM.UA Group", "series"],
      ["J3AAqPAf1so", "Метелики, усі серії", "FILM.UA Group", "series"],
      ["Ewfad0f6CFo", "Перші дні, усі серії", "FILM.UA Group", "series"],
      ["sMEJqBtvsxo", "Козаки. Абсолютно брехлива історія", "Серіали ICTV", "series"],
      ["IbKwzlEbW6M", "Штурм, усі серії", "Серіали ICTV", "series"],
      ["Gi8RpkkNnG0", "Іван Сила", "Державне агентство України з питань кіно", "feature_films"],
      ["IAHCJi9SXfA", "Звичайна справа", "Державне агентство України з питань кіно", "feature_films"],
      ["-_RXQDzZm_M", "Вона та війна", "Державне агентство України з питань кіно", "feature_films"],
      ["Sra6UEVxyaU", "Війна на нульовому кілометрі", "Державне агентство України з питань кіно", "feature_films"],
      ["N3VOR5G-XnU", "Подкидыш, все серии", "FILM.UA Group", "series"],
      ["kAAWP1YZ6ao", "Третьего не дано, все серии", "FILM.UA Group", "series"]
    ].map(([video,title,channel,group])=>({identifier:"yt-"+video,video,title,channel,group,source:"youtube"}));
    const picks = [
      ["Sintel","Sintel","2010"],["ElephantsDream","Elephants Dream","2006"],
      ["charlie_chaplin_film_fest","Charlie Chaplin Festival","1938"],["his_girl_friday","His Girl Friday","1940"],
      ["201112_New_York_City_Scenics","New York City Scenics",""],["BigBuckBunny_328","Big Buck Bunny","2008"],
      ["The_General_Buster_Keaton","The General","1926"],["203759_Up_and_Down_New_York","Up and Down New York",""]
    ].map(([identifier,title,year])=>({identifier,title,year}));
    let kind="all", page=0, current=null, request=null, scroll=0, saved=[];
    const valid = d => d && typeof d.title==="string" && /^[a-z0-9][a-z0-9._-]{0,149}$/i.test(d.identifier);
    try { saved=JSON.parse(localStorage.getItem(library)||"[]").filter(valid).slice(0,100); } catch (_) {}
    const historyKey="darkCinema.recent";
    let recent=[];
    try{recent=JSON.parse(localStorage.getItem(historyKey)||"[]").filter(valid).slice(0,20);}catch(_){}
    function remember(d){
      recent=[d,...recent.filter(x=>x.identifier!==d.identifier)].slice(0,20);
      try{localStorage.setItem(historyKey,JSON.stringify(recent));}catch(_){}
    }
    for(const id of ["cinAuto","cinSkip"]){
      const button=el(id);
      let on=id==="cinAuto";
      try{on=JSON.parse(localStorage.getItem(id)??String(on));}catch(_){}
      button.setAttribute("aria-pressed",String(on));
      button.onclick=()=>{
        on=!on;button.setAttribute("aria-pressed",String(on));
        try{localStorage.setItem(id,String(on));}catch(_){}
      };
    }
    const clean = v => String(v||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
    function artwork(d,small=false) {
      const img=new Image();
      img.alt=""; img.loading="lazy"; img.referrerPolicy="no-referrer";
      img.onerror=()=>{
        if(small&&d.thumb&&d.image&&img.src!==animeBase+d.image){
          img.onerror=()=>img.remove();img.src=animeBase+d.image;
        }else img.remove();
      };
      img.src=d.source==="yani"?d.image:d.source==="youtube"?"https://i.ytimg.com/vi/"+d.video+"/mqdefault.jpg":
        d.source==="anime"?animeBase+(small&&d.thumb?.startsWith("/")?d.thumb:d.image):"https://archive.org/services/img/"+encodeURIComponent(d.identifier);
      return img;
    }
    function card(d) {
      const button=document.createElement("button"), image=document.createElement("span");
      image.className="cinArt"; image.append(artwork(d,true));
      const title=document.createElement("strong"), sub=document.createElement("small");
      if(["anime","yani"].includes(d.source))image.classList.add("animePoster");
      title.textContent=clean(d.title);
      sub.textContent=d.source==="youtube"?d.channel:d.caption||[d.year,d.source==="anime"?"Озвучка RU":"MP4"].filter(Boolean).join(" · ");
      button.append(image,title,sub); button.onclick=()=>detail(d); results.append(button);
    }
    function cancel(){if(request)request.abort();request=null;}
    async function fetchIA(path,done,failed,base="https://archive.org/") {
      cancel();
      const token=request=new AbortController();
      const timer=setTimeout(()=>token.abort(),15000);
      try {
        const r=await fetch(base+path,{signal:token.signal,referrerPolicy:"no-referrer",credentials:"omit"});
        if(!r.ok)throw Error();
        const data=await r.json();
        if(request===token)done(data);
      } catch (_) { if(request===token)failed(); }
      finally { clearTimeout(timer); if(request===token)request=null; }
    }
    const available=d=>d.is_blocked_by_geo===false&&d.is_blocked_by_copyrights===false;
    const lists=el("aniLists"),days=el("aniDays");
    const weekdays=["Усі","Пн","Вт","Ср","Чт","Пт","Сб","Нд"];
    let animeList="fresh",day=0,week=[],seen=new Set();
    function animeCard(d,row){
      if(!d||!available(d)||!Number.isInteger(d.id)||!d.name?.main||seen.has(d.id))return;
      seen.add(d.id);
      const state=d.is_ongoing===true?"Виходить":d.is_ongoing===false?"Завершено":"";
      const rating=d.rating?.average>0?"★ "+Number(d.rating.average).toFixed(1):"";
      const episode=row?.published_release_episode?.ordinal, upcoming=row?.next_release_episode_number;
      const timing=row?[weekdays[d.publish_day?.value],episode?"Вийшла серія "+episode:upcoming?"Очікується серія "+upcoming:"Озвучка"]:[d.year,state,rating];
      card({source:"anime",identifier:"ani-"+d.id,release:d.id,title:d.name.main,
        year:d.year,image:d.poster?.src||"",thumb:d.poster?.optimized?.preview||d.poster?.preview,
        caption:timing.filter(Boolean).join(" · "),
        extra:[state,d.is_in_production?"Озвучують":null,d.episodes_total?d.episodes_total+" сер.":null,rating].filter(Boolean).join(" · ")});
    }
    function showWeek(){
      results.replaceChildren();seen.clear();
      const q=term.value.trim().toLowerCase();
      for(const row of week){
        const d=row.release;
        if(!d||(day&&d.publish_day?.value!==day))continue;
        if(q&&![d.name?.main,d.name?.english,d.name?.alternative].some(t=>t?.toLowerCase().includes(q)))continue;
        animeCard(d,row);
      }
      note.textContent=seen.size?"Розклад озвучки · "+seen.size+" · дати можуть змінюватися":"У розкладі немає збігів";
    }
    weekdays.forEach((name,i)=>{
      const button=document.createElement("button");
      button.textContent=name;button.setAttribute("aria-pressed",String(!i));
      button.onclick=()=>{
        day=i;
        for(const b of days.children)b.setAttribute("aria-pressed",String(b===button));
        if(week.length)showWeek();else search();
      };
      days.append(button);
    });
    for(const button of lists.children)button.onclick=()=>{
      animeList=button.dataset.list;
      for(const b of lists.children)b.setAttribute("aria-pressed",String(b===button));
      search();
    };
    const chitose=q=>/титос[еэ]|chitose/i.test(q);
    function extraAnime(q){
      const text=chitose(q)?"Титосэ внутри бутылки рамунэ":q.replace(/^\d+\s+сезон\s+/i,"").replace(/\s*(?:часть|сезон|part)\s*\d+$/i,"").replace(/[. |:-]+$/,"");
      const params=new URLSearchParams({limit:20,offset:page*20});
      if(text)params.set("q",text);
      note.textContent="Пошук у YummyAnime…";
      fetchIA("anime?"+params,data=>{
        const items=data.response;
        const first=results.children.length;
        if(chitose(q))items.sort((a,b)=>Number(b.anime_id===23364)-Number(a.anime_id===23364));
        for(const d of items){
          if(!Number.isInteger(d.anime_id)||!/^[a-z0-9_-]{1,239}$/i.test(d.anime_url)||!d.title||d.min_age?.value>=5)continue;
          const identifier="yani-"+d.anime_id;
          if(seen.has(identifier))continue;
          seen.add(identifier);
          card({source:"yani",identifier,slug:d.anime_url,title:d.title,year:d.year,
            image:d.poster?.fullsize?.startsWith("//static.yani.tv/posters/")?"https:"+d.poster.fullsize:"",
            caption:[d.year,"YummyAnime","Kodik"].join(" · ")});
        }
        page++;more.hidden=items.length<20;more.textContent="Показати ще";
        note.textContent=seen.size?"YummyAnime · Kodik · "+seen.size:"Немає збігів. Спробуй коротшу назву.";
        if(page>1)results.children[first]?.focus();
      },()=>{note.textContent="YummyAnime недоступний";more.hidden=false;more.textContent="Повторити";},"https://api.yani.tv/");
    }
    function findAnime(q){
      const mode=kind==="anime"?animeList:"fresh",calendar=mode==="week";
      if(!page)seen.clear();
      if(mode==="yani"||chitose(q)){
        if(kind==="anime"){
          animeList="yani";days.hidden=true;
          for(const b of lists.children)b.setAttribute("aria-pressed",String(b.dataset.list==="yani"));
        }
        return extraAnime(q);
      }
      note.textContent="Завантажуємо аніме…";
      const params=new URLSearchParams({limit:20,page:page+1,"f[sorting]":mode==="top"?"RATING_DESC":"FRESH_AT_DESC"});
      if(mode==="airing"||mode==="done")params.set("f[publish_statuses][]",mode==="airing"?"IS_ONGOING":"IS_NOT_ONGOING");
      if(q)params.set("f[search]",q);
      if(calendar)week=[];
      fetchIA(calendar?"anime/schedule/week":"anime/catalog/releases?"+params,data=>{
        if(calendar){
          week=data.sort((a,b)=>(a.release?.publish_day?.value||8)-(b.release?.publish_day?.value||8));
          showWeek();return;
        }
        const before=results.children.length;
        if(q&&mode==="fresh"&&!page&&!data.data.length){
          animeList="yani";
          for(const b of lists.children)b.setAttribute("aria-pressed",String(b.dataset.list==="yani"));
          return extraAnime(q);
        }
        for(const item of data.data)animeCard(item);
        page++;
        const total=data.meta?.pagination?.total_pages||1;
        more.textContent="Показати ще";more.hidden=page>=total;
        note.textContent=seen.size?"Аніме RU · "+seen.size+" · сторінка "+page+" з "+total:
          more.hidden?"Немає збігів. Зміни список або назву.":"На цій сторінці немає доступних тайтлів";
        if(page>1&&results.children[before])results.children[before].focus();
      },()=>{note.textContent="AniLiberty не відповідає";more.textContent="Повторити";more.hidden=false;},animeBase+"/api/v1/");
    }
    const prev=el("cinPrev"),nextEpisode=el("cinNext"),restart=el("cinRestart"),bar=el("cinProgress");
    function stepEpisode(delta){
      if(!episodes.options[episodes.selectedIndex+delta])return;
      episodes.selectedIndex+=delta;episodes.onchange();
      if(document.activeElement===document.body)episodes.focus();
      vib(8);
    }
    prev.onclick=()=>stepEpisode(-1);
    nextEpisode.onclick=()=>stepEpisode(1);
    function showPosition(positions,key){
      const pos=positions.find(x=>x.key===key);
      bar.hidden=restart.hidden=!pos;
      play.textContent="▶　Дивитися на ТВ";
      if(pos){
        bar.max=pos.d;bar.value=pos.t;
        const stamp=t=>Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
        play.textContent="▶　Продовжити з "+stamp(pos.t);
        bar.setAttribute("aria-label",stamp(pos.t)+" / "+stamp(pos.d));
      }
    }
    function animeDetail(d,positions,latest){
      el("cinInfo").textContent=[d.year,"AniLiberty","Озвучка RU",d.extra].filter(Boolean).join(" · ");
      fetchIA("anime/releases/"+d.release,data=>{
        if(!available(data)){status.textContent="Цей реліз зараз недоступний.";return;}
        el("cinInfo").textContent=[data.year,"AniLiberty","Озвучка RU",data.is_ongoing?"Виходить":"Завершено",
          data.is_in_production?"Озвучують":null,data.episodes_total?data.episodes_total+" сер.":null].filter(Boolean).join(" · ");
        el("cinDescription").textContent=clean(data.description).slice(0,600);
        const qualities=e=>[1080,720,480].filter(q=>e["hls_"+q]?.startsWith("https://cache.libria.fun/"));
        const list=(data.episodes||[]).filter(e=>qualities(e).length).sort((a,b)=>a.ordinal-b.ordinal);
        if(!list.length){status.textContent="Відкритих серій поки немає.";return;}
        for(const ep of list)episodes.add(new Option("Серія "+ep.ordinal+(ep.name?" · "+ep.name:""),ep.id));
        const key="cinema.last."+d.release;
        let previous={};
        try{previous=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch(_){}
        const choice=latest&&list.some(ep=>ep.id===latest)?latest:previous.episode;
        if(list.some(ep=>ep.id===choice))episodes.value=choice;
        episodes.onchange=()=>{
          prev.disabled=episodes.selectedIndex===0;
          nextEpisode.disabled=episodes.selectedIndex===list.length-1;
          showPosition(positions,episodes.value);
          const levels=qualities(list[episodes.selectedIndex]);
          const preferred=Number(files.value||previous.quality||720);
          files.replaceChildren(...levels.map(q=>new Option(q+"p · HLS · RU",String(q))));
          if(levels.includes(preferred))files.value=String(preferred);
          status.textContent="";el("cinRemote").hidden=true;
        };
        episodes.onchange();el("cinStep").hidden=el("cinPrefs").hidden=episodes.hidden=files.hidden=play.hidden=false;
      },()=>{status.textContent="Не вдалося отримати серії. Спробуй ще раз.";},animeBase+"/api/v1/");
    }
    function search(next=false) {
      cancel();
      if(!next){page=0;results.replaceChildren();root.scrollTop=0;}
      more.hidden=true;
      const q=term.value.trim();
      el("cinClear").hidden=kind!=="recent"||!recent.length;
      lists.hidden=kind!=="anime";
      days.hidden=lists.hidden||animeList!=="week";
      if(chitose(q)&&kind==="all"){
        kind="anime";lists.hidden=false;
        filters.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.kind==="anime")));
      }
      if(kind==="anime")return findAnime(q);
      if(kind==="recent"||kind==="suggest"){
        const suggest=kind==="suggest";
        if(suggest&&recent[0]?.source==="anime"&&!q)return findAnime(recent[0].title.split(" ").slice(0,2).join(" "));
        const score=d=>recent.reduce((n,x)=>n+(x.channel&&x.channel===d.channel?3:0)+(x.group&&x.group===d.group?2:0)+(x.source===d.source?1:0),0);
        const items=suggest?[...official,...picks].filter(d=>!recent.some(x=>x.identifier===d.identifier)).sort((a,b)=>score(b)-score(a)).slice(0,12):recent;
        const filtered=items.filter(x=>x.title.toLowerCase().includes(q.toLowerCase()));
        filtered.forEach(card);
        note.textContent=!filtered.length?"Поки порожньо":suggest?(recent.length?"За твоїми останніми виборами":"Спробуй із добірки"):"Останні вибори на цьому пристрої";
        return;
      }
      const normal=x=>x.toLowerCase().replace(/[’'ʼ]/g,"");
      const local=official.filter(d=>(kind==="all"||d.group===kind)&&normal(d.title+" "+d.channel).includes(normal(q)));
      if(!next&&!q&&kind!=="saved"&&local.length){
        const list=kind==="all"?[...local.slice(0,4),...picks.slice(0,4),...local.slice(4),...picks.slice(4)]:local;
        list.forEach(card);
        note.textContent=list.length?"Безкоштовно · "+list.length+" відео":"У добірці збігів немає";
        if(kind!=="all"){more.textContent="Дивитися також в Internet Archive";more.hidden=false;}
        return;
      }
      if(kind==="saved"){
        const list=saved.filter(d=>normal(d.title).includes(normal(q)));
        note.textContent=list.length?"Збережено на цьому пристрої":"Немає збережених назв за цим запитом";
        list.forEach(card);return;
      }
      const words=q.match(/[\p{L}\p{N}]+/gu)||[];
      if(!next)local.forEach(card);
      if(q&&!words.length){note.textContent="Введи назву фільму";return;}
      const collection=kind==="all"?"(collection:feature_films OR collection:animationandcartoons OR collection:prelinger OR collection:classic_tv)":"collection:"+(kind==="series"?"classic_tv":kind);
      const query=['mediatype:movies',collection,'(format:"MPEG4" OR format:"h.264" OR format:"h.264 IA")','NOT access-restricted-item:true'];
      words.forEach(word=>query.push('title:"'+word+'"'));
      const params=new URLSearchParams({q:query.join(" AND "),"fl[]":"identifier,title,year","sort[]":"downloads desc",rows:16,page:page+1,output:"json"});
      note.textContent="Шукаємо в Internet Archive…";
      fetchIA("advancedsearch.php?"+params,data=>{
        const {numFound,docs}=data.response;
        docs.filter(valid).forEach(card);page++;
        const count=numFound+local.length;
        note.textContent=count?"Знайдено "+count.toLocaleString("uk-UA"):"Спробуй оригінальну назву або іншу категорію";
        more.textContent="Показати ще";more.hidden=page*16>=numFound;
      },()=>{note.textContent="Не вдалося завантажити каталог";more.textContent="Повторити";more.hidden=false;});
    }
    function savedStatus(){
      const yes=saved.some(d=>d.identifier===current.identifier);
      save.textContent=yes?"✓ Збережено":"Зберегти";save.setAttribute("aria-pressed",String(yes));
    }
    async function detail(d) {
      current=d;scroll=root.scrollTop;
      el("cinBrowse").hidden=true;el("cinDetail").hidden=false;root.scrollTop=0;
      el("cinTitle").textContent=clean(d.title);
      el("cinInfo").textContent=[d.year,"Internet Archive"].filter(Boolean).join(" · ");
      el("cinCover").replaceChildren(artwork(d));
      el("cinCover").classList.toggle("animePoster",d.source==="anime");
      el("cinDescription").textContent="";
      files.replaceChildren();play.hidden=files.hidden=el("cinRemote").hidden=true;
      restart.disabled=play.disabled=false;status.textContent="Перевіряємо доступні файли…";savedStatus();
      el("cinStep").hidden=el("cinPrefs").hidden=episodes.hidden=true;episodes.replaceChildren();episodes.onchange=null;
      play.textContent="▶　Дивитися на ТВ";
      bar.hidden=restart.hidden=true;files.onchange=null;
      let positions=[],latest;
      if(d.source==="yani"){
        el("cinInfo").textContent=d.caption;
        status.textContent="Вибери серію й озвучку на ТВ.";
        play.textContent="Вибрати серію на ТВ";play.hidden=false;return;
      }
      if(d.source!=="youtube"){
        const query=d.source==="anime"?{release:d.release}:{id:d.identifier};
        const data=await Promise.race([apiPost("/r/cinema",{source:"positions",...query}),new Promise(resolve=>setTimeout(()=>resolve({}),1000))]);
        if(current!==d)return;
        if(data.ok&&Array.isArray(data.items)){
          positions=data.items;
          if(data.latest)latest=positions[0]?.key;
        }
        if(d.source==="anime")return animeDetail(d,positions,latest);
      }
      if(d.source==="youtube"){
        el("cinInfo").textContent=d.channel+" · YouTube";
        status.textContent="Відкриється в YouTube на телевізорі.";
        play.hidden=false;play.textContent="▶　Дивитися в YouTube на ТВ";return;
      }
      fetchIA("metadata/"+d.identifier,data=>{
        const meta=data.metadata||{};
        el("cinDescription").textContent=clean(meta.description).slice(0,600);
        const list=(data.files||[]).filter(f=>!f.private&&/\.mp4$/i.test(f.name)&&!f.name.startsWith("__")&&!f.name.includes(".thumbs/"));
        if(!list.length||String(meta["access-restricted-item"])==="true"){status.textContent="Немає відкритого MP4. Обери інший запис.";return;}
        const rank=f=>Number(f.height)>1080?0:Number(f.height)||1;
        list.sort((a,b)=>rank(b)-rank(a));
        for(const f of list){
          const tags=[f.height?f.height+"p":"MP4",Number(f.length)>0?Math.ceil(f.length/60)+" хв":"",Number(f.size)>0?Math.ceil(f.size/1048576)+" МБ":""];
          if(list.length>1)tags.unshift(f.name.replace(/\.mp4$/i,""));
          files.add(new Option(tags.filter(Boolean).join(" · "),f.name));
        }
        try{
          const last=localStorage.getItem("cinema.file."+d.identifier);
          if(list.some(f=>f.name===last))files.value=last;
        }catch(_){}
        if(list.some(f=>f.name===latest))files.value=latest;
        files.onchange=()=>showPosition(positions,files.value);
        files.onchange();
        files.hidden=play.hidden=false;status.textContent="";
      },()=>{status.textContent="Не вдалося завантажити файли. Відкрий картку ще раз.";});
    }
    play.onclick=()=>startVideo(false);
    restart.onclick=()=>startVideo(true);
    async function startVideo(fromStart){
      const d=current;if(!d||(!files.value&&!["youtube","yani"].includes(d.source))||play.disabled)return;
      const body=d.source==="anime"?{source:"anime",release:d.release,episode:episodes.value,quality:Number(files.value),auto:el("cinAuto").matches('[aria-pressed=true]'),skip:el("cinSkip").matches('[aria-pressed=true]')}:
        d.source==="youtube"?{source:"youtube",id:d.video}:{id:d.identifier,file:files.value,title:clean(d.title).slice(0,120)};
      if(fromStart)body.restart=true;
      vib(14);restart.disabled=play.disabled=true;status.textContent="Передаємо на ТВ…";
      // webOS may close the catalogue as soon as playback takes focus.
      const record=()=>{
        remember(d);
        try{
          if(body.source==="anime")localStorage.setItem("cinema.last."+d.release,JSON.stringify(body));
          if(body.file)localStorage.setItem("cinema.file."+body.id,body.file);
        }catch(_){}
      };
      const tv=location.protocol==="file:"||location.protocol==="app:";
      if(tv)record();
      const external=d.source==="yani";
      const result=await apiPost("/r/cinema",external?{source:"yani",release:Number(d.identifier.slice(5))}:body);
      if(!tv&&result.ok)record();
      if(current!==d)return;
      restart.disabled=play.disabled=false;el("cinRemote").hidden=!result.ok;
      status.textContent=result.ok&&external?"Обери серію на ТВ.":result.ok?"Передано на ТВ. OK на пульті ставить на паузу.":result.error==="blocked"?"Джерело обмежило доступ до релізу.":"Не вдалося запустити відео. Спробуй іншу якість або запис.";
    };
    el("cinRemote").onclick=()=>document.querySelector('[data-tab="tabRemote"]').click();
    save.onclick=()=>{
      const list=saved.filter(d=>d.identifier!==current.identifier);
      if(list.length===saved.length)list.unshift(current);
      try{localStorage.setItem(library,JSON.stringify(list.slice(0,100)));saved=list.slice(0,100);savedStatus();}
      catch(_){showToast("Немає доступу до сховища");}
    };
    el("cinBack").onclick=()=>{
      cancel();current=null;el("cinDetail").hidden=true;el("cinBrowse").hidden=false;
      if(kind==="saved"||kind==="recent")search();root.scrollTop=scroll;
    };
    el("cinClear").onclick=()=>{
      try{localStorage.removeItem(historyKey);recent=[];search();}catch(_){}
    };
    const filters=root.querySelectorAll("[data-kind]");
    filters.forEach(btn=>btn.onclick=()=>{
      if(["recent","suggest"].includes(btn.dataset.kind)||(kind!==btn.dataset.kind&&(kind==="anime"||btn.dataset.kind==="anime")))term.value="";
      kind=btn.dataset.kind;
      term.placeholder=kind==="anime"?"Назва російською або латиницею":"Назва фільму або серіалу";
      filters.forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
      search();
    });
    el("cinForm").onsubmit=e=>{e.preventDefault();term.blur();search();};
    term.oninput=()=>{cancel();more.hidden=true;};
    term.onsearch=()=>{if(!term.value)search();};
    more.onclick=()=>search(true);
    let initialized=false;
    return ()=>{if(!initialized){initialized=true;search();}};
  })();

  