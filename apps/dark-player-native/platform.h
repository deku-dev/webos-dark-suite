#pragma once
#include <SDL.h>
#include <stdio.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <math.h>
#include <time.h>
#include <pthread.h>
#include <stdatomic.h>
#ifndef ID
#define ID "com.deku.darkplayer.native"
#endif
#define SDL_clamp(x,a,b) SDL_max((a),SDL_min((x),(b)))
typedef struct LSHandle LSHandle;
typedef struct LSMessage LSMessage;
typedef struct GMainContext GMainContext;
typedef struct json_object Json;
typedef bool (*Callback)(LSHandle*,LSMessage*,void*);
extern bool LSRegister(const char*,LSHandle**,void*);
extern SDL_bool SDL_webOSSetLSHandle(LSHandle*);
extern const char *LSHandleGetName(LSHandle*);
extern bool LSUnregister(LSHandle*,void*);
extern bool LSGmainContextAttach(LSHandle*,GMainContext*,void*);
extern const char *LSMessageGetPayload(LSMessage*);
extern bool LSCallOneReply(LSHandle*,const char*,const char*,Callback,void*,unsigned*,void*);
extern bool LSCall(LSHandle*,const char*,const char*,Callback,void*,unsigned*,void*);
extern bool LSCallCancel(LSHandle*,unsigned,void*);
extern GMainContext *g_main_context_new(void);
extern int g_main_context_iteration(GMainContext*,int);
extern void g_main_context_unref(GMainContext*);
extern Json *json_tokener_parse(const char*);
extern Json *json_object_object_get(const Json*,const char*);
extern Json *json_object_array_get_idx(const Json*,size_t);
extern size_t json_object_array_length(const Json*);
extern int json_object_get_type(const Json*);
extern int json_object_get_boolean(const Json*);
extern long long json_object_get_int64(const Json*);
extern const char *json_object_get_string(Json*);
extern int json_object_put(Json*);
extern const char *json_object_to_json_string_ext(Json*,int);
extern Json *json_object_new_string(const char*);
extern Json *json_object_new_object(void);
extern Json *json_object_new_int64(long long);
extern int json_object_object_add(Json*,const char*,Json*);
extern void json_object_object_del(Json*,const char*);
extern const char *SDL_webOSCreateExportedWindow(int);
extern SDL_bool SDL_webOSSetExportedWindow(const char*,SDL_Rect*,SDL_Rect*);
extern void SDL_webOSDestroyExportedWindow(const char*);
static inline Json *get(Json *o,const char *k){return o&&json_object_get_type(o)==4?json_object_object_get(o,k):NULL;}
static inline int len(Json *j){return j&&json_object_get_type(j)==5?(int)json_object_array_length(j):0;}
static inline Json *at(Json *j,int i){return i>=0&&i<len(j)?json_object_array_get_idx(j,i):NULL;}
static inline long long num(Json *o,const char *k){return json_object_get_int64(get(o,k));}
static inline const char *str(Json *o,const char *k){const char *s=json_object_get_string(get(o,k));return s?s:"";}
typedef struct {Uint32 type,ts,win,device;Uint8 state,repeat,pad[2];SDL_Keysym keysym;} KeyLG;
static FILE *logfile;
#define LOG(...) do { if(logfile){fprintf(logfile,"%u ",SDL_GetTicks());fprintf(logfile,__VA_ARGS__);fputc('\n',logfile);fflush(logfile);} }while(0)
static LSHandle *bus;
static GMainContext *ctx;
static const char *plane;
static SDL_Renderer *r;
static SDL_Window *win;
static atomic_bool pumping;
static void *pump_init(void *unused){
    (void)unused;
    while(pumping){g_main_context_iteration(ctx,0);usleep(1000);}
    return NULL;
}
static bool platform(void){
    ctx=g_main_context_new();
    if(!ctx || !LSRegister(ID,&bus,NULL) || !LSGmainContextAttach(bus,ctx,NULL))return false;
    if(!LSHandleGetName(bus) || strcmp(LSHandleGetName(bus),ID))return false;
    LOG("registered %s",LSHandleGetName(bus));
    pthread_t worker;
    pumping=true;
    if(pthread_create(&worker,NULL,pump_init,NULL))return false;
    SDL_webOSSetLSHandle(bus);
    SDL_SetHint("SDL_WEBOS_ACCESS_POLICY_KEYS_BACK","true");
    SDL_SetHint("SDL_VIDEO_EGL_ALLOW_TRANSPARENCY","1");
    SDL_SetHint("SDL_HINT_WEBOS_REGISTER_APP","1");
    SDL_SetHint(SDL_HINT_RENDER_DRIVER,"opengles2");
    SDL_SetHint(SDL_HINT_MOUSE_FOCUS_CLICKTHROUGH,"1");
    if(SDL_Init(SDL_INIT_VIDEO))return false;
    SDL_GL_SetAttribute(SDL_GL_ALPHA_SIZE,8);
    win=SDL_CreateWindow(ID,0,0,1920,1080,SDL_WINDOW_FULLSCREEN|SDL_WINDOW_SHOWN);
    if(!win)return false;
    r=SDL_CreateRenderer(win,-1,SDL_RENDERER_ACCELERATED|SDL_RENDERER_PRESENTVSYNC);
    if(!r)return false;
    SDL_RenderSetLogicalSize(r,1920,1080);
    SDL_ShowCursor(SDL_ENABLE);
    SDL_SetRenderDrawColor(r,9,9,11,255);SDL_RenderClear(r);SDL_RenderPresent(r);
    pumping=false;pthread_join(worker,NULL);
    LOG("renderer ready");
    return true;
}
static void shutdown_platform(void){
    if(plane)SDL_webOSDestroyExportedWindow(plane);
    SDL_DestroyRenderer(r);SDL_DestroyWindow(win);SDL_Quit();
    if(bus)LSUnregister(bus,NULL);
    if(ctx)g_main_context_unref(ctx);
    if(logfile)fclose(logfile);
}
