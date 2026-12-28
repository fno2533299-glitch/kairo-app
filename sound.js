/* 効果音：音のファイルは使わず、その場で短い音を作る。
   join = つながった（高い2音）、put = 置いた（コト）、lap = 重なった（低い2音） */
const NOTES={
  join:[[0,1320,1320,.09,.16,'sine'],[.06,1980,1980,.13,.15,'sine']],
  put:[[0,520,210,.07,.22,'triangle']],
  lap:[[0,196,185,.11,.2,'sawtooth'],[.15,165,155,.16,.2,'sawtooth']]};
export function createSound(){
  let ac=null,on=true,waiting=false;
  /* iPadでは、画面に触れたときに作らないと鳴らない */
  function wake(){if(!on||ac)return;try{if(navigator.audioSession)navigator.audioSession.type='ambient';ac=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});ac.resume()}catch{ac=null}}
  for(const t of['pointerup','click'])document.addEventListener(t,wake,true);
  function ring(k){const t0=ac.currentTime+.005;for(const[d,a,b,len,vol,type]of NOTES[k]){const o=ac.createOscillator(),g=ac.createGain(),t=t0+d;
    o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.004);g.gain.exponentialRampToValueAtTime(.0005,t+len);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+len+.02)}}
  return{
    set on(v){on=v;if(!v&&ac?.state==='running')ac.suspend()},
    last:null,
    play(k){if(!on)return;this.last=k;if(!ac)return;if(ac.state==='running'){ring(k);return}
      if(waiting)return;waiting=true;const t=performance.now();ac.resume().then(()=>{if(performance.now()-t<300)ring(k)},()=>{}).finally(()=>{waiting=false})}}
}
