/* 手書きの用紙：ペン、消しゴム、直線補正、取り消し。
   線は [x, y, 太さ] の点の並び。画面の部品には触らず、変化は onChange と onFinger で知らせる。 */
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function createInk({canvas,paper,onChange,onFinger}){
let ink=[],ptool='pen',pw=2.6,fix='hold',finger=true,stroke=null,penSeen=false,W=0,H=0;const pastInk=[],futureInk=[];
const cv=canvas,c=cv.getContext('2d');
function sizeInk(){const w=paper.clientWidth,h=paper.clientHeight;if(!w||(w===W&&h===H))return;W=w;H=h;const d=Math.min(devicePixelRatio||1,2);cv.width=w*d;cv.height=h*d;c.setTransform(d,0,0,d,0,0);redraw()}
function piece(s,i){const a=s[i-1],b=s[i],z=s[i-2]||a;c.lineWidth=b[2];c.beginPath();c.moveTo((z[0]+a[0])/2,(z[1]+a[1])/2);c.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);c.stroke()}
function tail(s){const n=s.length,a=s[n-2]||s[0],b=s[n-1];c.lineWidth=b[2];c.beginPath();c.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);c.lineTo(b[0]+.01,b[1]);c.stroke()}
function style(){c.strokeStyle='#14202b';c.lineCap=c.lineJoin='round'}
function redraw(){c.clearRect(0,0,W,H);style();for(const s of ink){for(let i=1;i<s.length;i++)piece(s,i);tail(s)}}
function pt(e,r){const p=e.pointerType==='pen'&&e.pressure>0?.45+e.pressure*1.3:1,w=pw*p,l=stroke?.at(-1);return[e.clientX-r.left,e.clientY-r.top,l?l[2]*.6+w*.4:w]}
function near(s,x,y,R){for(let i=0;i<s.length;i++){const a=s[Math.max(0,i-1)],b=s[i],dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1);if(Math.hypot(a[0]+t*dx-x,a[1]+t*dy-y)<R)return true}return false}
function wipe(e,r){const x=e.clientX-r.left,y=e.clientY-r.top,n=ink.filter(s=>!near(s,x,y,12));if(n.length!==ink.length){ink=n;redraw()}}
/* 直線補正：角のある線を見つけ、ほぼ水平、垂直な辺をそろえる。曲線なら null */
const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]), ang=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]), bend=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function axis(a,b,deg){const t=Math.tan(deg*Math.PI/180),x=Math.abs(b[0]-a[0]),y=Math.abs(b[1]-a[1]);return y<=x*t?'h':x<=y*t?'v':''}
function straighten(s){
  const n=s.length;if(n<3)return null;
  const run=[0];for(let i=1;i<n;i++)run.push(run[i-1]+D(s[i],s[i-1]));const L=run[n-1];if(L<24)return null;
  const xs=s.map(p=>p[0]),ys=s.map(p=>p[1]),size=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)),eps=Math.max(5,size*.045);
  /* 閉じた図形が外枠をほぼ埋めていれば長方形（丸なら約0.79） */
  if(D(s[0],s[n-1])<Math.max(14,L*.1)){const at=(l,f)=>[...l].sort((a,b)=>a-b)[Math.round((n-1)*f)],x0=at(xs,.06),x1=at(xs,.94),y0=at(ys,.06),y1=at(ys,.94);let A=0;for(let i=0;i<n;i++){const p=s[i],q=s[(i+1)%n];A+=p[0]*q[1]-q[0]*p[1]}
    const f=Math.abs(A/2)/((x1-x0)*(y1-y0)||1);if(f>.88&&Math.min(x1-x0,y1-y0)>8){const g=(1-Math.sqrt(Math.min(1,f)))/2,w=s.reduce((a,p)=>a+p[2],0)/n,a=x0+g*(x1-x0),b=x1-g*(x1-x0),c=y0+g*(y1-y0),d=y1-g*(y1-y0),v=[[a,c,w],[b,c,w],[b,d,w],[a,d,w],[a,c,w]];v.closed=true;return v}}
  let k=[0,n-1];const cut=(i,j)=>{let m=0,at=-1;const a=s[i],b=s[j],l=D(a,b);for(let q=i+1;q<j;q++){const d=l<1?D(s[q],a):Math.abs((b[0]-a[0])*(a[1]-s[q][1])-(a[0]-s[q][0])*(b[1]-a[1]))/l;if(d>m){m=d;at=q}}if(m>eps){k.push(at);cut(i,at);cut(at,j)}};
  cut(0,n-1);k.sort((a,b)=>a-b);
  const hook=Math.max(8,L*.06);while(k.length>2&&run[k[1]]-run[k[0]]<hook)k.shift();while(k.length>2&&run[k.at(-1)]-run[k.at(-2)]<hook)k.pop();
  if(k.length>14)return null;
  /* 辺のふくらみから、辺自体がどれだけ曲がっているかを出す。角の曲がりと同じくらいなら曲線とみなす */
  const near1=l=>{let i=0;while(i<n-1&&run[i]<l)i++;return i};
  const bow=(I,J)=>{const d=run[J]-run[I];let i=near1(run[I]+d*.22),j=near1(run[J]-d*.22);if(j-i<2){i=I;j=J}
    const a=s[i],b=s[j],l=D(a,b)||1;let t=0;for(let q=i+1;q<=j;q++){const x=(s[q][0]+s[q-1][0])/2,y=(s[q][1]+s[q-1][1])/2;t+=(run[q]-run[q-1])*((b[0]-a[0])*(a[1]-y)-(a[0]-x)*(b[1]-a[1]))/l}
    return Math.abs(12*t/(run[j]-run[i])/l)*d/(run[j]-run[i])};
  for(let i=1;i<k.length-1;){const t=bend(ang(s[k[i-1]],s[k[i]]),ang(s[k[i]],s[k[i+1]]));
    if(t<.35){k.splice(i,1);continue}if((bow(k[i-1],k[i])+bow(k[i],k[i+1]))/2>t*.4)return null;i++}
  if(k.slice(1).some((b,i)=>bow(k[i],b)>.8))return null;
  const w=s.reduce((a,p)=>a+p[2],0)/n,v=k.map(i=>[s[i][0],s[i][1],w]),m=v.length,ax=v.slice(1).map((b,i)=>axis(v[i],b,10));
  const closed=m>3&&D(v[0],v[m-1])<Math.max(14,L*.08);
  if(closed&&m===5&&ax[0]&&ax[0]===ax[2]&&ax[1]===ax[3]&&ax[0]!==ax[1]){const[a,,c]=v;v[1]=ax[0]==='h'?[c[0],a[1],w]:[a[0],c[1],w];v[3]=ax[0]==='h'?[a[0],c[1],w]:[c[0],a[1],w];v[4]=[...a]}
  else{for(let i=1;i<m;i++){if(ax[i-1]==='h')v[i][1]=v[i-1][1];if(ax[i-1]==='v')v[i][0]=v[i-1][0]}if(closed)v[m-1]=[...v[0]]}
  v.closed=closed;return v}
const solid=v=>v.flatMap((p,i)=>i&&i<v.length-1?[p,p]:[p]);
const under=document.createElement('canvas');
function show(s){c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);c.drawImage(under,0,0);c.restore();style();for(let i=1;i<s.length;i++)piece(s,i);tail(s)}
let still=0,rest=null;
function wait(e){clearTimeout(still);rest=[e.clientX,e.clientY];still=setTimeout(()=>{
  if(!pen||pen.erase||pen.line||!stroke)return;const v=straighten(stroke);if(!v)return;
  pen.raw=stroke;pen.line=v;redraw();under.width=cv.width;under.height=cv.height;under.getContext('2d').drawImage(cv,0,0);stroke=solid(v);show(stroke)},450)}
let pen=null;
cv.addEventListener('pointerdown',e=>{
  if(e.button>0&&e.button!==5)return;
  if(e.pointerType==='pen'&&!penSeen){penSeen=true;setFinger(false)}
  if(e.pointerType==='touch'&&!finger)return;
  if(pen){if(e.pointerType!=='pen'||pen.type==='pen')return;clearTimeout(still);ink=pen.before;stroke=null;redraw()}
  try{cv.setPointerCapture(e.pointerId)}catch{}
  const r=cv.getBoundingClientRect();pen={id:e.pointerId,type:e.pointerType,r,before:ink,erase:ptool==='erase'||e.button===5};
  if(pen.erase)wipe(e,r);else{stroke=null;stroke=[pt(e,r)];style();tail(stroke);if(fix==='hold')wait(e)}
});
cv.addEventListener('pointermove',e=>{
  if(!pen||pen.id!==e.pointerId)return;
  if(pen.line){const v=pen.line;if(v.closed||(!pen.adj&&Math.hypot(e.clientX-rest[0],e.clientY-rest[1])<8))return;pen.adj=true;
    const a=v.at(-2),b=[e.clientX-pen.r.left,e.clientY-pen.r.top,a[2]],x=axis(a,b,5);if(x==='h')b[1]=a[1];if(x==='v')b[0]=a[0];v[v.length-1]=b;stroke=solid(v);show(stroke);return}
  if(!pen.erase&&fix==='hold'&&Math.hypot(e.clientX-rest[0],e.clientY-rest[1])>(e.pointerType==='pen'?4:7))wait(e);
  const all=e.getCoalescedEvents?.()||[];
  for(const q of all.length?all:[e]){
    if(pen.erase){wipe(q,pen.r);continue}
    const p=pt(q,pen.r),l=stroke.at(-1);if(Math.hypot(p[0]-l[0],p[1]-l[1])<.6)continue;stroke.push(p);piece(stroke,stroke.length-1)}
  if(!pen.erase)tail(stroke);
});
const lift=e=>{if(!pen||pen.id!==e.pointerId)return;clearTimeout(still);
  if(stroke&&fix==='auto'&&!pen.erase&&!pen.line){const v=straighten(stroke);if(v){pen.raw=stroke;pen.line=v;stroke=solid(v)}}
  if(e.type==='pointercancel'&&!pen.erase&&pen.type==='touch'){stroke=null;redraw()}
  if(stroke&&!pen.erase)ink=[...ink,stroke];
  if(ink!==pen.before){pastInk.push(pen.before);if(pen.raw&&stroke)pastInk.push([...pen.before,pen.raw]);futureInk.length=0;if(pen.raw)redraw()}
  stroke=null;pen=null;onChange()};
cv.addEventListener('pointerup',lift);cv.addEventListener('pointercancel',lift);
for(const t of['touchstart','touchmove'])cv.addEventListener(t,e=>e.preventDefault(),{passive:false});
function setFinger(v){finger=v;onFinger(v)}
const step=(from,to)=>{if(!from.length||pen)return;to.push(ink);ink=from.pop();redraw();onChange()};
return{
  size:sizeInk,
  get data(){return ink},
  load(a){clearTimeout(still);pen=null;stroke=null;pastInk.length=futureInk.length=0;ink=a;redraw()},
  set(k,v){if(k==='ptool')ptool=v;if(k==='width')pw=+v;if(k==='fix')fix=v},
  toggleFinger(){setFinger(!finger)},
  clear(){if(!ink.length)return;pastInk.push(ink);futureInk.length=0;ink=[];redraw();onChange()},
  undo(){step(pastInk,futureInk)},redo(){step(futureInk,pastInk)},
  get canUndo(){return pastInk.length>0},get canRedo(){return futureInk.length>0}};
}
