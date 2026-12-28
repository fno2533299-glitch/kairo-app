/* 確認：製作用回路図と基板を見比べて、つなぎ忘れ、ショート、置き忘れなどを探す。画面には触らない。
   結果 = {list:[{kind, text, pins:[{p, i}], on:'board'|'sch', at?}], links:[[穴,穴],…]（まだつないでいない所）, bad:直す所の数} */
import {feet} from './parts.js';
import {cells} from './wires.js';
import {union,nets,pinsOf,over} from './sch.js';
export const KIND={short:'ショート',extra:'回路図にないつながり',miss:'つなぎ忘れ',part:'部品',open:'つないでいない足',look:'回路図の見直し'};
export const plug=t=>t.mark==='entry'||/^(TB|CN|J)$/.test(t.pre);                    /* 端子台やピンヘッダ：基板の外とつながる所 */
export function check(S,T){
  const sch=S.sch,list=[],links=[],net=nets(sch),onB=new Map(S.parts.map(p=>[p.k,p])),inS=new Map(sch.parts.map(p=>[p.k,p]));
  if(!sch.parts.length)return{list,links,bad:0,none:true};
  const tag=new Map(sch.tags.map(g=>[g.p+':'+g.i,g])),nameOf={},group=new Map();
  for(const g of sch.tags)if(g.name)nameOf[net(g.p,g.i)]=g.name;
  const say=(p,i)=>{const t=T(p),n=t.pins[i].n;return`${p.ref}の${i+1}番${n?` ${n}`:''}`},some=a=>a.slice(0,4).map(q=>say(q.p,q.i)).join('、')+(a.length>4?` ほか${a.length-4}本`:''),key=a=>a.map(q=>({p:q.p.k,i:q.i}));
  const add=(kind,text,pins,on,at)=>list.push({kind,text,pins:key(pins),on,...(at?{at}:{})});

  /* 部品 */
  const lost=sch.parts.filter(p=>!T(p).out&&!onB.has(p.k)),alien=S.parts.filter(p=>!inS.has(p.k));
  for(const p of lost)add('part',`${p.ref}（${T(p).name}）を、まだ基板に置いていません`,T(p).pins.map((_,i)=>({p,i})),'sch');
  for(const p of alien)add('part',`${p.ref}（${T(p).name}）が、回路図にありません`,T(p).pins.map((_,i)=>({p,i})),'board');

  /* 回路図のつながりごとに足を集める */
  for(const p of sch.parts)T(p).pins.forEach((_,i)=>{const n=net(p.k,i);if(!group.has(n))group.set(n,[]);group.get(n).push({p,i})});
  const nc=(p,i)=>!!tag.get(p.k+':'+i)?.nc||T(p).pins[i].n==='未使用'&&group.get(net(p.k,i)).length<2;

  /* 基板のつながり */
  const u=union(),hole={};for(const w of S.wires){const c=cells(w);for(const q of c)u.join(q+'',c[0]+'')}
  for(const p of S.parts)if(inS.has(p.k))feet(T(p),p).forEach((f,i)=>{hole[p.k+':'+i]=[f.x,f.y]});
  const root=q=>{const h=hole[q.p.k+':'+q.i];return h?u.find(h+''):null};

  /* つなぎ忘れ：回路図で1つの組が、基板で2つ以上に分かれている */
  for(const[n,a]of group){const b=a.filter(q=>root(q)),c=new Map();for(const q of b){const r=root(q);if(!c.has(r))c.set(r,[]);c.get(r).push(q)}
    let g=[...c.values()];
    /* 基板の外の部品が入る組では、端子台どうしは外でつながるので1つとみなす */
    if(a.some(q=>T(q.p).out)){const o=g.filter(x=>x.some(q=>plug(T(q.p))));if(o.length>1)g=[...g.filter(x=>!o.includes(x)),o.flat()]}
    if(g.length<2)continue;g.sort((x,y)=>y.length-x.length);
    add('miss',`${nameOf[n]?`${nameOf[n]}：`:''}${some(g[0])} と、${g.slice(1).map(some).join(' と、')} がつながっていません`,g.flat(),'board');
    /* 近い所どうしを点線で結ぶ */
    const inn=[...g[0]],rest=g.slice(1);while(rest.length){let m=1e9,r=null;rest.forEach((x,j)=>{for(const p of x)for(const q of inn){const A=hole[p.p.k+':'+p.i],B=hole[q.p.k+':'+q.i],d=Math.hypot(A[0]-B[0],A[1]-B[1]);if(d<m){m=d;r=[j,A,B]}}});links.push([r[1],r[2]]);inn.push(...rest.splice(r[0],1)[0])}}

  /* ショート：基板で1つの組に、回路図の別々の組が入っている */
  const mix=new Map();for(const p of sch.parts)T(p).pins.forEach((_,i)=>{const q={p,i},r=root(q);if(!r)return;if(!mix.has(r))mix.set(r,new Map());const m=mix.get(r),n=net(p.k,i);if(!m.has(n))m.set(n,[]);m.get(n).push(q)});
  for(const m of mix.values())if(m.size>1){const e=[...m].sort((a,b)=>group.get(b[0]).length-group.get(a[0]).length),real=e.filter(([n])=>group.get(n).length>1||nameOf[n]).length>1;
    add(real?'short':'extra',e.map(([n,a])=>(nameOf[n]?`${nameOf[n]}（${some(a)}）`:some(a))).join(' と、')+' が基板でつながっています',e.flatMap(x=>x[1]),'board')}

  /* 回路図そのもの */
  for(const p of sch.parts)T(p).pins.forEach((_,i)=>{const a=group.get(net(p.k,i)),q={p,i},g=tag.get(p.k+':'+i);
    if(g?.nc&&a.length>1)add('look',`${say(p,i)} は「未使用」ですが、線がつながっています`,[q],'sch');
    else if(a.length<2&&g?.name)add('look',`札「${g.name}」が、${say(p,i)} の1か所だけです`,[q],'sch');
    else if(a.length<2&&!nc(p,i))add('open',`${say(p,i)} がどこにもつながっていません。使わない足なら「未使用」にします`,[q],'sch')});
  for(const a of group.values())if(a.some(q=>T(q.p).out)&&a.some(q=>!T(q.p).out)&&!a.some(q=>plug(T(q.p))))add('look',`${some(a.filter(q=>T(q.p).out))} が、端子台を通らずに ${some(a.filter(q=>!T(q.p).out))} へつながっています`,a,'sch');
  const all=sch.parts.flatMap(p=>pinsOf(T(p),p).map((f,i)=>({p,i,q:[f.x,f.y]})));
  for(const w of sch.wires){for(const[e,n]of[[0,'a'],[1,'b']])if(!w[n])add('look','線の端が、どこにもつながっていません',[],'sch',e?w.pts.at(-1):w.pts[0]);
    for(const f of all)if(!(w.a?.p===f.p.k&&w.a.i===f.i)&&!(w.b?.p===f.p.k&&w.b.i===f.i)&&over(w.pts,f.q))add('look',`${say(f.p,f.i)} の上を、つながっていない線が通っています`,[f],'sch')}
  const o=Object.keys(KIND);list.sort((a,b)=>o.indexOf(a.kind)-o.indexOf(b.kind));
  return{list,links,bad:list.filter(i=>['short','extra','miss','part'].includes(i.kind)).length}}
