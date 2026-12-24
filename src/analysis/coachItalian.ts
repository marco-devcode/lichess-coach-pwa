import { Chess, type PieceSymbol } from 'chess.js';
import type { MoveClassification } from '../types/chess';

const PIECE_NAMES_IT: Record<PieceSymbol, string> = {
  p: 'Pedone',
  n: 'Cavallo',
  b: 'Alfiere',
  r: 'Torre',
  q: 'Donna',
  k: 'Re',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function totalMaterial(chess: Chess, color: 'w' | 'b'): number {
  let sum = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) {
        sum += PIECE_VALUES[sq.type];
      }
    }
  }
  return sum;
}

/**
 * Checks whether the moved piece on `toSquare` is attacked by the opponent and undefended
 * (or attacked by a lower-value piece), indicating a material sacrifice or hanging piece.
 */
export function isPieceSacrificedOrHanging(
  fenBefore: string,
  fenAfter: string,
  toSquare: string,
  moverColor: 'w' | 'b'
): boolean {
  const after = new Chess(fenAfter);
  const piece = after.get(toSquare as Parameters<Chess['get']>[0]);
  if (!piece || piece.color !== moverColor || piece.type === 'p' || piece.type === 'k') {
    return false;
  }

  const before = new Chess(fenBefore);
  const matBefore = totalMaterial(before, moverColor);
  const matAfter = totalMaterial(after, moverColor);
  const oppColor = moverColor === 'w' ? 'b' : 'w';

  // If the piece was placed on a square attacked by opponent and either undefended or worth more than lowest attacker
  const attackedByOpp = after.isAttacked(toSquare as Parameters<Chess['isAttacked']>[0], oppColor);
  const defendedBySelf = after.isAttacked(toSquare as Parameters<Chess['isAttacked']>[0], moverColor);

  if (attackedByOpp && !defendedBySelf) {
    return true;
  }
  if (matAfter < matBefore && attackedByOpp) {
    return true;
  }
  return false;
}

/**
 * Recursive Static Exchange Evaluation (SEE) on `square` for the current side to move on `board`.
 * Returns net material gain (>= 0) if the side to move initiates optimal captures on `square`.
 */
export function staticExchangeEval(board: Chess, square: string, depth = 0): number {
  if (depth >= 8) return 0;
  const target = board.get(square as Parameters<Chess['get']>[0]);
  if (!target) return 0;

  const captures = board
    .moves({ verbose: true })
    .filter((m) => m.to === square && m.captured);
  if (captures.length === 0) return 0;

  captures.sort((a, b) => PIECE_VALUES[a.piece] - PIECE_VALUES[b.piece]);
  const leastAttacker = captures[0];

  const next = new Chess(board.fen());
  const played = next.move({
    from: leastAttacker.from,
    to: leastAttacker.to,
    promotion: leastAttacker.promotion,
  });
  if (!played) return 0;

  const gain = PIECE_VALUES[target.type] - staticExchangeEval(next, square, depth + 1);
  return Math.max(0, gain);
}

/**
 * Strict check for genuine material sacrifices worthy of a Brilliant (!!) badge:
 * excludes check-escapes, equal trades/recaptures, 1-move checkmates, and forced/trivial positions.
 */
export function isGenuineMaterialSacrifice(
  fenBefore: string,
  fenAfter: string,
  fromSquare: string,
  toSquare: string,
  moverColor: 'w' | 'b'
): boolean {
  const before = new Chess(fenBefore);
  const after = new Chess(fenAfter);

  if (after.isCheckmate()) return false;
  if (before.inCheck()) return false;
  if (before.moves().length < 3) return false;

  const movedPiece = after.get(toSquare as Parameters<Chess['get']>[0]);
  if (!movedPiece || movedPiece.color !== moverColor) return false;

  // Determine material captured on toSquare (including en passant)
  const victimBefore = before.get(toSquare as Parameters<Chess['get']>[0]);
  let capturedVal = victimBefore ? PIECE_VALUES[victimBefore.type] : 0;
  if (!victimBefore && movedPiece.type === 'p' && fromSquare[0] !== toSquare[0]) {
    capturedVal = 1;
  }

  // Case A: The moved piece itself (N, B, R, Q) is sacrificed for >= 2 net points via recursive SEE
  if (movedPiece.type !== 'p' && movedPiece.type !== 'k') {
    const oppGain = staticExchangeEval(after, toSquare);
    if (oppGain - capturedVal >= 2) {
      return true;
    }
  }

  // Case B: Another non-pawn piece is left en prise as a deliberate counter-attacking sacrifice
  if (capturedVal <= 1) {
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'];
    for (const f of files) {
      for (const r of ranks) {
        const sq = `${f}${r}`;
        if (sq === toSquare) continue;
        const p = after.get(sq as Parameters<Chess['get']>[0]);
        if (p && p.color === moverColor && p.type !== 'p' && p.type !== 'k') {
          const oppGainNow = staticExchangeEval(after, sq);
          if (oppGainNow >= 3 && oppGainNow - capturedVal >= 2) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

export function buildItalianCoachText(params: {
  classification: MoveClassification;
  san: string;
  bestMoveSan?: string;
  fenBefore: string;
  fenAfter: string;
  to: string;
  color: 'w' | 'b';
  mateBefore?: number;
  mateAfter?: number;
  openingTip?: string;
  winDrop: number;
  greatReason?: 'only_move' | 'punish' | 'equalize';
  prevMoveWasError?: boolean;
}): string {
  const {
    classification,
    san,
    bestMoveSan,
    fenBefore,
    fenAfter,
    to,
    color,
    mateBefore,
    mateAfter,
    openingTip,
    winDrop,
    greatReason,
    prevMoveWasError,
  } = params;

  const after = new Chess(fenAfter);
  const movedPiece = after.get(to as Parameters<Chess['get']>[0]);
  const pieceName = movedPiece ? PIECE_NAMES_IT[movedPiece.type] : 'pezzo';
  const isCheckmate = after.isCheckmate();
  const isCheck = after.inCheck();
  const isCastle = san === 'O-O' || san === 'O-O-O';
  const isCapture = san.includes('x');
  const alt = bestMoveSan && bestMoveSan !== san ? ` Era preferibile ${bestMoveSan}.` : '';

  if (isCheckmate) {
    return `Scacco matto con ${san}! Partita chiusa in modo impeccabile.`;
  }

  switch (classification) {
    case 'book':
      return openingTip
        ? `Mossa da manuale (${san}): ${openingTip}`
        : `Mossa di teoria (${san}): segui i principi di apertura sviluppando i pezzi e lottando per il centro.`;

    case 'brilliant':
      return `Mossa geniale (!!): ${san} sacrifica materiale con il ${pieceName} per ottenere un vantaggio decisivo o un attacco imparabile!`;

    case 'great':
      if (greatReason === 'punish') {
        return `Mossa ottima (!): ${san} punisce subito l'errore avversario ribaltando o consolidando la partita!`;
      }
      if (greatReason === 'equalize') {
        return `Mossa ottima (!): ${san} era l'unica risorsa difensiva per salvare la partita e tornare in parita!`;
      }
      return `Mossa ottima (!): ${san} era praticamente l'unica mossa per mantenere il vantaggio e trovare il piano giusto.`;

    case 'best':
      if (isCastle) {
        return `Ottima mossa (${san}): metti il Re al sicuro e attivi la Torre verso il centro.`;
      }
      if (isCheck) {
        return `Mossa migliore (${san}): questo scacco di ${pieceName} mantiene l'iniziativa e mette pressione.`;
      }
      if (isCapture) {
        return `Mossa migliore (${san}): cattura precisa che migliora il bilancio della posizione.`;
      }
      return `Mossa migliore (${san}): scelta piu precisa del motore, coordina i pezzi e mantiene il controllo.`;

    case 'excellent':
      return `Mossa eccellente (${san}): quasi identica alla prima scelta del motore.${alt}`;

    case 'good':
      return `Mossa solida (${san}): mantiene la posizione equilibrata e non concede controgioco.`;

    case 'inaccuracy':
      return `Imprecisione (${san}): perdi leggermente l'iniziativa (${Math.round(winDrop)}% di probabilita).${alt}`;

    case 'mistake': {
      const hanging = isPieceSacrificedOrHanging(fenBefore, fenAfter, to, color);
      if (hanging) {
        return `Errore (${san}): il tuo ${pieceName} in ${to} resta esposto o mal difeso.${alt}`;
      }
      return `Errore (${san}): la posizione peggiora sensibilmente.${alt}`;
    }

    case 'miss': {
      if (mateBefore !== undefined && mateAfter === undefined) {
        return `Occasione mancata (${san}): avevi un matto forzato in posizione!${alt}`;
      }
      if (prevMoveWasError) {
        return `Occasione mancata (${san}): non hai punito l'errore appena commesso dall'avversario.${alt}`;
      }
      return `Occasione mancata (${san}): potevi sfruttare una tattica o un vantaggio netto.${alt}`;
    }

    case 'blunder': {
      if (mateAfter !== undefined) {
        return `Blunder grave (${san}): questa mossa permette all'avversario un matto forzato!${alt}`;
      }
      const hanging = isPieceSacrificedOrHanging(fenBefore, fenAfter, to, color);
      if (hanging) {
        return `Blunder (${san}): lasci il ${pieceName} in ${to} in presa o regali materiale.${alt}`;
      }
      return `Blunder (${san}): errore grave che ribalta o compromette la partita.${alt}`;
    }
  }
}
