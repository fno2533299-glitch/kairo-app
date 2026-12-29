/* レポート用回路図の記号。座標は方眼の目（下が正）、中心が (0,0)。
   形は JIS C 0617 を手本にしている。使う前に規格と見比べてください。
   art = [描く命令, 's' 線 / 'k' 黒く塗る / 'w' 白く塗って線]、pins = [x, y, 名前] */
const L=(...v)=>[v.flatMap(([x,y],i)=>[[i?'L':'M',x,y]]),'s'],O=(...v)=>[[...L(...v)[0],['Z']],'s'],F=(...v)=>[[...L(...v)[0],['Z']],'k'];
/* 円弧（度、右が0、時計回り） */
function A(x,y,r,a,b,z='s'){const n=Math.ceil(Math.abs(b-a)/90),d=(b-a)/n*Math.PI/180,k=4/3*Math.tan(d/4)*r,o=[];for(let i=0;i<n;i++){const t=a*Math.PI/180+d*i,u=t+d,[c,s,e,f]=[Math.cos(t),Math.sin(t),Math.cos(u),Math.sin(u)];if(!i)o.push(['M',x+r*c,y+r*s]);o.push(['C',x+r*c-k*s,y+r*s+k*c,x+r*e+k*f,y+r*f-k*e,x+r*e,y+r*f])}if(Math.abs(b-a)>=360)o.push(['Z']);return[o,z]}
const ring=(x,y,r,z)=>A(x,y,r,0,360,z),two=(n,a='',b='')=>[[-n,0,a],[n,0,b]],up=(n,a='＋',b='−')=>[[0,-n,a],[0,n,b]];
/* 矢印の先：(x,y) が先、(dx,dy) が向き */
const tip=(x,y,dx,dy,l=1.1,w=.42)=>F([x,y],[x-dx*l-dy*w,y-dy*l+dx*w],[x-dx*l+dy*w,y-dy*l-dx*w]);
const tri=[O([-1,-1],[-1,1],[1,0]),L([-3,0],[3,0])];
const mos=(p,body)=>[L([-4,2],[-1.2,2],[-1.2,-2]),L([-.5,-2.6],[-.5,-1.4]),L([-.5,-.6],[-.5,.6]),L([-.5,1.4],[-.5,2.6]),L([-.5,-2],[2,-2],[2,-4]),L([-.5,2],[2,2],[2,4]),L([-.5,0],[2,0],[2,2]),p?tip(1.4,0,1,0):tip(-.45,0,-1,0),
  ...(body?[L([2,-3],[4,-3],[4,3],[2,3]),...(p?[O([3.2,-.7],[4.8,-.7],[4,.7]),L([3.2,.7],[4.8,.7])]:[O([3.2,.7],[4.8,.7],[4,-.7]),L([3.2,-.7],[4.8,-.7])])]:[])];
const GDS=[[-4,2,'G'],[2,-4,'D'],[2,4,'S']];
export const SYMS={
  R:{name:'抵抗',pins:two(4),art:[O([-3,-1],[3,-1],[3,1],[-3,1]),L([-4,0],[-3,0]),L([3,0],[4,0])]},
  C:{name:'コンデンサ',pins:two(2),art:[L([-2,0],[-.4,0]),L([-.4,-1.6],[-.4,1.6]),L([.4,-1.6],[.4,1.6]),L([.4,0],[2,0])]},
  CP:{name:'コンデンサ（極性あり）',pins:two(2,'＋','−'),art:[L([-2,0],[-.4,0]),L([-.4,-1.6],[-.4,1.6]),L([.4,-1.6],[.4,1.6]),L([.4,0],[2,0]),L([-1.7,-1.2],[-.9,-1.2]),L([-1.3,-1.6],[-1.3,-.8])]},
  L:{name:'コイル',pins:two(4),art:[L([-4,0],[-3,0]),...[-2.25,-.75,.75,2.25].map(x=>A(x,0,.75,180,360)),L([3,0],[4,0])]},
  D:{name:'ダイオード',pins:two(3,'A','K'),art:[...tri,L([1,-1],[1,1])]},
  DS:{name:'ショットキーダイオード',pins:two(3,'A','K'),art:[...tri,L([1.5,-.6],[1.5,-1],[1,-1],[1,1],[.5,1],[.5,.6])]},
  DZ:{name:'ツェナーダイオード',pins:two(3,'A','K'),art:[...tri,L([.5,-1],[1,-1],[1,1])]},
  LED:{name:'LED',pins:two(3,'A','K'),art:[...tri,L([1,-1],[1,1]),L([-.4,-1.3],[.5,-2.6]),tip(.8,-3.03,.57,-.82,.8,.34),L([.8,-1.3],[1.7,-2.6]),tip(2,-3.03,.57,-.82,.8,.34)]},
  QN:{name:'NチャネルMOSFET',pins:GDS,art:mos(false,true)},
  QN0:{name:'NチャネルMOSFET（ダイオードなし）',pins:GDS,art:mos(false,false)},
  QP:{name:'PチャネルMOSFET',pins:GDS,art:mos(true,true)},
  NPN:{name:'NPNトランジスタ',pins:[[-4,0,'B'],[2,-4,'C'],[2,4,'E']],art:[L([-4,0],[-1,0]),L([-1,-2],[-1,2]),L([-1,-.8],[2,-2.6],[2,-4]),L([-1,.8],[2,2.6],[2,4]),tip(1.5,2.3,.857,.514)]},
  IC:{name:'IC（四角い箱）',pins:[],art:[]},
  E:{name:'直流電源（電池）',pins:up(3),art:[L([0,-3],[0,-.4]),L([-1.8,-.4],[1.8,-.4]),L([-.9,.4],[.9,.4]),L([0,.4],[0,3])]},
  VS:{name:'直流電源（電圧源）',pins:up(4),art:[ring(0,0,2),L([0,-4],[0,4]),L([.7,-3.1],[1.5,-3.1]),L([1.1,-3.5],[1.1,-2.7])]},
  AC:{name:'交流電源',pins:up(4,'',''),art:[ring(0,0,2),L([0,-4],[0,-2]),L([0,2],[0,4]),[[['M',-1.2,0],['C',-.8,-1.2,-.4,-1.2,0,0],['C',.4,1.2,.8,1.2,1.2,0]],'s']],up:[]},
  PG:{name:'パルス信号源',pins:up(4,'信号','GND'),art:[ring(0,0,2),L([0,-4],[0,-2]),L([0,2],[0,4])],fix:[L([-1.2,.6],[-.6,.6],[-.6,-.7],[.6,-.7],[.6,.6],[1.2,.6])]},
  M:{name:'モータ',pins:up(4,'',''),art:[ring(0,0,2),L([0,-4],[0,-2]),L([0,2],[0,4])],text:'"M"'},
  Z:{name:'負荷',pins:up(4,'',''),art:[O([-4,-2],[4,-2],[4,2],[-4,2]),L([0,-4],[0,-2]),L([0,2],[0,4])],inside:true,ref:'Load'},
  SW:{name:'スイッチ',pins:two(3),art:[L([-3,0],[-1.2,0],[1.1,-1.3]),L([1.2,0],[3,0])]},
  G:{name:'接地',pins:[[0,0,'']],art:[L([0,0],[0,1]),L([-1.5,1],[1.5,1]),L([-1,1.6],[1,1.6]),L([-.5,2.2],[.5,2.2])],net:'GND'},
  FG:{name:'フレーム接続',pins:[[0,0,'']],art:[L([0,0],[0,1]),L([-1.5,1],[1.5,1]),L([-1.5,1],[-2.1,2]),L([0,1],[-.6,2]),L([1.5,1],[.9,2])],net:'FG'},
  N:{name:'名前でつなぐ端子',pins:[[0,0,'']],art:[L([0,0],[0,-1]),L([-1,-1],[1,-1])],ref:'V_CC',named:true},
  T:{name:'端子',pins:[[0,0,'']],art:[ring(0,0,.45,'w')],ref:''},
  I:{name:'電流の矢印',pins:[],art:[L([-2,0],[1.2,0]),tip(2,0,1,0)],ref:'i'},
  V:{name:'電圧の矢印',pins:[],art:[],ref:'V',long:true},
  TXT:{name:'文字',pins:[],art:[],ref:'"Text"'}};
/* ICの箱：左右の足。足の間隔は4目（11 ptの文字が重ならない幅） */
const rows=p=>{const n=k=>p.ic.filter(q=>q.s===k).length;return Math.max(n('l'),n('r'),1)};
export const half=p=>[p.w||6,rows(p)*2];
/* 部品の足と絵（向きを変える前） */
export function shapeOf(p){const t=SYMS[p.t];
  if(p.t==='IC'){const[w,h]=half(p),c={l:0,r:0};return{pins:p.ic.map(q=>[q.s==='l'?-w-2:w+2,-h+2+4*c[q.s]++,q.n]),art:[O([-w,-h],[w,-h],[w,h],[-w,h]),...p.ic.map((q,i)=>{const k=p.ic.slice(0,i).filter(o=>o.s===q.s).length,y=-h+2+4*k,s=q.s==='l'?-1:1;return L([s*w,y],[s*(w+2),y])})]}}
  /* 負荷の箱は、中の文字が横書きなので、向きを変えても横長のままにする */
  if(p.t==='Z'&&p.r%2)return{...t,pins:[[0,-6,''],[0,6,'']],art:[O([-2,-4],[2,-4],[2,4],[-2,4]),L([0,-6],[0,-4]),L([0,4],[0,6])]};
  if(t.long){const n=(p.n||8)/2;return{pins:[],art:[L([0,n],[0,-n+.8]),tip(0,-n,0,-1)]}}
  return t}
export const turnXY=(p,x,y)=>{if(p.m)x=-x;return p.r===1?[-y,x]:p.r===2?[-x,-y]:p.r===3?[y,-x]:[x,y]};
export const T=p=>({feet:p=>shapeOf(p).pins.map(([x,y,n],i)=>{const q=turnXY(p,x,y);return{x:p.x+q[0],y:p.y+q[1],no:i+1,name:n}}),area:p=>{const b=bounds(p);return[p.x+b[0],p.y+b[1],p.x+b[2],p.y+b[3]]}});
export const turned=(p,[d,z])=>[d.map(c=>{const o=[c[0]];for(let i=1;i<c.length;i+=2)o.push(...turnXY(p,c[i],c[i+1]));return o}),z];
/* 記号の外形（中心から） */
export function bounds(p){const s=shapeOf(p);let a=1e9,b=1e9,c=-1e9,d=-1e9;const add=(x,y)=>{a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)};
  for(const q of s.art)for(const m of turned(p,q)[0])for(let i=1;i<m.length;i+=2)add(m[i],m[i+1]);for(const q of s.pins)add(...turnXY(p,q[0],q[1]));return a>c?[-.5,-.5,.5,.5]:[a,b,c,d]}
/* 読み込みの確認 */
const int=(v,a,b,d)=>Number.isFinite(+v)?Math.min(b,Math.max(a,Math.round(+v))):d,str=(v,n)=>String(v??'').slice(0,n),half2=v=>Number.isFinite(+v)?Math.round(Math.min(200,Math.max(-200,+v))*2)/2:0;
export function cleanSym(p,uid){if(!p||!Object.hasOwn(SYMS,p.t))return null;
  const o={k:str(p.k||uid(),60),t:p.t,x:int(p.x,-600,600,0),y:int(p.y,-600,600,0),r:((int(p.r,-9,9,0)%4)+4)%4,ref:str(p.ref,60),val:str(p.val,60)};if(p.m)o.m=true;
  if(p.t==='IC'){o.ic=(Array.isArray(p.ic)?p.ic:[]).slice(0,40).map(q=>({n:str(q?.n,30),s:q?.s==='r'?'r':'l'}));o.w=int(p.w,2,60,6);o.r=0;delete o.m}
  if(SYMS[p.t].long)o.n=int(p.n/2,2,40,4)*2;
  if(Array.isArray(p.l))o.l=[0,1].map(i=>Array.isArray(p.l[i])?[half2(p.l[i][0]),half2(p.l[i][1])]:[0,0]);
  if(Array.isArray(p.o))o.o=p.o.slice(0,40).map(v=>typeof v==='string'?v.slice(0,60):null);
  return o}
