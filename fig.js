/* レポート用回路図の画面：記号を置く、線を引く、名前を動かす、EPSなどに書き出す。
   データは figure.js と syms.js、図の形は scene.js。h は app.js から受け取る。 */
import {esc} from './parts.js';
import * as K from './sch.js';
import {SYMS,T,bounds,cleanSym} from './syms.js';
import {scene,labels,icWidth,draw as art,sizeOf,eps,pdf,svg,GRID} from './scene.js';
import {emptyFig,fromSch,compare,polish,route} from './figure.js';
import {odd} from './tex.js';
import {layer,raw,viewer} from './paint.js';
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function createFig(h){
  const el=$('fsheet'),g=el.querySelector('.w'),V={s:14,cx:30,cy:16};let tool='move',sel=null,spot=[],zoomed=false,act=null,pinch=null,draft=null,change=false,size=[0,0];const ptr=new Map();
  const s=()=>h.S().fig,o=()=>h.look(),part=k=>s()?.parts.find(p=>p.k===k),wire=k=>s()?.wires.find(w=>w.k===k),pins=p=>K.pinsOf(T(p),p),area=p=>T(p).area(p);
  const same=(a,b)=>a&&b&&a.p===b.p&&a.i===b.i;

  /* ---------- 見る場所 ---------- */
  const show=viewer(el,el.querySelector('svg'),g,(svg,x,y)=>{const z=V.s*(V.s<9?4:2);svg.style.backgroundSize=`${z}px ${z}px`;svg.style.backgroundPosition=`${x}px ${y}px`}),paint=layer(g);
  function place(live){const w=el.clientWidth,H=el.clientHeight;if(w)show(w/2-V.cx*V.s,H/2-V.cy*V.s,V.s,1,live)}
  function look([a,b,c,d],max=20){V.s=clamp(Math.min(el.clientWidth/(c-a),el.clientHeight/(d-b)),2,max);V.cx=(a+c)/2;V.cy=(b+d)/2;place()}
  const frame=b=>{const w=o().wide/GRID,c=(b[0]+b[2])/2;return[c-w/2,b[1]-1.5,w,b[3]-b[1]+3]};
  function fit(){const b=s()&&scene(s(),o()).box;if(b){const f=frame(b);look([Math.min(b[0],f[0])-2,b[1]-3,Math.max(b[2],f[0]+f[2])+2,b[3]+3])}else look([0,0,o().wide/GRID+4,36]);zoomed=false}

  /* ---------- 絵 ---------- */
  function draw(){
    const q=s();$('rNone').hidden=!!q;$('rBar').hidden=!q;if(!q){paint([]);$('rMsg').textContent='';$('rPart').hidden=$('rWire').hidden=$('rSize').hidden=true;return}
    if(sel?.p&&!part(sel.p)||sel?.w&&!wire(sel.w))sel=null;
    const v=scene(q,o());size=sizeOf(v);const p=sel?.p&&part(sel.p),w=sel?.w&&wire(sel.w),R=(b,m,x='')=>`<rect x="${b[0]-m}" y="${b[1]-m}" width="${b[2]-b[0]+2*m}" height="${b[3]-b[1]+2*m}" rx=".5" ${x}/>`,hot='fill="var(--hot)" fill-opacity=".12" stroke="var(--hot)" stroke-width=".14"';
    let t='',top='';if(v.box){const f=frame(v.box);t+=`<rect x="${f[0]}" y="${f[1]}" width="${f[2]}" height="${f[3]}" fill="none" stroke="#5b7f99" stroke-width=".12" stroke-dasharray=".8 .6"/>`}
    if(p){t+=R(area(p),.5,hot);for(const l of labels(p,o()))t+=R(l.box,.25,sel.l===l.i?hot:'fill="none" stroke="var(--hot)" stroke-width=".1" stroke-dasharray=".5 .4"')}
    if(w)t+=line(K.section(q,w.k,sel.q),'var(--hot)',.9,.4);
    if(tool==='wire')top+=q.parts.flatMap(p=>pins(p)).map(f=>`<circle cx="${f.x}" cy="${f.y}" r=".45" fill="#fff" stroke="#1c5fd4" stroke-width=".18"/>`).join('');
    top+=K.loose(q).map(({q:z})=>`<circle cx="${z[0]}" cy="${z[1]}" r=".6" fill="#fff" stroke="var(--hot)" stroke-width=".25"/>`).join('');
    if(draft?.pts)top+=line(draft.pts,'var(--hot)',.4,1);
    top+=[...(draft?[draft.from,draft.to]:[]),...spot.map(([x,y])=>({x,y}))].filter(Boolean).map(e=>`<circle cx="${e.x}" cy="${e.y}" r="1.1" fill="none" stroke="var(--hot)" stroke-width=".3"/>`).join('');
    paint([raw('under',t),...v.items.map((i,n)=>{const d=art({...v,items:[i]});return{k:n,sig:d,html:()=>d}}),raw('top',top)]);bar()}
  const line=(v,c,w,a)=>`<path d="M${v.map(q=>q.join(' ')).join('L')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${a}"/>`;
  const over=()=>size[0]>o().wide+.05;
  const sizeText=()=>`横${size[0].toFixed(1)} × 縦${size[1].toFixed(1)} mm`;
  function bar(){
    const p=sel?.p&&part(sel.p),w=sel?.w&&wire(sel.w),t=p&&SYMS[p.t],put=(i,v)=>{if(document.activeElement!==$(i))$(i).value=v},show=(i,v)=>{$(i).hidden=!v};
    show('rPart',!!p);show('rWire',!!w);show('rSize',size[0]>0);$('rSize').textContent=sizeText();$('rSize').classList.toggle('err',over());
    if(p){put('rRef',p.ref);put('rVal',p.val);show('rPins',p.t==='IC');if(p.t==='IC')put('rPins',['l','r'].map(k=>p.ic.filter(q=>q.s===k).map(q=>q.n).join(', ')).join(' | '));
      show('rRot',p.t!=='IC');show('rFlip',t.pins.length===3);show('rLen',!!t.long);show('rValL',!['TXT','N','G','FG'].includes(p.t));show('rKind',t.pins.length>0)}
    const no=p?[...new Set([p.ref,p.val,...(p.ic||[]).map(q=>q.n)].flatMap(odd))]:[];
    $('rMsg').textContent=no.length?`図に使えない文字：${no.join(' ')}`:p||w?'':tool==='wire'?'足から足へなぞると線になります。線の途中にもつなげます':s().parts.length?'記号、名前、線をドラッグで動かします。記号を選ぶと、名前と値を直せます':'左の一覧から記号を選ぶか、ここへ引き出します'}

  /* ---------- 触る ---------- */
  const at=e=>{const r=el.getBoundingClientRect();return[V.cx+(e.clientX-r.left-r.width/2)/V.s,V.cy+(e.clientY-r.top-r.height/2)/V.s]};
  function nearPin(q,px){let r=null,m=px/V.s;for(const p of s().parts)pins(p).forEach((f,i)=>{const d=Math.hypot(f.x-q[0],f.y-q[1]);if(d<m){m=d;r={p:p.k,i,x:f.x,y:f.y}}});return r}
  function nearWire(q,px){let r=null,m=px/V.s;for(const w of s().wires){const n=K.nearest(w.pts,q);if(n.d<m){m=n.d;const p=n.p.map(Math.round);r={w:w.k,x:p[0],y:p[1]}}}return r}
  const pick=q=>nearPin(q,22)||nearWire(q,14)||{x:Math.round(q[0]),y:Math.round(q[1])};
  const inside=(b,q,m)=>q[0]>=b[0]-m&&q[0]<=b[2]+m&&q[1]>=b[1]-m&&q[1]<=b[3]+m;
  function drop(){if(act?.moved&&act.base)h.restore(act.before);act=draft=null}
  let raf=0;const later=()=>{raf||=requestAnimationFrame(()=>{raf=0;draw()})};
  const mid=()=>{const[a,b]=[...ptr.values()];return{x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}};
  el.addEventListener('pointerdown',e=>{
    if(!s()||e.button>0||e.target.closest('button')||(e.pointerType==='touch'&&act?.pen))return;
    document.activeElement?.blur?.();try{el.setPointerCapture(e.pointerId)}catch{}
    if(e.pointerType==='pen'){ptr.clear();pinch=null;drop()}
    ptr.set(e.pointerId,e);if(ptr.size===2){drop();pinch=mid();later();return}if(ptr.size>2)return;
    const q=at(e),m=(e.pointerType==='touch'?12:6)/V.s;spot=[];act={id:e.pointerId,q,x:e.clientX,y:e.clientY,cx:V.cx,cy:V.cy,pen:e.pointerType==='pen',before:h.snap()};
    if(tool==='wire'){const c=pick(q);if(c.p||c.w)draft={from:c,trail:[[c.x,c.y]]}}
    else{const P=[...s().parts].reverse(),L=P.flatMap(p=>labels(p,o())),l=L.find(l=>inside(l.box,q,0))||L.find(l=>l.p===sel?.p&&inside(l.box,q,m)),w=l?null:nearWire(q,7),p=l||w?null:P.find(p=>inside(area(p),q,m)),n=w||(l||p?null:nearWire(q,16));
      act.base=structuredClone(s());
      if(l)sel={p:l.p,l:l.i};else if(n){sel={w:n.w,q:[n.x,n.y]};const v=wire(n.w).pts;let m=1e9;for(let i=0;i<v.length-1;i++){const d=K.nearest([v[i],v[i+1]],q).d;if(d<m){m=d;act.seg=i}}}
      else if(p)sel={p:p.k};else act.base=null}
    later()});
  el.addEventListener('pointermove',e=>{
    if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,e);
    if(pinch){if(ptr.size<2)return;const m=mid(),r=el.getBoundingClientRect(),z=clamp(V.s*m.d/(pinch.d||1),2,80),bx=V.cx+(pinch.x-r.left-r.width/2)/V.s,by=V.cy+(pinch.y-r.top-r.height/2)/V.s;V.s=z;V.cx=bx-(m.x-r.left-r.width/2)/z;V.cy=by-(m.y-r.top-r.height/2)/z;pinch=m;zoomed=true;place(true);return}
    if(!act||act.id!==e.pointerId)return;const q=at(e);
    if(draft){const l=draft.trail.at(-1);if(Math.hypot(q[0]-l[0],q[1]-l[1])>.25)draft.trail.push(q);
      const c=pick(q),f=draft.from;draft.to=c;const A=[f.x,f.y],B=[c.x,c.y],P=s().parts;draft.pts=A[0]===B[0]&&A[1]===B[1]?null:K.dodge(K.ortho([...draft.trail,B],A,B),P.flatMap(p=>pins(p).map(f=>[f.x,f.y])),P.filter(p=>p.k!==f.p&&p.k!==c.p).map(area),P.filter(p=>p.k===f.p||p.k===c.p).map(area));later();return}
    if(!act.moved&&Math.hypot(e.clientX-act.x,e.clientY-act.y)<6)return;act.moved=true;const dx=q[0]-act.q[0],dy=q[1]-act.q[1],rx=Math.round(dx),ry=Math.round(dy);
    if(act.base&&sel?.l!==undefined){const f=structuredClone(act.base),p=f.parts.find(p=>p.k===sel.p),a=p.l||[[0,0],[0,0]];a[sel.l]=[a[sel.l][0]+Math.round(dx*2)/2,a[sel.l][1]+Math.round(dy*2)/2];p.l=a;h.S().fig=f;later()}
    else if(act.base&&sel?.p){h.S().fig=K.movePart(act.base,sel.p,rx,ry,T);later()}
    else if(act.base&&sel?.w){h.S().fig=K.moveSeg(act.base,sel.w,act.seg,rx,ry);sel.q=K.nearest(wire(sel.w).pts,q).p.map(Math.round);later()}
    else{V.cx=act.cx-(e.clientX-act.x)/V.s;V.cy=act.cy-(e.clientY-act.y)/V.s;zoomed=true;place(true)}});
  const end=e=>{if(!ptr.delete(e.pointerId))return;if(pinch){if(!ptr.size)pinch=null;return}if(!act||act.id!==e.pointerId)return;
    if(e.type==='pointercancel')drop();
    else{
      if(draft?.pts&&!(draft.from.p&&same(draft.from,draft.to))&&!(draft.from.w&&draft.from.w===draft.to.w)){const E=c=>c.p?{p:c.p,i:c.i}:c.w?{w:c.w}:null;s().wires.push({k:h.uid(),a:E(draft.from),b:E(draft.to),pts:draft.pts,color:'黒'});K.mend(s());h.commit(act.before);h.play(draft.to.p||draft.to.w?'join':'put')}
      else if(act.base){if(act.moved){if(act.before!==h.snap()){K.mend(s());h.play('put')}h.commit(act.before)}}
      else if(tool==='move'&&!act.moved)sel=null;
      act=draft=null}
    h.draw()};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('wheel',e=>{e.preventDefault();const q=at(e),z=clamp(V.s*Math.exp(-e.deltaY/400),2,80),k=V.s/z;V.cx=q[0]+(V.cx-q[0])*k;V.cy=q[1]+(V.cy-q[1])*k;V.s=z;zoomed=true;place(true)},{passive:false});
  el.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});

  /* ---------- ボタン ---------- */
  const edit=f=>{const b=h.snap();f(s());h.commit(b);h.draw()},onPart=f=>{if(sel?.p)edit(()=>f(part(sel.p)))};
  function setTool(v){tool=v;if(v!=='move')sel=null;for(const b of $('rTool').children)b.setAttribute('aria-pressed',b.dataset.v===v);draw()}
  $('rTool').onclick=e=>{const b=e.target.closest('button');if(b)setTool(b.dataset.v)};
  $('rFit').onclick=fit;
  $('rRef').onchange=e=>onPart(p=>{p.ref=e.target.value.trim().slice(0,60)});$('rVal').onchange=e=>onPart(p=>{p.val=e.target.value.trim().slice(0,60)});
  $('rRot').onclick=()=>onPart(p=>{p.r=(p.r+1)%4;delete p.l;route(K.sync(s(),T),o(),p.k)});
  $('rFlip').onclick=()=>onPart(p=>{if(p.r%2)p.r=(p.r+2)%4;if(p.m)delete p.m;else p.m=true;delete p.l;route(K.sync(s(),T),o(),p.k)});
  for(const[i,d]of[['rShort',-2],['rLong',2]])$(i).onclick=()=>onPart(p=>{p.n=clamp((p.n||8)+d,4,60)});
  const kill=()=>{if(sel)edit(q=>{if(sel.p)K.removePart(q,sel.p);else K.cut(q,sel.w,sel.q);sel=null})};$('rDel').onclick=$('rCut').onclick=kill;
  /* ICの足の名前「左, 左 | 右, 右」。並び順で同じ足とみなし、線を付け直す */
  $('rPins').onchange=e=>onPart(p=>{const v=e.target.value.split('|').map(t=>t.split(/[,、，]/).map(x=>x.trim().slice(0,30)).filter(Boolean)),N={l:v[0]||[],r:v[1]||[]};if(!N.l.length&&!N.r.length){e.target.value='';return}
    const c={l:0,r:0},ic=[],from=[],to=[];p.ic.forEach((q,i)=>{const n=N[q.s][c[q.s]++];if(n!==undefined){to[i]=ic.length;ic.push({n,s:q.s});from.push(p.o?.[i]??null)}});for(const k of['l','r'])for(;c[k]<N[k].length;){ic.push({n:N[k][c[k]++],s:k});from.push(null)}
    p.ic=ic;if(p.o)p.o=from;p.w=icWidth(ic,o());for(const w of s().wires)for(const n of['a','b'])if(w[n]?.p===p.k){const i=to[w[n].i];w[n]=i===undefined?null:{p:p.k,i}}K.sync(s(),T)});

  /* 記号を選ぶ窓 */
  const icon=k=>{const p=cleanSym({k:'x',t:k,x:0,y:0,ref:SYMS[k].ref||'',ic:[{n:'"A"',s:'l'},{n:'"K"',s:'l'},{n:'V_CC',s:'r'},{n:'V_O',s:'r'}]},h.uid),v=scene({parts:[p],wires:[],tags:[]},{pt:11,lw:.25}),b=v.box||[-1,-1,1,1],w=Math.max(12,b[2]-b[0]+1.5),H=Math.max(8,b[3]-b[1]+1.5);return`<svg viewBox="${(b[0]+b[2]-w)/2} ${(b[1]+b[3]-H)/2} ${w} ${H}" aria-hidden="true">${art(v)}</svg>`};
  function open(c){change=c;$('hSym').textContent=c?'記号を変える':'記号を置く';const n=c&&T(part(sel.p)).feet(part(sel.p)).length;
    $('symCards').innerHTML=Object.entries(SYMS).filter(([k,t])=>!c||k!=='IC'&&t.pins.length===n).map(([k,t])=>`<div class="card"><button class="put" data-k="${k}">${icon(k)}<strong>${esc(t.name)}</strong></button></div>`).join('')||'<p>同じ本数の足を持つ記号がありません。</p>';$('dSym').showModal();$('dSym').querySelector('.db').scrollTop=0}
  /* 左の一覧に並べる記号 */
  const cards=()=>Object.entries(SYMS).map(([k,t])=>`<div class="card"><button class="put" data-k="${k}">${icon(k)}<strong>${esc(t.name)}</strong></button></div>`).join('');
  $('rKind').onclick=()=>open(true);
  const count=a=>{let n=1;while(s().parts.some(p=>p.ref===`${a}_${n}`))n++;return`${a}_${n}`};
  const NAME={R:'R',C:'C',CP:'C',L:'L',D:'"D"',DS:'"D"',DZ:'"D"',LED:'"D"',QN:'"Q"',QN0:'"Q"',QP:'"Q"',NPN:'"Q"',IC:'"U"',E:'V',VS:'V',AC:'V',PG:'V',SW:'"S"'};
  $('symCards').onclick=e=>{const b=e.target.closest('.put');if(!b)return;const k=b.dataset.k;$('dSym').close();onPart(p=>{p.t=k;delete p.l;delete p.m;K.sync(s(),T)})};
  function putSym(k,to){
    if(!s()){const b=h.snap();h.S().fig=emptyFig();h.commit(b);h.draw()}const c=to?at({clientX:to[0],clientY:to[1]}):[V.cx,V.cy],m0=to?1:3;
    const p=cleanSym({k:h.uid(),t:k,x:0,y:0,r:0,ref:SYMS[k].ref??(NAME[k]?count(NAME[k]):''),ic:k==='IC'?[{n:'"1"',s:'l'},{n:'"2"',s:'l'},{n:'"4"',s:'r'},{n:'"3"',s:'r'}]:undefined},h.uid);if(k==='IC')p.w=icWidth(p.ic,o());
    const b0=bounds(p),B=s().parts.flatMap(p=>[area(p),...labels(p,o()).map(l=>l.box)]);let r=c.map(Math.round),m=1e9;for(let j=-40;j<=40;j++)for(let i=-60;i<=60;i++){const d=Math.hypot(i,j*1.3);if(d>=m)continue;const x=Math.round(c[0])+i,y=Math.round(c[1])+j;if(!B.some(q=>x+b0[0]-m0<q[2]&&x+b0[2]+m0>q[0]&&y+b0[1]-m0<q[3]&&y+b0[3]+m0>q[1])){m=d;r=[x,y]}}
    [p.x,p.y]=r;edit(q=>q.parts.push(p));sel={p:p.k};setTool('move');h.play('put')}

  /* 作る、作り直す、整える */
  const build=()=>{const S=h.S();if(!S.sch.parts.length){$('rNoneMsg').textContent='先に「回路図」で部品を置いてください。';return}$('rNoneMsg').textContent=$('rMsg').textContent='作っています…';setTimeout(()=>{const b=h.snap();S.fig=fromSch(S.sch,h.T,h.uid,o());sel=null;h.commit(b);$('rNoneMsg').textContent='';h.draw();fit()},40)};
  $('rMake').onclick=build;$('rBlank').onclick=()=>{const b=h.snap();h.S().fig=emptyFig();h.commit(b);h.draw();fit()};
  $('rTidy').onclick=()=>{if(!s().parts.length)return;$('rMsg').textContent='整えています…';setTimeout(()=>{const b=h.snap();h.S().fig=polish(structuredClone(s()),o());h.commit(b);h.draw();fit()},40)};
  $('cRemake').onclick=()=>{$('dCmp').close();h.ask('回路図から作り直しますか？ いまの図は置き換わります（「戻す」で戻せます）。','作り直す',build)};
  let found=[];$('rCmp').onclick=()=>{found=compare(s(),h.S().sch,h.T);$('cNote').textContent=h.S().sch.parts.length?found.length?`${found.length}件の違いがあります。選ぶと、その場所を表示します。`:'つながりは回路図と同じです。':'回路図に部品がないため、比べられません。';$('cmpList').innerHTML=found.map((q,n)=>`<button data-n="${n}">${esc(q.text)}</button>`).join('');$('dCmp').showModal()};
  $('cmpList').onclick=e=>{const b=e.target.closest('button');if(!b)return;const q=found[b.dataset.n];$('dCmp').close();setTool('move');spot=q.at?[q.at]:q.pins.map(a=>{const p=part(a.p);return p&&pins(p)[a.i]}).filter(Boolean).map(f=>[f.x,f.y]);if(spot.length){const X=spot.map(p=>p[0]),Y=spot.map(p=>p[1]);look([Math.min(...X)-9,Math.min(...Y)-8,Math.max(...X)+9,Math.max(...Y)+8],24);zoomed=true}draw();$('rMsg').textContent=q.text};

  /* 書き出す */
  function facts(){const l=o();$('xSize').textContent=`${sizeText()}　`+(over()?`幅${l.wide/10} cmより広いので、縮めて貼ると文字は${(l.pt*l.wide/size[0]).toFixed(1)} ptになります。`:`幅${l.wide/10} cmに、文字${l.pt} ptのまま入ります。`);$('xSize').classList.toggle('err',over());$('xPt').value=l.pt;$('xLw').value=l.lw;$('xWide').value=l.wide}
  $('rOut').onclick=()=>{$('xMsg').textContent='';if(!size[0]){$('rMsg').textContent='先に記号を置いてください';return}facts();$('dExp').showModal();$('dExp').querySelector('.db').scrollTop=0};
  for(const[i,k]of[['xPt','pt'],['xLw','lw'],['xWide','wide']])$(i).onchange=e=>{h.setLook(k,+e.target.value);if(k==='pt'&&s()?.parts.some(p=>p.t==='IC')){const b=h.snap();for(const p of s().parts)if(p.t==='IC')p.w=icWidth(p.ic,o());K.sync(s(),T);h.commit(b)}h.draw();facts()};
  const tell=t=>{$('xMsg').textContent=t};
  for(const b of document.querySelectorAll('[data-out]'))b.onclick=()=>{const v=scene(s(),o()),k=b.dataset.out;h.write(h.file()+'.'+k,k==='eps'?eps(v,h.file(),h.today()):k==='pdf'?pdf(v):svg(v),{eps:'application/postscript',pdf:'application/pdf',svg:'image/svg+xml'}[k],tell)};
  $('xTex').onclick=()=>navigator.clipboard.writeText(`\\begin{figure}[tb]\n  \\centering\n  \\includegraphics${over()?`[width=${o().wide}mm]`:''}{${h.file()}}\n  \\caption{}\n  \\label{fig:}\n\\end{figure}\n`).then(()=>tell('LaTeXの文をコピーしました。'),()=>tell('コピーできませんでした。'));

  return{draw,place,V,get busy(){return!!(act||draft)},cards,add:putSym,get zoomed(){return zoomed},set zoomed(v){zoomed=v},fit,key(e){if(!sel)return;if(e.key==='Delete'||e.key==='Backspace')kill();else if(e.key==='r'&&sel.p)$('rRot').click()},
    size(){zoomed?place():fit()},reset(){sel=act=draft=null;spot=[];zoomed=false}};
}
