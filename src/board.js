import { STOPS, WISHES, LAST_WORD } from './questions.js';

const H2 = 'mb-5 text-[clamp(25px,2.5vw,36px)]/[1.12] font-extrabold text-balance';
const H3 = 'mb-2 text-lg/[1.4] font-extrabold';
const FIELD = 'block min-h-[46px] w-full resize-y rounded-lg border-2 border-line bg-bg px-3 py-2.5';
const PRIMARY =
  'min-h-13 rounded-lg bg-red px-6 py-3 text-lg font-extrabold text-white hover:brightness-90 disabled:opacity-60';
const SECONDARY = 'min-h-12 rounded-lg border-2 border-line px-4 py-2 font-bold hover:border-on';
const CLASSES = [
  ['I', 'Čista uživancija'],
  ['II', 'Ni panike'],
  ['III', 'Je kar dela'],
  ['IV', 'Mi gre že na živce'],
  ['V', 'Blaž, dihaj.'],
];
const LAST = STOPS.length - 1,
  SENT = LAST + 1;

const KEY = 'dan-na-reki-2',
  $ = (s) => document.querySelector(s);
let rec = {},
  page = null,
  resumePage = null,
  at = 0;
try {
  rec = JSON.parse(localStorage.getItem(KEY)) || {};
  const saved = localStorage.getItem(KEY + '-page');
  const index = STOPS.findIndex((s) => s.id === saved);
  // Older saves used numeric pages, including separate AI and priorities screens.
  const legacy = [0, 1, 2, 3, 4, 5, LAST, LAST - 1, LAST, SENT];
  if (saved !== null || Object.keys(rec).length) {
    resumePage = saved === 'sent' ? SENT : index >= 0 ? index : (legacy[Number(saved)] ?? 0);
  }
} catch {}
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(rec));
    return true;
  } catch {
    undo('Brskalnik ne shrani odgovorov. Na zadnji postaji odpri »Poglej povzetek« in jih shrani kot datoteko.');
    return false;
  }
};
const stop = (id) => rec['stop-' + id] ?? { a: {}, cls: 0 };
// AI answers used to be stored with the campfire questions.
const fireAnswers = stop('fire').a;
for (const key of Object.keys(fireAnswers)) {
  if (!key.startsWith('ai-')) continue;
  const ai = rec['stop-ai'] ??= { a: {}, cls: 0 };
  ai.a[key] = fireAnswers[key];
  delete fireAnswers[key];
}
// Keep notes from both the old single text field and the earlier sticky notes.
for (const s of STOPS) {
  const a = stop(s.id).a;
  if (typeof a.notes === 'string') a.notes = a.notes.trim() ? [a.notes] : [];
}
for (const [key, note] of Object.entries(rec)) {
  if (!key.startsWith('note-')) continue;
  if (note.text.trim()) {
    const entry = rec['stop-' + note.stop] ??= { a: {}, cls: 0 };
    (entry.a.notes ??= []).push(note.text);
    if (note.pick) {
      const fire = rec['stop-fire'] ??= { a: {}, cls: 0 };
      fire.a[WISHES.id] = [fire.a[WISHES.id], note.text].filter(Boolean).join('\n');
    }
  }
  delete rec[key];
}
const put = (id, val) => {
  rec[id] = val;
  return keep();
};
const answer = (sid, qid, v) => {
  const s = stop(sid);
  put('stop-' + sid, { a: { ...s.a, [qid]: v }, cls: s.cls });
};

/* ------------------------------------------------ small DOM helper: text is always text */
const h=(tag,p={},...kids)=>{const e=document.createElement(tag);for(const k in p){if(k.startsWith('on'))e[k]=p[k];else if(k==='class')e.className=p[k];else if(p[k]!==undefined&&p[k]!==false)e.setAttribute(k,p[k])}e.append(...kids.flat().filter(x=>x!=null&&x!==false));return e};
const svg=(s)=>{const t=document.createElement('template');t.innerHTML=s;return t.content.firstElementChild};

/* ------------------------------------------------ drawing */
// Keep scenery on both sides when the first or last stop is centered on a wide screen.
const GAP=900, PAD=5*GAP, W0=-PAD, W1=GAP*STOPS.length+PAD, X=i=>450+GAP*i, G=388;
const landmark=id=>X(STOPS.findIndex(s=>s.id===id));
const R=(n=>()=>(n=(n*16807)%2147483647)/2147483647)(77);
const spruce=(x,y,s,c='#1c6b52',d='#124a3b')=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-5 0h10v-22h-10z" fill="#5b3a20"/>${[0,1,2,3].map(i=>`<path d="M0 ${-150+i*22}Q${-10-i*6} ${-104+i*24} ${-24-i*9} ${-90+i*24}Q0 ${-82+i*24} ${24+i*9} ${-90+i*24}Q${10+i*6} ${-104+i*24} 0 ${-150+i*22}" fill="${c}"/><path d="M0 ${-150+i*22}Q${10+i*6} ${-104+i*24} ${24+i*9} ${-90+i*24}Q12 ${-84+i*24} 4 ${-85+i*24}Z" fill="${d}"/>`).join('')}</g>`;
const peak=(x,w,ht,c,d,snow)=>{const t=430-ht,l=x-w/2,r=x+w/2;return `<path d="M${l} 430L${x-w*.2} ${t+ht*.36}L${x} ${t}L${x+w*.17} ${t+ht*.3}L${r} 430Z" fill="${c}"/><path d="M${x} ${t}L${x+w*.17} ${t+ht*.3}L${r} 430H${x+w*.1}L${x-w*.03} ${t+ht*.45}Z" fill="${d}"/>${snow?`<path d="M${x-w*.2} ${t+ht*.36}L${x} ${t}L${x+w*.17} ${t+ht*.3}L${x+w*.1} ${t+ht*.27}L${x+w*.05} ${t+ht*.4}L${x-w*.02} ${t+ht*.26}L${x-w*.08} ${t+ht*.42}L${x-w*.13} ${t+ht*.31}Z" fill="#fff"/><path d="M${x} ${t}L${x+w*.17} ${t+ht*.3}L${x+w*.1} ${t+ht*.27}L${x+w*.05} ${t+ht*.4}L${x} ${t+ht*.27}Z" fill="#cfe2ee"/>`:''}`};
const house=(x,w,ht,wall,roof,rows,cols,name)=>{const y=G-ht;let o=`<path d="M${x} ${G}V${y}H${x+w}V${G}Z" fill="${wall}"/><path d="M${x+w*.72} ${G}V${y}H${x+w}V${G}Z" fill="#0b2f3322"/><path d="M${x-12} ${y}L${x+w*.5} ${y-w*.32}L${x+w+12} ${y}Z" fill="${roof}"/><path d="M${x+w*.5} ${y-w*.32}L${x+w+12} ${y}H${x+w*.62}Z" fill="#0b2f3333"/>`;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)o+=`<rect x="${x+w*(c+.5)/cols-9}" y="${y+22+r*44}" width="18" height="25" fill="${(r+c)%3?'#4d8ea8':'#ffe9a3'}" stroke="#fff" stroke-width="3"/>`;return o+(name?`<rect x="${x+w/2-42}" y="${G-40}" width="84" height="22" rx="3" fill="#0b2f33"/><text x="${x+w/2}" y="${G-24}" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">${name}</text>`:'')};
const tent=(x,s,c,d)=>`<g transform="translate(${x} ${G}) scale(${s})"><path d="M-70 0L-8 -78L62 0Z" fill="${c}"/><path d="M-8 -78L62 0H26Z" fill="${d}"/><path d="M-22 0L-8 -58L10 0Z" fill="#0b2f33"/></g>`;
const rock=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-46 14Q-44 -16 -18 -26Q12 -36 32 -12Q46 2 46 14Z" fill="#8f9ba0"/><path d="M4 -29Q22 -28 32 -12Q46 2 46 14H8Q20 -8 4 -29Z" fill="#66757b"/><path d="M-60 16Q-30 4 0 13T60 14V22H-60Z" fill="#fff" opacity=".85"/></g>`;
const person=(x,y,c,helmet)=>`<g transform="translate(${x} ${y})"><path d="M-10 26V6Q-9 -5 0 -5T10 6V26Z" fill="${c}"/><path d="M3 -5Q10 -3 10 6V26H4Z" fill="#0003"/><circle cy="-14" r="9" fill="#f1c39b"/><path d="M-10 -14A10 10 0 0 1 10 -14Z" fill="${helmet}"/></g>`;

const hills=(y,c,a)=>{let d=`M${W0} 460V${y}`;for(let x=W0;x<W1;x+=300)d+=`Q${x+150} ${y-a*(.4+R())} ${x+300} ${y}`;return `<path d="${d}V460Z" fill="${c}"/>`};
function world(){
  let o=hills(330,'#5fb08a',70)+hills(356,'#3f9672',46);
  // forest, left free around the landmarks
  for(let i=0;i<(W1-W0)/75;i++){const x=W0+R()*(W1-W0),m=((x-450)%GAP+GAP)%GAP;if(m>300&&m<610||x<0||x>X(LAST)+350)o+=spruce(x,G-8+R()*8,.55+R()*.6)}
  // ground and road
  o+=`<path d="M${W0} ${G-6}H${W1}V460H${W0}Z" fill="#8cc474"/><path d="M${W0} ${G+2}H${W1}V${G+34}H${W0}Z" fill="#56646a"/><path d="M${W0} ${G+18}H${W1}" stroke="#fff" stroke-width="3" stroke-dasharray="26 22"/><path d="M${W0} ${G+34}H${W1}V460H${W0}Z" fill="#6fae5d"/>`;
  // Bled: lake, island church, castle
  o+=`<path d="M-560 ${G-4}Q-520 318 -160 316H190Q330 320 372 ${G-4}Z" fill="#2fa9bd"/><path d="M-420 ${G-20}H-90M-200 ${G-42}H40M60 ${G-18}H260" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>
  <path d="M-10 352Q20 316 90 316T196 352Z" fill="#2c7f55"/><path d="M96 316Q160 318 196 352H120Z" fill="#1d5f42"/>${spruce(26,346,.36)}${spruce(168,348,.34)}${spruce(150,340,.4)}
  <path d="M66 330V292H112V330Z" fill="#fff"/><path d="M60 294L89 272L118 294Z" fill="#b5422f"/><path d="M112 330V250H132V330Z" fill="#fff"/><path d="M124 330V250H132V330Z" fill="#d5dfe2"/><path d="M108 252L122 204L136 252Z" fill="#6b3a2e"/><rect x="118" y="262" width="7" height="14" fill="#0b2f33"/>
  <path d="M-470 ${G-6}L-430 236L-396 208H-270L-236 252L-214 ${G-6}Z" fill="#a9b3ad"/><path d="M-300 208H-270L-236 252L-214 ${G-6}H-290Z" fill="#7d8b87"/>
  <path d="M-402 210V160H-350V176H-318V146H-282V210Z" fill="#f4e6cd"/><path d="M-296 210V146H-282V210Z" fill="#d6c3a2"/><path d="M-410 162L-376 130L-342 162ZM-326 148L-300 116L-274 148Z" fill="#b5422f"/>`;
  // Booking: guest with a phone on a bench
  o+=`<path d="M560 ${G-34}H660V${G-26}H560ZM572 ${G-26}V${G}H580V${G-26}ZM642 ${G-26}V${G}H650V${G-26}Z" fill="#8a5a34"/>${person(605,G-54,'#d3261c','#5b3a20')}<rect x="620" y="${G-72}" width="13" height="22" rx="3" fill="#0b2f33"/><path d="M642 ${G-132}h96a10 10 0 0 1 10 10v28a10 10 0 0 1 -10 10h-78l-20 16v-54a10 10 0 0 1 2 -10z" fill="#fff"/><text x="696" y="${G-101}" text-anchor="middle" font-size="19" font-weight="800" fill="#10292b">5 mest?</text>`;
  // AI: a little assistant answering messages by the road.
  o+=`<g transform="translate(${landmark('ai')-240} ${G})">
    <path d="M-50 0v-65q0-30 30-30h40q30 0 30 30V0" fill="#075e66"/>
    <path d="M0-128v-43" stroke="#10292b" stroke-width="8"/><circle cy="-171" r="11" fill="#ffb21c"/>
    <rect x="-71" y="-147" width="142" height="96" rx="31" fill="#fff"/>
    <rect x="-56" y="-132" width="112" height="62" rx="23" fill="#10292b"/>
    <path d="M-26-111v12M26-111v12M-9-92q9 10 18 0" fill="none" stroke="#8fe3e1" stroke-width="8" stroke-linecap="round"/>
    <path d="M67-136v-59q0-15 15-15h83q15 0 15 15v31q0 15-15 15h-75Z" fill="#fff"/>
    <g fill="#075e66"><circle cx="99" cy="-179" r="7"/><circle cx="124" cy="-179" r="7"/><circle cx="149" cy="-179" r="7"/></g>
    <rect x="-10" y="-32" width="20" height="13" rx="4" fill="#ffb21c"/>
  </g>`;
  // Planning: wooden base with a board and wetsuits
  const p=landmark('planning');
  o+=`<path d="M${p-400} ${G}V262H${p-160}V${G}Z" fill="#a86d3e"/>${[0,1,2,3,4].map(i=>`<path d="M${p-400} ${284+i*24}H${p-160}" stroke="#7d4d28" stroke-width="3"/>`).join('')}<path d="M${p-424} 266L${p-280} 196L${p-136} 266Z" fill="#5b3a20"/><path d="M${p-280} 196L${p-136} 266H${p-230}Z" fill="#432a16"/><rect x="${p-380}" y="286" width="118" height="74" fill="#fff" stroke="#5b3a20" stroke-width="5"/>${[0,1,2].map(r=>[0,1,2,3].map(c=>`<rect x="${p-372+c*27}" y="${294+r*21}" width="22" height="16" fill="${['#ffe27a','#ff9d8a','#a6e3b4','#d9e6e6'][(r*3+c)%4]}"/>`).join('')).join('')}<path d="M${p-236} ${G}V306H${p-186}V${G}Z" fill="#432a16"/>
  <path d="M${p-130} ${G}V290M${p+60} ${G}V290" stroke="#5b3a20" stroke-width="7"/><path d="M${p-130} 294Q${p-35} 308 ${p+60} 294" fill="none" stroke="#0b2f33" stroke-width="3"/>${[-105,-60,-14,30].map((k,i)=>`<path d="M${p+k-13} 300H${p+k+13}L${p+k+20} 326L${p+k+11} 328V366H${p+k+3}V338H${p+k-3}V366H${p+k-11}V328L${p+k-20} 326Z" fill="${i%2?'#1d3f57':'#16303f'}"/><path d="M${p+k-10} 316H${p+k+10}" stroke="#d3261c" stroke-width="5"/>`).join('')}`;
  // Pickup: hotels and camping
  const q=landmark('pickup');
  o+=house(q-430,150,170,'#f7e3b5','#b5422f',3,4,'Hotel')+house(q-262,120,110,'#fff','#8a4b33',2,3,'Hostel')+tent(q+330,.8,'#f08a24','#b85f10')+tent(q+430,.62,'#2f79c4','#1f5590')+house(q+30,104,78,'#e8f0ee','#6b3a2e',1,2);
  // River
  const a=landmark('river')-470,b=landmark('river')+520;
  o+=`<path d="M${a-60} ${G-8}Q${a+20} ${G-24} ${a+70} ${G-28}H${b-70}Q${b-10} ${G-22} ${b+60} ${G-8}V460H${a-60}Z" fill="url(#wat)"/><g id="flow"></g><path d="M${a-90} 460V${G-10}Q${a-10} ${G-6} ${a+20} 460Z" fill="#6fae5d"/><path d="M${b+90} 460V${G-10}Q${b+10} ${G-6} ${b-20} 460Z" fill="#6fae5d"/>${rock(a+150,G-10,.9)}${rock(b-160,G-4,1.15)}${rock(b-250,G-22,.6)}`;
  // Back: chapel hill and hayrack
  const k=landmark('back');
  o+=`<path d="M${k-430} ${G}Q${k-300} 262 ${k-150} ${G}Z" fill="#3f9672"/>${spruce(k-360,372,.5)}${spruce(k-220,364,.55)}<path d="M${k-312} 316V286H${k-278}V316Z" fill="#fff"/><path d="M${k-318} 288L${k-295} 262L${k-272} 288Z" fill="#6b3a2e"/>
  ${[0,1,2,3,4].map(i=>`<path d="M${k+280+i*44} ${G}V278" stroke="#6b4526" stroke-width="8"/>`).join('')}${[0,1,2,3].map(i=>`<path d="M${k+276} ${296+i*22}H${k+460}" stroke="${i%2?'#d9b24c':'#c99b33'}" stroke-width="14"/>`).join('')}<path d="M${k+256} 284L${k+368} 246L${k+480} 284Z" fill="#7a4a2c"/>`;
  // Money: reception kiosk with cream cake
  const m=landmark('money');
  o+=`<path d="M${m-420} ${G}V276H${m-180}V${G}Z" fill="#fff"/><path d="M${m-250} ${G}V276H${m-180}V${G}Z" fill="#d9e3e3"/><rect x="${m-402}" y="306" width="150" height="50" fill="#0b2f33"/>${person(m-330,332,'#0e8f97','#5b3a20')}${[0,1,2,3,4,5,6,7].map(i=>`<path d="M${m-440+i*35} 262H${m-405+i*35}V292Q${m-422+i*35} 308 ${m-440+i*35} 292Z" fill="${i%2?'#fff':'#d3261c'}"/>`).join('')}<path d="M${m-440} 246H${m-160}V264H${m-440}Z" fill="#0b2f33"/><text x="${m-300}" y="261" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">Recepcija</text><path d="M${m-416} 356H${m-240}V368H${m-416}Z" fill="#8a5a34"/>
  <path d="M${m+330} ${G}V336M${m+290} 336H${m+410}" stroke="#5b3a20" stroke-width="8"/><path d="M${m+300} 332V322H${m+396}V332ZM${m+300} 288V280H${m+396}V288Z" fill="#c98a3a"/><path d="M${m+302} 322V306H${m+394}V322Z" fill="#ffd95e"/><path d="M${m+302} 306V288H${m+394}V306Z" fill="#fff"/>`;
  // Campfire
  const f=X(LAST);
  o+=tent(f-330,1.15,'#f08a24','#b85f10')+tent(f+500,.9,'#0e8f97','#075e66');
  return o;
}
const defs=`<defs><linearGradient id="wat" x2="0" y2="1"><stop stop-color="#35c3c0"/><stop offset="1" stop-color="#077c8d"/></linearGradient></defs>`;
const box=(inner,x0=W0,x1=W1)=>`<svg viewBox="${x0} 0 ${x1-x0} 460" aria-hidden="true">${defs}${inner}</svg>`;
{
  let o='';
  for(let x=-700;x<W1;x+=230)o+=peak(x+R()*60,420,150+R()*70,'#9cc4d4','#86b3c6');
  for(let x=-600;x<W1;x+=430)o+=peak(x+R()*120,560,235+R()*110,'#7fa9bd','#638fa6',1);
  $('#far').innerHTML=box(o,-900,W1);
}
$('#world').innerHTML=box(world());
const van=`<svg viewBox="-110 0 220 460"><g class="origin-[50%_80%] animate-bob [transform-box:fill-box]" style="--w:.35"><path d="M-98 ${G+8}V${G-52}Q-98 ${G-66} -84 ${G-66}H42Q56 ${G-66} 64 ${G-54}L82 ${G-28}Q98 ${G-24} 98 ${G-10}V${G+8}Z" fill="#d3261c"/><path d="M-98 ${G-14}H98V${G+8}H-98Z" fill="#a51b13"/><path d="M-86 ${G-54}H-50V${G-28}H-86ZM-42 ${G-54}H-6V${G-28}H-42ZM2 ${G-54}H38Q46 ${G-54} 50 ${G-48}L64 ${G-28}H2Z" fill="#cdeef5"/><g transform="translate(-20 ${G-88})"><path d="M-66 10Q-66 -6 -48 -6H52Q70 -6 70 10Q70 20 52 20H-48Q-66 20 -66 10" fill="#ffb21c"/><path d="M-60 12H64Q62 20 52 20H-48Q-58 20 -60 12" fill="#d98a00"/></g></g>${[-58,58].map(x=>`<circle cx="${x}" cy="${G+10}" r="17" fill="#16262a"/><circle cx="${x}" cy="${G+10}" r="7" fill="#c6d6d5"/>`).join('')}</svg>`;
const raftArt=`<path d="M-108 -14Q-122 -40 -96 -36L-80 -14Z" fill="#ffb21c"/><path d="M108 -14Q122 -40 96 -36L80 -14Z" fill="#ffb21c"/>${[[-62,'#d3261c'],[-22,'#0e5fa8'],[20,'#d3261c'],[60,'#0e5fa8']].map(([x,c],i)=>person(x,-34,c,i%2?'#fff':'#ffe27a')+`<path d="M${x+8} -26L${x+30} 12" stroke="#5b3a20" stroke-width="4"/><path d="M${x+26} 6l10 14l-10 2z" fill="#d3261c"/>`).join('')}<path d="M-108 -14H108Q112 12 84 12H-84Q-112 12 -108 -14" fill="#ffb21c"/><path d="M-106 0H106Q102 12 84 12H-84Q-102 12 -106 0" fill="#d98a00"/>`;
const raft=`<svg viewBox="-130 0 260 460"><g class="origin-[50%_80%] animate-bob [transform-box:fill-box]"><g transform="translate(0 ${G+4})">${raftArt}</g></g><path d="M-140 ${G+16}q23 -16 47 0t47 0t47 0t47 0t47 0t47 0V${G+30}H-140Z" fill="#35c3c0"/></svg>`;
const front=$('#front');
front.append(...STOPS.map((s,i)=>h('button',{class:"sign absolute bottom-[15%] grid -translate-x-1/2 justify-items-center text-night after:h-[clamp(52px,8.5svh,98px)] after:w-2 after:bg-[linear-gradient(90deg,#8a5a34_55%,#64401f_55%)] after:content-['']",'aria-label':'Pojdi na: '+s.name,onclick:()=>go(i)},h('b',{class:"flex items-center gap-2 rounded-md bg-white px-3 pt-[7px] pb-[5px] font-extrabold whitespace-nowrap shadow-[3px_4px_0_#0b2f3340] before:-mt-0.5 before:size-[18px] before:flex-none before:rounded-full before:border-5 before:border-red before:content-[''] max-[900px]:text-[15px]"}))),h('div',{id:'ride','aria-hidden':'true',class:'absolute bottom-0 h-full transition-[left] duration-[1.6s] ease-ride [&>svg]:absolute [&>svg]:left-0 [&>svg]:h-full [&>svg]:-translate-x-1/2 [&>svg]:overflow-visible [&>svg]:transition-opacity [&>svg]:duration-500'}));
$('#ride').innerHTML=van+raft;
{const f=svg(box(`<path d="M${X(LAST)-150} ${G+4}L${X(LAST)-70} ${G-10}M${X(LAST)-150} ${G-10}L${X(LAST)-70} ${G+4}" stroke="#5b3a20" stroke-width="12" stroke-linecap="round"/><g class="origin-bottom animate-fire [transform-box:fill-box]"><path d="M${X(LAST)-146} ${G-8}Q${X(LAST)-156} ${G-46} ${X(LAST)-120} ${G-86}Q${X(LAST)-112} ${G-60} ${X(LAST)-94} ${G-54}Q${X(LAST)-68} ${G-32} ${X(LAST)-78} ${G-8}Z" fill="#ff7a1a"/><path d="M${X(LAST)-130} ${G-8}Q${X(LAST)-134} ${G-34} ${X(LAST)-112} ${G-54}Q${X(LAST)-88} ${G-28} ${X(LAST)-96} ${G-8}Z" fill="#ffe27a"/></g>${person(X(LAST)-210,G-22,'#d3261c','#5b3a20')}${person(X(LAST)-30,G-22,'#0e5fa8','#8a5a34')}${person(X(LAST)+10,G-22,'#1c6b52','#23190a')}`));f.style.cssText='position:absolute;left:0;top:0;pointer-events:none';front.prepend(f)}

/* ------------------------------------------------ camera */
function camera(){
  const sc=$('#scene'),s=sc.clientHeight/460,mid=sc.clientWidth/2,x=X(at);
  $('#world').style.transform=front.style.transform=`translate3d(${mid-(x-W0)*s}px,0,0)`;
  $('#far').style.transform=`translate3d(${-(300+at*260)*s}px,0,0)`;
  document.querySelectorAll('.sign').forEach((b,i)=>{
    b.hidden=page===null||page===SENT||sc.clientHeight<194||(i===LAST&&sc.clientWidth<600);
    const offset=i===LAST?345:170;
    const edge=mid-b.offsetWidth/2-8;
    b.style.left=(X(i)-W0)*s+Math.min(offset*s,edge)+'px';
  });
  $('#ride').style.left=(x-(at===LAST?-190:40)-W0)*s+'px';
  const [v,r]=$('#ride').children,w=STOPS[at].id==='river';v.style.opacity=w?0:1;r.style.opacity=w?1:0;
  sc.style.backgroundColor=STOPS[at].sky;
  const dusk=at>=LAST-3,night=at===LAST;
  $('#sun').style.cssText=`left:${[12,24,38,52,68,80,86,90][at]}%;top:${[42,26,14,10,24,44,61,110][at]}%;background:${dusk?'#ffdf8a':'#fff3b8'}`;
  $('#stars').style.opacity=night?.9:0;$('#night').style.opacity=night?.58:at===LAST-1?.25:at===LAST-2?.12:0;$('#glow').style.opacity=night?.05:1;
  $('#title').classList.toggle('text-white!',night);
}
function water(){
  const w=stop('river').cls||2,amp=3+w*3.4,a=landmark('river')-420,n=13;let o='';
  for(let r=0;r<3;r++){let d=`M${a-80} ${G+2+r*22}`;for(let i=0;i<n;i++)d+=`q20 ${-amp} 40 0t40 0`;o+=`<path class="animate-flow" style="animation-duration:${4.6-w*.55+r*.4}s" d="${d}" fill="none" stroke="#fff" stroke-width="${3+w*.7}" stroke-linecap="round" opacity="${.75-r*.18}" stroke-dasharray="${40+w*14} 34"/>`}
  $('#flow').innerHTML=o;$('#ride').style.setProperty('--w',w*.8);
}
const signs=()=>document.querySelectorAll('.sign b').forEach((b,i)=>{const c=stop(STOPS[i].id).cls;b.replaceChildren(STOPS[i].name,...(c?[h('i',{class:'rounded bg-red px-[7px] pt-px text-white not-italic'},CLASSES[c-1][0])]:[]))});
const touched=s=>{const r=stop(s.id);return !!r.cls||Object.values(r.a).some(v=>v&&v.length)};
const rail=()=>$('#rail').replaceChildren(...STOPS.map((s,i)=>h('li',{class:'flex-[1_0_auto]'},h('button',{id:'to-'+s.id,class:'min-h-13 w-full px-3 py-1 font-semibold whitespace-nowrap not-aria-[current=step]:hover:bg-white/12 aria-[current=step]:bg-white aria-[current=step]:font-extrabold aria-[current=step]:text-deep'+(touched(s)?" done after:content-['_✓']":''),'aria-current':i===at?'step':undefined,onclick:()=>go(i)},s.name))));

/* ------------------------------------------------ panel */
const button = (label, onclick, classes = SECONDARY) =>
  h('button', { type: 'button', class: classes, onclick }, label);
const eyebrow = (text) =>
  h('p', { class: 'mb-2 text-sm font-extrabold tracking-widest text-on uppercase' }, text);
const heading = (text) => h('h2', { class: H2 }, text);

function notes(s) {
  const id = s.id + '-notes';
  const input = h('textarea', { id, rows: 4, class: FIELD });
  const list = h('ul', { class: 'mt-4 grid list-disc gap-2 pl-5 empty:hidden', 'aria-label': 'Opombe' });
  const status = h('span', { role: 'status', class: 'text-sm font-bold text-on' });
  const items = stop(s.id).a.notes ?? [];
  input.value = stop(s.id).a.noteDraft ?? '';

  function update() {
    const r = stop(s.id);
    const saved = put('stop-' + s.id, { ...r, a: { ...r.a, notes: items, noteDraft: input.value } });
    status.textContent = saved ? 'Shranjeno' : 'Ni shranjeno';
    render();
    rail();
  }
  function render() {
    list.replaceChildren(...items.map((text, i) => {
      const remove = button('Odstrani', () => {
        items.splice(i, 1);
        update();
      }, 'min-h-11 text-sm font-bold text-on underline');
      remove.setAttribute('aria-label', 'Odstrani opombo ' + (i + 1));
      return h('li', { class: 'border-t border-line pt-3' },
        h('div', { class: 'flex items-start justify-between gap-3' },
          h('span', { class: 'min-w-0 pt-2 wrap-anywhere whitespace-pre-wrap' }, text), remove));
    }));
    save.disabled = !input.value.trim();
  }
  const save = button('Shrani opombo', () => {
    const text = input.value.trim();
    if (!text) return;
    items.push(text);
    input.value = '';
    update();
  }, 'min-h-11 rounded-lg bg-on px-4 py-2 font-bold text-onink disabled:opacity-50');
  input.oninput = () => {
    save.disabled = !input.value.trim();
    status.textContent = '';
    answer(s.id, 'noteDraft', input.value);
  };
  render();
  return h('aside', { class: 'rounded-xl bg-wash p-4 sm:p-5' },
    h('label', { for: id, class: 'block ' + H3 }, 'Bi še kaj dodal?'), input,
    h('div', { class: 'mt-3 flex flex-wrap items-center justify-end gap-3' }, status, save), list);
}

function question(s, q, matrix = false) {
  const cur = () => stop(s.id).a[q.id],
    id = s.id + '-' + q.id;
  const title = h('h3', { id: id + '-h', class: matrix ? 'font-bold' : H3 }, q.q);
  if (q.type === 'text') {
    const t = h('textarea', {
      id,
      rows: 2,
      class: FIELD,
      'aria-labelledby': title.id,
      oninput: () => answer(s.id, q.id, t.value),
    });
    t.value = cur() || '';
    return h('div', { class: 'mb-6' }, title, t);
  }
  const many = q.type === 'many';
  if (many)
    title.append(
      h('span', { class: 'ml-2 inline-block text-sm font-normal text-soft' }, 'Lahko izbereš več.'),
    );
  const on = (o) => (many ? (cur() || []).includes(o) : cur() === o);
  const btns = q.o.map((o) => {
    const b = button(
      o,
      () => {
        if (many) {
          const c = cur() || [];
          answer(s.id, q.id, c.includes(o) ? c.filter((x) => x !== o) : [...c, o]);
        } else answer(s.id, q.id, cur() === o ? '' : o);
        btns.forEach((b, i) => b.setAttribute('aria-pressed', on(q.o[i])));
        rail();
      },
      'min-h-11 scroll-mt-16 border-2 border-line py-1 font-semibold hover:border-on aria-pressed:border-on aria-pressed:bg-on aria-pressed:text-onink ' +
        (matrix ? 'rounded-lg px-1 text-sm leading-tight' : 'rounded-full px-4'),
    );
    b.setAttribute('aria-pressed', on(o));
    return b;
  });
  return h(
    'div',
    { class: matrix ? 'grid items-center gap-2 border-b border-line py-3 md:grid-cols-[1fr_1.7fr]' : 'mb-6' },
    title,
    h(
      'div',
      {
        class: matrix ? 'grid grid-cols-3 gap-1.5' : 'flex flex-wrap gap-2',
        role: 'group',
        'aria-labelledby': title.id,
      },
      btns,
    ),
  );
}

function priorities(s) {
  return h(
    'section',
    {},
    heading('Prioritete'),
    question(s, WISHES),
    question(s, LAST_WORD),
  );
}

function finish() {
  const msg = h('p', { role: 'status', class: 'mt-3 font-semibold' });
  const send = button(
    'Pošlji',
    async () => {
      send.disabled = true;
      msg.textContent = 'Pošiljam …';
      const text = summary();
      try {
        const response = await fetch('/api/send', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text }),
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error();
        if (page === LAST && text === summary()) go(SENT);
        else undo('Poslano. Če si vmes kaj spremenil, mi pošlji še enkrat.');
      } catch {
        msg.textContent =
          'Ni šlo skozi. Odgovori so še tu. Poskusi še enkrat ali pa odpri Povzetek in shrani datoteko.';
      } finally {
        send.disabled = false;
      }
    },
    PRIMARY,
  );
  return h(
    'footer',
    { class: 'mt-7 border-t border-line pt-5' },
    h('div', { class: 'mt-4 flex flex-wrap items-center gap-3' },
      button('Nazaj', () => go(LAST - 1)),
      button('Poglej povzetek', showSummary),
      h('div', { class: 'ml-auto max-sm:w-full max-sm:[&>button]:w-full' }, send),
    ),
    msg,
  );
}

function welcome() {
  return h(
    'section',
    { class: 'mx-auto max-w-[50ch] space-y-5 text-lg' },
    eyebrow('Dan na reki'),
    heading('Yo'),
    h('p', {}, 'Preden se dobiva, me zanima, kako pri vas poteka en dan na reki. Začniva pri prvi rezervaciji in poglejva, kje ti gre največ časa in živcev.'),
    h('p', {}, 'Kakšno vprašanje lahko tudi preskočiš. Pošlješ pa na koncu.'),
    button(
      resumePage === SENT ? 'Poglej poslane odgovore' : resumePage === null ? 'Pa začniva' : 'Nadaljuj',
      () => go(resumePage === SENT ? LAST : (resumePage ?? 0)),
      PRIMARY,
    ),
  );
}

function thanks() {
  return h(
    'section',
    { class: 'mx-auto max-w-[54ch] space-y-4 text-lg' },
    eyebrow('Odgovori poslani'),
    heading('To je to, Blaž. Hvala!'),
    h(
      'p',
      {},
      'Jutri mi samo še pokaži, kako za en konkreten dan uporabljaš Google Sheets, Google Koledar in Regiondo. Bova hitro videla, kje se da največ naredit.',
    ),
    h('p', { class: 'font-bold' }, 'Se vidiva jutri!'),
    button('Nazaj k odgovorom', () => go(LAST)),
  );
}

const wild=s=>{
  const btns=CLASSES.map(([n,t],i)=>h('button',{type:'button',class:'group grid min-w-0 grid-cols-1 content-start justify-items-center rounded-lg border-2 border-line px-1 pt-2 pb-1.5 text-[13px]/[1.2] hover:border-red aria-pressed:border-red aria-pressed:bg-red aria-pressed:text-white','aria-label':`Stopnja ${n}, ${t}`,'aria-pressed':String(stop(s.id).cls===i+1),onclick:()=>{
    const r=stop(s.id);put('stop-'+s.id,{a:r.a,cls:r.cls===i+1?0:i+1});btns.forEach((b,j)=>b.setAttribute('aria-pressed',stop(s.id).cls===j+1));signs();rail();if(s.id==='river')water()}},
    svg(`<svg viewBox="0 0 100 30" aria-hidden="true" class="h-[30px] w-full text-water group-aria-pressed:text-white"><path d="M2 15q12 ${-3-i*5} 24 0t24 0t24 0t24 0" fill="none" stroke="currentColor" stroke-width="${3+i*.7}" stroke-linecap="round"/></svg>`),h('strong',{class:'text-2xl/[1.2] font-black'},n),h('span',{class:'max-[560px]:text-[11px]'},t)));
  return h('div',{class:'mt-6 mb-5'},h('h3',{class:H3},s.rating),h('div',{class:'wild grid grid-cols-5 gap-1.5'},btns));
};
function panel() {
  const s = STOPS[at],
    m = $('#panel');
  if (page === SENT) return m.replaceChildren(thanks());
  const ask = h(
    'section',
    {},
    eyebrow(s.time),
    heading(s.ask),
    s.message
      ? h(
          'blockquote',
          {
            class:
              'mb-6 w-fit max-w-[42ch] rounded-2xl rounded-bl-none bg-[#a6e3b4] px-4 py-3 font-semibold text-night',
            lang: 'en',
          },
          s.message,
        )
      : null,
    s.intro ? h('p', { class: 'mb-3 max-w-[58ch]' }, s.intro) : null,
    s.qs.map((q) => question(s, q, s.id === 'ai')),
    at === LAST ? priorities(s) : wild(s),
  );
  m.replaceChildren(
    h(
      'div',
      { class: 'grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:gap-9' },
      ask,
      notes(s),
    ),
  );
  if (at === LAST) {
    m.prepend(
      h(
        'section',
        { class: 'mb-7 overflow-hidden rounded-xl bg-deep px-4 pt-4 text-white' },
        h('h2', { id: 'runh', class: 'text-lg font-extrabold' }),
        svg('<svg id="prof" role="img" aria-labelledby="runh" class="h-48 w-full"></svg>'),
      ),
    );
    profile();
    ride();
    m.append(finish());
    return;
  }
  const back = button('Nazaj', () => go(page - 1), SECONDARY + ' disabled:opacity-40');
  back.disabled = page === 0;
  m.append(
    h(
      'footer',
      {
        class:
          'mt-7 flex items-center justify-between gap-2 border-t border-line pt-5 max-sm:[&>button]:px-3 max-sm:[&>button]:text-base',
      },
      back,
      button('Naprej: ' + STOPS[page + 1].name, () => go(page + 1), PRIMARY),
    ),
  );
}

/* ------------------------------------------------ the river they described */
const NUM=STOPS.slice(0,LAST);
function profile(){
  const el=$('#prof');if(!el)return;
  const w=el.clientWidth||900,H=el.clientHeight||240,base=H-46,step=w/NUM.length,top=n=>(base-96)*(n/5);
  const cls=NUM.map(s=>stop(s.id).cls||0),max=Math.max(...cls);
  let d=`M0 ${base}`;NUM.forEach((_,i)=>{const x=i*step,y=base-top(cls[i])-4;d+=`C${x+step*.28} ${base} ${x+step*.3} ${y} ${x+step*.5} ${y}S${x+step*.72} ${base} ${x+step} ${base}`});
  const small=w<640;
  el.setAttribute('viewBox',`0 0 ${w} ${H}`);
  el.innerHTML=`<path d="${d}V${H}H0Z" fill="#075e66"/><path id="crest" d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>${NUM.map((s,i)=>`<text x="${(i+.5)*step}" y="${H-14}" text-anchor="middle" fill="#fff" font-size="${small?11:17}" font-weight="700">${small?['Rez.','Plan','Pick-up','Reka','Nazaj','Denar','AI'][i]:s.name}</text>${cls[i]?`<text x="${(i+.5)*step}" y="${Math.min(base+16,base-top(cls[i])+34)}" text-anchor="middle" fill="${cls[i]===max?'#ffe27a':'#fff'}" font-size="24" font-weight="900">${CLASSES[cls[i]-1][0]}</text>`:''}`).join('')}<g id="boat"><g transform="scale(${small?.32:.5})">${raftArt}</g></g>`;
  const worst=NUM.filter((_,i)=>max&&cls[i]===max).map(s=>s.name);
  $('#runh').textContent=!max?'Tvoja reka':worst.length===1?`Najbolj divji del: ${worst[0]}, stopnja ${CLASSES[max-1][0]}`:worst.length===NUM.length?`Vsa reka ima stopnjo ${CLASSES[max-1][0]}`:`Najbolj divji deli: ${worst.slice(0,-1).join(', ')} in ${worst.at(-1)}, stopnja ${CLASSES[max-1][0]}`;
  boat(.012);
}
function boat(t){const c=$('#crest'),b=$('#boat');if(!c||!b)return;const L=c.getTotalLength(),p=c.getPointAtLength(L*t),q=c.getPointAtLength(Math.min(L,L*t+8));b.setAttribute('transform',`translate(${p.x} ${p.y-6}) rotate(${Math.max(-38,Math.min(38,Math.atan2(q.y-p.y,q.x-p.x)*57.3))})`)}
let raf;
function ride() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now();
  function frame(now) {
    const progress = (Math.max(0, now - start) % 7000) / 7000;
    boat(.012 + progress * .973);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
}

/* ------------------------------------------------ travel, undo, summary */
function go(i) {
  page = i;
  at = Math.min(LAST, Math.max(0, page));
  try {
    localStorage.setItem(KEY + '-page', STOPS[page]?.id ?? 'sent');
  } catch {}
  const traveling = page !== SENT;
  $('nav').hidden = !traveling;
  $('#front').inert = !traveling;
  $('#prev').disabled = page === 0;
  $('#next').disabled = page === LAST;
  $('#progress').replaceChildren(
    at + 1 + ' od ' + STOPS.length,
    h('span', { class: 'ml-2 lg:hidden' }, STOPS[at].name),
  );
  cancelAnimationFrame(raf);
  camera();
  rail();
  panel();
  const b = $('#to-' + STOPS[at].id),
    l = $('#rail');
  l.scrollLeft = b.offsetLeft - l.clientWidth / 2 + b.offsetWidth / 2 - l.offsetLeft;
  $('#panel').focus({ preventScroll: true });
  scrollTo({ top: 0 });
}

function undo(text,fn){const t=$('#toast');t.querySelector('span').textContent=text;const b=t.querySelector('button');b.textContent=fn?'Razveljavi':'V redu';b.onclick=()=>{t.hidden=true;fn?.()};t.hidden=false;clearTimeout(undo.t);undo.t=setTimeout(()=>t.hidden=true,7000)}
function summary() {
  const o = [
    'Adventure Rafting: odgovori',
    new Date().toLocaleDateString('sl-SI', { day: 'numeric', month: 'long', year: 'numeric' }),
    '',
  ];
  for (const s of STOPS) {
    const r = stop(s.id);
    o.push(
      s.name.toUpperCase() +
        (r.cls ? ` (stopnja ${CLASSES[r.cls - 1][0]}, ${CLASSES[r.cls - 1][1].toLowerCase()})` : ''),
    );
    for (const q of s === STOPS[LAST] ? [...s.qs, WISHES, LAST_WORD] : s.qs) {
      if (q === WISHES) o.push('PRIORITETE');
      const v = r.a[q.id];
      o.push(`- ${q.q} ${v && v.length ? (Array.isArray(v) ? v.join(', ') : v) : '(brez odgovora)'}`);
    }
    if (r.a.notes?.length) o.push('Opombe:', ...r.a.notes.map((text) => '- ' + text));
    o.push('');
  }
  return o.join('\n');
}

function showSummary(){$('#out').textContent=summary();$('#copy').textContent='Kopiraj besedilo';$('#wipe').textContent='Izbriši odgovore';$('#dlg').showModal()}
$('#close').onclick=()=>$('#dlg').close();
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#out').textContent);$('#copy').textContent='Kopirano'}catch{const r=document.createRange();r.selectNodeContents($('#out'));getSelection().removeAllRanges();getSelection().addRange(r);$('#copy').textContent='Izbrano. Pritisni Ctrl+C'}};
$('#file').onclick=()=>{const a=h('a',{href:URL.createObjectURL(new Blob(['\ufeff'+summary()],{type:'text/plain'})),download:'adventure-rafting.txt'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
$('#wipe').onclick=e=>{const b=e.currentTarget;if(b.textContent!=='Res počistim vse?'){b.textContent='Res počistim vse?';return}
  const old=rec,previous=page;
  rec={};keep();$('#dlg').close();signs();water();go(0);
  undo('Odgovori izbrisani',()=>{rec=old;keep();signs();water();go(previous)})};
$('#prev').onclick=()=>go(page-1);$('#next').onclick=()=>go(page+1);
addEventListener('keydown',e=>{
  if($('nav').hidden||/^(INPUT|TEXTAREA)$/.test(e.target.tagName)||$('#dlg').open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowRight'&&page<LAST)go(page+1);
  if(e.key==='ArrowLeft'&&page>0)go(page-1);
});
const ro=new ResizeObserver(()=>{camera();profile()});ro.observe($('#scene'));

signs();
water();
$('#front').inert = true;
camera();
$('#panel').replaceChildren(welcome());
