#pragma once
typedef struct {int begin,end;char *line;} Cue;
static Cue *cues;
static int cueCount;
static int cue_time(const char *s){
    int h=0,m=0,sec=0,ms=0;
    if(sscanf(s,"%d:%d:%d%*[.,]%d",&h,&m,&sec,&ms)!=4){
        h=0;if(sscanf(s,"%d:%d%*[.,]%d",&m,&sec,&ms)!=3)return -1;
    }
    if(h<0||h>450||m<0||m>59||sec<0||sec>59||ms<0||ms>999)return -1;
    return ((h*60+m)*60+sec)*1000+ms;
}
static void read_subs(const char *path){
    Buffer b=download("/api/sub",path,3000000);
    if(!b.data)return;
    char *p=b.data,*line;int capacity=0;
    while((line=strsep(&p,"\n"))){
        char *arrow=strstr(line,"-->");
        if(!arrow)continue;
        int start=cue_time(line),end=cue_time(arrow+3);
        if(start<0||end<=start)continue;
        char copy[2048];size_t k=0;
        while((line=strsep(&p,"\n")) && *line && *line!='\r'){
            bool tag=false;
            if(k && k<sizeof copy-1)copy[k++]='\n';
            for(;*line && k<sizeof copy-1;line++){
                if(*line=='<')tag=true;
                else if(*line=='>')tag=false;
                else if(!tag && *line!='\r')copy[k++]=*line;
            }
        }
        copy[k]=0;
        if(cueCount==capacity){
            capacity+=128;Cue *n=realloc(cues,capacity*sizeof *cues);
            if(!n)break;
            cues=n;
        }
        if(k)cues[cueCount++]=(Cue){start,end,strdup(copy)};
    }
    free(b.data);
}
static const double rates[]={1,1.25,1.5,2,0.75};
static struct {
    int mode,index,pos,dur,resume,tracks,audio,embedded,cc,speed,seek,width,height,offset;
    bool playing,ready,error,ended,started;
    Uint32 generation,startedAt,lastWrite,osd,seekAt,seekGuard;
    char id[160],language[32][12],codec[32];
    unsigned subscription,load;
    SDL_Texture *photo;
} m;
enum {LIBRARY,VIDEO,AUDIO,PHOTO};
static Json *online;
static bool anime(void){return online&&kind(online,"video")&&!strcmp(str(online,"ext"),"HLS");}
static Json *current_item(void){return online?online:entry(m.index);}
static bool event_media(LSHandle*,LSMessage*,void*);
static Uint32 generation;
static void wake(void){m.osd=SDL_GetTicks()+3400;dirty=true;}
static void media_error(void){
    m.error=true;dirty=true;LOG("media error");
    notify(online?"Потік недоступний · спробуй іншу якість на телефоні":"Не вдалося відтворити · 9 відкриває резервний плеєр");
}
static void command(const char *method,const char *args){
    if(!m.id[0])return;
    char uri[140],payload[480];
    snprintf(uri,sizeof uri,"luna://com.webos.media/%s",method);
    snprintf(payload,sizeof payload,"{\"mediaId\":\"%s\"%s}",m.id,args);
    if(!LSCallOneReply(bus,uri,payload,event_media,(void*)(uintptr_t)m.generation,NULL,NULL))
        notify("Команда недоступна");
}
static void seek_to(int position){
    if(!m.ready||m.dur<=0)return;
    m.seek=SDL_clamp(position,0,SDL_max(0,m.dur-500));m.seekAt=SDL_GetTicks()+120;wake();
}
static void seek_by(int delta){seek_to((m.seek>=0?m.seek:m.pos)+delta);}
static void toggle(void){
    if(m.ready)command(m.playing?"pause":"play","");
    wake();
}
static void cycle_speed(void){
    if(!m.ready)return;
    m.speed=(m.speed+1)%5;
    char s[96];snprintf(s,sizeof s,",\"playRate\":%.2f,\"audioOutput\":true",rates[m.speed]);
    command("setPlayRate",s);wake();
}
static void next_audio(void){
    if(m.tracks<2){notify("Доступна одна аудіодоріжка");return;}
    char s[96];snprintf(s,sizeof s,",\"type\":\"audio\",\"index\":%d",(m.audio+1)%m.tracks);
    command("selectTrack",s);wake();
}
static void subtitles(void){
    int n=m.embedded+(cueCount>0);
    if(!n){notify("Субтитрів немає");return;}
    m.cc=(m.cc+1)%(n+1);
    int track=m.cc-1-(cueCount>0);
    if(track>=0){
        char s[96];snprintf(s,sizeof s,",\"type\":\"text\",\"index\":%d",track);
        command("selectTrack",s);command("setSubtitleEnable",",\"enable\":true");
    }else command("setSubtitleEnable",",\"enable\":false");
    wake();
}
static void place(int w,int h){
    if(!plane||w<=0||h<=0||w>16384||h>16384)return;
    m.width=w;m.height=h;
    double scale=fmin(1920./w,1080./h);
    int dw=(int)(w*scale+0.5),dh=(int)(h*scale+0.5);
    SDL_Rect src={0,0,w,h},dst={(1920-dw)/2,(1080-dh)/2,dw,dh};
    if(!SDL_webOSSetExportedWindow(plane,&src,&dst))media_error();
}
static bool event_media(LSHandle *h,LSMessage *msg,void *opaque){
    (void)h;
    if((Uint32)(uintptr_t)opaque!=m.generation||!m.mode)return true;
#ifdef QA_ONLY
    LOG("event %.145s",LSMessageGetPayload(msg));
#endif
    Json *j=json_tokener_parse(LSMessageGetPayload(msg));
    if(!j)return true;
    Json *a;
    if(get(j,"returnValue")&&!json_object_get_boolean(get(j,"returnValue"))){
        LOG("refused %lld",num(j,"errorCode"));
        if(!m.id[0])media_error();else notify("ТВ відхилив команду");
    }else if(!m.id[0] && *str(j,"mediaId")){
        m.load=0;
        snprintf(m.id,sizeof m.id,"%s",str(j,"mediaId"));
        char body[240];snprintf(body,sizeof body,"{\"mediaId\":\"%s\",\"subscribe\":true}",m.id);
        if(!LSCall(bus,"luna://com.webos.media/subscribe",body,event_media,opaque,&m.subscription,NULL))media_error();
        else command("play","");
    }
    if((a=get(j,"sourceInfo"))){
        Json *p=at(get(a,"programInfo"),0);
        if(!anime()){m.dur=num(p,"duration");if(m.dur<1)m.dur=num(a,"duration");}
        Json *tracks=get(p,"audioTrackInfo");
        m.tracks=SDL_max((int)num(p,"numAudioTracks"),len(tracks));
        m.embedded=SDL_max((int)num(p,"numSubtitleTracks"),len(get(p,"subtitleTrackInfo")));
        for(int i=0;i<SDL_min(len(tracks),32);i++)
            snprintf(m.language[i],12,"%.10s",str(at(tracks,i),"language"));
        snprintf(m.codec,sizeof m.codec,"%.24s",str(at(get(p,"videoTrackInfo"),0),"codec"));
        LOG("duration %d tracks %d",m.dur,m.tracks);
    }
    if((a=get(j,"videoInfo")))place(num(a,"width"),num(a,"height"));
    if((a=get(j,"audioInfo")))m.audio=num(a,"track");
    if((a=get(j,"trackSelected"))&&!strcmp(str(a,"type"),"audio")){
        m.audio=num(a,"index");LOG("audio %d",m.audio);
    }
    if(get(j,"loadCompleted")||get(j,"playing"))m.ready=true;
    if(get(j,"playing")){
        m.playing=true;LOG("playing");
        if(!m.started){
            m.started=true;wake();
            if(m.resume>5000 && m.dur>30000 && m.resume<m.dur-15000){
                seek_to(m.resume);notify("Продовжуємо перегляд");
            }
        }
    }
    if(get(j,"paused")){m.playing=false;LOG("paused");}
    if(get(j,"seekDone"))LOG("seek done");
    bool update=true;
    if((a=get(j,"currentTime"))){
        update=m.osd||!m.playing||(cueCount&&m.cc==1);
        m.pos=m.offset+SDL_max(0,(int)num(a,"currentTime"));
        if(logfile)LOG("ms %d",m.pos);
    }
    if(anime()&&get(j,"endOfStream")&&m.ready&&m.dur>0&&m.pos<m.dur-8000)media_error();
    if(get(j,"endOfStream") && !m.error && m.seek<0 && SDL_TICKS_PASSED(SDL_GetTicks(),m.seekGuard)
        && (m.dur<30000 || m.pos>=m.dur-8000))m.ended=true;
    if((a=get(j,"error"))){
        LOG("media error %lld",num(a,"errorCode"));
        if(!m.ready||!m.playing)media_error();else notify("Не вдалося виконати дію");
    }
    json_object_put(j);if(update)dirty=true;return true;
}
static void save_position(void){
    if(m.started && !m.error && (m.pos>0||m.ended) && !m.seekAt)
        store_progress(str(current_item(),"path"),m.ended?m.dur:m.pos,m.dur);
}
static void stop_media(void){
    if(!m.mode)return;
    save_position();
    if(online){json_object_put(online);online=NULL;}
    if(m.subscription)LSCallCancel(bus,m.subscription,NULL);
    if(m.load)LSCallCancel(bus,m.load,NULL);
    command("unload","");
    if(m.photo)SDL_DestroyTexture(m.photo);
    for(int i=0;i<cueCount;i++)free(cues[i].line);
    free(cues);cues=NULL;cueCount=0;
    memset(&m,0,sizeof m);dirty=true;noticeEnd=0;
}
static bool create_plane(void){
    if(plane && *plane)return true;
    plane=SDL_webOSCreateExportedWindow(0);
    for(int n=0;plane && !*plane && n<50;n++){SDL_PumpEvents();SDL_Delay(10);}
    if(!plane||!*plane){plane=NULL;return false;}
    return true;
}
static unsigned skipped;
static int opening_end(void){
    if(!anime()||!m.ready||m.error||m.seek>=0||num(online,"skip")||(skipped&1))return 0;
    Json *op=get(online,"opening");
    long long a=num(op,"start"),b=num(op,"stop");
    if(!get(op,"start")||a<0||b<=a||b-a>300||b>m.dur/1000+1)return 0;
    return m.pos>=a*1000&&m.pos<b*1000-1000?(int)b*1000:0;
}
static void skip_opening(void){
    int end=opening_end();
    if(end){skipped|=1;seek_to(end);dirty=true;}
}
static void start_item(int idx,Json *movie,int from){
    Json *j=movie?movie:entry(idx);
    if(!j||kind(j,"dir"))return;
    stop_media();online=movie;if(from<0)skipped=0;
    if(!online)pick(idx);
    m.index=idx;m.generation=++generation;m.seek=-1;
    m.mode=kind(j,"image")?PHOTO:kind(j,"audio")?AUDIO:VIDEO;
    const char *path=str(j,"path");
    m.startedAt=m.lastWrite=SDL_GetTicks();wake();
    if(m.mode==PHOTO){
        Buffer b=download("/api/stream",path,32000000);
        if(b.data)m.photo=IMG_LoadTexture_RW(r,SDL_RWFromConstMem(b.data,b.size),1);
        free(b.data);
        if(!m.photo)media_error();
        else SDL_QueryTexture(m.photo,NULL,NULL,&m.width,&m.height);
        return;
    }
    if(!create_plane()){media_error();return;}
    place(1920,1080);
    if(m.error)return;
    m.resume=online&&num(online,"restart")?0:num(get(progress,path),"t")*1000;
    char *url=NULL;
    if(anime()){
        if(from<0)from=(m.resume>5000&&m.resume<num(get(progress,path),"d")*1000-15000)?m.resume:0;
        m.resume=0;
        char key[128];snprintf(key,sizeof key,"%s/%d",path,from);
        Json *reply=fetch("/api/episode",key);
        m.dur=num(reply,"duration");m.pos=m.offset=num(reply,"offset");
        const char *stream=str(reply,"url");
#ifdef QA_ONLY
        const char *origin="http://127.0.0.1:18889/";
#else
        const char *origin=API "/api/anime.ts?";
#endif
        if(!strncmp(stream,origin,strlen(origin)))url=strdup(stream);
        json_object_put(reply);
    }else url=online?strdup(path):url_for("/api/stream",path);
    if(!url){media_error();return;}
    Json *u=json_object_new_string(url);
    char *body=NULL;
    int n=asprintf(&body,"{\"uri\":%s,\"type\":\"media\",\"payload\":{\"option\":{\"appId\":\"" ID "\",\"windowId\":\"%s\",\"subtitle\":{\"show\":false}}}}",json_object_to_json_string_ext(u,0),plane);
    free(url);json_object_put(u);
    if(n<0||!LSCallOneReply(bus,"luna://com.webos.media/load",body,event_media,(void*)(uintptr_t)m.generation,&m.load,NULL))media_error();
    free(body);
    if(!online&&*str(j,"sub"))read_subs(str(j,"sub"));
}
static void start_media(int idx){start_item(idx,NULL,-1);}
static bool play_movie(const char *data){
    Json *item=json_tokener_parse(data);
    const char *url=str(item,"path");
    const char prefix[]="https://archive.org/download/";
    if(kind(item,"video")&&*str(item,"name")&&!strcmp(str(item,"ext"),"HLS")&&
       !strncmp(url,"anime/",6)&&strlen(url)<80&&strspn(url+6,"0123456789abcdefABCDEF-/")==strlen(url+6)){
        start_item(-1,item,-1);return !m.error;
    }
    if(!kind(item,"video")||!*str(item,"name")||strncmp(url,prefix,sizeof prefix-1)||
       strlen(url)<sizeof prefix+4||strcasecmp(url+strlen(url)-4,".mp4")||
       strpbrk(url,"?#\\\r\n ")||strstr(url,"/../")){
        json_object_put(item);return false;
    }
    start_item(-1,item,-1);return !m.error;
}
static void sibling(int step,bool automatic){
    if(anime()&&(!automatic||num(online,"auto"))){
        const char *id=str(online,step>0?"next":"previous");
        if(*id){
            char key[128];
            snprintf(key,sizeof key,"%lld/%s/%lld/%d/%d",num(online,"release"),id,num(online,"quality"),
                     !!num(online,"auto"),!!num(online,"skip"));
            Json *next=fetch("/api/advance",key);
            if(kind(next,"video")&&!strcmp(str(next,"ext"),"HLS")&&!strncmp(str(next,"path"),"anime/",6)){
                start_item(-1,next,-1);return;
            }
            json_object_put(next);
            if(automatic)stop_media();
            notify("Не вдалося завантажити серію");return;
        }
    }
    if(online){if(automatic)stop_media();else notify("Обери наступне відео на телефоні");return;}
    for(int i=m.index+step;i>=0&&i<total;i+=step){
        Json *j=entry(i);
        if(!kind(j,"dir") && (kind(j,"image")== (m.mode==PHOTO))){start_media(i);return;}
    }
    if(automatic)stop_media();else notify(step<0?"Початок списку":"Кінець списку");
}
static void tick_media(Uint32 now){
    static bool prompt;
    bool visible=opening_end()>0;
    if(prompt!=visible){dirty=true;prompt=visible;}
    if(m.ended){sibling(1,true);return;}
    if(m.osd && SDL_TICKS_PASSED(now,m.osd-200))dirty=true;
    if(m.osd && SDL_TICKS_PASSED(now,m.osd))m.osd=0;
    if(m.mode==PHOTO||m.error)return;
    if(!m.ready && SDL_TICKS_PASSED(now,m.startedAt+15000))media_error();
    if(m.seekAt && SDL_TICKS_PASSED(now,m.seekAt)){
        if(anime()){
            Json *next=json_tokener_parse(json_object_to_json_string_ext(online,0));
            if(next)start_item(-1,next,m.seek);
            return;
        }
        char s[80];snprintf(s,sizeof s,",\"position\":%d",m.seek);
        command("seek",s);m.seekAt=0;m.seekGuard=now+1200;m.seek=-1;
    }
    if(anime()&&m.ready&&m.playing&&m.seek<0&&num(online,"skip")){
        for(unsigned i=0;i<2;i++){
            Json *range=get(online,i?"ending":"opening");
            long long start=num(range,"start"),end=num(range,"stop");
            if((skipped&(1u<<i))||start<0||end<=start||end>m.dur/1000+1||end-start>300)continue;
            if(m.pos>=start*1000&&m.pos<end*1000-5000){
                skipped|=1u<<i;
                if(i&&m.dur-end*1000<8000)m.ended=true;
                else seek_to((int)end*1000);
                return;
            }
        }
    }
    if(m.playing && now-m.lastWrite>10000){save_position();m.lastWrite=now;}
}
