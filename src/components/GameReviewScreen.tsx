import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import {
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { CLASSIFICATION_META, cpToWinPercent } from '../analysis/gameReview';
import { playBrilliantSound, playErrorSound, playMoveSound } from '../services/sound';
import type { GameReview, MoveClassification, StoredGame } from '../types/chess';
import { ChessBoardView } from './ChessBoardView';
import { EvalBar } from './EvalBar';

interface GameReviewScreenProps {
  game: StoredGame;
  review: GameReview;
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
  onBack,
  onReanalyzeFull,
  isAnalyzingThis,
}: GameReviewScreenProps) {
  const [plyIndex, setPlyIndex] = useState<number>(review.moves.length > 0 ? 1 : 0);
  const [orientation, setOrientation] = useState<'white' | 'black'>(
    game.userColor === 'w' ? 'white' : 'black'
  );
  const [subTab, setSubTab] = useState<'board' | 'summary'>('board');
  const [retryFen, setRetryFen] = useState<string | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const ribbonRef = useRef<HTMLDivElement | null>(null);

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
    <div className="flex flex-col min-h-full pb-24">
      {/* Top header */}
      <div className="sticky top-0 z-20 bg-[#0e1116]/95 backdrop-blur-md border-b border-[#2c3545] px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-slate-300 active:text-white text-sm font-medium py-1 pr-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Indietro
        </button>

        <div className="flex bg-[#161b22] rounded-xl p-0.5 border border-[#2c3545]">
          <button
            type="button"
            onClick={() => setSubTab('board')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
              subTab === 'board' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Scacchiera
          </button>
          <button
            type="button"
            onClick={() => setSubTab('summary')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 ${
              subTab === 'summary' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Riepilogo
          </button>
        </div>

        <button
          type="button"
          onClick={() => onReanalyzeFull(game)}
          disabled={isAnalyzingThis}
          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold active:scale-95 disabled:opacity-50"
        >
          {isAnalyzingThis ? 'Analisi...' : review.isQuickLichessEval ? 'Analisi Coach' : 'Rianalizza'}
        </button>
      </div>

      {subTab === 'board' ? (
        <div className="px-3 pt-2.5 flex flex-col gap-2.5 max-w-[500px] mx-auto w-full">
          {/* Players bar */}
          <div className="flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 inline-block shrink-0" />
              <span className="font-semibold truncate">{game.whiteName}</span>
              {game.whiteRating && <span className="text-slate-400">({game.whiteRating})</span>}
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-bold tabular-nums">
                {review.whiteAccuracy}%
              </span>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-bold tabular-nums">
                {review.blackAccuracy}%
              </span>
              <span className="font-semibold truncate">{game.blackName}</span>
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-700 border border-slate-500 inline-block shrink-0" />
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
            onUserMove={handleRetryMove}
          />

          {/* Coach feedback card */}
          <div
            className={`rounded-2xl border p-3 transition ${
              meta ? meta.bgClass : 'bg-[#161b22] border-[#2c3545]'
            }`}
          >
            {currentMove && meta ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-extrabold text-[#0e1116]"
                      style={{ backgroundColor: meta.colorHex }}
                    >
                      {meta.shortSymbol}
                    </span>
                    <span className={`font-bold text-sm ${meta.textClass}`}>
                      {currentMove.moveNumber}
                      {currentMove.color === 'w' ? '.' : '...'} {currentMove.san} - {meta.label}
                    </span>
                  </div>
                  {currentMove.winDrop > 0 && (
                    <span className="text-[11px] text-slate-300 tabular-nums">
                      -{currentMove.winDrop.toFixed(1)}% win
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">
                  {retryFeedback ? retryFeedback.msg : currentMove.coachText}
                </p>

                {currentMove.pvSan &&
                  currentMove.pvSan.length > 0 &&
                  ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(
                    currentMove.classification
                  ) && (
                    <div className="text-[11px] text-emerald-300/90 font-medium">
                      Linea consigliata: {currentMove.pvSan.join(' ')}
                    </div>
                  )}

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {canRetryMistake && (
                    !retryFen ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRetryFen(currentMove.fenBefore);
                          setRetryFeedback(null);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 active:scale-95"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Riprova l'errore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRetryFen(null);
                          setRetryFeedback(null);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#1f2631] border border-[#2c3545] text-slate-200 text-xs font-semibold flex items-center gap-1.5 active:scale-95"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Torna alla partita
                      </button>
                    )
                  )}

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
                        onClick={() => setPlyIndex(nextKey.ply)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#0e1116]/70 border border-[#2c3545] text-slate-200 text-[11px] font-semibold flex items-center gap-1 active:scale-95 ml-auto"
                      >
                        <Zap className="w-3 h-3 text-amber-400" />
                        Prossimo momento chiave
                      </button>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-300">
                Posizione iniziale. Usa le frecce qui sotto per scorrere le mosse con il Coach.
              </div>
            )}
          </div>

          {/* Horizontal move ribbon */}
          <div
            ref={ribbonRef}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1"
          >
            {review.moves.map((m) => {
              const mMeta = CLASSIFICATION_META[m.classification];
              const active = m.ply === plyIndex;
              return (
                <button
                  key={m.ply}
                  data-ply={m.ply}
                  type="button"
                  onClick={() => setPlyIndex(m.ply)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-[#161b22] border-[#2c3545] text-slate-300'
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

          {/* Thumb-friendly transport bar */}
          <div className="grid grid-cols-5 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setPlyIndex(0)}
              disabled={plyIndex === 0}
              className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] flex items-center justify-center active:scale-95 disabled:opacity-35"
              aria-label="Inizio"
            >
              <ChevronsLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex((p) => Math.max(0, p - 1))}
              disabled={plyIndex === 0}
              className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] flex items-center justify-center active:scale-95 disabled:opacity-35"
              aria-label="Mossa precedente"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex((p) => Math.min(review.moves.length, p + 1))}
              disabled={plyIndex >= review.moves.length}
              className="h-11 rounded-xl bg-emerald-500 text-slate-950 font-bold flex items-center justify-center active:scale-95 disabled:opacity-35"
              aria-label="Mossa successiva"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => setPlyIndex(review.moves.length)}
              disabled={plyIndex >= review.moves.length}
              className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] flex items-center justify-center active:scale-95 disabled:opacity-35"
              aria-label="Fine"
            >
              <ChevronsRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] flex items-center justify-center active:scale-95"
              aria-label="Ruota scacchiera"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="px-3 pt-3 flex flex-col gap-3 max-w-[500px] mx-auto w-full">
          {/* Accuracy & Performance Elo Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
              <div className="text-[11px] text-slate-400">Bianco ({game.whiteName})</div>
              <div className="text-2xl font-extrabold text-white mt-0.5 tabular-nums">
                {review.whiteAccuracy}%
              </div>
              <div className="text-xs text-emerald-400 font-medium mt-0.5">
                Elo partita ~{review.whitePerfElo}
              </div>
            </div>
            <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
              <div className="text-[11px] text-slate-400">Nero ({game.blackName})</div>
              <div className="text-2xl font-extrabold text-white mt-0.5 tabular-nums">
                {review.blackAccuracy}%
              </div>
              <div className="text-xs text-emerald-400 font-medium mt-0.5">
                Elo partita ~{review.blackPerfElo}
              </div>
            </div>
          </div>

          {/* Interactive SVG Eval Graph */}
          <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-200">
                Andamento del vantaggio
              </span>
              <span className="text-[11px] text-slate-400">Tocca per saltare alla mossa</span>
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
          <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
            <div className="grid grid-cols-[1fr_54px_54px] text-[11px] text-slate-400 pb-2 border-b border-[#2c3545]">
              <span>Classificazione</span>
              <span className="text-center">Bianco</span>
              <span className="text-center">Nero</span>
            </div>
            <div className="divide-y divide-[#2c3545]/50">
              {SUMMARY_ORDER.map((cls) => {
                const cMeta = CLASSIFICATION_META[cls];
                return (
                  <div
                    key={cls}
                    className="grid grid-cols-[1fr_54px_54px] items-center py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-extrabold text-[#0e1116]"
                        style={{ backgroundColor: cMeta.colorHex }}
                      >
                        {cMeta.shortSymbol}
                      </span>
                      <span className={cMeta.textClass}>{cMeta.label}</span>
                    </div>
                    <span className="text-center font-bold tabular-nums text-slate-200">
                      {review.counts.white[cls]}
                    </span>
                    <span className="text-center font-bold tabular-nums text-slate-200">
                      {review.counts.black[cls]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 text-center px-2">
            Modello di classificazione: Expected Points V2 (stile Chess.com / En Croissant)
            calibrato sul tuo ELO.
          </p>
        </div>
      )}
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
    return <div className="text-xs text-slate-400 py-4 text-center">Nessuna mossa</div>;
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
      className="w-full h-24 rounded-xl bg-[#0e1116] border border-[#2c3545] cursor-pointer"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const idx = Math.min(moves.length - 1, Math.round(ratio * (moves.length - 1)));
        onSelectPly(moves[idx].ply);
      }}
    >
      <line x1={0} y1={height / 2} x2={width} y2={height / 2} stroke="#334155" strokeDasharray="3 3" />
      <path d={areaD} fill="rgba(241, 245, 249, 0.16)" />
      <path d={pathD} fill="none" stroke="#10b981" strokeWidth="2" />
    </svg>
  );
}
