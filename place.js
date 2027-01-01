/* おまかせ配置：回路図の並びを手がかりに、まだ基板にない部品の置き場所の「たたき台」を作る。
   ためしに動かして、良くなれば残すことを時間まで繰り返す（焼きなまし法）。だんだん大きな動きをやめていく。
   見ているのは、つながる足どうしの長さ、パスコンやゲート配線の近さ、重なり、端子台が端にあること。
   配線のしやすさや熱は見ていないので、必ず人が直す。 */
import {feet,box} from './parts.js';
import {nets,pinsOf,boxOf} from './sch.js';
import {plug} from './check.js';
import {cells} from './wires.js';
import {hasHole} from './store.js';
export const goal=(S,T)=>S.sch.parts.filter(p=>!T(p).out);
/* fixed = 動かさない部品、wires = 残す配線（足をその穴に入れない）。入りきらなければ null */
export async function arrange(S,T,{fixed=[],wires=[],ms=3600,rounds=3,tell=()=>{},rnd=Math.random}={}){
  const B=S.board,keep=new Map(fixed.map(p=>[p.k,p])),src=goal(S,T),net=nets(S.sch);
  /* 部品ごとに、4つの向きの足と外形を先に計算しておく */
  const items=[...src.map(p=>({p,t:T(p),s:T(p).span?T(p).pins[1].x:undefined})),...fixed.filter(f=>!src.some(p=>p.k===f.k)).map(p=>({p,t:T(p),s:p.s}))].map((o,n)=>{const q=keep.get(o.p.k),s=q?q.s:o.s,form=[0,1,2,3].map(r=>{const z={...o.p,x:0,y:0,r,s};return{f:feet(o.t,z).map(f=>[f.x,f.y]),b:box(o.t,z)}});
    return{n,k:o.p.k,ref:o.p.ref,t:o.t,type:o.p.t,s,form,lock:!!q,r0:o.p.r||0,x:q?.x||0,y:q?.y||0,r:q?.r||0,plug:plug(o.t)}});
  const free=items.filter(i=>!i.lock);if(!free.length)return[];
  /* 回路図での真ん中 → 基板の上の目標 */
  const C=new Map(src.map(p=>{const b=boxOf(T(p),p);return[p.k,[(b[0]+b[2])/2,(b[1]+b[3])/2]]})),c=[...C.values()],lo=[0,1].map(k=>Math.min(...c.map(v=>v[k]))),hi=[0,1].map(k=>Math.max(...c.map(v=>v[k]))),W=[B.cols,B.rows],aim=i=>{const v=C.get(i.k);return v?[0,1].map(k=>hi[k]>lo[k]?3+(v[k]-lo[k])/(hi[k]-lo[k])*(W[k]-7):W[k]/2):[W[0]/2,W[1]/2]};
  for(const i of items)i.goal=aim(i);
  /* つながり。GNDのように足が多い組は、どこでも落とせるので軽く見る */
  const groups=new Map();for(const i of items)if(C.has(i.k))i.t.pins.forEach((_,n)=>{const g=net(i.k,n);if(!groups.has(g))groups.set(g,[]);groups.get(g).push([i,n])});
  const N=[...groups.values()].filter(g=>g.length>1).map(g=>({g,w:g.length>7?.35:g.length>4?.8:1}));
  for(const o of N)if(o.g.some(([i,n])=>/^(g|gate|ゲート)$/i.test(i.t.pins[n].n))||o.g.some(([i,n])=>i.t.pre==='U'&&/出力|out|vo/i.test(i.t.pins[n].n)))o.w=2.5;
  /* 近くに置く組：パスコンと、自分で決めた組 */
  const by=new Map(items.map(i=>[i.k,i])),near=[];for(const i of items)for(const b of i.t.bypass||[]){const a=net(i.k,b.a-1),z=net(i.k,b.b-1);for(const q of items)if(q.t.pre==='C'&&q.t.pins.length===2&&C.has(q.k)){const u=net(q.k,0),v=net(q.k,1),w=!b.v||q.t.name.replace(/\s/g,'').includes(b.v.replace(/\s/g,''))?7:2;if(u===a&&v===z)near.push([i,b.a-1,q,0,w],[i,b.b-1,q,1,w]);else if(u===z&&v===a)near.push([i,b.b-1,q,0,w],[i,b.a-1,q,1,w])}}
  for(const[a,b]of S.sch.near||[]){const p=by.get(a),q=by.get(b);if(!p||!q)continue;for(let x=0;x<p.t.pins.length;x++)for(let y=0;y<q.t.pins.length;y++)if(net(a,x)===net(b,y))near.push([p,x,q,y,4])}
  const mine=new Map(items.map(i=>[i,{N:N.filter(o=>o.g.some(g=>g[0]===i)),near:near.filter(a=>a[0]===i||a[2]===i)}]));
  const foot=(i,n)=>{const f=i.form[i.r].f[n];return[i.x+f[0],i.y+f[1]]},body=i=>{const b=i.form[i.r].b;return[i.x+b[0],i.y+b[1],i.x+b[2],i.y+b[3]]};
  const used=new Set(wires.flatMap(cells).map(c=>c+'')),fits=i=>i.form[i.r].f.every(f=>hasHole(B,i.x+f[0],i.y+f[1])&&!used.has(i.x+f[0]+','+(i.y+f[1])));
  const walls=B.cut?[[-.5,-.5,1.6,1.6],[B.cols-2.6,-.5,B.cols-.5,1.6],[-.5,B.rows-2.6,1.6,B.rows-.5],[B.cols-2.6,B.rows-2.6,B.cols-.5,B.rows-.5]]:[];
  /* 一番短くつなぐ長さ（縦＋横） */
  function tree(g){const p=g.map(([i,n])=>foot(i,n)),d=p.map(()=>1e9);let l=0,c=0;const on=p.map(()=>false);on[0]=true;for(let k=1;k<p.length;k++){let m=1e9,b=-1;for(let j=0;j<p.length;j++)if(!on[j]){const e=Math.abs(p[j][0]-p[c][0])+Math.abs(p[j][1]-p[c][1]);if(e<d[j])d[j]=e;if(d[j]<m){m=d[j];b=j}}l+=m;on[b]=true;c=b}return l}
  const press=(a,b,g)=>{const x=Math.min(a[2],b[2])-Math.max(a[0],b[0])+g,y=Math.min(a[3],b[3])-Math.max(a[1],b[1])+g;return x>0&&y>0?Math.min(x,y)*(1+.15*Math.max(x,y)):0};
  function cost(i,heat){const b=body(i),m=mine.get(i);let c=0;
    for(const q of items)if(q!==i){const h=press(b,body(q),i.t.pre==='U'||q.t.pre==='U'?2:1.4);if(h)c+=(20+40*(1-heat))*h}for(const w of walls)c+=40*press(b,w,0);
    const out=Math.max(0,-.5-b[0])+Math.max(0,-.5-b[1])+Math.max(0,b[2]-B.cols+.5)+Math.max(0,b[3]-B.rows+.5);c+=(i.plug?6:40)*out;
    for(const o of m.N)c+=tree(o.g)*o.w;for(const[p,x,q,y,w]of m.near){const u=foot(p,x),v=foot(q,y);const d=Math.hypot(u[0]-v[0],u[1]-v[1]);c+=w*(Math.abs(u[0]-v[0])+Math.abs(u[1]-v[1]))+(w>2&&d>3.6?30*(d-3.6):0)}
    /* 向きも、なるべく回路図に合わせる */
    if(!i.plug&&i.r!==i.r0)c+=i.t.pins.length>2?10:(i.r+i.r0)%2?1.5:3;
    c+=(i.plug?.6:1.9)*Math.hypot((b[0]+b[2])/2-i.goal[0],(b[1]+b[3])/2-i.goal[1]);
    /* 端子台は、線を差す口を基板の端へ向ける（向き0 = 下） */
    if(i.plug){const e=[B.rows-.5-b[3],b[0]+.5,b[1]+.5,B.cols-.5-b[2]];c+=i.t.mark==='entry'?4*Math.abs(e[i.r]):3*Math.max(0,Math.min(...e))}
    return c}
  /* 最初は目標の近くの、足が穴に入る所へ */
  const snap=i=>{let best=null,d=1e9;const b=i.form[i.r].b;for(let y=0;y<B.rows;y++)for(let x=0;x<B.cols;x++){const e=Math.hypot(x+(b[0]+b[2])/2-i.goal[0],y+(b[1]+b[3])/2-i.goal[1]);if(e<d){i.x=x;i.y=y;if(fits(i)){d=e;best=[x,y]}}}if(best)[i.x,i.y]=best;return!!best};
  for(const i of free){i.r=i.plug?1:i.r0;if(!snap(i)){i.r=(i.r+1)%4;if(!snap(i))return null}}
  const t0=performance.now();let nap=t0;
  let best=null,bc=1e18;const note=()=>{const c=free.reduce((s,i)=>s+cost(i,0),0);if(c<bc){bc=c;best=free.map(i=>[i.x,i.y,i.r])}};
  const pick=()=>free[Math.floor(rnd()*free.length)],set=(i,v)=>{[i.x,i.y,i.r]=v},get=i=>[i.x,i.y,i.r];let steps=0,all=0,f=0;
  /* 行き詰まりを避けるため、rounds 回やり直して一番良い物を選ぶ */
  while((all=(performance.now()-t0)/ms)<1){f=all*rounds%1;
    const heat=1-f,T0=14*heat*heat+.15,reach=Math.max(1,Math.round(14*heat));
    for(let n=0;n<150;n++,steps++){const i=pick(),a=get(i),u=rnd();
      if(u<.12&&free.length>1){const q=pick();if(q===i)continue;const z=get(q),c0=cost(i,heat)+cost(q,heat);[i.x,i.y]=z;[q.x,q.y]=a;if(!fits(i)||!fits(q)||rnd()>=Math.exp((c0-cost(i,heat)-cost(q,heat))/T0)){set(i,a);set(q,z)}continue}
      const c0=cost(i,heat);if(u<.35){const b=i.form[i.r].b,cx=i.x+(b[0]+b[2])/2,cy=i.y+(b[1]+b[3])/2;i.r=(i.r+1+Math.floor(rnd()*3))%4;const d=i.form[i.r].b;i.x=Math.round(cx-(d[0]+d[2])/2);i.y=Math.round(cy-(d[1]+d[3])/2)}
      else{i.x+=Math.round((rnd()*2-1)*reach);i.y+=Math.round((rnd()*2-1)*reach)}
      if(!fits(i)||rnd()>=Math.exp((c0-cost(i,heat))/T0))set(i,a)}
    if(f>.6)note();tell(all);if(performance.now()-nap>30){await new Promise(r=>setTimeout(r));nap=performance.now()}}
  note();free.forEach((i,n)=>set(i,best[n]));
  /* 仕上げ：重なりが残っていれば、一番近い空いた所へ */
  const clash=i=>items.some(q=>q!==i&&press(body(i),body(q),0)>0);for(let g=0;g<3;g++)for(const i of free)if(clash(i)){const a=get(i);let m=1e18,b=a;for(let r=0;r<4;r++)for(let y=0;y<B.rows;y++)for(let x=0;x<B.cols;x++){set(i,[x,y,r]);if(!fits(i)||clash(i))continue;const c=cost(i,0);if(c<m){m=c;b=[x,y,r]}}set(i,b)}
  return Object.assign(free.map(i=>({k:i.k,ref:i.ref,t:i.type,x:i.x,y:i.y,r:i.r,...(i.s?{s:i.s}:{})})),{steps,wire:N.reduce((l,o)=>l+tree(o.g),0),clash:free.filter(clash).length})}
