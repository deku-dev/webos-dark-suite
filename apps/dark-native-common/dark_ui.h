#pragma once
#define _GNU_SOURCE
#include <SDL.h>
#include <arpa/inet.h>
#include <dlfcn.h>
#include <stdarg.h>
#include <errno.h>
#include <math.h>
#include <netinet/in.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>

#define CLAMP(x, a, b) ((x) < (a) ? (a) : ((x) > (b) ? (b) : (x)))
#define RGB(c) (((c) >> 16) & 255), (((c) >> 8) & 255), ((c) & 255)

// Palette matching Dark Launcher 2 / Dark Player 3 / Dark Cinema Native
#define C_BG      0x09090d
#define C_CARD    0x0e0f18
#define C_SURFACE 0x171824
#define C_ROW     0x151621
#define C_BORDER  0x2c2d3d
#define C_ACCENT  0x5e5ce6
#define C_LILAC   0xbcb5ff
#define C_WHITE   0xf5f5fa
#define C_GREY    0x9b9eae
#define C_INK     0x101018
#define C_RED     0xff7178
#define C_GREEN   0x4cd97b

// External webOS Luna, GLib, json-c & SDL2_ttf symbols (linked from TV .so)
typedef struct LSHandle LSHandle;
typedef struct LSMessage LSMessage;
typedef struct GMainContext GMainContext;
typedef struct json_object Json;
typedef struct _TTF_Font TTF_Font;
typedef bool (*LSCb)(LSHandle *, LSMessage *, void *);

extern bool LSRegister(const char *, LSHandle **, void *);
extern SDL_bool SDL_webOSSetLSHandle(LSHandle *);
extern const char *LSHandleGetName(LSHandle *);
extern bool LSUnregister(LSHandle *, void *);
extern bool LSGmainContextAttach(LSHandle *, GMainContext *, void *);
extern const char *LSMessageGetPayload(LSMessage *);
extern bool LSCallOneReply(LSHandle *, const char *, const char *, LSCb, void *, unsigned *, void *);

extern GMainContext *g_main_context_new(void);
extern int g_main_context_iteration(GMainContext *, int);
extern void g_main_context_unref(GMainContext *);

extern Json *json_tokener_parse(const char *);
extern Json *json_object_object_get(const Json *, const char *);
extern Json *json_object_array_get_idx(const Json *, size_t);
extern size_t json_object_array_length(const Json *);
extern int json_object_get_type(const Json *);
extern int json_object_get_boolean(const Json *);
extern long long json_object_get_int64(const Json *);
extern double json_object_get_double(const Json *);
extern const char *json_object_get_string(Json *);
extern int json_object_put(Json *);
extern const char *json_object_to_json_string_ext(Json *, int);
extern Json *json_object_new_object(void);
extern Json *json_object_new_string(const char *);
extern Json *json_object_new_int64(long long);
extern int json_object_object_add(Json *, const char *, Json *);

extern int TTF_Init(void);
extern void TTF_Quit(void);
extern TTF_Font *TTF_OpenFont(const char *, int);
extern void TTF_CloseFont(TTF_Font *);
extern SDL_Surface *TTF_RenderUTF8_Blended(TTF_Font *, const char *, SDL_Color);

static inline Json *jget(Json *o, const char *k) {
    return (o && json_object_get_type(o) == 4) ? json_object_object_get(o, k) : NULL;
}
static inline int jlen(Json *a) {
    return (a && json_object_get_type(a) == 5) ? (int)json_object_array_length(a) : 0;
}
static inline Json *jat(Json *a, int i) {
    return (i >= 0 && i < jlen(a)) ? json_object_array_get_idx(a, (size_t)i) : NULL;
}
static inline const char *jstr(Json *o, const char *k) {
    Json *v = jget(o, k);
    const char *s = v ? json_object_get_string(v) : NULL;
    return s ? s : "";
}
static inline long long jnum(Json *o, const char *k) {
    Json *v = jget(o, k);
    return v ? json_object_get_int64(v) : 0;
}
static inline double jdbl(Json *o, const char *k) {
    Json *v = jget(o, k);
    return v ? json_object_get_double(v) : 0.0;
}
static inline bool jbool(Json *o, const char *k) {
    Json *v = jget(o, k);
    return v ? (json_object_get_boolean(v) != 0) : false;
}

// LG webOS SDL 2.0.14 keyboard struct includes an extra 32-bit device field before state.
typedef struct {
    Uint32 type, timestamp, window, device;
    Uint8 state, repeat, pad[2];
    SDL_Keysym keysym;
} KeyLG;

static inline bool is_back_key(KeyLG k) {
    return k.keysym.sym == SDLK_ESCAPE || k.keysym.sym == SDLK_BACKSPACE ||
           k.keysym.sym == SDLK_AC_BACK || k.keysym.scancode == 482;
}
static inline bool is_ok_key(KeyLG k) {
    return k.keysym.sym == SDLK_RETURN || k.keysym.sym == SDLK_KP_ENTER ||
           k.keysym.sym == SDLK_SELECT || k.keysym.sym == SDLK_SPACE;
}
static inline bool pt_in(SDL_Rect rc, int x, int y) {
    return x >= rc.x && x < rc.x + rc.w && y >= rc.y && y < rc.y + rc.h;
}

// Global UI runtime state
static LSHandle *g_bus;
static GMainContext *g_ctx;
static SDL_Window *g_win;
static SDL_Renderer *g_ren;
static TTF_Font *g_fonts[5];
static atomic_bool g_pumping;

typedef struct {
    char *text;
    int font, w, h;
    SDL_Texture *tex;
    Uint32 stamp;
} CachedLabel;

static CachedLabel g_labels[140];
static Uint32 g_stamp;

static void *pump_thread(void *arg) {
    (void)arg;
    while (g_pumping) {
        g_main_context_iteration(g_ctx, 0);
        usleep(1000);
    }
    return NULL;
}

typedef void (*wl_marshal_fn)(void *, uint32_t, ...);
typedef void *(*wl_marshal_flags_fn)(void *, uint32_t, const void *, uint32_t, uint32_t, ...);
typedef const char *(*wl_get_class_fn)(void *);

static wl_marshal_fn g_real_marshal = NULL;
static wl_marshal_flags_fn g_real_marshal_flags = NULL;
static wl_get_class_fn g_wl_get_class = NULL;

static void hook_wl_marshal(void *proxy, uint32_t opcode, ...) {
    va_list ap;
    va_start(ap, opcode);
    uintptr_t a0 = va_arg(ap, uintptr_t);
    uintptr_t a1 = va_arg(ap, uintptr_t);
    uintptr_t a2 = va_arg(ap, uintptr_t);
    uintptr_t a3 = va_arg(ap, uintptr_t);
    va_end(ap);
    g_real_marshal(proxy, opcode, a0, a1, a2, a3);
    if (opcode == 2u && g_wl_get_class) {
        const char *cls = g_wl_get_class(proxy);
        if (cls && !strcmp(cls, "wl_webos_shell_surface") && a0 && !strcmp((const char *)a0, "appId")) {
            g_real_marshal(proxy, 2u, "_WEBOS_WINDOW_TYPE", "_WEBOS_WINDOW_TYPE_OVERLAY");
        }
    }
}

static void *hook_wl_marshal_flags(void *proxy, uint32_t opcode, const void *iface, uint32_t ver, uint32_t flags, ...) {
    va_list ap;
    va_start(ap, flags);
    uintptr_t a0 = va_arg(ap, uintptr_t);
    uintptr_t a1 = va_arg(ap, uintptr_t);
    uintptr_t a2 = va_arg(ap, uintptr_t);
    uintptr_t a3 = va_arg(ap, uintptr_t);
    va_end(ap);
    void *ret = g_real_marshal_flags(proxy, opcode, iface, ver, flags, a0, a1, a2, a3);
    if (opcode == 2u && g_wl_get_class) {
        const char *cls = g_wl_get_class(proxy);
        if (cls && !strcmp(cls, "wl_webos_shell_surface") && a0 && !strcmp((const char *)a0, "appId")) {
            g_real_marshal_flags(proxy, 2u, NULL, ver, 0u, "_WEBOS_WINDOW_TYPE", "_WEBOS_WINDOW_TYPE_OVERLAY");
        }
    }
    return ret;
}

static bool ui_init(const char *app_id, bool transparent) {
    g_ctx = g_main_context_new();
    if (!g_ctx || !LSRegister(app_id, &g_bus, NULL) || !LSGmainContextAttach(g_bus, g_ctx, NULL))
        return false;
    if (!LSHandleGetName(g_bus) || strcmp(LSHandleGetName(g_bus), app_id))
        return false;

    pthread_t th;
    g_pumping = true;
    if (pthread_create(&th, NULL, pump_thread, NULL))
        return false;

    SDL_webOSSetLSHandle(g_bus);
    SDL_SetHint("SDL_WEBOS_ACCESS_POLICY_KEYS_BACK", "true");
    SDL_SetHint("SDL_VIDEO_EGL_ALLOW_TRANSPARENCY", "1");
    SDL_SetHint("SDL_HINT_WEBOS_REGISTER_APP", "1");
    if (transparent) {
        SDL_SetHint("SDL_WEBOS_WINDOW_TYPE", "_WEBOS_WINDOW_TYPE_OVERLAY");
        SDL_SetHint("SDL_HINT_WEBOS_WINDOW_TYPE", "_WEBOS_WINDOW_TYPE_OVERLAY");
        SDL_SetHint("_WEBOS_WINDOW_TYPE", "_WEBOS_WINDOW_TYPE_OVERLAY");
        SDL_SetHint("SDL_HINT_WEBOS_WINDOW_GROUP_TYPE", "_WEBOS_WINDOW_TYPE_OVERLAY");
    }
    SDL_SetHint(SDL_HINT_RENDER_DRIVER, "opengles2");
    SDL_SetHint(SDL_HINT_MOUSE_FOCUS_CLICKTHROUGH, "1");

    if (SDL_Init(SDL_INIT_VIDEO)) {
        g_pumping = false;
        pthread_join(th, NULL);
        return false;
    }
    SDL_GL_SetAttribute(SDL_GL_ALPHA_SIZE, 8);
    wl_marshal_fn *p_marshal = NULL;
    wl_marshal_flags_fn *p_marshal_flags = NULL;
    if (transparent) {
        wl_get_class_fn *p_cls = (wl_get_class_fn *)dlsym(RTLD_DEFAULT, "WAYLAND_wl_proxy_get_class");
        if (p_cls) g_wl_get_class = *p_cls;
        p_marshal = (wl_marshal_fn *)dlsym(RTLD_DEFAULT, "WAYLAND_wl_proxy_marshal");
        if (p_marshal && *p_marshal) { g_real_marshal = *p_marshal; *p_marshal = hook_wl_marshal; }
        p_marshal_flags = (wl_marshal_flags_fn *)dlsym(RTLD_DEFAULT, "WAYLAND_wl_proxy_marshal_flags");
        if (p_marshal_flags && *p_marshal_flags) { g_real_marshal_flags = *p_marshal_flags; *p_marshal_flags = hook_wl_marshal_flags; }
    }
    Uint32 wflags = transparent ? (SDL_WINDOW_SHOWN | SDL_WINDOW_BORDERLESS)
                                : (SDL_WINDOW_FULLSCREEN | SDL_WINDOW_SHOWN);
    g_win = SDL_CreateWindow(app_id, 0, 0, 1920, 1080, wflags);
    if (p_marshal && g_real_marshal) *p_marshal = g_real_marshal;
    if (p_marshal_flags && g_real_marshal_flags) *p_marshal_flags = g_real_marshal_flags;
    if (!g_win) {
        g_pumping = false;
        pthread_join(th, NULL);
        return false;
    }
    g_ren = SDL_CreateRenderer(g_win, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    if (!g_ren) g_ren = SDL_CreateRenderer(g_win, -1, 0);
    if (!g_ren) {
        g_pumping = false;
        pthread_join(th, NULL);
        return false;
    }
    SDL_RenderSetLogicalSize(g_ren, 1920, 1080);
    SDL_ShowCursor(SDL_ENABLE);

    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_NONE);
    if (transparent) SDL_SetRenderDrawColor(g_ren, 0, 0, 0, 0);
    else SDL_SetRenderDrawColor(g_ren, RGB(C_BG), 255);
    SDL_RenderClear(g_ren);
    SDL_RenderPresent(g_ren);

    g_pumping = false;
    pthread_join(th, NULL);

    if (TTF_Init()) return false;
    static const int sizes[5] = {19, 22, 26, 32, 46};
    for (int i = 0; i < 5; i++) {
        const char *path = (i >= 3) ? "/usr/share/fonts/LG_Smart_UI-SemiBold.ttf"
                                    : "/usr/share/fonts/LG_Smart_UI-Regular.ttf";
        g_fonts[i] = TTF_OpenFont(path, sizes[i]);
        if (!g_fonts[i]) g_fonts[i] = TTF_OpenFont("/usr/share/fonts/DroidSans.ttf", sizes[i]);
        if (!g_fonts[i]) return false;
    }
    return true;
}

static void ui_clear_labels(void) {
    for (size_t i = 0; i < SDL_arraysize(g_labels); i++) {
        if (g_labels[i].tex) SDL_DestroyTexture(g_labels[i].tex);
        free(g_labels[i].text);
        g_labels[i] = (CachedLabel){0};
    }
}

static void ui_shutdown(void) {
    ui_clear_labels();
    for (int i = 0; i < 5; i++) {
        if (g_fonts[i]) TTF_CloseFont(g_fonts[i]);
    }
    TTF_Quit();
    if (g_ren) SDL_DestroyRenderer(g_ren);
    if (g_win) SDL_DestroyWindow(g_win);
    SDL_Quit();
    if (g_bus) LSUnregister(g_bus, NULL);
    if (g_ctx) g_main_context_unref(g_ctx);
}

static CachedLabel *ui_label(const char *s, int font) {
    if (!s || !*s) return NULL;
    CachedLabel *oldest = &g_labels[0];
    for (size_t i = 0; i < SDL_arraysize(g_labels); i++) {
        CachedLabel *v = &g_labels[i];
        if (v->text && v->font == font && !strcmp(v->text, s)) {
            v->stamp = ++g_stamp;
            return v;
        }
        if (v->stamp < oldest->stamp) oldest = v;
    }
    SDL_Surface *sf = TTF_RenderUTF8_Blended(g_fonts[font], s, (SDL_Color){255, 255, 255, 255});
    if (!sf) return NULL;
    if (oldest->tex) SDL_DestroyTexture(oldest->tex);
    free(oldest->text);
    SDL_Texture *tex = SDL_CreateTextureFromSurface(g_ren, sf);
    if (tex) SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    *oldest = (CachedLabel){strdup(s), font, sf->w, sf->h, tex, ++g_stamp};
    SDL_FreeSurface(sf);
    return oldest;
}

// align: -1 left, 0 center, +1 right. y is vertical center.
static void ui_text(const char *s, int font, int x, int y, int max_w, int align, int color) {
    CachedLabel *l = ui_label(s, font);
    if (!l || !l->tex || max_w <= 0) return;
    int w = l->w < max_w ? l->w : max_w;
    int sx = x - (align == 0 ? w / 2 : (align > 0 ? w : 0));
    SDL_SetTextureColorMod(l->tex, RGB(color));
    SDL_SetTextureAlphaMod(l->tex, 255);
    SDL_RenderCopy(g_ren, l->tex, &(SDL_Rect){0, 0, w, l->h}, &(SDL_Rect){sx, y - l->h / 2, w, l->h});
}

static void ui_rect(int x, int y, int w, int h, int color, int alpha) {
    if (w <= 0 || h <= 0) return;
    SDL_SetRenderDrawBlendMode(g_ren, alpha == 255 ? SDL_BLENDMODE_NONE : SDL_BLENDMODE_BLEND);
    SDL_SetRenderDrawColor(g_ren, RGB(color), alpha);
    SDL_RenderFillRect(g_ren, &(SDL_Rect){x, y, w, h});
}

static void ui_rbox(int x, int y, int w, int h, int rad, int color) {
    if (w <= 0 || h <= 0) return;
    if (rad * 2 > h) rad = h / 2;
    if (rad * 2 > w) rad = w / 2;
    ui_rect(x, y + rad, w, h - rad * 2, color, 255);
    for (int i = 0; i < rad; i++) {
        int d = rad - (int)(sqrtf((float)(rad * rad) - (rad - i - 0.5f) * (rad - i - 0.5f)) + 0.5f);
        ui_rect(x + d, y + i, w - 2 * d, 1, color, 255);
        ui_rect(x + d, y + h - i - 1, w - 2 * d, 1, color, 255);
    }
}

static void ui_rbox_border(int x, int y, int w, int h, int rad, int border_c, int fill_c, int bw) {
    ui_rbox(x, y, w, h, rad, border_c);
    ui_rbox(x + bw, y + bw, w - 2 * bw, h - 2 * bw, rad > bw ? rad - bw : 0, fill_c);
}

// Fast zero-dependency loopback HTTP GET/POST to dark-server (127.0.0.1:18888)
static Json *local_http_json(const char *method, const char *path, const char *xrw, const char *body, int timeout_ms) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return NULL;

    struct timeval tv = {timeout_ms / 1000, (timeout_ms % 1000) * 1000};
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof tv);

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof addr);
    addr.sin_family = AF_INET;
    addr.sin_port = htons(18888);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    if (connect(fd, (struct sockaddr *)&addr, sizeof addr) < 0) {
        close(fd);
        return NULL;
    }

    char req[4096];
    int n = 0;
    if (body && *body) {
        n = snprintf(req, sizeof req,
            "%s %s HTTP/1.1\r\n"
            "Host: 127.0.0.1:18888\r\n"
            "X-Requested-With: %s\r\n"
            "Content-Type: application/json\r\n"
            "Content-Length: %zu\r\n"
            "Connection: close\r\n\r\n%s",
            method, path, xrw ? xrw : "", strlen(body), body);
    } else {
        n = snprintf(req, sizeof req,
            "%s %s HTTP/1.1\r\n"
            "Host: 127.0.0.1:18888\r\n"
            "Connection: close\r\n\r\n",
            method, path);
    }
    if (n <= 0 || n >= (int)sizeof req) {
        close(fd);
        return NULL;
    }

    int sent = 0;
    while (sent < n) {
        ssize_t w = send(fd, req + sent, (size_t)(n - sent), 0);
        if (w <= 0) { close(fd); return NULL; }
        sent += (int)w;
    }

    size_t cap = 65536, len = 0;
    char *buf = malloc(cap);
    if (!buf) { close(fd); return NULL; }
    for (;;) {
        if (len + 4096 > cap) {
            if (cap >= 524288) break;
            cap *= 2;
            char *nb = realloc(buf, cap);
            if (!nb) { free(buf); close(fd); return NULL; }
            buf = nb;
        }
        ssize_t r = recv(fd, buf + len, cap - len - 1, 0);
        if (r <= 0) break;
        len += (size_t)r;
    }
    close(fd);
    buf[len] = 0;

    char *sep = strstr(buf, "\r\n\r\n");
    Json *res = NULL;
    if (sep && !strncmp(buf, "HTTP/1.", 7) && strstr(buf, " 200 ")) {
        res = json_tokener_parse(sep + 4);
    }
    free(buf);
    return res;
}

// Unified trilingual i18n (0=uk, 1=ru, 2=en), synced with dark-server /api/lang
static int g_lang = 0;

static inline const char *T(const char *uk, const char *ru, const char *en) {
    return g_lang == 1 ? ru : (g_lang == 2 ? en : uk);
}

static void ui_fetch_lang(void) {
    Json *j = local_http_json("GET", "/api/lang", NULL, NULL, 1500);
    if (j) {
        const char *l = jstr(j, "lang");
        if (!strcmp(l, "ru")) g_lang = 1;
        else if (!strcmp(l, "en")) g_lang = 2;
        else g_lang = 0;
        json_object_put(j);
    }
}

static inline void ui_set_lang(int next) {
    g_lang = (next % 3 + 3) % 3;
    static const char *CODES[3] = {"uk", "ru", "en"};
    char body[32];
    snprintf(body, sizeof body, "{\"lang\":\"%s\"}", CODES[g_lang]);
    Json *j = local_http_json("POST", "/api/lang", NULL, body, 2000);
    if (j) json_object_put(j);
}
