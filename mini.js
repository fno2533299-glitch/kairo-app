/* 基板の横に出す、見るだけの回路図。触れた部品や足を app.js へ知らせ、選ばれた物を光らせる。
   図は sheet.js が描く。まだ基板に置いていない部品は、点線の枠で示す。 */
import {U} from './parts.js';
import {boxOf,pinsOf,nearest,nets} from './sch.js';
import {viewer} from './paint.js';
import {layers} from './sheet.js';
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function createMini(h){
  const el=$('mini'),g=el.querySelector('.w'),L=layers(g),show=viewer(el,el.querySelector('svg'),g),V={s:8,cx:0,cy:0},ptr=new Map();let zoomed=false,act=null,pinch=null,last='',eat=0;
  const sch=()=>h.S().sch,T=h.T,part=k=>sch().parts.find(p=>p.k===k);
  const place=live=>{const w=el.clientWidth,H=el.clientHeight;if(w)show(w/2-V.cx*V.s,H/2-V.cy*V.s,V.s/U,1,live)};
  function fit(){if(!el.clientWidth)return;const[a,b,c,d]=h.extent();V.s=clamp(Math.min(el.clientWidth/(c-a),(el.clientHeight-44)/(d-b)),.8,22);V.cx=(a+c)/2;V.cy=(b+d)/2-22/V.s;zoomed=false;place()}
  /* 光らせた物が見えていなければ、見える所まで動かす */
  function reveal(b){const w=el.clientWidth/V.s/2,H=el.clientHeight/V.s/2;if(b[0]>V.cx-w&&b[2]<V.cx+w&&b[1]>V.cy-H&&b[3]<V.cy+H)return;V.cx=(b[0]+b[2])/2;V.cy=(b[1]+b[3])/2;zoomed=true;place()}
  function draw(){
    if(el.hidden||!el.clientWidth)return;$('miniNo').hidden=sch().parts.length>0;const on=new Set(h.S().parts.map(p=>p.k)),m=new Set(h.keys().filter(part)),e=h.pin();h.mirror(L,m,e);
    const now=[...m]+(e?e.p+e.i:''),goal=[...m].map(k=>boxOf(T(part(k)),part(k)));if(e&&part(e.p)){const f=pinsOf(T(part(e.p)),part(e.p))[e.i];goal.push([f.x-1,f.y-1,f.x+1,f.y+1])}
    if(now!==last){last=now;if(goal.length)reveal([Math.min(...goal.map(b=>b[0])),Math.min(...goal.map(b=>b[1])),Math.max(...goal.map(b=>b[2])),Math.max(...goal.map(b=>b[3]))])}
    L.top([{k:'u',sig:sch().parts.map(p=>on.has(p.k)||T(p).out?'':p.k+p.x+','+p.y+p.r).join('|'),html:()=>sch().parts.filter(p=>!on.has(p.k)&&!T(p).out).map(p=>{const b=boxOf(T(p),p);return`<rect x="${(b[0]-.7)*U}" y="${(b[1]-.7)*U}" width="${(b[2]-b[0]+1.4)*U}" height="${(b[3]-b[1]+1.4)*U}" rx="6" fill="var(--hot)" fill-opacity=".07" stroke="var(--hot)" stroke-width="3" stroke-dasharray="10 7"/>`}).join('')},
      /* 縮めて見ているときも分かるように、選んだ物を太い枠で囲む */
      {k:'s',sig:now+V.s,html:()=>goal.map(b=>{const z=Math.max(.9,7/V.s);return`<rect x="${(b[0]-z)*U}" y="${(b[1]-z)*U}" width="${(b[2]-b[0]+2*z)*U}" height="${(b[3]-b[1]+2*z)*U}" rx="${4/V.s*U}" fill="none" stroke="var(--hot)" stroke-width="${Math.max(4,3/V.s*U)}"/>`}).join('')}]);}
  const at=e=>{const r=el.getBoundingClientRect();return[V.cx+(e.clientX-r.left-r.width/2)/V.s,V.cy+(e.clientY-r.top-r.height/2)/V.s]};
  /* 触れた物：足、部品、線の順に探す。線なら、そのつながりの足を1つ返す */
  function hit(q){let r=null,m=Math.min(15/V.s,1.1);for(const p of sch().parts)pinsOf(T(p),p).forEach((f,i)=>{const d=Math.hypot(f.x-q[0],f.y-q[1]);if(d<m){m=d;r={p:p.k,i}}});if(r)return{pin:r};
    const a=[...sch().parts].reverse().find(p=>{const b=boxOf(T(p),p),z=4/V.s;return q[0]>=b[0]-z&&q[0]<=b[2]+z&&q[1]>=b[1]-z&&q[1]<=b[3]+z});if(a)return{part:a.k};
    let w=null;m=14/V.s;for(const o of sch().wires){const d=nearest(o.pts,q).d;if(d<m){m=d;w=o}}
    if(w){const n=nets(sch()),z=n.of(w.k);for(const p of sch().parts)for(let i=0;i<T(p).pins.length;i++)if(n(p.k,i)===z)return{pin:{p:p.k,i}}}return{}}
  const mid=()=>{const[a,b]=[...ptr.values()];return{x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}};
  const stop=()=>{act?.g?.remove();act=null};
  el.addEventListener('pointerdown',e=>{if(e.button>0||e.target.closest('button'))return;document.activeElement?.blur?.();try{el.setPointerCapture(e.pointerId)}catch{}ptr.set(e.pointerId,e);if(ptr.size===2){stop();pinch=mid();return}if(ptr.size>2)return;
    const o=hit(at(e)),k=o.part||o.pin?.p,p=k&&part(k);act={id:e.pointerId,o,x:e.clientX,y:e.clientY,cx:V.cx,cy:V.cy,pull:p&&!T(p).out&&!h.S().parts.some(q=>q.k===k)?p:null}});
  el.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,e);
    if(pinch){if(ptr.size<2)return;const m=mid(),r=el.getBoundingClientRect(),z=clamp(V.s*m.d/(pinch.d||1),2,60),bx=V.cx+(pinch.x-r.left-r.width/2)/V.s,by=V.cy+(pinch.y-r.top-r.height/2)/V.s;V.s=z;V.cx=bx-(m.x-r.left-r.width/2)/z;V.cy=by-(m.y-r.top-r.height/2)/z;pinch=m;zoomed=true;place(true);return}
    if(!act||act.id!==e.pointerId)return;if(!act.moved&&Math.hypot(e.clientX-act.x,e.clientY-act.y)<8)return;act.moved=true;
    /* まだ置いていない部品は、つかんで基板へ引き出せる */
    if(act.pull){if(!act.g){act.g=h.ghost(act.pull);document.body.append(act.g)}act.g.style.transform=`translate(${e.clientX}px,${e.clientY}px)`;return}
    V.cx=act.cx-(e.clientX-act.x)/V.s;V.cy=act.cy-(e.clientY-act.y)/V.s;zoomed=true;place(true)});
  for(const t of['pointerup','pointercancel'])el.addEventListener(t,e=>{if(!ptr.delete(e.pointerId))return;if(pinch){if(!ptr.size)pinch=null;return}if(!act||act.id!==e.pointerId)return;const a=act;stop();if(t==='pointercancel')return;if(a.g)h.drop(a.pull,[e.clientX,e.clientY]);else if(!a.moved)h.tap(a.o)});
  el.addEventListener('wheel',e=>{e.preventDefault();const q=at(e),z=clamp(V.s*Math.exp(-e.deltaY/400),2,60),k=V.s/z;V.cx=q[0]+(V.cx-q[0])*k;V.cy=q[1]+(V.cy-q[1])*k;V.s=z;zoomed=true;place(true)},{passive:false});
  el.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});$('miniFit').onclick=fit;
  return{draw,fit,size(){zoomed?place():fit()},reset(){zoomed=false;last='';stop();pinch=null}}}
