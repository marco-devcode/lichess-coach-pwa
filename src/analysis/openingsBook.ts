import { Chess } from 'chess.js';

export interface OpeningMoveNode {
  san: string;
  uci: string;
  from: string;
  to: string;
  tip: string;
}

export interface OpeningLine {
  id: string;
  name: string;
  eco: string;
  color: 'w' | 'b';
  description: string;
  moves: OpeningMoveNode[];
}

interface RawOpeningDef {
  id: string;
  name: string;
  eco: string;
  color: 'w' | 'b';
  description: string;
  steps: Array<{ san: string; tip: string }>;
}

const RAW_OPENINGS: RawOpeningDef[] = [
  {
    id: 'italiana-gioco-piano',
    name: 'Partita Italiana - Gioco Piano (gioco lento)',
    eco: 'C53',
    color: 'w',
    description: 'Sviluppo armonico su e4, pressione su f7 e costruzione lenta con c3 e d4.',
    steps: [
      { san: 'e4', tip: 'Occupa il centro e libera Alfiere e Donna.' },
      { san: 'e5', tip: 'Il Nero risponde simmetricamente bloccando il centro.' },
      { san: 'Nf3', tip: 'Attacca subito il pedone e5 e sviluppa il Cavallo.' },
      { san: 'Nc6', tip: 'Il Nero difende e5 sviluppando un pezzo.' },
      { san: 'Bc4', tip: 'Punta alla casa debole f7 e prepara l\'arrocco.' },
      { san: 'Bc5', tip: 'Gioco Piano: il Nero sviluppa l\'Alfiere in casa attiva.' },
      { san: 'c3', tip: 'Prepara la spinta d4 per conquistare il centro.' },
      { san: 'Nf6', tip: 'Il Nero attacca e4 e sviluppa il Cavallo di Re.' },
      { san: 'd4', tip: 'Spinta centrale tematica: apri il gioco al momento giusto!' },
      { san: 'exd4', tip: 'Il Nero accetta il cambio per non cedere troppo spazio.' },
      { san: 'cxd4', tip: 'Ricostruisci un forte centro di pedoni e guadagna un tempo sull\'Alfiere.' },
      { san: 'Bb4+', tip: 'Il Nero dà scacco per rallentare l\'iniziativa bianca.' },
      { san: 'Bd2', tip: 'Copri lo scacco sviluppando e proponendo il cambio.' },
      { san: 'Bxd2+', tip: 'Cambio degli Alfieri campochiaro.' },
      { san: 'Nbxd2', tip: 'Riprendi di Cavallo mantenendo e4 e d4 ben protetti.' },
      { san: 'd5', tip: 'Il Nero cerca controgioco al centro.' },
    ],
  },
  {
    id: 'italiana-gioco-pianissimo',
    name: 'Partita Italiana - Gioco Pianissimo (gioco lento solido)',
    eco: 'C50',
    color: 'w',
    description: 'Approccio posizionale lento e solido: arrocco rapido, d3, c3 e manovre pazienti.',
    steps: [
      { san: 'e4', tip: 'Controlla il centro con il pedone di Re.' },
      { san: 'e5', tip: 'Risposta classica del Nero.' },
      { san: 'Nf3', tip: 'Attacca e5 e sviluppa il Cavallo.' },
      { san: 'Nc6', tip: 'Difesa naturale di e5.' },
      { san: 'Bc4', tip: 'Alfiere italiano su c4, pressione su f7.' },
      { san: 'Bc5', tip: 'Il Nero sviluppa l\'Alfiere su c5.' },
      { san: 'd3', tip: 'Consolida e4 in modo solido (Gioco Pianissimo).' },
      { san: 'Nf6', tip: 'Sviluppo del Cavallo nero.' },
      { san: 'c3', tip: 'Crea una via di fuga per l\'Alfiere in b3 e prepara d4.' },
      { san: 'd6', tip: 'Il Nero sostiene e5 e libera l\'Alfiere c8.' },
      { san: 'O-O', tip: 'Metti al sicuro il Re e collega le Torri.' },
      { san: 'a6', tip: 'Il Nero prepara Ba7 per salvare l\'Alfiere da eventuali Na4.' },
      { san: 'Bb3', tip: 'Ritira l\'Alfiere in anticipo su una diagonale sicura.' },
    ],
  },
  {
    id: 'italiana-fegatello',
    name: 'Partita Italiana - Attacco Fegatello',
    eco: 'C57',
    color: 'w',
    description: 'Attacco aggressivo su f7 contro la Difesa dei Due Cavalli.',
    steps: [
      { san: 'e4', tip: 'Apri con il pedone di Re.' },
      { san: 'e5', tip: 'Il Nero risponde simmetricamente.' },
      { san: 'Nf3', tip: 'Sviluppo e attacco su e5.' },
      { san: 'Nc6', tip: 'Difesa su e5.' },
      { san: 'Bc4', tip: 'Alfiere puntato su f7.' },
      { san: 'Nf6', tip: 'Difesa dei Due Cavalli: contrattacco su e4.' },
      { san: 'Ng5', tip: 'Attacco diretto e immediato sul punto debole f7!' },
      { san: 'd5', tip: 'Unica difesa teorica del Nero per chiudere la diagonale.' },
      { san: 'exd5', tip: 'Cattura il pedone aprendo la colonna e.' },
      { san: 'Na5', tip: 'Il Nero attacca l\'Alfiere invece di riprendere subito.' },
      { san: 'Bb5+', tip: 'Scacco intermedio per guadagnare tempo.' },
      { san: 'c6', tip: 'Il Nero copre e sfida l\'Alfiere.' },
      { san: 'dxc6', tip: 'Vinci un altro pedone prima di ritirarti.' },
      { san: 'bxc6', tip: 'Il Nero riprende scacciando l\'Alfiere.' },
      { san: 'Be2', tip: 'Ritira l\'Alfiere in una casa sicura con un pedone di vantaggio.' },
    ],
  },
  {
    id: 'sistema-londra',
    name: 'Sistema di Londra',
    eco: 'D02',
    color: 'w',
    description: 'Schema solido e versatile con d4, Bf4 ed e3, facile da ricordare.',
    steps: [
      { san: 'd4', tip: 'Controlla il centro con il pedone di Donna.' },
      { san: 'd5', tip: 'Il Nero occupa d5.' },
      { san: 'Bf4', tip: 'Mossa chiave del Sistema di Londra: sviluppa l\'Alfiere fuori dalla catena.' },
      { san: 'Nf6', tip: 'Il Nero sviluppa il Cavallo.' },
      { san: 'e3', tip: 'Forma una piramide solida e libera l\'Alfiere campochiaro.' },
      { san: 'e6', tip: 'Il Nero chiude la diagonale c8-h3.' },
      { san: 'Nf3', tip: 'Controlla la casa e5 e prepara l\'arrocco.' },
      { san: 'c5', tip: 'Il Nero attacca il centro.' },
      { san: 'c3', tip: 'Sostieni d4 formando il triangolo tipico del Londra.' },
      { san: 'Nc6', tip: 'Sviluppo naturale del Nero.' },
      { san: 'Nbd2', tip: 'Sviluppa il Cavallo senza bloccare il pedone c3.' },
      { san: 'Bd6', tip: 'Il Nero sfida il tuo Alfiere forte in f4.' },
      { san: 'Bg3', tip: 'Mantieni la diagonale: se cambia in g3, apri la colonna h!' },
    ],
  },
  {
    id: 'gambetto-donna',
    name: 'Gambetto di Donna',
    eco: 'D30',
    color: 'w',
    description: 'Classica lotta per il centro con d4 e c4 per mettere pressione su d5.',
    steps: [
      { san: 'd4', tip: 'Prendi spazio al centro.' },
      { san: 'd5', tip: 'Il Nero impedisce e4.' },
      { san: 'c4', tip: 'Offri il pedone laterale per indebolire il centro nero.' },
      { san: 'e6', tip: 'Gambetto di Donna Rifiutato: difesa solida.' },
      { san: 'Nc3', tip: 'Aumenta la pressione su d5 e controlla e4.' },
      { san: 'Nf6', tip: 'Il Nero difende d5 con il Cavallo.' },
      { san: 'Bg5', tip: 'Inchioda il Cavallo aumentando la pressione sul centro.' },
      { san: 'Be7', tip: 'Il Nero scioglie l\'inchiodatura.' },
      { san: 'e3', tip: 'Consolida il centro e libera l\'Alfiere f1.' },
      { san: 'O-O', tip: 'Il Nero arrocca.' },
      { san: 'Nf3', tip: 'Completa lo sviluppo dei pezzi leggeri.' },
    ],
  },
  {
    id: 'spagnola-ruy-lopez',
    name: 'Partita Spagnola (Ruy Lopez)',
    eco: 'C84',
    color: 'w',
    description: 'Pressione duratura sul Cavallo c6 e controllo centrale lento e profondo.',
    steps: [
      { san: 'e4', tip: 'Inizio classico di Re.' },
      { san: 'e5', tip: 'Risposta simmetrica.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'Nc6', tip: 'Difende e5.' },
      { san: 'Bb5', tip: 'Partita Spagnola: metti pressione indiretta su e5.' },
      { san: 'a6', tip: 'Il Nero chiede subito intenzioni all\'Alfiere.' },
      { san: 'Ba4', tip: 'Mantieni la tensione sulla diagonale.' },
      { san: 'Nf6', tip: 'Contrattacco su e4.' },
      { san: 'O-O', tip: 'Arrocco rapido: e4 è protetto tatticamente dalla colonna e.' },
      { san: 'Be7', tip: 'Il Nero si prepara ad arroccare.' },
      { san: 'Re1', tip: 'Difendi e4 e prepara la spinta c3-d4.' },
      { san: 'b5', tip: 'Il Nero guadagna spazio sull\'ala di Donna.' },
      { san: 'Bb3', tip: 'L\'Alfiere rimane attivo puntando verso f7.' },
      { san: 'd6', tip: 'Il Nero consolida e5.' },
      { san: 'c3', tip: 'Prepara d4 per conquistare il centro.' },
    ],
  },
  {
    id: 'siciliana-dragone',
    name: 'Difesa Siciliana (Dragone)',
    eco: 'B70',
    color: 'b',
    description: 'Controgioco asimmetrico su e4 con fianchetto dell\'Alfiere in g7.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre con 1.e4.' },
      { san: 'c5', tip: 'Difesa Siciliana: lotta asimmetrica per la casa d4.' },
      { san: 'Nf3', tip: 'Il Bianco prepara d4.' },
      { san: 'd6', tip: 'Controlla e5 e prepara Nf6.' },
      { san: 'd4', tip: 'Il Bianco apre il centro.' },
      { san: 'cxd4', tip: 'Cambia il pedone laterale c per quello centrale d!' },
      { san: 'Nxd4', tip: 'Il Bianco centralizza il Cavallo.' },
      { san: 'Nf6', tip: 'Attacca e4 sviluppando.' },
      { san: 'Nc3', tip: 'Il Bianco difende e4.' },
      { san: 'g6', tip: 'Variante del Dragone: prepara il fianchetto dell\'Alfiere in g7.' },
      { san: 'Be3', tip: 'Sviluppo naturale del Bianco.' },
      { san: 'Bg7', tip: 'L\'Alfiere del Dragone domina tutta la diagonale h8-a1!' },
    ],
  },
  {
    id: 'caro-kann',
    name: 'Difesa Caro-Kann',
    eco: 'B18',
    color: 'b',
    description: 'Difesa solidissima contro 1.e4: spingi d5 mantenendo attivo l\'Alfiere c8.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre di Re.' },
      { san: 'c6', tip: 'Caro-Kann: prepara d5 con il sostegno di un pedone.' },
      { san: 'd4', tip: 'Il Bianco occupa il centro.' },
      { san: 'd5', tip: 'Sfida subito il pedone e4.' },
      { san: 'Nc3', tip: 'Il Bianco difende e4 sviluppando.' },
      { san: 'dxe4', tip: 'Apri il centro eliminando il pedone e4.' },
      { san: 'Nxe4', tip: 'Il Cavallo bianco si centralizza.' },
      { san: 'Bf5', tip: 'Sviluppa l\'Alfiere fuori dalla catena prima di giocare e6!' },
      { san: 'Ng3', tip: 'Il Bianco guadagna un tempo attaccando l\'Alfiere.' },
      { san: 'Bg6', tip: 'Ritira l\'Alfiere mantenendo il controllo della diagonale.' },
    ],
  },
  {
    id: 'difesa-francese',
    name: 'Difesa Francese',
    eco: 'C11',
    color: 'b',
    description: 'Controattacco alla base della catena bianca con c5 dopo la spinta e5.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre di Re.' },
      { san: 'e6', tip: 'Difesa Francese: prepara d5 in totale sicurezza.' },
      { san: 'd4', tip: 'Il Bianco prende il centro.' },
      { san: 'd5', tip: 'Attacca immediatamente e4.' },
      { san: 'Nc3', tip: 'Il Bianco sviluppa e difende.' },
      { san: 'Nf6', tip: 'Aumenta la pressione su e4.' },
      { san: 'e5', tip: 'Il Bianco avanza guadagnando spazio.' },
      { san: 'Nfd7', tip: 'Ritira il Cavallo per preparare la rottura tematica c5.' },
      { san: 'f4', tip: 'Il Bianco rafforza e5.' },
      { san: 'c5', tip: 'Colpisci subito la base d4 della catena di pedoni!' },
    ],
  },
  {
    id: 'est-indiana',
    name: 'Difesa Est-Indiana',
    eco: 'E90',
    color: 'b',
    description: 'Lascia il centro al Bianco per poi attaccarlo con e5 e spinte sull\'ala di Re.',
    steps: [
      { san: 'd4', tip: 'Il Bianco apre di Donna.' },
      { san: 'Nf6', tip: 'Impedisci subito e4 e resta flessibile.' },
      { san: 'c4', tip: 'Il Bianco guadagna spazio.' },
      { san: 'g6', tip: 'Prepara il fianchetto in g7.' },
      { san: 'Nc3', tip: 'Il Bianco sviluppa.' },
      { san: 'Bg7', tip: 'Alfiere fianchettato verso il centro.' },
      { san: 'e4', tip: 'Il Bianco costruisce un grande centro.' },
      { san: 'd6', tip: 'Blocca e5 e prepara il controgioco.' },
      { san: 'Nf3', tip: 'Sviluppo bianco.' },
      { san: 'O-O', tip: 'Metti subito il Re al sicuro.' },
      { san: 'Be2', tip: 'Il Bianco prepara l\'arrocco.' },
      { san: 'e5', tip: 'Rottura centrale tipica dell\'Est-Indiana!' },
    ],
  },
  {
    id: 'controgioco-italiano',
    name: 'Controgioco Italiano (per il Nero)',
    eco: 'C50',
    color: 'b',
    description: 'Come rispondere in modo solido alla Partita Italiana con il Nero.',
    steps: [
      { san: 'e4', tip: 'Il Bianco gioca 1.e4.' },
      { san: 'e5', tip: 'Rispondi simmetricamente al centro.' },
      { san: 'Nf3', tip: 'Il Bianco attacca e5.' },
      { san: 'Nc6', tip: 'Difendi e5 sviluppando il Cavallo.' },
      { san: 'Bc4', tip: 'Il Bianco entra nella Partita Italiana.' },
      { san: 'Nf6', tip: 'Sviluppa il Cavallo di Re contrattaccando e4.' },
      { san: 'd3', tip: 'Il Bianco protegge e4 con il pedone.' },
      { san: 'Bc5', tip: 'Sviluppa l\'Alfiere su c5 puntando verso f2.' },
      { san: 'c3', tip: 'Il Bianco prepara d4 o b4.' },
      { san: 'd6', tip: 'Consolida e5 e libera l\'Alfiere c8.' },
      { san: 'O-O', tip: 'Il Bianco arrocca.' },
      { san: 'a6', tip: 'Crea una casa di ritirata in a7 per l\'Alfiere c5.' },
    ],
  },
  {
    id: 'partita-scozzese',
    name: 'Partita Scozzese',
    eco: 'C45',
    color: 'w',
    description: 'Apri subito il centro alla terza mossa con d4 per evitare linee lente.',
    steps: [
      { san: 'e4', tip: 'Occupa il centro con il pedone di Re.' },
      { san: 'e5', tip: 'Il Nero risponde simmetricamente.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'Nc6', tip: 'Difende e5.' },
      { san: 'd4', tip: 'Partita Scozzese: colpisci subito il centro!' },
      { san: 'exd4', tip: 'Il Nero cambia per non perdere spazio.' },
      { san: 'Nxd4', tip: 'Riprendi al centro con il Cavallo molto attivo.' },
      { san: 'Bc5', tip: 'Il Nero attacca il Cavallo centrale.' },
      { san: 'Be3', tip: 'Difendi d4 sviluppando un altro pezzo.' },
      { san: 'Qf6', tip: 'Il Nero aumenta la pressione su d4.' },
      { san: 'c3', tip: 'Consolida definitivamente il Cavallo in d4.' },
    ],
  },
  {
    id: 'gambetto-re',
    name: 'Gambetto di Re',
    eco: 'C30',
    color: 'w',
    description: 'Apertura tattica e aggressiva: offri il pedone f4 per aprire la colonna f.',
    steps: [
      { san: 'e4', tip: 'Apri con il pedone di Re.' },
      { san: 'e5', tip: 'Risposta classica del Nero.' },
      { san: 'f4', tip: 'Gambetto di Re: devia il pedone e5 e punta su f7!' },
      { san: 'exf4', tip: 'Il Nero accetta il gambetto.' },
      { san: 'Nf3', tip: 'Impedisci Dh4+ e prepara la spinta d4.' },
      { san: 'g5', tip: 'Il Nero difende il pedone in piu.' },
      { san: 'Bc4', tip: 'Sviluppa l\'Alfiere verso f7.' },
      { san: 'Bg7', tip: 'Il Nero fianchetta l\'Alfiere.' },
      { san: 'O-O', tip: 'Arrocca per attivare subito la Torre sulla colonna f!' },
    ],
  },
  {
    id: 'difesa-scandinava',
    name: 'Difesa Scandinava',
    eco: 'B01',
    color: 'b',
    description: 'Sfida immediata a 1.e4 con d5 per ottenere uno sviluppo facile e chiaro.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre con 1.e4.' },
      { san: 'd5', tip: 'Difesa Scandinava: attacca subito il pedone e4!' },
      { san: 'exd5', tip: 'Il Bianco cattura al centro.' },
      { san: 'Qxd5', tip: 'Riprendi con la Donna pronta a spostarsi in a5.' },
      { san: 'Nc3', tip: 'Il Bianco attacca la Donna guadagnando un tempo.' },
      { san: 'Qa5', tip: 'Casa classica per la Donna: inchioda o controlla la quinta traversa.' },
      { san: 'd4', tip: 'Il Bianco occupa il centro.' },
      { san: 'Nf6', tip: 'Sviluppa il Cavallo controllando e4 e d5.' },
      { san: 'Nf3', tip: 'Sviluppo naturale del Bianco.' },
      { san: 'Bf5', tip: 'Sviluppa l\'Alfiere fuori dalla catena prima di giocare e6.' },
    ],
  },
  {
    id: 'difesa-pirc',
    name: 'Difesa Pirc',
    eco: 'B07',
    color: 'b',
    description: 'Difesa ipermoderna flessibile con fianchetto del Re e contrattacco al centro.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre con 1.e4.' },
      { san: 'd6', tip: 'Controlla e5 e prepara Cf6 e g6.' },
      { san: 'd4', tip: 'Il Bianco costruisce un centro forte.' },
      { san: 'Nf6', tip: 'Attacca subito e4.' },
      { san: 'Nc3', tip: 'Il Bianco difende e4.' },
      { san: 'g6', tip: 'Prepara il fianchetto dell\'Alfiere in g7.' },
      { san: 'Nf3', tip: 'Sviluppo solido del Bianco.' },
      { san: 'Bg7', tip: 'Alfiere attivo sulla grande diagonale.' },
      { san: 'Be2', tip: 'Il Bianco si prepara ad arroccare.' },
      { san: 'O-O', tip: 'Metti al sicuro il Re prima di colpire il centro con c5 o e5.' },
    ],
  },
];

function compileOpenings(): OpeningLine[] {
  return RAW_OPENINGS.map((raw) => {
    const chess = new Chess();
    const moves: OpeningMoveNode[] = [];
    for (const step of raw.steps) {
      const m = chess.move(step.san);
      if (!m) break;
      moves.push({
        san: m.san,
        uci: `${m.from}${m.to}${m.promotion ?? ''}`,
        from: m.from,
        to: m.to,
        tip: step.tip,
      });
    }
    return {
      id: raw.id,
      name: raw.name,
      eco: raw.eco,
      color: raw.color,
      description: raw.description,
      moves,
    };
  });
}

export const CURATED_OPENINGS: OpeningLine[] = compileOpenings();

/**
 * Checks whether a sequence of SAN moves from move 1 matches any curated opening line.
 * Returns the deepest matching opening name and whether plyIndex is still in book.
 */
export function matchOpeningBook(sanHistory: string[], openingBookMaxPly = 12): {
  inBook: boolean;
  openingName?: string;
  tip?: string;
} {
  if (sanHistory.length === 0 || sanHistory.length > openingBookMaxPly) {
    return { inBook: false };
  }
  for (const line of CURATED_OPENINGS) {
    if (sanHistory.length <= line.moves.length) {
      let matches = true;
      for (let i = 0; i < sanHistory.length; i++) {
        if (line.moves[i].san !== sanHistory[i]) {
          matches = false;
          break;
        }
      }
      if (matches) {
        return {
          inBook: true,
          openingName: line.name,
          tip: line.moves[sanHistory.length - 1]?.tip,
        };
      }
    }
  }
  return { inBook: false };
}

/**
 * Used by Opening Lab: given a chosen opening line and current move history,
 * returns the expected next move node (if still following the line).
 */
export function getNextOpeningMove(
  opening: OpeningLine,
  sanHistory: string[]
): {
  inLine: boolean;
  completed: boolean;
  nextMove?: OpeningMoveNode;
  lastTip?: string;
} {
  const idx = sanHistory.length;
  for (let i = 0; i < idx; i++) {
    if (!opening.moves[i] || opening.moves[i].san !== sanHistory[i]) {
      return { inLine: false, completed: false };
    }
  }
  if (idx >= opening.moves.length) {
    return {
      inLine: true,
      completed: true,
      lastTip: opening.moves[opening.moves.length - 1]?.tip,
    };
  }
  return {
    inLine: true,
    completed: false,
    nextMove: opening.moves[idx],
    lastTip: idx > 0 ? opening.moves[idx - 1]?.tip : opening.description,
  };
}
