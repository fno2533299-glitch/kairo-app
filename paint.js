/* 画面を軽くする部品。
   layer：変わった物だけを描き直す。items = [{k, sig:中身が同じかを見る文字, at:置く場所, html:()=>絵}]（並び順 = 重なり順）
   viewer：拡大と移動の間は、描いた絵をそのままずらして見せ、止まったら描き直す */
const NS='http://www.w3.org/2000/svg';
export function layer(el){
  let m=new Map();
  return items=>{
    const n=new Map(items.map(i=>[i.k,m.get(i.k)||{g:document.createElementNS(NS,'g')}]));
    for(const[k,r]of m)if(!n.has(k))r.g.remove();
    let at=el.firstChild;for(const i of items){const r=n.get(i.k);if(r.sig!==i.sig){r.sig=i.sig;r.g.innerHTML=i.html()}if(r.at!==i.at){r.at=i.at;r.g.setAttribute('transform',i.at||'')}if(r.g===at)at=at.nextSibling;else el.insertBefore(r.g,at)}
    m=n}}
/* いつも中身を見比べるだけの物 */
export const raw=(k,t)=>({k,sig:t,html:()=>t});
const EDGE=.2;                                                       /* 画面の外にも、幅の2割だけ余分に描いておく */
export function viewer(box,svg,g,grid){
  let b=null,timer=0;
  const fix=(x,y,s,f)=>{clearTimeout(timer);const w=box.clientWidth,h=box.clientHeight,mx=Math.round(w*EDGE),my=Math.round(h*EDGE);
    if(!b||b.w!==w||b.h!==h)Object.assign(svg.style,{left:-mx+'px',top:-my+'px',width:w+2*mx+'px',height:h+2*my+'px',right:'auto',bottom:'auto',transformOrigin:'0 0',willChange:'transform'});
    b={x,y,s,f,w,h,mx,my};svg.style.transform='';g.setAttribute('transform',`translate(${x+mx},${y+my}) scale(${s*f},${s})`);grid?.(svg,x+mx,y+my)};
  /* 世界の点 p は、画面の (x + f·s·px, y + s·py) に見える */
  return(x,y,s,f=1,live=false)=>{
    const w=box.clientWidth,h=box.clientHeight;if(!w)return;if(!live||!b||b.w!==w||b.h!==h||b.f!==f)return fix(x,y,s,f);
    const k=s/b.s,tx=x-k*(b.x+b.mx),ty=y-k*(b.y+b.my);
    /* 描いた範囲から外れたら、その場で描き直す */
    if(k>2.2||tx>1||ty>1||tx+k*(w+2*b.mx)<w-1||ty+k*(h+2*b.my)<h-1)return fix(x,y,s,f);
    svg.style.transform=`translate(${tx+b.mx}px,${ty+b.my}px) scale(${k})`;clearTimeout(timer);timer=setTimeout(()=>fix(x,y,s,f),160)}}
