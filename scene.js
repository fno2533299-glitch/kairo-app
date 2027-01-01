/* レポート用の図を、線と塗りの一覧に直し、画面（SVG）、EPS、PDFへ書き出す。
   座標は方眼の目、1目 = GRID mm。文字も輪郭なので、どこで開いても同じ形になる。 */
import * as K from './sch.js';
import {SYMS,T,shapeOf,turned,turnXY,bounds,half} from './syms.js';
import {layout,paths} from './tex.js';
export const GRID=1.25,MM=72/25.4;                                    /* 1目の mm、1 mm の pt */
const em=o=>o.pt/MM/GRID;                                             /* 文字の大きさ（目） */
/* 名前（0）と値（1）の置き場所：[左右のそろえ, x, 基線のy]。l は指で動かした量 */
export function labels(p,o){
  const s=SYMS[p.t],b=bounds(p),e=em(o),cap=.66*e,g=.7,hi=1.25,out=[],cy=(b[1]+b[3])/2;let v=[];
  const pins=shapeOf(p).pins.map(q=>turnXY(p,q[0],q[1])),tall=pins.length===2&&pins[0][0]===pins[1][0]||s.long&&p.r%2===0,three=pins.length===3&&p.t!=='IC';
  const n=[p.ref,p.val].filter(Boolean).length,side=(a,x)=>[[a,x,cy+cap/2-(n>1?.62*e:0)],[a,x,cy+cap/2+(n>1&&p.ref?.62*e:0)]];
  if(p.t==='TXT')v=[['m',0,cap/2],['m',0,cap/2+1.25*e]];
  else if(s.inside)v=[['m',0,cap/2],['s',b[2]+g,cap/2]];
  else if(p.t==='T'){const d=turnXY({r:p.r},-1,0);v=d[0]?[[d[0]<0?'e':'s',d[0]*(.45+g),cap/2],[d[0]<0?'e':'s',d[0]*(.45+g),cap/2+1.25*e]]:[['m',0,d[1]<0?-.45-hi:.45+g+cap],['m',0,d[1]<0?-.45-hi-1.25*e:.45+g+cap+1.25*e]]}
  else if(p.t==='N'){const d=turnXY(p,0,-1);v=d[0]?[[d[0]<0?'e':'s',d[0]*(1+g),cap/2],['m',0,0]]:[['m',0,d[1]<0?-1-hi:1+g+cap],['m',0,0]]}
  else if(s.net){v=[['s',b[2]+g,cy+cap/2],['s',b[2]+g,cy+cap/2+1.25*e]]}
  else if(three)v=turnXY(p,1,0)[0]<0?side('e',b[0]-g):turnXY(p,1,0)[0]>0?side('s',b[2]+g):[['m',0,b[1]-hi],['m',0,b[3]+g+cap]];
  else if(tall)v=side('s',b[2]+g);
  else v=[['m',0,b[1]-hi],['m',0,b[3]+g+cap]];
  [p.ref,p.val].forEach((t,i)=>{if(!t)return;const w=layout(t).w*e,[a,x,y]=v[i],q=p.l?.[i]||[0,0],X=p.x+x+q[0]-(a==='m'?w/2:a==='e'?w:0),Y=p.y+y+q[1];out.push({p:p.k,i,t,x:X,y:Y,w,box:[X,Y-.75*e,X+w,Y+.24*e]})});
  return out}
/* ICの箱の半分の幅：足の名前が重ならない広さ */
export function icWidth(ic,o,name=''){const w=k=>Math.max(0,...ic.filter(q=>q.s===k).map(q=>layout(q.n).w*em(o)));return Math.max(3,Math.ceil((w('l')+w('r')+3.2)/2))}
export function scene(fig,o){
  const it=[],lw=o.lw/GRID,e=em(o),cap=.66*e,put=(d,z)=>it.push({d,z}),P=new Map(fig.parts.map(p=>[p.k,p]));
  for(const w of fig.wires)put(w.pts.map((q,i)=>[i?'L':'M',...q]),'s');
  const move=(p,[d,z])=>[d.map(c=>c.map((v,i)=>i?v+(i%2?p.x:p.y):v)),z],text=[];
  for(const p of fig.parts){const s=shapeOf(p),t=SYMS[p.t];for(const q of s.art)put(...move(p,turned(p,q)));for(const q of t.fix||[])put(...move(p,q));
    if(t.text){const w=layout(t.text).w*e;text.push(paths(t.text,p.x-w/2,p.y+cap/2,e))}
    if(p.t==='IC'){const[w]=half(p);s.pins.forEach(([x,y,n])=>{const l=layout(n).w*e;text.push(paths(n,p.x+(x<0?-w+.8:w-.8-l),p.y+y+cap/2,e))})}
    for(const q of labels(p,o))text.push(paths(q.t,q.x,q.y,e))}
  /* つながりの点：線の途中に付いた所と、足に2本以上の線が集まる所 */
  const dot=new Map(K.dots(fig).map(z=>[z.join(),z])),n=new Map();for(const w of fig.wires)for(const[q,z]of[[w.a,w.pts[0]],[w.b,w.pts.at(-1)]]){if(q?.p&&!['T'].includes(P.get(q.p)?.t)){const c=(n.get(z.join())||0)+1;n.set(z.join(),c);if(c>1)dot.set(z.join(),z)}}
  const c=.5523;for(const[x,y]of dot.values()){const r=.42;put([['M',x+r,y],['C',x+r,y+c*r,x+c*r,y+r,x,y+r],['C',x-c*r,y+r,x-r,y+c*r,x-r,y],['C',x-r,y-c*r,x-c*r,y-r,x,y-r],['C',x+c*r,y-r,x+r,y-c*r,x+r,y],['Z']],'k')}
  for(const d of text)if(d.length)put(d,'t');
  let a=1e9,b=1e9,x=-1e9,y=-1e9;for(const{d,z}of it)for(const m of d)for(let i=1;i<m.length;i+=2){const h=z==='s'||z==='w'?lw/2:0;a=Math.min(a,m[i]-h);b=Math.min(b,m[i+1]-h);x=Math.max(x,m[i]+h);y=Math.max(y,m[i+1]+h)}
  return{items:it,box:a>x?null:[a,b,x,y],lw}}
const f=v=>String(Math.round(v*1000)/1000);
export const svgPath=d=>d.map(c=>c[0]+c.slice(1).map(f).join(' ')).join('');
/* 実際の大きさ（mm） */
export const sizeOf=s=>s.box?[(s.box[2]-s.box[0])*GRID,(s.box[3]-s.box[1])*GRID]:[0,0];
/* EPSとPDFは同じ描き方：m l c h（パスを閉じる）、S（線）、f（塗り） */
function page(s,names){const k=GRID*MM,m=1,[a,b,x,y]=s.box,W=(x-a)*k+2*m,H=(y-b)*k+2*m,X=v=>f((v-a)*k+m),Y=v=>f(H-(v-b)*k-m),o=[];
  for(const{d,z}of s.items){const p=d.map(c=>c[0]==='Z'?names.Z:c.slice(1).map((v,i)=>i%2?Y(v):X(v)).join(' ')+' '+names[c[0]]).join('\n');
    if(z==='w')o.push(p,names.white,p,names.S);else o.push(p,z==='s'?names.S:names.f)}
  return{W,H,o:o.join('\n'),lw:f(s.lw*k)}}
export function eps(s,title='',date=''){const{W,H,o,lw}=page(s,{M:'m',L:'l',C:'c',Z:'h',S:'s',f:'f',white:'w'});
  return`%!PS-Adobe-3.0 EPSF-3.0
%%Creator: kairo
%%Title: ${title.replace(/[^\x20-\x7e]/g,'').trim()||'circuit'}
%%CreationDate: ${date}
%%BoundingBox: 0 0 ${Math.ceil(W)} ${Math.ceil(H)}
%%HiResBoundingBox: 0 0 ${f(W)} ${f(H)}
%%LanguageLevel: 2
%%Pages: 1
%%EndComments
%%BeginProlog
20 dict begin
/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def
/s {stroke} bind def /f {fill} bind def /w {1 setgray fill 0 setgray} bind def
%%EndProlog
%%Page: 1 1
gsave
0 setgray ${lw} setlinewidth 1 setlinecap 1 setlinejoin
newpath
${o}
grestore
showpage
%%Trailer
end
%%EOF
`}
export function pdf(s){const{W,H,o,lw}=page(s,{M:'m',L:'l',C:'c',Z:'h',S:'S',f:'f',white:'1 g f 0 g'}),body=`0 G 0 g ${lw} w 1 J 1 j\n${o}\n`;
  const obj=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>',`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(W)} ${f(H)}]/Contents 4 0 R/Resources<<>>>>`,`<</Length ${body.length}>>\nstream\n${body}endstream`,'<</Producer(kairo)>>'];
  let t='%PDF-1.4\n';const at=[];obj.forEach((b,i)=>{at.push(t.length);t+=`${i+1} 0 obj\n${b}\nendobj\n`});const x=t.length;
  return t+`xref\n0 ${obj.length+1}\n0000000000 65535 f \n${at.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${obj.length+1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF\n`}
export function svg(s){const k=GRID,[a,b,x,y]=s.box,m=.4;const v=[a-m/k,b-m/k,x-a+2*m/k,y-b+2*m/k];
  return`<svg xmlns="http://www.w3.org/2000/svg" width="${f(v[2]*k)}mm" height="${f(v[3]*k)}mm" viewBox="${v.map(f).join(' ')}">${draw(s)}</svg>`}
export const draw=(s,ink='#000')=>s.items.map(({d,z})=>`<path d="${svgPath(d)}" ${z==='s'||z==='w'?`fill="${z==='w'?'#fff':'none'}" stroke="${ink}" stroke-width="${f(s.lw)}" stroke-linecap="round" stroke-linejoin="round"`:`fill="${ink}"`}/>`).join('');
