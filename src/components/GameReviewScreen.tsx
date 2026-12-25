import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { CLASSIFICATION_META, cpToWinPercent } from '../analysis/gameReview';
import { playBrilliantSound, playErrorSound, playMoveSound } from '../services/sound';
import type { BoardTheme, GameReview, MoveClassification, StoredGame } from '../types/chess';
import { ChessBoardView } from './ChessBoardView';
import { EvalBar } from './EvalBar';
import { PageTransition, SegmentedPillControl } from './MotionUI';

interface GameReviewScreenProps {
  game: StoredGame;
  review: GameReview;
  boardTheme?: BoardTheme;
  onBack: () => void;
  onReanalyzeFull: (game: StoredGame) => void;
  isAnalyzingThis: boolean;
}

const SUMMARY_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export function GameReviewScreen({
  game,
  review,
  boardTheme = 'emerald',
  onBack,
  onReanalyzeFull,
  isAnalyzingThis,
}: GameReviewScreenProps) {
  const [plyIndex, setPlyIndex] = useState<number>(review.moves.length > 0 ? 1 : 0);
  const [orientation, setOrientation] = useState<'white' | 'black'>(
    game.userColor === 'w' ? 'white' : 'black'
  );
  const [subTab, setSubTab] = useState<'board' | 'summary'>('board');
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [retryFen, setRetryFen] = useState<string | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const swipeStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setRetryFen(null);
    setRetryFeedback(null);
    if (plyIndex > 0) {
      const mv = review.moves[plyIndex - 1];
      if (mv?.classification === 'brilliant') {
        playBrilliantSound();
      } else if (mv) {
        playMoveSound(mv.san);
      }
    }
  }, [plyIndex, review.moves]);

  // Auto-play timer
  useEffect(() => {
    if (!autoPlay || subTab !== 'board') return;
    if (plyIndex >= review.moves.length) {
      setAutoPlay(false);
      return;
    }
    const timer = setTimeout(() => {
      setPlyIndex((p) => Math.min(review.moves.length, p + 1));
    }, 1050);
    return () => clearTimeout(timer);
  }, [autoPlay, plyIndex, review.moves.length, subTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (subTab !== 'board') return;
      if (e.key === 'ArrowLeft') setPlyIndex((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPlyIndex((p) => Math.min(review.moves.length, p + 1));
      else if (e.key === 'Home') setPlyIndex(0);
      else if (e.key === 'End') setPlyIndex(review.moves.length);
      else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subTab, review.moves.length]);

  useEffect(() => {
    if (!ribbonRef.current || plyIndex === 0) return;
    const btn = ribbonRef.current.querySelector(`[data-ply="${plyIndex}"]`) as HTMLElement | null;
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [plyIndex]);

  const currentMove = plyIndex > 0 ? review.moves[plyIndex - 1] : undefined;

  const displayFen = useMemo(() => {
    if (retryFen) return retryFen;
    if (currentMove) return currentMove.fenAfter;
    if (review.moves[0]) return review.moves[0].fenBefore;
    return new Chess().fen();
  }, [retryFen, currentMove, review.moves]);

  const shapes = useMemo<DrawShape[]>(() => {
    if (!currentMove || retryFen) return [];
    const list: DrawShape[] = [];
    if (
      currentMove.bestMoveUci &&
      currentMove.bestMoveUci.length >= 4 &&
      currentMove.bestMoveUci !== currentMove.uci &&
      ['inaccuracy', 'mistake', 'miss', 'blunder', 'excellent', 'good'].includes(
        currentMove.classification
      )
    ) {
      list.push({
        orig: currentMove.bestMoveUci.slice(0, 2) as Key,
        dest: currentMove.bestMoveUci.slice(2, 4) as Key,
        brush: 'green',
      });
    }
    return list;
  }, [currentMove, retryFen]);

  const canRetryMistake = Boolean(
    currentMove &&
      ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(currentMove.classification) &&
      currentMove.bestMoveUci
  );

  const handleRetryMove = (from: string, to: string, promotion?: string) => {
    if (!currentMove) return;
    try {
      const chess = new Chess(currentMove.fenBefore);
      const played = chess.move({ from, to, promotion });
      if (!played) return;
      const uci = `${played.from}${played.to}${played.promotion ?? ''}`;
      setRetryFen(chess.fen());
      if (uci === currentMove.bestMoveUci) {
        playBrilliantSound();
        setRetryFeedback({
          ok: true,
          msg: `Perfetto! ${played.san} era proprio la mossa migliore consigliata dal Coach.`,
        });
      } else {
        playErrorSound();
        setRetryFeedback({
          ok: false,
          msg: `Hai provato ${played.san}, ma la mossa migliore era ${currentMove.bestMoveSan ?? currentMove.bestMoveUci}.`,
        });
      }
    } catch {
      // ignore invalid
    }
  };

  const evalCp = currentMove ? currentMove.evalAfterCp : 20;
  const evalMate = currentMove?.mateAfter;
  const meta = currentMove ? CLASSIFICATION_META[currentMove.classification] : null;

  return (
    <div className="flex flex-col min-h-full pb-6 bg-[#0E1512]">
      {/* Sticky Compact Header */}
      <div className="sticky top-0 z-20 bg-[#0E1512]/90 backdrop-blur-md border-b border-[#3C4A42]/60 px-3 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setAutoPlay(false);
            onBack();
          }}
          className="flex items-center gap-1 text-[#BBCAC0] active:text-white text-xs font-semibold py-1.5 px-2 rounded-lg bg-[#161D1A] border border-[#3C4A42]/60 active:scale-95 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Indietro
        </button>

        <div className="w-44">
          <SegmentedPillControl
            layoutId="review-subtab"
            size="sm"
            value={subTab}
            onChange={(v) => {
              setAutoPlay(false);
              setSubTab(v);
            }}
            options={[
              { key: 'board', label: 'Scacchiera' },
              { key: 'summary', label: 'Riepilogo' },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setAutoPlay(false);
            onReanalyzeFull(game);
          }}
          disabled={isAnalyzingThis}
          className="px-2.5 py-1.5 rounded-lg bg-[#1C503A]/60 border border-[#5AF0B3]/40 text-[#5AF0B3] text-[11px] font-bold active:scale-95 disabled:opacity-50 transition"
        >
          {isAnalyzingThis ? 'Analisi...' : review.isQuickLichessEval ? 'Coach' : 'Rianalizza'}
        </button>
      </div>

      <AnimatePresence mode="wait">
        {subTab === 'board' ? (
          <PageTransition
            pageKey="review-board"
            className="px-3 pt-2 flex flex-col gap-2 max-w-[500px] mx-auto w-full"
          >
            {/* Players strip */}
            <div className="flex items-center justify-between text-xs px-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#DDE4DF] inline-block shrink-0" />
                <span className="font-semibold truncate text-[#DDE4DF]">{game.whiteName}</span>
                <span className="font-mono-chess px-1.5 py-0.5 rounded-md bg-[#1A211E] border border-[#3C4A42]/60 text-[#5AF0B3] text-[11px] font-bold">
                  {review.whiteAccuracy}%
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono-chess px-1.5 py-0.5 rounded-md bg-[#1A211E] border border-[#3C4A42]/60 text-[#9DD2B6] text-[11px] font-bold">
                  {review.blackAccuracy}%
                </span>
                <span className="font-semibold truncate text-[#DDE4DF]">{game.blackName}</span>
                <span className="w-2.5 h-2.5 rounded-xs bg-[#2F3633] border border-[#85948B] inline-block shrink-0" />
              </div>
            </div>

            <EvalBar
              cp={evalCp}
              mate={evalMate}
              orientation={orientation}
              isCheckmate={Boolean(currentMove?.san.includes('#'))}
            />

            <ChessBoardView
              fen={displayFen}
              orientation={orientation}
              interactive={Boolean(retryFen)}
              movableColor={
                retryFen && currentMove ? (currentMove.color === 'w' ? 'white' : 'black') : 'none'
              }
              lastMove={
                currentMove && !retryFen ? [currentMove.from, currentMove.to] : undefined
              }
              shapes={shapes}
              badge={
                currentMove && !retryFen
                  ? { square: currentMove.to, classification: currentMove.classification }
                  : undefined
              }
              boardTheme={boardTheme}
              onUserMove={handleRetryMove}
            />

            {/* Swipeable Coach Speech Card */}
            <motion.div
              key={currentMove ? `coach-${currentMove.ply}` : 'coach-start'}
              initial={{ opacity: 0.7, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14 }}
              onTouchStart={(e) => {
                swipeStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (swipeStartXRef.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? swipeStartXRef.current;
                const dx = endX - swipeStartXRef.current;
                swipeStartXRef.current = null;
                if (Math.abs(dx) > 45) {
                  setAutoPlay(false);
                  if (dx < 0) setPlyIndex((p) => Math.min(review.moves.length, p + 1));
                  else setPlyIndex((p) => Math.max(0, p - 1));
                }
              }}
              className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3 relative overflow-hidden"
            >
              {meta && (
                <span
                  className="absolute left-0 top-0 bottom-0 w-1"
                  style={{ backgroundColor: meta.colorHex }}
                />
              )}

              {currentMove && meta ? (
                <div className="flex flex-col gap-1.5 pl-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-extrabold text-[#09100D] shrink-0"
                        style={{ backgroundColor: meta.colorHex }}
                      >
                        {meta.shortSymbol}
                      </span>
                      <span className={`font-display font-bold text-sm ${meta.textClass}`}>
                        <span className="font-mono-chess">
                          {currentMove.moveNumber}
                          {currentMove.color === 'w' ? '.' : '...'} {currentMove.san}
                        </span>{' '}
                        - {meta.label}
                      </span>
                    </div>
                    {currentMove.winDrop > 0 && (
                      <span className="font-mono-chess text-[11px] text-[#BBCAC0]">
                        -{currentMove.winDrop.toFixed(1)}%
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#DDE4DF] leading-relaxed">
                    {retryFeedback ? retryFeedback.msg : currentMove.coachText}
                  </p>

                  {currentMove.pvSan &&
                    currentMove.pvSan.length > 0 &&
                    ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(
                      currentMove.classification
                    ) && (
                      <div className="font-mono-chess text-[11px] text-[#5AF0B3] font-medium">
                        Linea consigliata: {currentMove.pvSan.join(' ')}
                      </div>
                    )}

                  <div className="pt-0.5 flex flex-wrap items-center gap-2">
                    {canRetryMistake &&
                      (!retryFen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoPlay(false);
                            setRetryFen(currentMove.fenBefore);
                            setRetryFeedback(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#FBBF24] text-[#2A1D00] text-xs font-bold flex items-center gap-1.5 active:scale-95 transition"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Riprova l&apos;errore
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRetryFen(null);
                            setRetryFeedback(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#242C28] border border-[#3C4A42] text-[#DDE4DF] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Torna alla partita
                        </button>
                      ))}

                    {(() => {
                      const nextKey = review.moves.find(
                        (m) =>
                          m.ply > plyIndex &&
                          ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(
                            m.classification
                          )
                      );
                      if (!nextKey) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoPlay(false);
                            setPlyIndex(nextKey.ply);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[#09100D] border border-[#3C4A42] text-[#BBCAC0] text-[11px] font-semibold flex items-center gap-1 active:scale-95 ml-auto transition"
                        >
                          <Zap className="w-3 h-3 text-[#FBBF24]" />
                          Momento chiave
                        </button>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[#BBCAC0]">
                  Posizione iniziale. Scorri le mosse con le frecce o fai swipe su questa scheda.
                </div>
              )}
            </motion.div>

            {/* Horizontal move ribbon */}
            <div
              ref={ribbonRef}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
            >
              {review.moves.map((m) => {
                const mMeta = CLASSIFICATION_META[m.classification];
                const active = m.ply === plyIndex;
                return (
                  <button
                    key={m.ply}
                    data-ply={m.ply}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setPlyIndex(m.ply);
                    }}
                    className={`font-mono-chess shrink-0 px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition active:scale-95 ${
                      active
                        ? 'bg-[#1C503A] border-[#5AF0B3] text-[#C6FDDF]'
                        : 'bg-[#161D1A] border-[#3C4A42]/70 text-[#BBCAC0]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: mMeta.colorHex }}
                    />
                    <span>
                      {m.color === 'w' ? `${m.moveNumber}.` : ''}
                      {m.san}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Thumb-friendly transport bar with Auto-Play */}
            <div className="grid grid-cols-6 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setPlyIndex(0);
                }}
                disabled={plyIndex === 0}
                className="h-11 rounded-xl bg-[#1A211E] border border-[#3C4A42]/80 flex items-center justify-center active:scale-95 disabled:opacity-35 transition"
                aria-label="Inizio"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setPlyIndex((p) => Math.max(0, p - 1));
                }}
                disabled={plyIndex === 0}
                className="h-11 rounded-xl bg-[#1A211E] border border-[#3C4A42]/80 flex items-center justify-center active:scale-95 disabled:opacity-35 transition"
                aria-label="Mossa precedente"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setAutoPlay((v) => !v)}
                className={`h-11 rounded-xl border flex items-center justify-center active:scale-95 transition ${
                  autoPlay
                    ? 'bg-[#FBBF24] border-[#FBBF24] text-[#2A1D00]'
                    : 'bg-[#1A211E] border-[#3C4A42]/80 text-[#5AF0B3]'
                }`}
                aria-label={autoPlay ? 'Pausa' : 'Riproduci'}
              >
                {autoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setPlyIndex((p) => Math.min(review.moves.length, p + 1));
                }}
                disabled={plyIndex >= review.moves.length}
                className="h-11 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold flex items-center justify-center active:scale-95 disabled:opacity-35 transition"
                aria-label="Mossa successiva"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setPlyIndex(review.moves.length);
                }}
                disabled={plyIndex >= review.moves.length}
                className="h-11 rounded-xl bg-[#1A211E] border border-[#3C4A42]/80 flex items-center justify-center active:scale-95 disabled:opacity-35 transition"
                aria-label="Fine"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                className="h-11 rounded-xl bg-[#1A211E] border border-[#3C4A42]/80 flex items-center justify-center active:scale-95 transition"
                aria-label="Ruota scacchiera"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </PageTransition>
        ) : (
          <PageTransition
            pageKey="review-summary"
            className="px-3 pt-3 flex flex-col gap-3 max-w-[500px] mx-auto w-full"
          >
            {/* Accuracy & Performance Elo Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
                <div className="text-[11px] text-[#BBCAC0] truncate">Bianco ({game.whiteName})</div>
                <div className="font-mono-chess text-2xl font-extrabold text-white mt-0.5">
                  {review.whiteAccuracy}%
                </div>
                <div className="font-mono-chess text-xs text-[#5AF0B3] font-semibold mt-0.5">
                  Elo ~{review.whitePerfElo}
                </div>
              </div>
              <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
                <div className="text-[11px] text-[#BBCAC0] truncate">Nero ({game.blackName})</div>
                <div className="font-mono-chess text-2xl font-extrabold text-white mt-0.5">
                  {review.blackAccuracy}%
                </div>
                <div className="font-mono-chess text-xs text-[#5AF0B3] font-semibold mt-0.5">
                  Elo ~{review.blackPerfElo}
                </div>
              </div>
            </div>

            {/* Interactive SVG Eval Graph */}
            <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-display text-xs font-bold text-[#DDE4DF]">
                  Andamento del vantaggio
                </span>
                <span className="text-[11px] text-[#85948B]">Tocca per saltare alla mossa</span>
              </div>
              <EvalAdvantageChart
                moves={review.moves}
                onSelectPly={(p) => {
                  setPlyIndex(p);
                  setSubTab('board');
                }}
              />
            </div>

            {/* Full classification table */}
            <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
              <div className="grid grid-cols-[1fr_54px_54px] text-[11px] text-[#85948B] pb-2 border-b border-[#3C4A42]/60">
                <span>Classificazione</span>
                <span className="text-center">Bianco</span>
                <span className="text-center">Nero</span>
              </div>
              <div className="divide-y divide-[#3C4A42]/40">
                {SUMMARY_ORDER.map((cls) => {
                  const cMeta = CLASSIFICATION_META[cls];
                  return (
                    <div
                      key={cls}
                      className="grid grid-cols-[1fr_54px_54px] items-center py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-extrabold text-[#09100D]"
                          style={{ backgroundColor: cMeta.colorHex }}
                        >
                          {cMeta.shortSymbol}
                        </span>
                        <span className={cMeta.textClass}>{cMeta.label}</span>
                      </div>
                      <span className="font-mono-chess text-center font-bold text-[#DDE4DF]">
                        {review.counts.white[cls]}
                      </span>
                      <span className="font-mono-chess text-center font-bold text-[#DDE4DF]">
                        {review.counts.black[cls]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-[11px] text-[#85948B] text-center px-2">
              Modello di classificazione: Expected Points V2 (stile Chess.com / En Croissant)
              calibrato sul tuo ELO.
            </p>
          </PageTransition>
        )}
      </AnimatePresence>
    </div>
  );
}

function EvalAdvantageChart({
  moves,
  onSelectPly,
}: {
  moves: GameReview['moves'];
  onSelectPly: (ply: number) => void;
}) {
  if (moves.length === 0) {
    return <div className="text-xs text-[#85948B] py-4 text-center">Nessuna mossa</div>;
  }

  const width = 320;
  const height = 90;
  const points = moves.map((m, idx) => {
    const x = moves.length === 1 ? width / 2 : (idx / (moves.length - 1)) * width;
    const winWhite = cpToWinPercent(m.evalAfterCp, m.mateAfter);
    const y = height - (winWhite / 100) * height;
    return { x, y, ply: m.ply };
  });

  const pathD =
    `M 0 ${height / 2} ` +
    points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = `${pathD} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-24 rounded-xl bg-[#09100D] border border-[#3C4A42]/70 cursor-pointer"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const idx = Math.min(moves.length - 1, Math.round(ratio * (moves.length - 1)));
        onSelectPly(moves[idx].ply);
      }}
    >
      <line x1={0} y1={height / 2} x2={width} y2={height / 2} stroke="#3C4A42" strokeDasharray="3 3" />
      <path d={areaD} fill="rgba(90, 240, 179, 0.16)" />
      <path d={pathD} fill="none" stroke="#5AF0B3" strokeWidth="2.2" />
    </svg>
  );
}
