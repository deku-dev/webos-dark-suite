#include <SDL.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>
#include "sprites.h"

#define APP_ID "com.deku.darklauncher.native"
#define BG 0x09090c
#define LIGHT 0xf4f4f8
#define MUTED 0xa0a0b0
#define COUNT 15
#define RGB(c) ((c)>>16)&255, ((c)>>8)&255, (c)&255
#define LANG_STRIDE (S_L1_NAME_0 - S_L0_NAME_0)
#define LS(base) ((base) + lang * LANG_STRIDE)
#define S_READY  LS(S_L0_READY)
#define S_START  LS(S_L0_START)
#define S_FAILED LS(S_L0_FAILED)

extern int uncompress(unsigned char *,unsigned long *,const unsigned char *,unsigned long);
static SDL_Renderer *renderer;
static SDL_Texture *atlas;
static int lang = 0; // 0=uk, 1=ru, 2=en
static int focus, status_kind = 0; // 0=ready, 1=start, 2=failed
static Uint32 status_until;
static bool dirty=true, running=true;
static FILE *logfile;
#define LOG(...) do { if(logfile){fprintf(logfile,__VA_ARGS__);fputc('\n',logfile);fflush(logfile);} }while(0)

static void fetch_lang(void){
    int fd=socket(AF_INET,SOCK_STREAM,0);
    if(fd<0)return;
    struct timeval tv={0,400000};
    setsockopt(fd,SOL_SOCKET,SO_RCVTIMEO,&tv,sizeof tv);
    setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,&tv,sizeof tv);
    struct sockaddr_in a={.sin_family=AF_INET,.sin_port=htons(18888),.sin_addr={htonl(INADDR_LOOPBACK)}};
    if(connect(fd,(struct sockaddr*)&a,sizeof a)==0){
        const char *req="GET /api/lang HTTP/1.1\r\nHost: 127.0.0.1:18888\r\nConnection: close\r\n\r\n";
        if(send(fd,req,strlen(req),0)>0){
            char buf[512]; size_t tot=0; ssize_t n;
            while(tot+1<sizeof buf && (n=recv(fd,buf+tot,sizeof buf-1-tot,0))>0) tot+=(size_t)n;
            if(tot>0){
                buf[tot]=0;
                int next=strstr(buf,"\"ru\"")?1:strstr(buf,"\"en\"")?2:0;
                if(next!=lang){lang=next;dirty=true;}
            }
        }
    }
    close(fd);
}

static bool load_atlas(void){
    unsigned long length=ATLAS_W*ATLAS_H;
    unsigned char *alpha=malloc(length);
    if(!alpha || uncompress(alpha,&length,compressed,sizeof compressed) || length!=ATLAS_W*ATLAS_H){
        free(alpha); return false;
    }
    SDL_Surface *s=SDL_CreateRGBSurfaceWithFormat(0,ATLAS_W,ATLAS_H,32,SDL_PIXELFORMAT_ARGB8888);
    if(!s){free(alpha);return false;}
    for(int y=0;y<ATLAS_H;y++){
        Uint32 *row=(Uint32*)((char*)s->pixels+y*s->pitch);
        for(int x=0;x<ATLAS_W;x++) row[x]=0xffffffu|((Uint32)alpha[y*ATLAS_W+x]<<24);
    }
    free(alpha);
    atlas=SDL_CreateTextureFromSurface(renderer,s);
    SDL_FreeSurface(s);
    return atlas && SDL_SetTextureBlendMode(atlas,SDL_BLENDMODE_BLEND)==0;
}

static void shape(int s,int x,int y,int color){
    SDL_Rect dest={x,y-rects[s].h/2,rects[s].w,rects[s].h};
    SDL_SetTextureColorMod(atlas,RGB(color));
    SDL_RenderCopy(renderer,atlas,&rects[s],&dest);
}
static void center(int s,int x,int y,int color){shape(s,x-rects[s].w/2,y,color);}
static void line(int x,int y,int w,int h,int color){
    SDL_SetRenderDrawColor(renderer,RGB(color),255);
    SDL_RenderFillRect(renderer,&(SDL_Rect){x,y,w,h});
}
// Nine-slice the tiny corner masks so no tile-sized textures are needed.
static void box(int x,int y,int w,int h,int r,int color){
    const SDL_Rect mask=rects[r==20?S_BOX_20:r==14?S_BOX_14:S_BOX_8];
    int a[]={0,r,r+2,2*r+2}, b[]={0,r,w-r,w}, c[]={0,r,h-r,h};
    SDL_SetTextureColorMod(atlas,RGB(color));
    for(int j=0;j<3;j++)for(int i=0;i<3;i++){
        SDL_Rect src={mask.x+a[i],mask.y+a[j],a[i+1]-a[i],a[j+1]-a[j]};
        SDL_Rect dst={x+b[i],y+c[j],b[i+1]-b[i],c[j+1]-c[j]};
        SDL_RenderCopy(renderer,atlas,&src,&dst);
    }
}
// Three large media cards, four tools, four inputs and four services.
static SDL_Rect bounds(int i){
    if(i<3)return (SDL_Rect){96+584*i,224,560,304};
    int row=(i-3)/4,col=(i-3)%4;
    const int y[]={554,716,824},height[]={130,88,80};
    return (SDL_Rect){96+438*col,y[row],414,height[row]};
}
static void tile(int i){
    bool on=i==focus, hero=i<3;
    SDL_Rect b=bounds(i);
    int x=b.x,y=b.y,w=b.w,h=b.h,r=hero?20:14;
    int icon=S_ICON_0+i;
    int name=LS(hero?(S_L0_NAME_0+i*2):(S_L0_NAME_3+(i-3)));
    int desc=hero?(name+1):0;
    int ink=on?0x101016:LIGHT;
    static const int colors[]={0xff7178,0xb7a1ff,0x79cfc6};
    static const int panels[]={0x21171b,0x211c32,0x132324};
    box(x,y,w,h,r,on?LIGHT:0x2b2b34);
    if(!on)box(x+2,y+2,w-4,h-4,r,hero?panels[i]:i<7?0x181820:0x111116);
    if(hero){
        center(icon,x+74,y+74,on?ink:colors[i]);
        shape(name,x+42,y+202,ink);
        shape(desc,x+42,y+254,on?0x50505e:0xbcbcca);
    }else{
        center(icon,x+45,y+h/2,on?ink:0xaaaab9);
        shape(name,x+84,y+h/2,on||i<7?ink:0xc4c4d0);
    }
    for(int n=0;n<10;n++)if(shortcuts[n]==i){
        int cx=x+w-(hero?57:42),cy=y+(hero?56:h/2);
        box(cx-19,cy-19,38,38,8,on?0x16161e:0x2a2a35);
        center(S_KEY_0+n,cx,cy,on?LIGHT:0xcacadb);
    }
}
static void keycap(int x,int w,int s,int name){
    box(x,973,w,36,8,0x212129);
    center(s,x+w/2,991,0xdadada);
    shape(name,x+w+13,991,MUTED);
}
static void render(struct tm *now){
    SDL_SetRenderDrawColor(renderer,RGB(BG),255);
    SDL_RenderClear(renderer);
    box(96,92,18,18,8,LIGHT);
    shape(S_BRAND,134,101,LIGHT);
    int end=134+rects[S_BRAND].w+26;
    line(end,88,1,26,0x40404a);
    shape(S_MODEL,end+26,101,0x898997);
    int digits[]={now->tm_hour/10,now->tm_hour%10,10,now->tm_min/10,now->tm_min%10};
    int x=1824;
    for(int i=4;i>=0;i--){
        int w=i==2?18:42;
        center(S_CLOCK_0+digits[i],x-w/2,101,LIGHT); x-=w;
    }
    int date[]={LS(S_L0_MONTH_0)+now->tm_mon,S_DAY_0+now->tm_mday-1,LS(S_L0_WEEK_0)+now->tm_wday};
    x=1824;
    for(int i=0;i<3;i++){
        x-=rects[date[i]].w;
        shape(date[i],x,164,MUTED);x-=8;
    }
    for(int i=0;i<COUNT;i++) tile(i);
    line(96,946,1728,2,0x22222a);
    keycap(96,90,S_ARROWS,LS(S_L0_NAV));
    keycap(332,56,S_OK,LS(S_L0_OPEN));
    keycap(540,60,S_NUM,LS(S_L0_SHORTCUT));
    int st_sp = status_kind==1 ? S_START : status_kind==2 ? S_FAILED : S_READY;
    shape(st_sp,1824-rects[st_sp].w,991,status_kind==2?0xff9999:MUTED);
    SDL_RenderPresent(renderer);
    dirty=false;
}

#include "launch.h"

static int move_focus(int idx,SDL_Keycode key){
    int start=idx<3?0:idx-(idx-3)%4;
    int col=idx-start,n=start==0?3:4;
    const int to_three[]={0,1,1,2},to_four[]={0,1,3};
    switch(key){
    case SDLK_LEFT:return start+(col+n-1)%n;
    case SDLK_RIGHT:return start+(col+1)%n;
    case SDLK_UP:return start==0?11+to_four[col]:start==3?to_three[col]:idx-4;
    case SDLK_DOWN:return start==0?3+to_four[col]:start==11?to_three[col]:idx+4;
    default:return idx;
    }
}
static int hit(int x,int y){
    for(int i=0;i<COUNT;i++){
        SDL_Rect b=bounds(i);
        if(SDL_PointInRect((&(SDL_Point){x,y}),&b)) return i;
    }
    return -1;
}
static void select_tile(int i){
    if(i>=0 && i<COUNT && i!=focus){focus=i;dirty=true;}
}
// LG's SDL 2.0.14 adds the input device ID before the keyboard state.
// Mouse and window events retain their standard layout.
typedef struct {
    Uint32 type, timestamp, window, device;
    Uint8 state, repeat, padding[2];
    SDL_Keysym keysym;
} LGKeyboardEvent;
static void event(SDL_Event *e){
    switch(e->type){
    case SDL_QUIT: case SDL_APP_TERMINATING: running=false;break;
    case SDL_APP_DIDENTERFOREGROUND:fetch_lang();dirty=true;break;
    case SDL_WINDOWEVENT:
        if(e->window.event==SDL_WINDOWEVENT_CLOSE)running=false;
        if(e->window.event==SDL_WINDOWEVENT_EXPOSED || e->window.event==SDL_WINDOWEVENT_FOCUS_GAINED ||
           e->window.event==SDL_WINDOWEVENT_SHOWN || e->window.event==SDL_WINDOWEVENT_RESTORED)dirty=true;
        break;
    case SDL_RENDER_DEVICE_RESET:
        SDL_DestroyTexture(atlas); running=load_atlas(); dirty=true; break;
    case SDL_MOUSEMOTION:select_tile(hit(e->motion.x,e->motion.y));break;
    case SDL_MOUSEBUTTONDOWN:
        if(e->button.button==SDL_BUTTON_LEFT){
            int i=hit(e->button.x,e->button.y);
            if(i>=0){select_tile(i);launch(i);}
        }
        break;
    case SDL_KEYDOWN:{
        LGKeyboardEvent key;
        memcpy(&key,e,sizeof key);
        SDL_Keycode k=key.keysym.sym;
        select_tile(move_focus(focus,k));
        if(key.repeat)break;
        if(k==SDLK_KP_0)k=SDLK_0;
        if(k>=SDLK_KP_1&&k<=SDLK_KP_9)k=SDLK_1+(k-SDLK_KP_1);
        if(k>=SDLK_0&&k<=SDLK_9){select_tile(shortcuts[k-SDLK_0]);launch(focus);}
        if(k==SDLK_RETURN || k==SDLK_KP_ENTER || k==SDLK_SELECT || k==SDLK_SPACE)launch(focus);
        break;
    }}
}

int main(int argc,char **argv){
    (void)argc;(void)argv;
    Uint32 start=SDL_GetTicks();
    if(access("data/diagnostics",F_OK)==0)logfile=fopen("data/startup.log","w");
    LOG("start");
    SDL_SetHint("SDL_WEBOS_ACCESS_POLICY_KEYS_BACK","1");
    SDL_SetHint("SDL_HINT_WEBOS_REGISTER_APP","1");
    SDL_SetHint(SDL_HINT_RENDER_DRIVER,"opengles2");
    SDL_SetHint(SDL_HINT_MOUSE_FOCUS_CLICKTHROUGH,"1");
    if(SDL_Init(SDL_INIT_VIDEO))goto fail;
    SDL_Window *win=SDL_CreateWindow(APP_ID,0,0,1920,1080,SDL_WINDOW_FULLSCREEN|SDL_WINDOW_SHOWN);
    if(!win)goto fail;
    renderer=SDL_CreateRenderer(win,-1,SDL_RENDERER_ACCELERATED|SDL_RENDERER_PRESENTVSYNC);
    if(!renderer)renderer=SDL_CreateRenderer(win,-1,0);
    if(!renderer || SDL_RenderSetLogicalSize(renderer,1920,1080) || !load_atlas())goto fail;
    SDL_RendererInfo ri;
    SDL_GetRendererInfo(renderer,&ri);
    int width,height;
    SDL_GetRendererOutputSize(renderer,&width,&height);
    LOG("%s %dx%d",ri.name,width,height);
    SDL_ShowCursor(SDL_ENABLE);
    fetch_lang();
    time_t minute=-1;
    while(running){
        time_t t=time(NULL);
        if(t/60!=minute){minute=t/60;fetch_lang();dirty=true;}
        Uint32 ticks=SDL_GetTicks();
        poll_launch(ticks);
        if(status_until && SDL_TICKS_PASSED(ticks,status_until)){
            status_kind=0;status_until=0;dirty=true;
        }
        if(dirty){
            struct tm now;
            localtime_r(&t,&now);render(&now);
            if(start!=UINT32_MAX){LOG("present %u ms",SDL_GetTicks()-start);start=UINT32_MAX;}
        }
        SDL_Event e;
        if(SDL_WaitEventTimeout(&e,status_kind==1?16:1000)){
            do{event(&e);}while(running && SDL_PollEvent(&e));
        }
    }
    end_launch();
    SDL_DestroyTexture(atlas);
    SDL_DestroyRenderer(renderer); SDL_DestroyWindow(win); SDL_Quit();
    if(logfile)fclose(logfile);
    return 0;
fail:
    LOG("failed %s",SDL_GetError());
    SDL_Quit();return 1;
}
