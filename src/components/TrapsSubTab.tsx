import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { RotateCcw, ShieldAlert, Skull, Undo2 } from 'lucide-react';
import { CHESS_TRAPS } from '../data/traps';
import { playBrilliantSound, playErrorSound, playMoveSound } from '../services/sound';
import { ChessBoardView } from './ChessBoardView';

export function TrapsSubTab() {
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [selectedTrapId, setSelectedTrapId] = useState<string>(CHESS_TRAPS[0].id);
  const [mode, setMode] = useState<'guide' | 'quiz'>('guide');
  const [showDefense, setShowDefense] = useState<boolean>(false);

  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [boardVersion, setBoardVersion] = useState<number>(0);
  const [resetSeq, setResetSeq] = useState<number>(0);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [lastMove, setLastMove] = useState<[string, string] | undefined>(undefined);
  const [feedback, setFeedback] = useState<string>('');
  const [completed, setCompleted] = useState<boolean>(false);

  const chessRef = useRef<Chess>(new Chess());

  const trapsForColor = useMemo(
    () => CHESS_TRAPS.filter((t) => t.color === userColor),
    [userColor]
  );

  const activeTrap = useMemo(
    () => trapsForColor.find((t) => t.id === selectedTrapId) ?? trapsForColor[0] ?? CHESS_TRAPS[0],
    [trapsForColor, selectedTrapId]
  );

  const resetTrap = () => {
    const c = new Chess();
    chessRef.current = c;
    setFen(c.fen());
    setBoardVersion((v) => v + 1);
    setResetSeq((s) => s + 1);
    setStepIdx(0);
    setLastMove(undefined);
    setCompleted(false);
    setFeedback(activeTrap.summary);
  };

  useEffect(() => {
    if (!trapsForColor.some((t) => t.id === selectedTrapId) && trapsForColor[0]) {
      setSelectedTrapId(trapsForColor[0].id);
    }
    resetTrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userColor]);

  useEffect(() => {
    resetTrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrapId]);

  // Opponent automatically plays the trap's greedy/mistaken reply
  useEffect(() => {
    const c = chessRef.current;
    if (completed || c.turn() === userColor) return;
    const expected = activeTrap.moves[stepIdx];
    if (!expected) {
      setCompleted(true);
      return;
    }

    const timer = setTimeout(() => {
      try {
        const mv = c.move({
          from: expected.from,
          to: expected.to,
          promotion: expected.uci.length > 4 ? expected.uci[4] : undefined,
        });
        if (mv) {
          playMoveSound(mv.san);
          setFen(c.fen());
          setLastMove([mv.from, mv.to]);
          const nextIdx = stepIdx + 1;
          setStepIdx(nextIdx);
          setFeedback(expected.tip);
          if (nextIdx >= activeTrap.moves.length) {
            setCompleted(true);
            playBrilliantSound();
          }
        }
      } catch {
        // ignore
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [fen, resetSeq, stepIdx, userColor, activeTrap, completed]);

  const handleUserMove = (from: string, to: string, promotion?: string) => {
    const c = chessRef.current;
    if (completed || c.turn() !== userColor) return;
    const expected = activeTrap.moves[stepIdx];
    if (!expected) return;

    try {
      const test = new Chess(c.fen());
      const played = test.move({ from, to, promotion });
      if (!played) {
        setBoardVersion((v) => v + 1);
        return;
      }

      if (played.san !== expected.san) {
        playErrorSound();
        setFeedback(
          `Per questa trappola serve ${expected.san}! ${
            mode === 'guide' ? 'Segui la freccia verde.' : 'Riprova!'
          }`
        );
        setBoardVersion((v) => v + 1);
        return;
      }

      c.move({ from, to, promotion });
      setFen(c.fen());
      setLastMove([played.from, played.to]);
      const nextIdx = stepIdx + 1;
      setStepIdx(nextIdx);

      if (nextIdx >= activeTrap.moves.length) {
        setCompleted(true);
        playBrilliantSound();
        setFeedback(`Trappola completata! ${expected.tip}`);
      } else {
        playMoveSound(played.san);
        setFeedback(`${played.san}: ${expected.tip}`);
      }
    } catch {
      setBoardVersion((v) => v + 1);
    }
  };

  const handleUndo = () => {
    const c = chessRef.current;
    if (stepIdx === 0) return;
    c.undo();
    let decremented = 1;
    if (c.turn() !== userColor && stepIdx > 1) {
      c.undo();
      decremented = 2;
    }
    setFen(c.fen());
    setBoardVersion((v) => v + 1);
    setStepIdx((s) => Math.max(0, s - decremented));
    setCompleted(false);
    setLastMove(undefined);
  };

  const currentTurn = (fen.split(' ')[1] === 'b' ? 'b' : 'w') as 'w' | 'b';
  const isUsersTurn = !completed && currentTurn === userColor;
  const expectedNext = isUsersTurn ? activeTrap.moves[stepIdx] : undefined;

  const highlightedSquares = useMemo<Record<string, string> | undefined>(() => {
    if (mode === 'guide' && expectedNext) {
      return {
        [expectedNext.from]: 'opening-from',
        [expectedNext.to]: 'opening-to',
      };
    }
    return undefined;
  }, [mode, expectedNext]);

  const shapes = useMemo<DrawShape[]>(() => {
    if (mode === 'guide' && expectedNext) {
      return [
        {
          orig: expectedNext.from as Key,
          dest: expectedNext.to as Key,
          brush: 'green',
        },
      ];
    }
    return [];
  }, [mode, expectedNext]);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Controls */}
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
              Guida
            </button>
            <button
              type="button"
              onClick={() => setMode('quiz')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                mode === 'quiz' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Quiz
            </button>
          </div>
        </div>

        <select
          value={activeTrap.id}
          onChange={(e) => setSelectedTrapId(e.target.value)}
          className="w-full bg-[#0e1116] border border-[#2c3545] rounded-xl px-3 py-2 text-xs font-semibold text-white"
        >
          {trapsForColor.map((t) => (
            <option key={t.id} value={t.id}>
              [{t.difficulty}] {t.name} ({t.openingName})
            </option>
          ))}
        </select>

        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{activeTrap.openingName}</span>
          <span className="tabular-nums font-semibold text-emerald-400">
            Mossa {stepIdx}/{activeTrap.moves.length}
          </span>
        </div>
      </div>

      <ChessBoardView
        fen={fen}
        orientation={userColor === 'w' ? 'white' : 'black'}
        interactive={isUsersTurn}
        movableColor={userColor === 'w' ? 'white' : 'black'}
        lastMove={lastMove}
        shapes={shapes}
        highlightedSquares={highlightedSquares}
        boardVersion={boardVersion}
        onUserMove={handleUserMove}
      />

      {/* Trap feedback card */}
      <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <Skull className="w-4 h-4" />
            {activeTrap.name}
          </div>
          <button
            type="button"
            onClick={() => setShowDefense((v) => !v)}
            className="text-[11px] font-semibold text-cyan-300 flex items-center gap-1"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {showDefense ? 'Nascondi difesa' : 'Come difendersi'}
          </button>
        </div>

        <p className="text-xs text-slate-200 leading-relaxed">
          {mode === 'guide' && expectedNext
            ? `Gioca ${expectedNext.san}: ${expectedNext.tip}`
            : feedback}
        </p>

        {showDefense && (
          <div className="rounded-xl bg-cyan-950/35 border border-cyan-500/35 p-2.5 text-xs text-cyan-100 leading-relaxed">
            <span className="font-bold text-cyan-300">Se la subisci: </span>
            {activeTrap.howToDefend}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={stepIdx === 0}
          className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-40"
        >
          <Undo2 className="w-4 h-4" />
          Indietro
        </button>
        <button
          type="button"
          onClick={resetTrap}
          className="h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
          Ricomincia
        </button>
      </div>
    </div>
  );
}
