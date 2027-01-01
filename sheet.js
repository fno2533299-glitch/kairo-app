/* 製作用回路図の画面：部品を置く、足から足へなぞって線を引く、札や「未使用」を付ける。
   計算は sch.js、保存や取り消しは app.js（h で受け取る）。 */
import {U,esc,draw as partSVG} from './parts.js';
import {WCOL} from './wires.js';
import * as K from './sch.js';
import {plug} from './check.js';
import {INKS,hi,kind} from './slide.js';
import {layer,raw,viewer} from './paint.js';
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
/* 図の層。回路図の画面と、基板の横に出す回路図の両方で使う */
export const layers=g=>Object.fromEntries(['parts','wires','mark','pins','note','top'].map(k=>{const q=document.createElementNS('http://www.w3.org/2000/svg','g');g.append(q);return[k,layer(q)]}));
export function createSheet(h){
  const el=$('sheet'),g=el.querySelector('.w'),ug=el.querySelector('.u'),V={s:13,cx:20,cy:13};let tool='move',sel=null,pin=null,spot=[],zoomed=false,act=null,pinch=null,draft=null,box=null,todo=null;const ptr=new Map();
  const s=()=>h.S().sch,T=h.T,part=k=>s().parts.find(p=>p.k===k),wire=k=>s().wires.find(w=>w.k===k),pins=p=>K.pinsOf(T(p),p);
  const same=(a,b)=>a&&b&&a.p===b.p&&a.i===b.i;
  /* sel = {p:部品} か {w:線} か {m:部品の組}。グループの部品は、いつも全部を一緒に選ぶ */
  const whole=k=>{const g=part(k)?.g,a=g?s().parts.filter(p=>p.g===g).map(p=>p.k):[k];return a},setSel=a=>{const m=new Set(a);sel=!m.size?null:m.size===1?{p:[...m][0]}:{m}},keys=()=>new Set(sel?.m||(sel?.p?[sel.p]:[])),has=k=>sel?.p===k||!!sel?.m?.has(k);
  /* todo = 次に触れる物を待っている：{near:部品} 近くに置く相手、{into:部品} 間に入れる線 */
  const free=p=>T(p).pins.map((_,i)=>i).filter(i=>!K.wired(s(),p.k,i)&&!s().tags.some(g=>g.p===p.k&&g.i===i)),series=p=>T(p).pins.length===2&&!plug(T(p)),fits=p=>series(p)?free(p).length===2:plug(T(p))&&free(p).length>0,next=()=>{const p=todo?.into&&part(todo.into);return p&&!series(p)?free(p).find(i=>!todo.skip.has(i))??null:null};
  const show=viewer(el,el.querySelector('svg'),g,(svg,x,y)=>{const z=V.s*(V.s<9?4:2);svg.style.backgroundSize=`${z}px ${z}px`;svg.style.backgroundPosition=`${x}px ${y}px`}),L=layers(g);

  /* ---------- 見る場所 ---------- */
  function place(live){const w=el.clientWidth,H=el.clientHeight;if(!w)return;const n=h.under?.();if(n)ug.setAttribute('transform',`translate(${n.x*U},${n.y*U}) scale(${n.k*U})`);show(w/2-V.cx*V.s,H/2-V.cy*V.s,V.s/U,1,live)}
  function extent(){const a=[...s().parts.map(p=>K.boxOf(T(p),p)),...s().wires.flatMap(w=>w.pts.map(q=>[...q,...q]))],n=h.under?.(),i=n&&inkBox();if(i)a.push([n.x+i[0]*n.k,n.y+i[1]*n.k,n.x+i[2]*n.k,n.y+i[3]*n.k]);return a.length?[Math.min(...a.map(b=>b[0]))-3,Math.min(...a.map(b=>b[1]))-4,Math.max(...a.map(b=>b[2]))+7,Math.max(...a.map(b=>b[3]))+3]:[0,0,48,30]}
  /* ---------- 手書きの下書きを、下に薄く敷く ---------- */
  function inkBox(){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const s of h.ink())for(const p of s){a=Math.min(a,p[0]);b=Math.min(b,p[1]);c=Math.max(c,p[0]);d=Math.max(d,p[1])}return a<=c?[a,b,c,d]:null}
  function under(){const n=h.under(),on=!!n;$('sUnder').setAttribute('aria-pressed',on);$('sAlign').hidden=!on;
    ug.innerHTML=on?h.ink().map(s=>{const w=s.reduce((a,p)=>a+p[2],0)/s.length,m=hi(kind(s));return`<path d="M${s.map(p=>`${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}${s.length<2?'h.1':''}" fill="none" stroke="${INKS[kind(s)][1]}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="${m?.18:.38}"/>`}).join(''):'';place()}
  /* いま見えている範囲いっぱいに置く */
  function align(){const b=inkBox();if(!b)return null;const w=el.clientWidth/V.s,H=el.clientHeight/V.s,k=Math.min(w*.9/Math.max(b[2]-b[0],60),H*.86/Math.max(b[3]-b[1],60));return{on:true,k,x:V.cx-(b[0]+b[2])/2*k,y:V.cy-(b[1]+b[3])/2*k}}
  $('sUnder').onclick=()=>{const n=h.under();if(n){h.setUnder({...n,on:false});under();return}const o=h.under(true),v=o?{...o,on:true}:align();if(!v||!h.ink().length){draw();$('sMsg').textContent='まだ手書きがありません。「手書き」で下書きを書くと、ここに薄く敷けます';return}h.setUnder(v);under()};
  $('sAlign').onclick=()=>{const v=align();if(v){h.setUnder(v);under()}};
  function look([a,b,c,d],max=22){V.s=clamp(Math.min(el.clientWidth/(c-a),el.clientHeight/(d-b)),3,max);V.cx=(a+c)/2;V.cy=(b+d)/2;place()}
  function fit(){look(extent());zoomed=false}

  /* ---------- 絵 ---------- */
  const halo=(x,y,t,fs,o='')=>`<text x="${x}" y="${y}" font-size="${fs}" ${o} stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;
  /* 足から見た外側の向き */
  function outward(p){const b=K.boxOf(T(p),p),a=pins(p),X=a.map(q=>q.x),Y=a.map(q=>q.y),w=Math.max(...X)-Math.min(...X),H=Math.max(...Y)-Math.min(...Y),cx=(Math.min(...X)+Math.max(...X))/2,cy=(Math.min(...Y)+Math.max(...Y))/2,axial=!!T(p).span;
    return a.map(q=>{const line=!w||!H,dx=q.x-cx,dy=q.y-cy;let d;
      if(line&&!axial)d=w?[0,(p.r===2)?-1:1]:[p.r===1?-1:1,0];
      else if(line)d=w?[Math.sign(dx),0]:[0,Math.sign(dy)];
      else d=(p.r%2?Math.abs(dy)>=H/2-.01:!(Math.abs(dx)>=w/2-.01))?[0,Math.sign(dy)||1]:[Math.sign(dx)||1,0];
      const x=d[0]?(d[0]>0?Math.max(q.x+.5,b[2]):Math.min(q.x-.5,b[0]))+d[0]*.3:q.x,y=d[1]?(d[1]>0?Math.max(q.y+.5,b[3]):Math.min(q.y-.5,b[1]))+d[1]*.3:q.y;return{d,x,y}})}
  const partPic=(p,on)=>`<g transform="scale(${K.M})">${partSVG(T(p),{...p,ref:'',x:-.5,y:-.5},{on})}</g>`;
  /* 記号と値。「セラミックコンデンサ 0.1 µF 50 V」は値だけにする */
  /* 縦に置いた2本足の部品は、足から出る線と重ならないように、名前を右に出す */
  function label(p){const t=T(p),b=K.boxOf(t,p),f=pins(p),c=`fill="${has(p.k)?'var(--hot)':'#14202b'}" font-weight="700"`,v=t.name.match(/^\S+\s+(.*[µΩ].*)$/)?.[1]||t.name,x=(b[0]+b[2])/2*U,y=Math.min(b[1],...f.map(f=>f.y-.8))*U;
    if(f.length===2&&f[0].x===f[1].x&&!plug(t)){const X=Math.max(b[2],f[0].x+.8)*U+5,Y=(b[1]+b[3])/2*U;return halo(X,Y-2,p.ref,12,c+' style="text-anchor:start"')+halo(X,Y+8,v,8.5,'fill="#34434f" style="text-anchor:start"')}
    return halo(x,y-15,p.ref,12,c)+halo(x,y-5,v,8.5,'fill="#34434f"')}
  function pinPic(p,net,mine){
    const t=T(p),o=outward(p);return pins(p).map((f,i)=>{const x=f.x*U,y=f.y*U,g=s().tags.find(g=>g.p===p.k&&g.i===i),{d,x:ox,y:oy}=o[i],own=t.show==='name'&&f.name&&f.name.length<3,n=own||g?.name===f.name?'':f.name,room=d[1]?19:80,fs=n?Math.max(5,Math.min(8,room/(n.length*(/[^\x00-\xff]/.test(n)?1:.62)))):0,an=d[0]?`style="text-anchor:${d[0]>0?'start':'end'}"`:'',hit=net&&net(p.k,i)===mine;
      let q=hit?`<circle cx="${x}" cy="${y}" r="11" fill="none" stroke="var(--hot)" stroke-width="3"/>`:'';
      q+=`<${i?`circle cx="${x}" cy="${y}" r="7.9"`:`rect x="${x-7.8}" y="${y-7.8}" width="15.6" height="15.6" rx="2"`} fill="#e8ecef" stroke="#4a4f55"/><text x="${x}" y="${y+3.4}" font-size="${i>8?8:9.5}" font-weight="700" fill="#14202b">${own?esc(f.name):i+1}</text>`;
      const len=n?n.length*fs*(/[^\x00-\xff]/.test(n)?1:.62)+4:0;
      if(n)q+=halo(ox*U,oy*U+(d[1]>0?fs:d[1]<0?-1:fs*.36),n,fs,`fill="#34434f" ${an}`);
      if(g?.nc)q+=`<path d="M${x-9} ${y-9}l18 18m0-18l-18 18" stroke="#6b7883" stroke-width="2.4"/>`;
      if(g?.name){const w=g.name.length*(/[^\x00-\xff]/.test(g.name)?10:6.6)+12,gx=ox*U+(d[0]?d[0]*(len+4):0),gy=oy*U+(d[1]?d[1]*((n?fs:0)+12+(i%2)*19):0),X0=d[0]>0?gx:d[0]<0?gx-w:gx-w/2;
        q=`<path d="M${x} ${y}L${d[0]?gx:x} ${d[0]?y:gy}" stroke="#7a3fb0" stroke-width="1.6"/>`+q+`<rect x="${X0}" y="${gy-8}" width="${w}" height="16" rx="4" fill="#7a3fb0"/><text x="${X0+w/2}" y="${gy+4}" font-size="11" font-weight="700" fill="#fff">${esc(g.name)}</text>`}
      return q}).join('')}
  const D=v=>'M'+v.map(q=>q[0]*U+' '+q[1]*U).join('L');
  function wirePic(w,on){const L=(c,z,x='')=>`<path d="${D(w.pts)}" fill="none" stroke="${c}" stroke-width="${z}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
    return L(on?'var(--hot)':'#fff',on?10:7,on?'opacity=".55"':'')+(w.color==='白'?L('#5b6872',4.6)+L('#fff',2.8):L(WCOL[w.color],3.2))}
  /* 線の一番長い所に、メモを付ける */
  function wireNote(w){if(!w.note)return'';let m=-1,a;for(let i=1;i<w.pts.length;i++){const p=w.pts[i-1],q=w.pts[i],l=Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1]);if(l>m){m=l;a=[p,q]}}
    const x=(a[0][0]+a[1][0])/2*U,y=(a[0][1]+a[1][1])/2*U,t=w.note;return`<text x="${x}" y="${y-6}" font-size="10" font-weight="700" fill="#14202b" stroke="#fff" stroke-width="3.4" stroke-linejoin="round" paint-order="stroke">${esc(t.trim())}</text>`}
  /* 部品、線、名前を層 L に描く。選んだ線の区間を返す */
  function paint(L,q){
    const net=pin?K.nets(q):null,mine=pin&&net(pin.p,pin.i),inn=sel?.m&&!sel.off?K.inner(q,sel.m):null,lit=w=>!!inn?.has(w.k)||!!net&&net.of(w.k)===mine;
    const at=p=>`translate(${p.x*U},${p.y*U})`,zero=p=>({...p,x:0,y:0}),tags={};for(const g of q.tags)(tags[g.p]??='',tags[g.p]+=g.i+(g.nc?'-':':'+g.name)+'|');
    /* 部品と足は (0,0) に置いた絵を作っておき、動かすときは場所だけを変える */
    L.parts(q.parts.map(p=>{const on=has(p.k),t=T(p);return{k:p.k,sig:tid(t)+p.r+on,at:at(p),html:()=>partPic(p,on)}}));
    /* 選んだ線は、接点から接点までの区間だけを光らせる */
    const run=sel?.w&&K.section(q,sel.w,sel.q);
    L.wires([raw('sel',run?`<path d="${D(run)}" fill="none" stroke="var(--hot)" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>`:''),...q.wires.map(w=>{const on=lit(w);return{k:w.k,sig:w.pts.join()+w.color+on,html:()=>wirePic(w,on)}})]);
    L.mark([raw('j',K.dots(q).map(p=>`<circle cx="${p[0]*U}" cy="${p[1]*U}" r="5" fill="#14202b"/>`).join('')+K.loose(q).map(({q:p})=>`<circle cx="${p[0]*U}" cy="${p[1]*U}" r="5" fill="#fff" stroke="var(--hot)" stroke-width="2.4"/>`).join('')),raw('d',draft?.pts?wirePic({pts:draft.pts,color:'赤'},true):'')]);
    L.pins(q.parts.map(p=>{const hit=net?pins(p).map((_,i)=>+(net(p.k,i)===mine)).join(''):'';return{k:p.k,sig:tid(T(p))+p.r+p.ref+has(p.k)+(tags[p.k]||'')+hit,at:at(p),html:()=>pinPic(zero(p),net,mine)+label(zero(p))}}));
    L.note([raw('near',(q.near||[]).map(([a,b])=>{const c=k=>{const b=K.boxOf(T(part(k)),part(k));return[(b[0]+b[2])/2*U,(b[1]+b[3])/2*U]},[x,y]=c(a),[X,Y]=c(b);return`<path d="M${x} ${y}L${X} ${Y}" stroke="#c2500b" stroke-width="2" stroke-dasharray="3 6" stroke-linecap="round"/>`+halo((x+X)/2,(y+Y)/2+3,'近く',9,'fill="#b3370f" font-weight="700"')}).join('')),...q.wires.filter(w=>w.note).map(w=>raw(w.k,wireNote(w)))]);
    return run}
  function draw(){
    const q=s();if(sel?.m)setSel([...sel.m].filter(part));if(sel?.p&&!part(sel.p)||sel?.w&&!wire(sel.w))sel=null;if(pin&&!part(pin.p))pin=null;if(todo&&!part(todo.near||todo.into))todo=null;
    const run=paint(L,q);
    const wait=next(),ask=wait!==null?{p:todo.into,i:wait}:pin,eye=ask&&pins(part(ask.p))[ask.i];
    L.top([raw('e',eye?`<circle cx="${eye.x*U}" cy="${eye.y*U}" r="13" fill="none" stroke="var(--hot)" stroke-width="3"/>`:''),raw('h',run&&!act?.moved&&tool==='move'?[run[0],run.at(-1)].map(p=>`<circle cx="${p[0]*U}" cy="${p[1]*U}" r="10" fill="#fff" stroke="var(--hot)" stroke-width="4"/>`).join(''):''),raw('s',spot.map(([x,y])=>`<circle cx="${x*U}" cy="${y*U}" r="14" fill="none" stroke="var(--hot)" stroke-width="4"/>`).join('')+(draft?[draft.from,draft.to].filter(Boolean).map(e=>`<circle cx="${e.x*U}" cy="${e.y*U}" r="12" fill="none" stroke="var(--hot)" stroke-width="3"/>`).join(''):'')+
      (box?`<rect x="${Math.min(box[0],box[2])*U}" y="${Math.min(box[1],box[3])*U}" width="${Math.abs(box[2]-box[0])*U}" height="${Math.abs(box[3]-box[1])*U}" fill="var(--hot)" fill-opacity=".12" stroke="var(--hot)" stroke-width="2" stroke-dasharray="8 5"/>`:''))]);
    bar()}
  /* 部品の種類ごとの番号。登録を直すと別の物になり、絵を作り直す */
  const ids=new WeakMap();let idn=0;const tid=t=>{let n=ids.get(t);if(!n)ids.set(t,n=++idn);return n+'/'};
  /* 下の帯 */
  function bar(){
    const p=sel?.p&&part(sel.p),w=sel?.w&&wire(sel.w),n=keys(),g=sel?.m&&[...sel.m].every(k=>part(k).g&&part(k).g===part([...sel.m][0]).g),show=(i,v)=>{$(i).hidden=!v},put=(i,v)=>{if(document.activeElement!==$(i))$(i).value=v};
    show('sPart',!!p);show('sWire',!!w);show('sMany',n.size>0);show('sGrp',n.size>1&&!g);show('sUn',!!g);const pair=n.size===2&&[...n],on=pair&&paired(...pair);show('sNear',n.size===1||!!pair);$('sNear').textContent=on?'「近く」を外す':'近くに置く';show('sInto',!!p&&fits(p));show('sStop',!!todo);show('sSkip',next()!==null);show('sSkipNc',next()!==null);show('sPins',!!p);if(todo)for(const i of['sPart','sMany','sWire'])show(i,false);show('sPin',!!pin);
    if(p)put('sRef',p.ref);
    if(w){put('sNote',w.note||'');$('sNear').setAttribute('aria-pressed',!!w.near);for(const b of $('sCol').children)b.setAttribute('aria-pressed',b.dataset.v===w.color)}
    let m='';const wait=todo&&part(todo.near||todo.into);
    if(pin){const q=part(pin.p),f=pins(q)[pin.i],n=K.nets(s()),mine=n(pin.p,pin.i),t=s().tags.find(g=>same(g,pin)),o=s().parts.flatMap(p=>pins(p).map((_,i)=>({p,i}))).filter(e=>n(e.p.k,e.i)===mine&&!(e.p.k===pin.p&&e.i===pin.i));
      m=`${q.ref}の${pin.i+1}番 ${f.name}　`+(o.length?`つながっている足：${o.map(e=>`${e.p.ref}の${e.i+1}番`).join('、')}`:'どこにもつながっていません');
      put('sTag',t?.name||'');$('sNc').setAttribute('aria-pressed',!!t?.nc);$('sNc').textContent=t?.nc?'未使用を外す':'未使用にする';$('sNc').disabled=!t?.nc&&K.wired(s(),pin.p,pin.i);
      const c={};for(const g of s().tags)if(g.name)c[g.name]=(c[g.name]||0)+1;const names=[...new Set([...Object.keys(c).sort((a,b)=>c[b]-c[a]),'GND','VCC'])].slice(0,4);$('sNames').innerHTML=names.map(v=>`<button data-n="${esc(v)}" aria-pressed="${t?.name===v}">${esc(v)}</button>`).join('')}
    else if(wait)m=todo.near?`${wait.ref}の近くに置く相手の部品に触れてください`:series(wait)?`${wait.ref}を入れる線の、入れたい所に触れてください`:`${wait.ref}の${next()+1}番${pins(wait)[next()].name?` ${pins(wait)[next()].name}`:''}を通す線に触れてください`;
    else if(w)m='両端の丸を引くと付け替え';
    else if(p)m='';
    else if(n.size)m=g?`グループ（${n.size}個）`:`${n.size}個を選択中`;
    else if(tool==='multi')m='何もない所からドラッグして囲むか、1つずつ触れて選びます';
    else m=tool==='wire'?'足から足へなぞると、縦と横の線になります。線の途中にもつなげます':tool==='pin'?'足に触れると、つながっている足を示します。「未使用」と札もここで付けます':s().parts.length?'部品をドラッグで移動、線はつかんでずらせます。2本指で拡大と移動':'左の一覧から部品を選ぶか、ここへ引き出します';
    $('sMsg').textContent=m}

  /* ---------- 触る ---------- */
  const at=e=>{const r=el.getBoundingClientRect();return[V.cx+(e.clientX-r.left-r.width/2)/V.s,V.cy+(e.clientY-r.top-r.height/2)/V.s]};
  function nearPin(q,px){let r=null,m=px/V.s;for(const p of s().parts)pins(p).forEach((f,i)=>{const d=Math.hypot(f.x-q[0],f.y-q[1]);if(d<m){m=d;r={p:p.k,i,x:f.x,y:f.y}}});return r}
  function nearWire(q,px,not){let r=null,m=px/V.s;for(const w of s().wires){if(w.k===not)continue;const n=K.nearest(w.pts,q);if(n.d<m){m=n.d;const p=n.p.map(Math.round);r={w:w.k,x:p[0],y:p[1],q:n.p}}}return r}
  const choose=q=>nearPin(q,24)||nearWire(q,14)||{x:Math.round(q[0]),y:Math.round(q[1])};
  function tip(e,q){const t=$('sTip'),p=q?.p&&part(q.p);t.hidden=!p;if(!p)return;const f=pins(p)[q.i],m=document.createElement('small');t.replaceChildren(f.name?`${f.no}番 ${f.name}`:`${f.no}番`);m.textContent=p.ref;t.append(m);
    const r=el.getBoundingClientRect(),y=e.clientY-r.top;t.style.left=clamp(e.clientX-r.left,90,r.width-90)+'px';t.style.top=(y<130?y+130:y-46)+'px'}
  function drop(){if(act?.moved&&act.base)h.restore(act.before);if(act?.was!==undefined)sel=act.was;act=draft=box=null;tip()}
  let raf=0;const later=()=>{raf||=requestAnimationFrame(()=>{raf=0;draw()})};
  const under1=(q,e)=>[...s().parts].reverse().find(p=>{const b=K.boxOf(T(p),p),m=(e.pointerType==='touch'?12:5)/V.s;return q[0]>=b[0]-m&&q[0]<=b[2]+m&&q[1]>=b[1]-m&&q[1]<=b[3]+m});
  /* 選んだ区間の端の丸。0 = 始点側 */
  function grip(q){const v=K.section(s(),sel.w,sel.q),d=[v[0],v.at(-1)].map(p=>Math.hypot(p[0]-q[0],p[1]-q[1])*V.s),e=d[1]<d[0]?1:0;return d[e]<20?e:null}
  const paired=(a,b)=>(s().near||[]).find(n=>n.includes(a)&&n.includes(b));
  const pairUp=(a,b)=>edit(q=>{const n=paired(a,b);q.near=(q.near||[]).filter(x=>x!==n);if(!n)q.near.push([a,b]);if(!q.near.length)delete q.near});
  const mid=()=>{const[a,b]=[...ptr.values()];return{x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}};
  el.addEventListener('pointerdown',e=>{
    if(e.button>0||e.target.closest('button')||(e.pointerType==='touch'&&act?.pen))return;
    document.activeElement?.blur?.();try{el.setPointerCapture(e.pointerId)}catch{}
    if(e.pointerType==='pen'){ptr.clear();pinch=null;drop()}
    ptr.set(e.pointerId,e);if(ptr.size===2){drop();pinch=mid();later();return}if(ptr.size>2)return;
    const q=at(e);spot=[];act={id:e.pointerId,q,x:e.clientX,y:e.clientY,cx:V.cx,cy:V.cy,pen:e.pointerType==='pen',before:h.snap(),was:sel};
    if(tool==='wire'){const c=choose(q);if(c.p||c.w){draft={from:c,trail:[[c.x,c.y]]};tip(e,c)}}
    else if(tool==='pin'){pin=nearPin(q,30);tip(e,pin)}
    else if(todo){const p=under1(q,e);act.hit=p?.k;const w=nearWire(q,18);act.on=w}
    else if(tool==='move'&&sel?.w&&grip(q)!==null){const e=grip(q);act.base=structuredClone(s());act.grip={e,k:K.loosen(act.base,sel.w,sel.q,e)}}
    else{const w=nearWire(q,9),p=[...s().parts].reverse().find(p=>{const b=K.boxOf(T(p),p),m=(e.pointerType==='touch'?12:5)/V.s;return q[0]>=b[0]-m&&q[0]<=b[2]+m&&q[1]>=b[1]-m&&q[1]<=b[3]+m}),n=tool==='multi'?null:w||(p?null:nearWire(q,16));
      if(tool==='multi'){if(p){const a=whole(p.k);act.k=p.k;act.had=has(p.k);if(!act.had)setSel([...keys(),...a]);act.base=structuredClone(s())}}
      else if(n){sel={w:n.w,q:[n.x,n.y]};const v=wire(n.w).pts;let m=1e9;for(let i=0;i<v.length-1;i++){const d=K.nearest([v[i],v[i+1]],q).d;if(d<m){m=d;act.seg=i}}act.base=structuredClone(s())}
      else if(p){act.k=p.k;act.had=!!sel?.m?.has(p.k);if(!act.had)setSel(whole(p.k));act.base=structuredClone(s())}}
    later()});
  el.addEventListener('pointermove',e=>{
    if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,e);
    if(pinch){if(ptr.size<2)return;const m=mid(),r=el.getBoundingClientRect(),z=clamp(V.s*m.d/(pinch.d||1),2.5,70),bx=V.cx+(pinch.x-r.left-r.width/2)/V.s,by=V.cy+(pinch.y-r.top-r.height/2)/V.s;V.s=z;V.cx=bx-(m.x-r.left-r.width/2)/z;V.cy=by-(m.y-r.top-r.height/2)/z;pinch=m;zoomed=true;place(true);return}
    if(!act||act.id!==e.pointerId)return;const q=at(e);
    if(tool==='pin'){pin=nearPin(q,30)||pin;tip(e,pin);later();return}
    if(draft){const l=draft.trail.at(-1);if(Math.hypot(q[0]-l[0],q[1]-l[1])>.25)draft.trail.push(q);
      const c=choose(q),f=draft.from;draft.to=c;const A=[f.x,f.y],B=[c.x,c.y];draft.pts=A[0]===B[0]&&A[1]===B[1]?null:K.dodge(K.ortho([...draft.trail,B],A,B),s().parts.flatMap(p=>pins(p).map(f=>[f.x,f.y])),s().parts.filter(p=>p.k!==f.p&&p.k!==c.p).map(p=>K.boxOf(T(p),p)),s().parts.filter(p=>p.k===f.p||p.k===c.p).map(p=>K.boxOf(T(p),p)));tip(e,c.p?c:null);later();return}
    if(!act.moved&&Math.hypot(e.clientX-act.x,e.clientY-act.y)<6)return;act.moved=true;const dx=Math.round(q[0]-act.q[0]),dy=Math.round(q[1]-act.q[1]);
    if(act.grip){const{e:n,k}=act.grip,b=structuredClone(act.base),w=b.wires.find(w=>w.k===k);h.S().sch=b;const c=nearPin(q,24)||nearWire(q,14,k)||{x:Math.round(q[0]),y:Math.round(q[1])};act.grip.to=c;if(c.x+','+c.y!==(n?w.pts[0]:w.pts.at(-1))+''){w.pts=K.moveEnd(w.pts,n,[c.x,c.y]);if(w.pts.length<4){const on=p=>[w.a?.p,w.b?.p,c.p].includes(p.k),B=p=>K.boxOf(T(p),p);w.pts=K.dodge(w.pts,b.parts.flatMap(p=>pins(p).map(f=>[f.x,f.y])),b.parts.filter(p=>!on(p)).map(B),b.parts.filter(on).map(B))}}sel={w:k};tip(e,c.p?c:null);later();return}
    if(act.base){if(act.dx===dx&&act.dy===dy)return;act.dx=dx;act.dy=dy}
    if(act.base&&keys().size){h.S().sch=K.moveMany(act.base,keys(),dx,dy,T);later()}
    else if(act.base&&sel?.w){h.S().sch=K.moveSeg(act.base,sel.w,act.seg,dx,dy);sel.q=K.nearest(wire(sel.w).pts,q).p.map(Math.round);later()}
    else if(tool==='multi'){box=[...act.q,...q];later()}
    else{V.cx=act.cx-(e.clientX-act.x)/V.s;V.cy=act.cy-(e.clientY-act.y)/V.s;zoomed=true;place(true)}});
  const end=e=>{let say='';if(!ptr.delete(e.pointerId))return;if(pinch){if(!ptr.size)pinch=null;return}if(!act||act.id!==e.pointerId)return;
    if(e.type==='pointercancel')drop();
    else{
      if(act.grip){if(act.moved&&!act.grip.to?.p&&!act.grip.to?.w){h.restore(act.before);sel=act.was;say='足か線の上で離すと付け替わります。つながりは元のままです'}
        else if(act.moved){const{e:n,k,to:c}=act.grip,w=wire(k);w[n?'b':'a']=c.p?{p:c.p,i:c.i}:c.w?{w:c.w}:null;sel={w:k,q:w.pts[0]};if(w.a?.p&&same(w.a,w.b))h.restore(act.before);else{K.mend(s());h.play(c.p||c.w?'join':'put')}h.commit(act.before)}}
      else if(todo&&!act.moved){const p=part(todo.near||todo.into);
        if(!p||todo.into&&!series(p)&&next()===null)todo=null;
        else if(todo.near){if(act.hit&&act.hit!==p.k){const k=act.hit;todo=null;pairUp(p.k,k);h.play('join');sel={p:p.k}}}
        else if(act.on){const one=series(p),i=next();if(K.insert(s(),act.on.w,[act.on.x,act.on.y],p,one?null:i,T)){h.commit(act.before);h.play('join')}if(one||next()===null)stop(p.k)}}
      else if(draft?.pts&&!(draft.from.p&&same(draft.from,draft.to))&&!(draft.from.w&&draft.from.w===draft.to.w)){const E=c=>c.p?{p:c.p,i:c.i}:c.w?{w:c.w}:null,k=h.uid();s().wires.push({k,a:E(draft.from),b:E(draft.to),pts:draft.pts,color:'黒'});K.mend(s());h.commit(act.before);h.play(draft.to.p||draft.to.w?'join':'put')}
      else if(act.base){if(act.moved){if(act.before!==h.snap()){const o=keys().size===1&&part([...keys()][0]);if(!(o&&slip(o))){if(keys().size)K.avoid(s(),keys(),T);K.mend(s());h.play('put')}}h.commit(act.before)}
        else if(tool==='multi'&&act.had){const o=new Set(whole(act.k));setSel([...keys()].filter(k=>!o.has(k)))}
        else if(tool==='move'&&act.had)setSel(whole(act.k))}
      else if(box){const[a,b,c,d]=box,x0=Math.min(a,c),x1=Math.max(a,c),y0=Math.min(b,d),y1=Math.max(b,d);setSel([...keys(),...s().parts.filter(p=>pins(p).every(f=>f.x>=x0&&f.x<=x1&&f.y>=y0&&f.y<=y1)).flatMap(p=>whole(p.k))])}
      else if((tool==='move'||tool==='multi')&&!act.moved)sel=null;
      act=draft=box=null;tip()}
    h.draw();if(say)$('sMsg').textContent=say};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('wheel',e=>{e.preventDefault();const q=at(e),z=clamp(V.s*Math.exp(-e.deltaY/400),2.5,70),k=V.s/z;V.cx=q[0]+(V.cx-q[0])*k;V.cy=q[1]+(V.cy-q[1])*k;V.s=z;zoomed=true;place(true)},{passive:false});
  el.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});

  /* まだつないでいない2本足の部品を線の上で離したら、その線の途中に入れる */
  function slip(p){if(!series(p)||T(p).out||free(p).length<2)return false;const f=pins(p),c=[(f[0].x+f[1].x)/2,(f[0].y+f[1].y)/2],w=s().wires.map(w=>({w,n:K.nearest(w.pts,c)})).sort((a,b)=>a.n.d-b.n.d)[0];
    if(!w||w.n.d>1.5||!K.insert(s(),w.w.k,w.n.p.map(Math.round),p,null,T))return false;h.play('join');return true}

  /* ---------- ボタン ---------- */
  const edit=f=>{const b=h.snap();f(s());h.commit(b);h.draw()};
  function setTool(v){tool=v;pin=todo=null;if(v!=='move'&&v!=='multi')sel=null;for(const b of $('sTool').children)b.setAttribute('aria-pressed',b.dataset.v===v);draw()}
  $('sTool').onclick=e=>{const b=e.target.closest('button');if(b)setTool(b.dataset.v)};
  $('sFit').onclick=fit;
  /* まとめて複製：元のそばの、空いている所へ置く */
  function copy(){const set=keys();if(!set.size)return;const a=s().parts.filter(p=>set.has(p.k)),B=p=>K.boxOf(T(p),p),all=s().parts.map(B),b=a.map(B),x0=Math.min(...b.map(q=>q[0])),y0=Math.min(...b.map(q=>q[1])),x1=Math.max(...b.map(q=>q[2])),y1=Math.max(...b.map(q=>q[3]));let r=[4,4],d=1e9;
    for(let y=-160;y<=160;y+=2)for(let x=-160;x<=160;x+=2){const e=Math.hypot(x,y)+(x<0||y<0?4:0);if(e<d&&!all.some(q=>x0+x-3<q[2]&&x1+x+3>q[0]&&y0+y-5<q[3]&&y1+y+3>q[1])){d=e;r=[x,y]}}
    const c=K.copyMany(s(),set,...r,h.uid,h.ref);edit(q=>{q.parts.push(...c.parts);q.wires.push(...c.wires);q.tags.push(...c.tags);if(c.near.length)q.near=[...(q.near||[]),...c.near]});setSel(c.parts.map(p=>p.k));h.play('put');
    const w=el.clientWidth/V.s/2,H=el.clientHeight/V.s/2;if(x0+r[0]<V.cx-w||x1+r[0]>V.cx+w||y0+r[1]<V.cy-H||y1+r[1]>V.cy+H){V.cx=(x0+x1)/2+r[0];V.cy=(y0+y1)/2+r[1];zoomed=true;place()}draw()}
  $('sCopy').onclick=copy;
  $('sGrp').onclick=()=>edit(q=>{const g=h.uid(),k=keys();for(const p of q.parts)if(k.has(p.k))p.g=g});
  $('sUn').onclick=()=>edit(q=>{const k=keys();for(const p of q.parts)if(k.has(p.k))delete p.g});
  $('sRef').onchange=e=>{const v=e.target.value.trim().slice(0,8);if(!sel?.p)return;const k=sel.p;if(v)h.rename(k,v);else e.target.value=part(k).ref};
  $('sRot').onclick=()=>edit(q=>{const p=q.parts.find(p=>p.k===sel.p),a=K.boxOf(T(p),p);p.r=(p.r+1)%4;const b=K.boxOf(T(p),p);p.x+=Math.round((a[0]+a[2]-b[0]-b[2])/2);p.y+=Math.round((a[1]+a[3]-b[1]-b[3])/2);K.sync(q,T)});
  const kill=()=>edit(q=>{if(keys().size)for(const k of keys())K.removePart(q,k);else if(sel?.w)K.cut(q,sel.w,sel.q);sel=null});
  $('sDel').onclick=$('sCut').onclick=kill;
  $('sCol').innerHTML=Object.entries(WCOL).map(([k,v])=>`<button data-v="${k}" aria-label="${k}" style="--c:${v}"></button>`).join('');
  $('sCol').onclick=e=>{const b=e.target.closest('button');if(b)edit(q=>{sel.w=K.isolate(q,sel.w,sel.q);wire(sel.w).color=b.dataset.v;K.mend(q)})};
  $('sNote').onchange=e=>{const v=e.target.value.trim().slice(0,30),k=sel?.w;if(k)edit(q=>{const m=sel.w=K.isolate(q,k,sel.q),w=wire(m);if(v)w.note=v;else delete w.note;K.mend(q)})};
  $('sNear').onclick=()=>{const k=[...keys()];if(k.length===2)pairUp(...k);else{todo={near:k[0]};h.draw()}};
  const stop=k=>{todo=null;sel=k?{p:k}:sel};
  $('sInto').onclick=()=>{todo={into:sel.p,skip:new Set()};h.draw()};
  /* 足を1つ飛ばす。nc なら「未使用」の印も付ける */
  const skip=nc=>{const k=todo?.into,i=next();if(i===null)return;if(nc)setTag({p:k,i},{nc:true});else todo.skip.add(i);if(next()===null)stop(k);h.draw()};
  $('sSkip').onclick=()=>skip(false);$('sSkipNc').onclick=()=>skip(true);
  /* 選んだ部品の、まだ何も決めていない足（なければ1番）の設定を開く */
  $('sPins').onclick=()=>{const k=sel.p,f=free(part(k)),i=f.find(i=>pins(part(k))[i].name!=='未使用')??f[0]??0;setTool('pin');pin={p:k,i};h.draw()};
  $('sStop').onclick=()=>{todo=null;h.draw()};
  const setTag=(q,g)=>edit(s=>{s.tags=s.tags.filter(x=>!same(x,q));if(g)s.tags.push({p:q.p,i:q.i,...g})});
  $('sTag').onchange=e=>{const v=e.target.value.trim().slice(0,12);if(pin)setTag(pin,v?{name:v}:null)};
  $('sNames').onclick=e=>{const b=e.target.closest('button');if(b&&pin)setTag(pin,b.getAttribute('aria-pressed')==='true'?null:{name:b.dataset.n})};
  $('sNc').onclick=()=>{if(pin)setTag(pin,s().tags.find(g=>same(g,pin))?.nc?null:{nc:true})};

  /* ---------- 部品を置く ---------- */
  /* 新しい部品は、いま見ている所の近くで、ほかと重ならない所へ */
  function seat(p,x,y,mx=7,my=6){const o=s().parts.map(q=>K.boxOf(T(q),q)),b=K.boxOf(T(p),{...p,x:0,y:0});let r=null,d=1e9;
    for(let j=-70;j<=70;j+=1)for(let i=-90;i<=90;i+=1){const e=Math.hypot(i,j*1.3);if(e>=d)continue;const X=x+i,Y=y+j;if(!o.some(q=>X+b[0]-mx<q[2]&&X+b[2]+mx>q[0]&&Y+b[1]-my<q[3]&&Y+b[3]+my>q[1])){d=e;r=[X,Y]}}
    [p.x,p.y]=r||[x,y];return p}
  return{draw,place,V,under,get busy(){return!!(act||draft)},get zoomed(){return zoomed},set zoomed(v){zoomed=v},fit,setTool,key(e){if(!sel)return;if(e.key==='Delete'||e.key==='Backspace')kill();else if(e.key==='r'&&sel.p)$('sRot').click()},
    size(){zoomed?place():fit()},reset(){sel=pin=act=draft=todo=null;spot=[];zoomed=false},
    /* to = 一覧から引き出して離した場所（画面の座標） */
    add(p,to){const b=K.boxOf(T(p),{...p,x:0,y:0}),c=to?at({clientX:to[0],clientY:to[1]}):[V.cx,V.cy];edit(q=>{q.parts.push(seat(p,Math.round(c[0]-(b[0]+b[2])/2),Math.round(c[1]-(b[1]+b[3])/2),...(to?[1,2]:[])));if(to)slip(q.parts.at(-1))});sel={p:p.k};{const c=K.boxOf(T(p),part(p.k)),w=el.clientWidth/V.s/2,H=el.clientHeight/V.s/2;if(c[0]<V.cx-w||c[2]>V.cx+w||c[1]-3<V.cy-H||c[3]>V.cy+H)fit()}if(tool!=='move')setTool('move');else draw();h.play('put')},
    /* 基板にある部品をまとめて持ってくる。並びは基板に合わせ、間を広げる */
    bring(a){const first=!s().parts.length,e=extent();edit(q=>{const y0=Math.min(...a.map(p=>p.y)),x0=Math.min(...a.map(p=>p.x));for(const p of a)q.parts.push(seat({k:p.k,ref:p.ref,t:p.t,r:p.r,x:0,y:0},(first?0:e[0]+3)+(p.x-x0)*3,(first?0:e[3]+3)+(p.y-y0)*3))});sel=null;fit()},
    /* 確認の一覧から、その場所を見せる */
    show(a,q,one){if(one&&part(a[0]?.p))setTool('pin');else if(tool==='pin'||tool==='wire')setTool('move');sel=pin=todo=null;if(one&&part(a[0]?.p))pin={p:a[0].p,i:a[0].i};spot=q?[q]:a.map(e=>{const p=part(e.p);return p&&pins(p)[e.i]}).filter(Boolean).map(f=>[f.x,f.y]);if(spot.length){const X=spot.map(p=>p[0]),Y=spot.map(p=>p[1]);look([Math.min(...X)-9,Math.min(...Y)-8,Math.max(...X)+9,Math.max(...Y)+8],20);zoomed=true}draw()},
    say(t){$('sMsg').textContent=t},
    /* 基板の横の回路図：選んだ部品の組 m と、調べている足 e を光らせて、層 L に描く */
    mirror(L,m,e){const o=[sel,pin,draft];sel=m.size?{m,off:true}:null;pin=e&&part(e.p)?e:null;draft=null;try{paint(L,s())}finally{[sel,pin,draft]=o}},extent};
}
