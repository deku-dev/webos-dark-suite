#pragma once
typedef struct _TTF_Font TTF_Font;
extern int TTF_Init(void);
extern void TTF_Quit(void);
extern TTF_Font *TTF_OpenFont(const char*,int);
extern void TTF_CloseFont(TTF_Font*);
extern SDL_Surface *TTF_RenderUTF8_Blended(TTF_Font*,const char*,SDL_Color);
extern SDL_Texture *IMG_LoadTexture_RW(SDL_Renderer*,SDL_RWops*,int);
#define RGB(c) ((c)>>16)&255,((c)>>8)&255,(c)&255
#define WHITE 0xf7f7fb
#define GREY 0xadb0be
#define BG 0x09090d
#define LILAC 0xbcb5ff
#define INK 0x14141b
static TTF_Font *fonts[4];
static int fontSizes[]={21,26,32,52};
typedef struct {char *text;int font,w,h;SDL_Texture *t;Uint32 stamp;} Label;
static Label cache[88];static Uint32 stamp;
static int opacity=255;
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <sys/time.h>

static int ui_lang = 0; // 0=uk, 1=ru, 2=en
static inline const char *T(const char *uk, const char *ru, const char *en) {
    return ui_lang == 1 ? ru : (ui_lang == 2 ? en : uk);
}
static void fetch_ui_lang(void) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return;
    struct timeval tv = {0, 400000};
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof tv);
    struct sockaddr_in a = {.sin_family = AF_INET, .sin_port = htons(18888), .sin_addr = {htonl(INADDR_LOOPBACK)}};
    if (connect(fd, (struct sockaddr *)&a, sizeof a) == 0) {
        const char *req = "GET /api/lang HTTP/1.1\r\nHost: 127.0.0.1:18888\r\nConnection: close\r\n\r\n";
        if (send(fd, req, strlen(req), 0) > 0) {
            char buf[512]; size_t tot = 0; ssize_t n;
            while (tot + 1 < sizeof buf && (n = recv(fd, buf + tot, sizeof buf - 1 - tot, 0)) > 0) tot += (size_t)n;
            if (tot > 0) {
                buf[tot] = 0;
                ui_lang = strstr(buf, "\"ru\"") ? 1 : strstr(buf, "\"en\"") ? 2 : 0;
            }
        }
    }
    close(fd);
}

static bool fonts_init(void){
    fetch_ui_lang();
    if(TTF_Init())return false;
    for(int i=0;i<4;i++){
        fonts[i]=TTF_OpenFont(i>=2?"/usr/share/fonts/LG_Smart_UI-SemiBold.ttf":"/usr/share/fonts/LG_Smart_UI-Regular.ttf",fontSizes[i]);
        if(!fonts[i])fonts[i]=TTF_OpenFont("/usr/share/fonts/DroidSans.ttf",fontSizes[i]);
        if(!fonts[i])return false;
    }
    return true;
}
static void clear_labels(void){
    for(size_t i=0;i<SDL_arraysize(cache);i++){
        SDL_DestroyTexture(cache[i].t);free(cache[i].text);cache[i]=(Label){0};
    }
}
static Label *label(const char *s,int font){
    if(!s||!*s)return NULL;
    Label *l=cache;
    for(size_t i=0;i<SDL_arraysize(cache);i++){
        Label *v=&cache[i];
        if(v->text&&v->font==font&&!strcmp(s,v->text)){v->stamp=++stamp;return v;}
        if(v->stamp<l->stamp)l=v;
    }
    SDL_Surface *surface=TTF_RenderUTF8_Blended(fonts[font],s,(SDL_Color){255,255,255,255});
    if(!surface)return NULL;
    SDL_DestroyTexture(l->t);free(l->text);
    *l=(Label){strdup(s),font,surface->w,surface->h,SDL_CreateTextureFromSurface(r,surface),++stamp};
    SDL_FreeSurface(surface);return l;
}
// y is the visual centre. Alignment -1/0/1 means left/centre/right.
static void text(const char *s,int font,int x,int y,int max,int align,int color){
    Label *l=label(s,font);
    if(!l||!l->t||max<=0)return;
    int w=SDL_min(max,l->w);
    int start=x-(align==0?w/2:align>0?w:0);
    SDL_SetTextureColorMod(l->t,RGB(color));
    SDL_SetTextureAlphaMod(l->t,opacity);
    SDL_RenderCopy(r,l->t,&(SDL_Rect){0,0,w,l->h},&(SDL_Rect){start,y-l->h/2,w,l->h});
}
static void fill(int x,int y,int w,int h,int color,int alpha){
    if(w<=0||h<=0)return;
    alpha=alpha*opacity/255;
    SDL_SetRenderDrawBlendMode(r,alpha==255?SDL_BLENDMODE_NONE:SDL_BLENDMODE_BLEND);
    SDL_SetRenderDrawColor(r,RGB(color),alpha);
    SDL_RenderFillRect(r,&(SDL_Rect){x,y,w,h});
}
static void box(int x,int y,int w,int h,int rad,int color){
    fill(x,y+rad,w,h-rad*2,color,255);
    for(int i=0;i<rad;i++){
        int d=rad-(int)(sqrtf(rad*rad-(rad-i-0.5f)*(rad-i-0.5f))+0.5f);
        fill(x+d,y+i,w-2*d,1,color,255);fill(x+d,y+h-i-1,w-2*d,1,color,255);
    }
}
static void clock_text(int y){
    char s[24];time_t t=time(NULL);struct tm tm;localtime_r(&t,&tm);
    strftime(s,sizeof s,"%H:%M",&tm);text(s,2,1830,y,160,1,WHITE);
}
#ifndef CINEMA_NATIVE
static void duration_text(char *s,int ms){
    int sec=SDL_max(0,ms)/1000;
    if(sec>=3600)snprintf(s,32,"%d:%02d:%02d",sec/3600,sec/60%60,sec%60);
    else snprintf(s,32,"%d:%02d",sec/60,sec%60);
}
static const char *basename_of(const char *s){const char *p=strrchr(s,'/');return p?p+1:s;}
static SDL_Rect tab_rect(int i){
    if(!i)return (SDL_Rect){90,58,490,64};
    if(i==5)return (SDL_Rect){1500,58,170,64};
    return (SDL_Rect){625+(i-1)*191,58,182,64};
}
static void draw_library(void){
    char buf[512];
    SDL_SetRenderDrawColor(r,RGB(BG),255);SDL_RenderClear(r);
    static const char *fl[3][4]={
        {"Усі","Відео","Музика","Фото"},
        {"Все","Видео","Музыка","Фото"},
        {"All","Video","Music","Photos"}
    };
    for(int i=0;i<6;i++){
        SDL_Rect b=tab_rect(i);
        bool active=i==filter+1;
        box(b.x,b.y,b.w,b.h,18,nav==i?WHITE:active?0x2c2a42:0x17171f);
        const char *name=i==0?(volume()?str(volume(),"name"):"USB"):i==5?T("Оновити","Обновить","Refresh"):fl[ui_lang][i-1];
        text(name,1,b.x+b.w/2,b.y+32,b.w-36,0,nav==i?INK:active?LILAC:WHITE);
    }
    clock_text(90);
    const char *path=str(folder,"path");
    const char *root=str(volume(),"path");
    bool home=!*path||!strcmp(path,root);
    text(home?"DARK PLAYER   /   USB":!strncmp(path,"/tmp/usb/",9)?path+9:path,0,92,173,1620,-1,LILAC);
    text(home?T("Медіатека","Медиатека","Library"):basename_of(path),3,90,225,1460,-1,WHITE);
    snprintf(buf,sizeof buf,"%d   /   %d",total?selected+1:0,total);
    text(buf,1,1826,228,300,1,GREY);
    if(!total)text(volume()?T("Немає файлів для цього фільтра","Нет файлов для этого фильтра","No files for this filter"):T("Під’єднай USB-накопичувач і натисни «Оновити»","Подключите USB-накопитель и нажмите «Обновить»","Connect a USB drive and press Refresh"),2,960,560,1600,0,GREY);
    for(int i=top;i<top+7 && i<total;i++){
        Json *j=entry(i);int y=282+(i-top)*94;
        bool on=i==selected&&nav<0,dir=kind(j,"dir");
        int fg=on?INK:WHITE,muted=on?0x4b4e62:GREY;
        box(90,y,1716,84,15,on?WHITE:0x15151d);
        box(113,y+17,96,50,12,on?0x292936:0x272733);
        text(dir?T("ТЕКА","ПАПКА","DIR"):str(j,"ext"),0,161,y+42,87,0,on?WHITE:LILAC);
        text(str(j,"name"),1,238,y+42,1060,-1,fg);
        if(dir)text("›",3,1768,y+40,70,1,muted);
        else{
            Json *saved=get(progress,str(j,"path"));
            if(num(saved,"d")>0){
                double ratio=(double)num(saved,"t")/num(saved,"d");
                fill(1320,y+39,154,6,on?0xd1d1d8:0x333340,255);
                fill(1320,y+39,(int)(154*SDL_clamp(ratio,0.0,1.0)),6,on?0x5451b0:LILAC,255);
            }
            if(*str(j,"sub"))text("CC",0,1526,y+42,60,0,muted);
            double mb=num(j,"size")/1048576.;
            if(mb>=1024)snprintf(buf,sizeof buf,"%.2f %s",mb/1024.,T("ГБ","ГБ","GB"));
            else snprintf(buf,sizeof buf,"%.1f %s",mb,T("МБ","МБ","MB"));
            text(buf,0,1770,y+42,188,1,muted);
        }
    }
    if(total>7){
        int h=SDL_max(36,648*7/total);
        fill(1824,282,5,648,0x21212c,255);
        fill(1824,282+(648-h)*top/(total-7),5,h,0xb2b2c6,255);
    }
    fill(90,968,1740,1,0x343442,255);
    text(T("OK   Відкрити         Назад   Вгору / Додому         1–4   Фільтри",
           "OK   Открыть         Назад   Вверх / Домой         1–4   Фильтры",
           "OK   Open         Back   Up / Home         1–4   Filters"),0,90,1010,1320,-1,GREY);
    text(T("0    /    Кіно онлайн","0    /    Кино онлайн","0    /    Online Cinema"),0,1830,1010,370,1,GREY);
}
static void toast(void){
    if(noticeEnd && !SDL_TICKS_PASSED(SDL_GetTicks(),noticeEnd)){
        box(425,142,1070,62,18,0x2f2f42);
        text(notice,1,960,173,1040,0,WHITE);
    }
}

#endif
