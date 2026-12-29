/* 保存：このブラウザの中（IndexedDB）に、回路ごとと部品箱を分けて置く。 */
import {cleanType} from './parts.js';
import {cleanWire} from './wires.js';
import {clean as cleanSch} from './sch.js';
import {cleanFig} from './figure.js';
let db=null;
const req=r=>new Promise((ok,ng)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error)});
export async function open(){
  try{
    const r=indexedDB.open('kairo',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');db=await req(r);
    navigator.storage?.persist?.().catch(()=>{});
    const s=db.transaction('kv').objectStore('kv'),[keys,vals]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]);
    return Object.fromEntries(keys.map((k,i)=>[k,vals[i]]));
  }catch{db=null;return null}
}
/* changes: {キー: 値}。値が null なら消す。1回の書き込みで全部そろうか、全部やめるか。 */
export function write(changes){
  if(!db)return Promise.reject(new Error('no db'));
  return new Promise((ok,ng)=>{const t=db.transaction('kv','readwrite'),s=t.objectStore('kv');
    for(const[k,v]of Object.entries(changes))v===null?s.delete(k):s.put(v,k);
    t.oncomplete=()=>ok();t.onerror=t.onabort=()=>ng(t.error)});
}
export const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

const int=(v,a,b,d)=>Number.isFinite(+v)?Math.min(b,Math.max(a,Math.round(+v))):d;
export const AKI={kind:'akizuki-b',cols:36,rows:27,both:true,cut:true};
export function cleanBoard(b){return{kind:b?.kind==='akizuki-b'?'akizuki-b':'free',cols:int(b?.cols,5,60,25),rows:int(b?.rows,5,40,15),both:!!b?.both,cut:!!b?.cut}}
export const hasHole=(b,x,y)=>{if(x<0||y<0||x>=b.cols||y>=b.rows)return false;return!b.cut||Math.min(x,b.cols-1-x)+Math.min(y,b.rows-1-y)>1};
export function cleanParts(a,lib){const seen=new Set();
  return(Array.isArray(a)?a:[]).filter(p=>p&&lib[p.t]).slice(0,500).map(p=>{let k=String(p.k||uid()).slice(0,40);if(seen.has(k))k=uid();seen.add(k);
    return{k,ref:String(p.ref??'').slice(0,8),t:p.t,x:int(p.x,0,60,0),y:int(p.y,0,60,0),r:int(p.r,0,3,0),...(lib[p.t].span?{s:int(p.s??lib[p.t].pins[1].x,lib[p.t].span.min,lib[p.t].span.max,4)}:{}),...(p.g?{g:String(p.g).slice(0,40)}:{})}})}
export function cleanWires(a,inside){return(Array.isArray(a)?a:[]).slice(0,2000).map(w=>cleanWire(w,uid,inside)).filter(Boolean)}
/* ブロックの名前。使われていない番号は捨てる */
export function cleanGroups(g,items){const o={};for(const i of items)if(i.g)o[i.g]=String(g?.[i.g]||'ブロック').slice(0,40);return o}
export function cleanBlock(b,lib){if(!b||typeof b!=='object')return null;const n=Array.isArray(b.parts)?b.parts.length:0,parts=cleanParts(b.parts,lib).map(({g,...p})=>p),wires=cleanWires(b.wires).map(({g,...w})=>w);
  return!parts.length||parts.length<n?null:{id:String(b.id||uid()).slice(0,60),name:String(b.name||'ブロック').slice(0,40),parts,wires}}
export function cleanDoc(d,lib){
  if(!d||typeof d!=='object')return null;const board=cleanBoard(d.board),parts=cleanParts(d.parts,lib),wires=cleanWires(d.wires,(x,y)=>hasHole(board,x,y));
  const done={};for(const[k,v]of Object.entries(d.done&&typeof d.done==='object'?d.done:{}).slice(0,3000))if(typeof v==='string')done[k.slice(0,40)]=v.slice(0,300);
  const u=d.under,under=u&&[u.k,u.x,u.y].every(Number.isFinite)&&u.k>0?{under:{on:!!u.on,k:u.k,x:u.x,y:u.y}}:{};
  return{...under,id:String(d.id||uid()).slice(0,60),name:String(d.name||'名前のない回路').slice(0,60),board,time:int(d.time,0,9e15,Date.now()),
    parts,wires,groups:cleanGroups(d.groups,[...parts,...wires]),sch:cleanSch(d.sch,lib,uid),fig:cleanFig(d.fig,uid),done,
    ink:(Array.isArray(d.ink)?d.ink:[]).filter(s=>Array.isArray(s)&&s.length&&s.every(q=>Array.isArray(q)&&q.length>2&&q.every(Number.isFinite)))};
}
/* 書き出すファイルの中身。使っている部品の形も一緒に入れる。 */
export function pack(docs,lib,blocks,all){const use=new Set(docs.flatMap(d=>[...d.parts,...d.sch.parts].map(p=>p.t)));
  return JSON.stringify({app:'kairo',version:4,circuits:docs.map(d=>({...d,ink:d.ink.map(s=>s.map(q=>q.map(v=>Math.round(v*10)/10)))})),parts:Object.values(lib).filter(t=>all||use.has(t.id)),blocks:all?Object.values(blocks):[]})}
/* 読み込み。同じ物は飛ばし、同じ番号で中身が違う物は別の物として足す。 */
export function unpack(text,docs,lib,blocks){
  const f=JSON.parse(text);if(f?.app!=='kairo'||!Array.isArray(f.circuits))throw new Error('format');
  const L={...lib},map={},types=[],out=[],blk=[];let same=0;
  const re=a=>(Array.isArray(a)?a:[]).map(p=>({...p,t:map[p?.t]??p?.t}));
  for(const raw of Array.isArray(f.parts)?f.parts:[]){const t=cleanType(raw);if(!t||!t.id)continue;const old=t.id;
    if(L[old]&&!L[old].own&&!t.own){map[old]=old;continue}                 /* 用意した部品どうしは、版が違っても同じ物 */
    if(L[old]&&JSON.stringify({...cleanType(L[old]),own:0})!==JSON.stringify({...t,own:0})){t.id='u-'+uid();t.name=(t.name+'（読み込み）').slice(0,60);t.own=true}
    else if(L[old]){map[old]=old;continue}
    map[old]=t.id;L[t.id]=t;types.push(t)}
  for(const raw of f.circuits){const d=cleanDoc({...raw,parts:re(raw?.parts),sch:{...raw?.sch,parts:re(raw?.sch?.parts)}},L);if(!d)continue;
    const o=docs[d.id];if(o){if(JSON.stringify([o.name,o.board,o.parts,o.wires,o.groups,o.sch,cleanFig(o.fig,uid),o.ink.length])===JSON.stringify([d.name,d.board,d.parts,d.wires,d.groups,d.sch,d.fig,d.ink.length])){same++;continue}d.id=uid();d.name=(d.name+'（読み込み）').slice(0,60)}
    out.push(d)}
  for(const raw of Array.isArray(f.blocks)?f.blocks:[]){const b=cleanBlock({...raw,parts:re(raw?.parts)},L);if(!b)continue;const o=blocks[b.id],z=v=>JSON.stringify([v.name,v.parts.map(({k,...p})=>p),v.wires.map(({k,...w})=>w)]);if(o){if(z(o)===z(b))continue;b.id=uid()}blk.push(b)}
  return{types,docs:out,blocks:blk,same};
}
