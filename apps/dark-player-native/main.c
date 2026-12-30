#define _GNU_SOURCE
#ifdef QA_ONLY
#define API "http://127.0.0.1:18889"
#endif
#include "library.h"
#include "ui.h"
#include "media.h"
#include <sys/socket.h>
#include <arpa/inet.h>
#include <sys/stat.h>

static bool hover,drag;
static int hoverX;
static int relay=-1;
static const SDL_Rect skipButton={1330,730,490,74};
static const SDL_Rect seekBar={100,836,1720,56};
static const SDL_Rect controls[]={
    {100,946,126,70},{240,946,134,70},{388,946,172,70},{574,946,134,70},{722,946,126,70},
    {1080,946,233,70},{1327,946,124,70},{1465,946,148,70},{1627,946,193,70}
};
static bool visible(void){return m.osd||!m.playing ||m.error;}
static bool shown(void){return m.mode==PHOTO?m.osd||m.error:visible();}
static bool inside(SDL_Rect b,int x,int y){return x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h;}
static int pointer_time(int x){return (int)(m.dur*SDL_clamp((x-seekBar.x)/(double)seekBar.w,0.,1.));}
static bool enabled(int i){
    if(online&&(i==0||i==4))return anime()&&*str(online,i?"next":"previous");
    if(!i||i==4||i==8)return true;
    if(m.mode==PHOTO)return false;
    if(i==5)return m.tracks>1;
    if(i==6)return cueCount||m.embedded;
    return true;
}
static void fallback(void){
    if(online){stop_media();return;}
    const char *path=str(entry(m.mode?m.index:selected),"path");
    Json *p=json_object_new_string(path);
    char *args=NULL;
    if(asprintf(&args,"{\"id\":\"com.deku.darkplayer\",\"params\":{\"playFile\":%s}}",json_object_to_json_string_ext(p,0))>=0){
        stop_media();launch(args);free(args);
    }
    json_object_put(p);
}
static void subtitles_draw(bool osd){
    if(!cueCount||m.cc!=1)return;
    for(int i=0;i<cueCount;i++){
        if(cues[i].begin>m.pos)break;
        if(cues[i].end<=m.pos||!cues[i].line)continue;
        char lines[2048];snprintf(lines,sizeof lines,"%s",cues[i].line);
        char *p=lines,*line;
        int y=osd?685:902;
        while((line=strsep(&p,"\n"))&&y<1040){
            Label *l=label(line,2);
            if(l){int w=SDL_min(1680,l->w)+44;fill(960-w/2,y-23,w,46,0,205);text(line,2,960,y,1680,0,WHITE);}
            y+=47;
        }
        break;
    }
}
static void draw_player(void){
    Json *item=current_item();
    SDL_SetRenderDrawColor(r,0,0,0,m.mode==VIDEO && !m.error?0:255);
    SDL_RenderClear(r);
    if(m.mode==PHOTO&&m.photo&&m.width&&m.height){
        double factor=fmin(1920./m.width,1080./m.height);
        int w=m.width*factor,h=m.height*factor;
        SDL_RenderCopy(r,m.photo,NULL,&(SDL_Rect){(1920-w)/2,(1080-h)/2,w,h});
    }
    if(m.mode==AUDIO){
        for(int i=0;i<31;i++){
            int h=25+(int)(120*fabs(sin((i+1)*0.42)*sin((i+3)*0.28)));
            box(588+24*i,474-h/2,16,h,8,i<16?0x847ff7:LILAC);
        }
        text(str(item,"name"),3,960,630,1500,0,WHITE);
    }
    if(m.error)text(online?"Потік недоступний   ·   OK   Закрити":"Помилка відтворення   ·   9   Відкрити у версії 1.0",2,960,540,1500,0,WHITE);
    else if(!m.ready&&m.mode!=PHOTO)text("Завантаження…",2,960,540,900,0,WHITE);
    bool osd=shown();
    subtitles_draw(osd);
    if(opening_end()){
        box(skipButton.x,skipButton.y,skipButton.w,skipButton.h,18,WHITE);
        box(1354,750,34,34,12,0xc52441);
        text("1",0,1371,767,32,0,WHITE);
        text("Пропустити опенінг",2,1604,767,395,0,INK);
    }
    if(!osd)return;
    if(m.osd && (m.playing||m.mode==PHOTO) && !m.error){
        int remaining=(int)(m.osd-SDL_GetTicks());
        opacity=SDL_clamp(remaining,0,200)*255/200;
    }
    for(int i=0;i<40;i++){
        fill(0,i*6,1920,6,0,218-i*5);fill(0,760+i*8,1920,8,0,25+i*5);
    }
    char buf[256],now[32],left[32],timecode[32];
    text(anime()?"АНІМЕ   /   ANILIBERTY":online?"КІНО   /   INTERNET ARCHIVE":basename_of(str(folder,"path")),0,100,58,1200,-1,GREY);
    text(str(item,"name"),2,100,111,1390,-1,WHITE);
    clock_text(60);
    if(m.width)snprintf(buf,sizeof buf,"%d × %d   %s   %s",m.width,m.height,m.codec,str(item,"ext"));
    else snprintf(buf,sizeof buf,"%s",str(item,"ext"));
    text(buf,0,1828,115,360,1,GREY);
    if(m.mode!=PHOTO){
        int pos=m.seek>=0?m.seek:m.pos;
        int x=m.dur>0?(int)(1720*SDL_clamp((double)pos/m.dur,0.,1.)):0;
        fill(100,860,1720,7,0x777781,255);fill(100,860,x,7,WHITE,255);
        box(90+x,854,20,20,10,WHITE);
        duration_text(now,pos);duration_text(left,m.dur-pos);
        text(now,1,100,903,280,-1,WHITE);
        snprintf(buf,sizeof buf,"−%s",left);text(buf,1,1820,903,260,1,WHITE);
        if(hover||drag){
            int hx=SDL_clamp(hoverX,185,1735);
            duration_text(timecode,pointer_time(hoverX));box(hx-88,772,176,60,17,WHITE);
            text(timecode,1,hx,802,166,0,INK);
        }
    }
    char track[76],speed[30],cc[24];
    snprintf(track,sizeof track,"Аудіо  %d/%d  %.10s",m.audio+1,m.tracks,m.audio>=0&&m.audio<32?m.language[m.audio]:"");
    snprintf(speed,sizeof speed,"%.3g×",rates[m.speed]);
    snprintf(cc,sizeof cc,"CC %s",m.cc?"•":"");
    const char *names[]={"Попер.","−10 с",m.playing?"Пауза":"Грати","+10 с","Далі",track,cc,speed,"Закрити"};
    for(int i=0;i<9;i++)if(enabled(i)){
        SDL_Rect b=controls[i];bool active=i==2||(i==6&&m.cc);
        box(b.x,b.y,b.w,b.h,24,active?WHITE:0x25252f);
        text(names[i],1,b.x+b.w/2,b.y+35,b.w-16,0,active?INK:WHITE);
    }
    opacity=255;
}
static void action(int i){
    switch(i){
        case 0:sibling(-1,false);break;
        case 1:seek_by(-10000);break;
        case 2:toggle();break;
        case 3:seek_by(10000);break;
        case 4:sibling(1,false);break;
        case 5:next_audio();break;
        case 6:subtitles();break;
        case 7:cycle_speed();break;
        case 8:stop_media();break;
    }
}
static void tab(int t){
    if(t==0||t==5){
        if(t==5||len(volumes())<2)refresh();
        else{
            int d=(drive+1)%len(volumes());
            if(open_dir(str(at(volumes(),d),"path"),0)){drive=d;depth=0;}
        }
    }else {filter=t-1;apply(0);}
}
static void activate(int i){
    if(!entry(i))return;
    pick(i);
    if(kind(entry(i),"dir")){
        if(depth<128 && open_dir(str(entry(i),"path"),0))parents[depth++]=i;
    }else start_media(i);
}
static void pointer(int x,int y,bool click){
    if(!m.mode){
        if(click&&x>1460&&y>960){launch("{\"id\":\"com.deku.darkcinema.native\"}");return;}
        for(int i=0;i<6;i++)if(inside(tab_rect(i),x,y)){
            nav=i;dirty=true;if(click)tab(i);return;
        }
        if(x>=90 && x<=1806 && y>=282 && y<930 && (y-282)%94<84){
            int idx=top+(y-282)/94;
            if(idx<total){if(click)activate(idx);else if(idx!=selected||nav>=0)pick(idx);}
        }
        return;
    }
    bool show=shown();wake();
    hover=m.mode!=PHOTO&&inside(seekBar,x,y);hoverX=x;
    if(!click)return;
    if(opening_end()&&inside(skipButton,x,y)){skip_opening();return;}
    if(show && hover){drag=true;return;}
    if(show)for(int i=0;i<9;i++)if(enabled(i)&&inside(controls[i],x,y)){action(i);return;}
    if(m.error)fallback();else if(m.mode!=PHOTO)toggle();
}
static void keydown(KeyLG e){
    int k=e.keysym.sym,s=e.keysym.scancode;
    LOG("key %d %d",k,s);
    bool back=k==SDLK_ESCAPE||k==SDLK_BACKSPACE||k==SDLK_AC_BACK||s==482;
    bool ok=k==SDLK_RETURN||k==SDLK_KP_ENTER||k==SDLK_SELECT||k==SDLK_SPACE;
    if(!e.repeat&&s==489){launch("{\"id\":\"com.deku.darkoverlay\"}");return;}
    if(!m.mode&&!e.repeat&&k==SDLK_0){launch("{\"id\":\"com.deku.darkcinema.native\"}");return;}
    if(e.repeat&&k!=SDLK_UP&&k!=SDLK_DOWN&&k!=SDLK_RIGHT&&k!=SDLK_LEFT)return;
    if(m.mode){
        wake();hover=drag=false;
        if(back||k==SDLK_AUDIOSTOP||s==452){stop_media();return;}
        if((k==SDLK_1||k==SDLK_KP_1||s==486)&&opening_end()){skip_opening();return;}
        if(k==SDLK_9||(m.error&&ok)){fallback();return;}
        if(k==SDLK_PAGEUP||s==480){sibling(1,false);return;}
        if(k==SDLK_PAGEDOWN||s==481){sibling(-1,false);return;}
        if(m.mode==PHOTO){if(k==SDLK_LEFT||k==SDLK_RIGHT||ok)sibling(k==SDLK_LEFT?-1:1,false);return;}
        if(ok||k==SDLK_AUDIOPLAY||k==SDLK_PAUSE||(s==450&&!m.playing)||(s==451&&m.playing))toggle();
        if(k==SDLK_LEFT||s==453||s==285)seek_by(-10000);
        if(k==SDLK_RIGHT||s==454||s==286)seek_by(10000);
        if(k==SDLK_UP)seek_by(60000);
        if(k==SDLK_DOWN)seek_by(-60000);
        if(k==SDLK_0)cycle_speed();
        if(k==SDLK_a||s==488)next_audio();
        if(k==SDLK_s||s==487)subtitles();
        return;
    }
    if(back){up();return;}
    if(k==SDLK_9){launch("{\"id\":\"com.deku.darkplayer\"}");return;}
    if(k>=SDLK_1&&k<=SDLK_4){tab(k-SDLK_1+1);return;}
    if(nav>=0){
        if(k==SDLK_LEFT||k==SDLK_RIGHT)nav=(nav+(k==SDLK_LEFT?5:1))%6;
        else if(k==SDLK_DOWN&&total)pick(selected);
        else if(ok)tab(nav);
        dirty=true;
    }else if(k==SDLK_LEFT)up();
    else if(k==SDLK_DOWN)pick(selected+1);
    else if(k==SDLK_UP){if(selected>0)pick(selected-1);else{nav=1+filter;dirty=true;}}
    else if(k==SDLK_PAGEUP||s==480)pick(selected-7);
    else if(k==SDLK_PAGEDOWN||s==481)pick(selected+7);
    else if(k==SDLK_RIGHT||ok)activate(selected);
}
static void event(SDL_Event *e){
    switch(e->type){
    case SDL_QUIT:case SDL_APP_TERMINATING:running=false;break;
    case SDL_WINDOWEVENT:
        if(e->window.event==SDL_WINDOWEVENT_CLOSE)running=false;
        else dirty=true;
        break;
    case SDL_RENDER_DEVICE_RESET:clear_labels();dirty=true;break;
    case SDL_KEYDOWN:{KeyLG k;memcpy(&k,e,sizeof k);keydown(k);break;}
    case SDL_MOUSEMOTION:pointer(e->motion.x,e->motion.y,false);break;
    case SDL_MOUSEBUTTONDOWN:if(e->button.button==SDL_BUTTON_LEFT)pointer(e->button.x,e->button.y,true);break;
    case SDL_MOUSEBUTTONUP:if(drag&&m.mode)seek_to(pointer_time(e->button.x));drag=false;break;
    case SDL_MOUSEWHEEL:if(!m.mode&&total)pick(selected-e->wheel.y);break;
    }
}
static bool play_file(const char *path){
    if(*path=='{')return play_movie(path);
    if(strncmp(path,"/tmp/usb/",9)||strstr(path,"/../"))return false;
    stop_media();restore_path(path);
    if(entry(selected)&&!kind(entry(selected),"dir")&&!strcmp(path,str(entry(selected),"path"))){
        activate(selected);return !m.error;
    }
    notify("Файл недоступний");return false;
}
static void pending(void){
    char s[4097];
    struct sockaddr_in peer;socklen_t size=sizeof peer;
    int n=recvfrom(relay,s,sizeof s,MSG_DONTWAIT,(struct sockaddr*)&peer,&size);
    if(n>0&&n<(int)sizeof s&&peer.sin_addr.s_addr==htonl(INADDR_LOOPBACK)){
        s[n]=0;
        bool ok=play_file(s);
        sendto(relay,ok?"1":"0",1,0,(struct sockaddr*)&peer,size);
    }
}
int main(int argc,char **argv){
    if(!access("data/diagnostics",F_OK))logfile=fopen("data/session.log","w");
    if(!platform()||!fonts_init()||!(http=curl_easy_init())){
        LOG("init failed %s",SDL_GetError());return 1;
    }
    relay=socket(AF_INET,SOCK_DGRAM|SOCK_NONBLOCK,0);
    struct sockaddr_in addr={.sin_family=AF_INET,.sin_port=htons(18891),.sin_addr.s_addr=htonl(INADDR_LOOPBACK)};
    if(relay>=0&&bind(relay,(struct sockaddr*)&addr,sizeof addr)){close(relay);relay=-1;}
    read_progress();refresh();
    LOG("library ready %d entries",total);
    if(argc>1){
        Json *j=json_tokener_parse(argv[1]);
        const char *path=str(j,"playFile");if(!*path)path=str(get(j,"params"),"playFile");
        if(*path)play_file(path);
        json_object_put(j);
    }
    time_t minute=-1;
    while(running){
        if(relay>=0)pending();
        for(int i=0;i<24&&g_main_context_iteration(ctx,0);i++){}
        Uint32 now=SDL_GetTicks();
        if(m.mode)tick_media(now);
        if(noticeEnd&&SDL_TICKS_PASSED(now,noticeEnd)){noticeEnd=0;dirty=true;}
        time_t t=time(NULL)/60;if(t!=minute){dirty=true;minute=t;}
        if(dirty){
            if(m.mode)draw_player();else draw_library();
            toast();SDL_RenderPresent(r);dirty=false;
        }
        SDL_Event e;
        if(SDL_WaitEventTimeout(&e,m.osd && (int)(m.osd-now)<=200?8:m.mode?32:160)){
            do{event(&e);}while(running&&SDL_PollEvent(&e));
        }
    }
    stop_media();
    if(relay>=0)close(relay);
    curl_easy_cleanup(http);clear_labels();
    for(int i=0;i<4;i++)TTF_CloseFont(fonts[i]);
    TTF_Quit();free(indices);json_object_put(folder);json_object_put(drives);json_object_put(progress);
    shutdown_platform();return 0;
}
