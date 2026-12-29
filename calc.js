/* 計算の手助け：立ち上がり時間から配線の長さ、電流から線の太さの目安を出す。画面には触らない。
   どれも設計を見直すための概算で、安全を保証する値ではない。 */
export const NH=1;              /* 配線のインダクタンス：長さ1 mmで約1 nH */
export const J=5;               /* 線1 mm²あたりの電流（A）。余裕を見た値 */
const SPEED=200;                /* 信号が進む速さ：1 nsで約200 mm（空気中の約2/3） */
export const FIELDS=[['tr','立ち上がり時間（ns）',50,.1,1e5],['I','切り替わる電流（A）',5,.01,500],['dV','許す電圧の跳ね（V）',3,.01,500],['Rg','ゲートの抵抗の合計（Ω）',10,.1,1e4],['Ciss','MOSFETの入力容量 Ciss（pF）',2380,1,1e6],['Iw','線に流す電流（A）',5,.01,500]];
export function calc({tr,I,dV,Rg,Ciss,Iw}){
  const f=350/tr;                                   /* MHz：0.35 ÷ 立ち上がり時間 */
  const wave=SPEED*tr/.35/20;                       /* 波長の1/20（mm）。これより短ければ波長は気にしなくてよい */
  const L=dV*tr/I,loop=L/NH;                        /* V = L × I ÷ tr から、許せる nH と往復の長さ（mm） */
  const Lg=Rg*Rg*Ciss/4000,gloop=Lg/NH;             /* Rg ≧ 2√(L÷C) なら振動しない → L = Rg²×C÷4（nH） */
  return{f,wave,L,loop,near:Math.min(loop,wave)/2,Lg,gloop,gate:Math.min(gloop,wave)/2,mm2:Iw/J,drop:.0172*Iw/(Iw/J)*.1*1000}}
/* 桁をそろえて読みやすくする */
export const nice=v=>v>=100?String(Math.round(v)):v>=10?String(Math.round(v*10)/10):String(Number(v.toPrecision(2)));
/* 線のメモ「0.3 mm² 1 A」「AWG24 2A」から、太さと電流を読む */
export function readNote(t){
  const s=String(t||'').normalize('NFKC'),n='(\\d+(?:\\.\\d+)?)',sq=s.match(new RegExp(n+'\\s*(?:mm2|sq|スケア)','i')),g=s.match(new RegExp('AWG\\s*#?'+n,'i')),a=s.match(new RegExp(n+'\\s*(m?)A(?![a-zA-Z])'));
  return{mm2:sq?+sq[1]:g?.012668*92**((36-g[1])/19.5):null,A:a?a[1]*(a[2]?.001:1):null}}
