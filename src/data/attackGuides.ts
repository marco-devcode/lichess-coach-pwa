import { Chess } from 'chess.js';

export interface AttackStep {
  san: string;
  uci: string;
  from: string;
  to: string;
  fenAfter: string;
  tip: string;
  arrowColor?: 'green' | 'red' | 'blue';
}

export interface AttackGuide {
  id: string;
  title: string;
  subtitle: string;
  badge: 'Fondamentali' | 'Sacrificio' | 'Strategia' | 'Tattica';
  attackerColor: 'w' | 'b';
  principles: string[];
  checklist: string[];
  startFen: string;
  steps: AttackStep[];
}

interface RawAttackGuide {
  id: string;
  title: string;
  subtitle: string;
  badge: 'Fondamentali' | 'Sacrificio' | 'Strategia' | 'Tattica';
  attackerColor: 'w' | 'b';
  principles: string[];
  checklist: string[];
  startFen: string;
  steps: Array<{ san: string; tip: string; arrowColor?: 'green' | 'red' | 'blue' }>;
}

const RAW_GUIDES: RawAttackGuide[] = [
  {
    id: 'golden-rules-attack',
    title: 'Le 4 Regole d\'Oro per Costruire un Attacco',
    subtitle: 'Come preparare il terreno prima di lanciare il colpo decisivo sul Re.',
    badge: 'Fondamentali',
    attackerColor: 'w',
    principles: [
      '1. Stabilizza o chiudi il centro: non attaccare sul fianco se l\'avversario puo contrattaccare al centro.',
      '2. Crea superiorita numerica: porta almeno 3-4 pezzi nella zona del Re prima di sacrificare.',
      '3. Apri linee (colonne o diagonali) con spinte di pedoni o cambi mirati.',
      '4. Elimina o devia i difensori chiave (soprattutto il Cavallo in f6 / f3).',
    ],
    checklist: [
      'Il mio Re e al sicuro (arroccato)?',
      'Il centro e sotto controllo?',
      'Ho piu attaccanti dei difensori sul lato del Re?',
    ],
    // Italian-style middlegame: White prepares Bg5 / Qd2 / Bh6 or f4-f5
    startFen: 'r1bq1rk1/pppn1ppp/3bpn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 9',
    steps: [
      {
        san: 'Re1',
        tip: 'Prima di attaccare, migliora tutti i pezzi: la Torre viene al centro per sostenere la spinta e4.',
        arrowColor: 'green',
      },
      {
        san: 'c6',
        tip: 'Il Nero consolida d5 sull\'altro lato.',
        arrowColor: 'blue',
      },
      {
        san: 'e4',
        tip: 'Rompi al centro al momento giusto: apri diagonali per entrambi gli Alfieri!',
        arrowColor: 'green',
      },
      {
        san: 'dxe4',
        tip: 'Il Nero apre il centro.',
        arrowColor: 'blue',
      },
      {
        san: 'Nxe4',
        tip: 'Il Cavallo salta al centro pronti a collaborare sull\'ala di Re.',
        arrowColor: 'green',
      },
      {
        san: 'Nxe4',
        tip: 'Il Nero cambia un difensore chiave.',
        arrowColor: 'blue',
      },
      {
        san: 'Bxe4',
        tip: 'Ora l\'Alfiere e centralizzato e punta su h7 insieme a Dd3 o Cg5!',
        arrowColor: 'green',
      },
    ],
  },
  {
    id: 'greek-gift',
    title: 'Il Dono Greco (Bxh7+!)',
    subtitle: 'Il sacrificio classico d\'Alfiere che demolisce l\'arrocco corto.',
    badge: 'Sacrificio',
    attackerColor: 'w',
    principles: [
      'L\'Alfiere bianco punta su h7, il Cavallo puo saltare in g5+ e la Donna puo raggiungere h5.',
      'Il Nero NON deve avere un Cavallo in f6 o f8 a difendere h7.',
      'La casa g5 deve essere libera o controllata dall\'Alfiere c1 per sostenere Cg5+.',
      'Dopo Rxh7 Cg5+, se il Re torna in g8 segue Dh5 con attacco imparabile su h7 e f7.',
    ],
    checklist: [
      'Nessun Cavallo nero in f6?',
      'Il Cavallo puo andare in g5 con scacco?',
      'La Donna puo arrivare su h5?',
    ],
    startFen: 'r1bq1rk1/pppn1ppp/4p3/3p4/1b1P4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 9',
    steps: [
      {
        san: 'Bxh7+',
        tip: 'Il Dono Greco! Sacrifichi l\'Alfiere per esporre il Re nero.',
        arrowColor: 'red',
      },
      {
        san: 'Kxh7',
        tip: 'Il Nero accetta il sacrificio.',
        arrowColor: 'blue',
      },
      {
        san: 'Ng5+',
        tip: 'Scacco chiave! L\'Alfiere c1 protegge il Cavallo in g5.',
        arrowColor: 'green',
      },
      {
        san: 'Kg8',
        tip: 'Se il Re scappa indietro in g8 (se Kg6 segue Dg4 o h4)...',
        arrowColor: 'blue',
      },
      {
        san: 'Qh5',
        tip: 'La Donna entra in h5 minacciando Dh7# immediato! Il Nero e costretto a cedere materiale o subire matto.',
        arrowColor: 'green',
      },
      {
        san: 'Re8',
        tip: 'Il Nero cerca di creare una via di fuga al Re su f8.',
        arrowColor: 'blue',
      },
      {
        san: 'Qxf7+',
        tip: 'Catturi f7 con scacco continuando l\'attacco vincente!',
        arrowColor: 'green',
      },
    ],
  },
  {
    id: 'opposite-castling-storm',
    title: 'Arrocchi Eterogenei e Tempesta di Pedoni',
    subtitle: 'Quando i Re sono su lati opposti, vince chi arriva prima ad aprire le colonne.',
    badge: 'Strategia',
    attackerColor: 'w',
    principles: [
      'Con Re bianco in c1 e Re nero in g8, spingere i pedoni davanti al tuo Re non lo indebolisce!',
      'Usa il "gancio" (es. h4-h5 contro g6 o h6) per aprire la colonna h alla Torre.',
      'Cambia l\'Alfiere in fianchetto (g7) giocando Ae3-Ah6 per togliere il miglior difensore.',
      'Non perdere tempi in mosse passive: ogni tempo conta in una corsa tra attacchi.',
    ],
    checklist: [
      'I Re sono su lati opposti?',
      'Sto spingendo i pedoni verso il Re nemico (h4-h5 / g4)?',
      'Le mie Torri sono gia dietro i pedoni che avanzano?',
    ],
    startFen: 'r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 2 10',
    steps: [
      {
        san: 'h4',
        tip: 'Inizia subito la tempesta di pedoni verso l\'arrocco nero (la Torre in h1 la sostiene)!',
        arrowColor: 'green',
      },
      {
        san: 'Rc8',
        tip: 'Il Nero prepara il suo controgioco sulla colonna c.',
        arrowColor: 'blue',
      },
      {
        san: 'h5',
        tip: 'Attacchi il "gancio" g6 per aprire la colonna h.',
        arrowColor: 'green',
      },
      {
        san: 'Nxh5',
        tip: 'Se il Nero cattura, apre da solo la colonna alla tua Torre...',
        arrowColor: 'blue',
      },
      {
        san: 'g4',
        tip: 'Attacchi il Cavallo guadagnando un altro tempo e aprendo ancora di piu il Re!',
        arrowColor: 'green',
      },
      {
        san: 'Nf6',
        tip: 'Il Cavallo torna indietro.',
        arrowColor: 'blue',
      },
      {
        san: 'Bh6',
        tip: 'Proponi il cambio dell\'Alfiere g7, il pilastro difensivo del Re nero!',
        arrowColor: 'green',
      },
    ],
  },
  {
    id: 'destroy-king-shield',
    title: 'Demolire lo Scudo di Pedoni',
    subtitle: 'Come colpire f7, g7 e h7 quando un difensore viene distratto o eliminato.',
    badge: 'Tattica',
    attackerColor: 'w',
    principles: [
      'Lo scudo di pedoni f7-g7-h7 e forte solo finche nessun pezzo riesce a forarlo.',
      'Attacca un punto due volte (batteria Donna + Alfiere) per costringere il Nero a spingere g6 o h6.',
      'Ogni spinta di pedone davanti al Re crea "buchi" permanenti (case scure f6/h6 dopo g6).',
      'Sfrutta le inchiodature sul pedone g7 o f7 per rendere reale la cattura di pezzi.',
    ],
    checklist: [
      'L\'avversario ha spinto g6 o h6 indebolendo le case?',
      'Posso piazzare un Alfiere o una Donna nei buchi creati?',
      'C\'e un sacrificio di Torre o Alfiere che distrugge lo scudo?',
    ],
    startFen: 'r2q1rk1/ppp2ppp/2n1b3/3p4/3P4/2PB1N2/PP3PPP/R1BQR1K1 w - - 0 12',
    steps: [
      {
        san: 'Qc2',
        tip: 'Costruisci la batteria Donna + Alfiere sulla diagonale b1-h7 puntando dritto su h7!',
        arrowColor: 'green',
      },
      {
        san: 'g6',
        tip: 'Il Nero e costretto a spingere g6 per bloccare la diagonale, ma crea enormi buchi sulle case scure (f6 e h6)!',
        arrowColor: 'blue',
      },
      {
        san: 'Bh6',
        tip: 'Occupi immediatamente la casa debole h6 e attacchi la Torre f8!',
        arrowColor: 'green',
      },
      {
        san: 'Re8',
        tip: 'La Torre si sposta lasciando f7 ancora piu vulnerabile.',
        arrowColor: 'blue',
      },
      {
        san: 'Ng5',
        tip: 'Il Cavallo entra verso e6 o f7: tutte le case attorno al Re nero scricchiolano!',
        arrowColor: 'green',
      },
    ],
  },
  {
    id: 'coordination-quiet-move',
    title: 'Coordinazione e Mossa Silenziosa',
    subtitle: 'Non sempre serve uno scacco: spesso la mossa piu forte prepara una minaccia imparabile.',
    badge: 'Strategia',
    attackerColor: 'w',
    principles: [
      'Prima di sacrificare, chiediti: "Quale pezzo sta ancora dormendo?". Portalo in gioco!',
      'Una "mossa silenziosa" (es. raddoppiare le Torri o spostare la Donna su una colonna aperta) toglie ogni difesa.',
      'Attacca il difensore piu importante prima di colpire il bersaglio finale.',
    ],
    checklist: [
      'Tutti i miei pezzi partecipano all\'attacco?',
      'Esiste una mossa tranquilla che migliora il mio pezzo peggiore?',
    ],
    startFen: '2r2rk1/pp2qppp/2n1p3/3p4/3P4/3BPN2/PP1Q1PPP/2RR2K1 w - - 0 15',
    steps: [
      {
        san: 'Ne5',
        tip: 'Piazza il Cavallo in un avamposto forte al centro (e5) controllando f7 e g4.',
        arrowColor: 'green',
      },
      {
        san: 'Nxe5',
        tip: 'Se il Nero cambia il Cavallo...',
        arrowColor: 'blue',
      },
      {
        san: 'dxe5',
        tip: 'Ora il pedone e5 scaccia il Cavallo f6 (non c\'e piu difesa naturale in f6) e apre la quarta traversa!',
        arrowColor: 'green',
      },
      {
        san: 'Rc6',
        tip: 'Il Nero cerca di raddoppiare sulla colonna c.',
        arrowColor: 'blue',
      },
      {
        san: 'Qe2',
        tip: 'Mossa silenziosa! La Donna si sposta su una casa flessibile pronta per Dg4 o Dh5.',
        arrowColor: 'green',
      },
    ],
  },
  {
    id: 'cca-method',
    title: 'Il Metodo C.C.A. (Scacchi, Catture, Attacchi)',
    subtitle: 'La checklist mentale da 5 secondi per trovare ogni tattica vincente in partita.',
    badge: 'Tattica',
    attackerColor: 'w',
    principles: [
      'C - Checks (Scacchi): controlla SEMPRE tutti gli scacchi legali, anche quelli che sembrano assurdi!',
      'C - Captures (Catture): valuta le catture che eliminano un difensore o aprono linee.',
      'A - Attacks (Attacchi): cerca minacce dirette a pezzi indifesi o a case di matto.',
      'Applicare C.C.A. evita l\'80% dei blunder e ti fa trovare i colpi tattici.',
    ],
    checklist: [
      'Ho controllato tutti gli scacchi possibili?',
      'Ho verificato tutte le catture forzanti?',
      'Ci sono pezzi avversari indifesi o sovraccarichi?',
    ],
    startFen: 'r2q1rk1/ppp2ppp/2n5/3p2B1/3Pn3/2PB4/PP3PPP/R2Q1RK1 w - - 0 12',
    steps: [
      {
        san: 'Bxd8',
        tip: 'Iniziamo con C (Catture)! Sembra un semplice cambio o c\'e qualcosa di meglio? Qui il Nero aveva appena lasciato la Donna attaccata in d8!',
        arrowColor: 'green',
      },
      {
        san: 'Raxd8',
        tip: 'Il Nero riprende la Donna.',
        arrowColor: 'blue',
      },
      {
        san: 'Bxe4',
        tip: 'Seconda cattura della routine C.C.A.: elimini il Cavallo centrale e resti con Donna contro Torre!',
        arrowColor: 'green',
      },
    ],
  },
];

function compileGuides(): AttackGuide[] {
  return RAW_GUIDES.map((raw) => {
    const chess = new Chess(raw.startFen);
    const steps: AttackStep[] = [];
    for (const s of raw.steps) {
      const m = chess.move(s.san);
      if (!m) {
        throw new Error(`Invalid attack guide move "${s.san}" in ${raw.id}`);
      }
      steps.push({
        san: m.san,
        uci: `${m.from}${m.to}${m.promotion ?? ''}`,
        from: m.from,
        to: m.to,
        fenAfter: chess.fen(),
        tip: s.tip,
        arrowColor: s.arrowColor,
      });
    }
    return {
      id: raw.id,
      title: raw.title,
      subtitle: raw.subtitle,
      badge: raw.badge,
      attackerColor: raw.attackerColor,
      principles: raw.principles,
      checklist: raw.checklist,
      startFen: raw.startFen,
      steps,
    };
  });
}

export const ATTACK_GUIDES: AttackGuide[] = compileGuides();
