import { Chess } from 'chess.js';
import type {
  ClassificationCounts,
  GameReview,
  MoveClassification,
  MoveReview,
  StoredGame,
} from '../types/chess';
import { stockfishService } from '../services/stockfish';
import {
  buildItalianCoachText,
  isGenuineMaterialSacrifice,
} from './coachItalian';
import { matchOpeningBook } from './openingsBook';

export interface ClassificationMeta {
  key: MoveClassification;
  label: string;
  shortSymbol: string;
  colorHex: string;
  bgClass: string;
  textClass: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    key: 'brilliant',
    label: 'Geniale',
    shortSymbol: '!!',
    colorHex: '#26c6da',
    bgClass: 'bg-cyan-500/20 border-cyan-400/50',
    textClass: 'text-cyan-300',
  },
  great: {
    key: 'great',
    label: 'Ottima',
    shortSymbol: '!',
    colorHex: '#5c9eff',
    bgClass: 'bg-blue-500/20 border-blue-400/50',
    textClass: 'text-blue-300',
  },
  best: {
    key: 'best',
    label: 'Migliore',
    shortSymbol: '★',
    colorHex: '#81b64c',
    bgClass: 'bg-emerald-500/20 border-emerald-400/50',
    textClass: 'text-emerald-300',
  },
  excellent: {
    key: 'excellent',
    label: 'Eccellente',
    shortSymbol: '✓',
    colorHex: '#96bc4b',
    bgClass: 'bg-lime-500/20 border-lime-400/50',
    textClass: 'text-lime-300',
  },
  good: {
    key: 'good',
    label: 'Buona',
    shortSymbol: '•',
    colorHex: '#94a3b8',
    bgClass: 'bg-slate-500/20 border-slate-400/40',
    textClass: 'text-slate-300',
  },
  book: {
    key: 'book',
    label: 'Da manuale',
    shortSymbol: '📖',
    colorHex: '#d5a47d',
    bgClass: 'bg-amber-700/25 border-amber-500/50',
    textClass: 'text-amber-200',
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Imprecisione',
    shortSymbol: '?!',
    colorHex: '#f7c631',
    bgClass: 'bg-yellow-500/20 border-yellow-400/50',
    textClass: 'text-yellow-300',
  },
  mistake: {
    key: 'mistake',
    label: 'Errore',
    shortSymbol: '?',
    colorHex: '#e6912c',
    bgClass: 'bg-orange-500/20 border-orange-400/50',
    textClass: 'text-orange-300',
  },
  miss: {
    key: 'miss',
    label: 'Occasione mancata',
    shortSymbol: '×',
    colorHex: '#ff7769',
    bgClass: 'bg-rose-500/20 border-rose-400/50',
    textClass: 'text-rose-300',
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    shortSymbol: '??',
    colorHex: '#fa412d',
    bgClass: 'bg-red-600/25 border-red-500/60',
    textClass: 'text-red-300',
  },
};

export function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

/**
 * Lichess / Chess.com style Win% formula from White's centipawn perspective.
 * Returns 0..100 for White.
 */
export function cpToWinPercent(cp: number, mate?: number): number {
  if (mate !== undefined && mate !== 0) {
    return mate > 0 ? 100 : 0;
  }
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Win% from the perspective of `color`.
 */
export function playerWinPercent(cpWhite: number, mateWhite: number | undefined, color: 'w' | 'b'): number {
  const whiteWin = cpToWinPercent(cpWhite, mateWhite);
  return color === 'w' ? whiteWin : 100 - whiteWin;
}

/**
 * Accuracy 0..100 from win% drop (Lichess accuracy formula).
 */
export function computeMoveAccuracy(winBefore: number, winAfter: number): number {
  const drop = Math.max(0, winBefore - winAfter);
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return Math.max(0, Math.min(100, Number(raw.toFixed(1))));
}

export function estimatePerfElo(accuracy: number, baselineElo = 1500): number {
  const delta = (accuracy - 75) * 28;
  return Math.max(400, Math.min(2900, Math.round(baselineElo + delta)));
}

export interface ClassifyMoveInput {
  playedUci: string;
  bestUci?: string;
  winBefore: number;
  winAfter: number;
  secondBestWin?: number;
  isBook: boolean;
  isSacrifice: boolean;
  ply?: number;
  playerElo?: number;
  legalMovesCount?: number;
  isTrivialRecapture?: boolean;
  prevMoveWasError?: boolean;
  isCheckmateDelivered?: boolean;
  mateBeforeForMover?: boolean;
  mateAfterForMover?: boolean;
  mateAfterForOpponent?: boolean;
  alreadyCompletelyWinning?: boolean;
}

export function getEloThresholds(playerElo = 1500) {
  if (playerElo < 1200) {
    return {
      brilliantGap: 5,
      brilliantMaxWinBefore: 86,
      brilliantMinWinAfter: 46,
      brilliantAllowNearTop: true,
      greatGap: 12,
    };
  }
  if (playerElo < 1800) {
    return {
      brilliantGap: 8,
      brilliantMaxWinBefore: 82,
      brilliantMinWinAfter: 50,
      brilliantAllowNearTop: true,
      greatGap: 15,
    };
  }
  return {
    brilliantGap: 12,
    brilliantMaxWinBefore: 78,
    brilliantMinWinAfter: 52,
    brilliantAllowNearTop: false,
    greatGap: 18,
  };
}

export function detectGreatReason(input: ClassifyMoveInput): 'only_move' | 'punish' | 'equalize' | undefined {
  const {
    playedUci,
    bestUci,
    winBefore,
    winAfter,
    secondBestWin,
    legalMovesCount = 10,
    isTrivialRecapture = false,
    prevMoveWasError = false,
    playerElo = 1500,
  } = input;

  if (secondBestWin === undefined || legalMovesCount < 3 || isTrivialRecapture) return undefined;
  const winDrop = Math.max(0, winBefore - winAfter);
  const isEngineTop = bestUci ? playedUci === bestUci : winDrop <= 0.5;
  if (!isEngineTop && winDrop > 0.5) return undefined;

  const eloCfg = getEloThresholds(playerElo);
  const gap = winAfter - secondBestWin;

  if (prevMoveWasError && winAfter >= 65 && gap >= 12) return 'punish';
  if (secondBestWin <= 35 && winAfter >= 46 && gap >= 12) return 'equalize';
  if (gap >= eloCfg.greatGap && winAfter >= 45 && winBefore < 88) return 'only_move';
  return undefined;
}

export function getTerminalEval(fen: string): { cp: number; mate?: number } | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      // Side to move is checkmated, so the opposite color won
      return chess.turn() === 'b' ? { cp: 10000, mate: 1 } : { cp: -10000, mate: -1 };
    }
    if (chess.isDraw()) {
      return { cp: 0, mate: undefined };
    }
  } catch {
    // ignore invalid fen
  }
  return null;
}

export function classifyMove(input: ClassifyMoveInput): MoveClassification {
  const {
    playedUci,
    bestUci,
    winBefore,
    winAfter,
    secondBestWin,
    isBook,
    isSacrifice,
    ply = 10,
    playerElo = 1500,
    isTrivialRecapture = false,
    prevMoveWasError = false,
    isCheckmateDelivered,
    mateBeforeForMover,
    mateAfterForMover,
    mateAfterForOpponent,
    alreadyCompletelyWinning,
  } = input;

  if (isBook) return 'book';
  if (isCheckmateDelivered) return 'best';

  const winDrop = Math.max(0, winBefore - winAfter);
  const epl = winDrop / 100; // Expected Points Loss (0.00 .. 1.00)
  const isEngineTop = bestUci ? playedUci === bestUci : epl <= 0.005;
  const eloCfg = getEloThresholds(playerElo);

  // Missed forced mate or major blunder allowing mate
  if (mateBeforeForMover && !mateAfterForMover && epl >= 0.06) {
    return 'miss';
  }
  if (mateAfterForOpponent && !mateBeforeForMover && epl >= 0.08) {
    return 'blunder';
  }

  // Brilliant (!!): genuine non-trade sacrifice, Elo-scaled uniqueness & game-state guardrails
  const hasClearBrilliantEdge =
    secondBestWin === undefined
      ? Boolean(mateAfterForMover)
      : winAfter - secondBestWin >= eloCfg.brilliantGap;
  if (
    isSacrifice &&
    ply >= 7 &&
    !isTrivialRecapture &&
    (isEngineTop || (eloCfg.brilliantAllowNearTop && winDrop <= 1.2)) &&
    !alreadyCompletelyWinning &&
    winBefore < eloCfg.brilliantMaxWinBefore &&
    winAfter >= eloCfg.brilliantMinWinAfter &&
    (hasClearBrilliantEdge || Boolean(mateAfterForMover))
  ) {
    return 'brilliant';
  }

  // Great (!): Chess.com V2 3-case rule (only good move, equalizer, or punisher)
  if (detectGreatReason(input) !== undefined) {
    return 'great';
  }

  // Chess.com Expected Points V2 standard thresholds
  if (isEngineTop || epl <= 0.005) return 'best';
  if (epl <= 0.02) return 'excellent';
  if (epl <= 0.05) return 'good';
  if (epl <= 0.10) return 'inaccuracy';

  // Miss (×): failed to punish opponent's blunder/mistake OR threw away a winning advantage
  if (prevMoveWasError && epl >= 0.10 && winAfter >= 40 && !mateAfterForOpponent) {
    return 'miss';
  }
  if (winBefore >= 75 && epl >= 0.12 && winAfter >= 45 && !mateAfterForOpponent && !isEngineTop) {
    return 'miss';
  }

  if (epl <= 0.20) return 'mistake';
  return 'blunder';
}

export function uciToSan(fen: string, uci: string): string | undefined {
  if (!uci || uci.length < 4) return undefined;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return move?.san;
  } catch {
    return undefined;
  }
}

export function uciLineToSan(fen: string, uciMoves: string[], maxMoves = 4): string[] {
  const result: string[] = [];
  try {
    const chess = new Chess(fen);
    for (const uci of uciMoves.slice(0, maxMoves)) {
      if (!uci || uci.length < 4) break;
      const mv = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!mv) break;
      result.push(mv.san);
    }
  } catch {
    // ignore partial pv errors
  }
  return result;
}

export const DEMO_GAME: StoredGame = {
  id: 'demo-italiana-coach',
  playedAt: Date.now(),
  speed: 'rapid',
  rated: false,
  whiteName: 'Tu (Demo)',
  whiteRating: 1380,
  blackName: 'Avversario Demo',
  blackRating: 1395,
  userColor: 'w',
  result: 'win',
  status: 'mate',
  pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O 12. Rfe1 c6 13. Ne4 Qb6 14. Qa3 Be6 15. Nc5 Nf5 16. Nxe6 fxe6 17. Rxe6 Nxd4 18. Bxd5 Nxf3+ 19. Qxf3 Rxf3 20. Re8#',
  opening: {
    eco: 'C54',
    name: 'Partita Italiana - Gioco Piano',
    ply: 10,
  },
  source: 'lab',
};

function parseGameMoves(game: StoredGame): Array<{
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
}> {
  const chess = new Chess();
  if (game.pgn) {
    try {
      chess.loadPgn(game.pgn);
    } catch {
      // Fallback to uciMoves if PGN fails
    }
  }
  const verbose = chess.history({ verbose: true });
  if (verbose.length === 0 && game.uciMoves && game.uciMoves.length > 0) {
    const replay = new Chess();
    for (const uci of game.uciMoves) {
      try {
        replay.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
      } catch {
        break;
      }
    }
    return buildMoveSnapshots(replay.history({ verbose: true }));
  }
  return buildMoveSnapshots(verbose);
}

function buildMoveSnapshots(
  verboseMoves: ReturnType<Chess['history']> extends Array<infer T> ? T[] : never
) {
  const replay = new Chess();
  const result = [];
  for (let i = 0; i < verboseMoves.length; i++) {
    const m = verboseMoves[i] as {
      from: string;
      to: string;
      san: string;
      color: 'w' | 'b';
      promotion?: string;
    };
    const fenBefore = replay.fen();
    replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    const fenAfter = replay.fen();
    result.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion ?? ''}`,
      from: m.from,
      to: m.to,
      fenBefore,
      fenAfter,
    });
  }
  return result;
}

function finalizeReview(
  game: StoredGame,
  moves: MoveReview[],
  depth: number,
  isQuickLichessEval: boolean
): GameReview {
  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();
  const whiteAccs: number[] = [];
  const blackAccs: number[] = [];

  for (const m of moves) {
    if (m.color === 'w') {
      whiteCounts[m.classification]++;
      whiteAccs.push(m.accuracy);
    } else {
      blackCounts[m.classification]++;
      blackAccs.push(m.accuracy);
    }
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 100 : Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1));

  const whiteAccuracy = avg(whiteAccs);
  const blackAccuracy = avg(blackAccs);
  const userAccuracy = game.userColor === 'w' ? whiteAccuracy : blackAccuracy;

  return {
    gameId: game.id,
    analyzedAt: Date.now(),
    depth,
    isQuickLichessEval,
    whiteAccuracy,
    blackAccuracy,
    userAccuracy,
    whitePerfElo: estimatePerfElo(whiteAccuracy, game.whiteRating ?? 1500),
    blackPerfElo: estimatePerfElo(blackAccuracy, game.blackRating ?? 1500),
    counts: {
      white: whiteCounts,
      black: blackCounts,
    },
    moves,
  };
}

/**
 * Instant 0ms review using pre-existing Lichess server evaluations (`evals=true`),
 * so historical games already analyzed on Lichess get immediate Accuracy % and Blunder/Mistake stats.
 */
export function computeQuickReviewFromLichessEvals(game: StoredGame): GameReview | null {
  if (!game.lichessEvals || game.lichessEvals.length === 0) return null;
  const parsed = parseGameMoves(game);
  if (parsed.length === 0) return null;

  const sanHistory: string[] = [];
  const openingBookMaxPly = Math.max(game.opening?.ply ?? 0, 10);
  const moveReviews: MoveReview[] = [];

  for (let i = 0; i < parsed.length; i++) {
    const step = parsed[i];
    sanHistory.push(step.san);

    const prevEval = i === 0 ? { eval: 20 } : game.lichessEvals[i - 1];
    const currEval = game.lichessEvals[i] ?? prevEval;

    const terminalAfter = getTerminalEval(step.fenAfter);
    const evalBeforeCp = prevEval?.eval ?? (prevEval?.mate ? (prevEval.mate > 0 ? 2000 : -2000) : 20);
    const evalAfterCp = terminalAfter
      ? terminalAfter.cp
      : (currEval?.eval ?? (currEval?.mate ? (currEval.mate > 0 ? 2000 : -2000) : evalBeforeCp));
    const mateBefore = prevEval?.mate;
    const mateAfter = terminalAfter ? terminalAfter.mate : currEval?.mate;

    const winBefore = playerWinPercent(evalBeforeCp, mateBefore, step.color);
    const winAfter = playerWinPercent(evalAfterCp, mateAfter, step.color);
    const winDrop = Math.max(0, Number((winBefore - winAfter).toFixed(1)));
    const accuracy = computeMoveAccuracy(winBefore, winAfter);

    const bookMatch = matchOpeningBook(sanHistory, openingBookMaxPly);
    const isLichessOpeningPly = game.opening?.ply !== undefined && step.ply <= game.opening.ply;
    const isBook = bookMatch.inBook || isLichessOpeningPly;
    const isCheckmateDelivered = step.san.includes('#');

    const prevReview = moveReviews[moveReviews.length - 1];
    const prevMoveWasError =
      prevReview?.classification === 'mistake' || prevReview?.classification === 'blunder';
    const playerElo = step.color === 'w' ? game.whiteRating : game.blackRating;

    const classification = classifyMove({
      playedUci: step.uci,
      winBefore,
      winAfter,
      isBook,
      isSacrifice: false, // Full sacrifice/brilliant detection requires local Stockfish MultiPV
      ply: step.ply,
      playerElo,
      prevMoveWasError,
      isCheckmateDelivered,
      mateBeforeForMover:
        mateBefore !== undefined && ((step.color === 'w' && mateBefore > 0) || (step.color === 'b' && mateBefore < 0)),
      mateAfterForMover:
        mateAfter !== undefined && ((step.color === 'w' && mateAfter > 0) || (step.color === 'b' && mateAfter < 0)),
      mateAfterForOpponent:
        mateAfter !== undefined && ((step.color === 'w' && mateAfter < 0) || (step.color === 'b' && mateAfter > 0)),
    });

    const coachText = buildItalianCoachText({
      classification,
      san: step.san,
      fenBefore: step.fenBefore,
      fenAfter: step.fenAfter,
      to: step.to,
      color: step.color,
      mateBefore,
      mateAfter,
      openingTip: bookMatch.tip,
      winDrop,
      prevMoveWasError,
    });

    moveReviews.push({
      ...step,
      evalBeforeCp,
      evalAfterCp,
      mateBefore,
      mateAfter,
      winBefore,
      winAfter,
      winDrop,
      accuracy,
      classification,
      coachText,
    });
  }

  return finalizeReview(game, moveReviews, 14, true);
}

/**
 * Full Stockfish WASM MultiPV=2 analysis.
 * Reuses evaluation of position `after ply i` as `before ply i+1` to halve computation time on mobile.
 */
export async function analyzeGameWithStockfish(
  game: StoredGame,
  opts: {
    depth: number;
    onProgress?: (done: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<GameReview> {
  const parsed = parseGameMoves(game);
  if (parsed.length === 0) {
    return finalizeReview(game, [], opts.depth, false);
  }

  await stockfishService.init();

  const totalPositions = parsed.length + 1;
  const evals: Array<{
    cp: number;
    mate?: number;
    bestUci?: string;
    secondCp?: number;
    secondMate?: number;
    pv?: string[];
  }> = [];

  for (let i = 0; i < totalPositions; i++) {
    if (opts.signal?.aborted) {
      throw new DOMException('Analisi annullata', 'AbortError');
    }
    const fen = i < parsed.length ? parsed[i].fenBefore : parsed[parsed.length - 1].fenAfter;
    const terminal = getTerminalEval(fen);
    if (terminal) {
      evals.push({
        cp: terminal.cp,
        mate: terminal.mate,
      });
      opts.onProgress?.(i + 1, totalPositions);
      continue;
    }
    const res = await stockfishService.evaluate(fen, {
      depth: opts.depth,
      multiPv: 2,
      signal: opts.signal,
    });
    const line1 = res.lines[0];
    const line2 = res.lines[1];
    evals.push({
      cp: line1?.cp ?? 0,
      mate: line1?.mate,
      bestUci: line1?.pv?.[0],
      secondCp: line2?.cp,
      secondMate: line2?.mate,
      pv: line1?.pv,
    });
    opts.onProgress?.(i + 1, totalPositions);
  }

  const sanHistory: string[] = [];
  const openingBookMaxPly = Math.max(game.opening?.ply ?? 0, 10);
  const moveReviews: MoveReview[] = [];

  for (let i = 0; i < parsed.length; i++) {
    const step = parsed[i];
    sanHistory.push(step.san);

    const before = evals[i];
    const after = evals[i + 1];

    const winBefore = playerWinPercent(before.cp, before.mate, step.color);
    const winAfter = playerWinPercent(after.cp, after.mate, step.color);
    const winDrop = Math.max(0, Number((winBefore - winAfter).toFixed(1)));
    const accuracy = computeMoveAccuracy(winBefore, winAfter);

    const secondBestWin =
      before.secondCp !== undefined || before.secondMate !== undefined
        ? playerWinPercent(before.secondCp ?? 0, before.secondMate, step.color)
        : undefined;

    const bookMatch = matchOpeningBook(sanHistory, openingBookMaxPly);
    const isLichessOpeningPly = game.opening?.ply !== undefined && step.ply <= game.opening.ply;
    const isBook = bookMatch.inBook || isLichessOpeningPly;

    const isSacrifice =
      !isBook &&
      isGenuineMaterialSacrifice(step.fenBefore, step.fenAfter, step.from, step.to, step.color);
    const isCheckmateDelivered = step.san.includes('#');

    const prevReview = moveReviews[moveReviews.length - 1];
    const prevMoveWasError =
      prevReview?.classification === 'mistake' || prevReview?.classification === 'blunder';
    const isTrivialRecapture =
      Boolean(prevReview && prevReview.to === step.to && step.san.includes('x'));
    const legalMovesCount = new Chess(step.fenBefore).moves().length;
    const playerElo = step.color === 'w' ? game.whiteRating : game.blackRating;

    const classifyInput: ClassifyMoveInput = {
      playedUci: step.uci,
      bestUci: before.bestUci,
      winBefore,
      winAfter,
      secondBestWin,
      isBook,
      isSacrifice,
      ply: step.ply,
      playerElo,
      legalMovesCount,
      isTrivialRecapture,
      prevMoveWasError,
      isCheckmateDelivered,
      mateBeforeForMover:
        before.mate !== undefined && ((step.color === 'w' && before.mate > 0) || (step.color === 'b' && before.mate < 0)),
      mateAfterForMover:
        after.mate !== undefined && ((step.color === 'w' && after.mate > 0) || (step.color === 'b' && after.mate < 0)),
      mateAfterForOpponent:
        after.mate !== undefined && ((step.color === 'w' && after.mate < 0) || (step.color === 'b' && after.mate > 0)),
      alreadyCompletelyWinning: winBefore >= 85,
    };

    const classification = classifyMove(classifyInput);
    const greatReason =
      classification === 'great' ? detectGreatReason(classifyInput) : undefined;

    const bestMoveSan = before.bestUci ? uciToSan(step.fenBefore, before.bestUci) : undefined;
    const pvSan = before.pv ? uciLineToSan(step.fenBefore, before.pv, 4) : undefined;

    const coachText = buildItalianCoachText({
      classification,
      san: step.san,
      bestMoveSan,
      fenBefore: step.fenBefore,
      fenAfter: step.fenAfter,
      to: step.to,
      color: step.color,
      mateBefore: before.mate,
      mateAfter: after.mate,
      openingTip: bookMatch.tip,
      winDrop,
      greatReason,
      prevMoveWasError,
    });

    moveReviews.push({
      ...step,
      evalBeforeCp: before.cp,
      evalAfterCp: after.cp,
      mateBefore: before.mate,
      mateAfter: after.mate,
      bestMoveUci: before.bestUci,
      bestMoveSan,
      pvSan,
      winBefore,
      winAfter,
      winDrop,
      accuracy,
      classification,
      coachText,
    });
  }

  return finalizeReview(game, moveReviews, opts.depth, false);
}
