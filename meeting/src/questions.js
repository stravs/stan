const one = (id, q, ...o) => ({ id, q, type: 'one', o });
const many = (id, q, ...o) => ({ id, q, type: 'many', o });
const text = (id, q) => ({ id, q, type: 'text' });

export const STOPS = [
  {
    id: 'booking', name: 'Rezervacija', sky: '#a9dcec', time: 'Petek, 21:37',
    rating: 'Kako divje so rezervacije?',
    ask: 'Ravno se usedeš na kavč. Zapiska WhatsApp.',
    message: 'Hi! We’re a family of five. Can we go rafting tomorrow?',
    qs: [
      one('check', 'Kam najprej pogledaš, če jih lahko vzameš?', 'Regiondo', 'Google Koledar', 'Google Sheets', 'Pokličem nekoga', 'Vem na pamet'),
      one('places', 'Regiondo pravi, da imaš še pet mest. A jih res imaš?', 'Vedno', 'Ponavadi', 'Ne nujno'),
      one('hold', 'Družina se mora še malo zmenit. Kaj narediš?', 'Nič', 'Zabeležim povpraševanje', 'Držim jim mesta', 'Odvisno od situacije'),
      many('entry', 'Potrdijo. Kam vse moraš zdaj vpisat rezervacijo?', 'Regiondo', 'Google Sheets', 'Google Koledar', 'WhatsApp', 'Še kam drugam'),
      one('repeat', 'Kako pogosto moraš isti podatek vpisat na več mest?', 'Skoraj nikoli', 'Občasno', 'Vsak dan', 'Pri skoraj vsaki rezervaciji'),
    ],
  },
  {
    id: 'planning', name: 'Načrt', sky: '#8fd0ea', time: 'Petek, 22:00',
    rating: 'Kako divje je načrtovanje dneva?',
    ask: 'Jutri bo pestro. Rafting, canyoning in še ena privat skupina.',
    qs: [
      many('ready', 'Kaj moraš imet urejeno, preden greš lahko mirno spat?', 'Vodnike', 'Voznike', 'Kombije', 'Pick-upe', 'Opremo', 'Podatke gostov', 'Plačila', 'Razpored aktivnosti'),
      many('limit', 'Česa ti v sezoni najhitreje zmanjka?', 'Vodnikov', 'Voznikov', 'Kombijev', 'Čolnov', 'Opreme', 'Časa', 'Živcev'),
      many('shared', 'A si rafting in canyoning kdaj hodita v zelje?', 'Isti vodniki', 'Isti vozniki', 'Isti kombiji', 'Ista oprema', 'Ne, sta čisto ločena'),
      many('staff', 'Kako veš, kdo jutri dela in kdo ima frej?', 'Stalen urnik', 'Google Koledar', 'WhatsApp', 'Google Sheets', 'Sproti se zmenimo', 'Vem na pamet'),
      one('private', 'Še en klic. Jutri bi prišla privat skupina 15 ljudi. Kako hitro jim lahko rečeš ja ali ne?', 'V desetih sekundah', 'V par minutah', 'Moram malo preračunat', 'Moram prej par ljudi poklicat'),
    ],
  },
  {
    id: 'pickup', name: 'Pick-up', sky: '#7ec9ea', time: 'Sobota, 7:30',
    rating: 'Kako divji so pick-upi?',
    ask: 'Eni so v hotelu, drugi v kampu, tretji pa še sami ne vejo, kje so.',
    qs: [
      one('nine', 'Če piše rafting ob devetih, kaj to pomeni?', 'Začnemo pobirat goste', 'Odhod z Bleda', 'Zbor gostov', 'Začetek na reki'),
      many('timing', 'Kako določite uro pick-upa?', 'Glede na lokacijo', 'Glede na ostale goste', 'Vedno enako', 'Voznik določi', 'Vsakič posebej'),
      one('notify', 'Kdaj gost izve, kdaj ga pridete iskat?', 'Ob rezervaciji', 'Dan prej', 'Zjutraj', 'Ko je razpored narejen'),
      many('driver', 'Danes vozim jaz. Kaj moram vedet, da te ne kličem vsakih pet minut?', 'Koga poberem', 'Kje', 'Kdaj', 'Koliko ljudi', 'Telefonsko številko', 'Vrstni red postankov', 'Posebnosti'),
    ],
  },
  {
    id: 'river', name: 'Na vodi', sky: '#6cc3ea', time: 'Sobota, 9:00',
    rating: 'Kako divje je na vodi?',
    ask: 'Skoraj vsi so tu. Eden je doma pozabil kopalke, drugi je pripeljal še prijatelja.',
    qs: [
      many('details', 'Katere podatke rabiš za vsakega gosta?', 'Ime', 'Starost', 'Višino', 'Težo', 'Številko čevljev', 'Znanje plavanja', 'Podpisano izjavo'),
      one('missing', 'Kako pogosto moraš goste še lovit za manjkajočimi podatki?', 'Redko', 'Par dni na teden', 'Vsak dan', 'Skoraj pri vsaki rezervaciji prek GetYourGuide ali Viatorja'),
      one('gear', 'Bi ti zjutraj prav prišel že pripravljen seznam opreme za vsak izlet?', 'Zelo', 'Mogoče', 'To že imamo', 'Ne rabim'),
      many('van', 'Kaj počne kombi, ko so gostje na vodi?', 'Čaka', 'Gre na cilj', 'Gre po naslednjo skupino', 'Opravlja druge prevoze'),
      one('both', 'A vodniki tudi vozijo?', 'Ne', 'Včasih', 'Večinoma', 'Vedno'),
    ],
  },
  {
    id: 'back', name: 'Nazaj na Bled', sky: '#f6c98d', time: 'Sobota, 12:30',
    rating: 'Kako divja je vrnitev na Bled?',
    ask: 'Vodnik kliče. Zamujajo pol ure. Naslednja skupina že čaka.',
    qs: [
      many('change', 'Kako ekipa izve, da se je plan spremenil?', 'WhatsApp', 'Telefon', 'Google Koledar', 'Google Sheets', 'Vsakemu posebej povem'),
      one('frequency', 'Kako pogosto se plan spremeni, ko je dan že v teku?', 'Redko', 'Par dni na sezono', 'Skoraj vsak dan', 'Kakšen plan?'),
      many('weather', 'Zaradi previsoke vode jutri vse odpade. Kaj moraš zdaj uredit?', 'Obvestit goste', 'Prestavit rezervacije', 'Vrnit denar', 'Zapret termine', 'Obvestit ekipo', 'Obvestit partnerje'),
      text('story', 'Se spomniš kakšnega dne iz lanske sezone, ko je šlo res vse narobe? Me zanima zgodba.'),
    ],
  },
  {
    id: 'money', name: 'Denar', sky: '#ee9f78', time: 'Sobota, 19:30',
    rating: 'Kako divje je pri obračunih?',
    ask: 'Gostje so zadovoljni, oprema se suši. Zdaj pa še Google Sheets.',
    qs: [
      many('sheet', 'Vem, da zaradi financ še vedno rabiš Google Sheets. Kaj vse vodiš tam?', 'Prodajne cene', 'Provizije', 'Popuste', 'Plačila', 'Dolgove', 'Stroške', 'Neto prihodke', 'Obračune partnerjev'),
      many('partners', 'A imajo hoteli in agencije vsak svojo računico?', 'Vsi enako', 'Različne provizije', 'Različne cene', 'Vsak je zgodba zase'),
      many('wages', 'Kako obračunavate delo vodnikov in voznikov?', 'Na izlet', 'Na uro', 'Na gosta', 'Na dan', 'Mesečno', 'Kombinacija'),
      many('reports', 'Kaj bi najraje videl z enim klikom?', 'Koliko smo danes zaslužili', 'Kdo še ni plačal', 'Katera aktivnost največ prinese', 'Kateri partner se najbolj splača', 'Koliko gre za provizije', 'Primerjavo z lansko sezono', 'Zasedenost terminov'),
    ],
  },
  {
    id: 'ai', name: 'AI', sky: '#e49991', time: 'Sobota, 20:00',
    rating: 'Kako divje je trenutno s sporočili gostov?',
    ask: 'Telefon še kar piska. Kaj bi prepustil AI-ju?',
    intro: 'Predstavljaj si, da imaš novega sodelavca, ki govori vse jezike, dela tudi ponoči in se nikoli ne naveliča odgovarjat na ista vprašanja, ampak zna bit pa čista budala :)',
    qs: [
      'Odgovori na vprašanja gostov', 'Preveri prosta mesta', 'Pošlje ponudbo',
      'Potrdi rezervacijo', 'Pobere manjkajoče podatke', 'Sporoči uro pick-upa',
      'Prestavi rezervacijo', 'Odpove rezervacijo', 'Vrne denar', 'Odgovori na pritožbo',
    ].map((task, i) => one(`ai-${i}`, task, 'Naj naredi sam', 'Naj me prej vpraša', 'Raje naredim sam')),
  },
  {
    id: 'fire', name: 'Na piru', sky: '#16305c', time: 'Konec dneva',
    ask: 'Telefon je končno tiho. Čas za eno pivo.',
    qs: [
      text('sheet', 'Če ti jutri vzamem Google Sheets, kaj boš najbolj pogrešal?'),
      text('calendar', 'Kaj pa če ti vzamem še Google Koledar?'),
      text('chore', 'Kaj v sezoni delaš vsak dan, pa si vsakič misliš, da je to res brez veze?'),
      one('holiday', 'Za tri dni sredi julija greš na dopust in ugasneš telefon. Kaj se zgodi?', 'Vse normalno laufa', 'Malo me bodo pogrešali', 'Telefon bo eksplodiral', 'Kakšen dopust julija?'),
    ],
  },
];

export const WISHES = text('wishes', 'Če ti do naslednje sezone lahko zrihtam samo tri stvari, katere naj bodo?');
export const LAST_WORD = text('extra', 'A je še kaj takega, česar te sploh nisem vprašal, pa bi te moral?');
