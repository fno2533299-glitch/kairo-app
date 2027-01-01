/* 部品の種類：形の計算、絵、最初から入っている部品。
   座標は「穴1つ分 = 1」、本体の大きさは mm。足の位置は部品を上から見た向き。 */
export const PITCH=2.54,U=10;
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const COLORS={黒:['#23272c','#fff'],青:['#8cc4de','#10303f'],緑:['#3f9a5a','#fff'],銅:['#c07a45','#2b1405'],灰:['#aeb6bd','#14202b'],黄:['#e3c04a','#2b2205'],紺:['#2c3f73','#fff']};
export const MARKS={none:'なし',notch:'切り欠き（1番ピン側）',band:'帯（2番の足の側）',minus:'−の帯（2番の足の側）',front:'印字面が手前',entry:'電線の入口が手前'};

export const dip=(n,gap=3)=>{const h=n/2,o=[];for(let i=0;i<h;i++)o.push([0,i]);for(let i=h-1;i>=0;i--)o.push([gap,i]);return o};
export const row=(n,gap=1)=>Array.from({length:n},(_,i)=>[i*gap,0]);
const mk=(pos,names)=>pos.map(([x,y],i)=>({x,y,n:names?.[i]??''}));
const res=(id,v)=>({id,name:'抵抗 '+v,model:'1/4 W カーボン',pre:'R',color:'青',show:'no',mark:'none',tpl:{k:'axial',n:2,gap:4},pins:mk(row(2,4)),span:{min:3,max:12},body:{shape:'rect',w:6.3,h:2.3,dx:0,dy:0},note:'本体の大きさは目安です。'});
export const PRESETS=[
 {id:'p-tlp250h',name:'ゲートドライバ',model:'TLP250H',pre:'U',color:'黒',show:'no',mark:'notch',tpl:{k:'dip',n:8,gap:3},pins:mk(dip(8),['未使用','アノード','カソード','未使用','GND','出力 VO','未使用','VCC']),body:{shape:'rect',w:6.4,h:9.7,dx:0,dy:0},note:'足の名前はデータシートで確認しました。本体の大きさは目安です。ICソケットは本体より少し大きいので、周りを空けてください。',bypass:[{a:8,b:5,v:'0.1 µF',mm:10}]},
 {id:'p-tk5r3a06pl',name:'MOSFET',model:'TK5R3A06PL',pre:'Q',color:'黒',show:'name',mark:'front',tpl:{k:'sip',n:3,gap:1},pins:mk(row(3),['G','D','S']),body:{shape:'rect',w:10,h:4.5,dx:0,dy:0},note:'足の並びはデータシート、本体の大きさはメーカーの製品ページで確認しました。足に対する本体の前後位置は目安です。'},
 {id:'p-coil331',name:'コイル 330 µH',model:'TCV-331M-9A-8026',pre:'L',color:'銅',show:'no',mark:'none',tpl:{k:'sip',n:2,gap:4},pins:mk(row(2,4)),body:{shape:'rect',w:12,h:25,dx:0,dy:0},note:'大きさはデータシートの最大値です。足の間隔は参考値の10 mmで、穴4つ分（10.16 mm）に入れます。'},
 {id:'p-ecap470',name:'電解コンデンサ 470 µF 35 V',model:'35ZLH470MEFC10X16',pre:'C',color:'紺',show:'name',mark:'minus',tpl:{k:'sip',n:2,gap:2},pins:mk(row(2,2),['＋','−']),body:{shape:'round',w:10,h:10,dx:0,dy:0},note:'直径と足の間隔（5 mm）は商品ページで確認しました。帯のある側が−です。'},
 {id:'p-c475',name:'セラミックコンデンサ 4.7 µF 50 V',model:'RDEC71H475K2K1H03B',pre:'C',color:'黄',show:'no',mark:'none',tpl:{k:'sip',n:2,gap:2},pins:mk(row(2,2)),body:{shape:'rect',w:5.5,h:3.15,dx:0,dy:0},note:'大きさと足の間隔（5 mm）は商品ページで確認しました。'},
 {id:'p-c104',name:'セラミックコンデンサ 0.1 µF 50 V',model:'RDER71H104K0P1H03B',pre:'C',color:'黄',show:'no',mark:'none',tpl:{k:'sip',n:2,gap:1},pins:mk(row(2,1)),body:{shape:'rect',w:5,h:2.5,dx:0,dy:0},note:'大きさと足の間隔（2.5 mm）は商品ページで確認しました。'},
 {id:'p-11eqs04',name:'ショットキーダイオード',model:'11EQS04',pre:'D',color:'黒',show:'name',mark:'band',tpl:{k:'axial',n:2,gap:3},pins:mk(row(2,3),['A','K']),span:{min:2,max:12},body:{shape:'rect',w:3,h:2.7,dx:0,dy:0},note:'帯のある側がK（カソード）です。本体の大きさは販売店の情報による目安です。'},
 res('p-r10','10 Ω'),res('p-r150','150 Ω'),res('p-r1k5','1.5 kΩ'),res('p-r10k','10 kΩ'),
 {id:'p-tb2',name:'端子台 2ピン',model:'WJEK254-2.54-02P-140-00A',pre:'TB',color:'緑',show:'no',mark:'entry',tpl:{k:'sip',n:2,gap:1},pins:mk(row(2)),body:{shape:'rect',w:5.54,h:6.2,dx:0,dy:0},note:'大きさは商品ページで確認しました。足に対する本体の前後位置は目安です。'},
 {id:'p-ph4',name:'ピンヘッダ 4ピン',model:'PH-1x40SGを4本分に折る',pre:'CN',color:'黒',show:'no',mark:'none',tpl:{k:'sip',n:4,gap:1},pins:mk(row(4)),body:{shape:'rect',w:10.16,h:2.5,dx:0,dy:0},note:'大きさは、同じ種類の2ピンの商品ページから計算しました。'},
 /* 基板の外の部品：製作用回路図だけに置く */
 {id:'x-psu',name:'電源',model:'基板の外の部品',pre:'V',color:'灰',show:'name',mark:'none',tpl:{k:'sip',n:2,gap:3},pins:mk(row(2,3),['＋','−']),body:{shape:'rect',w:15,h:9,dx:0,dy:-2},out:true,note:''},
 {id:'x-motor',name:'モータ',model:'基板の外の部品',pre:'M',color:'灰',show:'no',mark:'none',tpl:{k:'sip',n:2,gap:3},pins:mk(row(2,3)),body:{shape:'round',w:15,h:15,dx:0,dy:-3},out:true,note:''},
 {id:'x-load',name:'負荷',model:'基板の外の部品',pre:'Z',color:'灰',show:'no',mark:'none',tpl:{k:'sip',n:2,gap:3},pins:mk(row(2,3)),body:{shape:'rect',w:15,h:7,dx:0,dy:0},out:true,note:''},
 {id:'x-sig',name:'信号発生器',model:'基板の外の部品',pre:'SG',color:'灰',show:'no',mark:'none',tpl:{k:'sip',n:2,gap:3},pins:mk(row(2,3),['信号','GND']),body:{shape:'rect',w:15,h:9,dx:0,dy:-2},out:true,note:''},
 /* 制御基板：信号は何本でも、GNDは1つを共通で使う */
 {id:'x-fpga',name:'FPGA',model:'DE0-Nano',pre:'FPGA',color:'青',show:'no',mark:'none',tpl:{k:'sip',n:6,gap:2},pins:mk(row(6,2),['信号1','信号2','信号3','信号4','3.3 V','GND']),body:{shape:'rect',w:32,h:16,dx:0,dy:-5},out:true,note:'基板の外の部品です。GNDは全部の信号で共通です。足の名前は、使うピンの名前に直せます。'},
 {id:'x-mcu',name:'マイコン',model:'基板の外の部品',pre:'MCU',color:'緑',show:'no',mark:'none',tpl:{k:'sip',n:7,gap:2},pins:mk(row(7,2),['信号1','信号2','信号3','信号4','3.3 V','5 V','GND']),body:{shape:'rect',w:37,h:16,dx:0,dy:-5},out:true,note:'基板の外の部品です。GNDは全部の信号で共通です。足の名前は、使うピンの名前に直せます。'}];

/* 最初から入っているブロック。0.1 µFはTLP250HのVCC（8番）とGND（5番）のすぐ横に置く */
export const BLOCKS=[{id:'b-tlp250h-c',name:'TLP250H と 0.1 µF',
  parts:[{ref:'U1',t:'p-tlp250h',x:0,y:0,r:0},{ref:'C1',t:'p-c104',x:5,y:1,r:1}],
  wires:[{kind:'bare',pts:[[3,0],[5,0],[5,1]]},{kind:'bare',pts:[[3,3],[5,3],[5,2]]}]}];

/* ---------- 形 ---------- */
export function shape(t,p){
  const span=t.span?p.s??t.pins[1].x:0,pos=t.span?[[0,0],[span,0]]:t.pins.map(q=>[q.x,q.y]);
  const w=Math.max(...pos.map(q=>q[0])),h=Math.max(...pos.map(q=>q[1])),b=t.body,bw=b.w/PITCH,bh=b.h/PITCH;
  return{w,h,span,pins:pos,body:[w/2+b.dx/PITCH-bw/2,h/2+b.dy/PITCH-bh/2,bw,bh]};
}
export const dims=(t,p)=>{const q=shape(t,p);return p.r%2?[q.h,q.w]:[q.w,q.h]};
const off=(r,q)=>[[0,0],[q.h,0],[q.w,q.h],[0,q.w]][r];
const turn=(r,x,y)=>r===0?[x,y]:r===1?[-y,x]:r===2?[-x,-y]:[y,-x];
export function feet(t,p){const q=shape(t,p),o=off(p.r,q);return q.pins.map(([x,y],i)=>{const k=turn(p.r,x,y);return{x:p.x+o[0]+k[0],y:p.y+o[1]+k[1],no:i+1,name:t.pins[i]?.n||'',part:p}})}
/* 部品の中の点 → 基板の座標 */
export function turnAt(t,p,x,y){const o=off(p.r,shape(t,p)),k=turn(p.r,x,y);return[p.x+o[0]+k[0],p.y+o[1]+k[1]]}
export function box(t,p){const q=shape(t,p),o=off(p.r,q),[x,y,w,h]=q.body,X=[],Y=[];
  for(const [a,b] of [[x,y],[x+w,y+h],...q.pins]){const k=turn(p.r,a,b);X.push(p.x+o[0]+k[0]);Y.push(p.y+o[1]+k[1])}
  return[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)]}

/* ---------- 絵（SVGの文字列） ---------- */
export function draw(t,p,{back=false,flip=false,on=false,dark=false}={}){
  const q=shape(t,p),o=off(p.r,q),[bx,by,bw,bh]=q.body.map(v=>v*U),[fill,txt]=COLORS[t.color]||COLORS.灰,at=v=>(v+.5)*U;
  const up=`rotate(${-90*p.r})${back&&flip?' scale(-1,1)':''}`,hot='var(--hot)',edge=dark?'#cfd6dc':'#3a2411';
  const T=(x,y,s,fs,f,halo)=>`<text transform="translate(${x},${y}) ${up}" y="${fs*.36}" font-size="${fs}" font-weight="700" fill="${f}"${halo?` stroke="${dark?'#14171a':'#e9cfa4'}" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"`:''}>${esc(s)}</text>`;
  const round=t.body.shape==='round',B=a=>round?`<ellipse cx="${bx+bw/2}" cy="${by+bh/2}" rx="${bw/2}" ry="${bh/2}" ${a}/>`:`<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="1.5" ${a}/>`;
  let s=`<g transform="translate(${at(p.x+o[0])},${at(p.y+o[1])}) rotate(${90*p.r})">`;
  if(t.span&&!back)s+=`<path d="M0 0H${q.span*U}" stroke="#c9ced3" stroke-width="1.8"/>`;
  if(back)s+=B(`fill="${dark?'#fff':'#1c1208'}" fill-opacity="${dark?.1:.16}" stroke="${on?hot:edge}" stroke-width="${on?1.8:.8}" stroke-dasharray="3 2"`);
  else{
    s+=B(`fill="${fill}" stroke="${on?hot:dark?'#7d868e':'#0b0d0f'}" stroke-width="${on?2:.6}"`);
    const g='#aab2b9';
    if(t.mark==='notch')s+=`<path d="M${bx+bw/2-3.4} ${by}a3.4 3.4 0 0 0 6.8 0z" fill="#7b838b"/>`;
    if(t.mark==='band')s+=`<rect x="${bx+bw*.74}" y="${by}" width="${bw*.16}" height="${bh}" fill="#59b08f"/>`;
    if(t.mark==='minus'){const a=bw/2,k=.62;s+=`<path d="M${bx+a+a*k} ${by+bh/2-bh/2*Math.sqrt(1-k*k)}A${a} ${bh/2} 0 0 1 ${bx+a+a*k} ${by+bh/2+bh/2*Math.sqrt(1-k*k)}z" fill="${g}"/>`}
    if(t.mark==='front')s+=`<rect x="${bx}" y="${by}" width="${bw}" height="${Math.min(3.4,bh*.2)}" fill="${g}"/>`;
    if(t.mark==='entry')s+=q.pins.map(([x])=>`<rect x="${x*U-3}" y="${by+bh-4}" width="6" height="4" fill="#0d2b17"/>`).join('');
  }
  const f=back?(dark?'#fff':'#1c1208'):txt;
  /* 名前は足に重ならない所へ。本体の外に出るときは縁取りを付ける */
  const cx=bx+bw/2,cy=by+bh/2,line=q.h===0&&t.pins.length>1,big=bh>40,mid=!line||(t.span?bw>15:q.w*U-bw>-2&&bw>9),inside=mid||(bh>12&&t.mark!=='front'),fs=big?9:t.span?6:6.4;
  s+=T(cx,big?by+bh*.25:mid?cy:t.mark==='front'?by+bh+4.8:inside?by+4.6:by-4,p.ref||'',fs,inside&&!back?txt:dark?'#fff':'#1c1208',back||!inside);
  q.pins.forEach(([x,y],i)=>{x*=U;y*=U;const a=`fill="${back?'#eef1f3':'#dfe4e8'}" stroke="#4a4f55" stroke-width=".7"`,n=t.pins[i]?.n;
    s+=i===0?`<rect x="${x-3.8}" y="${y-3.8}" width="7.6" height="7.6" rx="1" ${a}/>`:`<circle cx="${x}" cy="${y}" r="3.9" ${a}/>`;
    s+=T(x,y,t.show==='name'&&n&&n.length<3?n:i+1,i>8&&t.show!=='name'?5:6,'#14202b')});
  return s+'</g>';
}
export function thumb(t){const p={x:0,y:0,r:0,ref:''},[a,b,c,d]=box(t,p),m=.7;
  return `<svg viewBox="${(a-m+.5)*U} ${(b-m+.5)*U} ${(c-a+2*m)*U} ${(d-b+2*m)*U}" aria-hidden="true">${draw(t,p)}</svg>`}

/* ---------- 読み込んだ部品を整える（知らない値は既定に戻す） ---------- */
const num=(v,a,b,d)=>Number.isFinite(+v)&&v!==''&&v!==null?Math.min(b,Math.max(a,+v)):d,str=(v,n)=>String(v??'').slice(0,n);
export function cleanType(t){
  if(!t||typeof t!=='object'||!Array.isArray(t.pins)||!t.pins.length)return null;
  const pins=t.pins.slice(0,80).map(q=>({x:Math.round(num(q?.x,0,60,0)),y:Math.round(num(q?.y,0,60,0)),n:str(q?.n,16)}));
  const x0=Math.min(...pins.map(q=>q.x)),y0=Math.min(...pins.map(q=>q.y));for(const q of pins){q.x-=x0;q.y-=y0}
  const span=t.span&&pins.length===2&&pins[0].x===0&&pins[1].y===0&&pins[1].x>0?{min:num(t.span.min,1,12,2),max:num(t.span.max,2,30,12)}:undefined,b=t.body||{};
  const by=(Array.isArray(t.bypass)?t.bypass:[]).slice(0,4).map(q=>({a:Math.round(num(q?.a,1,pins.length,0)),b:Math.round(num(q?.b,1,pins.length,0)),v:str(q?.v,16),mm:num(q?.mm,1,100,10)})).filter(q=>q.a&&q.b&&q.a!==q.b);
  return{id:str(t.id,60),name:str(t.name,60)||'名前なし',model:str(t.model,60),pre:str(t.pre,4)||'X',color:COLORS[t.color]?t.color:'灰',show:t.show==='name'?'name':'no',mark:MARKS[t.mark]?t.mark:'none',
    tpl:t.tpl&&['dip','sip','axial'].includes(t.tpl.k)?{k:t.tpl.k,n:num(t.tpl.n,1,80,2),gap:num(t.tpl.gap,1,30,1)}:{k:'free'},pins,...(span?{span}:{}),
    body:{shape:b.shape==='round'?'round':'rect',w:num(b.w,.5,150,5),h:num(b.h,.5,150,5),dx:num(b.dx,-60,60,0),dy:num(b.dy,-60,60,0)},note:str(t.note,300),...(t.own?{own:true}:{}),...(t.out?{out:true}:{}),
    /* todo = 足の並びをまだデータシートと見比べていない。bypass = この足の間に、このコンデンサを mm 以内で置く */
    ...(t.todo?{todo:true}:{}),...(by.length?{bypass:by}:{})};
}
