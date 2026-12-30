#include "platform.h"
static char id[160];
static unsigned token;
static bool cb(LSHandle*,LSMessage*,void*);
static void control(const char *name,const char *fields){
    char uri[150],params[500];
    snprintf(uri,sizeof uri,"luna://com.webos.media/%s",name);
    snprintf(params,sizeof params,"{\"mediaId\":\"%s\"%s}",id,fields);
    LOG("cmd %s %d",name,LSCallOneReply(bus,uri,params,cb,NULL,NULL,NULL));
}
static bool cb(LSHandle*h,LSMessage*m,void*x){
    (void)h;(void)x;
    const char *data=LSMessageGetPayload(m);LOG("reply %.3000s",data);
    Json *j=json_tokener_parse(data);
    if(!id[0] && *str(j,"mediaId")){
        snprintf(id,sizeof id,"%s",str(j,"mediaId"));
        char params[300];snprintf(params,sizeof params,"{\"mediaId\":\"%s\",\"subscribe\":true}",id);
        LSCall(bus,"luna://com.webos.media/subscribe",params,cb,NULL,&token,NULL);
        control("notifyForeground","");
        control("play","");
    }
    json_object_put(j);return true;
}
int main(int argc,char **argv){
    logfile=fopen("data/probe.log","w");
    if(!logfile)return 1;
    LOG("arg %d %s",argc,argc>1?argv[1]:"");
    if(!platform()){LOG("init failed %s",SDL_GetError());return 2;}
    for(int n=0;n<25;n++){SDL_PumpEvents();g_main_context_iteration(ctx,0);SDL_Delay(10);}
    plane=SDL_webOSCreateExportedWindow(0);
    for(int n=0;plane && !*plane && n<50;n++){SDL_PumpEvents();SDL_Delay(10);}
    if(!plane || !*plane){LOG("no plane");return 3;}
    SDL_Rect src={0,0,640,360},dst={0,0,1920,1080};
    LOG("plane %s rv %d",plane,SDL_webOSSetExportedWindow(plane,&src,&dst));
    SDL_SetRenderDrawColor(r,0,0,0,0);SDL_RenderClear(r);SDL_RenderPresent(r);
    char params[800];
    snprintf(params,sizeof params,"{\"uri\":\"http://127.0.0.1:18889/sample.mkv\",\"type\":\"media\",\"payload\":{\"option\":{\"appId\":\"" ID "\",\"windowId\":\"%s\"}}}",plane);
    bool test=access("data/with-video",F_OK)==0;
    if(test && *plane)LOG("load %d",LSCallOneReply(bus,"luna://com.webos.media/load",params,cb,NULL,NULL,NULL));
    for(int n=0;n<(test?350:175);n++){
        SDL_Event e;
        while(SDL_PollEvent(&e)){
            if(n<8)LOG("ev %x",e.type);
            if(e.type==SDL_QUIT){n=350;break;}
            if(e.type==SDL_KEYDOWN){KeyLG k;memcpy(&k,&e,sizeof k);LOG("key %d scan %d",k.keysym.sym,k.keysym.scancode);}
        }
        for(int i=0;i<12 && g_main_context_iteration(ctx,0);i++){}
        if(*id)switch(n){
            case 90:control("pause","");break;
            case 118:control("play","");break;
            case 145:control("seek",",\"position\":18000");break;
            case 205:control("selectTrack",",\"type\":\"audio\",\"index\":1");break;
            case 260:control("setPlayRate",",\"playRate\":1.25,\"audioOutput\":true");break;
        }
        SDL_Delay(20);
    }
    if(*id)control("unload","");
    SDL_Delay(70);
    if(token)LSCallCancel(bus,token,NULL);
    shutdown_platform();return 0;
}
