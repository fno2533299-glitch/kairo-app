/* おまかせ配線：回路図のつながりを、裏の面に縦と横の線で引く。
   1つの穴は1つのつながりだけが使える。通れない所は、被覆線でまっすぐ飛び越える。
   全部のつながりを一度引き、ぶつかった所の値段を上げて引き直すことを、ぶつからなくなるまで繰り返す。
   太さ、電流、熱、ノイズは見ていないので、必ず人が見直す。 */
import {feet} from './parts.js';
import {nets} from './sch.js';
import {cells} from './wires.js';
import {hasHole} from './store.js';
const HOP=11,BEND=1.6,DX=[1,0,-1,0],DY=[0,1,0,-1];
/* 電源とGNDのつながりを見分ける。{gnd, plus:[上にある順]} */
export function powers(S,T){
  const n=nets(S.sch),g=new Map(),on=new Map();for(const p of S.sch.parts)T(p).pins.forEach((q,i)=>{const k=n(p.k,i);if(!g.has(k))g.set(k,{k,name:[],src:0,y:[],c:0});const o=g.get(k),N=q.n.trim();if(!T(p).out)o.c++;o.y.push(p.y);o.name.push(N);if(T(p).out&&T(p).pins.length===2){if(/^[−\-]$|^GND$/i.test(N))o.src=-1;else if(/^[＋+]$/.test(N))o.src=1}});
  const a=[...g.values()].filter(o=>o.c>1),by=(x,y)=>y.c-x.c,gnd=(a.filter(o=>o.src<0).sort(by)[0]||a.filter(o=>o.name.some(v=>/^(GND|VSS|[−\-])$/i.test(v))).sort(by)[0])?.k;
  /* 回路図で一番上を通る線の高さ */
  const top=new Map();for(const w of S.sch.wires)for(let i=1;i<w.pts.length;i++)if(w.pts[i][1]===w.pts[i-1][1]&&Math.abs(w.pts[i][0]-w.pts[i-1][0])>12){const k=n.of(w.k);top.set(k,Math.min(top.get(k)??1e9,w.pts[i][1]))}
  const plus=a.filter(o=>o.k!==gnd&&(o.src>0||o.c>2&&o.name.some(v=>/^(VCC|VDD|V\+|VIN)$/i.test(v)))).sort((x,y)=>(top.get(x.k)??Math.min(...x.y))-(top.get(y.k)??Math.min(...y.y))).slice(0,2).map(o=>o.k);return{gnd,plus}}
/* 短くつなぎたい足の組（穴の番号）：ICとパスコン、「近くに置く」と決めた組 */
function pairsOf(S,T,net){const W=S.board.cols,on=new Map(S.parts.map(p=>[p.k,feet(T(p),p).map(f=>f.y*W+f.x)])),out=[],xy=(a,b)=>Math.hypot(a%W-b%W,Math.floor(a/W)-Math.floor(b/W)),sch=S.sch.parts.filter(p=>on.has(p.k));
  for(const p of sch)for(const b of T(p).bypass||[]){const A=net(p.k,b.a-1),Z=net(p.k,b.b-1),P=on.get(p.k);let m=1e9,r=null;
    for(const q of sch)if(T(q).pre==='C'&&T(q).pins.length===2){const s=net(q.k,0)===A&&net(q.k,1)===Z?0:net(q.k,0)===Z&&net(q.k,1)===A?1:-1,Q=on.get(q.k);if(s<0||b.v&&!T(q).name.replace(/\s/g,'').includes(b.v.replace(/\s/g,'')))continue;const d=xy(P[b.a-1],Q[s])+xy(P[b.b-1],Q[1-s]);if(d<m){m=d;r=[[P[b.a-1],Q[s]],[P[b.b-1],Q[1-s]]]}}if(r&&m<24)out.push(...r)}
  for(const[a,b]of S.sch.near||[]){const P=on.get(a),Q=on.get(b);if(!P||!Q)continue;const best=new Map();P.forEach((u,i)=>Q.forEach((v,j)=>{const k=net(a,i);if(k===net(b,j)){const d=xy(u,v);if(!best.has(k)||d<best.get(k)[0])best.set(k,[d,u,v])}}));for(const[d,u,v]of best.values())if(d<12)out.push([u,v])}
  return out}
/* S の部品の置き場所と、残す配線 S.wires をもとに、足りない線を作る。rails = [{net, y}] まっすぐ通す線 */
export function route(S,T,{rails=[],tries=9}={}){
  const B=S.board,W=B.cols,H=B.rows,Z=W*H,id=(x,y)=>y*W+x,net=nets(S.sch),inS=new Map(S.sch.parts.map(p=>[p.k,p]));
  /* 穴の持ち主：-1 空き、-2 使えない、0以上 つながりの番号 */
  const own=new Int16Array(Z).fill(-1);for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!hasHole(B,x,y))own[id(x,y)]=-2;
  const N=[],num=new Map(),size=new Map();for(const p of S.parts)if(inS.has(p.k))T(p).pins.forEach((_,i)=>{const k=net(p.k,i);size.set(k,(size.get(k)||0)+1)});
  const at=k=>{if(!num.has(k)){num.set(k,N.length);N.push({k,n:N.length,feet:[],base:[],comps:[],pairs:[],first:[],paths:[],cells:new Set(),rail:null})}return N[num.get(k)]};
  for(const p of S.parts)feet(T(p),p).forEach((f,i)=>{const c=id(f.x,f.y),k=inS.has(p.k)?net(p.k,i):null;if(!k||size.get(k)<2)own[c]=-2;else{const o=at(k);own[c]=o.n;o.feet.push(c)}});
  /* 残す配線：同じ組につながっている穴を、そのつながりの物にする */
  const up=new Int32Array(Z).map((_,i)=>i),find=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i},kept=new Set();
  for(const w of S.wires){const c=cells(w).map(q=>id(q[0],q[1]));for(const q of c){up[find(q)]=find(c[0]);kept.add(q)}}
  {const o=new Map();for(const q of kept)if(own[q]>=0)o.set(find(q),own[q]);for(const q of kept)if(own[q]===-1)own[q]=o.get(find(q))??-2;for(const q of kept)if(own[q]>=0)N[own[q]].base.push(q)}
  for(const o of N){const m=new Map();for(const q of new Set([...o.feet,...o.base])){const r=find(q);if(!m.has(r))m.set(r,[]);m.get(r).push(q)}o.comps=[...m.values()]}
  for(const[a,b]of pairsOf(S,T,net)){const u=own[a],v=own[b];if(u>=0&&u===v&&a!==b)N[u].pairs.push([a,b])}
  for(const r of rails){const o=num.has(r.net)&&N[num.get(r.net)];if(!o)continue;const c=[];for(let x=0;x<W;x++)if(own[id(x,r.y)]!==-2)c.push(id(x,r.y));if(c.length<W-4||c.some(q=>own[q]>=0&&own[q]!==o.n))continue;o.rail={y:r.y,c};for(const q of c)own[q]=o.n}
  const occ=new Int16Array(Z),hist=new Float32Array(Z);let press=.6,hard=false;
  /* ---- 一番安い道を探す。状態 = 穴×8（裏を4方向へ進む、被覆線で4方向へ飛ぶ） ---- */
  const D=new Float32Array(Z*8),P=new Int32Array(Z*8),seen=new Int32Array(Z*8),goal=new Int32Array(Z);let stamp=0,heapV=new Float32Array(1<<16),heapS=new Int32Array(1<<16),hn=0;
  const push=(v,s)=>{let i=hn++;if(hn>=heapV.length){const a=new Float32Array(hn*2),b=new Int32Array(hn*2);a.set(heapV);b.set(heapS);heapV=a;heapS=b}while(i){const p=i-1>>1;if(heapV[p]<=v)break;heapV[i]=heapV[p];heapS[i]=heapS[p];i=p}heapV[i]=v;heapS[i]=s};
  const pop=()=>{const s=heapS[0],v=heapV[--hn],e=heapS[hn];let i=0;for(;;){let c=2*i+1;if(c>=hn)break;if(c+1<hn&&heapV[c+1]<heapV[c])c++;if(heapV[c]>=v)break;heapV[i]=heapV[c];heapS[i]=heapS[c];i=c}heapV[i]=v;heapS[i]=e;return s};
  function search(o,from){stamp++;hn=0;const n=o.n,fee=c=>own[c]===n?.6:own[c]!==-1?1e9:occ[c]?(hard?1e9:1+hist[c]+press*6*occ[c]):1+hist[c];
    const relax=(s,d,p)=>{if(seen[s]===stamp&&D[s]<=d)return;seen[s]=stamp;D[s]=d;P[s]=p;push(d,s)};
    for(const c of from)for(let d=0;d<4;d++){relax(c*8+d,0,-1);relax(c*8+4+d,HOP,-1)}
    while(hn){const v=heapV[0],s=pop();if(v>D[s]+1e-4)continue;const c=s>>3,d=s&3,fly=s&4;if(!fly&&goal[c]===stamp)return s;const x=c%W,y=(c-x)/W,nx=x+DX[d],ny=y+DY[d];
      if(nx>=0&&ny>=0&&nx<W&&ny<H){const e=id(nx,ny);if(fly)relax(e*8+4+d,D[s]+.3,s);else{const f=fee(e);if(f<1e8)relax(e*8+d,D[s]+f,s)}}
      if(fly){const f=fee(c);if(f<1e8)for(let k=0;k<4;k++)relax(c*8+k,D[s]+f,s)}   /* 降りる */
      else for(let k=1;k<4;k+=2){relax(c*8+((d+k)&3),D[s]+BEND,s);relax(c*8+4+((d+k)&3),D[s]+HOP,s)}
      if(!fly)relax(s|4,D[s]+HOP,s)}
    return-1}
  const mark=(o,c,v)=>{for(const q of c)if(own[q]!==o.n){if(v>0){if(!o.cells.has(q)){o.cells.add(q);occ[q]++}}else if(o.cells.delete(q))occ[q]--}};
  const rip=o=>{mark(o,[...o.cells],-1);o.paths=[]};
  /* on から、comps のどれかへ1本引く。届いた組を on に加える */
  function join(o,on,comps){for(const c of comps)for(const q of c)goal[q]=stamp+1;                       /* search が stamp を1つ進める */
    let s=search(o,on);if(s<0){/* 縦横では届かない：被覆線で斜めに渡す */let m=1e9,b=null;for(const q of on)for(const[i,c]of comps.entries())for(const e of c){const l=Math.hypot(q%W-e%W,(q-q%W)/W-(e-e%W)/W);if(l<m&&l>0){m=l;b=[q,e,i]}}if(!b)return false;o.paths.push([{fly:true,c:[b[0],b[1]]}]);on.push(...comps.splice(b[2],1)[0]);return true}
    const end=s>>3,seq=[];while(s>=0){seq.push([s>>3,!!(s&4)]);s=P[s]}seq.reverse();
    /* 同じ面を進む区間に分ける。飛んでいる間の穴は使わない */
    const path=[];let cur=null;for(const[c,f]of seq){if(!cur||cur.fly!==f){const a=cur?.c.at(-1);cur={fly:f,c:a!==undefined&&a!==c?[a]:[]};path.push(cur)}if(cur.c.at(-1)!==c)cur.c.push(c)}
    const use=[];for(const g of path)if(g.fly)g.c=[g.c[0],g.c.at(-1)];
    const real=path.filter(g=>g.c.length>1&&g.c[0]!==g.c.at(-1));for(const g of real)use.push(...g.c);o.paths.push(real);mark(o,use,1);on.push(...use);
    const i=comps.findIndex(c=>c.includes(end));if(i<0)return false;on.push(...comps.splice(i,1)[0]);return true}
  function lay(o){let comps=o.comps.map(c=>[...c]);
    if(o.rail){const r=new Set(o.rail.c),hit=comps.filter(c=>c.some(q=>r.has(q)));comps=[[...o.rail.c,...hit.flat()],...comps.filter(c=>!hit.includes(c))]}
    const on=comps.shift();while(comps.length)if(!join(o,on,comps))break}
  const clash=()=>{const bad=new Set();for(const o of N)for(const q of o.cells)if(occ[q]>1)bad.add(o);return bad};
  const order=[...N].sort((a,b)=>(b.rail?1:0)-(a.rail?1:0)||a.comps.length-b.comps.length);
  /* パスコンなど近くに置く組を最初に短くつなぎ、その線は動かさない */
  hard=true;for(const o of order)for(const[a,b]of o.pairs){const i=o.comps.find(c=>c.includes(a)),j=o.comps.find(c=>c.includes(b));if(!i||!j||i===j||!join(o,i,[j]))continue;o.comps=o.comps.filter(c=>c!==j);o.first.push(...o.paths);for(const q of o.cells){own[q]=o.n;occ[q]=0}o.cells.clear();o.paths=[]}hard=false;
  for(const o of order)lay(o);
  for(let t=0;t<tries;t++){const bad=clash();if(!bad.size)break;press*=1.7;for(let q=0;q<Z;q++)if(occ[q]>1)hist[q]+=.8;for(const o of order)if(bad.has(o)){rip(o);lay(o)}}
  hard=true;for(const o of[...clash()].sort((a,b)=>b.comps.length-a.comps.length)){if(![...o.cells].some(q=>occ[q]>1))continue;rip(o);lay(o)}
  hist.fill(0);for(let t=0;t<2;t++)for(const o of order){rip(o);lay(o)}
  /* ---- 線にする ---- */
  const xy=c=>[c%W,(c-c%W)/W],wires=[];let hops=0,bends=0,len=0;
  for(const o of N){const touch=[];for(const p of[...o.first,...o.paths])for(const g of p){let a=g.c.map(xy);if(!g.fly){a=a.filter((q,i)=>!i||i===a.length-1||(q[0]-a[i-1][0])!==(a[i+1][0]-q[0])||(q[1]-a[i-1][1])!==(a[i+1][1]-q[1]));bends+=a.length-2}else hops++;for(let i=1;i<a.length;i++)len+=Math.hypot(a[i][0]-a[i-1][0],a[i][1]-a[i-1][1]);touch.push(...(g.fly?g.c:[g.c[0],g.c.at(-1)]));wires.push({net:o.k,kind:g.fly?'ins':'bare',pts:a})}
    /* まっすぐ通した線は、使っている所だけ残す */
    if(o.rail){const r=new Set(o.rail.c),x=[...touch,...o.feet,...o.base].filter(q=>r.has(q)).map(q=>q%W),a=Math.min(...x),b=Math.max(...x);if(b>a){wires.unshift({net:o.k,kind:'bare',pts:[[a,o.rail.y],[b,o.rail.y]],rail:true});len+=b-a}}}
  return{wires,hops,bends,len,score:hops*9+bends*1.3+len*.25}}

/* ---------- 置き場所と配線を一緒に決める ---------- */
const sleep=()=>new Promise(r=>setTimeout(r));
/* まっすぐ通す線の候補。上に電源、下にGND。動かさない部品の足や残す配線がある段は使わない */
export function lanes(S,T,stay,wires){const{gnd,plus}=powers(S,T),B=S.board,n=nets(S.sch),inS=new Set(S.sch.parts.map(p=>p.k)),busy=new Map(),put=(y,k)=>{if(!busy.has(y))busy.set(y,new Set());busy.get(y).add(k)};
  for(const p of stay)feet(T(p),p).forEach((f,i)=>put(f.y,inS.has(p.k)?n(p.k,i):'?'));for(const w of wires)for(const q of cells(w))put(q[1],'?');
  const free=(y,k)=>[...(busy.get(y)||[])].every(v=>v===k),find=(ys,k)=>ys.find(y=>free(y,k)),H=B.rows,low=[H-2,H-3,H-1,H-4],high=[1,2,0,3],out=[];
  const g=gnd&&find(low,gnd),G=g!=null?[{net:gnd,y:g}]:[],t=plus.length?find(high,plus[0]):null;if(t!=null){out.push([...G,{net:plus[0],y:t}]);if(plus[1]){const u=find(high.filter(y=>Math.abs(y-t)>0),plus[1]);if(u!=null)out.push([...G,{net:plus[0],y:Math.min(t,u)},{net:plus[1],y:Math.max(t,u)}])}}out.push(G);return out}
/* judge(S) = 配線まで入れた S の「気になる所」の数 */
export async function design(S,T,arrange,{fixed=[],wires=[],ms=7000,judge=()=>0,tell=()=>{}}={}){
  const t0=performance.now(),a=await arrange(S,T,{fixed,wires,plans:lanes(S,T,fixed,wires),ms:ms*.45,tell:f=>tell(f*.45)});if(!a)return null;
  if(!a.cands){const r=route({...S,parts:fixed,wires},T,{rails:lanes(S,T,fixed,wires)[0]});return{parts:[],wires:r.wires,hops:r.hops}}
  const num=new Map(),grade=c=>{const s={...S,parts:[...fixed,...a.give(c)],wires},r=route(s,T,{rails:c.rails});const note=judge({...s,wires:[...wires,...r.wires.map((w,i)=>({...w,k:'#'+i}))]});return{c,r,note,score:r.score+note*7+c.cost*.25}};
  let nap=performance.now();const rest=async()=>{if(performance.now()-nap>40){tell((performance.now()-t0)/ms);await sleep();nap=performance.now()}};
  const list=[];for(const c of a.cands){list.push(grade(c));await rest()}list.sort((x,y)=>x.score-y.score);let best=list[0],now=best,n=0;
  const net=nets(S.sch);while(performance.now()-t0<ms){const f=(performance.now()-t0)/ms,hot=new Set(now.r.wires.filter(w=>w.kind==='ins'||w.pts.length>3).map(w=>w.net)),only=new Set(S.sch.parts.filter(p=>T(p).pins.some((_,i)=>hot.has(net(p.k,i)))).map(p=>p.k)),c=a.shake(now.c,only);
    if(c){const g=grade(c);n++;if(g.score<now.score-Math.log(1-Math.random())*3*(1-f))now=g;if(now.score<best.score)best=now}await rest()}
  return{parts:a.give(best.c),wires:best.r.wires,hops:best.r.hops,tried:n,score:best.score,note:best.note,rails:best.c.rails}}
