// MIT · ai_assisted: true · human_reviewed: false
// Botanical plates and inn ceramics drawn in a common 220 × 134 frame.
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
function bloom(x,y,s,angle,cold){
  const [a,b,c]=cold?['#efebff','#b3cdfd','#8266d1']:['#fff6ca','#ffca63','#e36a35'];
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})">
    ${repeat(6,i=>`<g transform="rotate(${i*60})">
      <path fill="${a}" d="M0 3Q-19-16-8-26Q-4-30 0-25Q8-31 11-21Q13-10 0 3"/>
      <path fill="${b}" d="M0 2Q-14-13-7-24Q-3-19 0-20L7-24Q10-6 0 2"/>
      <path fill="${c}" d="M0 3L-4-17L1-10L5-16Z"/></g>`)}
    <circle r="6.8" fill="#a65526"/>${repeat(6,i=>`<circle transform="rotate(${i*60})" cy="-5" r="2.2" fill="#ffd566"/>`)}
    <circle r="3.5" fill="#fffeda"/></g>`;
}
const leaf=(x,y,angle,s=1)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${s})">
  <path fill="#6ec8ad" d="M0 0Q-26-23 0-48Q20-16 0 0"/>
  <path fill="#297b74" d="M0 0V-48Q14-20 0 0"/><path stroke="#e3eaab" stroke-width="1" d="M0 7L0-35"/></g>`;
function bouquet(cold){
  return `<path stroke="#74b591" stroke-width="4" d="M122 121L82 67M111 123L113 42M99 126L145 68"/>
    ${leaf(100,95,-69,1.15)+leaf(102,70,-33)+leaf(121,61,32)+leaf(111,99,66,1.3)}
    ${bloom(74,65,.79,5,cold)+bloom(111,43,1,17,cold)+bloom(145,65,.82,37,cold)+bloom(109,79,.64,13,cold)}
    <path fill="${cold?'#b8aeff':'#ff9f70'}" d="M110 104Q54 82 71 110Q74 116 109 105Q94 119 83 116L90 128L111 106L136 127L143 119L112 104Q161 109 146 93Q136 84 110 104"/>
    <circle cx="110" cy="104" r="5" fill="#ffd875"/>`;
}
function wreath(cold){
  return `<ellipse cx="110" cy="67" rx="71" ry="34" stroke="#9fc886" stroke-width="7"/>
    <ellipse cx="110" cy="67" rx="74" ry="38" stroke="#e6b46c" stroke-width="2"/>
    ${repeat(16,i=>{
      const a=i*Math.PI/8,x=110-70*Math.cos(a),y=67-34*Math.sin(a);
      return leaf(x,y,21*i-19,.58)+bloom(x,y,.49-.17*Math.sin(a),i*13,cold);
    })}`;
}
function bowl(fish){
  return `<ellipse cx="110" cy="112" rx="36" ry="7" fill="#9ebacc"/>
    <path fill="#629491" d="M36 64Q48 117 110 115Q172 117 184 64Z"/>
    <path fill="#386276" d="M46 76Q102 124 170 85Q145 118 110 115Q63 110 46 76"/>
    <path stroke="#ffe197" stroke-width="3" d="M50 87Q110 123 170 87M39 70Q110 109 181 70"/>
    <ellipse cx="110" cy="63" rx="74" ry="25" fill="#e2efda"/>
    <ellipse cx="110" cy="65" rx="68" ry="21" fill="${fish?'#e68447':'#edb653'}"/>
    <ellipse cx="110" cy="66" rx="60" ry="15" fill="${fish?'#ffc276':'#ffe6a3'}"/>
    ${fish?'<path fill="#d2503d" d="M67 68L96 50L139 63L111 80Z"/><path fill="#ffe5af" d="M73 67L96 55L132 64L111 77Z"/><path stroke="#ef8b66" stroke-width="4" d="M92 61L111 75M103 59L121 70"/>':bloom(103,61,.58,4,false)}
    ${leaf(142,68,71,.41)+leaf(142,69,4,.28)+leaf(71,68,-65,.32)}
    ${repeat(3,i=>`<path transform="translate(${85+i*26} ${i===1?6:12})" d="M0 35C20 24-17 16 0 0Q-9 12 2 20Q14 31 0 35" fill="#ffffe4" opacity=".8"/>`)}`;
}
export function plate(id,mode){
  const cold=id==='dusk';
  const drawing=id==='fish'?`<path fill="#99d8e8" d="M173 61L204 38L198 68L206 95L171 77Q100 131 23 74Q69 12 173 61"/>
    <path fill="#4888a0" d="M23 74Q68 10 173 61L198 44L188 65Q150 51 23 74"/>
    <path fill="#fff6cb" d="M23 74Q92 98 171 77Q107 125 23 74"/><circle cx="54" cy="65" r="6" fill="#16324c"/>
    <path fill="#51a29d" d="M82 70L111 90L108 69ZM80 39L107 20L127 42Z"/>`:
    (id==='soup'||id==='stew')?bowl(id==='stew'):mode==='shop'?wreath(cold):bouquet(cold);
  return `<svg aria-hidden="true" viewBox="0 0 220 134" class="life-plate" style="--glow:${cold?'#9383e14a':'#f6965045'}">
    <g stroke="#ffecba" opacity=".53"><circle cx="110" cy="67" r="60" stroke-width=".7" stroke-dasharray="1.5 6"/>
    <path stroke-width=".7" d="M22 38h10M27 33v10M189 101h12M195 95v12M168 19h8M172 15v8M39 108h6M42 105v6"/></g>
    <g stroke="none">${drawing}</g></svg>`;
}
