/* はんだ付け用の画面：裏返した図を見ながら、部品と配線を1つずつ消し込む。ここでは設計は変えられない。
   済みの印は doc.done = {部品や線の番号: そのときの内容}。印を付けた後で場所が変わると、内容が合わなくなり「変更あり」に戻る。 */
import {U,PITCH,MARKS,esc,feet,box,draw as partSVG} from './parts.js';
import {KINDS,WCOL,cells,length,drawWire,dist} from './wires.js';
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),at=v=>(v+.5)*U;
export function createSolder(h){
  const el=$('dview'),g=el.querySelector('.w'),V={s:16,cx:18,cy:13};let back=true,cur=null,zoomed=false,rows=[],lock=null;const ptr=new Map();let act=null,pinch=null;
  const S=()=>h.S(),T=h.T,m=()=>back?-1:1,done=()=>h.doc().done||{},ok=r=>done()[r.k]===r.sig,stale=r=>r.k in done()&&!ok(r);
  const pos=q=>`横${q[0]+1} 縦${q[1]+1}`;
  /* 作業の一覧。順番：表のジャンパ線 → 背の低い部品から → 裸の線 → 被覆線 */
  function build(){
    const s=S(),here={};for(const p of s.parts)for(const f of feet(T(p),p))(here[f.x+','+f.y]??=[]).push(`${p.ref}の${f.no}番${f.name&&f.name!=='未使用'?` ${f.name}`:''}`);
    const end=(q,w)=>here[q+'']?.join('・')||(s.wires.some(o=>o!==w&&cells(o).some(c=>c+''===q+''))?'ほかの線':'穴');
    const wire=(w,sec)=>({k:w.k,w,sec,back:w.kind!=='jump',sig:w.kind+(w.color||'')+w.pts.join(' '),title:`${end(w.pts[0],w)} → ${end(w.pts.at(-1),w)}`,sub:`${KINDS[w.kind]}${w.color?` ${w.color}`:''}、${Math.round(length(w))} mm。${w.pts.map(pos).join(' → ')}`,q:w.pts});
    const tall=p=>{const t=T(p),b=t.body;return t.span?0:t.tpl.k==='dip'?1:2+b.w*b.h/1e3},f1=p=>feet(T(p),p)[0];
    const part=p=>{const t=T(p),f=feet(t,p);return{k:p.k,p,sec:'部品',back:false,sig:[p.t,p.x,p.y,p.r,p.s??''].join(' '),title:`${p.ref}　${t.name}`,sub:[t.model,`1番の足は${pos([f[0].x,f[0].y])}`,t.mark!=='none'&&MARKS[t.mark]].filter(Boolean).join('、'),q:f.map(f=>[f.x,f.y])}};
    const near=(a,b)=>a.pts[0][1]-b.pts[0][1]||a.pts[0][0]-b.pts[0][0],W=k=>s.wires.filter(w=>w.kind===k).sort(near);
    rows=[...W('jump').map(w=>wire(w,'表のジャンパ線')),...[...s.parts].sort((a,b)=>tall(a)-tall(b)||a.ref.localeCompare(b.ref,'ja',{numeric:true})).map(part),...W('bare').map(w=>wire(w,'裏：裸の線・はんだ')),...W('ins').map(w=>wire(w,'裏：被覆線'))];
    if(cur&&!rows.some(r=>r.k===cur))cur=null}
  const row=()=>rows.find(r=>r.k===cur);

  function place(){const w=el.clientWidth,H=el.clientHeight;if(w)g.setAttribute('transform',`translate(${w/2},${H/2}) scale(${m()*V.s/U},${V.s/U}) translate(${-V.cx*U},${-V.cy*U})`)}
  function fit(){const b=S().board;if(!el.clientWidth)return;V.s=clamp(Math.min(el.clientWidth/(b.cols+2.4),(el.clientHeight-50)/(b.rows+2)),4,90);V.cx=b.cols/2-.3;V.cy=b.rows/2-22/V.s;zoomed=false;place()}
  function view(){
    const s=S(),r=row(),dim=k=>{const q=rows.find(r=>r.k===k);return q&&ok(q)&&k!==cur},fade=(k,x)=>dim(k)?`<g opacity=".32">${x}</g>`:x,dark=s.board.kind==='akizuki-b';
    const W=f=>s.wires.filter(f).map(w=>fade(w.k,drawWire(w,{on:w.k===cur,ghost:back&&w.kind==='jump'}))).join(''),/* 裏では足の番号を読むので、部品は薄くしない */
      P=s.parts.map(p=>{const x=partSVG(T(p),p,{back,flip:back,on:p.k===cur,dark});return back?x:fade(p.k,x)}).join('');
    const ends=r?(r.w?[r.q[0],r.q.at(-1)]:r.q):[];
    g.innerHTML=h.base(back,back)+(back?W(w=>w.kind!=='jump')+W(w=>w.kind==='jump')+P:P+W(w=>w.kind==='jump'))+ends.map((q,i)=>`<circle cx="${at(q[0])}" cy="${at(q[1])}" r="${r.p&&i?5.6:7}" fill="none" stroke="var(--hot)" stroke-width="${r.p&&i?1.5:2.4}"/>`).join('');
    $('dname').textContent=back?'裏（裏返した実物）':'表（部品面）';for(const b of $('dface').children)b.setAttribute('aria-pressed',(b.dataset.v==='back')===back)}
  function list(){
    let sec='';$('dlist').innerHTML=rows.map(r=>(r.sec!==sec?`<h3>${sec=r.sec}${r.p?'（背の低い順の目安）':''}</h3>`:'')+`<div class="job${ok(r)?' ok':''}"${r.k===cur?' aria-current="true"':''}><input type="checkbox" data-k="${esc(r.k)}" ${ok(r)?'checked':''} aria-label="${esc(r.title)}が済んだ"><button data-k="${esc(r.k)}"><span>${esc(r.title)}</span><small>${stale(r)?'<b>印を付けた後に変更あり。</b>':''}${esc(r.sub)}</small></button></div>`).join('')||'<p>基板に部品と配線を置くと、作業の一覧がここに出ます。</p>';
    const n=rows.filter(ok).length;$('dcount').textContent=rows.length?`${n} / ${rows.length} 済み`:'';$('dreset').disabled=!Object.keys(done()).length;
    const r=row();$('dmsg').textContent=r?`${r.title}（${r.sub}）`:rows.length&&n===rows.length?'全部済みました。電源を入れる前に、テスターでショートがないか確かめてください。':'一覧か図から、作業する所を選びます';$('dnext').textContent=r&&!ok(r)?'済み、次へ':'次へ';$('dnext').disabled=!rows.length||n===rows.length&&!(r&&!ok(r))}
  function draw(){build();view();list()}
  function select(k,scroll){
    cur=k;const r=row();if(r){if(r.back!==back){back=r.back;if(!zoomed)fit()}
      const X=r.q.map(q=>q[0]),Y=r.q.map(q=>q[1]),x=(Math.min(...X)+Math.max(...X))/2+.5,y=(Math.min(...Y)+Math.max(...Y))/2+.5,w=el.clientWidth/V.s/2-1.5,H=el.clientHeight/V.s/2-1.5;if(zoomed&&(Math.abs(x-V.cx)>w||Math.abs(y-V.cy)>H)){V.cx=x;V.cy=y}}
    place();view();list();if(scroll)$('dlist').querySelector('[aria-current]')?.scrollIntoView({block:'center'})}
  function mark(k,v){const r=rows.find(r=>r.k===k),d={...done()};if(v)d[k]=r.sig;else delete d[k];h.save(d);if(v)h.play('put')}
  const after=()=>{const i=rows.findIndex(r=>r.k===cur);return[...rows.slice(i+1),...rows.slice(0,Math.max(0,i))].find(r=>!ok(r))};
  $('dnext').onclick=()=>{const r=row();if(r&&!ok(r))mark(r.k,true);select(after()?.k??null,true)};
  $('dlist').onclick=e=>{const b=e.target.closest('button');if(b)select(b.dataset.k)};
  $('dlist').onchange=e=>{const k=e.target.dataset.k;mark(k,e.target.checked);if(e.target.checked&&k===cur)select(after()?.k??null,true);else{view();list()}};
  $('dface').onclick=e=>{const b=e.target.closest('button');if(b){back=b.dataset.v==='back';zoomed?place():fit();view()}};
  $('dfit').onclick=fit;$('dreset').onclick=()=>h.ask('済みの印を全部消しますか？ 部品と配線は変わりません。','印を消す',()=>{h.save({});cur=null;draw()});

  /* 図を触る：1本で動かす、2本で拡大、軽く触れると選ぶ */
  const mid=()=>{const[a,b]=[...ptr.values()];return{x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}};
  const pt=e=>{const r=el.getBoundingClientRect();return{x:V.cx+m()*(e.clientX-r.left-r.width/2)/V.s-.5,y:V.cy+(e.clientY-r.top-r.height/2)/V.s-.5}};
  function zoom(z,x,y,X=x,Y=y){const r=el.getBoundingClientRect(),bx=V.cx+m()*(x-r.left-r.width/2)/V.s,by=V.cy+(y-r.top-r.height/2)/V.s,b=S().board;V.s=clamp(z,4,110);V.cx=clamp(bx-m()*(X-r.left-r.width/2)/V.s,0,b.cols);V.cy=clamp(by-(Y-r.top-r.height/2)/V.s,0,b.rows);zoomed=true;place()}
  el.addEventListener('pointerdown',e=>{if(e.button>0||e.target.closest('button'))return;try{el.setPointerCapture(e.pointerId)}catch{}ptr.set(e.pointerId,e);if(ptr.size===2){pinch=mid();act=null}else if(ptr.size===1)act={id:e.pointerId,x:e.clientX,y:e.clientY,cx:V.cx,cy:V.cy}});
  el.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,e);
    if(pinch){if(ptr.size<2)return;const n=mid();zoom(V.s*n.d/(pinch.d||1),pinch.x,pinch.y,n.x,n.y);pinch=n;return}
    if(!act||act.id!==e.pointerId||!act.go&&Math.hypot(e.clientX-act.x,e.clientY-act.y)<8)return;act.go=true;const b=S().board;V.cx=clamp(act.cx-m()*(e.clientX-act.x)/V.s,0,b.cols);V.cy=clamp(act.cy-(e.clientY-act.y)/V.s,0,b.rows);zoomed=true;place()});
  const end=e=>{if(!ptr.delete(e.pointerId))return;if(pinch){if(!ptr.size)pinch=null;return}if(act&&!act.go&&e.type==='pointerup'){
      const q=pt(e),near=22/V.s;let best=null,d=near;for(const r of rows)if(r.w&&(r.w.kind!=='jump')===back){const n=dist(r.w,q);if(n<d){d=n;best=r}}
      if(!best||!back)for(const r of rows)if(r.p){const[a,b,c,f]=box(T(r.p),r.p);if(q.x>=a-.3&&q.x<=c+.3&&q.y>=b-.3&&q.y<=f+.3&&!(best&&d<.4)){best=r;break}}
      if(best){const keep=back;select(best.k,true);if(best.p&&keep!==back){back=keep;zoomed?place():fit();view()}}else{cur=null;view();list()}}
    act=null};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('wheel',e=>{e.preventDefault();zoom(V.s*Math.exp(-e.deltaY/400),e.clientX,e.clientY)},{passive:false});
  el.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});

  /* 作業中は、画面が自動で消えないようにする */
  async function awake(on){try{if(on&&!lock){lock=await navigator.wakeLock?.request('screen')??null;lock?.addEventListener('release',()=>{lock=null})}else if(!on&&lock){const l=lock;lock=null;await l.release()}}catch{lock=null}}
  return{draw,size(){zoomed?place():fit()},reset(){cur=null;zoomed=false;back=true},open(v){awake(v)}}}
