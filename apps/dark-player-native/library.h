#pragma once
#include "platform.h"
#ifndef API
#define API "http://127.0.0.1:18888"
#endif
typedef struct { char *data; size_t size,limit; } Buffer;
extern void *curl_easy_init(void);
extern int curl_easy_setopt(void *,int,...);
extern int curl_easy_perform(void*);
extern void curl_easy_cleanup(void*);
extern char *curl_easy_escape(void*,const char*,int);
extern void curl_free(void*);
static void *http;
static size_t receive(char *s,size_t n,size_t count,void *ptr){
    Buffer *b=ptr;size_t bytes=n*count;
    if(bytes>b->limit-b->size)return 0;
    char *p=realloc(b->data,b->size+bytes+1);
    if(!p)return 0;
    b->data=p;memcpy(p+b->size,s,bytes);b->size+=bytes;p[b->size]=0;return bytes;
}
static char *url_for(const char *route,const char *path){
    char *encoded=path?curl_easy_escape(http,path,0):NULL;
    if(path&&!encoded)return NULL;
    char *url=NULL;
    if(asprintf(&url,"%s%s%s%s",API,route,path?"?path=":"",encoded?encoded:"")<0)url=NULL;
    curl_free(encoded);return url;
}
static Buffer download(const char *route,const char *path,int limit){
    Buffer b={NULL,0,limit};
    char *url=url_for(route,path);
    if(!url)return b;
    curl_easy_setopt(http,10002,url); // CURLOPT_URL
    curl_easy_setopt(http,20011,receive);
    curl_easy_setopt(http,10001,&b);
    curl_easy_setopt(http,45,1L); // fail on HTTP errors
    curl_easy_setopt(http,156,!strcmp(route,"/api/advance")?18000L:limit>8000000?7000L:3500L);
    curl_easy_setopt(http,157,500L);
    int rc=curl_easy_perform(http);
    if(rc){LOG("http %s failed %d",route,rc);free(b.data);b.data=NULL;b.size=0;}
    free(url);return b;
}
static Json *fetch(const char *route,const char *path){
    Buffer b=download(route,path,8000000);
    Json *j=b.data?json_tokener_parse(b.data):NULL;free(b.data);return j;
}
static Json *drives,*folder,*progress;
static int *indices;
static int drive,filter,selected,top,total,nav=-1;
static int parents[128],depth;
static const char *types[]={"all","video","audio","image"};
static const char *labels[]={"Усі","Відео","Музика","Фото"};
static bool dirty=true,running=true;
static char notice[240];
static Uint32 noticeEnd;
static void notify(const char *msg){
    snprintf(notice,sizeof notice,"%s",msg);
    noticeEnd=SDL_GetTicks()+2400;dirty=true;
}
static Json *volumes(void){return get(drives,"drives");}
static Json *volume(void){return at(volumes(),drive);}
static Json *entry(int i){return i>=0 && i<total ? at(get(folder,"items"),indices[i]):NULL;}
static bool kind(Json *j,const char *k){return !strcmp(str(j,"kind"),k);}
static void pick(int i){
    selected=SDL_max(0,SDL_min(i,total-1));
    top=SDL_max(0,SDL_min(top,total-7));
    if(selected<top)top=selected;
    if(selected>=top+7)top=selected-6;
    nav=-1;dirty=true;
}
static void apply(int restore){
    free(indices);indices=NULL;total=0;top=0;
    Json *items=get(folder,"items");
    if(len(items)){
        indices=calloc(len(items),sizeof *indices);
        if(!indices){notify("Недостатньо пам’яті");return;}
        for(int i=0;i<len(items);i++){
            Json *j=at(items,i);
            if(!filter||kind(j,"dir")||kind(j,types[filter]))indices[total++]=i;
        }
    }
    pick(restore);
    if(!total)nav=1+filter;
}
static bool open_dir(const char *path,int restore){
    Json *j=fetch("/api/list",path);
    if(!get(j,"items")){
        json_object_put(j);notify("Папка недоступна · онови USB");return false;
    }
    json_object_put(folder);folder=j;apply(restore);return true;
}
static void refresh(void){
    Json *j=fetch("/api/drives",NULL);
    if(!get(j,"drives")){notify("Сервер недоступний · повтори запит");json_object_put(j);nav=0;return;}
    json_object_put(drives);drives=j;drive=0;depth=0;
    json_object_put(folder);folder=NULL;apply(0);
    for(int i=1;i<len(volumes());i++)if(num(at(volumes(),i),"count")>num(volume(),"count"))drive=i;
    if(volume())open_dir(str(volume(),"path"),0);else nav=0;
}
static bool launched(LSHandle *handle,LSMessage *msg,void *unused){
    (void)handle;(void)unused;
    Json *j=json_tokener_parse(LSMessageGetPayload(msg));
    if(json_object_get_boolean(get(j,"returnValue"))){if(!unused)running=false;}
    else notify("Не вдалося відкрити додаток");
    json_object_put(j);return true;
}
static void launch(const char *body){
    if(!LSCallOneReply(bus,"luna://com.webos.applicationManager/launch",body,launched,strstr(body,"darkoverlay")?(void*)body:NULL,NULL,NULL))
        notify("Не вдалося відкрити додаток");
}
static void up(void){
    const char *root=str(volume(),"path"),*dir=str(folder,"path");
    if(*dir && *root && strcmp(dir,root)){
        if(open_dir(str(folder,"parent"),depth?parents[depth-1]:0) && depth)depth--;
    }else launch("{\"id\":\"com.deku.darklauncher.native\"}");
}
static void restore_path(const char *file){
    for(int i=0;i<len(volumes());i++){
        const char *root=str(at(volumes(),i),"path");
        size_t n=strlen(root);
        if(!n||strncmp(root,file,n)||file[n]!='/')continue;
        char *dir=strdup(file);
        if(!dir)return;
        *strrchr(dir,'/')=0;filter=0;
        if(open_dir(dir,0)){
            drive=i;depth=0;
            for(int k=0;k<total;k++)if(!strcmp(str(entry(k),"path"),file)){pick(k);break;}
        }
        free(dir);return;
    }
}
static void read_progress(void){
    FILE *f=fopen("data/resume.json","rb");
    if(f){
        fseek(f,0,SEEK_END);long n=ftell(f);rewind(f);
        if(n>0 && n<4000000){
            char *s=calloc(n+1,1);
            if(s && fread(s,1,n,f)==(size_t)n)progress=json_tokener_parse(s);
            free(s);
        }
        fclose(f);
    }
    if(!progress||json_object_get_type(progress)!=4){json_object_put(progress);progress=json_object_new_object();}
}
static void store_progress(const char *path,int pos,int duration){
    if(!*path||duration<30000)return;
    if(pos<5000||pos>duration*0.95)json_object_object_del(progress,path);
    else {
        Json *v=json_object_new_object();
        json_object_object_add(v,"t",json_object_new_int64(pos/1000));
        json_object_object_add(v,"d",json_object_new_int64(duration/1000));
        json_object_object_add(v,"updated",json_object_new_int64(time(NULL)));
        json_object_object_add(progress,path,v);
    }
    FILE *f=fopen("data/resume.tmp","wb");
    if(!f){notify("Не вдалося зберегти позицію");return;}
    int ok=fputs(json_object_to_json_string_ext(progress,0),f)>=0;
    if(fclose(f)||!ok||rename("data/resume.tmp","data/resume.json"))notify("Помилка збереження");
}
