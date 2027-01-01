/* 製作用回路図の計算。画面には触らない。
   sch = {parts:[{k, ref, t, x, y, r, g:グループ}], wires:[{k, a, b, pts, color, note}], tags:[{p, i, name | nc}], near:[[部品, 部品]]：近くに置く組}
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
  if(holes.some(q=>!same(q,A)&&!same(q,B)&&over(best,q)))best=find(A,B,holes,boxes,own)||best;
  return best}

/* 道を探す：長さ、曲がり、部品の上、ほかの線との重なりを足し合わせて、一番軽い道を選ぶ。足の上はまず通らない */
export function find(A,Z,holes,boxes=[],own=[],lines=[]){
  const lo=[0,1].map(k=>Math.min(A[k],Z[k])-24),hi=[0,1].map(k=>Math.max(A[k],Z[k])+24),inn=b=>b[2]>lo[0]&&b[0]<hi[0]&&b[3]>lo[1]&&b[1]<hi[1],B=boxes.filter(inn),O=own.filter(inn);
  const axis=k=>{const c=new Set();for(const v of[A[k],Z[k]])for(let m=-3;m<4;m++)c.add(v+m);for(const b of[...B,...O]){for(const m of[1,2])c.add(Math.floor(b[k])-m).add(Math.ceil(b[k+2])+m)}return[...c].filter(v=>v>=lo[k]&&v<=hi[k]).sort((a,b)=>a-b)},X=axis(0),Y=axis(1);
  const H=holes.filter(q=>!same(q,A)&&!same(q,Z)),sg=lines.flatMap(v=>v.slice(1).map((p,i)=>[Math.min(p[0],v[i][0]),Math.min(p[1],v[i][1]),Math.max(p[0],v[i][0]),Math.max(p[1],v[i][1])]));
  const edge=(x,y,u,v)=>{const a=Math.min(x,u),b=Math.min(y,v),c=Math.max(x,u),d=Math.max(y,v),l=c-a+d-b,mx=(a+c)/2,my=(b+d)/2,at=q=>mx>q[0]&&mx<q[2]&&my>q[1]&&my<q[3];let w=l;
    for(const q of H)if(q[0]>=a&&q[0]<=c&&q[1]>=b&&q[1]<=d)w+=400;if(B.some(at))w+=l*6;if(O.some(at))w+=l*1.5;
    for(const q of sg){const o=a===c?q[0]===q[2]&&q[0]===a&&Math.min(d,q[3])-Math.max(b,q[1]):q[1]===q[3]&&q[1]===b&&Math.min(c,q[2])-Math.max(a,q[0]);if(o>0)w+=o*40}return w};
  const nx=X.length,key=(i,j,d)=>(j*nx+i)*2+d,best=new Map(),from=new Map(),heap=[],push=(c,k)=>{heap.push([c,k]);let i=heap.length-1;while(i){const p=i-1>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},pop=()=>{const r=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let m=i;for(const c of[2*i+1,2*i+2])if(c<heap.length&&heap[c][0]<heap[m][0])m=c;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return r};
  const ia=X.indexOf(A[0]),ja=Y.indexOf(A[1]),iz=X.indexOf(Z[0]),jz=Y.indexOf(Z[1]);for(const d of[0,1]){best.set(key(ia,ja,d),0);push(0,key(ia,ja,d))}
  let end=null;while(heap.length){const[c,k]=pop();if(c>best.get(k))continue;const d=k%2,n=k>>1,i=n%nx,j=(n-i)/nx;if(i===iz&&j===jz){end=k;break}
    for(const[e,f,g]of[[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]){const u=i+e,v=j+f;if(u<0||v<0||u>=nx||v>=Y.length)continue;const t=c+edge(X[i],Y[j],X[u],Y[v])+(g===d?0:4),m=key(u,v,g);if(t<(best.get(m)??1e9)){best.set(m,t);from.set(m,k);push(t,m)}}}
  if(end===null)return null;const o=[];for(let k=end;k!==undefined;k=from.get(k)){const n=k>>1,i=n%nx;o.push([X[i],Y[(n-i)/nx]])}return tidy(o.reverse())}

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
export function avoid(s,set,T){const held=new Set(s.wires.flatMap(w=>[w.a?.w,w.b?.w])),W=inner(s,set),feet=s.parts.flatMap(p=>pinsOf(T(p),p).map((f,i)=>({p:p.k,i,q:[f.x,f.y]}))),holes=feet.map(f=>f.q);
  const turn=(w,f)=>{const on=p=>p.k===w.a?.p||p.k===w.b?.p,b=p=>boxOf(T(p),p);w.pts=f(w.pts,holes,s.parts.filter(p=>!on(p)).map(b),s.parts.filter(on).map(b))};
  for(const w of s.wires)if(!W.has(w.k)&&!held.has(w.k)&&(set.has(w.a?.p)||set.has(w.b?.p)))turn(w,dodge);
  /* 動かした部品に関わる所で、まだ足の上を通っている線は、接点から接点までの区間ごとに道を探し直す */
  const at=(w,f)=>!(w.a?.p===f.p&&w.a.i===f.i)&&!(w.b?.p===f.p&&w.b.i===f.i)&&over(w.pts,f.q);
  const skip=new Set();for(let n=0;n<16;n++){let hit=null;for(const w of s.wires){if(W.has(w.k))continue;const mine=set.has(w.a?.p)||set.has(w.b?.p),f=feet.find(f=>(mine||set.has(f.p))&&!skip.has(f)&&at(w,f));if(f){hit=[w,f];break}}if(!hit)break;
    skip.add(hit[1]);const k=isolate(s,hit[0].k,hit[1].q),w=s.wires.find(w=>w.k===k),A=w.pts[0],Z=w.pts.at(-1);if(!same(A,hit[1].q)&&!same(Z,hit[1].q))turn(w,(v,h,b,o)=>find(A,Z,h,b,o)||v)}
  return s}
/* 選んだ部品と、その間の線と札を複製する。ref(部品, 作った物) が新しい記号を返す */
export function copyMany(s,set,dx,dy,uid,ref){
  const W=inner(s,set),K={},G={},parts=[];for(const p of s.parts)if(set.has(p.k)){const q={...p,k:K[p.k]=uid(),ref:ref(p,parts),x:p.x+dx,y:p.y+dy};if(p.g)q.g=G[p.g]??=uid();parts.push(q)}
  const ws=s.wires.filter(w=>W.has(w.k));for(const w of ws)K[w.k]=uid();const end=q=>q&&(q.p?{p:K[q.p],i:q.i}:{w:K[q.w]});
  return{parts,wires:ws.map(w=>({...structuredClone(w),k:K[w.k],a:end(w.a),b:end(w.b),pts:w.pts.map(q=>[q[0]+dx,q[1]+dy])})),tags:s.tags.filter(g=>set.has(g.p)).map(g=>({...g,p:K[g.p]})),near:(s.near||[]).filter(n=>n.every(k=>set.has(k))).map(n=>n.map(k=>K[k]))}}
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
/* ---------- 線を区切る、つなぎ直す ---------- */
/* 線は一筆ごとの記録だが、選ぶ、消す、色を変えるときは「接点から接点まで」を1区間として扱う */
const nk=()=>'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),size=v=>v.slice(1).reduce((l,p,i)=>l+Math.abs(p[0]-v[i][0])+Math.abs(p[1]-v[i][1]),0);
/* 始点から、点 q に一番近い所までの長さ */
export function along(v,q){let l=0,m=1e9,r=0;for(let i=1;i<v.length;i++){const n=nearest([v[i-1],v[i]],q);if(n.d<m-1e-9){m=n.d;r=l+Math.abs(n.p[0]-v[i-1][0])+Math.abs(n.p[1]-v[i-1][1])}l+=Math.abs(v[i][0]-v[i-1][0])+Math.abs(v[i][1]-v[i-1][1])}return r}
function part(v,a,b){const o=[];let l=0;for(let i=1;i<v.length;i++){const p=v[i-1],q=v[i],n=Math.abs(q[0]-p[0])+Math.abs(q[1]-p[1]),f=d=>[p[0]+Math.sign(q[0]-p[0])*(d-l),p[1]+Math.sign(q[1]-p[1])*(d-l)],x=Math.max(a,l),y=Math.min(b,l+n);if(n&&x<=y){o.push(f(x),f(y))}l+=n}return tidy(o.length?o:[cp(v[0]),cp(v[0])])}
const tied=(s,k)=>s.wires.flatMap(w=>[['a',0],['b',1]].filter(([n])=>w[n]?.w===k).map(([n,e])=>({w,n,q:e?w.pts.at(-1):w.pts[0]})));
function bounds(s,k,d){const w=s.wires.find(w=>w.k===k),L=size(w.pts),J=[...new Set(tied(s,k).map(t=>Math.round(along(w.pts,t.q))))].filter(j=>j>0&&j<L).sort((a,b)=>a-b);let lo=0,hi=L;for(const j of J)if(j<=d&&!(j===d&&j===L))lo=j;else if(j>d){hi=j;break}return[lo,hi,L]}
/* いま触れている区間の形 */
export function section(s,k,q){const w=s.wires.find(w=>w.k===k);if(!w)return null;if(!q)return w.pts;const[a,b]=bounds(s,k,along(w.pts,q));return part(w.pts,a,b)}
/* 始点から d の所で2本に分ける。後ろ側の番号を返す */
function split(s,k,d){const w=s.wires.find(w=>w.k===k),v=w.pts,t=tied(s,k),n={...w,k:nk(),pts:part(v,d,size(v)),a:{w:k},b:w.b};for(const o of t)if(along(v,o.q)>d)o.w[o.n]={w:n.k};w.pts=part(v,0,d);w.b=null;s.wires.push(n);return n.k}
/* 触れている区間だけを、独立した線にする */
export function isolate(s,k,q){if(!q)return k;const w=s.wires.find(w=>w.k===k),[a,b,L]=bounds(s,k,along(w.pts,q));if(b<L)split(s,k,b);return a>0?split(s,k,a):k}
/* 線 k（の端 e）から離れる。そこに付いていた線どうしは、つながったままにする */
function letGo(s,k,q){const t=tied(s,k).filter(o=>!q||same(o.q,q)),by=new Map();for(const o of t){const y=o.q+'';if(!by.has(y))by.set(y,[]);by.get(y).push(o)}for(const g of by.values())g.forEach((o,i)=>{o.w[o.n]=i?{w:g[0].w.k}:null})}
export function removeWire(s,k){const w=s.wires.find(w=>w.k===k);if(!w)return s;
  for(const o of tied(s,k))if(w.a&&same(o.q,w.pts[0])&&w.a.w!==o.w.k)o.w[o.n]={...w.a};else if(w.b&&same(o.q,w.pts.at(-1))&&w.b.w!==o.w.k)o.w[o.n]={...w.b};
  letGo(s,k);s.wires=s.wires.filter(w=>w.k!==k);return s}
/* 触れている区間だけを消す */
export function cut(s,k,q){removeWire(s,isolate(s,k,q));return mend(s)}
/* 部品を消す。1つの足に2本以上の線が集まっていれば、線どうしはつないだまま残す。1本だけなら、最初の接点までを消す */
export function removePart(s,k){const at=new Map();for(const w of s.wires)for(const n of['a','b'])if(w[n]?.p===k){const i=w[n].i;if(!at.has(i))at.set(i,[]);at.get(i).push([w,n])}
  for(const g of at.values())if(g.length>1)g.forEach(([w,n],j)=>{w[n]=j&&w!==g[0][0]?{w:g[0][0].k}:null});
  for(let w;w=s.wires.find(w=>w.a?.p===k||w.b?.p===k);)removeWire(s,isolate(s,w.k,w.a?.p===k?w.pts[0]:w.pts.at(-1)));
  s.parts=s.parts.filter(p=>p.k!==k);s.tags=s.tags.filter(g=>g.p!==k);if(s.near)s.near=s.near.filter(n=>!n.includes(k));return mend(s)}
/* 記録を整える：相手の端に付いた線は足に付け直す、相手に重なった余りは切る、2本だけが出会う端は1本にする */
export function mend(s){
  for(let n=0,go=true;go&&n<400;n++){go=false;const W=new Map(s.wires.map(w=>[w.k,w]));
    for(const w of s.wires)for(const[n,e]of[['a',0],['b',1]]){const u=W.get(w[n]?.w);if(!w[n]?.w)continue;if(!u||u===w){w[n]=null;go=true;continue}
      const E=e?w.pts.at(-1):w.pts[0],r=same(E,u.pts[0])?u.a:same(E,u.pts.at(-1))?u.b:null;if(r){w[n]=r.w===w.k?null:{...r};go=true;continue}
      /* 相手の線の上を通っている余り */
      const v=e?w.pts:[...w.pts].reverse(),P=v.at(-1),Q=v.at(-2),x=Math.sign(Q[0]-P[0]),y=Math.sign(Q[1]-P[1]);let q=P;while(!same(q,Q)&&over(u.pts,[q[0]+x,q[1]+y]))q=[q[0]+x,q[1]+y];
      if(!same(q,P)&&!(v.length===2&&same(q,Q))){const t=tied(s,w.k),o=tidy([...v.slice(0,-1),q]);w.pts=e?o:o.reverse();for(const a of t)if(!over(w.pts,a.q)&&a.w!==u)a.w[a.n]={w:u.k};go=true}}
    if(go)continue;
    for(const w of s.wires)for(const[n,e]of[['a',0],['b',1]]){if(w[n]||go)continue;const E=e?w.pts.at(-1):w.pts[0],t=tied(s,w.k).filter(o=>same(o.q,E));if(t.length!==1)continue;const u=t[0].w,f=t[0].n==='a'?'b':'a';
      if(u===w||u[f]?.w===w.k||u.color!==w.color||(u.note||'')!==(w.note||''))continue;
      const A=e?w.pts:[...w.pts].reverse(),B=t[0].n==='a'?u.pts:[...u.pts].reverse(),p=tidy([...A,...B].map(cp));w.pts=e?p:p.reverse();w[n]=u[f];for(const o of tied(s,u.k))o.w[o.n]={w:w.k};s.wires=s.wires.filter(x=>x!==u);go=true}}
  return s}
/* 黒丸を打つ所：3本以上が集まる接点 */
export function dots(s){const W=new Map(s.wires.map(w=>[w.k,w])),m=new Map();for(const w of s.wires)for(const[q,E]of[[w.a,w.pts[0]],[w.b,w.pts.at(-1)]])if(q?.w){const u=W.get(q.w),k=q.w+E,o=m.get(k)||{q:E,n:u&&(same(E,u.pts[0])||same(E,u.pts.at(-1)))?1:2};o.n++;m.set(k,o)}return[...m.values()].filter(o=>o.n>2).map(o=>o.q)}

/* ---------- 線の途中に部品を入れる、線の端を付け替える ---------- */
export const wired=(s,k,i)=>s.wires.some(w=>[w.a,w.b].some(q=>q?.p===k&&q.i===i));
const common=(a,b)=>{let n=0;for(let d=1;d<size(a);d++)if(over(b,part(a,d,d)[0]))n++;return n};
/* 端を P へ運ぶ2通りの形 */
const reach=(v,P)=>{const a=v.slice(0,-1),N=a.at(-1);return[tidy([...a,[P[0],N[1]],cp(P)]),tidy([...a,[N[0],P[1]],cp(P)])]},back=v=>[...v].reverse();
function seatEnds(s,L,R,A,B,T,own){const holes=s.parts.flatMap(p=>pinsOf(T(p),p).map(f=>[f.x,f.y])),box=s.parts.map(p=>boxOf(T(p),p));
  const cost=v=>size(v)*.05+v.length+holes.filter(q=>!same(q,v[0])&&!same(q,v.at(-1))&&over(v,q)).length*400+box.filter(b=>v.slice(1).some((p,i)=>{const q=v[i];return Math.max(p[0],q[0])>b[0]&&Math.min(p[0],q[0])<b[2]&&Math.max(p[1],q[1])>b[1]&&Math.min(p[1],q[1])<b[3]})).length*2;
  const a=over(L.pts,A)?[part(L.pts,0,along(L.pts,A))]:reach(L.pts,A),b=over(R.pts,B)?[part(R.pts,along(R.pts,B),size(R.pts))]:reach(back(R.pts),B).map(back);
  /* 途中に何も付いていなければ、足や部品をよけた形も候補にする */
  const more=(w,c)=>tied(s,w.k).length?c:[...c,...c.map(v=>{const A=v[0],Z=v.at(-1),on=q=>b=>q[0]>=b[0]-1&&q[0]<=b[2]+1&&q[1]>=b[1]-1&&q[1]<=b[3]+1,own=box.filter(b=>on(A)(b)||on(Z)(b));return dodge(tidy([A,[Z[0],A[1]],Z]),holes,box.filter(b=>!own.includes(b)),own)})];
  const way=(w,o)=>{const A=w===L?w.pts[0]:B,Z=w===L?A0:w.pts.at(-1),on=b=>[A,Z].some(q=>q[0]>=b[0]-1&&q[0]<=b[2]+1&&q[1]>=b[1]-1&&q[1]<=b[3]+1);return find(A,Z,holes,box.filter(b=>!on(b)),box.filter(on),o)},A0=A;
  a.splice(0,a.length,...more(L,a));b.splice(0,b.length,...more(R,b));
  /* 片方を決めてから、もう片方を、それに重ならない道で探す */
  if(!tied(s,L.k).length)for(const q of[...b]){const v=way(L,[q]);if(v)a.push(v)}if(!tied(s,R.k).length)for(const p of[...a]){const v=way(R,[p]);if(v)b.push(v)}
  let m=1e9;const x=[L.pts,R.pts];for(const p of a)for(const q of b){const c=cost(p)+cost(q)+common(p,q)*20;if(c<m){m=c;x[0]=p;x[1]=q}}[L.pts,R.pts]=x}
/* 線 k を q で切り、部品 p の足を間に入れる。2本足の部品は足の間に線を通さず、端子台は同じ足を両側につなぐ */
export function insert(s,k,q,p,i,T){
  const w=s.wires.find(w=>w.k===k),L=size(w.pts);if(L<2)return false;const two=i==null,d=Math.min(L-1,Math.max(1,Math.round(along(w.pts,q)))),C=part(w.pts,d,d)[0];
  let j=i;if(two){const N=part(w.pts,Math.max(0,d-1),d)[0],h=N[1]===C[1],lie=()=>{const f=pinsOf(T(p),p);return f[0].y===f[1].y};if(lie()!==h)p.r=(p.r+1)%4;const f=pinsOf(T(p),p);p.x+=Math.round(C[0]-(f[0].x+f[1].x)/2);p.y+=Math.round(C[1]-(f[0].y+f[1].y)/2);
    const g=pinsOf(T(p),p),far=a=>Math.abs(a.x-N[0])+Math.abs(a.y-N[1]);/* 線の始点に近い足 */i=(h?Math.sign(C[0]-N[0])*(g[0].x-g[1].x):Math.sign(C[1]-N[1])*(g[0].y-g[1].y))<0?0:1;j=1-i}
  const r=split(s,k,d),B=s.wires.find(w=>w.k===r),f=pinsOf(T(p),p);w.b={p:p.k,i};B.a={p:p.k,i:j};seatEnds(s,w,B,[f[i].x,f[i].y],[f[j].x,f[j].y],T);sync(s,T);mend(s);return true}
/* 触れている区間の端（0が始点側）を外し、付け替える準備をする。線の番号を返す */
export function loosen(s,k,q,e){const m=isolate(s,k,q),w=s.wires.find(w=>w.k===m),E=e?w.pts.at(-1):w.pts[0];letGo(s,m,E);w[e?'b':'a']=null;return m}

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
    let k=str(w.k||uid(),40);if(ks.has(k))k=uid();ks.add(k);return{k,a:end(w.a),b:end(w.b),pts,color:WCOL[w.color]?w.color:'黒',...(w.note?{note:str(w.note,30)}:{})}}).filter(Boolean);
  const tg=new Set(),tags=(Array.isArray(s.tags)?s.tags:[]).map(g=>g?.p?{p:str(g.p,40),i:int(g.i,0),...(g.nc?{nc:true}:{name:str(g.name,12)})}:null).filter(g=>{if(!g||!g.nc&&!g.name||tg.has(g.p+':'+g.i))return false;tg.add(g.p+':'+g.i);return true});
  const P=new Set(parts.map(p=>p.k)),pair=new Set(),near=[...(Array.isArray(s.near)?s.near:[]),...(Array.isArray(s.wires)?s.wires:[]).filter(w=>w?.near&&w.a?.p&&w.b?.p).map(w=>[w.a.p,w.b.p])].filter(n=>Array.isArray(n)&&n[0]!==n[1]&&P.has(n[0])&&P.has(n[1])&&!pair.has([...n].sort()+'')&&pair.add([...n].sort()+'')).slice(0,200).map(n=>[n[0],n[1]]);
  return own?mend(sync({parts:own.parts,wires,tags:[]},own.T)):mend(sync({parts,wires,tags,...(near.length?{near}:{})},p=>lib[p.t]))}
