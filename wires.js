/* 裏の配線、つながり、部品の重なり。座標は穴の番号（0から）。
   線 = {k, kind, pts:[[x,y],…], color, g}。裸の線は縦か横だけで、通った穴すべてに触れる。 */
import {U,PITCH,shape,feet,turnAt} from './parts.js';
export const KINDS={bare:'裸の線・はんだ',ins:'被覆線',jump:'表のジャンパ線'};
export const WCOL={赤:'#d8352a',黒:'#15181b',青:'#2f6fd0',黄:'#e9b91e',緑:'#2e9e54',白:'#f2f2ee'};
const at=v=>(v+.5)*U,key=(x,y)=>x+','+y;

/* 線が触れる穴 */
export function cells(w){
  if(w.kind!=='bare')return[w.pts[0],w.pts.at(-1)];
  const o=[w.pts[0]];for(let i=1;i<w.pts.length;i++){const[a,b]=w.pts[i-1],[c,d]=w.pts[i],n=Math.max(Math.abs(c-a),Math.abs(d-b));for(let q=1;q<=n;q++)o.push([a+(c-a)*q/n,b+(d-b)*q/n])}
  return o}
/* a から b への道。裸の線は、先に動かした向き（h か v）で1回だけ曲がる */
export function route(kind,a,b,first){
  if(kind!=='bare'||a[0]===b[0]||a[1]===b[1])return[a,b];
  return first==='v'?[a,[a[0],b[1]],b]:[a,[b[0],a[1]],b]}
export const length=w=>w.pts.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-w.pts[i][0],p[1]-w.pts[i][1]),0)*PITCH;
export function dist(w,p){let m=1e9;for(let i=1;i<w.pts.length;i++){const a=w.pts[i-1],b=w.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.min(1,Math.max(0,((p.x-a[0])*dx+(p.y-a[1])*dy)/(dx*dx+dy*dy||1)));m=Math.min(m,Math.hypot(a[0]+t*dx-p.x,a[1]+t*dy-p.y))}return m}

/* tint = つながりの色（裸の線のふちに付ける）、thru = 反対の面から透かして見せる */
export function drawWire(w,{on=false,ghost=false,tint=null,thru=false}={}){
  const d='M'+w.pts.map(p=>at(p[0])+' '+at(p[1])).join('L'),bare=w.kind==='bare',c=bare?'#f3f6f8':WCOL[w.color]||WCOL.赤,ends=[w.pts[0],w.pts.at(-1)];
  const P=(col,wd,x='')=>`<path d="${d}" fill="none" stroke="${col}" stroke-width="${wd}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  if(thru)return P(bare?tint||'#c9d2d9':c,bare?2.7:1.9,`opacity=".88"${bare?'':' stroke-dasharray="4 2.5"'}`);
  if(ghost)return P(c,1.8,'stroke-dasharray="4 3" opacity=".9"');
  return(on?P('var(--hot)',9):'')+P(bare?tint||'#2b3035':w.color==='黒'?'#c9ced3':'#0c0e10',bare?6:4.8)+P(c,bare?tint?2.4:3.8:3.2)+ends.map(p=>`<circle cx="${at(p[0])}" cy="${at(p[1])}" r="${bare?3.6:3}" fill="#f3f6f8" stroke="#2b3035" stroke-width=".8"/>`).join('')}

/* つながりの組：穴 → 同じ組の穴の一覧 */
export function nets(wires){
  const up={},find=k=>{while(up[k]!==k)k=up[k]=up[up[k]];return k};
  for(const w of wires){let a=null;for(const[x,y]of cells(w)){const k=key(x,y);up[k]??=k;if(a)up[find(k)]=find(a);else a=k}}
  return(x,y)=>{const k=key(x,y);if(!(k in up))return[[x,y]];const r=find(k);return Object.keys(up).filter(q=>find(q)===r).map(q=>q.split(',').map(Number))}}

/* ---------- 重なり ---------- */
function solids(t,p){
  const q=shape(t,p),[x,y,w,h]=q.body,T=(a,b)=>turnAt(t,p,a,b),R=(a,b,c,d)=>{const u=T(a,b),v=T(c,d);return[Math.min(u[0],v[0]),Math.min(u[1],v[1]),Math.max(u[0],v[0]),Math.max(u[1],v[1])]};
  const o=[{r:R(x,y,x+w,y+h),round:t.body.shape==='round'&&Math.abs(w-h)<.01}];
  if(t.span)o.push({r:R(0,-.12,q.span,.12)});
  for(const f of feet(t,p))o.push({r:[f.x-.2,f.y-.2,f.x+.2,f.y+.2]});
  return o}
function cross(a,b){
  const m=.12,x0=Math.max(a.r[0],b.r[0]),y0=Math.max(a.r[1],b.r[1]),x1=Math.min(a.r[2],b.r[2]),y1=Math.min(a.r[3],b.r[3]);if(x1-x0<=m||y1-y0<=m)return null;
  const C=s=>[(s.r[0]+s.r[2])/2,(s.r[1]+s.r[3])/2,(s.r[2]-s.r[0])/2];
  if(a.round&&b.round){const p=C(a),q=C(b);if(Math.hypot(p[0]-q[0],p[1]-q[1])>p[2]+q[2]-m)return null}
  else if(a.round||b.round){const c=C(a.round?a:b),s=(a.round?b:a).r,dx=c[0]-Math.min(s[2],Math.max(s[0],c[0])),dy=c[1]-Math.min(s[3],Math.max(s[1],c[1]));if(Math.hypot(dx,dy)>c[2]-m)return null}
  return[x0,y0,x1,y1]}
export function overlaps(parts,T){
  const s=parts.map(p=>solids(T(p),p)),out=[];
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){let best=null,A=0;
    for(const a of s[i])for(const b of s[j]){const r=cross(a,b);if(r){const z=(r[2]-r[0])*(r[3]-r[1]);if(z>A){A=z;best=r}}}
    if(best){const f=feet(T(parts[i]),parts[i]),g=feet(T(parts[j]),parts[j]);out.push({a:parts[i],b:parts[j],r:best,same:f.some(u=>g.some(v=>u.x===v.x&&u.y===v.y))})}}
  return out}

/* ---------- 読み込みの確認 ---------- */
export function cleanWire(w,uid,inside){
  if(!w||!KINDS[w.kind]||!Array.isArray(w.pts)||w.pts.length<2||w.pts.length>50)return null;
  const pts=w.pts.map(p=>[Math.round(+p?.[0]),Math.round(+p?.[1])]);if(pts.some(p=>!p.every(Number.isFinite)))return null;
  if(w.kind==='bare'){for(let i=1;i<pts.length;i++)if(pts[i][0]!==pts[i-1][0]&&pts[i][1]!==pts[i-1][1])return null}
  const o={k:String(w.k||uid()).slice(0,40),kind:w.kind,pts:w.kind==='bare'?pts:[pts[0],pts.at(-1)],...(w.kind==='bare'?{}:{color:WCOL[w.color]?w.color:'赤'}),...(w.g?{g:String(w.g).slice(0,40)}:{})};
  return!inside||cells(o).every(p=>inside(p[0],p[1]))?o:null}
