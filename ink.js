/* 手書きの用紙：ペン、消しゴム、直線補正、近くの線へのつなぎ、ぐしゃぐしゃ消し、取り消し。
   線の形と色の決まりは slide.js に書いてある。変化は onChange、onFinger、onJoin で知らせる。 */
import {INKS,hi,kind,tag,D,onSeg,solid,away,pickLine,slide} from './slide.js';
export {INKS};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function createInk({canvas,paper,onChange,onFinger,onJoin,onPick=()=>{}}){
let ink=[],ptool='pen',pw=2.6,fix='hold',finger=true,join=true,scrub=true,dbl=true,dot=null,color=0,pen=null,stroke=null,penSeen=false,W=0,H=0;const pastInk=[],futureInk=[],touches=new Set();
const cv=canvas,hv=document.createElement('canvas');hv.className='hl';cv.before(hv);
const top=cv.getContext('2d'),low=hv.getContext('2d');let c=top;
const use=k=>{c=hi(k)?low:top;c.strokeStyle=INKS[k][1];c.lineCap=c.lineJoin='round'};
function sizeInk(){const w=paper.clientWidth,h=paper.clientHeight;if(!w||(w===W&&h===H))return;W=w;H=h;const d=Math.min(devicePixelRatio||1,2);for(const x of[top,low]){x.canvas.width=w*d;x.canvas.height=h*d;x.setTransform(d,0,0,d,0,0)}redraw()}
function piece(s,i){const a=s[i-1],b=s[i],z=s[i-2]||a;c.lineWidth=b[2];c.beginPath();c.moveTo((z[0]+a[0])/2,(z[1]+a[1])/2);c.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);c.stroke()}
function tail(s){const n=s.length,a=s[n-2]||s[0],b=s[n-1];c.lineWidth=b[2];c.beginPath();c.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);c.lineTo(b[0]+.01,b[1]);c.stroke()}
function redraw(){top.clearRect(0,0,W,H);low.clearRect(0,0,W,H);for(const s of ink){use(kind(s));for(let i=1;i<s.length;i++)piece(s,i);tail(s)}frame();if(pen)use(pen.k)}
function pt(e,r){const p=e.pointerType==='pen'&&e.pressure>0?.45+e.pressure*1.3:1,w=hi(pen.k)?pw*6:pw*p,l=stroke?.at(-1);return[e.clientX-r.left,e.clientY-r.top,l?l[2]*.6+w*.4:w]}
function near(s,x,y,R){for(let i=0;i<s.length;i++){const a=s[Math.max(0,i-1)],b=s[i],dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1);if(Math.hypot(a[0]+t*dx-x,a[1]+t*dy-y)<R)return true}return false}
function wipe(e,r){const x=e.clientX-r.left,y=e.clientY-r.top,n=ink.filter(s=>!near(s,x,y,Math.max(12,s[0][2]/2)));if(n.length!==ink.length){ink=n;redraw()}}
/* 直線補正：角のある線を見つけ、ほぼ水平、垂直な辺をそろえる。曲線なら null */
const ang=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]), bend=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function axis(a,b,deg){const t=Math.tan(deg*Math.PI/180),x=Math.abs(b[0]-a[0]),y=Math.abs(b[1]-a[1]);return y<=x*t?'h':x<=y*t?'v':''}
function straighten(s){
  const n=s.length;if(n<3)return null;
  const run=[0];for(let i=1;i<n;i++)run.push(run[i-1]+D(s[i],s[i-1]));const L=run[n-1];if(L<24)return null;
  const xs=s.map(p=>p[0]),ys=s.map(p=>p[1]),size=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)),eps=Math.max(5,size*.045);
  /* 閉じた図形が外枠をほぼ埋めていれば長方形（丸なら約0.79） */
  if(D(s[0],s[n-1])<Math.max(14,L*.1)){const at=(l,f)=>[...l].sort((a,b)=>a-b)[Math.round((n-1)*f)],x0=at(xs,.06),x1=at(xs,.94),y0=at(ys,.06),y1=at(ys,.94);let A=0;for(let i=0;i<n;i++){const p=s[i],q=s[(i+1)%n];A+=p[0]*q[1]-q[0]*p[1]}
    const f=Math.abs(A/2)/((x1-x0)*(y1-y0)||1);if(f>.88&&Math.min(x1-x0,y1-y0)>8){const g=(1-Math.sqrt(Math.min(1,f)))/2,w=s.reduce((a,p)=>a+p[2],0)/n,a=x0+g*(x1-x0),b=x1-g*(x1-x0),c=y0+g*(y1-y0),d=y1-g*(y1-y0),v=[[a,c,w],[b,c,w],[b,d,w],[a,d,w],[a,c,w]];v.closed=true;return v}}
  let k=[0,n-1];const cut=(i,j)=>{let m=0,at=-1;const a=s[i],b=s[j],l=D(a,b);for(let q=i+1;q<j;q++){const d=l<1?D(s[q],a):Math.abs((b[0]-a[0])*(a[1]-s[q][1])-(a[0]-s[q][0])*(b[1]-a[1]))/l;if(d>m){m=d;at=q}}if(m>eps){k.push(at);cut(i,at);cut(at,j)}};
  cut(0,n-1);k.sort((a,b)=>a-b);
  const hook=Math.max(8,L*.06);while(k.length>2&&run[k[1]]-run[k[0]]<hook)k.shift();while(k.length>2&&run[k.at(-1)]-run[k.at(-2)]<hook)k.pop();
  if(k.length>14)return null;
  /* 辺のふくらみから、辺自体がどれだけ曲がっているかを出す。角の曲がりと同じくらいなら曲線とみなす */
  const near1=l=>{let i=0;while(i<n-1&&run[i]<l)i++;return i};
  const bow=(I,J)=>{const d=run[J]-run[I];let i=near1(run[I]+d*.22),j=near1(run[J]-d*.22);if(j-i<2){i=I;j=J}
    const a=s[i],b=s[j],l=D(a,b)||1;let t=0;for(let q=i+1;q<=j;q++){const x=(s[q][0]+s[q-1][0])/2,y=(s[q][1]+s[q-1][1])/2;t+=(run[q]-run[q-1])*((b[0]-a[0])*(a[1]-y)-(a[0]-x)*(b[1]-a[1]))/l}
    return Math.abs(12*t/(run[j]-run[i])/l)*d/(run[j]-run[i])};
  for(let i=1;i<k.length-1;){const t=bend(ang(s[k[i-1]],s[k[i]]),ang(s[k[i]],s[k[i+1]]));
    if(t<.35){k.splice(i,1);continue}if((bow(k[i-1],k[i])+bow(k[i],k[i+1]))/2>t*.4)return null;i++}
  if(k.slice(1).some((b,i)=>bow(k[i],b)>.8))return null;
  const w=s.reduce((a,p)=>a+p[2],0)/n,v=k.map(i=>[s[i][0],s[i][1],w]),m=v.length,ax=v.slice(1).map((b,i)=>axis(v[i],b,10));
  const closed=m>3&&D(v[0],v[m-1])<Math.max(14,L*.08);
  if(closed&&m===5&&ax[0]&&ax[0]===ax[2]&&ax[1]===ax[3]&&ax[0]!==ax[1]){const[a,,c]=v;v[1]=ax[0]==='h'?[c[0],a[1],w]:[a[0],c[1],w];v[3]=ax[0]==='h'?[a[0],c[1],w]:[c[0],a[1],w];v[4]=[...a]}
  else{for(let i=1;i<m;i++){if(ax[i-1]==='h')v[i][1]=v[i-1][1];if(ax[i-1]==='v')v[i][0]=v[i-1][0]}if(closed)v[m-1]=[...v[0]]}
  v.closed=closed;return v}
/* ---------- 近くの線へつなぐ ---------- */
const JOIN=16;                                                       /* 端なら16 px、線の途中なら約13 pxまで（iPadで約3 mm） */
const lines=()=>ink.filter(s=>!hi(kind(s)));                              /* 蛍光ペンにはつなげない */
function closest(p){let best=null,d=JOIN;const L=lines();
  for(const s of L)for(const q of[s[0],s[s.length-1]]){const e=D(p,q);if(e<d){d=e;best=[q[0],q[1]]}}
  if(best)return best;d=JOIN*.8;
  for(const s of L)for(let i=1;i<s.length;i++){const q=onSeg(s[i-1],s[i],p),e=D(p,q);if(e<d){d=e;best=q}}
  return best}
/* 書き始めの26 pxをなめらかに寄せる */
function warp(s,t){const dx=t[0]-s[0][0],dy=t[1]-s[0][1];let r=0;return s.map((p,i)=>{if(i)r+=D(p,s[i-1]);const f=Math.max(0,1-r/26);return[p[0]+dx*f*f,p[1]+dy*f*f,p[2]]})}
/* まっすぐにした線の終わりを、近くの線に付ける。水平と垂直はなるべく保つ */
function endJoin(v){
  v.hit=false;
  const n=v.length,a=v[n-2],b=v[n-1],h=a[1]===b[1],w=a[0]===b[0],k=h?0:1;
  if(h||w){let best=null,d=JOIN;const c=a[1-k];
    for(const s of lines())for(let i=1;i<s.length;i++){const p=s[i-1],q=s[i],u=p[1-k]-c,z=q[1-k]-c;if(u*z>0||u===z)continue;const x=p[k]+(q[k]-p[k])*u/(u-z),e=Math.abs(x-b[k]);if(e<d){d=e;best=x}}
    if(best!==null){b[k]=best;v.hit=true;return v}}
  const c=closest(b);if(!c)return v;v.hit=true;
  if(!h&&!w){b[0]=c[0];b[1]=c[1]}
  else if(n===2&&!v.held){a[1-k]=b[1-k]=c[1-k];b[k]=c[k]}
  else if(Math.abs(c[1-k]-b[1-k])<=3){b[0]=c[0];b[1]=c[1]}
  else v.hit=false;
  return v}
function fit(s){
  const v=straighten(s);if(!v||v.closed||!join||hi(pen.k))return v;
  if(pen?.joined){const ax=v.slice(1).map((b,i)=>v[i][1]===b[1]?'h':v[i][0]===b[0]?'v':'');v[0][0]=pen.target[0];v[0][1]=pen.target[1];v.held=true;for(let i=1;i<v.length;i++){if(ax[i-1]==='h')v[i][1]=v[i-1][1];if(ax[i-1]==='v')v[i][0]=v[i-1][0]}}
  return endJoin(v)}

/* ---------- ぐしゃぐしゃに書いた所を消す ---------- */
function isScrub(s){
  if(!scrub||hi(pen.k)||!ink.length||s.length<12)return false;
  const o=[s[0]];let L=0;for(let i=1;i<s.length;i++){L+=D(s[i],s[i-1]);if(D(s[i],o[o.length-1])>=6)o.push(s[i])}
  const xs=s.map(p=>p[0]),ys=s.map(p=>p[1]),size=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));if(L<90||L<size*2.6)return false;
  let t=0;for(let i=2;i<o.length;i++)t+=bend(ang(o[i-2],o[i-1]),ang(o[i-1],o[i]));if(t<Math.PI*5)return false;      /* 向きを何度も変えている */
  const X=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let n=0;                                              /* すでにある線を3回以上横切っている */
  for(const q of ink)for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i];for(let j=1;j<o.length;j++){const c=o[j-1],d=o[j];if(X(a,b,c)*X(a,b,d)<0&&X(c,d,a)*X(c,d,b)<0&&++n>=3)return deep(s)}}
  return false}
/* 消したい線は、ぐしゃぐしゃの真ん中を通る。縁だけに触れているなら、図形の中を塗っているとみなす */
function deep(s){
  const h=hull(s),W=Math.max(...h.map(p=>p[0]))-Math.min(...h.map(p=>p[0])),H=Math.max(...h.map(p=>p[1]))-Math.min(...h.map(p=>p[1])),lim=Math.min(W,H)/4;let l=0;
  const d=p=>{let m=1e9;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length],x=((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/(D(a,b)||1);if(x<m)m=x}return m};
  for(const q of ink)for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i],L=D(a,b),n=Math.max(1,Math.ceil(L/2));for(let j=0;j<n;j++)if(d([a[0]+(b[0]-a[0])*(j+.5)/n,a[1]+(b[1]-a[1])*(j+.5)/n])>lim){l+=L/n;if(l>6)return true}}
  return false}
function hull(s){const p=s.map(q=>[q[0],q[1]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),X=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=l=>{const h=[];for(const q of l){while(h.length>1&&X(h[h.length-2],h[h.length-1],q)<=0)h.pop();h.push(q)}h.pop();return h};return[...half(p),...half(p.reverse())]}
function cutOut(area){
  const h=hull(area),inn=p=>{let out=false;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length];if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])<0){out=true;if(D(onSeg(a,b,p),p)<3)return true}}return!out};
  return ink.flatMap(s=>{
    const q=[[s[0],true]];for(let i=1;i<s.length;i++){const a=s[i-1],b=s[i],n=Math.ceil(D(a,b)/2);for(let j=1;j<n;j++)q.push([[a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n,b[2]],false]);q.push([b,true])}
    const m=q.map(p=>inn(p[0]));if(!m.includes(true))return[s];
    const runs=[];let r=null;q.forEach((p,i)=>{if(m[i]){r=null;return}if(!r)runs.push(r=[]);r.push(p)});
    return runs.map(r=>r.filter((p,i)=>p[1]||i===0||i===r.length-1).map(p=>p[0])).filter(r=>r.slice(1).reduce((l,p,i)=>l+D(p,r[i]),0)>3).map(r=>tag(r,kind(s)))})}

/* ---------- 囲んで選ぶ ---------- */
let sel=new Set(),pad=14;                                              /* 選んだ線の番号（ink の順） */
const area=()=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const i of sel)for(const p of ink[i]){const w=p[2]/2;a=Math.min(a,p[0]-w);b=Math.min(b,p[1]-w);c=Math.max(c,p[0]+w);d=Math.max(d,p[1]+w)}return[a-pad,b-pad,c+pad,d+pad]};
const choose=a=>{const n=sel.size;sel=new Set(a);if(n||sel.size)onPick(sel.size)};
const shift=(s,x,y)=>tag(s.map(p=>[p[0]+x,p[1]+y,p[2]]),kind(s));
function frame(){if(!sel.size)return;const[a,b,c,d]=area();top.save();top.setLineDash([7,5]);top.lineWidth=2;top.strokeStyle='#e2401b';top.strokeRect(a,b,c-a,d-b);top.fillStyle='#e2401b14';top.fillRect(a,b,c-a,d-b);top.restore()}
function loop(q){redraw();top.save();top.setLineDash([7,5]);top.lineWidth=2;top.strokeStyle='#e2401b';top.fillStyle='#e2401b14';top.beginPath();q.forEach((p,i)=>i?top.lineTo(p[0],p[1]):top.moveTo(p[0],p[1]));top.fill();top.stroke();top.restore()}
/* 線の長さの6割より多くが囲みの中にあれば選ぶ。囲まずに突いたときは、一番近い線を選ぶ */
function caught(q){
  const X=q.map(p=>p[0]),Y=q.map(p=>p[1]);
  if(Math.max(...X)-Math.min(...X)<12&&Math.max(...Y)-Math.min(...Y)<12){let r=-1,m=18;ink.forEach((s,i)=>{const d=away(s,q[0]);if(d<m){m=d;r=i}});return r<0?[]:[r]}
  const inn=p=>{let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++)if(q[i][1]>p[1]!==q[j][1]>p[1]&&p[0]<(q[j][0]-q[i][0])*(p[1]-q[i][1])/(q[j][1]-q[i][1])+q[i][0])c=!c;return c};
  return ink.flatMap((s,k)=>{let n=0,h=0;for(let i=0;i<s.length;i++){const a=s[Math.max(0,i-1)],b=s[i],m=Math.max(1,Math.ceil(D(a,b)/6));for(let j=1;j<=m;j++){n++;if(inn([a[0]+(b[0]-a[0])*j/m,a[1]+(b[1]-a[1])*j/m]))h++}}return h>n*.6?[k]:[]})}
/* 選んだ線を動かす。用紙の外へ全部は出さない */
function carry(from,x,y){const[a,b,c,d]=from.box;x=clamp(x,30-c,W-30-a);y=clamp(y,30-d,H-30-b);return from.ink.map((s,i)=>sel.has(i)?shift(s,x,y):s)}

/* ずらしている線に色を敷く */
function glow(q){top.save();top.strokeStyle='#e2401b';top.lineCap=top.lineJoin='round';top.globalAlpha=.5;top.lineWidth=9;top.beginPath();q.forEach((p,i)=>i?top.lineTo(p[0],p[1]):top.moveTo(p[0],p[1]));top.stroke();top.restore()}
const under=document.createElement('canvas');
function show(s){c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);c.drawImage(under,0,0);c.restore();use(pen.k);for(let i=1;i<s.length;i++)piece(s,i);tail(s)}
let still=0,rest=null;
function wait(e){clearTimeout(still);rest=[e.clientX,e.clientY];still=setTimeout(()=>{
  if(!pen||pen.erase||pen.line||!stroke)return;if(isScrub(stroke))return;const v=fit(stroke);if(!v)return;
  pen.raw=stroke;pen.line=v;redraw();under.width=cv.width;under.height=cv.height;under.getContext('2d').drawImage(c.canvas,0,0);stroke=solid(v);show(stroke);if(v.hit)onJoin()},450)}
cv.addEventListener('pointerdown',e=>{
  if(e.button>0&&e.button!==5)return;
  /* 指が2本以上なら描かない（2本指でトンと触れる操作に使う）。描き始めの点も取り消す */
  if(e.pointerType==='touch'){touches.add(e.pointerId);if(touches.size>1){if(pen?.type==='touch'&&performance.now()-pen.t<300){clearTimeout(still);ink=pen.before;stroke=pen=null;redraw()}return}}
  if(e.pointerType==='pen'&&!penSeen){penSeen=true;setFinger(false)}
  if(e.pointerType==='touch'&&!finger)return;
  if(pen){if(e.pointerType!=='pen'||pen.type==='pen')return;clearTimeout(still);ink=pen.before;stroke=null;redraw()}
  try{cv.setPointerCapture(e.pointerId)}catch{}
  const r=cv.getBoundingClientRect();pen={id:e.pointerId,type:e.pointerType,t:performance.now(),k:color,r,before:ink,erase:ptool==='erase'||e.button===5};
  if(ptool==='lasso'&&!pen.erase){stroke=null;const p=[e.clientX-r.left,e.clientY-r.top],b=sel.size&&area();
    if(b&&p[0]>b[0]&&p[0]<b[2]&&p[1]>b[1]&&p[1]<b[3])pen.carry={ink,box:b,p};else{choose([]);pen.loop=[p];redraw()}return}
  if(sel.size)choose([]);
  if(ptool==='move'&&!pen.erase){stroke=null;const p=[e.clientX-r.left,e.clientY-r.top],g=pickLine(ink,p);pen.move=g?{...slide(ink,g),p}:{};if(g)glow(pen.move.at([0,0]).path);return}
  if(pen.erase)wipe(e,r);else{stroke=null;stroke=[pt(e,r)];pen.target=join&&!hi(pen.k)?closest(stroke[0]):null;pen.run=0;use(pen.k);tail(stroke);if(fix==='hold')wait(e)}
});
cv.addEventListener('pointermove',e=>{
  if(!pen||pen.id!==e.pointerId)return;
  if(pen.loop){const p=[e.clientX-pen.r.left,e.clientY-pen.r.top];if(D(p,pen.loop.at(-1))>2){pen.loop.push(p);loop(pen.loop)}return}
  if(pen.carry){const m=pen.carry,x=e.clientX-pen.r.left-m.p[0],y=e.clientY-pen.r.top-m.p[1];if(!m.go&&Math.hypot(x,y)<4)return;m.go=true;ink=carry(m,x,y);redraw();return}
  if(pen.move){const m=pen.move;if(!m.at)return;const d=[e.clientX-pen.r.left-m.p[0],e.clientY-pen.r.top-m.p[1]];if(!m.go&&Math.hypot(...d)<5)return;m.go=true;const n=m.at(d);ink=n.ink;redraw();glow(n.path);return}
  if(pen.line){const v=pen.line;if(v.closed||(!pen.adj&&Math.hypot(e.clientX-rest[0],e.clientY-rest[1])<8))return;pen.adj=true;
    const a=v.at(-2),b=[e.clientX-pen.r.left,e.clientY-pen.r.top,a[2]],x=axis(a,b,5);if(x==='h')b[1]=a[1];if(x==='v')b[0]=a[0];v[v.length-1]=b;if(join&&!hi(pen.k)){const was=v.hit;endJoin(v);if(v.hit&&!was)onJoin()}stroke=solid(v);show(stroke);return}
  if(!pen.erase&&fix==='hold'&&Math.hypot(e.clientX-rest[0],e.clientY-rest[1])>(e.pointerType==='pen'?4:7))wait(e);
  const all=e.getCoalescedEvents?.()||[];
  for(const q of all.length?all:[e]){
    if(pen.erase){wipe(q,pen.r);continue}
    const p=pt(q,pen.r),l=stroke.at(-1);if(Math.hypot(p[0]-l[0],p[1]-l[1])<.6)continue;stroke.push(p);piece(stroke,stroke.length-1);
    /* 30 px描いたら線とみなし、書き始めを近くの線へ寄せる（短い文字には効かない） */
    pen.run+=D(p,l);if(pen.target&&!pen.joined&&pen.run>30){pen.joined=true;onJoin();stroke=warp(stroke,pen.target);redraw();for(let i=1;i<stroke.length;i++)piece(stroke,i)}}
  if(!pen.erase)tail(stroke);
});
/* 線のない所をペンで2回続けて突いたら「戻す」。文字の点や接続点と間違えないよう、近くに線があるときは数えない */
function knock(){
  const s=stroke,t=performance.now();if(!dbl||pen.type!=='pen'||!s||t-pen.t>260||s.some(p=>D(p,s[0])>5)||pen.line){dot=null;return false}
  const p=s[0],was=dot;if(ink.some(q=>q!==was?.s&&away(q,p)<20)){dot=null;return false}
  if(was&&pen.t-was.t<450&&D(was.p,p)<20&&ink.at(-1)===was.s){dot=null;stroke=pen=null;ink=pastInk.pop();futureInk.splice(0,Infinity,...was.future);redraw();if(pastInk.length)step(pastInk,futureInk);else onChange();return true}
  dot={s:tag(s,pen.k),p,t,future:[...futureInk]};return false}
const lift=e=>{if(!pen||pen.id!==e.pointerId)return;clearTimeout(still);
  if(pen.loop){const q=pen.loop;dot=pen=null;if(e.type!=='pointercancel')choose(caught(q));redraw();return}
  if(pen.move||pen.carry){if(e.type==='pointercancel')ink=pen.before;else if(ink!==pen.before){pastInk.push(pen.before);futureInk.length=0}dot=pen=null;redraw();onChange();return}
  if(e.type!=='pointercancel'&&!pen.erase&&knock())return;
  if(stroke&&!pen.erase&&!pen.line&&e.type!=='pointercancel'&&isScrub(stroke)){const n=cutOut(stroke);
    if(n.length!==ink.length||n.some((s,i)=>s!==ink[i])){pastInk.push(pen.before,[...pen.before,tag(stroke,pen.k)]);futureInk.length=0;ink=n;stroke=null;pen=null;redraw();onChange();return}}
  if(stroke&&fix==='auto'&&!pen.erase&&!pen.line){const v=fit(stroke);if(v){pen.raw=stroke;pen.line=v;stroke=solid(v);if(v.hit)onJoin()}}
  if(e.type==='pointercancel'&&!pen.erase&&pen.type==='touch'){stroke=null;redraw()}
  if(stroke&&!pen.erase)ink=[...ink,tag(stroke,pen.k)];
  if(ink!==pen.before){pastInk.push(pen.before);if(pen.raw&&stroke)pastInk.push([...pen.before,tag(pen.raw,pen.k)]);futureInk.length=0;if(pen.raw)redraw()}
  stroke=null;pen=null;onChange()};
for(const t of['pointerup','pointercancel'])cv.addEventListener(t,e=>{touches.delete(e.pointerId);lift(e)});
for(const t of['touchstart','touchmove'])cv.addEventListener(t,e=>e.preventDefault(),{passive:false});
function setFinger(v){finger=v;onFinger(v)}
const step=(from,to)=>{if(!from.length||pen)return;choose([]);to.push(ink);ink=from.pop();redraw();onChange()};
return{
  size:sizeInk,
  get data(){return ink},
  load(a){clearTimeout(still);choose([]);pen=null;stroke=null;pastInk.length=futureInk.length=0;ink=a;redraw()},
  set(k,v){if(k==='ptool'){ptool=v;if(sel.size){choose([]);redraw()}}if(k==='width')pw=+v;if(k==='color')color=INKS[v]?+v:0;if(k==='fix')fix=v;if(k==='join')join=v;if(k==='scrub')scrub=v;if(k==='dbl')dbl=v},
  setFinger,
  /* 選んだ線を消す、少しずらして複製する */
  cut(){if(!sel.size||pen)return;pastInk.push(ink);futureInk.length=0;ink=ink.filter((_,i)=>!sel.has(i));choose([]);redraw();onChange()},
  copy(){if(!sel.size||pen)return;pastInk.push(ink);futureInk.length=0;const n=ink.length,[a,b,c,d]=area(),x=c+26<W?26:-26,y=d+26<H?26:-26;ink=[...ink,...[...sel].map(i=>shift(ink[i],x,y))];choose(ink.slice(n).map((_,i)=>n+i));redraw();onChange()},
  clear(){if(!ink.length)return;choose([]);pastInk.push(ink);futureInk.length=0;ink=[];redraw();onChange()},
  undo(){step(pastInk,futureInk)},redo(){step(futureInk,pastInk)},
  get canUndo(){return pastInk.length>0},get canRedo(){return futureInk.length>0}};
}
