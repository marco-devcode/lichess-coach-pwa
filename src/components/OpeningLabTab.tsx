import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { BookOpen, Flame, Lightbulb, RotateCcw, Save, Skull, Undo2 } from 'lucide-react';
import { CURATED_OPENINGS, getNextOpeningMove, type OpeningStyle } from '../analysis/openingsBook';
import { playErrorSound, playMoveSound } from '../services/sound';
import { stockfishService } from '../services/stockfish';
import type { StoredGame } from '../types/chess';
import { AttackGuidesSubTab } from './AttackGuidesSubTab';
import { ChessBoardView } from './ChessBoardView';
import { EvalBar } from './EvalBar';
import { TrapsSubTab } from './TrapsSubTab';

interface OpeningLabTabProps {
  onSaveLabGameToCoach: (game: StoredGame) => void;
}

type LabSubTab = 'openings' | 'traps' | 'attack';

export function OpeningLabTab({ onSaveLabGameToCoach }: OpeningLabTabProps) {
  const [subTab, setSubTab] = useState<LabSubTab>('openings');
  const [styleFilter, setStyleFilter] = useState<'all' | OpeningStyle>('all');
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>('italiana-gioco-piano');
  const [botElo, setBotElo] = useState<number>(1250);
  const [mode, setMode] = useState<'guide' | 'quiz'>('guide');
  const [botFollowsBook, setBotFollowsBook] = useState<boolean>(true);
  const [showEngineHint, setShowEngineHint] = useState<boolean>(false);

  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [boardVersion, setBoardVersion] = useState<number>(0);
  const [resetSeq, setResetSeq] = useState<number>(0);
  const [sanHistory, setSanHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<[string, string] | undefined>(undefined);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [hintMoveUci, setHintMoveUci] = useState<string | null>(null);
  const [evalScore, setEvalScore] = useState<{ cp: number; mate?: number }>({ cp: 20 });
  const [feedback, setFeedback] = useState<string>('');
  const [gameOverText, setGameOverText] = useState<string | null>(null);

  const chessRef = useRef<Chess>(new Chess());
  const currentTurn = (fen.split(' ')[1] === 'b' ? 'b' : 'w') as 'w' | 'b';

  const openingsForColor = useMemo(
    () =>
      CURATED_OPENINGS.filter(
        (o) => o.color === userColor && (styleFilter === 'all' || o.style === styleFilter)
      ),
    [userColor, styleFilter]
  );

  const activeOpening = useMemo(
    () =>
      openingsForColor.find((o) => o.id === selectedOpeningId) ??
      openingsForColor[0] ??
      CURATED_OPENINGS[0],
    [openingsForColor, selectedOpeningId]
  );

  const resetBoard = (nextColor = userColor) => {
    const c = new Chess();
    chessRef.current = c;
    setFen(c.fen());
    setBoardVersion((v) => v + 1);
    setResetSeq((s) => s + 1);
    setSanHistory([]);
    setLastMove(undefined);
    setHintMoveUci(null);
    setEvalScore({ cp: 20 });
    setGameOverText(null);
    setBotThinking(false);
    setFeedback(
      nextColor === 'w'
        ? "Tocca a te: segui le caselle evidenziate per imparare l'apertura."
        : 'Il Bot apre con il Bianco...'
    );
  };

  useEffect(() => {
    if (!openingsForColor.some((o) => o.id === selectedOpeningId) && openingsForColor[0]) {
      setSelectedOpeningId(openingsForColor[0].id);
    }
    resetBoard(userColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userColor, styleFilter]);

  useEffect(() => {
    resetBoard(userColor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOpeningId]);

  const openingStatus = useMemo(
    () => getNextOpeningMove(activeOpening, sanHistory),
    [activeOpening, sanHistory]
  );

  // Compute Stockfish hint when enabled
  useEffect(() => {
    let cancelled = false;
    if (!showEngineHint || gameOverText || currentTurn !== userColor) {
      setHintMoveUci(null);
      return;
    }

    void stockfishService
      .evaluate(fen, { depth: 11, multiPv: 1 })
      .then((res) => {
        if (cancelled) return;
        const top = res.lines[0];
        if (top) {
          setEvalScore({ cp: top.cp, mate: top.mate });
          setHintMoveUci(top.pv[0] ?? res.bestMove ?? null);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [fen, showEngineHint, userColor, gameOverText, currentTurn]);

  // Bot turn effect
  useEffect(() => {
    const c = chessRef.current;
    if (c.isGameOver()) {
      if (c.isCheckmate()) {
        setGameOverText(c.turn() === userColor ? 'Scacco matto subito!' : 'Scacco matto! Hai vinto!');
      } else {
        setGameOverText('Partita patta.');
      }
      return;
    }

    if (c.turn() === userColor) return;

    let cancelled = false;
    setBotThinking(true);

    const runBot = async () => {
      const hist = c.history();
      const status = getNextOpeningMove(activeOpening, hist);

      let uciToPlay = '';
      if (botFollowsBook && status.inLine && status.nextMove) {
        await new Promise((r) => setTimeout(r, 260));
        uciToPlay = status.nextMove.uci;
      } else {
        uciToPlay = await stockfishService.bestMoveForBot(c.fen(), { elo: botElo });
      }

      if (cancelled) return;
      if (uciToPlay.length >= 4) {
        try {
          const mv = c.move({
            from: uciToPlay.slice(0, 2),
            to: uciToPlay.slice(2, 4),
            promotion: uciToPlay.length > 4 ? uciToPlay[4] : undefined,
          });
          if (mv) {
            playMoveSound(mv.san);
            setFen(c.fen());
            setSanHistory(c.history());
            setLastMove([mv.from, mv.to]);
          }
        } catch {
          // ignore
        }
      }
      setBotThinking(false);
    };

    void runBot();
    return () => {
      cancelled = true;
    };
  }, [fen, resetSeq, userColor, activeOpening, botElo, botFollowsBook]);

  const handleUserMove = (from: string, to: string, promotion?: string) => {
    const c = chessRef.current;
    if (c.turn() !== userColor || botThinking || gameOverText) return;

    const currentStatus = getNextOpeningMove(activeOpening, c.history());
    try {
      const testClone = new Chess(c.fen());
      const played = testClone.move({ from, to, promotion });
      if (!played) {
        setBoardVersion((v) => v + 1);
        return;
      }

      if (
        mode === 'quiz' &&
        currentStatus.inLine &&
        currentStatus.nextMove &&
        played.san !== currentStatus.nextMove.san
      ) {
        playErrorSound();
        setFeedback(
          `Quasi! In "${activeOpening.name}" la mossa teorica qui è ${currentStatus.nextMove.san}. Riprova!`
        );
        // Snap piece back reliably on iOS/mobile
        setBoardVersion((v) => v + 1);
        return;
      }

      c.move({ from, to, promotion });
      playMoveSound(played.san);
      setFen(c.fen());
      setSanHistory(c.history());
      setLastMove([played.from, played.to]);

      const afterStatus = getNextOpeningMove(activeOpening, c.history());
      if (afterStatus.completed) {
        setFeedback('Linea di apertura completata! Ora continua a giocare liberamente contro il Bot.');
      } else if (afterStatus.inLine) {
        setFeedback(`${played.san}: ottima mossa teorica! ${currentStatus.nextMove?.tip ?? ''}`);
      } else {
        setFeedback('Fuori dalla linea principale: continua la partita contro il Bot!');
      }
    } catch {
      setBoardVersion((v) => v + 1);
    }
  };

  const handleUndo = () => {
    const c = chessRef.current;
    if (botThinking) return;
    c.undo();
    if (c.turn() !== userColor) {
      c.undo();
    }
    setFen(c.fen());
    setBoardVersion((v) => v + 1);
    setSanHistory(c.history());
    setGameOverText(null);
    setLastMove(undefined);
  };

  const handleSaveToCoach = () => {
    const c = chessRef.current;
    if (c.history().length < 2) return;
    let result: 'win' | 'loss' | 'draw' = 'draw';
    if (c.isCheckmate()) {
      result = c.turn() === userColor ? 'loss' : 'win';
    }
    const game: StoredGame = {
      id: `lab-${Date.now()}`,
      playedAt: Date.now(),
      speed: 'bot',
      rated: false,
      whiteName: userColor === 'w' ? 'Tu' : `Bot (${botElo})`,
      blackName: userColor === 'b' ? 'Tu' : `Bot (${botElo})`,
      whiteRating: userColor === 'b' ? botElo : undefined,
      blackRating: userColor === 'w' ? botElo : undefined,
      userColor,
      result,
      status: gameOverText ?? 'Allenamento Lab',
      pgn: c.pgn(),
      opening: {
        eco: activeOpening.eco,
        name: activeOpening.name,
        ply: activeOpening.moves.length,
      },
      source: 'lab',
    };
    onSaveLabGameToCoach(game);
  };

  const isUsersTurn = currentTurn === userColor && !gameOverText;

  const highlightedSquares = useMemo<Record<string, string> | undefined>(() => {
    if (mode === 'guide' && isUsersTurn && openingStatus.inLine && openingStatus.nextMove) {
      return {
        [openingStatus.nextMove.from]: 'opening-from',
        [openingStatus.nextMove.to]: 'opening-to',
      };
    }
    return undefined;
  }, [mode, isUsersTurn, openingStatus]);

  const shapes = useMemo<DrawShape[]>(() => {
    const list: DrawShape[] = [];
    if (mode === 'guide' && isUsersTurn && openingStatus.inLine && openingStatus.nextMove) {
      list.push({
        orig: openingStatus.nextMove.from as Key,
        dest: openingStatus.nextMove.to as Key,
        brush: 'green',
      });
    }
    if (showEngineHint && isUsersTurn && hintMoveUci && hintMoveUci.length >= 4) {
      list.push({
        orig: hintMoveUci.slice(0, 2) as Key,
        dest: hintMoveUci.slice(2, 4) as Key,
        brush: 'blue',
      });
    }
    return list;
  }, [mode, openingStatus, showEngineHint, hintMoveUci, isUsersTurn]);

  const bookProgress = Math.min(sanHistory.length, activeOpening.moves.length);

  return (
    <div className="px-3 pt-3 pb-24 flex flex-col gap-2.5 max-w-[500px] mx-auto w-full">
      {/* Top Sub-Tab Switcher: Aperture | Trappole | Come Attaccare */}
      <div className="grid grid-cols-3 gap-1 bg-[#161b22] p-1 rounded-2xl border border-[#2c3545]">
        <button
          type="button"
          onClick={() => setSubTab('openings')}
          className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
            subTab === 'openings' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Aperture
        </button>
        <button
          type="button"
          onClick={() => setSubTab('traps')}
          className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
            subTab === 'traps' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Skull className="w-3.5 h-3.5" />
          Trappole
        </button>
        <button
          type="button"
          onClick={() => setSubTab('attack')}
          className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
            subTab === 'attack' ? 'bg-rose-500 text-white' : 'text-slate-300'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          Attacco
        </button>
      </div>

      {subTab === 'traps' ? (
        <TrapsSubTab />
      ) : subTab === 'attack' ? (
        <AttackGuidesSubTab />
      ) : (
        <>
          {/* Controls Card */}
          <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex bg-[#0e1116] rounded-xl p-0.5 border border-[#2c3545]">
                <button
                  type="button"
                  onClick={() => setUserColor('w')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    userColor === 'w' ? 'bg-slate-100 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  Bianco
                </button>
                <button
                  type="button"
                  onClick={() => setUserColor('b')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    userColor === 'b' ? 'bg-slate-700 text-white' : 'text-slate-400'
                  }`}
                >
                  Nero
                </button>
              </div>

              <div className="flex bg-[#0e1116] rounded-xl p-0.5 border border-[#2c3545]">
                <button
                  type="button"
                  onClick={() => setMode('guide')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    mode === 'guide' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  Guida Visiva
                </button>
                <button
                  type="button"
                  onClick={() => setMode('quiz')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    mode === 'quiz' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  Quiz Memoria
                </button>
              </div>
            </div>

            {/* Style filter pills */}
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['all', 'Tutte'],
                  ['aggressiva', 'Aggressiva'],
                  ['classica', 'Classica'],
                  ['solida', 'Solida'],
                ] as const
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStyleFilter(st)}
                  className={`py-1 rounded-lg text-[10px] font-semibold border ${
                    styleFilter === st
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#0e1116] border-[#2c3545] text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

        <select
          value={activeOpening.id}
          onChange={(e) => setSelectedOpeningId(e.target.value)}
          className="w-full bg-[#0e1116] border border-[#2c3545] rounded-xl px-3 py-2 text-xs font-semibold text-white"
        >
          {openingsForColor.map((o) => (
            <option key={o.id} value={o.id}>
              [{o.eco}] {o.name}
            </option>
          ))}
        </select>

        <div className="flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-1">
            <span className="text-slate-400 shrink-0">Bot Elo:</span>
            <input
              type="range"
              min={800}
              max={2200}
              step={50}
              value={botElo}
              onChange={(e) => setBotElo(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <span className="font-bold text-emerald-400 tabular-nums w-10 text-right">
              {botElo}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowEngineHint((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 shrink-0 ${
              showEngineHint
                ? 'bg-blue-500/20 border-blue-400 text-blue-200'
                : 'bg-[#0e1116] border-[#2c3545] text-slate-400'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Motore
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={botFollowsBook}
              onChange={(e) => setBotFollowsBook(e.target.checked)}
              className="accent-emerald-500 rounded"
            />
            Il Bot segue la linea teorica
          </label>
          <span className="tabular-nums">
            Teoria: {bookProgress}/{activeOpening.moves.length}
          </span>
        </div>
      </div>

      {showEngineHint && (
        <EvalBar
          cp={evalScore.cp}
          mate={evalScore.mate}
          orientation={userColor === 'w' ? 'white' : 'black'}
        />
      )}

      <ChessBoardView
        fen={fen}
        orientation={userColor === 'w' ? 'white' : 'black'}
        interactive={!botThinking && !gameOverText}
        movableColor={userColor === 'w' ? 'white' : 'black'}
        lastMove={lastMove}
        shapes={shapes}
        highlightedSquares={highlightedSquares}
        boardVersion={boardVersion}
        onUserMove={handleUserMove}
      />

      {/* Opening Tip Card */}
      <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
        <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 mb-1">
          <BookOpen className="w-4 h-4" />
          <span className="truncate">{activeOpening.name}</span>
          {botThinking && (
            <span className="text-slate-400 font-normal ml-auto shrink-0">Bot pensa...</span>
          )}
        </div>
        <p className="text-xs text-slate-200 leading-relaxed">
          {gameOverText
            ? gameOverText
            : mode === 'guide' && openingStatus.inLine && openingStatus.nextMove
              ? `Prossima mossa consigliata: ${openingStatus.nextMove.san}. ${openingStatus.nextMove.tip}`
              : feedback || activeOpening.description}
        </p>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={sanHistory.length === 0 || botThinking}
          className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-40"
        >
          <Undo2 className="w-4 h-4" />
          Indietro
        </button>
        <button
          type="button"
          onClick={() => resetBoard(userColor)}
          className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
          Ricomincia
        </button>
        <button
          type="button"
          onClick={handleSaveToCoach}
          disabled={sanHistory.length < 2}
          className="h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-40"
        >
          <Save className="w-4 h-4" />
          Analizza
        </button>
      </div>
        </>
      )}
    </div>
  );
}
