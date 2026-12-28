/* 手書きの線の計算。画面には触らない。
   線は [x, y, 太さ] の点の並び。最初の点だけ4つ目に色の番号（INKS）を持つ。なければ0の黒。
   まっすぐに直した線は、角の点を2つ重ねて持つ（solid）。verts はそれを手がかりに頂点を取り出す */
/* 10番以上は蛍光ペン。下の層に描くので、上の文字は隠れず、重ね塗りしても濃くならない */
export const INKS={0:['黒','#14202b'],1:['赤','#d3261b'],2:['青','#1c5fd4'],3:['緑','#168343'],4:['橙','#e27200'],
  10:['黄','#ffdd00'],11:['ピンク','#ff4f9a'],12:['水色','#1fbcff'],13:['黄緑','#74db00'],14:['橙','#ff9100']};
export const hi=k=>k>=10,kind=s=>INKS[s[0][3]]?s[0][3]:0,tag=(s,k)=>{s[0]=[...s[0].slice(0,3),k];return s};
export const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function onSeg(a,b,p){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.min(1,Math.max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return[a[0]+t*dx,a[1]+t*dy]}
export const solid=v=>v.flatMap((p,i)=>i&&i<v.length-1?[p,p]:[p]);
const TOUCH=4,plus=(p,d)=>[p[0]+d[0],p[1]+d[1],p[2]],same=(a,b)=>a[0]===b[0]&&a[1]===b[1],bare=p=>p.slice(0,3);
export function verts(s){
  if(s.length<2||s.length%2||s.length===2&&D(s[0],s[1])<6)return null;
  const v=[s[0]];for(let i=1;i<s.length-1;i+=2){if(!same(s[i],s[i+1]))return null;v.push(s[i])}v.push(s[s.length-1]);return v}
/* 点から線までの距離 */
export const away=(s,p)=>{let d=D(s[0],p);for(let i=1;i<s.length;i++)d=Math.min(d,D(onSeg(s[i-1],s[i],p),p));return d};
/* 触れた線。まっすぐな線なら何番目の辺か、曲線なら k=-1（全体）。蛍光ペンは後回し */
export function pickLine(ink,p){
  for(const mark of[false,true]){let r=null,d=16;
    ink.forEach((s,i)=>{if(hi(kind(s))!==mark)return;const v=mark?null:verts(s);
      if(v)for(let k=0;k<v.length-1;k++){const e=D(onSeg(v[k],v[k+1],p),p);if(e<d){d=e;r={i,k}}}
      else{const e=away(s,p)-(mark?s[0][2]/2:0);if(e<d){d=e;r={i,k:-1}}}});
    if(r)return r}
  return null}
/* 線の端 e（0が始点）を d だけ動かす。水平、垂直な線は向きを保って伸び縮みし、横にずれた分は折れ線で補う */
function pull(t,e,d){
  const v=verts(t),w=(v||t).map(bare);if(!e)w.reverse();
  const n=w.length,a=w[n-1],c=[a[0]+d[0],a[1],a[2]],z=plus(a,d);let o;
  if(v){const b=w[n-2];w.pop();
    if(Math.abs(a[1]-b[1])<.5)w.push(c,...(d[1]?[z]:[]));
    else if(Math.abs(a[0]-b[0])<.5)w.push([a[0],a[1]+d[1],a[2]],...(d[0]?[z]:[]));
    else w.push(z);
    o=w.filter((p,i)=>!i||!same(p,w[i-1]));if(o.length<2)o.push(plus(o[0],[.01,0]));if(!e)o.reverse();o=solid(o)}
  else{o=[...w,a,...(d[0]&&d[1]?[c,c]:[]),z];if(!e)o.reverse()}
  return tag(o,kind(t))}
/* ずらす準備：つながっている線を調べ、「d だけずらした用紙」を返す関数 at を作る */
export function slide(ink,{i,k}){
  const s=ink[i],v=k<0?null:verts(s),path=v?[v[k],v[k+1]]:s,mark=hi(kind(s)),on=(p,q)=>away(q,p)<TOUCH,ring=D(s[0],s[s.length-1])<1,ends=[],follow=[];
  /* 端がこの線に付いている線：一緒に動かす */
  if(!mark)ink.forEach((t,j)=>{if(j!==i&&!hi(kind(t)))for(const e of[0,1])if(on(t[e?t.length-1:0],path))follow.push([j,e])});
  /* この線の端が、途中に付いている相手 */
  if(!mark&&!ring)for(const e of[0,1]){const A=e?s[s.length-1]:s[0];if(v&&k!==(e?v.length-2:0))continue;
    ink.forEach((u,j)=>{if(j!==i&&!hi(kind(u))&&on(A,u)&&D(u[0],A)>=TOUCH&&D(u[u.length-1],A)>=TOUCH)ends.push([j,e,A])})}
  /* どこかにつながっている辺は、辺と直角の向きにだけ動かす */
  let way=null;if(v&&(v.length>2||follow.length||ends.length)){const a=v[k],b=v[k+1],l=D(a,b)||1;way=[-(b[1]-a[1])/l,(b[0]-a[0])/l].map(x=>Math.abs(x)<.01?0:Math.abs(x)>.9999?Math.sign(x):x)}
  return{at(d){
    if(way){const m=d[0]*way[0]+d[1]*way[1];d=[way[0]*m,way[1]*m]}
    if(Math.hypot(...d)<.5)return{ink,path};
    const out=[...ink],add=[null,null];
    for(const[j,e,A]of ends){const z=plus(A,d),u=out[j];if(away(u,z)<1.5)continue;const q=verts(u);let ok=false;
      /* 相手の線の先まで来たら、相手を伸ばす。それもできなければ、元の場所から折れ線でつなぐ */
      if(q)for(const f of[0,1]){const E=f?q[q.length-1]:q[0],F=f?q[q.length-2]:q[1],l=D(E,F)||1,off=p=>Math.abs((E[0]-F[0])*(p[1]-F[1])-(E[1]-F[1])*(p[0]-F[0]))/l;
        if(!ok&&off(z)<1.5&&off(A)<TOUCH&&D(z,F)>l&&D(z,E)<D(z,F)){const w=q.map(bare);w[f?w.length-1:0]=[z[0],z[1],E[2]];out[j]=tag(solid(w),kind(u));ok=true}}
      if(!ok)add[e]=A}
    let n;
    if(v){const w=v.map((p,m)=>m===k||m===k+1||ring&&(same(p,v[k])||same(p,v[k+1]))?plus(p,d):bare(p));if(add[0])w.unshift(bare(add[0]));if(add[1])w.push(bare(add[1]));n=solid(w)}
    else{n=s.map(p=>plus(p,d));for(const e of[0,1])if(add[e]){const A=bare(add[e]),z=plus(A,d),c=[z[0],A[1],A[2]],g=[A,...(d[0]&&d[1]?[c,c]:[]),z];if(e)n.push(...g.reverse());else n.unshift(...g)}}
    out[i]=tag(n,kind(s));
    for(const[j,e]of follow)out[j]=pull(out[j],e,d);
    return{ink:out,path:path.map(p=>plus(p,d))}}}}
