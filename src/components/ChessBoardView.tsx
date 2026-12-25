import { useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { AnimatePresence, motion } from 'framer-motion';
import { CLASSIFICATION_META } from '../analysis/gameReview';
import type { BoardTheme, MoveClassification } from '../types/chess';
import { AnimatedBadge, SPRING_POP } from './MotionUI';

export interface BoardBadge {
  square: string;
  classification: MoveClassification;
}

interface ChessBoardViewProps {
  fen: string;
  orientation: 'white' | 'black';
  interactive?: boolean;
  movableColor?: 'white' | 'black' | 'both' | 'none';
  lastMove?: [string, string];
  shapes?: DrawShape[];
  badge?: BoardBadge;
  highlightedSquares?: Record<string, string>;
  boardVersion?: number;
  boardTheme?: BoardTheme;
  onUserMove?: (from: string, to: string, promotion?: string) => void;
}

function getLegalDests(fen: string): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>();
  try {
    const chess = new Chess(fen);
    const moves = chess.moves({ verbose: true });
    for (const m of moves) {
      const list = dests.get(m.from as Key) ?? [];
      list.push(m.to as Key);
      dests.set(m.from as Key, list);
    }
  } catch {
    // ignore invalid fen
  }
  return dests;
}

function squareToPercent(square: string, orientation: 'white' | 'black'): { left: string; top: string } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 7 - rank : rank;
  return {
    left: `${(col + 1) * 12.5}%`,
    top: `${row * 12.5}%`,
  };
}

export function ChessBoardView({
  fen,
  orientation,
  interactive = false,
  movableColor = 'none',
  lastMove,
  shapes = [],
  badge,
  highlightedSquares,
  boardVersion = 0,
  boardTheme = 'emerald',
  onUserMove,
}: ChessBoardViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<Api | null>(null);
  const onUserMoveRef = useRef(onUserMove);
  onUserMoveRef.current = onUserMove;

  const [pendingPromo, setPendingPromo] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);

  const fenRef = useRef(fen);
  fenRef.current = fen;

  useEffect(() => {
    if (!containerRef.current) return;
    const api = Chessground(containerRef.current, {
      fen,
      orientation,
      coordinates: true,
      animation: { enabled: true, duration: 220 },
      highlight: { lastMove: true, check: true },
      draggable: { enabled: interactive, showGhost: true },
      selectable: { enabled: interactive },
      movable: {
        free: false,
        color: interactive && movableColor !== 'none' ? movableColor : undefined,
        dests: interactive ? getLegalDests(fen) : new Map(),
        events: {
          after: (orig, dest) => {
            const cb = onUserMoveRef.current;
            if (!cb) return;
            try {
              const chess = new Chess(fenRef.current);
              const piece = chess.get(orig as Square);
              const isPawnPromo =
                piece?.type === 'p' &&
                ((piece.color === 'w' && dest[1] === '8') ||
                  (piece.color === 'b' && dest[1] === '1'));
              if (isPawnPromo) {
                setPendingPromo({ from: orig, to: dest, color: piece.color });
                return;
              }
            } catch {
              // ignore
            }
            cb(orig, dest);
          },
        },
      },
    });

    apiRef.current = api;
    return () => {
      api.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;

    let turnColor: 'white' | 'black' = 'white';
    let inCheck = false;
    try {
      const chess = new Chess(fen);
      turnColor = chess.turn() === 'w' ? 'white' : 'black';
      inCheck = chess.inCheck();
    } catch {
      // ignore
    }

    const customSquares = new Map<Key, string>();
    if (highlightedSquares) {
      for (const [sq, cls] of Object.entries(highlightedSquares)) {
        customSquares.set(sq as Key, cls);
      }
    }

    api.set({
      fen,
      orientation,
      turnColor,
      check: inCheck,
      lastMove: lastMove ? ([lastMove[0], lastMove[1]] as [Key, Key]) : undefined,
      draggable: { enabled: interactive, showGhost: true },
      selectable: { enabled: interactive },
      movable: {
        free: false,
        color: interactive && movableColor !== 'none' ? movableColor : undefined,
        dests: interactive ? getLegalDests(fen) : new Map(),
      },
      highlight: {
        lastMove: true,
        check: true,
        custom: customSquares.size > 0 ? customSquares : undefined,
      },
      drawable: {
        enabled: true,
        autoShapes: shapes,
      },
    });
  }, [fen, orientation, interactive, movableColor, lastMove, shapes, highlightedSquares, boardVersion]);

  const badgePos = badge ? squareToPercent(badge.square, orientation) : null;
  const badgeMeta = badge ? CLASSIFICATION_META[badge.classification] : null;
  const themeClass =
    boardTheme === 'wood'
      ? 'board-theme-wood'
      : boardTheme === 'ocean'
        ? 'board-theme-ocean'
        : 'board-theme-emerald';

  return (
    <div className={`board-container mx-auto ${themeClass}`}>
      <div ref={containerRef} className="w-full h-full" />

      <AnimatePresence mode="wait">
        {badgePos && badgeMeta && badge && (
          <AnimatedBadge
            key={`${badge.square}-${badge.classification}-${fen}`}
            badgeKey={`${badge.square}-${badge.classification}`}
            symbol={badgeMeta.shortSymbol}
            colorHex={badgeMeta.colorHex}
            isBrilliant={badge.classification === 'brilliant'}
            isBlunder={badge.classification === 'blunder'}
            left={badgePos.left}
            top={badgePos.top}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingPromo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-xs rounded-md"
          >
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              transition={SPRING_POP}
              className="bg-[#161D1A] border border-[#3C4A42] rounded-2xl p-3.5 shadow-2xl"
            >
              <p className="text-xs text-[#BBCAC0] text-center mb-2.5 font-semibold">
                Scegli promozione
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((p) => {
                  const labels = { q: 'Donna', r: 'Torre', b: 'Alfiere', n: 'Cavallo' };
                  const glyphs =
                    pendingPromo.color === 'w'
                      ? { q: '♕', r: '♖', b: '♗', n: '♘' }
                      : { q: '♛', r: '♜', b: '♝', n: '♞' };
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        const promo = pendingPromo;
                        setPendingPromo(null);
                        onUserMoveRef.current?.(promo.from, promo.to, p);
                      }}
                      className="flex flex-col items-center justify-center w-14 h-14 rounded-xl bg-[#242C28] active:scale-95 border border-[#3C4A42] transition"
                    >
                      <span className="text-2xl leading-none">{glyphs[p]}</span>
                      <span className="text-[10px] text-[#BBCAC0] mt-1">{labels[p]}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
