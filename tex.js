/* 図の中の文字：書いたとおりの文から、斜体と立体、下付き、間隔を決めて並べる。
   V_in = 12 V  → V は斜体、in は立体の下付き、＝の両側は同じ幅、数字と単位の間は狭い幅
   "Gate" → 引用符の中はそのまま立体。uF は µF、ohm は Ω に直す。 */
import {G} from './glyphs.js';
const SUB=.7,DROP=.2,RISE=.38,THIN=.2,MED=.28,SPACE=.26;
const UNIT=/^((?:[pnuµmkMGT]?(?:ohms?|Ω|F|H|V|A|W|Hz|s|C|J|N|T|m|g|rad|VA|var|Wh|Ah)|min|h|rpm|r|deg|°C|%|dB)(?:[²³]|\^-?\d)?(?:[\/·](?:[pnuµmkMGT]?(?:ohms?|Ω|F|H|V|A|W|Hz|s|C|J|N|T|m|g|rad)|min|h)(?:[²³])?)*)(?![A-Za-z0-9_])/;
const fixUnit=s=>s.replace(/ohms?/g,'Ω').replace(/(^|[\/·])u(?=[FHVAWsCJm])/g,'$1µ').replace(/^deg$/,'°');
/* 文 → [文字列, 書体(r/i), 位置(0 普通, 1 下付き, 2 上付き), 前の間隔] */
export function parse(src){
  let s=String(src??'').normalize('NFC').replace(/[μ]/g,'µ').replace(/[ΩΩ]/g,'Ω').replace(/[　]/g,' ').replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/[“”„‟]/g,'"').trim();const o=[];let gap=0,num=false,m;
  const put=(t,f='r',l=0,g=gap)=>{if(t)o.push([t,f,l,o.length?g:0]);gap=0};
  while(s){
    if(m=s.match(/^\s+/)){s=s.slice(m[0].length);if(num&&(m=s.match(UNIT))&&/[^°]/.test(m[1])){put(fixUnit(m[1]),'r',0,m[1]==='deg'?0:THIN);s=s.slice(m[0].length);num=false;continue}gap=Math.max(gap,SPACE);num=false;continue}
    if(num&&(m=s.match(UNIT))){put(fixUnit(m[1]),'r',0,/^deg|^%/.test(m[1])?0:THIN);s=s.slice(m[0].length);num=false;continue}
    if(m=s.match(/^"([^"]*)"?/)){put(m[1]);s=s.slice(m[0].length);num=false;continue}
    if(m=s.match(/^[_^](?:\{([^}]*)\}?|(-?[A-Za-z0-9()+,Α-ω−]+))/)){const l=m[0][0]==='_'?1:2;put((m[1]??m[2]).replace(/-/g,l===2?'−':'-'),'r',l,0);s=s.slice(m[0].length);num=num&&l===2;continue}
    if(m=s.match(/^[_^]/)){s=s.slice(1);continue}
    if(m=s.match(/^(?:<=|>=|[=<>≤≥≈→×÷±]|[+\-−](?=\s))/)){const t={'<=':'≤','>=':'≥','-':'−'}[m[0]]||m[0],unary=t==='±'&&(!o.length||o.at(-1)[4]);put(t,'r',0,MED);o.at(-1)[4]=!unary;s=s.slice(m[0].length).replace(/^\s+/,'');gap=unary?0:MED;num=false;continue}
    if(m=s.match(/^-?\d+(?:\.\d+)?(?![A-Za-z0-9]*[A-Z][A-Za-z]*\d)/)){put(m[0].replace('-','−'));s=s.slice(m[0].length);num=true;continue}
    if(m=s.match(/^[ΔΣ](?=[A-Za-zα-ω])/)){put(m[0]);s=s.slice(1);num=false;continue}
    if(m=s.match(/^[A-Za-zÅéα-ωΑ-Ω0-9][A-Za-z0-9Åé\-\/.]*/)){let t=m[0];const one=t.length===1&&/[A-Za-zα-ωΦΨΩΘ]/.test(t);put(t,one?'i':'r');s=s.slice(t.length);num=false;continue}
    const c=String.fromCodePoint(s.codePointAt(0));put(c);s=s.slice(c.length);num=false}
  return o}
/* 使えない文字（日本語など） */
export const odd=t=>[...new Set(parse(t).flatMap(([s])=>[...s]).filter(c=>c!==' '&&!G.r[c]))];
/* 並べる：1 em を1とした幅と、文字ごとの置き場所 */
const memo=new Map();
export function layout(src){
  if(memo.has(src))return memo.get(src);let x=0;const g=[];
  for(const[t,f,l,gap]of parse(src)){x+=gap;const k=l?SUB:1,y=l===1?-DROP:l===2?RISE:0;for(const c of t){if(c===' '){x+=SPACE*k;continue}const q=f==='i'&&G.i[c]||G.r[c]||G.r['×'];g.push({q,x,y,k});x+=q[0]/2048*k}}
  if(memo.size>2000)memo.clear();const r={w:x,g};memo.set(src,r);return r}
/* 輪郭 → 描く命令（下が正の座標）。size は 1 em の大きさ */
const cmds=new Map();
function outline(d){let r=cmds.get(d);if(!r){r=(d.match(/[MLQZ][^MLQZ]*/g)||[]).map(c=>[c[0],...(c.length>1?c.slice(1).trim().split(/\s+/).map(Number):[])]);cmds.set(d,r)}return r}
export function paths(src,x,y,size){
  const o=[];for(const{q,x:gx,y:gy,k}of layout(src).g){const z=size*k/2048,X=v=>x+gx*size+v*z,Y=v=>y-gy*size-v*z;let cx=0,cy=0;
    for(const c of outline(q[1])){if(c[0]==='Z')o.push(['Z']);else if(c[0]==='Q'){const[,a,b,e,f]=c;o.push(['C',X(cx+(a-cx)*2/3),Y(cy+(b-cy)*2/3),X(e+(a-e)*2/3),Y(f+(b-f)*2/3),X(e),Y(f)]);cx=e;cy=f}else{o.push([c[0],X(c[1]),Y(c[2])]);cx=c[1];cy=c[2]}}}
  return o}
