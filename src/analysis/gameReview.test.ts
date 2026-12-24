import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  buildItalianCoachText,
  isGenuineMaterialSacrifice,
  staticExchangeEval,
} from './coachItalian';
import { createBoardSeek } from '../services/lichessBoardApi';
import { computePeriodSummary } from './eloStats';
import {
  classifyMove,
  computeMoveAccuracy,
  computeQuickReviewFromLichessEvals,
  cpToWinPercent,
  DEMO_GAME,
  detectGreatReason,
  getTerminalEval,
  uciLineToSan,
} from './gameReview';
import { CURATED_OPENINGS, getNextOpeningMove, matchOpeningBook } from './openingsBook';
import { CHESS_TRAPS } from '../data/traps';
import { ATTACK_GUIDES } from '../data/attackGuides';
import type { StoredGame } from '../types/chess';

describe('gameReview math & classification', () => {
  it('converts centipawns and mates to win%', () => {
    expect(cpToWinPercent(0)).toBeCloseTo(50, 1);
    expect(cpToWinPercent(300)).toBeGreaterThan(70);
    expect(cpToWinPercent(300)).toBeLessThan(85);
    expect(cpToWinPercent(0, 2)).toBe(100);
    expect(cpToWinPercent(0, -1)).toBe(0);
  });

  it('computes move accuracy from win% drop', () => {
    expect(computeMoveAccuracy(50, 50)).toBe(100);
    expect(computeMoveAccuracy(55, 50)).toBeGreaterThan(75);
    expect(computeMoveAccuracy(80, 20)).toBeLessThan(15);
  });

  it('classifies all move types accurately', () => {
    expect(
      classifyMove({
        playedUci: 'e2e4',
        bestUci: 'e2e4',
        winBefore: 52,
        winAfter: 52,
        isBook: true,
        isSacrifice: false,
      })
    ).toBe('book');

    expect(
      classifyMove({
        playedUci: 'c4f7',
        bestUci: 'c4f7',
        winBefore: 55,
        winAfter: 72,
        secondBestWin: 52,
        isBook: false,
        isSacrifice: true,
        ply: 15,
      })
    ).toBe('brilliant');

    expect(
      classifyMove({
        playedUci: 'd1h5',
        bestUci: 'd1h5',
        winBefore: 60,
        winAfter: 62,
        secondBestWin: 45,
        isBook: false,
        isSacrifice: false,
        playerElo: 1500,
      })
    ).toBe('great');

    expect(
      classifyMove({
        playedUci: 'g1f3',
        bestUci: 'g1f3',
        winBefore: 52,
        winAfter: 52,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('best');

    expect(
      classifyMove({
        playedUci: 'f1e2',
        bestUci: 'f1c4',
        winBefore: 52,
        winAfter: 50,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('excellent');

    expect(
      classifyMove({
        playedUci: 'h2h3',
        bestUci: 'f1c4',
        winBefore: 52,
        winAfter: 48,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('good');

    expect(
      classifyMove({
        playedUci: 'a2a3',
        bestUci: 'd2d4',
        winBefore: 55,
        winAfter: 46,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('inaccuracy');

    expect(
      classifyMove({
        playedUci: 'h2h3',
        bestUci: 'd2d4',
        winBefore: 55,
        winAfter: 40,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('mistake');

    expect(
      classifyMove({
        playedUci: 'a2a3',
        bestUci: 'd1h5',
        winBefore: 82,
        winAfter: 65,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('miss');

    expect(
      classifyMove({
        playedUci: 'g2g4',
        bestUci: 'e2e4',
        winBefore: 55,
        winAfter: 25,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('blunder');
  });

  it('converts UCI lines to SAN and includes valid DEMO_GAME', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(uciLineToSan(startFen, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
    ]);
    expect(DEMO_GAME.pgn).toContain('Re8#');
    expect(DEMO_GAME.opening?.name).toContain('Italiana');
  });

  it('generates Italian coach text for classifications', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const text = buildItalianCoachText({
      classification: 'blunder',
      san: 'e4',
      bestMoveSan: 'd4',
      fenBefore: startFen,
      fenAfter: afterE4,
      to: 'e4',
      color: 'w',
      winDrop: 25,
    });
    expect(text).toContain('Blunder');
    expect(text).toContain('d4');
  });

  it('computes instant quick review from Lichess evals', () => {
    const sampleGame: StoredGame = {
      id: 'test-lichess-1',
      playedAt: Date.now(),
      speed: 'blitz',
      rated: true,
      whiteName: 'Mario',
      whiteRating: 1450,
      blackName: 'Luigi',
      blackRating: 1440,
      userColor: 'w',
      result: 'win',
      status: 'mate',
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3',
      opening: { eco: 'C53', name: 'Italian Game', ply: 6 },
      lichessEvals: [
        { eval: 25 },
        { eval: 20 },
        { eval: 30 },
        { eval: 25 },
        { eval: 35 },
        { eval: 30 },
        { eval: 40 },
      ],
      source: 'lichess',
    };

    const review = computeQuickReviewFromLichessEvals(sampleGame);
    expect(review).not.toBeNull();
    expect(review?.isQuickLichessEval).toBe(true);
    expect(review?.moves.length).toBe(7);
    expect(review?.whiteAccuracy).toBeGreaterThan(90);
    expect(review?.moves[0].classification).toBe('book');
  });
});

describe('openingsBook', () => {
  it('matches Partita Italiana, Londra, and Siciliana', () => {
    expect(matchOpeningBook(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']).openingName).toContain(
      'Gioco Piano'
    );
    expect(matchOpeningBook(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3']).openingName).toContain(
      'Gioco Pianissimo'
    );
    expect(matchOpeningBook(['d4', 'd5', 'Bf4']).openingName).toContain('Londra');
    expect(matchOpeningBook(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6']).openingName).toContain(
      'Siciliana'
    );
  });

  it('guides next move in Opening Lab', () => {
    const italiana = CURATED_OPENINGS.find((o) => o.id === 'italiana-gioco-piano')!;
    expect(italiana).toBeDefined();
    const step = getNextOpeningMove(italiana, ['e4', 'e5', 'Nf3', 'Nc6']);
    expect(step.inLine).toBe(true);
    expect(step.nextMove?.san).toBe('Bc4');
    expect(step.nextMove?.from).toBe('f1');
    expect(step.nextMove?.to).toBe('c4');
  });
});

describe('createBoardSeek', () => {
  it('reads the full response stream and formats standard Rapid seek params', async () => {
    let readCount = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        readCount++;
        if (readCount <= 2) {
          controller.enqueue(new Uint8Array([10]));
        } else {
          controller.close();
        }
      },
    });

    let capturedBody = '';
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      capturedBody = String(init?.body ?? '');
      return new Response(stream, { status: 200 });
    }) as typeof fetch;

    try {
      const ctrl = new AbortController();
      await createBoardSeek('tok123', { timeMinutes: 10, incrementSeconds: 0, rated: true }, ctrl.signal);
      expect(readCount).toBe(3);
      expect(capturedBody).toContain('variant=standard');
      expect(capturedBody).toContain('time=10');
      expect(capturedBody).toContain('increment=0');
      expect(capturedBody).toContain('rated=true');
      expect(capturedBody).not.toContain('color=random');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('checkmate evaluation fix & eloStats', () => {
  it('evaluates terminal checkmate positions accurately without 99% drop', () => {
    // Fool's mate: Black checkmates White
    const blackMatesFen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    expect(getTerminalEval(blackMatesFen)).toEqual({ cp: -10000, mate: -1 });

    // Scholar's mate: White checkmates Black
    const whiteMatesFen = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';
    expect(getTerminalEval(whiteMatesFen)).toEqual({ cp: 10000, mate: 1 });

    // Delivering checkmate is ALWAYS best (or brilliant if sacrifice), never blunder
    expect(
      classifyMove({
        playedUci: 'e1e8',
        bestUci: 'e1e8',
        winBefore: 99,
        winAfter: 100,
        isBook: false,
        isSacrifice: false,
        isCheckmateDelivered: true,
      })
    ).toBe('best');

    // Quick review on a game ending in checkmate keeps winAfter=100, winDrop=0
    const mateGame: StoredGame = {
      ...DEMO_GAME,
      id: 'mate-test',
      lichessEvals: Array.from({ length: 39 }, () => ({ eval: 400 })),
    };
    const rev = computeQuickReviewFromLichessEvals(mateGame);
    expect(rev).not.toBeNull();
    const lastMove = rev!.moves[rev!.moves.length - 1];
    expect(lastMove.san).toBe('Re8#');
    expect(lastMove.winAfter).toBe(100);
    expect(lastMove.winDrop).toBe(0);
    expect(lastMove.accuracy).toBe(100);
    expect(lastMove.classification).toBe('best');
  });

  it('computes daily, weekly, and monthly ELO stats cleanly', () => {
    const now = Date.UTC(2026, 11, 24, 12, 0, 0);
    const dayMs = 24 * 60 * 60 * 1000;
    const sampleGames: StoredGame[] = [
      {
        ...DEMO_GAME,
        id: 'g1',
        source: 'lichess',
        speed: 'rapid',
        rated: true,
        playedAt: now - 2 * 60 * 60 * 1000, // today
        userColor: 'w',
        result: 'win',
        whiteRating: 1512,
        whiteRatingDiff: 12,
      },
      {
        ...DEMO_GAME,
        id: 'g2',
        source: 'lichess',
        speed: 'rapid',
        rated: true,
        playedAt: now - 3 * dayMs, // this week
        userColor: 'b',
        result: 'loss',
        blackRating: 1500,
        blackRatingDiff: -8,
      },
      {
        ...DEMO_GAME,
        id: 'g3',
        source: 'lichess',
        speed: 'rapid',
        rated: true,
        playedAt: now - 15 * dayMs, // this month
        userColor: 'w',
        result: 'win',
        whiteRating: 1508,
        whiteRatingDiff: 10,
      },
    ];

    const history = {
      name: 'Rapid',
      speed: 'rapid' as const,
      points: [
        { timestamp: now - 35 * dayMs, rating: 1470 },
        { timestamp: now - 15 * dayMs, rating: 1508 },
        { timestamp: now, rating: 1512 },
      ],
    };

    const daily = computePeriodSummary(sampleGames, history, 'rapid', 'day', now);
    expect(daily.gamesCount).toBe(1);
    expect(daily.eloDelta).toBe(12);

    const weekly = computePeriodSummary(sampleGames, history, 'rapid', 'week', now);
    expect(weekly.gamesCount).toBe(2);
    expect(weekly.eloDelta).toBe(4);

    const monthly = computePeriodSummary(sampleGames, history, 'rapid', 'month', now);
    expect(monthly.gamesCount).toBe(3);
    expect(monthly.eloDelta).toBe(42);
    expect(monthly.peakElo).toBe(1512);
  });
});

describe('isGenuineMaterialSacrifice & strict brilliant rules', () => {
  it('rejects equal trades like Bxd2+ (B for N) and Nxe6 (N for B)', () => {
    // Real Gioco Piano: White has Bd2, Black plays Bxd2+, White recaptures Nbxd2
    const c1 = new Chess();
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2']) {
      c1.move(m);
    }
    const fenBeforeTrade = c1.fen();
    c1.move('Bxd2+');
    const fenAfterTrade = c1.fen();
    expect(isGenuineMaterialSacrifice(fenBeforeTrade, fenAfterTrade, 'b4', 'd2', 'b')).toBe(
      false
    );

    // Position where White Knight on c5 takes Bishop on e6, recaptured by pawn f7xe6
    const c2 = new Chess('r2q1rk1/pp2ppbp/2n1b1p1/2N5/8/8/PPPPPPPP/R1BQKB1R w KQ - 0 10');
    const fenBeforeNxe6 = c2.fen();
    c2.move('Nxe6');
    const fenAfterNxe6 = c2.fen();
    expect(isGenuineMaterialSacrifice(fenBeforeNxe6, fenAfterNxe6, 'c5', 'e6', 'w')).toBe(false);
  });

  it('detects true Greek Gift sacrifice (Bxh7+ Kxh7) and Exchange sacrifice (Rxc3 bxc3)', () => {
    // Greek Gift: White Bishop on d3 takes h7 pawn, Black King can legally capture Kxh7
    const gg = new Chess('r1bq1rk1/pppn1ppp/4pn2/3p4/1b1P4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 8');
    const fenBeforeGG = gg.fen();
    gg.move('Bxh7+');
    const fenAfterGG = gg.fen();
    expect(isGenuineMaterialSacrifice(fenBeforeGG, fenAfterGG, 'd3', 'h7', 'w')).toBe(true);

    // Pure Exchange sacrifice: White Rook on c1 takes Knight on c3, Black pawn b4xc3 (no recapture) -> net -2
    const ex = new Chess('r4rk1/pp1q1ppp/2n1p3/3p4/1p6/2nP4/P4PPP/2R2RK1 w - - 0 16');
    const fenBeforeEx = ex.fen();
    ex.move('Rxc3');
    const fenAfterEx = ex.fen();
    expect(isGenuineMaterialSacrifice(fenBeforeEx, fenAfterEx, 'c1', 'c3', 'w')).toBe(true);
  });

  it('does not mark non-unique sacrifices or 1-move checkmates as brilliant', () => {
    // Non-unique sacrifice (2nd best move is almost equally good) -> 'best'
    expect(
      classifyMove({
        playedUci: 'd3h7',
        bestUci: 'd3h7',
        winBefore: 55,
        winAfter: 65,
        secondBestWin: 64,
        isBook: false,
        isSacrifice: true,
        ply: 15,
      })
    ).toBe('best');

    // 1-move checkmate even if piece is attacked -> 'best'
    expect(
      classifyMove({
        playedUci: 'e1e8',
        bestUci: 'e1e8',
        winBefore: 99,
        winAfter: 100,
        isBook: false,
        isSacrifice: true,
        isCheckmateDelivered: true,
        ply: 39,
      })
    ).toBe('best');
  });
});

describe('Expected Points V2, recursive SEE, Elo scaling, Great & Miss', () => {
  it('computes recursive SEE for equal trade vs pure sacrifice', () => {
    const c = new Chess();
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+', 'Bd2', 'Bxd2+']) {
      c.move(m);
    }
    expect(staticExchangeEval(c, 'd2')).toBe(3);
  });

  it('rejects check-escape captures as sacrifices', () => {
    const c = new Chess('rnbqk2r/pppp1ppp/5n2/2b1p3/4P3/2NP1N2/PPPb1PPP/R2QK2R w KQkq - 0 7');
    const fenBefore = c.fen();
    c.move('Qxd2');
    const fenAfter = c.fen();
    expect(isGenuineMaterialSacrifice(fenBefore, fenAfter, 'd1', 'd2', 'w')).toBe(false);
  });

  it('applies Chess.com Expected Points V2 standard thresholds', () => {
    const base = { playedUci: 'a2a3', bestUci: 'e2e4', isBook: false, isSacrifice: false };
    expect(classifyMove({ ...base, winBefore: 50, winAfter: 49.7 })).toBe('best'); // EPL 0.003
    expect(classifyMove({ ...base, winBefore: 50, winAfter: 48.5 })).toBe('excellent'); // EPL 0.015
    expect(classifyMove({ ...base, winBefore: 50, winAfter: 46.0 })).toBe('good'); // EPL 0.04
    expect(classifyMove({ ...base, winBefore: 50, winAfter: 42.0 })).toBe('inaccuracy'); // EPL 0.08
    expect(classifyMove({ ...base, winBefore: 50, winAfter: 35.0 })).toBe('mistake'); // EPL 0.15
    expect(classifyMove({ ...base, winBefore: 50, winAfter: 25.0 })).toBe('blunder'); // EPL 0.25
  });

  it('scales Brilliant thresholds by player ELO', () => {
    const sharpSac = {
      playedUci: 'd3h7',
      bestUci: 'd3h7',
      winBefore: 55,
      winAfter: 65,
      secondBestWin: 58, // +7% gap over 2nd best
      isBook: false,
      isSacrifice: true,
      ply: 16,
    };
    expect(classifyMove({ ...sharpSac, playerElo: 1000 })).toBe('brilliant');
    expect(classifyMove({ ...sharpSac, playerElo: 2100 })).toBe('best');
  });

  it('detects Great (Only Move, Equalizer, Punisher) and Miss after opponent blunder', () => {
    const eq = {
      playedUci: 'g1f3',
      bestUci: 'g1f3',
      winBefore: 48,
      winAfter: 48,
      secondBestWin: 28,
      isBook: false,
      isSacrifice: false,
    };
    expect(detectGreatReason(eq)).toBe('equalize');
    expect(classifyMove(eq)).toBe('great');

    const pun = {
      playedUci: 'd1h5',
      bestUci: 'd1h5',
      winBefore: 70,
      winAfter: 70,
      secondBestWin: 50,
      prevMoveWasError: true,
      isBook: false,
      isSacrifice: false,
    };
    expect(detectGreatReason(pun)).toBe('punish');
    expect(classifyMove(pun)).toBe('great');

    expect(
      classifyMove({
        playedUci: 'a2a3',
        bestUci: 'd1h5',
        winBefore: 65,
        winAfter: 50,
        prevMoveWasError: true,
        isBook: false,
        isSacrifice: false,
      })
    ).toBe('miss');
  });
});

describe('expanded openings, traps, and attack masterclasses', () => {
  it('compiles all 27 curated openings cleanly', () => {
    expect(CURATED_OPENINGS.length).toBe(27);
    for (const op of CURATED_OPENINGS) {
      expect(op.moves.length).toBeGreaterThanOrEqual(9);
      expect(op.style).toMatch(/^(aggressiva|solida|classica)$/);
    }
  });

  it('compiles all 10 chess traps with defense guides', () => {
    expect(CHESS_TRAPS.length).toBe(10);
    for (const trap of CHESS_TRAPS) {
      expect(trap.moves.length).toBeGreaterThanOrEqual(10);
      expect(trap.howToDefend.length).toBeGreaterThan(15);
    }
  });

  it('compiles all 6 attacking masterclasses with valid startFen and steps', () => {
    expect(ATTACK_GUIDES.length).toBe(6);
    for (const guide of ATTACK_GUIDES) {
      expect(() => new Chess(guide.startFen)).not.toThrow();
      expect(guide.principles.length).toBeGreaterThanOrEqual(3);
      expect(guide.checklist.length).toBeGreaterThanOrEqual(2);
      expect(guide.steps.length).toBeGreaterThanOrEqual(3);
    }
  });
});
