import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import {
  ArrowLeft,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Flame,
  Lightbulb,
  RotateCcw,
  Swords,
} from 'lucide-react';
import { ATTACK_GUIDES, type AttackGuide } from '../data/attackGuides';
import { playBrilliantSound, playErrorSound, playMoveSound } from '../services/sound';
import { ChessBoardView } from './ChessBoardView';

export function AttackGuidesSubTab() {
  const [selectedGuide, setSelectedGuide] = useState<AttackGuide | null>(null);

  if (!selectedGuide) {
    return (
      <div className="flex flex-col gap-2.5">
        <div className="rounded-2xl bg-emerald-950/30 border border-emerald-500/30 p-3 text-xs text-slate-200 leading-relaxed">
          <div className="flex items-center gap-1.5 font-bold text-emerald-300 mb-1">
            <Flame className="w-4 h-4" />
            Come si costruisce un attacco vincente
          </div>
          Scegli una lezione interattiva: puoi scorrere l&apos;esempio mossa per mossa oppure
          attivare <strong>&quot;Prova tu!&quot;</strong> per trovare i colpi d&apos;attacco
          direttamente sulla scacchiera.
        </div>

        {ATTACK_GUIDES.map((guide) => (
          <button
            key={guide.id}
            type="button"
            onClick={() => setSelectedGuide(guide)}
            className="w-full text-left rounded-2xl bg-[#161b22] border border-[#2c3545] p-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                  {guide.badge}
                </span>
                <span className="text-[10px] text-slate-400">
                  {guide.steps.length} mosse interattive
                </span>
              </div>
              <div className="text-sm font-bold text-white">{guide.title}</div>
              <div className="text-xs text-slate-400 mt-0.5 leading-snug">{guide.subtitle}</div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
          </button>
        ))}
      </div>
    );
  }

  return <AttackLessonViewer guide={selectedGuide} onBack={() => setSelectedGuide(null)} />;
}

function AttackLessonViewer({ guide, onBack }: { guide: AttackGuide; onBack: () => void }) {
  const [stepIndex, setStepIndex] = useState<number>(0); // 0 = startFen, 1..N = steps[0..N-1]
  const [drillMode, setDrillMode] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [boardVersion, setBoardVersion] = useState<number>(0);
  const [drillFeedback, setDrillFeedback] = useState<string>('');

  const chessRef = useRef<Chess>(new Chess(guide.startFen));

  const resetLesson = (nextDrill = drillMode) => {
    chessRef.current = new Chess(guide.startFen);
    setStepIndex(0);
    setShowHint(false);
    setBoardVersion((v) => v + 1);
    setDrillFeedback(
      nextDrill ? 'Modalita Prova tu! Trova la mossa d\'attacco giusta sulla scacchiera.' : ''
    );
  };

  useEffect(() => {
    resetLesson(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide.id]);

  // In drillMode, defender plays automatically when it's not attackerColor's turn
  useEffect(() => {
    if (!drillMode) return;
    if (stepIndex >= guide.steps.length) return;
    const expected = guide.steps[stepIndex];
    const currentFen = stepIndex === 0 ? guide.startFen : guide.steps[stepIndex - 1].fenAfter;
    const turn = currentFen.split(' ')[1] === 'b' ? 'b' : 'w';
    if (turn === guide.attackerColor) return;

    const timer = setTimeout(() => {
      playMoveSound(expected.san);
      setStepIndex((s) => s + 1);
      setDrillFeedback(`Difesa: ${expected.san}. ${expected.tip}`);
    }, 340);
    return () => clearTimeout(timer);
  }, [drillMode, stepIndex, guide]);

  const currentFen = stepIndex === 0 ? guide.startFen : guide.steps[stepIndex - 1].fenAfter;
  const currentStep = stepIndex > 0 ? guide.steps[stepIndex - 1] : undefined;
  const nextStep = stepIndex < guide.steps.length ? guide.steps[stepIndex] : undefined;
  const currentTurn = (currentFen.split(' ')[1] === 'b' ? 'b' : 'w') as 'w' | 'b';

  const handleDrillMove = (from: string, to: string, promotion?: string) => {
    if (!drillMode || !nextStep || currentTurn !== guide.attackerColor) return;
    try {
      const test = new Chess(currentFen);
      const mv = test.move({ from, to, promotion });
      if (!mv) {
        setBoardVersion((v) => v + 1);
        return;
      }
      if (mv.san !== nextStep.san) {
        playErrorSound();
        setDrillFeedback(`Non e ${mv.san}: rileggi i principi o premi "Indizio" per vedere la mossa.`);
        setBoardVersion((v) => v + 1);
        return;
      }
      const nextIdx = stepIndex + 1;
      setStepIndex(nextIdx);
      setShowHint(false);
      if (nextIdx >= guide.steps.length) {
        playBrilliantSound();
        setDrillFeedback(`Ottimo attacco! ${nextStep.tip}`);
      } else {
        playMoveSound(mv.san);
        setDrillFeedback(`Esatto (${mv.san})! ${nextStep.tip}`);
      }
    } catch {
      setBoardVersion((v) => v + 1);
    }
  };

  const shapes = useMemo<DrawShape[]>(() => {
    if (drillMode) {
      if (showHint && nextStep && currentTurn === guide.attackerColor) {
        return [{ orig: nextStep.from as Key, dest: nextStep.to as Key, brush: 'green' }];
      }
      return [];
    }
    if (currentStep) {
      return [
        {
          orig: currentStep.from as Key,
          dest: currentStep.to as Key,
          brush: currentStep.arrowColor ?? 'green',
        },
      ];
    }
    if (nextStep) {
      return [
        {
          orig: nextStep.from as Key,
          dest: nextStep.to as Key,
          brush: 'blue',
        },
      ];
    }
    return [];
  }, [drillMode, showHint, currentStep, nextStep, currentTurn, guide.attackerColor]);

  const highlightedSquares = useMemo<Record<string, string> | undefined>(() => {
    if (drillMode && showHint && nextStep && currentTurn === guide.attackerColor) {
      return {
        [nextStep.from]: 'opening-from',
        [nextStep.to]: 'opening-to',
      };
    }
    return undefined;
  }, [drillMode, showHint, nextStep, currentTurn, guide.attackerColor]);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-xs font-semibold text-slate-300 py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          Tutte le lezioni
        </button>

        <div className="flex bg-[#161b22] rounded-xl p-0.5 border border-[#2c3545]">
          <button
            type="button"
            onClick={() => {
              setDrillMode(false);
              setShowHint(false);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
              !drillMode ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            Guarda
          </button>
          <button
            type="button"
            onClick={() => {
              setDrillMode(true);
              resetLesson(true);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
              drillMode ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            <Swords className="w-3 h-3" />
            Prova tu!
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
        <div className="text-sm font-bold text-white">{guide.title}</div>
        <ul className="mt-2 space-y-1">
          {guide.principles.map((p) => (
            <li key={p} className="text-[11px] text-slate-300 leading-snug">
              {p}
            </li>
          ))}
        </ul>
      </div>

      <ChessBoardView
        fen={currentFen}
        orientation={guide.attackerColor === 'w' ? 'white' : 'black'}
        interactive={drillMode && currentTurn === guide.attackerColor && stepIndex < guide.steps.length}
        movableColor={guide.attackerColor === 'w' ? 'white' : 'black'}
        lastMove={currentStep ? [currentStep.from, currentStep.to] : undefined}
        shapes={shapes}
        highlightedSquares={highlightedSquares}
        boardVersion={boardVersion}
        onUserMove={handleDrillMove}
      />

      {/* Commentary Card */}
      <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
        <div className="flex items-center justify-between text-xs font-bold text-emerald-400 mb-1">
          <span>
            {currentStep ? `Mossa: ${currentStep.san}` : 'Posizione iniziale'}
          </span>
          <span className="tabular-nums text-slate-400">
            {stepIndex}/{guide.steps.length}
          </span>
        </div>
        <p className="text-xs text-slate-200 leading-relaxed">
          {drillMode
            ? drillFeedback || 'Trova la mossa d\'attacco giusta!'
            : currentStep
              ? currentStep.tip
              : 'Usa Avanti per vedere passo dopo passo come si costruisce l\'attacco.'}
        </p>
      </div>

      {/* Controls */}
      {!drillMode ? (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setStepIndex((s) => Math.max(0, s - 1));
            }}
            disabled={stepIndex === 0}
            className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1 active:scale-95 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            Indietro
          </button>
          <button
            type="button"
            onClick={() => {
              if (nextStep) playMoveSound(nextStep.san);
              setStepIndex((s) => Math.min(guide.steps.length, s + 1));
            }}
            disabled={stepIndex >= guide.steps.length}
            className="h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 disabled:opacity-40"
          >
            Avanti
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => resetLesson(false)}
            className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1 active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            Inizio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setShowHint(true)}
            disabled={stepIndex >= guide.steps.length}
            className="h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-40"
          >
            <Lightbulb className="w-4 h-4" />
            Indizio
          </button>
          <button
            type="button"
            onClick={() => resetLesson(true)}
            className="h-11 rounded-xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            Riprova
          </button>
        </div>
      )}

      {/* Mental Checklist */}
      <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300 mb-1.5">
          <CheckSquare className="w-4 h-4" />
          Checklist da ricordare in partita
        </div>
        <ul className="space-y-1">
          {guide.checklist.map((c) => (
            <li key={c} className="text-[11px] text-slate-300">
              • {c}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
