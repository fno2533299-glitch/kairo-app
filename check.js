/* 確認：製作用回路図と基板を見比べて、つなぎ忘れ、ショート、置き忘れなどを探す。画面には触らない。
   結果 = {list:[{kind, text, pins:[{p, i}], on:'board'|'sch', at?}], links:[[穴,穴,組の番号（足が一番多い組は-1）],…]（まだつないでいない所）, bad:直す所の数} */
import {feet,PITCH} from './parts.js';
import {cells} from './wires.js';
import {union,nets,pinsOf,over,loose} from './sch.js';
import {readNote,J,nice} from './calc.js';
export const KIND={short:'ショート',extra:'回路図にないつながり',miss:'つなぎ忘れ',part:'部品',verify:'足の並びの照合',near:'並べ方と線の注意',open:'つないでいない足',look:'回路図の見直し'};
export const plug=t=>t.mark==='entry'||/^(TB|CN|J)$/.test(t.pre);                    /* 端子台やピンヘッダ：基板の外とつながる所 */
/* 目安の長さ（mm）。設定で変えられる */
export const LIM={near:10,gate:30};
/* 基板の配線をたどった長さ。つながっていなければ null */
function walker(wires){
  const g=new Map(),add=(a,b,l)=>{for(const[p,q]of[[a,b],[b,a]]){if(!g.has(p))g.set(p,[]);g.get(p).push([q,l])}};
  for(const w of wires){const c=cells(w);for(let i=1;i<c.length;i++)add(c[i-1]+'',c[i]+'',Math.hypot(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1])*PITCH)}
  return(a,b)=>{a+='';b+='';if(a===b)return 0;const d=new Map([[a,0]]),open=new Set([a]);while(open.size){let k,m=1e9;for(const q of open)if(d.get(q)<m){m=d.get(q);k=q}if(k===b)return m;open.delete(k);for(const[q,l]of g.get(k)||[])if(m+l<(d.get(q)??1e9)){d.set(q,m+l);open.add(q)}}return null}}
export function check(S,T,lim=LIM){
  const sch=S.sch,list=[],links=[],net=nets(sch),onB=new Map(S.parts.map(p=>[p.k,p])),inS=new Map(sch.parts.map(p=>[p.k,p]));
  const tag=new Map(sch.tags.map(g=>[g.p+':'+g.i,g])),nameOf={},group=new Map();
  for(const g of sch.tags)if(g.name)nameOf[net(g.p,g.i)]=g.name;
  const say=(p,i)=>{const t=T(p),n=t.pins[i].n;return`${p.ref}の${i+1}番${n?` ${n}`:''}`},some=a=>a.slice(0,4).map(q=>say(q.p,q.i)).join('、')+(a.length>4?` ほか${a.length-4}本`:''),key=a=>a.map(q=>({p:q.p.k,i:q.i}));
  const add=(kind,text,pins,on,at)=>list.push({kind,text,pins:key(pins),on,...(at?{at}:{})});

  for(const id of new Set([...sch.parts,...S.parts].filter(p=>T(p).todo).map(p=>p.t))){const p=[...sch.parts,...S.parts].find(p=>p.t===id);list.push({kind:'verify',text:`${p.ref}（${T(p).name} ${T(p).model}）の足の並びを、まだデータシートと見比べていません`,pins:[],on:'type',type:id})}
  if(!sch.parts.length)return{list,links,hue:new Map(),bad:list.length,none:true};

  /* 部品 */
  const lost=sch.parts.filter(p=>!T(p).out&&!onB.has(p.k)),alien=S.parts.filter(p=>!inS.has(p.k));
  for(const p of lost)add('part',`${p.ref}（${T(p).name}）を、まだ基板に置いていません`,T(p).pins.map((_,i)=>({p,i})),'sch');
  for(const p of alien)add('part',`${p.ref}（${T(p).name}）が、回路図にありません`,T(p).pins.map((_,i)=>({p,i})),'board');

  /* 回路図のつながりごとに足を集める */
  for(const p of sch.parts)T(p).pins.forEach((_,i)=>{const n=net(p.k,i);if(!group.has(n))group.set(n,[]);group.get(n).push({p,i})});
  /* FPGAやマイコンの使わない信号と電源は、知らせなくてよい。GNDだけは、つなぎ忘れを知らせる */
  const spare=(p,i)=>T(p).out&&T(p).pins.length>2&&!/^GND$/i.test(T(p).pins[i].n);
  const nc=(p,i)=>!!tag.get(p.k+':'+i)?.nc||T(p).pins[i].n==='未使用'&&group.get(net(p.k,i)).length<2;

  /* 基板のつながり */
  const u=union(),hole={};for(const w of S.wires){const c=cells(w);for(const q of c)u.join(q+'',c[0]+'')}
  for(const p of S.parts)if(inS.has(p.k))feet(T(p),p).forEach((f,i)=>{hole[p.k+':'+i]=[f.x,f.y]});
  const root=q=>{const h=hole[q.p.k+':'+q.i];return h?u.find(h+''):null};

  /* つなぎ忘れ：回路図で1つの組が、基板で2つ以上に分かれている */
  const order=[...group].filter(([,a])=>a.length>1).map(([n])=>n),most=[...group].reduce((m,[n,a])=>a.length>m[1]?[n,a.length]:m,['',4])[0];
  for(const[n,a]of group){const b=a.filter(q=>root(q)),c=new Map();for(const q of b){const r=root(q);if(!c.has(r))c.set(r,[]);c.get(r).push(q)}
    let g=[...c.values()];
    /* 基板の外の部品が入る組では、端子台どうしは外でつながるので1つとみなす */
    if(a.some(q=>T(q.p).out)){const o=g.filter(x=>x.some(q=>plug(T(q.p))));if(o.length>1)g=[...g.filter(x=>!o.includes(x)),o.flat()]}
    if(g.length<2)continue;g.sort((x,y)=>y.length-x.length);
    add('miss',`${nameOf[n]?`${nameOf[n]}：`:''}${some(g[0])} と、${g.slice(1).map(some).join(' と、')} がつながっていません`,g.flat(),'board');
    /* 近い所どうしを点線で結ぶ */
    const inn=[...g[0]],rest=g.slice(1);while(rest.length){let m=1e9,r=null;rest.forEach((x,j)=>{for(const p of x)for(const q of inn){const A=hole[p.p.k+':'+p.i],B=hole[q.p.k+':'+q.i],d=Math.hypot(A[0]-B[0],A[1]-B[1]);if(d<m){m=d;r=[j,A,B]}}});links.push([r[1],r[2],n===most?-1:order.indexOf(n)]);inn.push(...rest.splice(r[0],1)[0])}}

  /* ショート：基板で1つの組に、回路図の別々の組が入っている */
  const mix=new Map();for(const p of sch.parts)T(p).pins.forEach((_,i)=>{const q={p,i},r=root(q);if(!r)return;if(!mix.has(r))mix.set(r,new Map());const m=mix.get(r),n=net(p.k,i);if(!m.has(n))m.set(n,[]);m.get(n).push(q)});
  for(const m of mix.values())if(m.size>1){const e=[...m].sort((a,b)=>group.get(b[0]).length-group.get(a[0]).length),real=e.filter(([n])=>group.get(n).length>1||nameOf[n]).length>1;
    add(real?'short':'extra',e.map(([n,a])=>(nameOf[n]?`${nameOf[n]}（${some(a)}）`:some(a))).join(' と、')+' が基板でつながっています',e.flatMap(x=>x[1]),'board')}

  /* 並べ方。配線済みなら配線の長さ、まだなら直線の長さで見る */
  const walk=walker(S.wires),far=(p,i,q,j)=>{const a=hole[p.k+':'+i],b=hole[q.k+':'+j];if(!a||!b)return null;const l=walk(a,b);return l===null?{mm:Math.hypot(a[0]-b[0],a[1]-b[1])*PITCH,t:'直線で'}:{mm:l,t:'配線で'}},told=new Set(),R=x=>Math.round(x);
  const two=(p,q)=>[p.k,q.k].sort()+'',cap='ICの電源を安定させるコンデンサは、離れるほど効きにくくなります';
  for(const p of sch.parts)for(const b of T(p).bypass||[]){
    const A=net(p.k,b.a-1),Z=net(p.k,b.b-1),v=b.v.replace(/[μ\s]/g,c=>c==='μ'?'µ':''),need=b.v?`${b.v}のコンデンサ`:'コンデンサ';if(A===Z||group.get(A).length<2&&group.get(Z).length<2)continue;
    const c=sch.parts.filter(q=>T(q).pre==='C'&&T(q).pins.length===2).map(q=>({q,s:net(q.k,0)===A&&net(q.k,1)===Z?0:net(q.k,0)===Z&&net(q.k,1)===A?1:-1})).filter(o=>o.s>=0),fit=c.filter(o=>!v||T(o.q).name.replace(/\s/g,'').includes(v)),here=[{p,i:b.a-1},{p,i:b.b-1}];
    if(!fit.length){add('near',`${say(p,b.a-1)} と ${say(p,b.b-1)} の間に、${need}がありません。${T(p).model||T(p).name}に必要な部品です${c.length?`（いまあるのは${c.map(o=>o.q.ref).join('、')}）`:''}`,here,'sch');continue}
    const m=fit.map(o=>{const x=far(p,b.a-1,o.q,o.s),y=far(p,b.b-1,o.q,1-o.s);return x&&y&&{o,d:x.mm>y.mm?x:y}}).filter(Boolean).sort((x,y)=>x.d.mm-y.d.mm)[0];
    if(m){told.add(two(p,m.o.q));if(m.d.mm>b.mm+.5)add('near',`${m.o.q.ref} が ${p.ref} から${m.d.t}${R(m.d.mm)} mm離れています（目安${b.mm} mm以内）。${cap}`,[...here,{p:m.o.q,i:0},{p:m.o.q,i:1}],'board')}}
  /* 「近くに置く」と決めた部品の組。共通のつながりごとに一番近い足を選び、その中で一番長い所を見る */
  for(const[a,b]of sch.near||[]){const p=inS.get(a),q=inS.get(b);if(!p||!q||told.has(two(p,q)))continue;const m=new Map();let any=null;
    T(p).pins.forEach((_,i)=>T(q).pins.forEach((_,j)=>{const d=far(p,i,q,j);if(!d)return;const o={d,i,j},n=net(p.k,i);if(!any||d.mm<any.d.mm)any=o;if(n===net(q.k,j)&&(!m.has(n)||d.mm<m.get(n).d.mm))m.set(n,o)}));
    const o=[...m.values()].sort((x,y)=>y.d.mm-x.d.mm)[0]||any;if(o&&o.d.mm>lim.near+.5)add('near',`${p.ref} と ${q.ref} が${o.d.t}${R(o.d.mm)} mm離れています（目安${lim.near} mm以内）。「近くに置く」と決めた組です。長い配線は、電流が急に変わるときに電圧が跳ねやすくなります`,[{p,i:o.i},{p:q,i:o.j}],'board')}
  /* ゲートの配線：ICの出力 → （抵抗）→ ゲート */
  for(const p of sch.parts)if(T(p).pre==='Q')T(p).pins.forEach((x,i)=>{if(!/^(g|gate|ゲート)$/i.test(x.n))return;let best=null;const put=(mm,a,t)=>{if(!best||mm<best.mm)best={mm,a,t}};
    for(const q of group.get(net(p.k,i))){if(q.p===p)continue;const d=far(p,i,q.p,q.i);if(!d)continue;
      if(T(q.p).pre==='U')put(d.mm,[{p,i},q],d.t);
      else if(T(q.p).pre==='R'&&T(q.p).pins.length===2)for(const r of group.get(net(q.p.k,1-q.i)))if(T(r.p).pre==='U'&&!/^(gnd|vss|vee|vcc|vdd)$/i.test(T(r.p).pins[r.i].n)){const e=far(q.p,1-q.i,r.p,r.i);if(e)put(d.mm+e.mm,[{p,i},q,{p:q.p,i:1-q.i},r],d.t===e.t?d.t:'直線を含めて')}}
    if(best&&best.mm>lim.gate+.5){const r=best.a.at(-1);add('near',`${r.p.ref} から ${p.ref} のゲートまで、${best.t}${R(best.mm)} mmあります（目安${lim.gate} mm以内）。長いと、スイッチングのときにゲートの電圧が振動しやすくなります`,best.a,'board')}});

  /* 線のメモに太さと電流が両方あれば、細すぎないかを見る */
  for(const w of sch.wires){const q=readNote(w.note);if(q.mm2&&q.A&&q.A>q.mm2*J*1.001){const a=[w.a,w.b].filter(e=>e?.p).map(e=>({p:inS.get(e.p),i:e.i}));add('near',`${a.length?some(a)+'の':''}線は${nice(q.mm2)} mm²で、${nice(q.A)} Aには細めです。目安は${nice(q.A/J)} mm²以上です（1 mm²あたり${J} Aで計算）`,a,'sch',w.pts[Math.floor(w.pts.length/2)])}}

  /* 回路図そのもの */
  for(const p of sch.parts)T(p).pins.forEach((_,i)=>{const a=group.get(net(p.k,i)),q={p,i},g=tag.get(p.k+':'+i);
    if(g?.nc&&a.length>1)add('look',`${say(p,i)} は「未使用」ですが、線がつながっています`,[q],'sch');
    else if(a.length<2&&g?.name)add('look',`札「${g.name}」が、${say(p,i)} の1か所だけです`,[q],'sch');
    else if(a.length<2&&spare(p,i));
    else if(a.length<2&&!nc(p,i))add('open',`${say(p,i)} がどこにもつながっていません。使わない足なら「未使用」にします`,[q],'sch')});
  for(const a of group.values())if(a.some(q=>T(q.p).out)&&a.some(q=>!T(q.p).out)&&!a.some(q=>plug(T(q.p))))add('look',`${some(a.filter(q=>T(q.p).out))} が、端子台やピンヘッダを通らずに ${some(a.filter(q=>!T(q.p).out))} へつながっています`,a,'sch');
  const all=sch.parts.flatMap(p=>pinsOf(T(p),p).map((f,i)=>({p,i,q:[f.x,f.y]})));
  for(const{q}of loose(sch))add('look','線の端が、どこにもつながっていません',[],'sch',q);
  for(const w of sch.wires){for(const f of all)if(!(w.a?.p===f.p.k&&w.a.i===f.i)&&!(w.b?.p===f.p.k&&w.b.i===f.i)&&over(w.pts,f.q))add('look',`${say(f.p,f.i)} の上を、つながっていない線が通っています`,[f],'sch')}
  const o=Object.keys(KIND);list.sort((a,b)=>o.indexOf(a.kind)-o.indexOf(b.kind));
  /* 線がどのつながりの物か（色分け用）。番号は links と同じ */
  const hue=new Map();for(const w of S.wires){const m=mix.get(u.find(w.pts[0]+''));if(m?.size!==1)continue;const n=[...m.keys()][0];hue.set(w.k,n===most?-1:order.indexOf(n))}
  return{list,links,hue,bad:list.filter(i=>['short','extra','miss','part','verify'].includes(i.kind)).length}}
