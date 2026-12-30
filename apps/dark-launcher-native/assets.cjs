// Build a cropped alpha atlas. Runtime has no font engine, browser or disk assets to load.
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const { Resvg } = require(path.resolve('node_modules/@resvg/resvg-js'));
const source = fs.readFileSync(path.join(__dirname,'../dark-launcher/app.js'),'utf8');
const items = [...source.matchAll(/id: "([^"]+)",\s+title: "([^"]+)",\s+(?:desc: "([^"]+)",\s+hotkey: "\d",\s+)?icon: '([^']+)'/g)];
if (items.length !== 13) throw Error('Expected 8 main + 5 secondary tiles');
items[4][2]="Dark Player 3";
items.push([null,"com.deku.darkcinema.native","9   Кіно",null,'<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="4"/><path d="M10 9l5 3-5 3z"/></svg>'],
 [null,"com.deku.darkoverlay","0   Панель",null,'<svg viewBox="0 0 24 24"><path d="M2 7h4m6 0h10M2 17h11m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="16" cy="17" r="3"/></svg>']);
// The grid order is independent of the remote’s printed number keys.
items[4][3]="Відео, музика та фото з USB";
items[13][2]="Кіно";
items[13][3]="Фільми, серіали та аніме";
items[13][4]='<svg viewBox="0 0 24 24"><path d="M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10L2 6l18-4 1 4zM7 5l3 3.4M13 3.6l3 3.5"/></svg>';
items[14][2]="Швидка панель";
items[2][2]="HDMI 2 · ARC";
items[6][2]="Очищення ОЗП";
const grid=[0,13,4,5,7,14,6,1,2,3,8,9,10,11,12];
const ordered=grid.map(i=>items[i]);
const shortcuts=[14,0,1,2,3,4,5,6,7,13].map(index=>grid.indexOf(index));
const font = { loadSystemFonts:false, fontFiles:['Regular','Light','SemiBold'].map(w=>'LG_Smart_UI-'+w+'.ttf') };
const width=1024, masks=[];
function mask(name,w,h,content) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" fill="white">'+content+'</svg>';
  const rgba = new Resvg(svg,{font}).render().pixels;
  let left=w, top=h, right=0, bottom=0;
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) if(rgba[(j*w+i)*4+3]){
    left=Math.min(i,left); top=Math.min(j,top); right=Math.max(i,right); bottom=Math.max(j,bottom);
  }
  if(left===w) throw Error('No visible pixels for '+name);
  const rows=[];
  for(let j=top;j<=bottom;j++){
    const row=Buffer.alloc(right-left+1);
    for(let i=left;i<=right;i++) row[i-left]=rgba[(j*w+i)*4+3];
    rows.push(row);
  }
  masks.push({name,w:rows[0].length,h:rows.length,rows});
}
function label(name,value,size,weight=400,spacing=0){
  const esc = String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  mask(name,600,size*2,'<text x="4" y="'+Math.round(size*1.3)+'" font-family="LG Smart UI" font-size="'+size+'" font-weight="'+weight+'" letter-spacing="'+spacing+'">'+esc+'</text>');
}
const TEXTS = {
  uk: {
    names: ["YouTube","Кіно","Dark Player 3","Dark Browser","Налаштування","Швидка панель","Очищення ОЗП","HDMI 1","HDMI 2 · ARC","HDMI 3","Телетрансляція","Screen Share","Homebrew","LG Apps","Вибір Home"],
    descs: ["Відео та стріми","Фільми, серіали та аніме","Відео, музика та фото з USB"],
    weeks: ["Неділя","Понеділок","Вівторок","Середа","Четвер","П’ятниця","Субота"],
    months: "січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня".split(" "),
    nav: "Навігація", open: "Відкрити", shortcut: "Швидкий запуск",
    ready: "Готово", start: "Відкриваю…", failed: "Не вдалося відкрити застосунок"
  },
  ru: {
    names: ["YouTube","Кино","Dark Player 3","Dark Browser","Настройки","Быстрая панель","Очистка ОЗУ","HDMI 1","HDMI 2 · ARC","HDMI 3","ТВ-каналы","Screen Share","Homebrew","LG Apps","Выбор Home"],
    descs: ["Видео и стримы","Фильмы, сериалы и аниме","Видео, музыка и фото с USB"],
    weeks: ["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"],
    months: "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(" "),
    nav: "Навигация", open: "Открыть", shortcut: "Быстрый запуск",
    ready: "Готово", start: "Открываю…", failed: "Не удалось открыть приложение"
  },
  en: {
    names: ["YouTube","Cinema","Dark Player 3","Dark Browser","Settings","Quick Panel","Clean RAM","HDMI 1","HDMI 2 · ARC","HDMI 3","Live TV","Screen Share","Homebrew","LG Apps","Home Chooser"],
    descs: ["Videos & live streams","Movies, series & anime","USB video, music & photos"],
    weeks: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
    months: "January February March April May June July August September October November December".split(" "),
    nav: "Navigate", open: "Open", shortcut: "Quick launch",
    ready: "Ready", start: "Launching…", failed: "Failed to launch app"
  }
};
const LANGS = ['uk', 'ru', 'en'];

ordered.forEach(([,id,,,icon],i)=>{
  const n=i<3?78:i<7?40:31;
  mask('ICON_'+i,n,n,icon.replace('<svg ','<svg width="'+n+'" height="'+n+'" stroke="white" color="white" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" '));
});
for(let L=0;L<3;L++){
  const t = TEXTS[LANGS[L]];
  for(let i=0;i<15;i++){
    label('L'+L+'_NAME_'+i, t.names[i], i<3?46:i<7?29:24, 600);
    if(i<3) label('L'+L+'_DESC_'+i, t.descs[i], 25);
  }
  t.weeks.forEach((d,i)=>label('L'+L+'_WEEK_'+i, d+',', 24));
  t.months.forEach((s,i)=>label('L'+L+'_MONTH_'+i, s, 24));
  label('L'+L+'_NAV', t.nav, 21);
  label('L'+L+'_OPEN', t.open, 21);
  label('L'+L+'_SHORTCUT', t.shortcut, 21);
  label('L'+L+'_READY', t.ready, 20);
  label('L'+L+'_START', t.start, 20);
  label('L'+L+'_FAILED', t.failed, 20);
}
for(let i=0;i<10;i++) label('KEY_'+i,String(i),21,600);
for(let i=0;i<11;i++) label('CLOCK_'+i,i===10?':':String(i),78,300);
for(let i=0;i<31;i++) label('DAY_'+i,String(i+1),24);
label('BRAND','DARK LAUNCHER',25,600,4);
label('MODEL','LG 55UR78006LK',19,400,1.5);
label('OK','OK',18,600);
label('NUM','0–9',18,600);
mask('ARROWS',70,16,'<path fill="none" stroke="white" stroke-width="2" d="M11 3L6 8l5 5M21 10l5-5 5 5M39 6l5 5 5-5M59 3l5 5-5 5"/>');
for(const r of [8,14,20]) mask('BOX_'+r,2*r+2,2*r+2,'<rect width="100%" height="100%" rx="'+r+'"/>');
let x=1,y=1,row=0;
for(const a of masks){
  if(x+a.w+1>width){x=1;y+=row+2;row=0}
  a.x=x;a.y=y;row=Math.max(row,a.h);x+=a.w+2;
}
const height=y+row+1;
const bytes=Buffer.alloc(width*height);
for(const a of masks) a.rows.forEach((r,j)=>r.copy(bytes,(a.y+j)*width+a.x));
const compressed=zlib.deflateSync(bytes,{level:9});
const header=[
  '#define ATLAS_W '+width, '#define ATLAS_H '+height,
  'static const int shortcuts[] = {'+shortcuts.join(',')+'};',
  'static const char *const ids[] = {'+ordered.map(a=>JSON.stringify(a[1])).join(',')+'};',
  'enum Sprite { '+masks.map(a=>'S_'+a.name).join(', ')+' };',
  'static const SDL_Rect rects[] = {', ...masks.map(a=>'{'+[a.x,a.y,a.w,a.h].join(',')+'},'), '};',
  'static const unsigned char compressed[] = {',Array.from(compressed).join(',').replace(/(.{90,120},)/g,'$1\n'),'};'
];
fs.writeFileSync('sprites.h',header.join('\n'));
console.log('Atlas', width,height, compressed.length, 'bytes');

