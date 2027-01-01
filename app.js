import {PRESETS,BLOCKS,U,PITCH,COLORS,MARKS,esc,dip,row,dims,feet,box,draw as partSVG,thumb,cleanType} from './parts.js';
import {KINDS,WCOL,cells,route,length,dist,drawWire,nets,overlaps} from './wires.js';
import * as store from './store.js';
import {createInk,INKS} from './ink.js';
import {createSound} from './sound.js';
import {createSheet} from './sheet.js';
import {sync,empty as emptySch,nets as schNets} from './sch.js';
import {check,KIND} from './check.js';
import {createSolder} from './solder.js';
import {createFig} from './fig.js';
import {layer,raw as same,viewer} from './paint.js';
import {createMini} from './mini.js';
import {arrange as autoPlace,goal} from './place.js';
import {design,route as autoWire,lanes,powers} from './route.js';
import {calc,nice,FIELDS,J} from './calc.js';
import {GUIDE,steps} from './guide.js';
import {report,askPart,readPart,fixAsk} from './ai.js';
const VERSION='6.4.0';                                              /* 更新したら sw.js の V も同じにする */
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---------- データ ---------- */
/* S = 戻す対象：{board, parts, wires, groups:{ブロックの番号: 名前}, sch:製作用回路図}。部品と線の g が同じ物は1つのブロック */
let lib={},blocks={},docs={},doc=null,S=null,meta={cur:null,seen:[]},ui={dir:'h',swap:false,map:true,join:true,scrub:true,fix:'hold',width:'2.6',pc:0,mc:10,hist:'left',tap:true,snd:true,dbl:true,rat:true,near:10,gate:30,calc:FIELDS.map(f=>f[2]),pt:11,lw:.25,wide:85,shSch:true,shBoard:true,shRep:true,mini:true,split:.5,autoW:true,thru:true};
let tab='board',tool='move',view='both',flip=false,sel=new Set(),pick=null,zoomed=false,wk='bare',wc='赤',draft=null,marquee=null,laps=[],lapAt=-1,spot=[];
const V={s:20,cx:12.5,cy:7.5},past=[],future=[],snap=()=>JSON.stringify(S);
const sound=createSound(),keepUi=()=>{meta.ui=ui;touch('meta')};
const T=p=>lib[p.t],fpins=p=>feet(T(p),p),pbox=p=>box(T(p),p),pdims=p=>dims(T(p),p);
const sp=()=>S.parts.filter(p=>sel.has(p.k)),sw=()=>S.wires.filter(w=>sel.has(w.k)),only=()=>sel.size===1&&sp()[0]||null;
const whole=k=>{const i=[...S.parts,...S.wires].find(i=>i.k===k);return i?.g?[...S.parts,...S.wires].filter(q=>q.g===i.g).map(q=>q.k):[k]};

/* ---------- 自動保存 ---------- */
let dirty={},timer=0;
function note(t,bad){$('saved').textContent=t;$('saved').classList.toggle('bad',!!bad)}
function touch(...keys){for(const k of keys){dirty[k]=1;if(k==='lib')libAt++}note('保存中');clearTimeout(timer);timer=setTimeout(flush,0)}
async function flush(){
  clearTimeout(timer);const keys=Object.keys(dirty);if(!keys.length)return;dirty={};
  const put={};for(const k of keys)put[k]=k==='lib'?lib:k==='blocks'?blocks:k==='meta'?meta:docs[k.slice(2)]??null;
  try{await store.write(structuredClone(put));if(!Object.keys(dirty).length)note('保存済み')}
  catch{note('保存できません。書き出してください',true)}
}
function docChanged(){Object.assign(doc,S);doc.ink=pen.data;doc.time=Date.now();touch('c:'+doc.id)}
addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else if(tab==='solder')solder.open(true)});

function commit(before){S.groups=store.cleanGroups(S.groups,[...S.parts,...S.wires]);if(before===snap())return;past.push(before);if(past.length>200)past.shift();future.length=0;docChanged()}
function edit(f){const b=snap();f();commit(b);draw()}

/* ---------- 基板と置き場所 ---------- */
const B=()=>S.board,hole=(x,y)=>store.hasHole(B(),x,y);
const good=p=>fpins(p).every(f=>hole(f.x,f.y)),goodW=w=>cells(w).every(c=>hole(c[0],c[1]));
const gapTo=(a,b)=>Math.hypot(Math.max(a[0]-b[2],b[0]-a[2],0),Math.max(a[1]-b[3],b[1]-a[3],0));
const shiftP=(p,x,y)=>({...p,x:p.x+x,y:p.y+y}),shiftW=(w,x,y)=>({...w,pts:w.pts.map(q=>[q[0]+x,q[1]+y])});
/* まとまり（部品と線）を、(dx,dy) に一番近い置ける所へ。free なら他の部品と重ならない所を先に探す */
function seat(ps,ws,dx,dy,free){
  const all=[...ps.flatMap(fpins).map(f=>[f.x,f.y]),...ws.flatMap(cells)],X=all.map(a=>a[0]),Y=all.map(a=>a[1]),mine=new Set(ps.map(p=>p.k)),bx=ps.map(pbox);
  const others=free?S.parts.filter(q=>!mine.has(q.k)).map(pbox):[];
  for(const strict of free?[1,0]:[0]){let best=null,bd=1e9;
    for(let y=-Math.min(...Y);y<=B().rows-1-Math.max(...Y);y++)for(let x=-Math.min(...X);x<=B().cols-1-Math.max(...X);x++){const d=Math.hypot(x-dx,y-dy);if(d>=bd||!all.every(a=>hole(a[0]+x,a[1]+y)))continue;
      if(strict&&bx.some(a=>others.some(b=>gapTo([a[0]+x,a[1]+y,a[2]+x,a[3]+y],b)<.5)))continue;bd=d;best=[x,y]}
    if(best){for(const p of ps){p.x+=best[0];p.y+=best[1]}for(const w of ws)w.pts=w.pts.map(q=>[q[0]+best[0],q[1]+best[1]]);return true}}
  return false}
function settle(){S.parts=S.parts.filter(p=>T(p)&&(good(p)||seat([p],[],0,0)));S.wires=S.wires.filter(goodW);S.groups=store.cleanGroups(S.groups,[...S.parts,...S.wires]);S.sch.parts=S.sch.parts.filter(T);sync(S.sch,T)}
/* 確認の結果。中身が変わったときだけ計算し直す */
let found=null,foundFor='',libAt=0;
function review(){const k=snap()+libAt+[ui.near,ui.gate];if(k!==foundFor){foundFor=k;found=check(S,T,{near:ui.near,gate:ui.gate})}return found}

/* ---------- 描画 ---------- */
const panes=[...document.querySelectorAll('#panes .pane')].map(el=>({el,back:el.dataset.side==='back',w:el.querySelector('.w'),base:el.querySelector('.base'),parts:layer(el.querySelector('.parts')),mark:layer(el.querySelector('.mark')),show:viewer(el,el.querySelector('svg'),el.querySelector('.w'))}));
const RAT=['#d0189a','#1672d4','#d86400','#12853c','#7a3fd0','#b02a2a','#008a94','#7d6400','#e8569f','#4450c8','#5f8f00','#a0522d'],RATD=['#ff55c8','#5cabff','#ff9a3c','#45d67c','#b591ff','#ff7272','#2fd3df','#dcc42c','#ffa3cd','#a0aaff','#aedd4e','#dea06f'];       /* つながりの色。RATD は黒い基板の上で使う */
const at=v=>(v+.5)*U,dark=()=>B().kind==='akizuki-b',dir=P=>P.back&&flip?-1:1;
let baseKey='';
/* 基板そのものの絵。back = 裏の面、flip = 左右を裏返して見る（数字を読める向きに保つ） */
function baseArt(back,flip){
  const b=B(),dk=dark();let d='';for(let y=0;y<b.rows;y++)for(let x=0;x<b.cols;x++)if(hole(x,y))d+=`M${at(x)} ${at(y)}h.01`;
  const W=b.cols*U,H=b.rows*U,L=(x,y,t)=>`<text transform="translate(${x},${y})${flip?' scale(-1,1)':''}" font-size="6.4" fill="#fff">${t}</text>`;
  let lab='';for(let x=0;x<b.cols;x++)if(x===0||(x+1)%5===0)lab+=L(at(x),-3,x+1);
  for(let y=0;y<b.rows;y++)if(y===0||(y+1)%5===0)lab+=L(-6.5,at(y)+2.2,y+1);
  const land=back||b.both,c=dk?['#1b1e21','#868f97','#101214']:['var(--board)','#b8622b','#4a2f14'];
  return`<rect x="${dk?-2:0}" y="${dk?-2:0}" width="${W+(dk?4:0)}" height="${H+(dk?4:0)}" rx="3" fill="${c[0]}" stroke="${dk?'#000':'var(--edge)'}"/>`+
    (land?`<path d="${d}" stroke="${c[1]}" stroke-width="7" stroke-linecap="${dk?'square':'round'}"/>`:'')+
    `<path d="${d}" stroke="${land?c[2]:'#5f431f'}" stroke-width="3.4" stroke-linecap="round"/>`+
    (b.cut?[[0,0],[b.cols-1,0],[0,b.rows-1],[b.cols-1,b.rows-1]].map(([x,y])=>`<circle cx="${at(x)}" cy="${at(y)}" r="6.3" fill="var(--mat)" stroke="#8a939a" stroke-width=".8"/>`).join(''):'')+lab}
function drawBase(){const k=JSON.stringify(B())+flip;if(k===baseKey)return;baseKey=k;for(const P of panes)P.base.innerHTML=baseArt(P.back,P.back&&flip)}
function place(live){for(const P of panes){const w=P.el.clientWidth,h=P.el.clientHeight;if(w)P.show(w/2-dir(P)*V.s*V.cx,h/2-V.s*V.cy,V.s/U,dir(P),live)}mapView()}
function fit(){const P=panes.find(p=>p.el.clientWidth);if(!P)return;
  V.s=clamp(Math.min(P.el.clientWidth/(B().cols+2.4),(P.el.clientHeight-64)/(B().rows+2)),4,90);V.cx=B().cols/2-.3;V.cy=B().rows/2-30/V.s;zoomed=false;place()}
/* 全体の小窓：拡大して基板の一部だけが見えているときに出す */
let mapOn=false,warn='';
function mapView(){
  const P=panes.find(p=>p.el.clientWidth);if(!P||!S)return;const w=P.el.clientWidth/V.s,h=P.el.clientHeight/V.s,b=B(),on=ui.map&&(w<b.cols-.5||h<b.rows-.5);
  $('map').hidden=!on;if(on&&!mapOn){mapOn=true;drawMap()}mapOn=on;if(!on)return;
  const r=$('map').querySelector('.mv'),x0=clamp(V.cx-w/2,-1,b.cols+1),x1=clamp(V.cx+w/2,-1,b.cols+1),y0=clamp(V.cy-h/2,-1,b.rows+1),y1=clamp(V.cy+h/2,-1,b.rows+1);
  for(const[k,v]of Object.entries({x:x0,y:y0,width:Math.max(.5,x1-x0),height:Math.max(.5,y1-y0)}))r.setAttribute(k,v)}
function drawMap(){
  if(!mapOn)return;const b=B(),svg=$('map').firstElementChild,m=flip&&view==='back';svg.setAttribute('viewBox',`-1.2 -1.2 ${b.cols+2.4} ${b.rows+2.4}`);svg.style.transform=m?'scaleX(-1)':'';
  svg.querySelector('.mb').innerHTML=`<rect width="${b.cols}" height="${b.rows}" rx=".6" fill="${dark()?'#1b1e21':'var(--board)'}"/>`+
    S.parts.map(p=>{const[a,c,d,e]=pbox(p),t=T(p),k=`fill="${sel.has(p.k)?'var(--hot)':(COLORS[t.color]||COLORS.灰)[0]}" stroke="#dfe4e8" stroke-width=".25"`;return t.body.shape==='round'?`<ellipse cx="${(a+d)/2+.5}" cy="${(c+e)/2+.5}" rx="${(d-a)/2}" ry="${(e-c)/2}" ${k}/>`:`<rect x="${a+.5}" y="${c+.5}" width="${d-a}" height="${e-c}" ${k}/>`}).join('')+
    S.wires.map(w=>`<path d="M${w.pts.map(q=>(q[0]+.5)+' '+(q[1]+.5)).join('L')}" fill="none" stroke="${w.kind==='bare'?'#f3f6f8':WCOL[w.color]}" stroke-width=".45"/>`).join('')}
{const m=$('map'),go=e=>{const r=m.firstElementChild.getBoundingClientRect(),b=B();let x=(e.clientX-r.left)/r.width;if(flip&&view==='back')x=1-x;V.cx=clamp(x*(b.cols+2.4)-1.2,0,b.cols);V.cy=clamp((e.clientY-r.top)/r.height*(b.rows+2.4)-1.2,0,b.rows);zoomed=true;place()};let on=null;
  m.addEventListener('pointerdown',e=>{on=e.pointerId;try{m.setPointerCapture(on)}catch{}go(e)});m.addEventListener('pointermove',e=>{if(e.pointerId===on)go(e)});for(const t of['pointerup','pointercancel'])m.addEventListener(t,()=>{on=null});
  m.addEventListener('touchmove',e=>e.preventDefault(),{passive:false})}
const footAt=(x,y)=>{for(const p of [...S.parts].reverse())for(const f of fpins(p))if(f.x===x&&f.y===y)return f};
const fname=f=>f.name?`${f.no}番 ${f.name}`:`${f.no}番`;
const netHoles=()=>pick?nets(S.wires)(pick.x,pick.y):[];
/* 確認は重いので、手が止まってから計算する */
let revT=0;const busy=()=>act||draft||sheet.busy||fig.busy;
function badge(){const b=review();$('chk').textContent=b.bad?`確認 ${b.bad}`:'確認';$('chk').classList.toggle('bad',b.list.some(i=>i.kind==='short'||i.kind==='extra'))}
function look(){clearTimeout(revT);if(busy())return;const old=found;if(!old)return badge();revT=setTimeout(()=>{if(busy())return;badge();if(found!==old&&tab==='board')draw()},150)}
function draw(){
  look();rests();
  if(tab==='sch'){sheet.draw();buttons();return}if(tab==='rep'){fig.draw();buttons();return}if(tab==='solder'){solder.draw();buttons();return}
  for(const k of sel)if(!S.parts.some(p=>p.k===k)&&!S.wires.some(w=>w.k===k))sel.delete(k);
  drawBase();laps=overlaps(S.parts,T);
  /* まだつないでいない所の点線。組ごとに色を変え、足が一番多い組（ふつうはGND）は灰色で細く。部品を選ぶと、その部品に来る線だけをはっきり出す */
  const mineH=new Set(sp().flatMap(fpins).map(f=>f.x+','+f.y)),rat=([a,b,n])=>{const d=`M${at(a[0])} ${at(a[1])}L${at(b[0])} ${at(b[1])}`,g=n<0;return`<g opacity="${mineH.size&&!mineH.has(a+'')&&!mineH.has(b+'')?.16:1}"><path d="${d}" stroke="#fff" stroke-width="${g?1.5:2.6}" opacity=".85"/><path d="${d}" stroke="${g?'#5d6b76':RAT[n%RAT.length]}" stroke-width="${g?.9:1.6}" ${g?'':'stroke-dasharray="4 2"'}/></g>`};
  const ring=(x,y,r,w,o='')=>`<circle cx="${at(x)}" cy="${at(y)}" r="${r}" fill="none" stroke="var(--hot)" stroke-width="${w}" ${o}/>`,net=tool==='pick'?netHoles():[];
  for(const P of panes){
    const W=f=>S.wires.filter(f).map(w=>{const h=found?.hue?.get(w.k),o={on:sel.has(w.k),ghost:P.back&&w.kind==='jump',thru:!P.back&&w.kind!=='jump',tint:h===undefined?null:h<0?(dark()?'#b4c3cf':'#5d6b76'):(dark()?RATD:RAT)[h%RAT.length]};return{k:w.k,sig:JSON.stringify(w)+o.on+o.tint,html:()=>drawWire(w,o)}}),D=same('draft',draft&&(draft.kind==='jump')!==P.back?drawWire(draft,{on:true}):'');
    const bodies=S.parts.map(p=>{const o={back:P.back,flip,on:sel.has(p.k),dark:dark()};return{k:p.k,sig:JSON.stringify(p)+o.on+flip+o.dark+libAt,html:()=>partSVG(T(p),p,o)}});
    P.parts(P.back?[...W(w=>w.kind!=='jump'),D,...W(w=>w.kind==='jump'),...bodies]:[...bodies,...(ui.thru?W(w=>w.kind!=='jump'):[]),...W(w=>w.kind==='jump'),D]);
    P.mark([same('m',laps.map(l=>`<rect x="${at(l.r[0])}" y="${at(l.r[1])}" width="${(l.r[2]-l.r[0])*U}" height="${(l.r[3]-l.r[1])*U}" fill="#ff2d16" fill-opacity=".6" stroke="#fff" stroke-width=".8"/>`).join('')+
      (ui.rat&&found?found.links.map(rat).join(''):'')+
      spot.map(q=>ring(q[0],q[1],6.4,1.7)).join('')+net.map(q=>ring(q[0],q[1],5.6,1.8)).join('')+(pick&&tool==='pick'?ring(pick.x,pick.y,7,2.6):'')+(draft?ring(...draft.pts[0],6.4,2)+ring(...draft.pts.at(-1),6.4,2):'')+
      (marquee?`<rect x="${at(Math.min(marquee[0],marquee[2]))}" y="${at(Math.min(marquee[1],marquee[3]))}" width="${Math.abs(marquee[2]-marquee[0])*U}" height="${Math.abs(marquee[3]-marquee[1])*U}" fill="var(--hot)" fill-opacity=".14" stroke="var(--hot)" stroke-width="1.6" stroke-dasharray="5 3"/>`:''))]);
  }
  drawMap();mini.draw();bar();buttons();
}
/* 下の帯：いま選んでいる物に合わせて、使えるボタンだけを出す */
function bar(){
  const p=only(),w=sel.size===1&&sw()[0],edit=(tool==='move'||tool==='multi')&&sel.size>0,g=edit&&[...sp(),...sw()].every(i=>i.g)&&new Set([...sp(),...sw()].map(i=>i.g)).size===1?(sp()[0]||sw()[0]).g:null,t=p&&T(p);
  const show=(id,v)=>{$(id).hidden=!v};
  show('one',edit);show('lref',edit&&p&&!g);show('lblk',!!g);show('spans',edit&&t?.span);show('rot',edit&&!w);show('mk',edit&&!g&&sel.size>1);show('un',!!g);show('keep',!!g&&sp().length);show('wbar',tool==='wire');
  show('lap',laps.length);$('lap').textContent=`重なり ${laps.length}`;
  if(p&&document.activeElement!==$('ref'))$('ref').value=p.ref;if(g&&document.activeElement!==$('blk'))$('blk').value=S.groups[g]||'';
  if(edit&&t?.span){$('spanv').textContent=`足の間隔 ${p.s}穴（${(p.s*PITCH).toFixed(1)} mm）`;$('shorter').disabled=p.s<=t.span.min;$('longer').disabled=p.s>=t.span.max}
  let m;
  if(edit)m=g?'':p?t.name:w?`${KINDS[w.kind]} ${Math.round(length(w))} mm`:`${sel.size}個を選択中`;
  else if(tool==='move')m=S.parts.length?'部品や線をドラッグで移動、2本指で拡大と移動':'左の一覧から部品を選ぶか、基板の上へ引き出します';
  else if(tool==='multi')m='何もない所からドラッグして囲むか、1つずつタップで選ぶ';
  else if(tool==='wire')m='';
  else if(pick){const f=footAt(pick.x,pick.y),o=netHoles().map(q=>footAt(q[0],q[1])).filter(q=>q&&!(q.x===pick.x&&q.y===pick.y));
    m=(f?`${f.part.ref}の${fname(f)}`:'穴')+`（横${pick.x+1} 縦${pick.y+1}）`+(o.length?` つながっている足：${o.map(q=>`${q.part.ref}の${fname(q)}`).join('、')}`:' つながっている足はありません')}
  else m='足か穴に触れると、配線でつながっている所を全部示します';
  if(warn){m=warn;$('wbar').hidden=true}
  $('msg').textContent=m;
}
function buttons(){const P=tab==='pen',D=tab==='solder';$('undo').disabled=$('undo2').disabled=D||!(P?pen.canUndo:past.length);$('redo').disabled=$('redo2').disabled=D||!(P?pen.canRedo:future.length)}
let raf=0;const later=()=>{raf||=requestAnimationFrame(()=>{raf=0;draw()})};

/* ---------- 基板の操作 ---------- */
const ptr=new Map();let act=null,pinch=null;
function toBoard(P,e){const r=P.el.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;return{x:V.cx+dir(P)*dx/V.s-.5,y:V.cy+dy/V.s-.5}}
/* 触れた物。見えている面の線は、部品の足の上でなければ部品より優先する */
function hit(b,reach,P){let best=null,bd=1e9,wire=null,wd=1e9,foot=1e9;
  for(const p of S.parts){const[x0,y0,x1,y1]=pbox(p),d=Math.hypot(Math.max(x0-b.x,0,b.x-x1),Math.max(y0-b.y,0,b.y-y1)),c=Math.hypot(b.x-(x0+x1)/2,b.y-(y0+y1)/2)/1e3+(x1-x0)*(y1-y0)/1e4;if(d<=reach&&d+c<bd){bd=d+c;best=p}
    for(const f of fpins(p))foot=Math.min(foot,Math.hypot(f.x-b.x,f.y-b.y))}
  for(const w of S.wires){if((w.kind==='jump')===P.back)continue;const d=dist(w,b);if(d<wd){wd=d;wire=w}}
  if(wire&&(wd<.4&&foot>.5||wd<=reach&&wd<bd))return wire.k;
  return best?.k??null}
function choose(b){let r=null,d=1e9;const hx=Math.round(b.x),hy=Math.round(b.y);
  for(let y=hy-2;y<=hy+2;y++)for(let x=hx-2;x<=hx+2;x++){const q={x:clamp(x,0,B().cols-1),y:clamp(y,0,B().rows-1)};if(!hole(q.x,q.y))continue;const e=Math.hypot(b.x-q.x,b.y-q.y)+.2;if(e<d){d=e;r=q}}
  for(const p of S.parts)for(const f of fpins(p)){const e=Math.hypot(b.x-f.x,b.y-f.y);if(e<d){d=e;r={x:f.x,y:f.y}}}
  return r}
function tip(e,q){const t=$('tip');t.hidden=!q;if(!q)return;
  const f=footAt(q.x,q.y),s=document.createElement('small');t.replaceChildren(f?fname(f):'穴');s.textContent=f?f.part.ref:`横${q.x+1} 縦${q.y+1}`;t.append(s);
  const r=$('panes').getBoundingClientRect();t.style.left=clamp(e.clientX-r.left,90,r.width-90)+'px';const y=e.clientY-r.top;t.style.top=(y<130?y+130:y-46)+'px'}
function mid(){const[a,b]=[...ptr.values()];return{x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}}
function drop(){if(act?.drag&&act.moved)S=JSON.parse(act.before);if(act?.was)sel=act.was;act=null;draft=marquee=null;tip()}
function grab(){return{p:sp().map(p=>({...p})),w:sw().map(w=>structuredClone(w))}}
/* 選んだ物を動かす。端や取り付け穴に当たったら、最後に置けた所で止まる */
function shift(o,dx,dy){
  const all=[...o.p.flatMap(fpins).map(f=>[f.x,f.y]),...o.w.flatMap(cells)],X=all.map(a=>a[0]),Y=all.map(a=>a[1]);
  dx=clamp(dx,-Math.min(...X),B().cols-1-Math.max(...X));dy=clamp(dy,-Math.min(...Y),B().rows-1-Math.max(...Y));
  if(!all.every(a=>hole(a[0]+dx,a[1]+dy)))return false;
  const P=new Map(o.p.map(p=>[p.k,shiftP(p,dx,dy)])),W=new Map(o.w.map(w=>[w.k,shiftW(w,dx,dy)]));
  S.parts=S.parts.map(p=>P.get(p.k)||p);S.wires=S.wires.map(w=>W.get(w.k)||w);return true}
/* 置いたときの音。重なりが増えたら低い音で知らせる */
const thud=n=>sound.play(overlaps(S.parts,T).length>n?'lap':'put');
/* その穴に、部品の足かほかの線が来ているか */
const live=q=>!!footAt(q[0],q[1])||S.wires.some(w=>cells(w).some(c=>c[0]===q[0]&&c[1]===q[1]));
function wireTo(q){const a=draft.pts[0],b=[q.x,q.y];if(!draft.first&&(a[0]!==b[0]||a[1]!==b[1]))draft.first=Math.abs(b[0]-a[0])>=Math.abs(b[1]-a[1])?'h':'v';if(a[0]===b[0]&&a[1]===b[1])draft.first=null;
  const pts=route(draft.kind,a,b,draft.first);if(goodW({kind:draft.kind,pts}))draft.pts=pts;else{const alt=route(draft.kind,a,b,draft.first==='h'?'v':'h');if(goodW({kind:draft.kind,pts:alt}))draft.pts=alt}}
for(const P of panes){
  const el=P.el;
  el.addEventListener('pointerdown',e=>{
    if(e.button>0||(e.pointerType==='touch'&&act?.pen))return;
    document.activeElement?.blur?.();try{el.setPointerCapture(e.pointerId)}catch{}
    if(e.pointerType==='pen'){ptr.clear();pinch=null;drop()}
    ptr.set(e.pointerId,e);
    if(ptr.size===2){drop();pinch={P,m:mid()};later();return}
    if(ptr.size>2)return;
    warn='';if(tool!=='wire'||!net){spot=[];net=null}const b=toBoard(P,e);             /* 回路図で示した足は、配線の間も出しておく */act={P,id:e.pointerId,b,x:e.clientX,y:e.clientY,pen:e.pointerType==='pen',before:snap(),was:new Set(sel),laps:laps.length};
    if(tool==='pick'){pick=choose(b);tip(e,pick)}
    else if(tool==='wire'){const q=choose(b);if(q){draft={k:'draft',kind:wk,color:wc,pts:[[q.x,q.y],[q.x,q.y]]};tip(e,q)}}
    else{const k=hit(b,(e.pointerType==='touch'?16:6)/V.s,P);act.cx=V.cx;act.cy=V.cy;
      if(k){act.k=k;act.had=sel.has(k);if(!act.had){if(tool==='move')sel=new Set();for(const q of whole(k))sel.add(q)}act.drag=grab()}}
    later();
  });
  el.addEventListener('pointermove',e=>{
    if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,e);
    if(pinch){if(ptr.size<2)return;
      const m=mid(),o=pinch.m,r=pinch.P.el.getBoundingClientRect(),g=dir(pinch.P),s=clamp(V.s*m.d/(o.d||1),4,110),bx=V.cx+g*(o.x-r.left-r.width/2)/V.s,by=V.cy+(o.y-r.top-r.height/2)/V.s;
      V.s=s;V.cx=clamp(bx-g*(m.x-r.left-r.width/2)/s,0,B().cols);V.cy=clamp(by-(m.y-r.top-r.height/2)/s,0,B().rows);pinch.m=m;zoomed=true;place(true);return}
    if(!act||act.id!==e.pointerId)return;const b=toBoard(P,e);
    if(tool==='pick'){pick=choose(b)||pick;tip(e,pick);later();return}
    if(tool==='wire'){const q=draft&&choose(b);if(q){wireTo(q);tip(e,q);later()}return}
    if(!act.moved&&Math.hypot(e.clientX-act.x,e.clientY-act.y)<6)return;act.moved=true;
    if(act.drag){const x=Math.round(b.x-act.b.x),y=Math.round(b.y-act.b.y);if(act.dx===x&&act.dy===y)return;act.dx=x;act.dy=y;shift(act.drag,x,y);later()}
    else if(tool==='multi'){marquee=[act.b.x,act.b.y,b.x,b.y];later()}
    else{V.cx=clamp(act.cx-dir(P)*(e.clientX-act.x)/V.s,0,B().cols);V.cy=clamp(act.cy-(e.clientY-act.y)/V.s,0,B().rows);zoomed=true;place(true)}
  });
  const end=e=>{if(!ptr.delete(e.pointerId))return;
    if(pinch){if(!ptr.size)pinch=null;return}
    if(!act||act.id!==e.pointerId)return;
    if(e.type==='pointercancel')drop();
    else{
      if(tool==='wire'&&draft){const{kind,color,pts}=draft,a=pts[0],z=pts.at(-1);if(a[0]!==z[0]||a[1]!==z[1]){const b=snap(),both=live(a)&&live(z),wrong=()=>review().list.filter(i=>i.kind==='short'||i.kind==='extra'),was=wrong().length;S.wires.push({k:store.uid(),kind,pts,...(kind==='bare'?{}:{color})});commit(b);const bad=wrong();sound.play(bad.length>was?'lap':both?'join':'put');if(bad.length>was)warn=bad[0].text}}
      else if(act.drag){if(act.moved){if(act.before!==snap())thud(act.laps);commit(act.before)}else if(tool==='multi'&&act.had)for(const q of whole(act.k))sel.delete(q);else if(tool==='move'&&act.had&&sel.size>whole(act.k).length)sel=new Set(whole(act.k))}
      else if(marquee){const[a,b,c,d]=marquee,x0=Math.min(a,c),x1=Math.max(a,c),y0=Math.min(b,d),y1=Math.max(b,d),inn=(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
        for(const p of S.parts)if(fpins(p).every(f=>inn(f.x,f.y)))for(const q of whole(p.k))sel.add(q);
        for(const w of S.wires)if(w.pts.every(q=>inn(q[0],q[1])))for(const q of whole(w.k))sel.add(q)}
      else if(tool!=='pick'&&!act.moved)sel=new Set();
      act=null;draft=marquee=null;tip()}
    later()};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('wheel',e=>{e.preventDefault();const b=toBoard(P,e),s=clamp(V.s*Math.exp(-e.deltaY/400),4,110),k=V.s/s;V.cx=b.x+.5+(V.cx-b.x-.5)*k;V.cy=b.y+.5+(V.cy-b.y-.5)*k;V.s=s;zoomed=true;place(true)},{passive:false});
  el.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
}
for(const g of['gesturestart','gesturechange','dblclick'])document.addEventListener(g,e=>e.preventDefault(),{passive:false});
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});

/* 選んだ物の真ん中を軸に90度回す。置けなければ近くへ寄せる。だめなら元のまま */
function rotate(){
  const o=grab(),bx=[...o.p.map(p=>{const[w,h]=pdims(p);return[p.x,p.y,p.x+w,p.y+h]}),...o.w.flatMap(w=>w.pts.map(q=>[q[0],q[1],q[0],q[1]]))];
  const x0=Math.min(...bx.map(b=>b[0])),y0=Math.min(...bx.map(b=>b[1])),x1=Math.max(...bx.map(b=>b[2])),y1=Math.max(...bx.map(b=>b[3])),odd=((o.p[0]?.r||0)+1)%2,f=odd?Math.floor:Math.ceil;
  const nx=f((x0+x1)/2-(y1-y0)/2),ny=f((y0+y1)/2-(x1-x0)/2),t=(x,y)=>[nx+(y1-y),ny+(x-x0)];                /* 右回り */
  const ps=o.p.map(p=>{const c=t(fpins(p)[0].x,fpins(p)[0].y),n={...p,r:(p.r+1)%4,x:0,y:0},a=fpins(n)[0];n.x=c[0]-a.x;n.y=c[1]-a.y;return n}),ws=o.w.map(w=>({...w,pts:w.pts.map(q=>t(q[0],q[1]))}));
  if(!(ps.every(good)&&ws.every(goodW))&&!seat(ps,ws,0,0))return;
  const P=new Map(ps.map(p=>[p.k,p])),W=new Map(ws.map(w=>[w.k,w]));S.parts=S.parts.map(p=>P.get(p.k)||p);S.wires=S.wires.map(w=>W.get(w.k)||w)}
$('rot').onclick=()=>edit(rotate);
$('del').onclick=()=>edit(()=>{S.parts=S.parts.filter(p=>!sel.has(p.k));S.wires=S.wires.filter(w=>!sel.has(w.k));sel=new Set()});
const span=n=>edit(()=>{const p=only(),o={...p},t=T(p);p.s=clamp(p.s+n,t.span.min,t.span.max);if(!good(p)&&!seat([p],[],0,0))Object.assign(p,o)});
$('shorter').onclick=()=>span(-1);$('longer').onclick=()=>span(1);
/* 記号は、基板と回路図の同じ部品で一緒に変える */
function rename(k,v){edit(()=>{for(const p of[...S.parts,...S.sch.parts])if(p.k===k)p.ref=v})}
$('ref').onchange=e=>{const v=e.target.value.trim().slice(0,8),p=only();if(p&&v)rename(p.k,v);else if(p)e.target.value=p.ref};
const nextRef=(pre,also=[])=>{const u=new Set([...S.parts,...S.sch.parts,...also].map(p=>p.ref));let i=1;while(u.has(pre+i))i++;return pre+i};
const nogo=()=>{$('msg').textContent='入る場所がありません。設定で基板を確かめてください'};
/* 部品と線の組を置く。記号は空いている番号に付け直す */
function put(ps,ws,dx,dy,name){
  const g=name?store.uid():null,P=[];for(const p of ps){const{g:_,...q}=structuredClone(p);P.push({...q,k:store.uid(),ref:nextRef(T(p).pre,P),...(g?{g}:{})})}
  const W=ws.map(w=>{const{g:_,...q}=structuredClone(w);return{...q,k:store.uid(),...(g?{g}:{})}});if(tool!=='move'&&tool!=='multi')seg('tool','move');let ok=false;const had=laps.length;
  edit(()=>{ok=seat(P,W,dx,dy,true);if(ok){S.parts.push(...P);S.wires.push(...W);if(g)S.groups[g]=name;sel=new Set([...P,...W].map(i=>i.k))}});if(ok)thud(had);else nogo();return ok}
/* 回路図の部品を基板へ。同じ部品として扱うため、番号と記号を引き継ぐ */
function bring(a,to){const c=to?{cx:to.x+.5,cy:to.y+.5}:V;let n=0;const had=laps.length;edit(()=>{for(const q of a){const p={k:q.k,ref:q.ref,t:q.t,x:0,y:0,r:0,...(T(q).span?{s:T(q).pins[1].x}:{})},[w,h]=pdims(p);if(seat([p],[],Math.round(c.cx-.5-w/2),Math.round(c.cy-.5-h/2),true)){S.parts.push(p);n++;sel=new Set([p.k])}}if(a.length>1)sel=new Set()});if(n)thud(had);if(n<a.length)nogo()}
function add(t,to){const c=to?{cx:to.x+.5,cy:to.y+.5}:V,p={ref:'',t:t.id,x:0,y:0,r:0,...(t.span?{s:t.pins[1].x}:{})},[w,h]=pdims(p);return put([p],[],Math.round(c.cx-.5-w/2),Math.round(c.cy-.5-h/2))}
function addBlock(b,to){const c=to?{cx:to.x+.5,cy:to.y+.5}:V,X=b.parts.flatMap(p=>fpins(p)),w=Math.max(...X.map(f=>f.x)),h=Math.max(...X.map(f=>f.y));return put(b.parts,b.wires,Math.round(c.cx-.5-w/2),Math.round(c.cy-.5-h/2),b.name)}
$('dup').onclick=()=>{const g=(sp()[0]||sw()[0])?.g,all=[...sp(),...sw()];put(sp(),sw(),2,2,g&&all.every(i=>i.g===g)?S.groups[g]:null)};
$('mk').onclick=()=>edit(()=>{const g=store.uid();for(const i of[...sp(),...sw()])i.g=g;let n=1;const u=new Set(Object.values(S.groups));while(u.has('ブロック'+n))n++;S.groups[g]='ブロック'+n});
$('un').onclick=()=>edit(()=>{for(const i of[...sp(),...sw()])delete i.g});
$('blk').onchange=e=>{const g=(sp()[0]||sw()[0])?.g,v=e.target.value.trim();if(g&&v)edit(()=>{S.groups[g]=v.slice(0,40)});else if(g)e.target.value=S.groups[g]};
/* ブロックを部品の一覧へ：左上を0にそろえて残す */
$('keep').onclick=()=>{const g=sp()[0].g,name=S.groups[g],o=grab(),all=[...o.p.flatMap(fpins).map(f=>[f.x,f.y]),...o.w.flatMap(w=>w.pts)],x=Math.min(...all.map(a=>a[0])),y=Math.min(...all.map(a=>a[1])),id='b-'+store.uid();
  const b=store.cleanBlock({id,name,parts:o.p.map(p=>shiftP(p,-x,-y)),wires:o.w.map(w=>shiftW(w,-x,-y))},lib);if(!b)return;blocks[id]=b;touch('blocks');cards();$('keep').textContent='保存しました';setTimeout(()=>{$('keep').textContent='一覧に保存'},1600)};
$('fit').onclick=fit;
/* 重なりを1つずつ見る */
$('lap').onclick=()=>{lapAt=(lapAt+1)%laps.length;const l=laps[lapAt];seg('tool','move');sel=new Set([l.a.k,l.b.k]);V.cx=(l.r[0]+l.r[2])/2+.5;V.cy=(l.r[1]+l.r[3])/2+.5;V.s=Math.max(V.s,26);zoomed=true;place();draw();$('msg').textContent=`${l.a.ref}と${l.b.ref}が${l.same?'同じ穴を使っています':'重なっています'}`};

/* ---------- 切り替え ---------- */
/* 表と裏の並べ方。向きの切り替えボタンは、裏の図の右上に付いていく */
function corner(){const p=panes[1].el;if(!p.offsetWidth)return;$('face').style.top=p.offsetTop+(p.offsetWidth<440?40:8)+'px';$('face').style.right=$('panes').clientWidth-p.offsetLeft-p.offsetWidth+8+'px'}
function arrange(save){$('panes').classList.toggle('v',ui.dir==='v');$('panes').classList.toggle('swap',ui.swap);if(save){meta.ui=ui;touch('meta')}corner();if(S)zoomed?place():fit()}
$('swap').onclick=()=>{ui.swap=!ui.swap;arrange(true);if(view!=='both')seg('view','both')};
/* 引く線の面が隠れていたら、両方を出す */
function needSide(){if(S&&tool==='wire'&&(wk==='jump'?view==='back':view==='front'))seg('view',ui.mini?wk==='jump'?'front':'back':'both')}
const sheet=createSheet({S:()=>S,T,snap,commit,restore(j){S=JSON.parse(j)},draw,uid:store.uid,play:k=>sound.play(k),rename,ref:(p,also)=>nextRef(T(p).pre,also),ink:()=>pen.data,under:all=>doc?.under&&(all||doc.under.on)?doc.under:null,setUnder(v){doc.under=v;docChanged()}});
/* 基板の横の回路図。足や線に触れると、同じつながりの足を基板でも示す */
let net=null;
const mini=createMini({S:()=>S,T,extent:()=>sheet.extent(),mirror:(...a)=>sheet.mirror(...a),keys:()=>net||tool==='wire'||tool==='pick'?[]:sp().map(p=>p.k),
  pin(){if(net)return net;const f=tool==='pick'&&pick&&footAt(pick.x,pick.y);return f?{p:f.part.k,i:f.no-1}:null},
  tap(o){warn='';spot=[];net=pick=null;const k=o.part,p=k&&S.parts.find(p=>p.k===k);
    if(o.pin){net=o.pin;const n=schNets(S.sch),z=n(net.p,net.i),a=S.sch.parts.flatMap(p=>T(p).pins.map((_,i)=>({p,i}))).filter(q=>n(q.p.k,q.i)===z);sel=new Set();pick=null;
      spot=a.map(q=>{const b=S.parts.find(p=>p.k===q.p.k);return b&&fpins(b)[q.i]}).filter(Boolean).map(f=>[f.x,f.y]);const c=a.filter(q=>!T(q.p).out).length-spot.length;
      warn=a.length<2?`${a[0].p.ref}の${a[0].i+1}番は、どこにもつながっていません`:`つながる足：${a.map(q=>`${q.p.ref}の${q.i+1}番`).join('、')}${c?`（${c}本は基板にまだありません）`:''}`;see(spot)}
    else if(p){if(tool!=='move'&&tool!=='multi')seg('tool','move');if(tool==='move')sel=new Set();for(const q of whole(k))sel.add(q);see(fpins(p).map(f=>[f.x,f.y]))}
    else if(k){const q=S.sch.parts.find(p=>p.k===k);sel=new Set();warn=T(q).out?`${q.ref}は、基板の外の部品です`:`${q.ref}は、まだ基板にありません。ここから基板へ引き出すと置けます`}
    else sel=new Set();
    draw()},
  ghost(p){const d=document.createElement('div');d.id='pull';d.innerHTML=thumb(T(p));return d},
  drop(p,at){const P=panes.find(P=>P.el.clientWidth&&inside(P.el,at));if(P)bring([p],toBoard(P,{clientX:at[0],clientY:at[1]}))}});
/* 示した穴が画面の外なら、見える所まで動かす */
function see(a){const P=panes.find(p=>p.el.clientWidth);if(!P||!a.length)return;const X=a.map(q=>q[0]+.5),Y=a.map(q=>q[1]+.5),w=P.el.clientWidth/V.s/2,h=P.el.clientHeight/V.s/2,b=[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)];
  if(b[0]>V.cx-w&&b[2]<V.cx+w&&b[1]>V.cy-h&&b[3]<V.cy+h)return;if(b[2]-b[0]>2*w-2||b[3]-b[1]>2*h-2)return fit();V.cx=(b[0]+b[2])/2;V.cy=(b[1]+b[3])/2;zoomed=true;place()}
function split(){const on=ui.mini;$('mini').hidden=$('split').hidden=!on;$('withSch').setAttribute('aria-pressed',on);$('sch').parentNode.style.setProperty('--sp',ui.split);if(on&&S){mini.size();mini.draw()}}
$('withSch').onclick=()=>{ui.mini=!ui.mini;keepUi();split();if(ui.mini&&view==='both')seg('view',tool==='wire'&&wk!=='jump'?'back':'front');else if(!ui.mini&&view!=='both')seg('view','both')};
{const el=$('split');let on=null;el.addEventListener('pointerdown',e=>{on=e.pointerId;try{el.setPointerCapture(on)}catch{}});
  el.addEventListener('pointermove',e=>{if(e.pointerId!==on)return;const a=$('mini').getBoundingClientRect(),b=$('panes').getBoundingClientRect(),v=a.left===b.left;ui.split=clamp(v?(e.clientY-a.top)/(b.bottom-a.top):(e.clientX-a.left)/(b.right-a.left),.2,.8);$('sch').parentNode.style.setProperty('--sp',ui.split)});
  for(const t of['pointerup','pointercancel'])el.addEventListener(t,()=>{if(on!==null)keepUi();on=null});el.addEventListener('touchmove',e=>e.preventDefault(),{passive:false})}
const solder=createSolder({S:()=>S,T,doc:()=>doc,base:baseArt,play:k=>sound.play(k),ask:(...a)=>ask(...a),save(d){doc.done=d;docChanged()}});
function seg(id,v){for(const b of $(id).children)b.setAttribute('aria-pressed',b.dataset.v===v);set[id](v)}
const set={
  tabs(v){shelfTop[tab]=$('shelf').scrollTop;tab=v;for(const t of['sch','board','solder','pen','rep'])$(t).hidden=v!==t;shelf();solder.open(v==='solder');if(v==='pen')pen.size();else if(v==='sch'){sheet.under();sheet.size()}else if(v==='solder')solder.size();else if(v==='rep')fig.size();else zoomed?place():fit();draw()},
  tool(v){tool=v;pick=net=null;spot=[];warn='';if(v==='wire'||v==='pick')sel=new Set();if(v==='wire')needSide();draw()},
  wkind(v){wk=v;$('wcol').hidden=v==='bare';needSide();if(S)draw()},
  wcol(v){wc=v},
  face(v){flip=v==='real';$('backname').textContent=flip?'裏（裏返した実物）':'裏（表から透かした図）';draw();place()},
  view(v){if(!S)return;view=v;$('face').hidden=v==='front';$('swap').hidden=v!=='both';for(const P of panes)P.el.hidden=v!=='both'&&P.el.dataset.side!==v;corner();zoomed?place():fit();drawMap()},
  ptool(v){pen.set('ptool',v);if(v==='pen'||v==='mark'){marker=v==='mark';swatches()}},
  width(v){ui.width=v;pen.set('width',v)},
  col(v){ui[marker?'mc':'pc']=+v;pen.set('color',v);if($('ptool').querySelector('[aria-pressed=true]').dataset.v.match(/erase|move|lasso/))seg('ptool',marker?'mark':'pen')}};
/* 色はペンと蛍光ペンで別々に覚える。消しゴムのときに色を選ぶと、直前のペンに戻る */
let marker=false;
function swatches(){const now=ui[marker?'mc':'pc'];$('col').innerHTML=Object.entries(INKS).filter(([k])=>k>=10===marker).map(([k,v])=>`<button data-v="${k}" aria-pressed="${+k===now}" aria-label="${v[0]}" style="--c:${v[1]}"></button>`).join('');pen.set('color',now)}
$('wcol').innerHTML=Object.entries(WCOL).map(([k,v])=>`<button data-v="${k}" aria-pressed="${k===wc}" aria-label="${k}" style="--c:${v}"></button>`).join('');
for(const id in set)$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(b){seg(id,b.dataset.v);if(id==='width'||id==='col')keepUi()}});

/* ---------- 手書き ---------- */
const pen=createInk({canvas:$('cv'),paper:$('paper'),onPick(n){$('lbar').hidden=!n},onChange(){buttons();if(doc&&pen.data!==doc.ink)docChanged()},
  onFinger(v){$('uFinger').checked=v},onJoin(){sound.play('join')}});
$('fix').onchange=e=>{ui.fix=e.target.value;pen.set('fix',ui.fix);keepUi()};
$('clear').onclick=()=>pen.clear();$('lCopy').onclick=()=>pen.copy();$('lCut').onclick=()=>pen.cut();

/* ---------- 戻す、やり直す、キー ---------- */
function step(from,to){if(!from.length||act||run)return;net=null;to.push(snap());S=JSON.parse(from.pop());warn='';spot=[];settle();pick=null;draft=marquee=null;const k=baseKey;draw();docChanged();if(k!==baseKey)fit()}
/* はんだ付けの画面では設計を変えないので、戻すも使えない */
const fig=createFig({S:()=>S,T,snap,commit,restore(j){S=JSON.parse(j)},draw,uid:store.uid,play:k=>sound.play(k),ask:(...a)=>ask(...a),look:()=>({pt:ui.pt,lw:ui.lw,wide:ui.wide}),setLook(k,v){ui[k]=v;keepUi()},write:(...a)=>write(...a),file:()=>(/^[\x21-\x7e]+$/.test(fname1())?fname1():'circuit_'+today().join('')),today:()=>today().join('-')});
const undo=()=>tab==='pen'?pen.undo():tab!=='solder'&&step(past,future),redo=()=>tab==='pen'?pen.redo():tab!=='solder'&&step(future,past);
$('undo').onclick=$('undo2').onclick=undo;$('redo').onclick=$('redo2').onclick=redo;
/* 2本指でトンと触れたら戻す、3本指ならやり直す。動かしたとき、長いとき、ペンの直後は数えない。
   端末によって指の触れ方の値が違うので、判定の結果を設定の画面に出す */
let lastPen=-1e4;
function taps(el,start,done){
  const on=new Map();let n=0,t0=0,why='',go=0,big=0;const now=()=>performance.now();
  el.addEventListener('pointerdown',e=>{if(e.pointerType==='pen'){lastPen=now();why='ペンが触れた';return}if(e.pointerType!=='touch')return;
    if(!on.size){n=go=big=0;t0=now();why=t0-lastPen>400?'':'ペンの直後';start()}on.set(e.pointerId,[e.clientX,e.clientY]);n=Math.max(n,on.size);big=Math.max(big,e.width,e.height);if(e.target.closest('button,#map'))why='ボタンの上'});
  el.addEventListener('pointermove',e=>{if(e.pointerType==='pen'){lastPen=now();why='ペンが触れた'}else{const p=on.get(e.pointerId);if(p)go=Math.max(go,Math.hypot(e.clientX-p[0],e.clientY-p[1]))}});
  for(const t of['pointerup','pointercancel'])el.addEventListener(t,e=>{if(e.pointerType==='pen'){lastPen=now();return}if(!on.delete(e.pointerId))return;if(t==='pointercancel')why='iPadが取り消した';
    if(on.size||n<2)return;const ms=now()-t0;why||=n>3?'4本以上':go>24?'動いた':ms>600?'長い':big>160?'手のひら':'';
    $('tapNote').hidden=false;$('tapNote').textContent=`前回の判定：${n}本、${Math.round(ms)}ミリ秒、動き${Math.round(go)}、幅${Math.round(big)}。${why?`数えなかった（${why}）`:'受け付けた'}`;
    if(!why&&ui.tap){done();n===2?undo():redo()}})}
taps($('paper'),()=>{},()=>{});
{let v=null;taps($('sheet'),()=>{v={...sheet.V,z:sheet.zoomed}},()=>{const{z,...q}=v;Object.assign(sheet.V,q);sheet.zoomed=z;sheet.place()})}
{let v=null;taps($('fsheet'),()=>{v={...fig.V,z:fig.zoomed}},()=>{const{z,...q}=v;Object.assign(fig.V,q);fig.zoomed=z;fig.place()})}
{let v=null;taps($('panes'),()=>{v={...V,z:zoomed}},()=>{const{z,...q}=v;Object.assign(V,q);zoomed=z;place()})}
addEventListener('keydown',e=>{
  if(e.target.closest?.('input,select,dialog'))return;
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();return}
  if(tab==='pen'){if(e.key==='Delete'||e.key==='Backspace')pen.cut();return}
  if(tab==='rep'){fig.key(e);return}
  if(tab==='sch'){sheet.key(e);return}if(tab!=='board'||!sel.size)return;const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(d){e.preventDefault();edit(()=>shift(grab(),d[0],d[1]))}
  else if(e.key==='r')edit(rotate);else if(e.key==='Delete'||e.key==='Backspace')$('del').click();
});

/* ---------- 画面の上に出す窓 ---------- */
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d&&d.id!=='dType'||e.target.closest('[data-close]'))d.close()});
let yes=null;function ask(text,label,f){$('askT').textContent=text;$('askY').textContent=label;yes=f;$('dAsk').showModal()}
$('askY').onclick=()=>{$('dAsk').close();yes?.()};

/* 確認：一覧から選ぶと、その場所を見せる */
$('chk').onclick=()=>{const r=review();$('kNote').textContent=r.none?'回路図に部品を置くと、基板と見比べて、つなぎ忘れとショートを探します。':r.list.length?`直す所は${r.bad}件、注意と見直しは${r.list.length-r.bad}件です。選ぶと、その場所を表示します。`:'回路図と基板のつながりは同じです。通電の前には、テスターで実物も確かめてください。';
  let last='';$('kList').innerHTML=r.list.map((i,n)=>(i.kind!==last?`<h3>${KIND[last=i.kind]}</h3>`:'')+`<button data-n="${n}">${esc(i.text)}</button>`).join('');$('dCheck').showModal();$('dCheck').querySelector('.db').scrollTop=0};
$('kList').onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=review().list[b.dataset.n];$('dCheck').close();if(i.on==='type'){openType(lib[i.type]);return}
  if(i.on==='sch'){if(tab!=='sch')seg('tabs','sch');sheet.show(i.pins,i.at,i.kind==='open');sheet.say(i.text);return}
  if(tab!=='board')seg('tabs','board');seg('tool','move');sel=new Set();spot=i.pins.map(q=>{const p=S.parts.find(p=>p.k===q.p);return p&&fpins(p)[q.i]}).filter(Boolean).map(f=>[f.x,f.y]);warn=i.text;
  const P=panes.find(p=>p.el.clientWidth);if(spot.length){const X=spot.map(q=>q[0]),Y=spot.map(q=>q[1]),w=Math.max(...X)-Math.min(...X)+7,h=Math.max(...Y)-Math.min(...Y)+9;V.s=clamp(Math.min(P.el.clientWidth/w,P.el.clientHeight/h),8,34);V.cx=(Math.min(...X)+Math.max(...X))/2+.5;V.cy=(Math.min(...Y)+Math.max(...Y))/2+.5;zoomed=true;place()}draw()};

/* 目安の計算。入れた値は覚えておく */
$('qIn').innerHTML=FIELDS.map(([k,t],i)=>`<label>${t}<input data-i="${i}" type="number" inputmode="decimal" step="any"></label>`).join('');
let quote=null;
function sums(){const v=Object.fromEntries(FIELDS.map((f,i)=>[f[0],ui.calc[i]])),r=quote=calc(v),short=r.loop<r.wave,mm=x=>x>=1000?`${nice(x/1000)} m`:`${nice(x)} mm`;
  $('qOut').innerHTML=[[`近くに置く部品まで、片道 <b>${mm(r.near)}</b> 以内`,`${nice(v.I)} Aが${nice(v.tr)} nsで切り替わるとき、跳ねを${nice(v.dV)} Vに抑えられる配線は${nice(r.L)} nH、往復で約${mm(r.loop)}です（1 mmで約1 nH）。`],
    [`ゲートの配線は、片道 <b>${mm(r.gate)}</b> 以内`,`${nice(v.Rg)} Ωと${nice(v.Ciss)} pFで振動しないのは${nice(r.Lg)} nHまで、往復で約${mm(r.gloop)}です。`],
    [`波長を気にするのは、<b>${mm(r.wave)}</b> から`,`含まれる周波数の目安は${nice(r.f)} MHz（0.35 ÷ 立ち上がり時間）です。その波長の1/20です。${short?'今回は、波長よりインダクタンスが先に効きます。':'今回は、波長のほうが先に効きます。'}`],
    [`線の太さは、<b>${nice(r.mm2)} mm²</b> 以上`,`1 mm²あたり${J} Aで、余裕を見た値です。このとき、100 mmで約${nice(r.drop)} mV下がります。`]].map(([a,b])=>`<div>${a}<small>${b}</small></div>`).join('')+(Math.min(r.near,r.gate)<5?'<div class="err">穴あき基板では守れない短さです。速さを落とすか、プリント基板を考えてください。</div>':'')}
for(const b of document.querySelectorAll('[data-calc]'))b.onclick=()=>{for(const q of $('qIn').querySelectorAll('input'))q.value=ui.calc[q.dataset.i];$('qMsg').textContent='';sums();$('dCalc').showModal();$('dCalc').querySelector('.db').scrollTop=0};
$('qIn').oninput=e=>{const f=FIELDS[e.target.dataset.i],v=+e.target.value;if(v>0){ui.calc[e.target.dataset.i]=clamp(v,f[3],f[4]);$('qMsg').textContent='';sums();keepUi()}};
$('qIn').onchange=e=>{e.target.value=ui.calc[e.target.dataset.i]};
$('qUse').onclick=()=>{ui.near=clamp(Math.round(quote.near),2,200);ui.gate=clamp(Math.round(quote.gate),5,300);keepUi();uiFields();draw();$('qMsg').textContent=`「近くに置く」を${ui.near} mm、ゲートの配線を${ui.gate} mmにしました。`};

/* 使い方と進み具合 */
$('hText').innerHTML=GUIDE;
$('help').onclick=()=>{$('dFile').close();const a=steps(S,review(),Object.keys(doc.done||{}).length),now=a.findIndex(s=>!s[1]);
  $('hSteps').innerHTML=a.map(([t,ok,m,to],i)=>`<button data-to="${to}" class="${ok?'ok':i===now?'now':''}"><i>${ok?'✓':i+1}</i><span>${t}</span><small>${m}</small></button>`).join('');$('dHelp').showModal();$('dHelp').querySelector('.db').scrollTop=0};
$('hSteps').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('dHelp').close();if(b.dataset.to==='check')$('chk').click();else if(tab!==b.dataset.to)seg('tabs',b.dataset.to)};

/* 部品の一覧 */
const order=()=>Object.values(lib).sort((a,b)=>(PRESETS.findIndex(p=>p.id===a.id)+1||99)-(PRESETS.findIndex(p=>p.id===b.id)+1||99)||a.name.localeCompare(b.name,'ja'));
function blockThumb(b){const X=b.parts.map(pbox).concat(b.wires.flatMap(w=>w.pts.map(q=>[q[0]-.3,q[1]-.3,q[0]+.3,q[1]+.3]))),x0=Math.min(...X.map(a=>a[0]))-.7,y0=Math.min(...X.map(a=>a[1]))-.7,x1=Math.max(...X.map(a=>a[2]))+.7,y1=Math.max(...X.map(a=>a[3]))+.7;
  return`<svg viewBox="${at(x0)} ${at(y0)} ${(x1-x0)*U} ${(y1-y0)*U}" aria-hidden="true">${b.wires.map(w=>drawWire(w)).join('')}${b.parts.map(p=>partSVG(T(p),p)).join('')}</svg>`}
/* 「セラミックコンデンサ 0.1 µF 50 V」は、値を大きく、種類を小さく出す */
const brief=t=>{const m=t.name.match(/^(\S+)\s+(.*[µΩ].*)$/);return`<strong>${esc(m?m[2]:t.name)}</strong><span>${t.todo?'<b class="err">未照合</b> ':''}${esc(m?m[1]:t.model)}</span>`};
function cards(){
  const sc=tab==='sch',bs=Object.values(blocks).filter(b=>b.parts.every(T));$('blks').hidden=sc;$('bcards').innerHTML=bs.map(b=>`<div class="card"><button class="put" data-b="${esc(b.id)}">${blockThumb(b)}<strong>${esc(b.name)}</strong><span>${b.parts.length}部品、配線${b.wires.length}本</span></button><button class="ed" data-bd="${esc(b.id)}" aria-label="${esc(b.name)}を一覧から削除">×</button></div>`).join('')||'<p>「複数選ぶ」でブロックを作り、「一覧に保存」を押すと、ここに並びます。</p>';
  $('cards').innerHTML=order().filter(t=>sc||!t.out).map(t=>`<div class="card"><button class="put" data-id="${esc(t.id)}">${thumb(t)}${brief(t)}</button><button class="ed" data-ed="${esc(t.id)}" aria-label="${esc(t.name)}の形を見る、直す">…</button></div>`).join('');restFor='';rests()}
/* もう片方の図にあって、こちらにまだない部品 */
let restFor='';const rest=()=>{const sc=tab==='sch',on=new Set((sc?S.sch.parts:S.parts).map(p=>p.k));return(sc?S.parts:S.sch.parts.filter(p=>!T(p).out)).filter(p=>!on.has(p.k))};
function rests(){if(tab!=='sch'&&tab!=='board')return;const sc=tab==='sch',a=rest(),k=tab+libAt+a.map(p=>p.k+p.ref);if(k===restFor)return;restFor=k;
  $('from').hidden=!a.length;$('fromT').textContent=sc?'基板にあって、回路図にない部品':'回路図にあって、まだ置いていない部品';$('fromAll').textContent=`${a.length}個をまとめて置く`;
  $('fcards').innerHTML=a.map(p=>`<div class="card"><button class="put" data-f="${esc(p.k)}">${thumb(T(p))}<strong>${esc(p.ref)}</strong><span>${esc(T(p).name)}</span></button></div>`).join('')}
$('fromAll').onclick=()=>{tab==='sch'?sheet.bring(rest()):bring(rest())};
/* おまかせ。全部を並べ直すときは、場所が合わなくなる配線を外す */
function autoOpen(){const g=goal(S,T),on=new Set(S.parts.map(p=>p.k)),left=g.filter(p=>!on.has(p.k)).length,had=g.length-left,w=ui.autoW,n=S.wires.length;$('auMsg').textContent='';$('auBar').hidden=true;$('auW').checked=w;
  $('auNote').textContent=g.length?'':'回路図に部品がありません。先に「回路図」で部品を置いて、線を引いてください。';const V=(i,v,t,go)=>{$(i).hidden=!v;$(i).textContent=t;$(i).className=go?'go':''};
  V('auRest',left,(had?`まだ置いていない${left}個だけ並べ`:`${left}個を並べ`)+(w?'て、配線する':'る'),true);const miss=review().list.some(i=>i.kind==='miss');V('auAll',had,`全部の部品を並べ直${w?'して、配線する':'す'}${n?`（今の配線${n}本は消えます）`:''}`,!left&&!(w&&miss));
  V('auWire',w&&had&&!left&&miss,n?'置き場所と今の配線はそのままで、残りを配線する':'置き場所はそのままで、配線する',true);V('auRe',w&&had&&!left&&n,`置き場所はそのままで、配線を全部引き直す（今の${n}本は消えます）`);
  if(!$('dAuto').open)$('dAuto').showModal()}
$('auW').onchange=e=>{ui.autoW=e.target.checked;keepUi();autoOpen()};
let run=false;
/* move: 'rest' 残りの部品だけ、'all' 全部、null 動かさない。wipe = 今の配線を外す */
async function autoRun(move,wipe){if(run)return;run=true;const inS=new Set(goal(S,T).map(p=>p.k)),stay=move==='all'?S.parts.filter(p=>!inS.has(p.k)):S.parts,keep=wipe?[]:S.wires,before=snap(),B=['auRest','auAll','auWire','auRe','auW'];for(const i of B)$(i).disabled=true;$('auBar').hidden=!move;$('auBar').value=0;$('auMsg').textContent=move?'考えています（10秒ほど）':'配線しています';
  const tell=f=>{$('auBar').value=f},judge=s=>check(s,T,{near:ui.near,gate:ui.gate}).list.filter(i=>i.kind==='near').length,base={...S,wires:keep};let r=null;await new Promise(r=>setTimeout(r,30));
  try{if(!move){const q=lanes(base,T,S.parts,keep).map(rails=>autoWire(base,T,{rails})).sort((a,b)=>a.score-b.score)[0];r={parts:[],wires:q.wires}}
    else if(ui.autoW)r=await design(S,T,autoPlace,{fixed:stay,wires:keep,ms:9000,judge,tell});
    else{const a=await autoPlace(S,T,{fixed:stay,wires:keep,plans:lanes(S,T,stay,keep),tell});r=a&&{parts:[...a],wires:[]}}}
  finally{run=false;for(const i of B)$(i).disabled=false;$('auBar').hidden=true}
  if(before!==snap()||!$('dAuto').open)return;if(!r){$('auMsg').textContent='基板に入りきりません。「設定」で基板の大きさを確かめてください。';return}
  /* 被覆線の色：GNDは黒、電源は赤、ほかは順番に */
  const P=powers(S,T),C=['青','黄','緑','白'],c=new Map();const col=n=>{if(n===P.gnd)return'黒';if(P.plus.includes(n))return'赤';if(!c.has(n))c.set(n,C[c.size%4]);return c.get(n)};
  sel=new Set();net=null;spot=[];edit(()=>{S.parts=[...stay,...r.parts.map(p=>({...p}))];S.wires=[...keep,...r.wires.map(w=>({k:store.uid(),kind:w.kind,pts:w.pts,...(w.kind==='bare'?{}:{color:col(w.net)})}))]});$('dAuto').close();if(move)fit();sound.play('put');
  const ins=r.wires.filter(w=>w.kind==='ins').length,z=review().list.filter(i=>['short','extra','miss'].includes(i.kind)).length;
  warn=[r.parts.length&&`${r.parts.length}個を並べました。`,r.wires.length&&`${r.wires.length}本を配線しました（被覆線${ins}本）。`,!r.parts.length&&!r.wires.length&&'引く線はありませんでした。',laps.length&&`重なりが${laps.length}か所あります。`,z&&`「確認」に直す所が${z}件あります。`,move&&'もう一度押すと、別の案になります'].filter(Boolean).join('');draw()}
$('auto').onclick=autoOpen;$('auRest').onclick=()=>autoRun('rest',false);$('auAll').onclick=()=>autoRun('all',true);$('auWire').onclick=()=>autoRun(null,false);$('auRe').onclick=()=>autoRun(null,true);
/* 一覧は1つだけ作り、開いている画面の左へ移す。出すか隠すかは画面ごとに覚える */
const shelfTop={},SH={sch:'shSch',board:'shBoard',rep:'shRep'};let shelfFor='';
function shelf(){const k=SH[tab],el=$('shelf');el.hidden=!k||!ui[k];for(const b of document.querySelectorAll('.shb'))b.setAttribute('aria-pressed',!!ui[k]);if(!k||!ui[k])return;
  const w=$(tab).querySelector('.work');if(el.parentNode!==w)w.prepend(el);$('shParts').hidden=tab==='rep';$('shSyms').hidden=tab!=='rep';
  if(shelfFor!==tab+libAt){shelfFor=tab+libAt;if(tab==='rep')$('shSyms').innerHTML=fig.cards();else if(S)cards()}el.scrollTop=shelfTop[tab]||0}
for(const b of document.querySelectorAll('.shb'))b.onclick=()=>{ui[SH[tab]]=!ui[SH[tab]];keepUi();shelf()};
/* 一覧の物を置く。at = 引き出して離した所（画面の座標）。なければ、いま見ている所の真ん中 */
function take(b,at){const d=b.dataset;
  if(d.k){if(!at||inside($('fsheet'),at))fig.add(d.k,at);return}
  if(tab==='sch'){if(at&&!inside($('sheet'),at))return;if(d.id){const t=lib[d.id];sheet.add({k:store.uid(),ref:nextRef(t.pre),t:t.id,r:0,x:0,y:0},at)}else{const p=S.parts.find(p=>p.k===d.f);sheet.add({k:p.k,ref:p.ref,t:p.t,r:p.r,x:0,y:0},at)}return}
  const P=at&&panes.find(P=>P.el.clientWidth&&inside(P.el,at));if(at&&!P)return;const q=P&&toBoard(P,{clientX:at[0],clientY:at[1]});
  if(d.id)add(lib[d.id],q);else if(d.b)addBlock(blocks[d.b],q);else bring(S.sch.parts.filter(p=>p.k===d.f),q)}
const inside=(el,[x,y])=>{const r=el.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom};
{const el=$('shelf');let p=null,eat=0;const stop=()=>{p?.g?.remove();p=null};
  el.addEventListener('pointerdown',e=>{const b=e.target.closest('.put');if(b&&e.button<=0&&!p)p={b,id:e.pointerId,x:e.clientX,y:e.clientY}});
  addEventListener('pointermove',e=>{if(!p||e.pointerId!==p.id)return;const x=e.clientX-p.x,y=e.clientY-p.y;
    if(!p.g){if(Math.hypot(x,y)<14)return;if(x<Math.abs(y)){p=null;return}p.g=document.createElement('div');p.g.id='pull';p.g.append(p.b.querySelector('svg').cloneNode(true));document.body.append(p.g);try{el.setPointerCapture(p.id)}catch{}}
    p.g.style.transform=`translate(${e.clientX}px,${e.clientY}px)`});
  addEventListener('pointerup',e=>{if(!p||e.pointerId!==p.id)return;const{b,g}=p;stop();if(g){eat=performance.now();take(b,[e.clientX,e.clientY])}});
  addEventListener('pointercancel',e=>{if(p&&e.pointerId===p.id)stop()});
  el.onclick=e=>{if(performance.now()-eat<400)return;const b=e.target.closest('.put'),d=e.target.closest('.ed');if(b)take(b);else if(d?.dataset.ed)openType(lib[d.dataset.ed]);
    else if(d){const b=blocks[d.dataset.bd];ask(`ブロック「${b.name}」を一覧から削除しますか？ 基板に置いた物は残ります。`,'削除する',()=>{delete blocks[b.id];touch('blocks');cards()})}}}
$('newType').onclick=()=>openType(null);

/* 部品の登録：方眼の穴をタップして足を決める */
const EC=16,ER=12;let E=null;
$('tColor').innerHTML=Object.keys(COLORS).map(k=>`<option>${k}</option>`).join('');
$('tMark').innerHTML=Object.entries(MARKS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
const usedBy=id=>Object.values(docs).filter(d=>(d===doc?[...S.parts,...S.sch.parts]:[...d.parts,...(d.sch?.parts||[])]).some(p=>p.t===id));
function center(pos){const w=Math.max(...pos.map(q=>q[0])),h=Math.max(...pos.map(q=>q[1])),x=Math.max(0,Math.floor((Math.max(EC,w+3)-1-w)/2)),y=Math.max(0,Math.floor((Math.max(ER,h+3)-1-h)/2));return pos.map(q=>[q[0]+x,q[1]+y])}
function openType(t){
  const b=t?structuredClone(t):{id:null,name:'',model:'',pre:'U',color:'黒',show:'no',mark:'none',tpl:{k:'free'},pins:[],body:{shape:'rect',w:5,h:5,dx:0,dy:0},note:''};
  const pos=b.pins.length?center(b.pins.map(q=>[q.x,q.y])):[];
  E={...b,names:b.pins.map(q=>q.n),pos,auto:!t};
  $('hType').textContent=t?'部品の形':'部品の登録';$('tDel').hidden=$('tCopy').hidden=!t;$('eerr').textContent='';
  const m={tName:b.name,tModel:b.model,tPre:b.pre,tColor:b.color,tTpl:b.tpl.k,tN:b.tpl.n||8,tGap:b.tpl.gap||3,tShape:b.body.shape,tMark:b.mark,tW:b.body.w,tH:b.body.h,tDx:b.body.dx,tDy:b.body.dy,tNote:b.note};
  for(const k in m)$(k).value=m[k];$('tShow').checked=b.show==='name';$('tOut').checked=!!b.out;$('lDone').hidden=!b.todo;$('tDone').checked=false;
  tplFields();pinFields();grid();$('dType').showModal();$('dType').querySelector('.db').scrollTop=0;
}
function tplFields(){const k=$('tTpl').value;$('lN').hidden=k==='free'||k==='axial';$('lGap').hidden=k==='free';$('gapName').textContent=k==='dip'?'列の間隔（穴）':k==='axial'?'最初の間隔（穴）':'足の間隔（穴）'}
function applyTpl(reset){
  const k=$('tTpl').value;tplFields();if(k==='free'){grid();return}
  if(reset){$('tN').value={dip:8,sip:2,axial:2}[k];$('tGap').value={dip:3,sip:1,axial:4}[k]}
  let n=clamp(Math.round(+$('tN').value)||2,1,40),g=clamp(Math.round(+$('tGap').value)||1,1,20);if(k==='dip'){n=Math.max(2,n+n%2)}if(k==='axial'){n=2;g=Math.max(2,g)}
  $('tN').value=n;$('tGap').value=g;E.pos=center(k==='dip'?dip(n,g):row(n,g));
  if(E.auto){const r=v=>Math.round(v*10)/10;$('tW').value=k==='dip'?r(g*PITCH-1.2):k==='axial'?6.3:r(((n-1)*g+1)*PITCH);$('tH').value=k==='dip'?r(n/2*PITCH-.5):k==='axial'?2.3:2.5;$('tMark').value=k==='dip'?'notch':'none'}
  pinFields();grid();
}
function read(){const v=i=>$(i).value,x0=Math.min(...E.pos.map(q=>q[0])),y0=Math.min(...E.pos.map(q=>q[1])),k=v('tTpl');
  return cleanType({id:E.id||'new',name:v('tName').trim(),model:v('tModel').trim(),pre:v('tPre').trim()||'X',color:v('tColor'),show:$('tShow').checked?'name':'no',out:$('tOut').checked,mark:v('tMark'),
    tpl:k==='free'?null:{k,n:+v('tN'),gap:+v('tGap')},pins:E.pos.map((q,i)=>({x:q[0]-x0,y:q[1]-y0,n:(E.names[i]||'').trim()})),
    span:k==='axial'?E.span||{min:2,max:12}:null,body:{shape:v('tShape'),w:v('tW'),h:v('tH'),dx:v('tDx')||0,dy:v('tDy')||0},note:v('tNote').trim(),todo:E.todo&&!$('tDone').checked,bypass:E.bypass})}
function grid(){
  const t=read(),c=Math.max(EC,...E.pos.map(q=>q[0]+3)),r=Math.max(ER,...E.pos.map(q=>q[1]+3)),svg=$('egrid').firstElementChild;
  let d='';for(let y=0;y<r;y++)for(let x=0;x<c;x++)d+=`M${at(x)} ${at(y)}h.01`;
  svg.setAttribute('viewBox',`-4 -4 ${c*U+8} ${r*U+8}`);svg.dataset.c=c;svg.dataset.r=r;
  svg.innerHTML=`<rect width="${c*U}" height="${r*U}" rx="3" fill="var(--board)" stroke="var(--edge)"/><path d="${d}" stroke="#5f431f" stroke-width="3.6" stroke-linecap="round"/>`+
    (t?partSVG(t,{x:Math.min(...E.pos.map(q=>q[0])),y:Math.min(...E.pos.map(q=>q[1])),r:0,ref:''}):'');
  $('enote').textContent=$('tNote').value;
  const free=$('tTpl').value==='free';
  $('ehint').textContent=free?`基板に実物を挿し、足が入った穴と同じ位置を1番から順にタップします。もう一度タップすると消えます。いま${E.pos.length}本。`:$('tTpl').value==='axial'?'足の間隔は、基板に置いたあとで変えられます。':'足の数と間隔に合わせて並べました。穴をタップすると、1本ずつ直せます。';
}
$('egrid').onclick=e=>{const svg=$('egrid').firstElementChild,m=svg.getScreenCTM?.();if(!m||$('tTpl').value==='axial')return;
  const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),x=Math.floor(q.x/U),y=Math.floor(q.y/U);if(x<0||y<0||x>=+svg.dataset.c||y>=+svg.dataset.r)return;
  const i=E.pos.findIndex(p=>p[0]===x&&p[1]===y);if(i>=0){E.pos.splice(i,1);E.names.splice(i,1)}else{if(E.pos.length>=80)return;E.pos.push([x,y]);E.names[E.pos.length-1]=''}
  $('tTpl').value='free';tplFields();$('eerr').textContent='';pinFields();grid()};
function pinFields(){$('tPins').innerHTML=E.pos.map((_,i)=>`<label><i>${i+1}</i><input data-i="${i}" maxlength="16" autocomplete="off" value="${esc(E.names[i]||'')}"></label>`).join('')}
$('tNote').oninput=()=>{$('enote').textContent=$('tNote').value};
$('tPins').oninput=e=>{E.names[+e.target.dataset.i]=e.target.value;grid()};
$('tTpl').onchange=()=>applyTpl(true);$('tN').onchange=$('tGap').onchange=()=>applyTpl(false);
for(const i of['tW','tH','tDx','tDy'])$(i).addEventListener('input',()=>{E.auto=false;grid()});
for(const i of['tShape','tMark','tColor','tShow'])$(i).addEventListener('change',grid);
function saveType(copy){
  const err=t=>{$('eerr').textContent=t;$('eerr').scrollIntoView({block:'nearest'})};
  if(!$('tName').value.trim())return err('名前を入れてください。');if(!E.pos.length)return err('足の穴を1つ以上選んでください。');
  if(!(+$('tW').value>0&&+$('tH').value>0))return err('本体の横と縦を0より大きい数字で入れてください。');
  const t=read(),old=E.id&&!copy?lib[E.id]:null;t.id=old?old.id:'u-'+store.uid();t.own=true;if(copy)t.name=(t.name+' の複製').slice(0,60);lib[t.id]=t;
  if(old){for(const p of S.parts)if(p.t===t.id){if(t.span)p.s=clamp(p.s??t.pins[1].x,t.span.min,t.span.max);else delete p.s}
    for(const d of Object.values(docs))if(d!==doc&&d.parts.some(p=>p.t===t.id)){docs[d.id]=store.cleanDoc(d,lib);touch('c:'+d.id)}
    for(const id in blocks)blocks[id]=store.cleanBlock(blocks[id],lib)||blocks[id];touch('blocks');
    const b=snap();settle();if(b!==snap()||S.parts.some(p=>p.t===t.id))docChanged()}
  touch('lib');cards();draw();$('dType').close()}
$('tSave').onclick=()=>saveType(false);$('tCopy').onclick=()=>saveType(true);
$('tDel').onclick=()=>{const t=lib[E.id],u=usedBy(t.id);if(u.length){$('eerr').textContent=`「${u[0].name}」で使っているので消せません。先に基板から削除してください。`;return}
  const ub=Object.values(blocks).find(b=>b.parts.some(p=>p.t===t.id));if(ub){$('eerr').textContent=`ブロック「${ub.name}」で使っているので消せません。先にブロックを一覧から削除してください。`;return}
  ask(`「${t.name}」を一覧から削除しますか？ 元には戻せません。`,'削除する',()=>{delete lib[t.id];past.length=future.length=0;touch('lib');cards();draw();$('dType').close()})};

/* 回路 */
function show(d){flush();if(doc)doc.ink=pen.data;doc=docs[d.id];restFor='';S={board:doc.board,parts:doc.parts,wires:doc.wires,groups:doc.groups,sch:doc.sch||emptySch(),fig:doc.fig||null};sheet.reset();fig.reset();solder.reset();mini.reset();net=null;spot=[];past.length=future.length=0;sel=new Set();pick=act=draft=marquee=null;settle();pen.load(doc.ink);
  meta.cur=doc.id;touch('meta');$('cname').textContent=doc.name;zoomed=false;baseKey='';draw();if(tab==='pen')pen.size();else if(tab==='sch'){sheet.under();sheet.fit()}else if(tab==='solder')solder.size();else if(tab==='rep')fig.fit();else{fit();mini.fit()}}
const fresh=(name,board)=>{const d={id:store.uid(),name,board:{...board},parts:[],wires:[],groups:{},ink:[],time:Date.now()};docs[d.id]=d;touch('c:'+d.id);return d};
const when=t=>new Date(t).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
function circuits(){$('cInput').value=doc.name;
  $('cList').innerHTML=Object.values(docs).filter(d=>d!==doc).sort((a,b)=>b.time-a.time).map(d=>`<button data-id="${esc(d.id)}"><span>${esc(d.name)}</span><small>部品${d.parts.length}個、${when(d.time)}</small></button>`).join('')}
$('cname').onclick=()=>{circuits();$('dCir').showModal()};
$('cInput').onchange=e=>{const v=e.target.value.trim();if(!v){e.target.value=doc.name;return}doc.name=v;$('cname').textContent=v;docChanged()};
$('cList').onclick=e=>{const b=e.target.closest('button');if(b){show(docs[b.dataset.id]);$('dCir').close()}};
$('cNew').onclick=()=>{show(fresh('新しい回路',S.board));circuits();$('cInput').focus();$('cInput').select()};
$('cDup').onclick=()=>{const d=fresh((doc.name+' の複製').slice(0,60),S.board);Object.assign(d,structuredClone(S));d.ink=structuredClone(pen.data);if(doc.under)d.under={...doc.under};show(d);circuits()};
$('cDel').onclick=()=>ask(`回路「${doc.name}」を削除しますか？ 元には戻せません。`,'削除する',()=>{const id=doc.id,b=S.board;delete docs[id];touch('c:'+id);doc=null;
  show(Object.values(docs).sort((x,y)=>y.time-x.time)[0]||fresh('新しい回路',b));circuits()});

/* 設定：画面と手書き */
function uiFields(){$('uLay').value=ui.dir+(ui.swap?1:0);$('uMap').checked=ui.map;$('uRat').checked=ui.rat;$('uThru').checked=ui.thru;$('uJoin').checked=ui.join;$('uScrub').checked=ui.scrub;$('uDbl').checked=ui.dbl;$('uTap').checked=ui.tap;$('uNear').value=ui.near;$('uGate').value=ui.gate;$('uSnd').checked=ui.snd;$('uHist').value=ui.hist}
$('uLay').onchange=e=>{ui.dir=e.target.value[0];ui.swap=e.target.value[1]==='1';arrange(true)};
$('uMap').onchange=e=>{ui.map=e.target.checked;arrange(true)};
$('uFinger').checked=true;$('uFinger').onchange=e=>pen.setFinger(e.target.checked);
for(const[i,k]of[['uJoin','join'],['uScrub','scrub'],['uDbl','dbl']])$(i).onchange=e=>{ui[k]=e.target.checked;pen.set(k,ui[k]);keepUi()};
$('uThru').onchange=e=>{ui.thru=e.target.checked;keepUi();draw()};
$('uRat').onchange=e=>{ui.rat=e.target.checked;keepUi();draw()};
for(const[i,k,a,b,d]of[['uNear','near',2,200,10],['uGate','gate',5,300,30]])$(i).onchange=e=>{const v=e.target.value.trim();ui[k]=v===''||!Number.isFinite(+v)?d:clamp(Math.round(+v),a,b);e.target.value=ui[k];keepUi();draw()};
$('uTap').onchange=e=>{ui.tap=e.target.checked;keepUi()};
$('uSnd').onchange=e=>{ui.snd=sound.on=e.target.checked;keepUi();sound.play('join')};
$('uHist').onchange=e=>{ui.hist=$('hist').className=e.target.value;keepUi()};

/* 設定：基板 */
function boardFields(){const b=B(),a=b.kind==='akizuki-b';$('bKind').value=b.kind;$('bCols').value=b.cols;$('bRows').value=b.rows;$('bBoth').checked=b.both;$('bCut').checked=b.cut;for(const i of['bCols','bRows','bBoth','bCut'])$(i).disabled=a;
  $('bNote').textContent=a?'穴の数は商品写真から数えました（横36×縦27、四隅は3つずつなし）。実物が手元に来たら、数を確かめてください。':'穴の間隔は2.54 mmです。'}
for(const b of document.querySelectorAll('[data-set]'))b.onclick=()=>{uiFields();boardFields();$('dBoard').showModal();$('dBoard').querySelector('.db').scrollTop=0};
function setBoard(f){const n=S.parts.length,m=S.wires.length;edit(()=>{S.board=store.cleanBoard({...S.board,...f});settle();pick=null});fit();boardFields();if(S.parts.length<n||S.wires.length<m)$('bNote').textContent=`入りきらない部品${n-S.parts.length}個と配線${m-S.wires.length}本を外しました。「戻す」で元に戻せます。`}
$('bKind').onchange=e=>setBoard(e.target.value==='akizuki-b'?store.AKI:{kind:'free'});
for(const[i,k]of[['bCols','cols'],['bRows','rows']])$(i).onchange=e=>{+e.target.value>0?setBoard({[k]:e.target.value}):boardFields()};
$('bBoth').onchange=e=>setBoard({both:e.target.checked});$('bCut').onchange=e=>setBoard({cut:e.target.checked});

/* ファイル */
const say=t=>{$('fMsg').textContent=t};let dl=null;
$('file').onclick=()=>{say('');$('ver').textContent=`版 ${VERSION}`;$('dFile').showModal()};
const out=all=>{docChanged();return store.pack(all?Object.values(docs):[doc],lib,blocks,all)};
const today=()=>{const d=new Date();return[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')]},fname1=()=>doc.name.replace(/[\\/:*?"<>|#&'\s]+/g,'_')+'_'+today().join('');
const save=all=>write(all?'回路設計アプリ_全部_'+today().join('')+'.json':fname1()+'.json',out(all),'application/json',say);
async function write(filename,data,type,say){
  try{
    if(dl)await dl.save({filename,data});
    else if(!window.claude){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
    else return say('この画面では書き出せません。コピーのボタンを使い、メモなどに貼って残してください。');
    say(`「${filename}」を書き出しました。`);
  }catch(e){say(e?.code==='declined'?'書き出しをやめました。':'書き出せませんでした。コピーのボタンを使い、メモなどに貼って残してください。')}
}
$('fOne').onclick=()=>save(false);$('fAll').onclick=()=>save(true);
$('fCopy').onclick=()=>navigator.clipboard.writeText(out(true)).then(()=>say('全部の内容をコピーしました。'),()=>say('コピーできませんでした。'));
$('fIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{docChanged();const r=store.unpack(await f.text(),docs,lib,blocks);for(const t of r.types)lib[t.id]=t;for(const d of r.docs){docs[d.id]=d;touch('c:'+d.id)}if(r.types.length){touch('lib');shelfFor=''}for(const b of r.blocks)blocks[b.id]=b;if(r.blocks.length)touch('blocks');if(r.docs.length)show(r.docs[0]);shelfFor='';shelf();
    say(`回路を${r.docs.length}個、部品を${r.types.length}種類、ブロックを${r.blocks.length}個読み込みました。`+(r.same?`同じ内容の回路${r.same}個は飛ばしました。`:''))}
  catch{say('このアプリで書き出したファイルではないため、読み込めませんでした。')}};

/* AIに相談する文章 */
const tell=t=>{$('aMsg').textContent=t},words=()=>report({name:doc.name,S,T,found:check(S,T,{near:ui.near,gate:ui.gate}),ask:$('aAsk').value,version:VERSION,date:today().join('-')});
$('aCopy').onclick=()=>navigator.clipboard.writeText(words()).then(()=>tell('コピーしました。AIに貼り付けて送ってください。'),()=>tell('コピーできませんでした。.mdファイルで書き出してください。'));
$('aSave').onclick=()=>write(fname1()+'_相談.md',words(),'text/markdown',tell);

/* AIの答えから部品を追加 */
let got=null;
$('aiPart').onclick=()=>{$('iText').value='';$('iMsg').textContent='';$('iOut').innerHTML='';got=null;$('dAI').showModal();$('dAI').querySelector('.db').scrollTop=0};
$('iAsk').onclick=()=>navigator.clipboard.writeText(askPart()).then(()=>{$('iMsg').textContent='頼み文をコピーしました。AIに貼り、データシートを添付して送ってください。'},()=>{$('iMsg').textContent='コピーできませんでした。'});
$('iRead').onclick=()=>{got=readPart($('iText').value,{lib,uid:store.uid});const bad=got.error||got.parts.some(p=>p.err.length),good=got.parts.filter(p=>p.type),li=a=>a.map(t=>`<li>${esc(t)}</li>`).join('');
  $('iMsg').textContent=got.error||`${got.parts.length}個を読み取りました。${good.length?'形と足の名前を見て、追加してください。':''}`;
  $('iOut').innerHTML=got.parts.map((p,n)=>p.type?`<div class="got">${thumb(p.type)}<div><strong>${esc(p.title)}</strong><br>${esc(p.type.model)}<br>${esc(p.type.note)}</div><div><ol>${li(p.type.pins.map(q=>q.n||'名前なし'))}</ol>${p.warn.length||p.unsure.length?`<ul>${li([...p.unsure.map(u=>'AIが確かめられなかったこと：'+u),...p.warn])}</ul>`:''}<div class="acts"><button class="go" data-n="${n}">部品の一覧に追加</button></div></div></div>`
    :`<div class="got"><div><strong>${esc(p.title)}</strong></div><div class="err">読み込めません</div><div><ul>${li(p.err)}</ul></div></div>`).join('')+(bad?'<div class="acts"><button data-fix>AIに直してもらう文をコピー</button></div>':'')};
$('iFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f){$('iText').value=(await f.text()).slice(0,3e5);$('iRead').click()}};
$('iOut').onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if('fix'in b.dataset){navigator.clipboard.writeText(fixAsk(got)).then(()=>{b.textContent='コピーしました'},()=>{b.textContent='コピーできませんでした'});return}
  const t=got.parts[b.dataset.n].type;lib[t.id]=t;touch('lib');cards();draw();b.disabled=true;b.textContent='追加しました';$('iMsg').textContent='部品の一覧に追加しました。使う前に「形を見る、直す」を開き、足の並びをデータシートと見比べてください。'};

/* ---------- 始める ---------- */
const ro=new ResizeObserver(()=>{if(!doc)return;if(tab==='pen')pen.size();else if(tab==='sch')sheet.size();else if(tab==='solder')solder.size();else if(tab==='rep')fig.size();else{corner();zoomed?place():fit();mini.size()}});ro.observe($('mini'));ro.observe($('sheet'));ro.observe($('fsheet'));ro.observe($('dview'));ro.observe($('panes'));ro.observe($('paper'));
const raw=await store.open();
meta={cur:raw?.meta?.cur??null,seen:Array.isArray(raw?.meta?.seen)?raw.meta.seen:[]};
for(const k in ui)if(typeof raw?.meta?.ui?.[k]===typeof ui[k])ui[k]=raw.meta.ui[k];if(ui.dir!=='v')ui.dir='h';if(!['left','right','none'].includes(ui.hist))ui.hist='left';if(!['hold','auto','off'].includes(ui.fix))ui.fix='hold';if(!['1.6','2.6','4.6'].includes(ui.width))ui.width='2.6';if(!INKS[ui.pc]||ui.pc>=10)ui.pc=0;if(!INKS[ui.mc]||ui.mc<10)ui.mc=10;ui.near=clamp(ui.near||10,2,200);ui.gate=clamp(ui.gate||30,5,300);if(![9,10,11,12].includes(ui.pt))ui.pt=11;if(![.2,.25,.35,.5].includes(ui.lw))ui.lw=.25;if(![85,170].includes(ui.wide))ui.wide=85;ui.calc=FIELDS.map((f,i)=>+ui.calc?.[i]>0?clamp(+ui.calc[i],f[3],f[4]):f[2]);
meta.ui=ui;for(const k of['join','scrub','fix','dbl'])pen.set(k,ui[k]);$('fix').value=ui.fix;$('hist').className=ui.hist;sound.on=ui.snd;seg('width',ui.width);swatches();arrange();
for(const t of Object.values(raw?.lib||{})){const k=cleanType(t);if(k?.id)lib[k.id]=k}
/* 用意した部品：初めての物は足し、自分で直していない物は新しい内容に入れ替える */
for(const p of PRESETS)if(!meta.seen.includes(p.id)||lib[p.id]&&!lib[p.id].own)lib[p.id]=cleanType(p);
for(const b of Object.values(raw?.blocks||{})){const k=store.cleanBlock(b,lib);if(k)blocks[k.id]=k}
for(const b of BLOCKS)if(!meta.seen.includes(b.id)){const k=store.cleanBlock(b,lib);if(k)blocks[k.id]=k}
meta.seen=[...new Set([...meta.seen,...PRESETS.map(p=>p.id),...BLOCKS.map(b=>b.id)])];touch('lib','blocks');
for(const[k,v]of Object.entries(raw||{}))if(k.startsWith('c:')){const d=store.cleanDoc(v,lib);if(d)docs[d.id]=d}
if(!Object.keys(docs).length)fresh('双方向チョッパ',store.AKI);
if(!(ui.split>=.2&&ui.split<=.8))ui.split=.5;shelfFor='';split();
function boot(h){flip=!!h?.flip;show(docs[meta.cur]||Object.values(docs).sort((a,b)=>b.time-a.time)[0]);shelf();seg('face',flip?'real':'same');seg('view',ui.mini?'front':'both');if(h?.tab&&h.tab!=='board')seg('tabs',h.tab)}
const hot=window.claude?.hot;hot?.snapshot?.(()=>{flush();return{flip,tab}});
hot?.ready?hot.ready(boot):boot(hot?.data);
if(!raw)note('保存できません。書き出してください',true);
dl=await window.claude?.use?.('downloads')??null;

/* ---------- オフライン（GitHub Pages に置いたとき） ---------- */
if(!window.claude&&'serviceWorker'in navigator&&/^https?:$/.test(location.protocol)){
  /* 保存済みの版をたずね、いま開いている版と違えばボタンを出す（切り替わりの合図は、早すぎて聞き逃すことがある） */
  const sw=navigator.serviceWorker,check=()=>{const w=sw.controller;if(!w)return;const c=new MessageChannel();c.port1.onmessage=e=>{if(e.data&&e.data!==VERSION)$('newver').hidden=false};w.postMessage('version',[c.port2])};
  sw.addEventListener('controllerchange',check);check();
  navigator.serviceWorker.register('./sw.js').then(r=>r.update()).catch(()=>{});
}
$('newver').onclick=async()=>{await flush();location.reload()};
