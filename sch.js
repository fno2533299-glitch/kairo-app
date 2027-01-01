/* 製作用回路図の計算。画面には触らない。
   sch = {parts:[{k, ref, t, x, y, r, g:グループ}], wires:[{k, a, b, pts, color, note, near}], tags:[{p, i, name | nc}]}
   ・k が基板の部品と同じ物は、同じ部品。
   ・座標は方眼の目。足の間隔（2.54 mm）を方眼2つ分に広げ、足の間に線を通せるようにする。
   ・線の端 a、b は、つながる相手を持つ：{p:部品, i:足} か {w:線}（途中に付く）、どこにも付かなければ null。
     線どうしが交差しても、足の上を通っても、a、b に書いていなければつながらない。 */
import {feet,box} from './parts.js';
import {WCOL} from './wires.js';
export const M=2;
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1],cp=p=>[p[0],p[1]];
export const empty=()=>({parts:[],wires:[],tags:[]});
/* 部品の足と外形（方眼の座標） */
/* 自分で足と外形を計算できる種類（レポート用の記号）は、それを使う */
export const pinsOf=(t,p)=>t.feet?t.feet(p):feet(t,{...p,x:0,y:0}).map(f=>({x:p.x+f.x*M,y:p.y+f.y*M,no:f.no,name:f.name}));
export const boxOf=(t,p)=>{if(t.area)return t.area(p);const[a,b,c,d]=box(t,{...p,x:0,y:0});return[p.x+a*M,p.y+b*M,p.x+c*M,p.y+d*M]};

/* ---------- 線の形 ---------- */
export function tidy(v){
  let o=v.filter((p,i)=>!i||!same(p,v[i-1]));
  for(let i=1;i<o.length-1;)if(o[i-1][0]===o[i][0]&&o[i][0]===o[i+1][0]||o[i-1][1]===o[i][1]&&o[i][1]===o[i+1][1]){o.splice(i,1);if(i<o.length&&same(o[i-1],o[i])){o.splice(i,1)}i=Math.max(1,i-1)}else i++;
  return o.length<2?[o[0],cp(o[0])]:o}
/* 線の上で、点に一番近い所 */
export function nearest(pts,q){let r=null,m=1e9;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],c=(v,k)=>Math.min(Math.max(a[k],b[k]),Math.max(Math.min(a[k],b[k]),v)),p=[c(q[0],0),c(q[1],1)],d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d<m){m=d;r=p}}return{p:r,d:m}}
/* 端 e（0が始点）を q へ。縦横のまま伸び縮みさせる */
export function moveEnd(pts,e,q){
  const v=pts.map(cp);if(!e)v.reverse();const n=v.length,E=v[n-1],N=v[n-2],h=E[1]===N[1]&&!(E[0]===N[0]);q=cp(q);
  if(n===2)v.splice(1,1,...(q[0]===N[0]||q[1]===N[1]?[q]:h?[[q[0],N[1]],q]:[[N[0],q[1]],q]));
  else{if(h)N[1]=q[1];else N[0]=q[0];v[n-1]=q}
  if(!e)v.reverse();return tidy(v)}
/* ペンの跡 → 縦と横だけの線。曲がり角を探し、間の高さや位置は跡に合わせる */
export function ortho(trail,A,B){
  const k=[0,trail.length-1],cut=(i,j)=>{let m=1.1,at=-1;const a=trail[i],b=trail[j],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let q=i+1;q<j;q++){const s=trail[q],d=l<.01?Math.hypot(s[0]-a[0],s[1]-a[1]):Math.abs((b[0]-a[0])*(a[1]-s[1])-(a[0]-s[0])*(b[1]-a[1]))/l;if(d>m){m=d;at=q}}if(at>0){k.push(at);cut(i,at);cut(at,j)}};
  cut(0,trail.length-1);k.sort((a,b)=>a-b);
  const run=[];for(let i=1;i<k.length;i++){const a=trail[k[i-1]],b=trail[k[i]],dx=b[0]-a[0],dy=b[1]-a[1];if(Math.hypot(dx,dy)<.9)continue;const h=Math.abs(dx)>=Math.abs(dy),L=run.at(-1),at=h?(a[1]+b[1])/2:(a[0]+b[0])/2;if(L&&L.h===h)L.at=(L.at+at)/2;else run.push({h,at})}
  if(!run.length)return tidy([A,B[0]===A[0]||B[1]===A[1]?B:[B[0],A[1]],B]);
  if(run.length===1&&A[0]!==B[0]&&A[1]!==B[1])run.push({h:!run[0].h});
  if(run.length===1)return tidy([A,B]);
  const n=run.length,lv=run.map((r,i)=>i===0?(r.h?A[1]:A[0]):i===n-1?(r.h?B[1]:B[0]):Math.round(r.at)),o=[A];
  for(let i=1;i<n;i++)o.push(run[i].h?[lv[i-1],lv[i]]:[lv[i],lv[i-1]]);
  return tidy([...o,B].map(cp))}
export const over=(pts,q)=>nearest(pts,q).d<.01;
/* ほかの足の上や部品の上を通る線は、つながって見えて紛らわしい。よけられる形があれば、それにする。
   holes = 全部の足、boxes = 線の両端ではない部品の外形、own = 両端の部品の外形（なるべくよける） */
export function dodge(pts,holes,boxes=[],own=[]){
  const A=pts[0],B=pts.at(-1),len=v=>v.slice(1).reduce((l,p,i)=>l+Math.abs(p[0]-v[i][0])+Math.abs(p[1]-v[i][1]),0);
  const hit=(v,L)=>L.filter(b=>v.slice(1).some((p,i)=>{const q=v[i];return Math.max(p[0],q[0])>b[0]&&Math.min(p[0],q[0])<b[2]&&Math.max(p[1],q[1])>b[1]&&Math.min(p[1],q[1])<b[3]})).length;
  const bad=v=>holes.filter(q=>!same(q,A)&&!same(q,B)&&over(v,q)).length*9+hit(v,boxes)*4+hit(v,own)*.3;
  if(pts.length>3||!bad(pts))return pts;
  const X=new Set([A[0],B[0]]),Y=new Set([A[1],B[1]]);for(const v of[...X])for(let m=1;m<4;m++){X.add(v-m);X.add(v+m)}for(const v of[...Y])for(let m=1;m<4;m++){Y.add(v-m);Y.add(v+m)}
  for(const b of[...boxes,...own]){X.add(Math.floor(b[0])-1);X.add(Math.ceil(b[2])+1);Y.add(Math.floor(b[1])-2);Y.add(Math.ceil(b[3])+1)}
  const c=[pts,[A,[B[0],A[1]],B],[A,[A[0],B[1]],B],...[...X].map(x=>[A,[x,A[1]],[x,B[1]],B]),...[...Y].map(y=>[A,[A[0],y],[B[0],y],B])];
  /* それでも当たるときは、3回曲がる形も試す */
  if(!c.some(v=>!bad(v)))for(const x of X)for(const y of Y)c.push([A,[x,A[1]],[x,y],[B[0],y],B],[A,[A[0],y],[x,y],[x,B[1]],B]);
  let best=pts,m=1e9;for(const v of c){const t=tidy(v),z=bad(t)*200+len(t)+t.length*3-(v===pts?8:0);if(z<m){m=z;best=t}}
  return best}

/* ---------- 部品や線を動かす ---------- */
/* 途中に付いた線を、相手の線の上へ戻す */
function reattach(s){for(let n=0,go=true;go&&n<30;n++){go=false;for(const w of s.wires)for(const[e,q]of[[0,w.a],[1,w.b]])if(q?.w){const u=s.wires.find(u=>u.k===q.w),E=e?w.pts.at(-1):w.pts[0];if(!u)continue;const r=nearest(u.pts,E);if(r.d>.01){w.pts=moveEnd(w.pts,e,r.p.map(Math.round));go=true}}}return s}
/* 線の端を、足の今の位置に合わせる。相手がなくなった端は外す */
export function sync(s,T){
  const pos={};for(const p of s.parts)pinsOf(T(p),p).forEach((f,i)=>{pos[p.k+':'+i]=[f.x,f.y]});const W=new Set(s.wires.map(w=>w.k));
  for(const w of s.wires)for(const[e,n]of[[0,'a'],[1,'b']]){const q=w[n];if(!q)continue;if(q.w){if(!W.has(q.w)||q.w===w.k)w[n]=null;continue}const P=pos[q.p+':'+q.i];if(!P){w[n]=null;continue}if(!same(P,e?w.pts.at(-1):w.pts[0]))w.pts=moveEnd(w.pts,e,P)}
  s.tags=s.tags.filter(g=>pos[g.p+':'+g.i]);return reattach(s)}
/* 選んだ部品の間だけを結ぶ線。まとめて動かすときに、形を保ったまま付いていく */
export function inner(s,set){const W=new Set(),held=new Set(s.wires.flatMap(w=>[w.a?.w,w.b?.w])),ok=q=>q&&(q.p?set.has(q.p):W.has(q.w));
  for(let go=true;go;){go=false;for(const w of s.wires)if(!W.has(w.k)&&(w.a||w.b)&&(ok(w.a)||!w.a&&!held.has(w.k))&&(ok(w.b)||!w.b&&!held.has(w.k))){W.add(w.k);go=true}}return W}
export function moveMany(s,set,dx,dy,T){
  s=structuredClone(s);const W=inner(s,set),mv=q=>[q[0]+dx,q[1]+dy];for(const p of s.parts)if(set.has(p.k)){p.x+=dx;p.y+=dy}
  for(const w of s.wires)if(W.has(w.k))w.pts=w.pts.map(mv);else for(const[e,q]of[[0,w.a],[1,w.b]])if(q?.w&&W.has(q.w))w.pts=moveEnd(w.pts,e,mv(e?w.pts.at(-1):w.pts[0]));
  return sync(s,T)}
export const movePart=(s,k,dx,dy,T)=>moveMany(s,new Set([k]),dx,dy,T);
/* 動かした後、つながっていない足の上を通るようになった線をよける */
export function avoid(s,set,T){const held=new Set(s.wires.flatMap(w=>[w.a?.w,w.b?.w])),W=inner(s,set),holes=s.parts.flatMap(p=>pinsOf(T(p),p).map(f=>[f.x,f.y]));
  for(const w of s.wires)if(!W.has(w.k)&&!held.has(w.k)&&(set.has(w.a?.p)||set.has(w.b?.p))){const on=p=>p.k===w.a?.p||p.k===w.b?.p,b=p=>boxOf(T(p),p);w.pts=dodge(w.pts,holes,s.parts.filter(p=>!on(p)).map(b),s.parts.filter(on).map(b))}
  return s}
/* 選んだ部品と、その間の線と札を複製する。ref(部品, 作った物) が新しい記号を返す */
export function copyMany(s,set,dx,dy,uid,ref){
  const W=inner(s,set),K={},G={},parts=[];for(const p of s.parts)if(set.has(p.k)){const q={...p,k:K[p.k]=uid(),ref:ref(p,parts),x:p.x+dx,y:p.y+dy};if(p.g)q.g=G[p.g]??=uid();parts.push(q)}
  const ws=s.wires.filter(w=>W.has(w.k));for(const w of ws)K[w.k]=uid();const end=q=>q&&(q.p?{p:K[q.p],i:q.i}:{w:K[q.w]});
  return{parts,wires:ws.map(w=>({...structuredClone(w),k:K[w.k],a:end(w.a),b:end(w.b),pts:w.pts.map(q=>[q[0]+dx,q[1]+dy])})),tags:s.tags.filter(g=>set.has(g.p)).map(g=>({...g,p:K[g.p]}))}}
/* 同じことを、元のデータを書き換えずに手早く行う（たくさんの置き方を試すとき用） */
export function shiftPart(s,k,dx,dy,T){return sync({parts:s.parts.map(p=>p.k===k?{...p,x:p.x+dx,y:p.y+dy}:p),wires:s.wires.map(w=>({...w,pts:w.a?.p===k&&w.b?.p===k?w.pts.map(q=>[q[0]+dx,q[1]+dy]):w.pts})),tags:s.tags},T)}
/* 線の i 番目の辺を、辺と直角にずらす。足に付いた端は足に残す。
   線の途中に付いた端（黒丸）は、相手の線に沿って一緒に動く。この辺に付いているほかの線の黒丸も、一緒に動く */
export function moveSeg(s,k,i,dx,dy){
  s=structuredClone(s);const w=s.wires.find(w=>w.k===k),v=w.pts,h=v[i][1]===v[i+1][1],d=h?[0,dy]:[dx,0],mv=p=>[p[0]+d[0],p[1]+d[1]],o=v.map((p,m)=>m===i||m===i+1?mv(p):cp(p)),side=[v[i],v[i+1]];
  if(i===0&&w.a?.p)o.unshift(cp(v[0]));if(i===v.length-2&&w.b?.p)o.push(cp(v.at(-1)));
  w.pts=tidy(o);
  for(const u of s.wires)for(const[e,q]of[[0,u.a],[1,u.b]])if(q?.w===k){const E=e?u.pts.at(-1):u.pts[0];if(over(side,E)&&over(w.pts,mv(E)))u.pts=moveEnd(u.pts,e,mv(E))}
  return reattach(s)}
export function removePart(s,k){const gone=new Set(s.wires.filter(w=>w.a?.p===k||w.b?.p===k).map(w=>w.k));s.parts=s.parts.filter(p=>p.k!==k);s.tags=s.tags.filter(g=>g.p!==k);for(const w of gone)removeWire(s,w);return s}
export function removeWire(s,k){s.wires=s.wires.filter(w=>w.k!==k);for(const w of s.wires)for(const n of['a','b'])if(w[n]?.w===k)w[n]=null;return s}

/* ---------- つながり ---------- */
export function union(){const up={},find=k=>{up[k]??=k;while(up[k]!==k)k=up[k]=up[up[k]];return k};return{find,join(a,b){up[find(a)]=find(b)}}}
export function nets(s){const u=union();
  for(const w of s.wires)for(const q of[w.a,w.b])if(q)u.join('w:'+w.k,q.w?'w:'+q.w:q.p+':'+q.i);
  for(const g of s.tags)if(g.name)u.join('n:'+g.name,g.p+':'+g.i);
  const r=(p,i)=>u.find(p+':'+i);r.of=k=>u.find('w:'+k);return r}
/* どこにもつながっていない線の端。ほかの線がその端に付いている所や、同じつながりの線に重なる所は数えない */
export function loose(s){const a=s.wires.flatMap(w=>[[w.a,w.pts[0]],[w.b,w.pts.at(-1)]].filter(([e])=>!e).map(([,q])=>({w,q})));if(!a.length)return a;const n=nets(s);
  return a.filter(({w,q})=>!s.wires.some(u=>u!==w&&n.of(u.k)===n.of(w.k)&&over(u.pts,q)))}

/* ---------- 読み込みの確認 ---------- */
const int=(v,d)=>Number.isFinite(+v)?Math.min(600,Math.max(-600,Math.round(+v))):d,str=(v,n)=>String(v??'').slice(0,n);
export function clean(s,lib,uid,own){
  if(!s||typeof s!=='object')return empty();const seen=new Set();
  const parts=(Array.isArray(s.parts)?s.parts:[]).filter(p=>p&&lib[p.t]).slice(0,500).map(p=>{let k=str(p.k||uid(),40);if(seen.has(k))k=uid();seen.add(k);return{k,ref:str(p.ref,8),t:p.t,x:int(p.x,0),y:int(p.y,0),r:((int(p.r,0)%4)+4)%4,...(p.g?{g:str(p.g,40)}:{})}});
  const end=q=>q&&typeof q==='object'?q.w?{w:str(q.w,40)}:q.p?{p:str(q.p,40),i:int(q.i,0)}:null:null,ks=new Set();
  const wires=(Array.isArray(s.wires)?s.wires:[]).slice(0,2000).map(w=>{if(!Array.isArray(w?.pts)||w.pts.length<2)return null;const pts=w.pts.slice(0,60).map(q=>[int(q?.[0],0),int(q?.[1],0)]);for(let i=1;i<pts.length;i++)if(pts[i][0]!==pts[i-1][0]&&pts[i][1]!==pts[i-1][1])return null;
    let k=str(w.k||uid(),40);if(ks.has(k))k=uid();ks.add(k);return{k,a:end(w.a),b:end(w.b),pts,color:WCOL[w.color]?w.color:'黒',...(w.note?{note:str(w.note,30)}:{}),...(w.near?{near:true}:{})}}).filter(Boolean);
  const tg=new Set(),tags=(Array.isArray(s.tags)?s.tags:[]).map(g=>g?.p?{p:str(g.p,40),i:int(g.i,0),...(g.nc?{nc:true}:{name:str(g.name,12)})}:null).filter(g=>{if(!g||!g.nc&&!g.name||tg.has(g.p+':'+g.i))return false;tg.add(g.p+':'+g.i);return true});
  return own?sync({parts:own.parts,wires,tags:[]},own.T):sync({parts,wires,tags},p=>lib[p.t])}
