/* レポート用の図のデータ。製作用回路図から写して作る。写したあとは別の物で、片方を直しても、もう片方は変わらない。
   fig = {parts:[{k, t:記号, x, y, r, m:左右反転, ref, val, l:名前と値のずれ, o:もとの足}], wires, tags:[]}（線の決まりは sch.js と同じ） */
import * as K from './sch.js';
import {SYMS,T,shapeOf,turnXY,bounds,cleanSym} from './syms.js';
import {labels,icWidth} from './scene.js';
export const emptyFig=()=>({parts:[],wires:[],tags:[]});
export function cleanFig(f,uid){if(!f||typeof f!=='object')return null;const seen=new Set();
  const parts=(Array.isArray(f.parts)?f.parts:[]).slice(0,500).map(p=>cleanSym(p,uid)).filter(p=>p&&!seen.has(p.k)&&seen.add(p.k));
  const w=K.clean({parts:[],wires:f.wires,tags:[]},{},uid,{parts,T}).wires;return{parts,wires:w,tags:[]}}

/* ---------- 名前の直し方 ---------- */
export const refText=r=>{const m=String(r).match(/^([A-Za-z]+)(\d*)$/);if(!m)return r;const a=/^[RLCVIEZ]$/.test(m[1])?m[1]:`"${m[1]}"`;return m[2]?`${a}_${m[2]}`:a};
const JP={'アノード':'A','カソード':'K','出力':'V_O','入力':'V_I','電源':'V_CC'};
export function pinText(n,i){let s=String(n||'').replace('＋','+').replace('−','-');const g=s.match(/^信号(\d+)$/);if(g)return`S_${g[1]}`;const m=s.match(/V[A-Z][A-Z0-9]{0,2}\b/);if(m)s=m[0];else if(JP[s])s=JP[s];s=s.replace(/[^\x20-\x7eΑ-ωµΩ]/g,'').trim();
  if(!s)return String(i+1);const v=s.match(/^V([A-Z][A-Z0-9]{0,2})$/);return v?`V_${v[1]}`:s.includes('_')?s:s.length===1||/[_^"]/.test(s)?`"${s.replace(/"/g,'')}"`:s}
const valText=t=>{const m=String(t.name).match(/(\d[\d.]*\s*[pnuµmkMG]?(?:Ω|F|H))(?![A-Za-z])/);return m?m[1]:''};
/* 部品の種類 → 記号と、足の対応（記号の足の順に、もとの足の番号） */
export function symOf(t){
  const n=t.pins.map(q=>q.n),has=k=>n.indexOf(k),s=t.name+' '+t.model,two=t.pins.length===2;
  if(t.id==='x-psu')return['E',[0,1]];if(t.id==='x-motor')return['M',[0,1]];if(t.id==='x-load')return['Z',[0,1]];if(t.id==='x-sig')return['PG',[0,1]];
  if(['TB','CN','J','P'].includes(t.pre)||/端子|ヘッダ|コネクタ/.test(t.name))return['T',null];
  if(two){const ak=[Math.max(0,has('A')),has('K')<0?1:has('K')],pm=[n.findIndex(v=>/^[＋+]/.test(v)),n.findIndex(v=>/^[−-]/.test(v))];
    if(/LED|発光/.test(s))return['LED',ak];if(/ツェナ|定電圧ダイオード/.test(s))return['DZ',ak];if(/ショットキ/.test(s))return['DS',ak];if(t.pre==='D'||/ダイオード/.test(s))return['D',ak];
    if(t.pre==='R'||/抵抗/.test(s))return['R',[0,1]];if(t.pre==='L'||/コイル|インダクタ/.test(s))return['L',[0,1]];
    if(t.pre==='C'||/コンデンサ/.test(s))return pm[0]>=0&&pm[1]>=0||/電解/.test(s)?['CP',pm[0]>=0&&pm[1]>=0?pm:[0,1]]:['C',[0,1]];if(/スイッチ/.test(s))return['SW',[0,1]];if(/モータ/.test(s))return['M',[0,1]]}
  if(t.pins.length===3){const g=['G','D','S'].map(has),b=['B','C','E'].map(has);if(g.every(i=>i>=0))return[/Pチャネル|Pch|P-ch/i.test(s+t.note)?'QP':'QN',g];if(b.every(i=>i>=0)&&!/PNP|IGBT/i.test(s))return['NPN',b]}
  return['IC',null]}

/* ---------- 製作用回路図から作る ---------- */
export function fromSch(sch,TT,uid,o){
  const U=K.nets(sch),used=new Set(sch.wires.flatMap(w=>[w.a,w.b]).filter(e=>e?.p).map(e=>e.p+':'+e.i).concat(sch.tags.filter(g=>g.name).map(g=>g.p+':'+g.i)));
  const src=sch.parts.map(p=>{const t=TT(p),pins=K.pinsOf(t,p),b=K.boxOf(t,p),[s,map]=symOf(t);return{p,t,pins,s,map,c:[(b[0]+b[2])/2,(b[1]+b[3])/2]}});
  const at={};                                                         /* もとの足 → 新しい [部品, 足] */
  const make=(q,z)=>{const{p,t,pins,s,map,c}=q,X=Math.round(c[0]*z),Y=Math.round(c[1]*z),base={k:p.k,t:s,x:X,y:Y,r:0,ref:refText(p.ref),val:valText(t)};
    if(s==='T'){const h=Math.abs(pins.at(-1).x-pins[0].x)>=Math.abs(pins.at(-1).y-pins[0].y);return pins.map((f,i)=>i).filter(i=>used.has(p.k+':'+i)).map((i,j,a)=>{const f=pins[i],d=(j-(a.length-1)/2)*5;return{k:`${p.k}~${i}`,t:'T',x:Math.round(X+(h?d:0)),y:Math.round(Y+(h?0:d)),r:0,ref:'',val:'',o:[p.k+':'+i]}})}
    if(s==='IC'){const mid=c[0],a=pins.map((f,i)=>({f,i})).filter(({f,i})=>used.has(p.k+':'+i)||!t.out&&!/未使用|^N\.?C\.?$/i.test(f.name)&&!sch.tags.some(g=>g.p===p.k&&g.i===i&&g.nc)),side=({f})=>f.x<mid-.01?'l':f.x>mid+.01?'r':f.y<c[1]?'l':'r';
      const L=a.slice().sort((u,v)=>u.f.y-v.f.y||u.f.x-v.f.x),ic=L.map(q=>({n:pinText(q.f.name,q.i),s:side(q)}));return[{...base,val:t.model&&!/[^\x20-\x7e]/.test(t.model)?`"${t.model}"`:'',ic,w:icWidth(ic,o),o:L.map(q=>p.k+':'+q.i)}]}
    return[{...base,...(SYMS[s].inside?{ref:'Load'}:SYMS[s].text?{ref:''}:{}),o:map.map(i=>p.k+':'+i)}]};
  const box=(p,g=0)=>{const b=bounds(p),v=[p.x+b[0],p.y+b[1],p.x+b[2],p.y+b[3]];for(const l of labels(p,o)){v[0]=Math.min(v[0],l.box[0]);v[1]=Math.min(v[1],l.box[1]);v[2]=Math.max(v[2],l.box[2]);v[3]=Math.max(v[3],l.box[3])}return[v[0]-g,v[1]-g,v[2]+g,v[3]+g]};
  /* 重ならない一番小さい倍率を探す */
  let z=.8,parts;for(;z<3.05;z+=.1){parts=src.flatMap(q=>make(q,z));const B=parts.map(p=>box(p,1));if(!B.some((a,i)=>B.some((b,j)=>j>i&&a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]&&parts[i].k.split('~')[0]!==parts[j].k.split('~')[0])))break}
  const index=()=>{for(const p of parts)(p.o||[]).forEach((v,i)=>{at[v]=[p.k,i]})};index();
  const byK=Object.fromEntries(parts.map(p=>[p.k,p])),ctr=Object.fromEntries(parts.flatMap(p=>(p.o||[]).map((v,i)=>[v,p])));
  /* 線の相手が近くなる向きにする。同じくらいなら、ドレインと＋を上に */
  for(const p of parts){if(['IC','T'].includes(p.t))continue;const own=src.find(q=>q.p.k===p.k),goal=(p.o||[]).map(v=>{const[k,i]=v.split(/:(?=\d+$)/),a=[];
      for(const w of sch.wires)for(const[e,f,q]of[[w.a,w.b,w.pts],[w.b,w.a,[...w.pts].reverse()]])if(e?.p===k&&e.i===+i){const c=f?.p&&ctr[f.p+':'+f.i];a.push(c?[c.x,c.y]:q.at(-1).map(v=>v*z))}
      const f=own.pins[+i];return{a,f:[p.x+(f.x-own.c[0])*z,p.y+(f.y-own.c[1])*z]}});
    let best=1e9,pick=[0,false];for(const m of SYMS[p.t].pins.length===3?[false,true]:[false])for(let r=0;r<4;r++){const s=shapeOf({...p,r}).pins.map(q=>turnXY({r,m},q[0],q[1]));let c=r*.02+(m?.01:0);
      s.forEach(([x,y],i)=>{const g=goal[i];if(!g)return;for(const t of g.a)c+=Math.hypot(p.x+x-t[0],p.y+y-t[1]);c+=.6*Math.hypot(p.x+x-g.f[0],p.y+y-g.f[1])});
      if(['QN','QP','NPN'].includes(p.t)&&r)c+=14;if(['E','PG','M','Z'].includes(p.t)&&r===2)c+=2;
      /* 製作用回路図で縦に置いた物は縦、横に置いた物は横にする */
      if(s.length===2){if(['CP','E','VS'].includes(p.t)&&s[0][1]>s[1][1])c+=8;const a=own.pins[own.map[0]],b=own.pins[own.map[1]];if((Math.abs(a.x-b.x)>=Math.abs(a.y-b.y))!==(s[0][1]===s[1][1]))c+=16}if(c<best){best=c;pick=[r,m]}}
    p.r=pick[0];if(pick[1])p.m=true}
  const end=(e)=>e?.w?{w:e.w}:e?.p&&at[e.p+':'+e.i]?{p:at[e.p+':'+e.i][0],i:at[e.p+':'+e.i][1]}:null;
  let fig={parts,wires:sch.wires.map(w=>({k:w.k,a:end(w.a),b:end(w.b),pts:K.tidy(w.pts.map(q=>[Math.round(q[0]*z),Math.round(q[1]*z)])),color:'黒'})),tags:[]};
  K.sync(fig,T);
  /* 札：GNDは接地の記号、ほかの名前は「名前でつなぐ端子」にして、足のすぐ外に置く */
  const busy=()=>fig.parts.map(p=>box(p,.4));
  for(const g of sch.tags){if(!g.name||!at[g.p+':'+g.i])continue;const[k,i]=at[g.p+':'+g.i],p=fig.parts.find(q=>q.k===k),f=T(p).feet(p)[i],gnd=/^(GND|0V|COM)$/i.test(g.name);
    const d=[f.x-p.x,f.y-p.y],h=p.t!=='T'&&Math.abs(d[0])>Math.abs(d[1]),u=h?[Math.sign(d[0]),0]:[0,Math.sign(d[1])||(gnd?1:-1)],B=busy();let n=null;
    for(let l=2;l<12&&!n;l++)for(const s of[1,2,3,5,0]){const c=cleanSym({k:uid(),t:gnd?'G':'N',x:f.x+u[0]*l+(h?0:0),y:f.y+u[1]*l+(h?(gnd?s:-s):0),ref:gnd?'':pinText(g.name,0)},uid),b=box(c,.2);if(!B.some(a=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1])){n=c;break}}
    n||=cleanSym({k:uid(),t:gnd?'G':'N',x:f.x+u[0]*3,y:f.y+u[1]*3,ref:gnd?'':pinText(g.name,0)},uid);
    fig.parts.push(n);fig.wires.push({k:uid(),a:{p:k,i},b:{p:n.k,i:0},pts:K.tidy([[f.x,f.y],h?[n.x,f.y]:[f.x,n.y],[n.x,n.y]]),color:'黒'})}
  return polish(fig,o)}

/* ---------- 見やすく整える ---------- */
const seg=v=>v.slice(1).map((q,i)=>[Math.min(v[i][0],q[0]),Math.min(v[i][1],q[1]),Math.max(v[i][0],q[0]),Math.max(v[i][1],q[1])]);
const len=v=>v.slice(1).reduce((l,q,i)=>l+Math.abs(q[0]-v[i][0])+Math.abs(q[1]-v[i][1]),0);
/* 線1本の見にくさ：曲がりの数、長さ、記号や文字の上を通る、ほかの線と重なる、交わる */
function ugly(v,k,ends,B,W,net){let c=(v.length-2)*2+len(v)*.03;
  for(const[a,b,x,y]of seg(v)){
    for(const q of B){const m=q.text?.1:ends.includes(q.k)?-.05:.9;if(x>q.b[0]-m&&a<q.b[2]+m&&y>q.b[1]-m&&b<q.b[3]+m)c+=q.text?4:ends.includes(q.k)?5:14}
    for(const w of W){if(w.k===k)continue;for(const[p,q,r,s]of w.s){if(x<p||a>r||y<q||b>s)continue;const over=a===x&&p===r&&a===p?Math.min(y,s)-Math.max(b,q):b===y&&q===s&&b===q?Math.min(x,r)-Math.max(a,p):-1;
      if(over>0)c+=w.n===net?1.5:60;else if(over===0)c+=w.n===net?0:60;else if(w.n!==net)c+=((a===x?p===a||r===a:q===b||s===b)||(a===x?b===q||y===q:a===p||x===p))?12:.8}}}
  return c}
function field(fig,o){const U=figNets(fig),B=[];for(const p of fig.parts){const a=T(p).area(p);B.push({k:p.k,b:a});for(const l of labels(p,o))B.push({k:p.k,b:l.box,text:true})}
  const n=w=>U.of('w:'+w.k);return{B,W:fig.wires.map(w=>({k:w.k,s:seg(w.pts),n:n(w)})),n}}
const ends=w=>[w.a?.p,w.b?.p].filter(Boolean);
/* 途中に何も付いていない線を、曲がりの少ない形に引き直す */
export function route(fig,o,only){const held=new Set(fig.wires.flatMap(w=>[w.a?.w,w.b?.w])),{B,W,n}=field(fig,o);
  fig.wires.forEach((w,i)=>{if(held.has(w.k)||!w.a?.p||!w.b?.p||only&&!ends(w).includes(only))return;const A=w.pts[0],Z=w.pts.at(-1),X=new Set([A[0],Z[0]]),Y=new Set([A[1],Z[1]]),mx=Math.round((A[0]+Z[0])/2),my=Math.round((A[1]+Z[1])/2);
    for(const v of[mx,A[0]-2,A[0]+2,Z[0]-2,Z[0]+2])X.add(v);for(const v of[my,A[1]-2,A[1]+2,Z[1]-2,Z[1]+2])Y.add(v);for(const q of B)if(!q.text){X.add(Math.floor(q.b[0])-2);X.add(Math.ceil(q.b[2])+2);Y.add(Math.floor(q.b[1])-2);Y.add(Math.ceil(q.b[3])+2)}
    const c=[w.pts,...[...X].map(x=>[A,[x,A[1]],[x,Z[1]],Z]),...[...Y].map(y=>[A,[A[0],y],[Z[0],y],Z])];for(const x of[A[0]-2,A[0]+2,mx])for(const y of Y)c.push([A,[x,A[1]],[x,y],[Z[0],y],Z],[Z,[Z[0]-2,Z[1]],[Z[0]-2,y],[A[0],y],A].reverse(),[Z,[Z[0]+2,Z[1]],[Z[0]+2,y],[A[0],y],A].reverse());
    let best=w.pts,m=1e9;for(const v of c){const t=K.tidy(v),u=ugly(t,w.k,ends(w),B,W,n(w));if(u<m-.001){m=u;best=t}}w.pts=best;W[i].s=seg(best)});return fig}
/* 部品を少しずつ動かして、段違いの線をまっすぐにする */
function nudge(fig,o){
  const boxes=p=>[{k:p.k,b:T(p).area(p)},...labels(p,o).map(l=>({k:p.k,b:l.box,text:true}))],near=(a,b)=>a[0]<b[2]+.6&&a[2]>b[0]-.6&&a[1]<b[3]+.6&&a[3]>b[1]-.6;
  for(const{k,t}of fig.parts){
    /* k を動かすと形が変わる線だけを調べる */
    const mine=new Set(fig.wires.filter(w=>ends(w).includes(k)).map(w=>w.k));for(let go=true;go;){go=false;for(const w of fig.wires)if(!mine.has(w.k)&&(mine.has(w.a?.w)||mine.has(w.b?.w))){mine.add(w.k);go=true}}
    const{B,W,n}=field(fig,o),rest=B.filter(b=>b.k!==k),still=W.filter(w=>!mine.has(w.k)),fixed=fig.wires.filter(w=>!mine.has(w.k)&&!ends(w).includes(k)).flatMap(w=>seg(w.pts)),net=Object.fromEntries(fig.wires.map(w=>[w.k,n(w)]));
    const cost=f=>{const own=boxes(f.parts.find(p=>p.k===k)),all=[...rest,...own],mv=f.wires.filter(w=>mine.has(w.k)),L=[...still,...mv.map(w=>({k:w.k,s:seg(w.pts),n:net[w.k]}))];let c=0;
      for(const q of own){for(const b of rest)if(near(q.b,b.b))c+=60;const m=q.text?.1:.9;for(const[a,b,x,y]of fixed)if(x>q.b[0]-m&&a<q.b[2]+m&&y>q.b[1]-m&&b<q.b[3]+m)c+=q.text?4:14}
      for(const w of mv)c+=ugly(w.pts,w.k,ends(w),all,L,net[w.k]);return c};
    let c=cost(fig),best=null;const R=t==='IC'?2:4;for(let x=-R;x<=R;x++)for(let y=-R;y<=R;y++){if(!x&&!y||x&&y&&Math.abs(x)+Math.abs(y)>3)continue;const f=K.shiftPart(fig,k,x,y,T),d=cost(f)+(Math.abs(x)+Math.abs(y))*.05;if(d<c-.2){c=d;best=f}}
    if(best)fig=best}
  return fig}
/* 何もない列と行を詰める。線の角は2目以上離しておく */
function pack(fig,o){for(const a of[0,1]){const use=[];for(const p of fig.parts){const b=T(p).area(p);use.push([b[a]-1,b[a+2]+1]);for(const l of labels(p,o))use.push([l.box[a]-.8,l.box[a+2]+.8])}
    const at=[...new Set(fig.wires.flatMap(w=>w.pts.map(q=>q[a])).concat(fig.parts.map(p=>a?p.y:p.x),use.flatMap(u=>[Math.floor(u[0]),Math.ceil(u[1])])))].sort((x,y)=>x-y),to=new Map();let v=0;
    at.forEach((x,i)=>{if(i){const g=x-at[i-1],free=!use.some(u=>u[0]<x-.01&&u[1]>at[i-1]+.01);v+=free?Math.min(g,1):g}to.set(x,v)});
    for(const p of fig.parts)a?p.y=to.get(p.y):p.x=to.get(p.x);for(const w of fig.wires)for(const q of w.pts)q[a]=to.get(q[a])}
  for(const w of fig.wires)w.pts=K.tidy(w.pts);return K.sync(fig,T)}
/* 線や記号に重なる名前を、近くの空いた所へずらす */
function tags(fig,o){const L=fig.wires.flatMap(w=>seg(w.pts)),hit=(a,b,m)=>a[0]<b[2]+m&&a[2]>b[0]-m&&a[1]<b[3]+m&&a[3]>b[1]-m;
  const A=fig.parts.map(p=>({k:p.k,b:T(p).area(p)}));
  for(const p of fig.parts){const l=labels(p,o);if(!l.length)continue;const O=[...A,...fig.parts.filter(q=>q!==p).flatMap(q=>labels(q,o).map(l=>({k:q.k,b:l.box})))];let best=null,m=1e9;
    for(let y=-6;y<=6;y++)for(let x=-3;x<=6;x++){let c=(Math.abs(x)+Math.abs(y))*.3;for(const q of l){const b=[q.box[0]+x/2,q.box[1]+y/2,q.box[2]+x/2,q.box[3]+y/2];for(const s of L)if(hit(s,b,.1))c+=10;for(const q of O)if(hit(q.b,b,.1)&&!(q.k===p.k&&(p.t==='Z'||p.t==='IC')))c+=10}if(c<m){m=c;best=[x/2,y/2]}}
    if(best[0]||best[1])p.l=[0,1].map(i=>[(p.l?.[i]?.[0]||0)+best[0],(p.l?.[i]?.[1]||0)+best[1]])}
  return fig}
export function polish(fig,o){fig=route(fig,o);for(let i=0;i<3;i++){fig=pack(structuredClone(fig),o);fig=route(nudge(fig,o),o)}return tags(pack(structuredClone(fig),o),o)}

/* ---------- つながり ---------- */
export function figNets(fig){const u=K.union(),P=new Map(fig.parts.map(p=>[p.k,p]));
  for(const w of fig.wires)for(const q of[w.a,w.b])if(q)u.join('w:'+w.k,q.w?'w:'+q.w:q.p+':'+q.i);
  for(const p of P.values()){const t=SYMS[p.t];if(t.net)u.join('n:'+t.net,p.k+':0');if(t.named&&p.ref)u.join('n:'+p.ref.replace(/["{}\s]/g,''),p.k+':0')}
  const r=(p,i)=>u.find(p+':'+i);r.of=u.find;return r}
/* 製作用回路図と見比べる：つなぎ忘れ、余分なつながり、図にない部品 */
export function compare(fig,sch,TT){
  const F=figNets(fig),S=K.nets(sch),name={},out=[],pins=[],have=new Set();
  for(const p of sch.parts)K.pinsOf(TT(p),p).forEach((f,i)=>{name[p.k+':'+i]=`${p.ref}の${f.name&&f.name.length<8?f.name:f.no+'番'}`});
  for(const p of fig.parts)(p.o||[]).forEach((v,i)=>{if(!name[v])return;const[k,j]=v.split(/:(?=\d+$)/);have.add(k);pins.push({v,at:{p:p.k,i},f:F(p.k,i),s:S(k,+j)})});
  const by=(a,b)=>{const m=new Map();for(const q of pins){const g=m.get(q[a])||new Map();if(!g.has(q[b]))g.set(q[b],[]);g.get(q[b]).push(q);m.set(q[a],g)}return[...m.values()].filter(g=>g.size>1).map(g=>[...g.values()].map(l=>l[0]))};
  for(const g of by('s','f'))out.push({kind:'miss',text:`図でつながっていません：${g.map(q=>name[q.v]).join('、')}`,pins:g.map(q=>q.at)});
  for(const g of by('f','s'))out.push({kind:'extra',text:`図で余分につながっています：${g.map(q=>name[q.v]).join('、')}`,pins:g.map(q=>q.at)});
  const wired=new Set(sch.wires.flatMap(w=>[w.a?.p,w.b?.p]).concat(sch.tags.filter(g=>g.name).map(g=>g.p))),gone=sch.parts.filter(p=>!have.has(p.k)&&wired.has(p.k));
  if(gone.length)out.push({kind:'gone',text:`図にない部品：${gone.map(p=>p.ref).join('、')}`,pins:[]});
  /* つながっていないのに、重なってつながって見える所 */
  const n=fig.wires.map(w=>F.of('w:'+w.k)),G=fig.wires.map(w=>seg(w.pts)),feet=fig.parts.flatMap(p=>T(p).feet(p).map((f,i)=>({f,n:F(p.k,i)})));let look=null;
  for(let i=0;i<G.length&&!look;i++){for(let j=0;j<G.length&&!look;j++)if(n[i]!==n[j])for(const[a,b,x,y]of G[i])for(const[c,d,e,f]of G[j]){const v=a===x&&c===e&&a===c?[a,Math.max(b,d),Math.min(y,f)]:null,h=b===y&&d===f&&b===d?[b,Math.max(a,c),Math.min(x,e)]:null;if(v&&v[2]>=v[1]&&(b!==y||d!==f))look=[v[0],(v[1]+v[2])/2];if(h&&h[2]>=h[1]&&(a!==x||c!==e))look=[(h[1]+h[2])/2,h[0]]}
    for(const q of feet)if(!look&&q.n!==n[i]&&K.over(fig.wires[i].pts,[q.f.x,q.f.y]))look=[q.f.x,q.f.y]}
  if(look)out.push({kind:'look',text:'別の線や足と重なり、つながって見える所があります',pins:[],at:look});
  for(const{q}of K.loose(fig))out.push({kind:'end',text:'どこにもつながっていない線の端があります',pins:[],at:q});
  return out}
