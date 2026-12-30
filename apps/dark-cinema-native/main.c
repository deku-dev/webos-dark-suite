#define _GNU_SOURCE
#define ID "com.deku.darkcinema.native"
#define CINEMA_NATIVE
#include "../dark-player-native/platform.h"
#include "../dark-player-native/ui.h"
#include <sys/stat.h>
#include <ctype.h>
#define BASE "https://anilibria.top"
#define API "http://127.0.0.1:18888/api/cinema"
#define COUNT 10
#define EVENT_RESULT (SDL_USEREVENT+31)
#define COPY(a,b) snprintf(a,sizeof(a),"%s",b)
extern void *curl_easy_init(void);
extern void curl_easy_cleanup(void*);
extern int curl_easy_setopt(void*,int,...);
extern int curl_easy_perform(void*);
extern char *curl_easy_escape(void*,const char*,int);
extern void curl_free(void*);
extern void *curl_slist_append(void*,const char*);
extern void curl_slist_free_all(void*);
extern int curl_global_init(long);
extern int json_object_array_add(Json*,Json*);
extern Json *json_object_new_array(void);
extern Json *json_object_get(Json*);
static void put(Json *o,const char *key,const char *value){json_object_object_add(o,key,json_object_new_string(value));}
static void number(Json *o,const char *key,int value){json_object_object_add(o,key,json_object_new_int64(value));}
static Json *file_json(const char *name){
    FILE *f=fopen(name,"rb");if(!f)return NULL;
    char *buf=calloc(1,524289);Json *j=NULL;
    if(buf){fread(buf,1,524288,f);j=json_tokener_parse(buf);free(buf);}
    fclose(f);return j;
}
static void persist(const char *name,Json *j){
    FILE *f=fopen("data/list.tmp","wb");if(!f)return;
    int ok=fputs(json_object_to_json_string_ext(j,0),f)>=0;
    if(!fclose(f)&&ok)rename("data/list.tmp",name);
}
// Two bounded queues. HTTP stays off the rendering thread.
enum {LIST,POSTER,DETAIL,PLAY,POSITIONS};
typedef struct {int type,index,generation;char url[2304],body[4096];char *data;size_t size;} Job;
static Job jobs[18];static int queued;
static atomic_int generation;
static pthread_mutex_t lock=PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t condition=PTHREAD_COND_INITIALIZER;
static bool running=true,dirty=true,loading,detail,playing,keyboard;
static void reset_jobs(void){
    pthread_mutex_lock(&lock);queued=0;generation++;pthread_mutex_unlock(&lock);
}
static void request(int type,int index,const char *url,Json *body){
    Job job={.type=type,.index=index,.generation=generation};
    COPY(job.url,url);
    if(body)COPY(job.body,json_object_to_json_string_ext(body,0));
    pthread_mutex_lock(&lock);
    if(queued<18){
        if(type==POSTER)jobs[queued++]=job;
        else{memmove(jobs+1,jobs,queued*sizeof(Job));jobs[0]=job;queued++;}
        pthread_cond_signal(&condition);
    }
    pthread_mutex_unlock(&lock);
}
static size_t receive(char *data,size_t n,size_t m,void *ctx){
    Job *j=ctx;size_t add=n*m;
    if(j->generation!=generation||add+j->size>(j->type==POSTER?1500000:5000000))return 0;
    char *p=realloc(j->data,j->size+add+1);if(!p)return 0;
    memcpy(p+j->size,data,add);j->data=p;j->size+=add;p[j->size]=0;return add;
}
static void *worker(void *arg){
    (void)arg;
    void *http=curl_easy_init();
    void *headers=curl_slist_append(NULL,"Content-Type: application/json");
    headers=curl_slist_append(headers,"X-Requested-With: " ID);
    for(;;){
        pthread_mutex_lock(&lock);
        while(!queued)pthread_cond_wait(&condition,&lock);
        Job *j=malloc(sizeof(Job));
        if(!j){pthread_mutex_unlock(&lock);return NULL;}
        *j=jobs[0];--queued;memmove(jobs,jobs+1,queued*sizeof(Job));pthread_mutex_unlock(&lock);
        if(http){
            curl_easy_setopt(http,10002,j->url);
            curl_easy_setopt(http,20011,receive);curl_easy_setopt(http,10001,j);
            curl_easy_setopt(http,99,1L);curl_easy_setopt(http,45,1L);
            curl_easy_setopt(http,156,j->type==PLAY?35000L:j->type==POSTER?5000L:12500L);
            curl_easy_setopt(http,157,4000L);
            curl_easy_setopt(http,52,j->type==POSTER?1L:0L);
            curl_easy_setopt(http,68,4L);curl_easy_setopt(http,182,2L);
            curl_easy_setopt(http,10023,j->body[0]?headers:NULL);
            if(j->body[0])curl_easy_setopt(http,10015,j->body);
            else curl_easy_setopt(http,80,1L);
            int rc=curl_easy_perform(http);
            if(rc){free(j->data);j->data=NULL;}
        }
        SDL_Event e={.type=EVENT_RESULT};e.user.data1=j;
        if(j->generation!=generation||SDL_PushEvent(&e)!=1){free(j->data);free(j);}
    }
}
enum {PICKS,ANIME,FILMS,SERIES,ARCHIVE,SAVED,RECENT,SUGGEST,SEARCH,WEB};
static const char *tabs_i18n[3][10]={
    {"Добірка","Аніме RU","Фільми","Серіали","Архів","Збережені","Нещодавні","Для тебе","Пошук","Вебверсія"},
    {"Подборка","Аниме RU","Фильмы","Сериалы","Архив","Сохранённые","Недавние","Для тебя","Поиск","Веб-версия"},
    {"Featured","Anime","Movies","Series","Archive","Saved","Recent","For You","Search","Web UI"}
};
static const char *modes_i18n[3][6]={
    {"Оновлені","Виходять","Завершені","За рейтингом","Розклад","Ще аніме"},
    {"Обновлённые","Выходят","Завершённые","По рейтингу","Расписание","Ещё аниме"},
    {"Updated","Ongoing","Completed","Top Rated","Schedule","More Anime"}
};
static const char *days_i18n[3][8]={
    {"Усі","Пн","Вт","Ср","Чт","Пт","Сб","Нд"},
    {"Все","Пн","Вт","Ср","Чт","Пт","Сб","Вс"},
    {"All","Mon","Tue","Wed","Thu","Fri","Sat","Sun"}
};
enum {NAV,MODE,DAY,GRID,PAGER};
static int tab,mode,day,section=NAV,col,selected,page,totalPages,action,episode,quality=720;
static bool autoplay=true,skip=false;
static char query[180],notice[240],description[1200];
static Json *seed,*cards,*saved,*recent,*choices,*positions;
static SDL_Texture *posters[COUNT];
static void *escapeHandle;
static Json *item(void){return at(cards,selected);}
static bool source(Json *j,const char *v){return !strcmp(str(j,"source"),v);}
static bool anime(void){return source(item(),"anime");}
static bool external(void){return source(item(),"yani");}
static bool standalone(void){return source(item(),"youtube")||external();}
static bool available(Json *d){
    return get(d,"is_blocked_by_geo")&&get(d,"is_blocked_by_copyrights")&&!num(d,"is_blocked_by_geo")&&!num(d,"is_blocked_by_copyrights");
}
static bool equal(Json *a,Json *b){return !strcmp(str(a,"source"),str(b,"source"))&&!strcmp(str(a,"id"),str(b,"id"));}
static int find(Json *list,Json *d){for(int i=0;i<len(list);i++)if(equal(at(list,i),d))return i;return -1;}
static void remember(bool favorite){
    Json **list=favorite?&saved:&recent,*next=json_object_new_array();
    if(!favorite||find(*list,item())<0)json_object_array_add(next,json_object_get(item()));
    for(int i=0;i<len(*list)&&len(next)<(favorite?100:20);i++){
        Json *v=at(*list,i);if(!equal(v,item()))json_object_array_add(next,json_object_get(v));
    }
    json_object_put(*list);*list=next;
    persist(favorite?"data/saved.json":"data/recent.json",next);
}
static void add(Json *d){
    if(len(cards)<COUNT)json_object_array_add(cards,json_object_get(d));
}
static void images(void){
    for(int i=0;i<len(cards);i++){
        const char *url=str(at(cards,i),"poster");
        if(!strncmp(url,"https://static.yani.tv/posters/",strlen("https://static.yani.tv/posters/"))||!strncmp(url,BASE "/storage/",strlen(BASE "/storage/"))||!strncmp(url,"https://archive.org/services/img/",33)||!strncmp(url,"https://i.ytimg.com/vi/",23))request(POSTER,i,url,NULL);
    }
}
static void add_anime(Json *d,Json *row){
    if(!available(d)||!*str(get(d,"name"),"main"))return;
    char buf[1200];Json *v=json_object_new_object();
    put(v,"source","anime");put(v,"id",str(d,"id"));put(v,"title",str(get(d,"name"),"main"));
    int dow=SDL_clamp((int)num(get(d,"publish_day"),"value"),0,7);
    if(row)snprintf(buf,sizeof buf,"%s   ·   %s %s",days_i18n[ui_lang][dow],num(get(row,"published_release_episode"),"ordinal")?T("Вийшла серія","Вышла серия","Released ep."):T("Очікується серія","Ожидается серия","Upcoming ep."),num(get(row,"published_release_episode"),"ordinal")?str(get(row,"published_release_episode"),"ordinal"):str(row,"next_release_episode_number"));
    else snprintf(buf,sizeof buf,"%s   ·   %s   %s",str(d,"year"),num(d,"is_ongoing")?T("Виходить","Выходит","Ongoing"):T("Завершено","Завершено","Completed"),str(get(d,"rating"),"average"));
    put(v,"sub",buf);snprintf(buf,sizeof buf,BASE "%s",str(get(d,"poster"),"preview"));
    put(v,"poster",buf);add(v);json_object_put(v);
}
static void add_archive(Json *d){
    char buf[512];const char *id=str(d,"identifier");
    if(!*id||strlen(id)>150||strspn(id,"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz._-")!=strlen(id))return;
    Json *v=json_object_new_object();put(v,"id",id);put(v,"source","archive");put(v,"title",str(d,"title"));put(v,"sub",str(d,"year"));
    snprintf(buf,sizeof buf,"https://archive.org/services/img/%s",id);put(v,"poster",buf);add(v);json_object_put(v);
}

static int score(Json *v){
    int sum=0;
    for(int i=0;i<len(recent);i++){
        Json *a=at(recent,i);
        if(equal(a,v))return -1;
        if(source(a,str(v,"source")))sum++;
        if(*str(v,"group")&&!strcmp(str(a,"group"),str(v,"group")))sum+=2;
        if(!strcmp(str(a,"sub"),str(v,"sub")))sum+=3;
    }
    return sum;
}
static void fold(char *s){
    for(unsigned char *p=(unsigned char*)s;*p;p++){
        if(*p<128)*p=tolower(*p);
        else if(*p==0xd0&&p[1]>=0x90&&p[1]<=0xaf){
            if(p[1]<0xa0)p[1]+=32;else{p[0]=0xd1;p[1]-=32;}
        }
    }
}
static bool contains(const char *title){
    char a[1024],b[180];COPY(a,title);COPY(b,query);fold(a);fold(b);return strstr(a,b)!=NULL;
}
static bool valid_slug(const char *s);
static void more_anime(void){
    char title[180],url[1300];COPY(title,query);fold(title);
    char *part=strstr(title,"часть ");
    if(!part)part=strstr(title,"сезон ");
    if(!part)part=strstr(title,"part ");
    if(part&&part>title)*part=0;
    if(isdigit((unsigned char)*title)){
        char *s=strchr(title,' ');
        if(s&&!strncmp(s," сезон ",strlen(" сезон ")))memmove(title,s+strlen(" сезон "),strlen(s+strlen(" сезон "))+1);
    }
    size_t n=strlen(title);while(n&&strchr(". |-:",title[n-1]))title[--n]=0;
    if(n&&isdigit((unsigned char)title[n-1])&&strstr(query,"сезон")&&n>2&&title[n-2]==' ')title[n-2]=0;
    if(strstr(title,"титосэ")||strstr(title,"титосе")||strstr(title,"chitose"))COPY(title,"Титосэ внутри бутылки рамунэ");
    char *q=curl_easy_escape(escapeHandle,title,0);if(!q)return;
    snprintf(url,sizeof url,"https://api.yani.tv/anime?limit=10&offset=%d%s%s",page*10,*q?"&q=":"",q);
    curl_free(q);loading=true;request(LIST,0,url,NULL);
}
static void read_yani(Json *data){
    Json *list=get(data,"response");
    totalPages=page+1+(len(list)==10);
    for(int pass=0;pass<2;pass++)for(int i=0;i<len(list);i++){
        Json *d=at(list,i);const char *slug=str(d,"anime_url");
        if(!valid_slug(slug)||!strcmp(str(get(d,"min_age"),"title"),"R+")||num(get(d,"min_age"),"value")>=5)continue;
        if((strstr(slug,"-part-2")!=NULL)!=(pass==0))continue;
        Json *v=json_object_new_object();put(v,"source","yani");put(v,"id",str(d,"anime_id"));put(v,"slug",slug);
        char display[700];
        const char *name=str(d,"title"),*part=strstr(name," | Часть ");
        if(part)snprintf(display,sizeof display,"%s  ·  %.*s",part+3,(int)(part-name),name);
        else if(!strcmp(slug,"titose-vnutri-butylki-ramune"))snprintf(display,sizeof display,"Часть 1  ·  %s",name);
        else COPY(display,name);
        put(v,"title",display);
        char buf[600];snprintf(buf,sizeof buf,"%s   ·   YummyAnime   ·   Kodik",str(d,"year"));put(v,"sub",buf);
        snprintf(buf,sizeof buf,"https:%s",str(get(d,"poster"),"fullsize"));put(v,"poster",buf);
        add(v);json_object_put(v);
    }
    images();
}
static void browse(void){
    reset_jobs();dirty=true;detail=false;loading=false;notice[0]=0;selected=0;
    for(int i=0;i<COUNT;i++){SDL_DestroyTexture(posters[i]);posters[i]=NULL;}
    json_object_put(cards);cards=json_object_new_array();
    if(tab==SUGGEST&&source(at(recent,0),"anime")){
        char *q=curl_easy_escape(escapeHandle,str(at(recent,0),"title"),0);
        if(q){
            char url[2304];snprintf(url,sizeof url,BASE "/api/v1/anime/catalog/releases?limit=10&f%%5Bsearch%%5D=%s",q);
            curl_free(q);loading=true;request(LIST,0,url,NULL);return;
        }
    }
    if(tab==ANIME&&*query){
        char title[180];COPY(title,query);fold(title);
        if(strstr(title,"титосэ")||strstr(title,"титосе")||strstr(title,"chitose"))mode=5;
    }
    if(tab==ANIME&&mode==5){more_anime();return;}
    if(tab==ANIME||tab==ARCHIVE){
        char url[2304];char *q=curl_easy_escape(escapeHandle,query,0);
        if(!q)return;
        if(tab==ARCHIVE)snprintf(url,sizeof url,"https://archive.org/advancedsearch.php?q=mediatype%%3Amovies%%20AND%%20(collection%%3Afeature_films%%20OR%%20collection%%3Aclassic_tv%%20OR%%20collection%%3Aanimationandcartoons%%20OR%%20collection%%3Aprelinger)%%20AND%%20format%%3A%%22MPEG4%%22%%20AND%%20NOT%%20access-restricted-item%%3Atrue%s%s&fl%%5B%%5D=identifier,title,year&sort%%5B%%5D=downloads%%20desc&rows=10&page=%d&output=json",*query?"%20AND%20title%3A":"",q,page+1);
        else if(mode==4)COPY(url,BASE "/api/v1/anime/schedule/week");
        else snprintf(url,sizeof url,BASE "/api/v1/anime/catalog/releases?limit=10&page=%d&f%%5Bsorting%%5D=%s%s%s%s",page+1,mode==3?"RATING_DESC":"FRESH_AT_DESC",mode==1?"&f%5Bpublish_statuses%5D%5B%5D=IS_ONGOING":mode==2?"&f%5Bpublish_statuses%5D%5B%5D=IS_NOT_ONGOING":"",*q?"&f%5Bsearch%5D=":"",q);
        curl_free(q);loading=true;request(LIST,0,url,NULL);return;
    }
    Json *list=tab==RECENT?recent:tab==SAVED?saved:seed;
    if(tab==SUGGEST){
        Json *ranked[40];int ranks[40],n=0;
        for(int i=0;i<len(seed)&&n<40;i++){
            Json *v=at(seed,i);int points=score(v),k=n;
            if(points<0||!contains(str(v,"title")))continue;
            while(k&&ranks[k-1]<points){ranked[k]=ranked[k-1];ranks[k]=ranks[k-1];k--;}
            ranks[k]=points;ranked[k]=v;n++;
        }
        totalPages=SDL_max(1,(n+9)/10);
        for(int i=page*10;i<n;i++)add(ranked[i]);
        images();return;
    }
    int n=0;
    for(int i=0;i<len(list);i++){
        Json *v=at(list,i);
        if(tab==FILMS&&strcmp(str(v,"group"),"feature_films"))continue;
        if(tab==SERIES&&strcmp(str(v,"group"),"series"))continue;
        if(*query&&!contains(str(v,"title")))continue;
        if(n++>=page*COUNT)add(v);
    }
    totalPages=SDL_max(1,(n+9)/10);images();
}
static void read_list(Json *data){
    if(tab==ANIME&&mode==5){read_yani(data);return;}
    if(tab==ANIME&&mode==0&&*query&&get(data,"data")&&!len(get(data,"data"))&&!page){
        mode=5;more_anime();return;
    }
    if(tab==ARCHIVE){
        Json *response=get(data,"response"),*docs=get(response,"docs");
        for(int i=0;i<len(docs);i++)add_archive(at(docs,i));
        totalPages=(num(response,"numFound")+9)/10;
    }else if(tab==ANIME&&mode==4){
        int n=0;
        for(int i=0;i<len(data);i++){
            Json *row=at(data,i),*d=get(row,"release");
            if(!available(d)||(day&&num(get(d,"publish_day"),"value")!=day))continue;
            if(*query&&!contains(str(get(d,"name"),"english"))&&!contains(str(get(d,"name"),"main")))continue;
            if(n++>=page*COUNT)add_anime(d,row);
        }
        totalPages=(n+9)/10;
    }else{
        Json *list=get(data,"data");
        for(int i=0;i<len(list);i++)add_anime(at(list,i),NULL);
        totalPages=num(get(get(data,"meta"),"pagination"),"total_pages");
    }
    totalPages=SDL_max(1,totalPages);images();
}
static bool has_quality(Json *e,int q){
    char key[24];snprintf(key,sizeof key,"hls_%d",q);
    const char *host="https://cache.libria.fun/";
    return !strncmp(str(e,key),host,strlen(host));
}
static void adjust_quality(void){
    if(!anime())return;
    Json *e=at(choices,episode);
    if(!has_quality(e,quality))quality=has_quality(e,720)?720:has_quality(e,480)?480:1080;
}
static const char *choice_key(int i){return str(at(choices,i),anime()?"id":"name");}
static int resume_time(void){
    for(int i=0;i<len(positions);i++)if(!strcmp(choice_key(episode),str(at(positions,i),"key")))return num(at(positions,i),"t");
    return 0;
}
static void select_last(void){
    if(!len(positions)||!len(choices))return;
    for(int i=0;i<len(choices);i++)if(!strcmp(str(at(positions,0),"key"),choice_key(i))){episode=i;adjust_quality();break;}
}
static int ordinal(const void *a,const void *b){
    long long x=num(*(Json*const*)a,"ordinal"),y=num(*(Json*const*)b,"ordinal");
    return (x>y)-(x<y);
}
static void read_detail(Json *d){
    if((anime()&&!available(d))||!strcmp(str(get(d,"metadata"),"access-restricted-item"),"true")){
        COPY(notice,"Джерело обмежило доступ");return;
    }
    const char *desc=str(anime()?d:get(d,"metadata"),"description");
    bool tag=false;int k=0;
    for(;*desc&&k<1100;desc++){
        if(*desc=='<')tag=true;
        else if(*desc=='>')tag=false;
        else if(!tag)description[k++]=*desc=='\n'||*desc=='\r'?' ':*desc;
    }
    description[k]=0;
    Json *list=get(d,anime()?"episodes":"files"),*valid[1500];int n=0;
    for(int i=0;i<len(list)&&n<1500;i++){
        Json *e=at(list,i);
        if(anime()){
            if(!has_quality(e,720)&&!has_quality(e,1080)&&!has_quality(e,480))continue;
        }else{
            const char *s=str(e,"name");int size=strlen(s);
            if(size<5||strcasecmp(s+size-4,".mp4")||num(e,"private")||strstr(s,".thumbs/"))continue;
        }
        valid[n++]=e;
    }
    if(anime())qsort(valid,n,sizeof(*valid),ordinal);
    for(int i=0;i<n;i++)json_object_array_add(choices,json_object_get(valid[i]));
    if(!n)COPY(notice,"Доступних серій або файлів немає");
    adjust_quality();select_last();
}
static void open_detail(void){
    if(!item())return;
    detail=true;action=episode=0;notice[0]=description[0]=0;dirty=true;
    json_object_put(choices);choices=json_object_new_array();
    json_object_put(positions);positions=NULL;
    if(standalone()){
        if(external())COPY(description,"YummyAnime   ·   Обери серію й озвучку у вбудованому плеєрі.");
        return;
    }
    char url[512];
    Json *b=json_object_new_object();put(b,"source","positions");
    if(anime()){
        number(b,"release",num(item(),"id"));
        snprintf(url,sizeof url,BASE "/api/v1/anime/releases/%lld",num(item(),"id"));
    }else{
        put(b,"id",str(item(),"id"));snprintf(url,sizeof url,"https://archive.org/metadata/%s",str(item(),"id"));
    }
    loading=true;request(DETAIL,selected,url,NULL);request(POSITIONS,selected,API,b);json_object_put(b);
}
static Json *boolean(bool value){return json_tokener_parse(value?"true":"false");}
static bool valid_slug(const char *s){
    return *s&&strlen(s)<240&&strspn(s,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_")==strlen(s);
}
static void play(bool restart){
    if(playing||loading||(!standalone()&&!len(choices)))return;
    Json *b=json_object_new_object();
    if(external()){
        put(b,"source","yani");number(b,"release",num(item(),"id"));
    }else if(anime()){
        put(b,"source","anime");number(b,"release",num(item(),"id"));put(b,"episode",choice_key(episode));
        number(b,"quality",quality);json_object_object_add(b,"auto",boolean(autoplay));json_object_object_add(b,"skip",boolean(skip));
    }else{
        put(b,"id",str(item(),"id"));
        if(standalone())put(b,"source","youtube");
        else{put(b,"file",choice_key(episode));put(b,"title",str(item(),"title"));}
    }
    json_object_object_add(b,"restart",boolean(restart));
    remember(false);playing=true;COPY(notice,"Відкриваю відео…");
    request(PLAY,selected,API,b);json_object_put(b);
}
static void result(Job *j){
    if(j->generation==generation){
        dirty=true;
        if(j->type==POSTER){
            if(j->data){
                SDL_DestroyTexture(posters[j->index]);
                posters[j->index]=IMG_LoadTexture_RW(r,SDL_RWFromConstMem(j->data,j->size),1);
            }
        }else{
            Json *d=j->data?json_tokener_parse(j->data):NULL;
            if(j->type==PLAY){
                playing=false;
                if(num(d,"ok"))running=false;
                else COPY(notice,"Не вдалося відкрити. Перевір якість або джерело");
            }else if(j->type==POSITIONS){
                if(detail&&selected==j->index){json_object_put(positions);positions=json_object_get(get(d,"items"));select_last();}
            }else if(j->type==LIST||(detail&&selected==j->index)){
                loading=false;
                if(!d)COPY(notice,"Немає відповіді. Натисни OK для повтору");
                else if(j->type==LIST)read_list(d);
                else read_detail(d);
            }
            json_object_put(d);
        }
    }
    free(j->data);free(j);
}

static int keyIndex;static bool latin;
static const char *layout[]={
 "абвгдеёжзийклмнопрстуфхцчшщъыьэюя0123456789-.",
 "abcdefghijklmnopqrstuvwxyz0123456789-.,'!?:+/"};
static const char *key_label(int i){
    static char s[8];
    if(i>=45){const char *ops[]={latin?"RU":"ABC","Пробіл","Стерти","Очистити","Пошук"};return ops[i-45];}
    const unsigned char *p=(const unsigned char*)layout[latin];
    for(int n=0;n<i&&*p;n++)p+=*p>=192?2:1;
    int bytes=*p>=192?2:1;memcpy(s,p,bytes);s[bytes]=0;return s;
}
static void pill(SDL_Rect b,const char *name,bool on,bool active,int font){
    box(b.x,b.y,b.w,b.h,14,on?WHITE:active?0x5647ae:0x1b1b26);
    text(name,font,b.x+b.w/2,b.y+b.h/2,b.w-14,0,on?INK:WHITE);
}
static SDL_Rect rect(int row,int i){
    switch(row){
    case NAV:return (SDL_Rect){76+177*i,124,166,62};
    case MODE:return (SDL_Rect){76+295*i,205,282,54};
    case DAY:return (SDL_Rect){76+221*i,272,210,48};
    case GRID:return (SDL_Rect){76+(i%5)*354,(tab==ANIME&&mode==4?338:tab==ANIME?284:220)+(i/5)*(tab==ANIME&&mode==4?310:tab==ANIME?338:366),336,tab==ANIME&&mode==4?296:tab==ANIME?320:344};
    case PAGER:return (SDL_Rect){1350+i*240,980,226,62};
    default:{
        int slot=i;
        if(!anime()&&i>=5)slot=i-3;
        if(standalone()&&i>=5)slot--;
        if(i==7&&!resume_time())slot--;
        return (SDL_Rect){740,262+slot*78,1070,66};
    }
    }
}
static SDL_Rect keyrect(int i){
    if(i>=45)return (SDL_Rect){95+(i-45)*346,805,324,80};
    return (SDL_Rect){95+i%9*192,264+i/9*104,170,88};
}
static void poster(int i,SDL_Rect dst){
    if(!posters[i]){box(dst.x,dst.y,dst.w,dst.h,12,0x232333);return;}
    int w,h;SDL_QueryTexture(posters[i],NULL,NULL,&w,&h);
    if(w<=0||h<=0)return;
    double scale=SDL_min(dst.w/(double)w,dst.h/(double)h);
    int dw=w*scale,dh=h*scale;
    dst.x+=(dst.w-dw)/2;dst.y+=(dst.h-dh)/2;dst.w=dw;dst.h=dh;
    SDL_RenderCopy(r,posters[i],NULL,&dst);
}
static void wrap(const char *s,int x,int y,int width,int lines,int font,int spacing,int color){
    char line[240];
    for(int n=0;n<lines&&*s;n++){
        int k=0,space=0;
        while(s[k]&&k<(int)sizeof(line)-5){
            if(s[k]==' ')space=k;
            int end=k+1;while((s[end]&0xc0)==0x80)end++;
            if(end>(font==2?54:85))break;
            k=end;
        }
        if(s[k]&&space>k/2)k=space;
        if(!k)break;
        memcpy(line,s,k);line[k]=0;text(line,font,x,y+spacing*n,width,-1,color);
        s+=k;while(*s==' ')s++;
    }
}
static bool enabled(int i){
    if(i==0||i==6)return standalone()||(!loading&&len(choices)>0);
    if(i==1)return len(choices)>0;
    if(i>=2&&i<=4)return anime();
    return i==5||i==7;
}
static void draw_detail(void){
    poster(selected,(SDL_Rect){82,162,594,784});
    wrap(str(item(),"title"),740,146,1070,2,2,39,WHITE);
    text(str(item(),"sub"),1,740,228,1070,-1,LILAC);
    char playName[140],fileName[600],level[120];
    int t=resume_time();
    if(t)snprintf(playName,sizeof playName,"%s %d:%02d",T("Продовжити з","Продолжить с","Resume from"),t/60,t%60);
    else COPY(playName,external()?T("Вибрати серію","Выбрать серию","Select episode"):standalone()?T("Відкрити в YouTube","Открыть в YouTube","Watch on YouTube"):T("Дивитися","Смотреть","Watch"));
    if(anime())snprintf(fileName,sizeof fileName,"‹    %s %lld    %s    ›",T("Серія","Серия","Episode"),num(at(choices,episode),"ordinal"),str(at(choices,episode),"name"));
    else snprintf(fileName,sizeof fileName,"‹   %d / %d    %s    ›",episode+1,len(choices),choice_key(episode));
    snprintf(level,sizeof level,"‹    %dp   ·   HLS   ·   RU    ›",quality);
    const char *labels[]={playName,fileName,level,
        autoplay?T("Автоперехід   ·   Увімкнено","Автопереход   ·   Вкл","Auto-next   ·   On"):T("Автоперехід   ·   Вимкнено","Автопереход   ·   Выкл","Auto-next   ·   Off"),
        skip?T("Заставки   ·   Пропускати автоматично","Заставки   ·   Пропускать автоматически","Intros   ·   Auto-skip"):T("Заставки   ·   Кнопка під час опенінгу","Заставки   ·   Кнопка во время опенинга","Intros   ·   Skip button"),
        find(saved,item())>=0?T("Прибрати зі збережених","Убрать из сохранённых","Remove from Saved"):T("Зберегти","Сохранить","Save"),
        T("З початку","С начала","Start over"),
        T("До каталогу","К каталогу","Back to catalog")};
    for(int i=0;i<8;i++)if(enabled(i)&&(i!=6||t))pill(rect(5,i),labels[i],action==i,i==0,1);
    if(loading||notice[0])text(loading?T("Завантаження…","Загрузка…","Loading…"):notice,1,740,938,1070,-1,LILAC);
    else wrap(description,740,930,1070,4,0,30,GREY);
}
static void draw(void){
    fill(0,0,1920,1080,BG,255);dirty=false;
    text("DARK   CINEMA",2,78,65,400,-1,WHITE);
    text(keyboard?T("Пошук","Поиск","Search"):detail?T("Назад   /   Каталог","Назад   /   Каталог","Back   /   Catalog"):*query?query:"NATIVE     /     04",1,496,65,1130,-1,LILAC);
    clock_text(65);
    if(keyboard){
        text(query,3,100,171,1700,-1,WHITE);
        for(int i=0;i<50;i++)pill(keyrect(i),key_label(i),i==keyIndex,i==49,2);
        text(T("Пошук у поточному розділі    ·    Назад для скасування","Поиск в текущем разделе    ·    Назад для отмены","Search current section    ·    Back to cancel"),1,100,960,1650,-1,GREY);
    }else if(detail)draw_detail();
    else{
        for(int i=0;i<10;i++)pill(rect(NAV,i),tabs_i18n[ui_lang][i],section==NAV&&col==i,tab==i,1);
        if(tab==ANIME){
            for(int i=0;i<6;i++)pill(rect(MODE,i),modes_i18n[ui_lang][i],section==MODE&&col==i,mode==i,1);
            if(mode==4)for(int i=0;i<8;i++)pill(rect(DAY,i),days_i18n[ui_lang][i],section==DAY&&col==i,day==i,0);
        }
        for(int i=0;i<len(cards);i++){
            SDL_Rect b=rect(GRID,i);bool on=section==GRID&&i==selected;
            box(b.x,b.y,b.w,b.h,16,on?WHITE:0x16161e);
            poster(i,(SDL_Rect){b.x+9,b.y+8,b.w-18,b.h-95});
            text(str(at(cards,i),"title"),1,b.x+15,b.y+b.h-58,b.w-30,-1,on?INK:WHITE);
            text(str(at(cards,i),"sub"),0,b.x+15,b.y+b.h-24,b.w-30,-1,on?0x3b3858:LILAC);
        }
        if(!len(cards))text(loading?T("Завантаження…","Загрузка…","Loading…"):*notice?notice:T("Немає збігів","Нет совпадений","No results"),2,960,580,1650,0,GREY);
        char info[180];snprintf(info,sizeof info,"%s %d / %d     ·     CH− / CH+     ·     0  %s     ·     2  %s",
            T("Сторінка","Страница","Page"),page+1,totalPages,T("Пошук","Поиск","Search"),T("Монітор","Монитор","Monitor"));
        text(info,1,76,1010,1210,-1,GREY);
        for(int i=0;i<2;i++)pill(rect(PAGER,i),i?T("Далі   ›","Далее   ›","Next   ›"):T("‹   Назад","‹   Назад","‹   Prev"),section==PAGER&&i==col,false,1);
    }
    SDL_RenderPresent(r);
}
static char oldQuery[180];
static void search_box(void){COPY(oldQuery,query);keyboard=true;keyIndex=0;dirty=true;}
static void type_key(void){
    int n=strlen(query);
    if(keyIndex==45)latin=!latin;
    else if(keyIndex==47&&n){
        do{n--;}while(n&&(query[n]&0xc0)==0x80);query[n]=0;
    }else if(keyIndex==48)query[0]=0;
    else if(keyIndex==49){keyboard=false;page=0;section=NAV;col=tab;browse();}
    else if(keyIndex<47&&n<170)strcat(query,keyIndex==46?" ":key_label(keyIndex));
}
static void page_by(int step){
    if(loading||page+step<0||page+step>=totalPages)return;
    page+=step;section=GRID;selected=0;browse();
}
static void edit(int dir){
    if(action==1&&len(choices))episode=(episode+dir+len(choices))%len(choices);
    if(action==2){
        const int levels[]={480,720,1080};int n=quality==480?0:quality==720?1:2;
        for(int i=0;i<3;i++){n=(n+dir+3)%3;if(has_quality(at(choices,episode),levels[n])){quality=levels[n];break;}}
    }
    if(action==3)autoplay=!autoplay;
    if(action==4)skip=!skip;
    adjust_quality();
    Json *pref=json_object_new_object();number(pref,"quality",quality);number(pref,"auto",autoplay);number(pref,"skip",skip);
    persist("data/prefs.json",pref);json_object_put(pref);
}
static void back(void){
    if(keyboard){keyboard=false;COPY(query,oldQuery);}
    else if(detail){
        detail=false;loading=false;notice[0]=0;
        if(tab==SAVED){section=NAV;col=tab;page=0;browse();}
    }else if(section!=NAV){section=NAV;col=tab;}
    else running=false;
}
static bool launched(LSHandle *h,LSMessage *m,void *p){
    (void)h;(void)p;Json *reply=json_tokener_parse(LSMessageGetPayload(m));
    if(num(reply,"returnValue"))running=false;
    json_object_put(reply);return true;
}
static void choose(void){
    if(keyboard){type_key();return;}
    if(detail){
        if(action==7)back();
        else if(action==5)remember(true);
        else if(action==0||action==6){
            if(!loading&&!standalone()&&!len(choices))open_detail();else play(action==6);
        }else edit(1);
        return;
    }
    if(section==NAV){
        if(col==SEARCH){search_box();return;}
        if(col==WEB){
            if(!LSCallOneReply(bus,"luna://com.webos.applicationManager/launch","{\"id\":\"com.deku.darkcinema\"}",launched,NULL,NULL,NULL))COPY(notice,"Немає вебверсії");
            return;
        }
        if(tab!=col)query[0]=0;
        tab=col;
    }else if(section==MODE)mode=col;
    else if(section==DAY)day=col;
    else if(section==GRID){open_detail();return;}
    else{page_by(col?1:-1);return;}
    page=0;browse();
}

static void key(KeyLG e){
    int k=e.keysym.sym,s=e.keysym.scancode;
    int dx=k==SDLK_RIGHT?1:k==SDLK_LEFT?-1:0,dy=k==SDLK_DOWN?1:k==SDLK_UP?-1:0;
    if(e.repeat&&!dx&&!dy)return;
    dirty=true;
    if(k==SDLK_ESCAPE||k==SDLK_BACKSPACE||k==SDLK_AC_BACK||s==482){back();return;}
    if(k==SDLK_RETURN||k==SDLK_KP_ENTER||k==SDLK_SELECT||k==SDLK_SPACE){choose();return;}
    if(keyboard){
        int row=keyIndex/9,c=keyIndex%9,n=row==5?5:9;
        if(dx)keyIndex=row*9+(c+n+dx)%n;
        if(dy){row=(row+dy+6)%6;keyIndex=row*9+SDL_min(c,row==5?4:8);}
        return;
    }
    if(detail){
        if(dx)edit(dx);
        if(dy)do{action=(action+dy+8)%8;}while(!enabled(action)||(action==6&&!resume_time()));
        return;
    }
    if(k==SDLK_0){search_box();return;}
    if(k==SDLK_2){
        LSCallOneReply(bus,"luna://com.webos.applicationManager/launch","{\"id\":\"com.deku.darkmonitor\"}",NULL,NULL,NULL,NULL);return;
    }
    if(k==SDLK_PAGEUP||s==480){page_by(1);return;}
    if(k==SDLK_PAGEDOWN||s==481){page_by(-1);return;}
    int n=section==NAV?10:section==MODE?6:section==DAY?8:2;
    if(section==GRID&&len(cards)){
        if(dx)selected=(selected+dx+len(cards))%len(cards);
        if(dy<0&&selected>=5){selected-=5;return;}
        if(dy>0&&selected<5&&len(cards)>5){selected=SDL_min(selected+5,len(cards)-1);return;}
    }else if(dx)col=(col+dx+n)%n;
    if(!dy)return;
    int last=tab!=ANIME?NAV:mode==4?DAY:MODE;
    if(section==GRID)section=dy<0?last:PAGER;
    else if(section==PAGER)section=dy<0&&len(cards)?GRID:NAV;
    else if(dy<0)section=section==NAV?PAGER:section-1;
    else section=section==last?(len(cards)?GRID:PAGER):section+1;
    col=section==MODE?mode:section==DAY?day:section==PAGER?1:tab;
}
static void click(int x,int y){
    SDL_Point p={x,y};dirty=true;
    if(keyboard){
        for(int i=0;i<50;i++){SDL_Rect b=keyrect(i);if(SDL_PointInRect(&p,&b)){keyIndex=i;type_key();return;}}
        return;
    }
    if(detail){
        if(y<108){back();return;}
        for(int i=0;i<8;i++){
            SDL_Rect b=rect(5,i);if(enabled(i)&&(i!=6||resume_time())&&SDL_PointInRect(&p,&b)){
                action=i;if(i==1||i==2)edit(x<b.x+b.w/2?-1:1);else choose();return;
            }
        }
        return;
    }
    int counts[]={10,tab==ANIME?6:0,tab==ANIME&&mode==4?8:0,len(cards),2};
    for(int row=0;row<5;row++)for(int i=0;i<counts[row];i++){
        SDL_Rect b=rect(row,i);if(!SDL_PointInRect(&p,&b))continue;
        section=row;if(row==GRID)selected=i;else col=i;choose();return;
    }
}
int main(void){
    if(!platform()||!fonts_init()||curl_global_init(3)||!(escapeHandle=curl_easy_init()))return 1;
    mkdir("data",0700);
    seed=file_json("catalog.json");saved=file_json("data/saved.json");recent=file_json("data/recent.json");
    Json *pref=file_json("data/prefs.json");
    if(pref){autoplay=num(pref,"auto");skip=num(pref,"skip");quality=num(pref,"quality");json_object_put(pref);}
    for(int i=0;i<2;i++){
        pthread_t t;if(!pthread_create(&t,NULL,worker,NULL))pthread_detach(t);
    }
    browse();time_t last=0;
    while(running){
        for(int i=0;i<16&&g_main_context_iteration(ctx,0);i++){}
        time_t now=time(NULL)/60;if(last!=now){last=now;dirty=true;}
        if(dirty)draw();
        SDL_Event e;if(!SDL_WaitEventTimeout(&e,100))continue;
        do{
            switch(e.type){
                case SDL_QUIT:case SDL_APP_TERMINATING:running=false;break;
                case SDL_WINDOWEVENT:if(e.window.event==SDL_WINDOWEVENT_CLOSE)running=false;else dirty=true;break;
                case EVENT_RESULT:if(e.user.data1)result(e.user.data1);break;
                case SDL_KEYDOWN:{KeyLG k;memcpy(&k,&e,sizeof k);key(k);break;}
                case SDL_MOUSEBUTTONDOWN:if(e.button.button==SDL_BUTTON_LEFT)click(e.button.x,e.button.y);break;
                case SDL_MOUSEWHEEL:if(!detail&&!keyboard)page_by(e.wheel.y>0?-1:1);break;
            }
        }while(running&&SDL_PollEvent(&e));
    }
    reset_jobs();
    clear_labels();for(int i=0;i<4;i++)TTF_CloseFont(fonts[i]);TTF_Quit();
    shutdown_platform();return 0;
}
