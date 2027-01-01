/* AIとのやり取り。通信はせず、文章を作ることと、答えを読み取ることだけをする。
   report   = 回路の内容を、AIに読ませる文章（Markdown）にする
   askPart  = データシートから部品を作ってもらうための頼み文
   readPart = AIの答えを読み、部品の形に直す */
import {PITCH,COLORS,MARKS,dip,row,feet,cleanType} from './parts.js';
import {KINDS,cells,length} from './wires.js';
import {union,nets} from './sch.js';
import {KIND} from './check.js';
const cut=s=>String(s??'').replace(/[|\r\n]+/g,' ').trim();
export const ASK='はんだ付けの前に、この回路を見てください。つなぎ方の間違い、足りない部品、定格の不足、部品の向きの間違いを知りたいです。';

export function report({name,S,T,found,ask,version,date}){
  const sch=S.sch.parts.length>0,parts=sch?S.sch.parts:S.parts,o=[],say=(p,i)=>`${p.ref}の${i+1}番${T(p).pins[i].n?`（${T(p).pins[i].n}）`:''}`;
  const by=(a,b)=>a.ref.localeCompare(b.ref,'ja',{numeric:true}),tag=new Map(S.sch.tags.map(g=>[g.p+':'+g.i,g]));
  /* 基板のつながり */
  const u=union(),at={};for(const w of S.wires){const c=cells(w);for(const q of c)u.join(q+'',c[0]+'')}
  for(const p of S.parts)feet(T(p),p).forEach((f,i)=>{(at[f.x+','+f.y]??=[]).push(say(p,i))});
  const net=sch?nets(S.sch):(k,i)=>{const p=S.parts.find(p=>p.k===k),f=feet(T(p),p)[i];return u.find(f.x+','+f.y)},group=new Map();
  for(const p of parts)T(p).pins.forEach((_,i)=>{const n=net(p.k,i);if(!group.has(n))group.set(n,[]);group.get(n).push([p,i])});
  o.push(`# ${cut(name)}：回路の相談`,'',`回路設計アプリ（版${version}）が${date}に書き出した内容です。`,'','## 相談したいこと','',ask.trim()||ASK,'');
  o.push('## 答えるときのお願い','','- 「危険・壊れる」「動かない」「直したほうがよい」の順に、理由と直し方を書いてください。',
    '- 足の番号や定格は、型番のデータシートで確かめてください。確かめられない値は「未確認」と書いてください。','- ここに書いていない部品やつながりを、推測で補わないでください。足りない情報は質問してください。','');
  o.push('## 前提','',`- 穴の間隔2.54 mmの穴あき基板（横${S.board.cols}×縦${S.board.rows}穴、${S.board.both?'両面スルーホール':'片面'}）に、手ではんだ付けします。`,'- 電圧は直流60 V未満です。','');
  o.push('## 部品','','| 記号 | 部品 | 型番 | 足（番号=名前） | メモ |','|---|---|---|---|---|');
  for(const p of [...parts].sort(by)){const t=T(p);o.push(`| ${cut(p.ref)} | ${cut(t.name)}${t.out?'（基板の外）':''} | ${t.out&&t.model==='基板の外の部品'?'':cut(t.model)} | ${t.pins.map((q,i)=>`${i+1}=${cut(q.n)||'名前なし'}`).join('、')} | ${cut(t.note)}${t.todo?' 足の並びは未照合。':''} |`)}
  o.push('',sch?'## つながり（製作用回路図）':'## つながり（回路図がまだないので、基板の配線から）','','1行が、電気的につながっている1つの組です。','');
  let n=0;const alone=[];for(const a of [...group.values()].sort((a,b)=>b.length-a.length)){if(a.length<2){alone.push(a[0]);continue}n++;const g=a.map(([p,i])=>tag.get(p.k+':'+i)?.name).find(Boolean);o.push(`- ${cut(g)||'組'+n}：${a.map(q=>say(...q)).join('、')}`)}
  if(!n)o.push('- まだありません。');
  const nc=alone.filter(([p,i])=>tag.get(p.k+':'+i)?.nc||T(p).pins[i].n==='未使用'),free=alone.filter(q=>!nc.includes(q));
  if(nc.length)o.push('',`使わないと決めた足：${nc.map(q=>say(...q)).join('、')}`);if(free.length)o.push('',`どこにもつながっていない足：${free.map(q=>say(...q)).join('、')}`);
  const memo=S.sch.wires.filter(w=>w.note);if(memo.length){const e=q=>{const p=q?.p&&S.sch.parts.find(p=>p.k===q.p);return p?say(p,q.i):q?.w?'ほかの線':'つながっていない端'};o.push('','## 線のメモ','');for(const w of memo)o.push(`- ${e(w.a)} と ${e(w.b)} の間：${[w.near&&'近くに置く',cut(w.note)].filter(Boolean).join('、')}`)}
  if(S.sch.near?.length){const r=k=>S.sch.parts.find(p=>p.k===k)?.ref;o.push('','## 近くに置くと決めた部品','',...S.sch.near.map(([a,b])=>`- ${r(a)} と ${r(b)}`))}
  if(S.parts.length){
    o.push('','## 基板の配置','','穴の位置は、表（部品面）から見て左上を「横1 縦1」と数えます。','');
    for(const p of [...S.parts].sort(by))o.push(`- ${cut(p.ref)}：${feet(T(p),p).map(f=>`${f.no}番=横${f.x+1} 縦${f.y+1}`).join('、')}`);
    if(S.wires.length){o.push('','## 基板の配線','');const e=q=>`${at[q+'']?.join('・')||'穴'}（横${q[0]+1} 縦${q[1]+1}）`;for(const w of S.wires)o.push(`- ${KINDS[w.kind]}${w.color?` ${w.color}`:''}：${e(w.pts[0])} → ${e(w.pts.at(-1))}、${Math.round(length(w))} mm`)}}
  if(found?.list.length){o.push('','## アプリが見つけたこと','');for(const i of found.list)o.push(`- ${KIND[i.kind]}：${i.text}`)}
  return o.join('\n')+'\n'}

/* ---------- 部品 ---------- */
/* 例は架空の部品。実在の型番にすると、AIが例の値を写すおそれがある */
const SAMPLE={app:'kairo-part',parts:[{name:'（例）ゲートドライバ',model:'EXAMPLE-08',ref:'U',layout:'dip',pitch_mm:2.54,row_mm:7.62,pins:['VDD','入力 IN','未使用','GND','GND','出力 OUT','出力 OUT','VDD'],body:{shape:'rect',w_mm:6.4,h_mm:9.5},mark:'notch',color:'黒',bypass:[{pins:[1,4],value:'0.1 µF',within_mm:10}],rating:'電源電圧 最大20 V、入力電圧 最大VDD+0.3 V',source:'足の並びと名前：p.1、寸法：p.9、定格：p.3、コンデンサ：p.7',unsure:['本体の高さが読み取れない']}]};
export const askPart=()=>`添付したデータシートから、穴あき基板の設計アプリで使う部品データを作ってください。データシートが付いていなければ、作る前に求めてください。

守ること
- データシートに書いてある値だけを使ってください。見つからない値や読み取れない値は、推測で埋めたことが分かるように「unsure」に書いてください。
- 足の並びは「上から見た図（top view）」です。データシートの図が裏から見た図（bottom view）なら、左右を入れ替えてください。
- 穴の間隔2.54 mmの基板に、そのまま挿せる形（DIP、TO-220など）を選んでください。表面実装の形しかなければ、部品データを作らず、そう教えてください。
- 長さの単位はmmです。

項目
- layout：足の並べ方。次のどれか
  - "dip"：2列。1番が左上で、左の列を下へ、右の列を下から上へ数える。row_mm は列の間隔
  - "sip"：横1列。左から1番
  - "axial"：両端に足がある2本足（抵抗、ダイオードなど）。1番が左
  - "free"：それ以外。positions_mm に、1番から順に [右へのmm, 下へのmm] を書く
- pitch_mm：隣どうしの足の間隔
- pins：1番から順に、足の名前（16文字まで）。使わない足（NC）は「未使用」
- body：本体を上から見た大きさ。w_mm は横（dipでは列をまたぐ向き）、h_mm は縦。shape は "rect" か "round"。足の真ん中から本体がずれるときは dx_mm（右）と dy_mm（下）
- ref：回路図の記号（IC=U、トランジスタ=Q、ダイオード=D、コンデンサ=C、抵抗=R、コイル=L、端子=CN）
- mark：向きの目印。${Object.entries(MARKS).map(([k,v])=>`"${k}"=${v}`).join('、')}
- color：${Object.keys(COLORS).join('、')} のどれか
- bypass：データシートが求めている、足の間のコンデンサ。なければ []
- rating：主な絶対最大定格（100文字まで）
- source：足の並び、寸法、定格が書いてあったページ
- unsure：確かめられなかったこと。なければ []

次の例と同じ形のJSONを、1つのコードブロックで答えてください（例の部品は架空なので、値を写さないでください）。部品が複数なら parts に並べてください。

\`\`\`json
${JSON.stringify(SAMPLE,null,1)}
\`\`\`
`;

/* 答えの中からJSONを探す。コードブロックがなくても、波かっこの組を拾う */
function dig(text){
  const s=String(text).replace(/[\u201c\u201d]/g,'"').replace(/\u00a0/g,' ');
  const tries=[...s.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)].map(m=>m[1]);const i=s.indexOf('{'),j=s.lastIndexOf('}');if(i>=0&&j>i)tries.push(s.slice(i,j+1));const k=s.indexOf('['),l=s.lastIndexOf(']');if(k>=0&&l>k)tries.push(s.slice(k,l+1));
  for(const t of tries)for(const v of[t,t.replace(/,\s*([}\]])/g,'$1')])try{const o=JSON.parse(v),a=Array.isArray(o)?o:Array.isArray(o?.parts)?o.parts:o?.pins?[o]:null;if(a?.length&&a.every(p=>p&&typeof p==='object'))return a}catch{}
  return null}
const num=v=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?(Number.isFinite(+v)?+v:NaN):NaN;
/* mm → 穴の数。ずれが大きければ知らせる */
function holes(mm,what,warn){const n=Math.round(mm/PITCH),d=Math.abs(n*PITCH-mm);if(d>.25)warn.push(`${what}は${mm} mmですが、穴に合わせて${(n*PITCH).toFixed(2)} mm（穴${n}つ分）にしました。足を曲げて入るか、実物で確かめてください。`);return n}
export function readPart(text,{lib={},uid=()=>Math.random().toString(36).slice(2)}={}){
  const a=dig(text);if(!a)return{parts:[],error:'部品データが見つかりません。AIの答えを、コードブロックごと全部貼ってください。'};
  return{parts:a.slice(0,20).map((q,n)=>{
    const err=[],warn=[],model=cut(q.model),name=cut(q.name)||model,title=name||`${n+1}個目の部品`;
    const pins=Array.isArray(q.pins)?q.pins.map(v=>cut(typeof v==='object'&&v?v.name??v.n:v)):[],N=pins.length,lay=['dip','sip','axial','free'].includes(q.layout)?q.layout:null,p=num(q.pitch_mm),r=num(q.row_mm);
    if(!name)err.push('名前（name）がありません。');if(!N)err.push('足の名前（pins）がありません。');if(N>80)err.push('足は80本までです。');if(!lay)err.push('足の並べ方（layout）が dip、sip、axial、free のどれでもありません。');
    /* pins に番号が付いていたら、1からそろっているかも見る */
    if(Array.isArray(q.pins)&&q.pins.some(v=>v&&typeof v==='object'&&(v.no??v.number)!=null)&&q.pins.some((v,i)=>num(v?.no??v?.number)!==i+1))err.push('足の番号が、1から順に並んでいません。');
    let pos=null,tpl={k:'free'},span;
    if(!err.length){
      if(lay==='free'){const m=q.positions_mm;if(!Array.isArray(m)||m.length!==N||m.some(v=>!Array.isArray(v)||!Number.isFinite(num(v[0]))||!Number.isFinite(num(v[1]))))err.push('足の位置（positions_mm）が、足の数だけありません。');
        else{const x0=Math.min(...m.map(v=>+v[0])),y0=Math.min(...m.map(v=>+v[1]));pos=m.map((v,i)=>[holes(+v[0]-x0,`${i+1}番の足の横の位置`,warn),holes(+v[1]-y0,`${i+1}番の足の縦の位置`,warn)])}}
      else if(!(p>0))err.push('足の間隔（pitch_mm）がありません。');
      else if(lay!=='axial'&&p<2)err.push(`足の間隔が${p} mmで、2.54 mmの穴にそのまま挿せません。DIPの形を選ぶか、変換基板に載せたときの足で作り直してもらってください。`);
      else if(lay==='dip'){if(N%2)err.push('2列（dip）なのに、足の数が奇数です。');else if(!(r>0))err.push('列の間隔（row_mm）がありません。');else{const g=holes(r,'列の間隔',warn),h=holes(p,'足の間隔',warn);if(g<1||h<1)err.push('足の間隔が狭すぎます。');else{pos=dip(N,g).map(([x,y])=>[x,y*h]);if(h===1)tpl={k:'dip',n:N,gap:g}}}}
      else if(lay==='sip'){const g=holes(p,'足の間隔',warn);if(g<1)err.push('足の間隔が狭すぎます。');else{pos=row(N,g);tpl={k:'sip',n:N,gap:g}}}
      else if(N!==2)err.push('axial は、足が2本の部品だけに使えます。');
      else{const w=num(q.body?.w_mm)||6,min=Math.min(12,Math.max(1,Math.ceil((w+1.5)/PITCH))),g=Math.min(12,Math.max(min,Math.round(p/PITCH)));pos=row(2,g);tpl={k:'axial',n:2,gap:g};span={min,max:12}}}
    if(pos&&new Set(pos.map(String)).size<N)err.push('2本以上の足が、同じ穴に重なっています。');
    if(pos&&pos.some(v=>v[0]>60||v[1]>60))err.push('大きすぎます。長さの単位がmmか確かめてください。');
    const b=q.body||{},w=num(b.w_mm),h=num(b.h_mm);if(!(w>0&&h>0))err.push('本体の大きさ（body の w_mm と h_mm）がありません。');else if(w>150||h>150)err.push('本体が150 mmを超えています。長さの単位を確かめてください。');
    if(pins.some(v=>v.length>16))warn.push('長い足の名前は、16文字で切りました。');if(pins.some(v=>!v))warn.push('名前のない足があります。');
    const same=model&&Object.values(lib).find(t=>t.model===model);if(same)warn.push(`同じ型番の部品「${same.name}」が、すでに部品の一覧にあります。追加すると2つになります。`);
    const unsure=(Array.isArray(q.unsure)?q.unsure:q.unsure?[q.unsure]:[]).map(cut).filter(Boolean),source=cut(q.source);if(!source)warn.push('データシートのどこを見たか（source）が書かれていません。');
    if(err.length)return{title,err,warn,unsure,source};
    const by=(Array.isArray(q.bypass)?q.bypass:[]).map(v=>({a:num(v?.pins?.[0]),b:num(v?.pins?.[1]),v:cut(v?.value),mm:num(v?.within_mm)||10}));
    const note=[cut(q.rating).slice(0,120),source&&`出典：${source.slice(0,90)}`,unsure.length&&`未確認：${unsure.join('、').slice(0,70)}`].filter(Boolean).join('。');
    const type=cleanType({id:'u-'+uid(),name,model,pre:cut(q.ref)||'U',color:q.color,show:pins.every(v=>v&&v.length<3)?'name':'no',mark:q.mark,tpl,pins:pos.map(([x,y],i)=>({x,y,n:pins[i]})),span,body:{shape:b.shape,w,h,dx:num(b.dx_mm)||0,dy:num(b.dy_mm)||0},note,own:true,todo:true,bypass:by});
    return{title,err,warn,unsure,source,type}})}}
/* 読み取れなかったときに、AIへそのまま返す文 */
export const fixAsk=r=>`部品データを読み込めませんでした。次の点を直して、JSONをもう一度、全部答えてください。\n\n${r.error?`- ${r.error}`:r.parts.filter(p=>p.err.length).map(p=>p.err.map(e=>`- ${p.title}：${e}`).join('\n')).join('\n')}\n`;
