// Public LS2 calls, pumped only while a launch is pending. No privileged service.
#include <sys/socket.h>
#include <string.h>
#include <arpa/inet.h>
#include <fcntl.h>
#include <errno.h>
#include <poll.h>

typedef struct LSHandle LSHandle;
typedef struct LSMessage LSMessage;
typedef struct GMainContext GMainContext;
typedef struct json_object json_object;
extern bool LSRegister(const char*,LSHandle**,void*);
extern bool LSUnregister(LSHandle*,void*);
extern bool LSGmainContextAttach(LSHandle*,GMainContext*,void*);
extern const char *LSMessageGetPayload(LSMessage*);
extern bool LSCallOneReply(LSHandle*,const char*,const char*,bool(*)(LSHandle*,LSMessage*,void*),void*,unsigned*,void*);
extern GMainContext *g_main_context_new(void);
extern int g_main_context_iteration(GMainContext*,int);
extern void g_main_context_unref(GMainContext*);
extern json_object *json_tokener_parse(const char*);
extern json_object *json_object_object_get(const json_object*,const char*);
extern int json_object_get_boolean(const json_object*);
extern int json_object_put(json_object*);

static LSHandle *bus;
static GMainContext *context;
static int reply, target, client=-1;
static Uint32 deadline;
static char payload[150], response[2048];
static size_t used;
static bool sent;

static bool accepted(const char *text,bool remote){
    json_object *obj=json_tokener_parse(text);
    if(!obj)return false;
    json_object *r=remote?json_object_object_get(obj,"r"):obj;
    bool ok=r && json_object_get_boolean(json_object_object_get(r,"returnValue"));
    json_object_put(obj);
    return ok;
}
static bool launched(LSHandle *handle,LSMessage *message,void *unused){
    (void)handle;(void)unused;
    const char *text=LSMessageGetPayload(message);
    reply=text && accepted(text,false)?1:-1;
    LOG("luna %s %d",ids[target],reply);
    return true;
}
static void end_launch(void){
    if(client!=-1){close(client);client=-1;}
    if(bus){LSUnregister(bus,NULL);bus=NULL;}
    if(context){g_main_context_unref(context);context=NULL;}
}
static void finish(bool ok){
    end_launch();
    status=ok?S_READY:S_FAILED;
    status_until=SDL_GetTicks()+2300;
    dirty=true;
    LOG("launch %s %s",ids[target],ok?"ok":"failed");
}
// Only fall back on a definite LS2 refusal. Never replay an ambiguous timeout.
static void fallback(void){
    end_launch();
    client=socket(AF_INET,SOCK_STREAM|SOCK_NONBLOCK,0);
    struct sockaddr_in addr={.sin_family=AF_INET,.sin_port=htons(8888),.sin_addr.s_addr=htonl(INADDR_LOOPBACK)};
    if(client<0 || (connect(client,(struct sockaddr*)&addr,sizeof addr)<0 && errno!=EINPROGRESS)){
        finish(false);return;
    }
    used=0;sent=false;deadline=SDL_GetTicks()+4000;
}
static void launch(int i){
    if(status==S_START)return;
    target=i;
    status=S_START; dirty=true;status_until=0;
    reply=0;deadline=SDL_GetTicks()+3500;
    snprintf(payload,sizeof payload,"{\"id\":\"%s\"}",ids[i]);
    context=g_main_context_new();
    if(!context || !LSRegister(NULL,&bus,NULL) || !LSGmainContextAttach(bus,context,NULL) ||
       !LSCallOneReply(bus,"luna://com.webos.applicationManager/launch",payload,launched,NULL,NULL,NULL))
        fallback();
}
static void poll_launch(Uint32 now){
    if(status!=S_START)return;
    if(SDL_TICKS_PASSED(now,deadline)){finish(false);return;}
    if(client<0){
        while(!reply && g_main_context_iteration(context,0)){}
        if(reply>0)finish(true);
        else if(reply<0){
            if(!strcmp(ids[target],"com.deku.darkplayer.native"))
                snprintf(payload,sizeof payload,"{\"id\":\"com.deku.darkplayer\"}");
            fallback();
        }
        return;
    }
    if(!sent){
        struct pollfd p={client,POLLOUT,0};
        if(poll(&p,1,0)<=0)return;
        char req[512];
        int n=snprintf(req,sizeof req,"POST /r/launch HTTP/1.0\r\nHost: 127.0.0.1:8888\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: %u\r\n\r\n%s",(unsigned)strlen(payload),payload);
        if(send(client,req,n,MSG_NOSIGNAL)!=n){finish(false);return;}
        sent=true;
    }
    int count=recv(client,response+used,sizeof response-used-1,0);
    if(count<0 && (errno==EAGAIN || errno==EINTR))return;
    if(count>0){used+=count;return;}
    response[used]=0;
    char *body=strstr(response,"\r\n\r\n");
    finish(!count && body && accepted(body+4,true));
}
