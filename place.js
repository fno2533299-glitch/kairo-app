/* おまかせ配置：回路図の並びをそのまま基板へ縮めて置き、つなぐ線の交差が減るように少しずつ直す。
   ためしに動かして、良くなれば残すことを時間まで繰り返す（焼きなまし法）。だんだん大きな動きをやめていく。
   見ている物（大事な順）：重なり、部品どうしの位置関係と向き（回路図と同じか）、線の交差、パスコンの近さ、端子台が端にあること、線の長さ。
   実際の配線のしやすさや熱は見ていないので、必ず人が直す。 */
import {feet,box} from './parts.js';
import {nets,pinsOf,boxOf} from './sch.js';
import {plug} from './check.js';
import {cells} from './wires.js';
import {hasHole} from './store.js';
export const goal=(S,T)=>S.sch.parts.filter(p=>!T(p).out);
/* 2本の線が交わるか。端が同じ穴なら数えない。a,b = [x0,y0,x1,y1] */
const side=(ax,ay,bx,by,cx,cy)=>Math.sign((bx-ax)*(cy-ay)-(by-ay)*(cx-ax));
export function meet(a,b){
  if(Math.max(a[0],a[2])<Math.min(b[0],b[2])||Math.max(b[0],b[2])<Math.min(a[0],a[2])||Math.max(a[1],a[3])<Math.min(b[1],b[3])||Math.max(b[1],b[3])<Math.min(a[1],a[3]))return false;
  return side(a[0],a[1],a[2],a[3],b[0],b[1])*side(a[0],a[1],a[2],a[3],b[2],b[3])<=0&&side(b[0],b[1],b[2],b[3],a[0],a[1])*side(b[0],b[1],b[2],b[3],a[2],a[3])<=0}
/* 縦と横に引いたときの長さ。まっすぐ届かないと、曲がる手間を足す */
const gap=(a,b)=>{const x=Math.abs(a[0]-b[0]),y=Math.abs(a[1]-b[1]);return x+y+(x&&y?TURN:0)},TURN=2.5;
/* 足を一番短くつなぐ線の組。rail があれば、その高さに通した線へ縦に落としてもよい */
export function tree(p,rail){const n=p.length,d=Array(n).fill(1e9),f=Array(n).fill(0),on=Array(n).fill(false),out=[];let c=0,k=1;if(rail!=null){c=-1;k=0;for(let j=0;j<n;j++){d[j]=Math.abs(p[j][1]-rail);f[j]=-1}}else on[0]=true;
  for(;k<n;k++){let m=1e9,b=-1;for(let j=0;j<n;j++)if(!on[j]){if(c>=0){const e=gap(p[j],p[c]);if(e<d[j]){d[j]=e;f[j]=c}}if(d[j]<m){m=d[j];b=j}}on[b]=true;out.push(f[b]<0?[p[b][0],rail,...p[b]]:[...p[f[b]],...p[b]]);c=b}return out}
/* 何もない帯を縮める。回路図は部品の間が広いので、そのまま縮小すると入らない */
function squeeze(a,gap){const s=[...a].sort((p,q)=>p[0]-q[0]),cut=[];let e=s[0][1];for(const[x,y]of s){if(x-e>gap)cut.push([x,x-e-gap]);e=Math.max(e,y)}return v=>v-cut.reduce((t,[x,w])=>t+(v>=x-1e-6?w:0),0)}
/* fixed = 動かさない部品、wires = 残す配線（足をその穴に入れない）、plans = まっすぐ通す電源とGNDの線の組（[{net, y}] を何通りか）。
   入りきらなければ null。結果の cands に各回の一番良い案、shake に案を少し崩した案を作る関数を付ける */
export async function arrange(S,T,{fixed=[],wires=[],plans=[[]],ms=3600,rounds=Math.max(3,plans.length),tell=()=>{},rnd=Math.random}={}){
  const B=S.board,keep=new Map(fixed.map(p=>[p.k,p])),src=goal(S,T),net=nets(S.sch);
  /* 部品ごとに、4つの向きの足と外形を先に計算しておく */
  const items=[...src.map(p=>({p,t:T(p),s:T(p).span?T(p).pins[1].x:undefined})),...fixed.filter(f=>!src.some(p=>p.k===f.k)).map(p=>({p,t:T(p),s:p.s}))].map((o,n)=>{const q=keep.get(o.p.k),s=q?q.s:o.s,form=[0,1,2,3].map(r=>{const z={...o.p,x:0,y:0,r,s};return{f:feet(o.t,z).map(f=>[f.x,f.y]),b:box(o.t,z)}});
    return{n,k:o.p.k,ref:o.p.ref,t:o.t,type:o.p.t,s,form,lock:!!q,r0:o.p.r||0,x:q?.x||0,y:q?.y||0,r:q?.r||0,plug:plug(o.t)}});
  const free=items.filter(i=>!i.lock);if(!free.length)return[];
  /* 回路図での場所。すき間を縮めてから、基板の大きさに合わせて目標にする */
  const A=new Map(src.map(p=>[p.k,boxOf(T(p),p)])),all=[...A.values()],W=[B.cols,B.rows],map=[0,1].map(k=>{const q=squeeze(all.map(b=>[b[k],b[k+2]]),4),v=all.map(b=>q((b[k]+b[k+2])/2)),lo=Math.min(...v),hi=Math.max(...v);return x=>hi>lo?3+(q(x)-lo)/(hi-lo)*(W[k]-7):W[k]/2});
  let rails=plans[0];
  for(const i of items){const b=A.get(i.k);i.net=i.t.pins.map((_,n)=>b?net(i.k,n):null);i.at=b&&[(b[0]+b[2])/2,(b[1]+b[3])/2];i.goal=b?[map[0](i.at[0]),map[1](i.at[1])]:[W[0]/2,W[1]/2]}
  /* 部品どうしの位置関係。回路図で近い組ほど大事にする */
  const rel=new Map(items.map(i=>[i,[]]));for(const i of items)for(const q of items)if(i!==q&&i.at&&q.at){const x=q.at[0]-i.at[0],y=q.at[1]-i.at[1],d=Math.hypot(x,y)||1,w=(i.plug||q.plug?.8:1)*Math.min(1,16/d);if(w>.1)rel.get(i).push([q,x/d,y/d,w])}
  /* つながり */
  const groups=new Map();for(const i of items)if(i.at)i.t.pins.forEach((_,n)=>{const g=net(i.k,n);if(!groups.has(g))groups.set(g,[]);groups.get(g).push([i,n])});
  const N=[...groups].filter(([,g])=>g.length>1).map(([k,g])=>({k,g,w:g.length>6?.3:.5,e:[]}));
  for(const o of N)if(o.g.some(([i,n])=>/^(g|gate|ゲート)$/i.test(i.t.pins[n].n))||o.g.some(([i,n])=>i.t.pre==='U'&&/出力|out|vo/i.test(i.t.pins[n].n)))o.w=.9;
  /* 近くに置く組：パスコンと、自分で決めた組 */
  const by=new Map(items.map(i=>[i.k,i])),near=[];for(const i of items)for(const b of i.t.bypass||[]){const a=net(i.k,b.a-1),z=net(i.k,b.b-1);for(const q of items)if(q.t.pre==='C'&&q.t.pins.length===2&&q.at){const u=net(q.k,0),v=net(q.k,1),w=!b.v||q.t.name.replace(/\s/g,'').includes(b.v.replace(/\s/g,''))?4:.6;if(u===a&&v===z)near.push([i,b.a-1,q,0,w],[i,b.b-1,q,1,w]);else if(u===z&&v===a)near.push([i,b.b-1,q,0,w],[i,b.a-1,q,1,w])}}
  for(const[a,b]of S.sch.near||[]){const p=by.get(a),q=by.get(b);if(!p||!q)continue;for(let x=0;x<p.t.pins.length;x++)for(let y=0;y<q.t.pins.length;y++)if(net(a,x)===net(b,y))near.push([p,x,q,y,2])}
  N.forEach((o,n)=>{o.n=n});
  const mine=new Map(items.map(i=>[i,{N:N.filter(o=>o.g.some(g=>g[0]===i)),near:near.filter(a=>a[0]===i||a[2]===i),pal:new Set(near.filter(a=>a[4]>=2&&(a[0]===i||a[2]===i)).flatMap(a=>[a[0],a[2]]))}]));
  const foot=(i,n)=>{const f=i.form[i.r].f[n];return[i.x+f[0],i.y+f[1]]},body=i=>{const b=i.form[i.r].b;return[i.x+b[0],i.y+b[1],i.x+b[2],i.y+b[3]]},mid=i=>{const b=i.form[i.r].b;return[i.x+(b[0]+b[2])/2,i.y+(b[1]+b[3])/2]};
  const used=new Set(wires.flatMap(cells).map(c=>c+'')),fits=i=>i.form[i.r].f.every((f,n)=>hasHole(B,i.x+f[0],i.y+f[1])&&!used.has(i.x+f[0]+','+(i.y+f[1]))&&!rails.some(r=>r.y===i.y+f[1]&&r.net!==i.net[n]));
  const walls=B.cut?[[-.5,-.5,1.6,1.6],[B.cols-2.6,-.5,B.cols-.5,1.6],[-.5,B.rows-2.6,1.6,B.rows-.5],[B.cols-2.6,B.rows-2.6,B.cols-.5,B.rows-.5]]:[];
  const press=(a,b,g)=>{const x=Math.min(a[2],b[2])-Math.max(a[0],b[0])+g,y=Math.min(a[3],b[3])-Math.max(a[1],b[1])+g;return x>0&&y>0?Math.min(x,y)*(1+.15*Math.max(x,y)):0};
  const lay=o=>{o.e=tree(o.g.map(([i,n])=>foot(i,n)),o.rail)};
  /* 部品1つぶんの点。線の長さと交差は、別に数える */
  function cost(i,heat){const b=body(i),c0=mid(i),m=mine.get(i);let c=0;
    for(const q of items)if(q!==i){const h=press(b,body(q),m.pal.has(q)?.7:i.t.pre==='U'||q.t.pre==='U'?2:1.4);if(h)c+=(20+40*(1-heat))*h}for(const w of walls)c+=40*press(b,w,0);
    const out=Math.max(0,-.5-b[0])+Math.max(0,-.5-b[1])+Math.max(0,b[2]-B.cols+.5)+Math.max(0,b[3]-B.rows+.5);c+=(i.plug?6:40)*out;
    for(const[q,x,y,w]of rel.get(i)){const d=mid(q),X=d[0]-c0[0],Y=d[1]-c0[1],l=Math.hypot(X,Y)||1;c+=9*w*(1-(X*x+Y*y)/l)}
    for(const[p,x,q,y,w]of m.near){const u=foot(p,x),v=foot(q,y),d=Math.abs(u[0]-v[0])+Math.abs(u[1]-v[1]);c+=w*d+(w>=2&&d>3.6?20*(d-3.6):0)}
    c+=(i.plug?1.2:.8)*Math.hypot(c0[0]-i.goal[0],c0[1]-i.goal[1]);
    if(!i.plug&&i.r!==i.r0)c+=i.t.pins.length>2?40:(i.r+i.r0)%2?9:12;
    /* 端子台は、線を差す口を基板の端へ向ける（向き0 = 下） */
    if(i.plug){const e=[B.rows-.5-b[3],b[0]+.5,b[1]+.5,B.cols-.5-b[2]];c+=i.t.mark==='entry'?16*Math.abs(e[i.r]):4*Math.max(0,Math.min(...e))}
    return c}
  /* 線が、つながっていないICやコイルの上を横切る数。a = 動かした部品（省けば全部） */
  const big=items.filter(i=>i.t.pre==='U'||i.t.pre==='Q'||i.t.pre==='L'),inside=big.map(i=>new Set(N.filter(o=>o.g.some(g=>g[0]===i))));
  const over=(ns,a)=>{let c=0;const s=new Set(ns),m=new Set(a);big.forEach((i,n)=>{const b=body(i),x=[b[0]+.3,b[1]+.3,b[2]-.3,b[3]-.3],d=[[x[0],x[1],x[2],x[3]],[x[0],x[3],x[2],x[1]]];for(const o of N)if((s.has(o)||m.has(i))&&!inside[n].has(o))for(const e of o.e)if(meet(e,d[0])||meet(e,d[1]))c++});return c};
  const X=7,Y=4;
  /* 組 a の線と、全部の線との交差の数 */
  const crosses=a=>{let c=0;const s=new Set(a);for(const o of a)for(const e of o.e)for(const u of N)if(!s.has(u)||u.n>o.n)for(const f of u.e)if(meet(e,f))c++;return c};
  const lines=(a,p=[])=>Y*over(a,p)+a.reduce((s,o)=>s+o.w*o.e.reduce((l,e)=>l+gap([e[0],e[1]],[e[2],e[3]]),0),0)+X*crosses(a);
  const snap=i=>{let best=null,d=1e9;const b=i.form[i.r].b;for(let y=0;y<B.rows;y++)for(let x=0;x<B.cols;x++){const e=Math.hypot(x+(b[0]+b[2])/2-i.goal[0],y+(b[1]+b[3])/2-i.goal[1]);if(e<d){i.x=x;i.y=y;if(fits(i)){d=e;best=[x,y]}}}if(best)[i.x,i.y]=best;return!!best};
  const use=r=>{rails=r;for(const o of N)o.rail=r.find(q=>q.net===o.k)?.y??null};
  const start=()=>{for(const i of free){const b=A.get(i.k);i.r=i.r0;if(i.plug){const e=[B.rows-i.goal[1],i.goal[0],i.goal[1],B.cols-i.goal[0]];i.r=e.indexOf(Math.min(...e))}if(!snap(i)){i.r=(i.r+1)%4;if(!snap(i))return false}}N.forEach(lay);return true};
  const t0=performance.now();let nap=t0,best=null,bc=1e18;
  const set=(i,v)=>{[i.x,i.y,i.r]=v},get=i=>[i.x,i.y,i.r],pick=()=>free[Math.floor(rnd()*free.length)],cands=[];
  const sum=()=>free.reduce((s,i)=>s+cost(i,0),0)/2+lines(N),note=()=>{const c=sum();if(c<bc){bc=c;best={cost:c,rails,pos:free.map(get)}}};
  /* a の部品を動かす f を試し、だめなら戻す */
  const tryOut=(a,f,heat,t)=>{const was=a.map(get),ns=[...new Set(a.flatMap(i=>mine.get(i).N))],es=ns.map(o=>o.e),c0=a.reduce((s,i)=>s+cost(i,heat),0);let l0=null;f();
    if(a.every(fits)){const c1=a.reduce((s,i)=>s+cost(i,heat),0);const roll=-Math.log(1-rnd())*t;if(c1-c0<roll+60){const now=a.map(get);a.forEach((i,n)=>set(i,was[n]));l0=lines(ns,a);a.forEach((i,n)=>set(i,now[n]));ns.forEach(lay);if(c1-c0+lines(ns,a)-l0<roll)return true;ns.forEach((o,n)=>{o.e=es[n]})}}
    a.forEach((i,n)=>set(i,was[n]));return false};
  let steps=0,part=0,round=-1;
  /* 行き詰まりを避けるため、rounds 回やり直して一番良い物を選ぶ */
  while((part=(performance.now()-t0)/ms)<1){const n=Math.floor(part*rounds),f=part*rounds%1;if(n!==round){if(round>=0){note();cands.push(best);best=null;bc=1e18}round=n;use(plans[n%plans.length]);if(!start())return null}
    const heat=1-f,t=9*heat*heat+.1,reach=Math.max(1,Math.round(9*heat));
    for(let n=0;n<60;n++,steps++){const i=pick(),u=rnd();
      if(u<.1&&free.length>1){const q=pick();if(q!==i)tryOut([i,q],()=>{const a=mid(i),b=mid(q),s=(o,c)=>{const g=o.form[o.r].b;o.x=Math.round(c[0]-(g[0]+g[2])/2);o.y=Math.round(c[1]-(g[1]+g[3])/2)};s(i,b);s(q,a)},heat,t)}
      else if(u<.25)tryOut([i],()=>{const c=mid(i);i.r=(i.r+1+Math.floor(rnd()*3))%4;const d=i.form[i.r].b;i.x=Math.round(c[0]-(d[0]+d[2])/2);i.y=Math.round(c[1]-(d[1]+d[3])/2)},heat,t);
      else tryOut([i],()=>{i.x+=Math.round((rnd()*2-1)*reach);i.y+=Math.round((rnd()*2-1)*reach)},heat,t)}
    if(f>.8)note();tell(part);if(performance.now()-nap>30){await new Promise(r=>setTimeout(r));nap=performance.now()}}
  if(round<0){use(plans[0]);if(!start())return null}note();cands.push(best);
  /* 仕上げ：重なりが残っていれば、一番近い空いた所へ */
  const clash=i=>items.some(q=>q!==i&&press(body(i),body(q),0)>0);
  const tidy=()=>{for(let g=0;g<3;g++)for(const i of free)if(clash(i)){const a=get(i);let m=1e18,b=a;for(let r=0;r<4;r++)for(let y=0;y<B.rows;y++)for(let x=0;x<B.cols;x++){set(i,[x,y,r]);if(!fits(i)||clash(i))continue;const c=cost(i,0);if(c<m){m=c;b=[x,y,r]}}set(i,b)}};
  const give=c=>Object.assign(free.map((i,n)=>({k:i.k,ref:i.ref,t:i.type,x:c.pos[n][0],y:c.pos[n][1],r:c.pos[n][2],...(i.s?{s:i.s}:{})})),c);
  const load=c=>{use(c.rails);free.forEach((i,n)=>set(i,c.pos[n]));N.forEach(lay)};
  for(const c of cands){load(c);tidy();N.forEach(lay);c.pos=free.map(get);c.cost=sum();c.cross=crosses(N)}cands.sort((a,b)=>a.cost-b.cost);
  /* 案 c の部品を1つか2つだけ動かす。置けない動きなら null。only = 動かしたい部品の番号 */
  const shake=(c,only)=>{load(c);const part=only?free.filter(i=>only.has(i.k)):[],pool=part.length?part:free,i=rnd()<.7?pool[Math.floor(rnd()*pool.length)]:pick(),q=rnd()<.25?pick():null;for(const o of q&&q!==i?[i,q]:[i]){const u=rnd();if(u<.2&&!o.plug){const m=mid(o);o.r=(o.r+(rnd()<.7?2:1))%4;const d=o.form[o.r].b;o.x=Math.round(m[0]-(d[0]+d[2])/2);o.y=Math.round(m[1]-(d[1]+d[3])/2)}else if(u<.6)o.x+=Math.round((rnd()*2-1)*3);else if(u<.95)o.y+=Math.round((rnd()*2-1)*3);else{o.x+=Math.round((rnd()*2-1)*6);o.y+=Math.round((rnd()*2-1)*6)}
      if(!fits(o))return null}if([i,q].some(o=>o&&clash(o)))return null;N.forEach(lay);return{rails:c.rails,pos:free.map(get),cost:sum(),cross:crosses(N)}};
  return Object.assign(give(cands[0]),{steps,cands,give,shake})}
