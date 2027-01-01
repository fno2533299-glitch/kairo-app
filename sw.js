/* オフライン用：アプリのファイルを端末に保存し、以後は保存したものから開く。
   アプリを更新したら V を上げる（app.js の VERSION も同じにする）。
   同じ github.io にある別のアプリは、更新のときに Cache を全部消すことがある。
   巻き込まれないように、Cache ではなく IndexedDB（kairo-files）に入れる。回路のデータ（kairo）とは別。 */
const V='6.4.0';
const FILES=['index.html','app.css','app.js','parts.js','wires.js','store.js','ink.js','slide.js','sch.js','sheet.js','mini.js','place.js','route.js','check.js','solder.js','ai.js','calc.js','paint.js','guide.js','glyphs.js','tex.js','syms.js','scene.js','figure.js','fig.js','sound.js','manifest.webmanifest','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png'];
const root=new URL('./',self.location).href;
const db=()=>new Promise((ok,ng)=>{const r=indexedDB.open('kairo-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error)});
async function run(mode,f){const d=await db();try{return await new Promise((ok,ng)=>{const t=d.transaction('f',mode),r=f(t.objectStore('f'));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>ng(t.error)})}finally{d.close()}}

self.addEventListener('install',e=>e.waitUntil((async()=>{
  const got=await Promise.all(FILES.map(async f=>{const r=await fetch(root+f,{cache:'reload'});if(!r.ok)throw new Error(f+' '+r.status);return[V+'|'+f,{type:r.headers.get('content-type')||'',body:await r.arrayBuffer()}]}));
  await run('readwrite',s=>{for(const[k,v]of got)s.put(v,k)});                      /* 全部そろってから入れる */
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await run('readwrite',s=>{const r=s.getAllKeys();r.onsuccess=()=>{for(const k of r.result)if(!String(k).startsWith(V+'|'))s.delete(k)}});
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(root))return;
  const f=new URL(e.request.url).href.slice(root.length).split(/[?#]/)[0]||'index.html';if(!FILES.includes(f))return;
  e.respondWith((async()=>{const v=await run('readonly',s=>s.get(V+'|'+f)).catch(()=>null);return v?new Response(v.body,{headers:{'content-type':v.type}}):fetch(e.request)})());
});
self.addEventListener('message',e=>{if(e.data==='version')e.ports[0]?.postMessage(V)});
