import { Chess } from 'chess.js';
import type { OpeningMoveNode } from '../analysis/openingsBook';

export interface TrapLine {
  id: string;
  name: string;
  openingName: string;
  color: 'w' | 'b';
  difficulty: 'Facile' | 'Media' | 'Avanzata';
  summary: string;
  howToDefend: string;
  moves: OpeningMoveNode[];
}

interface RawTrapDef {
  id: string;
  name: string;
  openingName: string;
  color: 'w' | 'b';
  difficulty: 'Facile' | 'Media' | 'Avanzata';
  summary: string;
  howToDefend: string;
  steps: Array<{ san: string; tip: string }>;
}

const RAW_TRAPS: RawTrapDef[] = [
  {
    id: 'legal-mate',
    name: 'Matto di Legal',
    openingName: 'Difesa Philidor',
    color: 'w',
    difficulty: 'Facile',
    summary: 'Sacrifica la Donna inchiodata per dare un elegante scacco matto con i pezzi leggeri.',
    howToDefend: 'Dopo 5.Cxe5, se sei il Nero NON catturare la Donna! Gioca 5...dxe5 eliminando il Cavallo e restando con un pezzo sano in piu.',
    steps: [
      { san: 'e4', tip: 'Apri con il pedone di Re.' },
      { san: 'e5', tip: 'Risposta simmetrica.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'd6', tip: 'Difesa Philidor.' },
      { san: 'Bc4', tip: 'Punta alla casa debole f7.' },
      { san: 'Bg4', tip: 'Il Nero inchioda il Cavallo alla Donna.' },
      { san: 'Nc3', tip: 'Sviluppa il secondo Cavallo.' },
      { san: 'g6', tip: 'Mossa lenta del Nero che permette la combinazione!' },
      { san: 'Nxe5', tip: 'Colpo tattico! Offri la Donna su d1 per aprire l\'attacco su f7.' },
      { san: 'Bxd1', tip: 'Il Nero abbocca e cattura la Donna!' },
      { san: 'Bxf7+', tip: 'Scacco decisivo su f7: il Re ha una sola casa!' },
      { san: 'Ke7', tip: 'Unica mossa legale del Re nero.' },
      { san: 'Nd5#', tip: 'Scacco matto puro con i due Cavalli e l\'Alfiere!' },
    ],
  },
  {
    id: 'fegatello-trap',
    name: 'Trappola del Fegatello',
    openingName: 'Partita Italiana (Due Cavalli)',
    color: 'w',
    difficulty: 'Facile',
    summary: 'Sacrifica il Cavallo su f7 per trascinare il Re nero al centro della scacchiera.',
    howToDefend: 'Dopo 4.Cg5 gioca 4...d5 5.exd5 Ca5! (non 5...Cxd5? che permette il sacrificio su f7).',
    steps: [
      { san: 'e4', tip: 'Apri al centro.' },
      { san: 'e5', tip: 'Il Nero risponde.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'Nc6', tip: 'Difende e5.' },
      { san: 'Bc4', tip: 'Partita Italiana.' },
      { san: 'Nf6', tip: 'Difesa dei Due Cavalli.' },
      { san: 'Ng5', tip: 'Attacca subito il punto debole f7!' },
      { san: 'd5', tip: 'Il Nero blocca la diagonale.' },
      { san: 'exd5', tip: 'Cattura il pedone.' },
      { san: 'Nxd5', tip: 'Errore classico del Nero! Permette l\'attacco Fegatello.' },
      { san: 'Nxf7', tip: 'Sacrificio del Fegatello su f7: forchetta tra Donna e Torre!' },
      { san: 'Kxf7', tip: 'Il Nero e costretto a esporre il Re.' },
      { san: 'Qf3+', tip: 'Scacco doppio che attacca sia il Re che il Cavallo in d5!' },
      { san: 'Ke6', tip: 'Unica mossa per difendere d5.' },
      { san: 'Nc3', tip: 'Aumenti la pressione su d5: il Re nero al centro e in enorme pericolo!' },
    ],
  },
  {
    id: 'caro-kann-smothered',
    name: 'Matto Soffocato nella Caro-Kann',
    openingName: 'Difesa Caro-Kann',
    color: 'w',
    difficulty: 'Facile',
    summary: 'Punisce immediatamente una mossa di sviluppo naturale del Nero con un matto in 6 mosse.',
    howToDefend: 'Contro 5.De2 evita 5...Cgf6?! e gioca 5...e6 o 5...Cdf6 liberando una casa al Re.',
    steps: [
      { san: 'e4', tip: 'Apri con 1.e4.' },
      { san: 'c6', tip: 'Difesa Caro-Kann.' },
      { san: 'd4', tip: 'Occupa il centro.' },
      { san: 'd5', tip: 'Sfida e4.' },
      { san: 'Nc3', tip: 'Difende e4.' },
      { san: 'dxe4', tip: 'Il Nero cambia.' },
      { san: 'Nxe4', tip: 'Centralizza il Cavallo.' },
      { san: 'Nd7', tip: 'Variante moderna: prepara Cgf6.' },
      { san: 'Qe2', tip: 'Mossa trappola! Allinea la Donna sulla colonna e.' },
      { san: 'Ngf6', tip: 'Il Nero cade nella trappola togliendo l\'ultima via di fuga al Re!' },
      { san: 'Nd6#', tip: 'Scacco matto soffocato! Il pedone e7 e inchiodato dalla Donna in e2!' },
    ],
  },
  {
    id: 'elephant-trap',
    name: 'Trappola dell\'Elefante',
    openingName: 'Gambetto di Donna Rifiutato',
    color: 'w',
    difficulty: 'Media',
    summary: 'Mostra come punire chi tenta di vincere un pedone prematuramente, oppure come evitarla.',
    howToDefend: 'Se giochi con il Nero e il Bianco gioca 6.Cxd5??, NON riprendere su d5? No: qui e il Bianco che sembra perdere un pezzo ma in realta vince un pedone? Attenzione: se 6.Cxd5 Cxd5 7.Axd8 Ab4+ 8.Dd2 Axd2+ 9.Rxd2 Rxd8 il Nero vince un pezzo! Quindi con il Bianco non giocare 6.Cxd5, ma 6.e3!',
    steps: [
      { san: 'd4', tip: 'Apri di Donna.' },
      { san: 'd5', tip: 'Risposta classica.' },
      { san: 'c4', tip: 'Gambetto di Donna.' },
      { san: 'e6', tip: 'Gambetto Rifiutato.' },
      { san: 'Nc3', tip: 'Pressione su d5.' },
      { san: 'Nf6', tip: 'Difesa solida.' },
      { san: 'Bg5', tip: 'Inchioda il Cavallo.' },
      { san: 'Nbd7', tip: 'Mossa trappola del Nero: sembra lasciare indifeso il pedone d5!' },
      { san: 'cxd5', tip: 'Cambia su d5.' },
      { san: 'exd5', tip: 'Il Nero riprende.' },
      { san: 'Nxd5', tip: 'Attenzione: se cadi nella trappola catturando d5...' },
      { san: 'Nxd5', tip: 'Il Nero cattura il Cavallo lasciando scoperta la Donna!' },
      { san: 'Bxd8', tip: 'Sembra che il Bianco abbia vinto la Donna, ma...' },
      { san: 'Bb4+', tip: 'Scacco intermedio! Unica risposta del Bianco e coprire con la Donna!' },
      { san: 'Qd2', tip: 'Il Bianco e costretto a cedere la Donna.' },
      { san: 'Bxd2+', tip: 'Il Nero riprende la Donna con gli interessi!' },
      { san: 'Kxd2', tip: 'Il Re riprende.' },
      { san: 'Kxd8', tip: 'Il Nero resta con un Cavallo netto di vantaggio!' },
    ],
  },
  {
    id: 'halosar-trap',
    name: 'Trappola di Halosar',
    openingName: 'Gambetto Blackmar-Diemer',
    color: 'w',
    difficulty: 'Avanzata',
    summary: 'Sacrifica la Donna con il Gambetto Blackmar-Diemer per un matto fulmineo in 9 mosse.',
    howToDefend: 'Con il Nero, dopo 7.O-O-O non giocare 7...Ag4? ma 7...c6 o 7...e6 per proteggere c7.',
    steps: [
      { san: 'd4', tip: 'Apri di Donna.' },
      { san: 'd5', tip: 'Il Nero occupa d5.' },
      { san: 'e4', tip: 'Gambetto Blackmar-Diemer!' },
      { san: 'dxe4', tip: 'Il Nero accetta.' },
      { san: 'Nc3', tip: 'Attacca e4.' },
      { san: 'Nf6', tip: 'Difende e4.' },
      { san: 'f3', tip: 'Offri un secondo pedone per aprire le linee!' },
      { san: 'exf3', tip: 'Il Nero cattura.' },
      { san: 'Qxf3', tip: 'Attivi la Donna su f3.' },
      { san: 'Qxd4', tip: 'Il Nero diventa avido e mangia d4.' },
      { san: 'Be3', tip: 'Sviluppi l\'Alfiere attaccando la Donna.' },
      { san: 'Qb4', tip: 'La Donna punta su b2.' },
      { san: 'O-O-O', tip: 'Arrocco lungo che difende b2 e mette la Torre sulla colonna d!' },
      { san: 'Bg4', tip: 'Il Nero crede di aver inchiodato la Donna alla Torre!' },
      { san: 'Nb5', tip: 'Ignori l\'attacco alla Donna mirando a c7!' },
      { san: 'Bxf3', tip: 'Il Nero cattura la Donna...' },
      { san: 'Nxc7#', tip: 'Scacco matto! La Torre in d1 toglie d8 al Re!' },
    ],
  },
  {
    id: 'englund-trap',
    name: 'Trappola del Gambetto Englund',
    openingName: 'Gambetto Englund',
    color: 'b',
    difficulty: 'Facile',
    summary: 'Contro 1.d4, attira l\'Alfiere in c3 e chiudi con uno spettacolare matto in 8 mosse.',
    howToDefend: 'Con il Bianco, dopo 4...Db4+ gioca 5.Ad2 Dxb2 6.Cc3! (non 6.Ac3??) sviluppando la Torre e tenendo al sicuro c1.',
    steps: [
      { san: 'd4', tip: 'Il Bianco apre di Donna.' },
      { san: 'e5', tip: 'Gambetto Englund!' },
      { san: 'dxe5', tip: 'Il Bianco accetta.' },
      { san: 'Nc6', tip: 'Attacca e5.' },
      { san: 'Nf3', tip: 'Il Bianco difende e5.' },
      { san: 'Qe7', tip: 'Raddoppia l\'attacco su e5 preparando Db4+.' },
      { san: 'Bf4', tip: 'Il Bianco difende e5 con l\'Alfiere.' },
      { san: 'Qb4+', tip: 'Scacco doppio: attacca il Re e l\'Alfiere f4 (e punta a b2)!' },
      { san: 'Bd2', tip: 'Il Bianco copre lo scacco.' },
      { san: 'Qxb2', tip: 'Cattura b2 attaccando la Torre a1!' },
      { san: 'Bc3', tip: 'Il Bianco crede di intrappolare la Donna!' },
      { san: 'Bb4', tip: 'Inchioda l\'Alfiere c3 al Re!' },
      { san: 'Qd2', tip: 'Il Bianco cerca di difendere c3.' },
      { san: 'Bxc3', tip: 'Elimina l\'Alfiere lasciando la Donna indifesa in apparenza.' },
      { san: 'Qxc3', tip: 'Il Bianco cattura l\'Alfiere lasciando la casa c1...' },
      { san: 'Qc1#', tip: 'Scacco matto fulmineo in c1!' },
    ],
  },
  {
    id: 'blackburne-shilling',
    name: 'Gambetto Blackburne Shilling',
    openingName: 'Partita Italiana',
    color: 'b',
    difficulty: 'Facile',
    summary: 'Fingi di regalare il pedone e5 contro la Partita Italiana per colpire con Dg5 e matto in f3.',
    howToDefend: 'Con il Bianco, dopo 3...Cd4 NON giocare 4.Cxe5?! ma 4.Cxd4 exd4 5.c3 ottenendo un vantaggio netto.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre di Re.' },
      { san: 'e5', tip: 'Risposta simmetrica.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'Nc6', tip: 'Difende e5.' },
      { san: 'Bc4', tip: 'Partita Italiana.' },
      { san: 'Nd4', tip: 'Mossa trappola! Sembra regalare e5.' },
      { san: 'Nxe5', tip: 'Il Bianco mangia il pedone e5.' },
      { san: 'Qg5', tip: 'Contrattacco micidiale su g2 e sul Cavallo e5!' },
      { san: 'Nxf7', tip: 'Il Bianco crede di vincere la Torre facendo forchetta...' },
      { san: 'Qxg2', tip: 'Mangia g2 attaccando la Torre in h1!' },
      { san: 'Rf1', tip: 'Il Bianco salva la Torre.' },
      { san: 'Qxe4+', tip: 'Scacco mortale!' },
      { san: 'Be2', tip: 'Unica copertura possibile.' },
      { san: 'Nf3#', tip: 'Scacco matto soffocato! L\'Alfiere e2 e inchiodato dalla Donna!' },
    ],
  },
  {
    id: 'stafford-trap',
    name: 'Trappola del Gambetto Stafford',
    openingName: 'Difesa Petrov (Gambetto Stafford)',
    color: 'b',
    difficulty: 'Media',
    summary: 'Sacrifica un pedone nella Petrov per lanciare un attacco devastante con Ac5 e Cxe4.',
    howToDefend: 'Con il Bianco, dopo 5...Ac5 evita 6.Ag5?? e gioca 6.Ae2 o 6.Cc3 consolidando il Re.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre di Re.' },
      { san: 'e5', tip: 'Risposta classica.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'Nf6', tip: 'Difesa Petrov.' },
      { san: 'Nxe5', tip: 'Il Bianco prende e5.' },
      { san: 'Nc6', tip: 'Gambetto Stafford!' },
      { san: 'Nxc6', tip: 'Il Bianco cambia.' },
      { san: 'dxc6', tip: 'Apre subito la diagonale all\'Alfiere e alla Donna!' },
      { san: 'd3', tip: 'Il Bianco difende e4.' },
      { san: 'Bc5', tip: 'Punta deciso su f2!' },
      { san: 'Bg5', tip: 'Errore tipico del Bianco: inchioda f6 ma lascia e4 e f2 vulnerabili!' },
      { san: 'Nxe4', tip: 'Colpo spettacolare! Sacrifica la Donna!' },
      { san: 'Bxd8', tip: 'Il Bianco cattura la Donna...' },
      { san: 'Bxf2+', tip: 'Scacco su f2!' },
      { san: 'Ke2', tip: 'Unica casa del Re.' },
      { san: 'Bg4#', tip: 'Scacco matto con i due Alfieri e il Cavallo!' },
    ],
  },
  {
    id: 'noahs-ark',
    name: 'Trappola dell\'Arca di Noe',
    openingName: 'Partita Spagnola (Ruy Lopez)',
    color: 'b',
    difficulty: 'Media',
    summary: 'Intrappola l\'Alfiere bianco della Spagnola usando i pedoni a6, b5 e c4.',
    howToDefend: 'Con il Bianco, evita 7.Dxd4? (meglio 7.Cxd4 o 6.c3 prima di d4) cosi non subisci c5 e c4.',
    steps: [
      { san: 'e4', tip: 'Il Bianco apre di Re.' },
      { san: 'e5', tip: 'Risposta simmetrica.' },
      { san: 'Nf3', tip: 'Attacca e5.' },
      { san: 'Nc6', tip: 'Difende e5.' },
      { san: 'Bb5', tip: 'Partita Spagnola.' },
      { san: 'a6', tip: 'Chiede intenzioni all\'Alfiere.' },
      { san: 'Ba4', tip: 'L\'Alfiere si ritira.' },
      { san: 'd6', tip: 'Difesa Steinitz.' },
      { san: 'd4', tip: 'Il Bianco attacca al centro.' },
      { san: 'b5', tip: 'Spinge l\'Alfiere su b3.' },
      { san: 'Bb3', tip: 'Casa standard.' },
      { san: 'Nxd4', tip: 'Cambio al centro!' },
      { san: 'Nxd4', tip: 'Il Bianco riprende.' },
      { san: 'exd4', tip: 'Riprendi al centro.' },
      { san: 'Qxd4', tip: 'Errore del Bianco! Ora scatta la trappola.' },
      { san: 'c5', tip: 'Attacca la Donna preparando c4!' },
      { san: 'Qd5', tip: 'Il Bianco minaccia Dxf7# e Dxa8.' },
      { san: 'Be6', tip: 'Sviluppi l\'Alfiere coprendo f7 e attaccando la Donna!' },
      { san: 'Qc6+', tip: 'Scacco disperato.' },
      { san: 'Bd7', tip: 'Copri e attacchi di nuovo.' },
      { san: 'Qd5', tip: 'La Donna torna indietro.' },
      { san: 'c4', tip: 'Chiude la gabbia! L\'Alfiere in b3 e completamente intrappolato!' },
    ],
  },
  {
    id: 'lasker-trap',
    name: 'Trappola di Lasker (Sottopromozione)',
    openingName: 'Controgambetto Albin',
    color: 'b',
    difficulty: 'Avanzata',
    summary: 'Sottopromuovi a Cavallo alla settima mossa per lanciare un attacco vincente sul Re bianco.',
    howToDefend: 'Con il Bianco, dopo 4...Ab4+ 5.Ad2 dxe3 non giocare 6.Axb4?? ma 6.fxe3.',
    steps: [
      { san: 'd4', tip: 'Il Bianco apre di Donna.' },
      { san: 'd5', tip: 'Occupa d5.' },
      { san: 'c4', tip: 'Gambetto di Donna.' },
      { san: 'e5', tip: 'Controgambetto Albin!' },
      { san: 'dxe5', tip: 'Il Bianco accetta.' },
      { san: 'd4', tip: 'Pedone a cuneo che blocca lo sviluppo bianco.' },
      { san: 'e3', tip: 'Il Bianco cerca di demolire d4.' },
      { san: 'Bb4+', tip: 'Scacco preparatorio!' },
      { san: 'Bd2', tip: 'Il Bianco copre.' },
      { san: 'dxe3', tip: 'Lascia appeso l\'Alfiere b4 per un attacco su f2!' },
      { san: 'Bxb4', tip: 'Il Bianco mangia l\'Alfiere.' },
      { san: 'exf2+', tip: 'Scacco su f2! Il Bianco non puo mangiare di Donna per Dxd1.' },
      { san: 'Ke2', tip: 'Unica casa.' },
      { san: 'fxg1=N+', tip: 'Sottopromozione a Cavallo con scacco! Se Rxg1 segue Dxd1!' },
    ],
  },
];

function compileTraps(): TrapLine[] {
  return RAW_TRAPS.map((raw) => {
    const chess = new Chess();
    const moves: OpeningMoveNode[] = [];
    for (const step of raw.steps) {
      const m = chess.move(step.san);
      if (!m) {
        throw new Error(`Invalid trap move "${step.san}" in ${raw.id}`);
      }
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
      openingName: raw.openingName,
      color: raw.color,
      difficulty: raw.difficulty,
      summary: raw.summary,
      howToDefend: raw.howToDefend,
      moves,
    };
  });
}

export const CHESS_TRAPS: TrapLine[] = compileTraps();
