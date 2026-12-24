import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  Flame,
  History,
  PlayCircle,
  RefreshCw,
  Sparkles,
  Square,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { DEMO_GAME } from '../analysis/gameReview';
import type { QueueState } from '../services/analysisQueue';
import type { AppSettings, GameReview, Speed, StoredGame } from '../types/chess';

interface CoachTabProps {
  games: StoredGame[];
  reviews: Record<string, GameReview>;
  settings: AppSettings;
  queueState: QueueState;
  syncing: boolean;
  syncError: string | null;
  onSaveUsername: (username: string) => void;
  onSyncNow: (maxGames?: number) => void;
  onLoadOlder: () => void;
  onOpenReview: (game: StoredGame) => void;
  onAnalyzeBatch: (games: StoredGame[]) => void;
  onCancelQueue: () => void;
  onToggleAutoAnalyze: (val: boolean) => void;
  onImportCustomGame: (game: StoredGame) => void;
}

type FilterChip = 'all' | Speed | 'unreviewed';

const SPEED_LABEL: Record<Speed, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  correspondence: 'Corrisp.',
  bot: 'Lab Bot',
};

function SpeedIcon({ speed }: { speed: Speed }) {
  switch (speed) {
    case 'bullet':
      return <Flame className="w-3.5 h-3.5 text-amber-400" />;
    case 'blitz':
      return <Zap className="w-3.5 h-3.5 text-yellow-400" />;
    case 'rapid':
      return <Clock className="w-3.5 h-3.5 text-emerald-400" />;
    case 'bot':
      return <Cpu className="w-3.5 h-3.5 text-cyan-400" />;
    default:
      return <Clock className="w-3.5 h-3.5 text-blue-400" />;
  }
}

export function CoachTab({
  games,
  reviews,
  settings,
  queueState,
  syncing,
  syncError,
  onSaveUsername,
  onSyncNow,
  onLoadOlder,
  onOpenReview,
  onAnalyzeBatch,
  onCancelQueue,
  onToggleAutoAnalyze,
  onImportCustomGame,
}: CoachTabProps) {
  const [usernameInput, setUsernameInput] = useState(settings.lichessUsername);
  const [filter, setFilter] = useState<FilterChip>('all');
  const [batchSize, setBatchSize] = useState<number>(10);
  const [showPgnModal, setShowPgnModal] = useState(false);
  const [pgnText, setPgnText] = useState('');
  const [pgnColor, setPgnColor] = useState<'w' | 'b'>('w');
  const [pgnError, setPgnError] = useState<string | null>(null);

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (filter === 'all') return true;
      if (filter === 'unreviewed') {
        const rev = reviews[g.id];
        return !rev || rev.isQuickLichessEval;
      }
      return g.speed === filter;
    });
  }, [games, reviews, filter]);

  const unreviewedGames = useMemo(
    () => games.filter((g) => !reviews[g.id] || reviews[g.id].isQuickLichessEval),
    [games, reviews]
  );

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = usernameInput.trim();
    if (!clean) return;
    onSaveUsername(clean);
  };

  const handleImportPgn = (e: React.FormEvent) => {
    e.preventDefault();
    setPgnError(null);
    const trimmed = pgnText.trim();
    if (!trimmed) return;
    try {
      const c = new Chess();
      c.loadPgn(trimmed);
      if (c.history().length === 0) {
        setPgnError('Il PGN non contiene mosse valide.');
        return;
      }
      const headers = c.header();
      const whiteName = headers.White || (pgnColor === 'w' ? 'Tu' : 'Bianco');
      const blackName = headers.Black || (pgnColor === 'b' ? 'Tu' : 'Nero');
      let result: 'win' | 'loss' | 'draw' = 'draw';
      if (headers.Result === '1-0') result = pgnColor === 'w' ? 'win' : 'loss';
      else if (headers.Result === '0-1') result = pgnColor === 'b' ? 'win' : 'loss';

      const imported: StoredGame = {
        id: `pgn-${Date.now()}`,
        playedAt: Date.now(),
        speed: 'rapid',
        rated: false,
        whiteName,
        blackName,
        userColor: pgnColor,
        result,
        status: headers.Termination || 'PGN importato',
        pgn: c.pgn(),
        opening: headers.Opening ? { eco: headers.ECO || '', name: headers.Opening } : undefined,
        source: 'lab',
      };
      setShowPgnModal(false);
      setPgnText('');
      onImportCustomGame(imported);
    } catch {
      setPgnError('Formato PGN non valido. Controlla il testo incollato.');
    }
  };

  return (
    <div className="px-3 pt-3 pb-24 flex flex-col gap-3 max-w-[540px] mx-auto w-full">
      {/* Lichess Profile Sync Card */}
      <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3.5">
        {!settings.lichessUsername ? (
          <form onSubmit={handleConnectSubmit} className="flex flex-col gap-2.5">
            <div className="text-sm font-bold text-white">Collega il tuo profilo Lichess</div>
            <p className="text-xs text-slate-400">
              Inserisci il tuo username Lichess per scaricare subito tutte le tue partite (Bullet,
              Blitz, Rapid, Classical) e attivare il Chess Coach.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Es. DrNykterstein"
                className="flex-1 bg-[#0e1116] border border-[#2c3545] rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={syncing || !usernameInput.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm active:scale-95 disabled:opacity-50"
              >
                {syncing ? '...' : 'Collega'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-bold text-sm text-white truncate">
                  {settings.lichessUsername}
                </span>
                <span className="text-[11px] text-slate-400">({games.length} partite)</span>
              </div>
              <button
                type="button"
                onClick={() => onSyncNow(80)}
                disabled={syncing}
                className="px-3 py-1.5 rounded-xl bg-[#1f2631] border border-[#2c3545] text-xs font-semibold text-slate-200 flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizzo...' : 'Sincronizza'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#2c3545]/60">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoAnalyzeNew}
                  onChange={(e) => onToggleAutoAnalyze(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 rounded"
                />
                Analizza in automatico le nuove partite
              </label>

              <button
                type="button"
                onClick={() => setShowPgnModal(true)}
                className="text-xs text-cyan-300 font-semibold flex items-center gap-1 shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                Importa PGN
              </button>
            </div>
          </div>
        )}

        {syncError && <p className="text-xs text-red-400 mt-2">{syncError}</p>}
      </div>

      {/* Quick actions when no games exist yet */}
      {games.length === 0 && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onImportCustomGame({ ...DEMO_GAME, id: `demo-${Date.now()}`, playedAt: Date.now() })}
            className="h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95"
          >
            <Sparkles className="w-4 h-4" />
            Prova partita demo
          </button>
          <button
            type="button"
            onClick={() => setShowPgnModal(true)}
            className="h-11 rounded-2xl bg-[#161b22] border border-[#2c3545] text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95"
          >
            <FileText className="w-4 h-4" />
            Incolla un PGN
          </button>
        </div>
      )}

      {/* Live Queue Progress Banner */}
      {queueState.running && (
        <div className="rounded-2xl bg-cyan-950/40 border border-cyan-500/40 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-cyan-200">
              Coach al lavoro: {queueState.currentLabel} ({queueState.completedInBatch + 1}/
              {Math.max(1, queueState.totalInBatch)})
            </div>
            <button
              type="button"
              onClick={onCancelQueue}
              className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-400/40 text-red-200 text-[11px] font-semibold flex items-center gap-1"
            >
              <Square className="w-3 h-3 fill-current" />
              Ferma
            </button>
          </div>
          <div className="w-full h-2 rounded-full bg-[#0e1116] overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-200"
              style={{
                width: `${Math.round(
                  (queueState.moveDone / Math.max(1, queueState.moveTotal)) * 100
                )}%`,
              }}
            />
          </div>
          <div className="text-[11px] text-cyan-300/80">
            Posizione {queueState.moveDone}/{queueState.moveTotal} (in coda:{' '}
            {queueState.pendingCount})
          </div>
        </div>
      )}

      {/* Batch analyze historical games */}
      {unreviewedGames.length > 0 && !queueState.running && (
        <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-200">
              {unreviewedGames.length} partite senza analisi completa
            </div>
            <div className="text-[11px] text-slate-400">
              Avvia la coda per aggiornare anche le statistiche storiche
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              className="bg-[#0e1116] border border-[#2c3545] rounded-xl px-2 py-1.5 text-xs text-slate-200"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <button
              type="button"
              onClick={() => onAnalyzeBatch(unreviewedGames.slice(0, batchSize))}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1 active:scale-95"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Analizza
            </button>
          </div>
        </div>
      )}

      {/* Filter chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            ['all', 'Tutte'],
            ['bullet', 'Bullet'],
            ['blitz', 'Blitz'],
            ['rapid', 'Rapid'],
            ['classical', 'Classical'],
            ['bot', 'Lab Bot'],
            ['unreviewed', 'Da analizzare'],
          ] as Array<[FilterChip, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
              filter === key
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-[#161b22] text-slate-300 border-[#2c3545]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Games list */}
      {games.length > 0 && (
        <div className="px-1 text-[11px] text-slate-400">
          <strong className="text-slate-300">Prec. %</strong> = precisione media delle tue mosse
          rispetto a Stockfish (0-100%).
        </div>
      )}

      {filteredGames.length === 0 ? (
        <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-6 text-center text-xs text-slate-400">
          {games.length === 0
            ? 'Nessuna partita ancora scaricata. Collega il tuo username Lichess oppure prova la partita demo.'
            : 'Nessuna partita corrisponde a questo filtro.'}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filteredGames.map((g) => {
            const rev = reviews[g.id];
            const oppName = g.userColor === 'w' ? g.blackName : g.whiteName;
            const oppRating = g.userColor === 'w' ? g.blackRating : g.whiteRating;
            const isCurrentlyAnalyzing = queueState.currentGameId === g.id;

            const resultBadge =
              g.result === 'win'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : g.result === 'loss'
                  ? 'bg-red-500/20 text-red-300 border-red-500/40'
                  : 'bg-slate-500/20 text-slate-300 border-slate-500/40';
            const resultText = g.result === 'win' ? 'Vinta' : g.result === 'loss' ? 'Persa' : 'Patta';

            return (
              <div
                key={g.id}
                className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <SpeedIcon speed={g.speed} />
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">
                      {SPEED_LABEL[g.speed]}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${resultBadge}`}
                    >
                      {resultText}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {g.userColor === 'w' ? 'Bianco' : 'Nero'}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-white truncate mt-1">
                    vs {oppName}{' '}
                    {oppRating ? <span className="text-slate-400 font-normal">({oppRating})</span> : ''}
                  </div>

                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                    {g.opening?.name ?? 'Apertura non classificata'}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {rev && (
                    <div
                      title="Precisione media delle tue mosse rispetto a Stockfish (0-100%)"
                      className={`flex items-center gap-1 text-xs font-bold tabular-nums ${
                        rev.userAccuracy >= 80
                          ? 'text-emerald-300'
                          : rev.userAccuracy >= 65
                            ? 'text-amber-300'
                            : 'text-rose-300'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Prec. {rev.userAccuracy}%
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenReview(g)}
                    disabled={isCurrentlyAnalyzing}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold active:scale-95 transition ${
                      rev && !rev.isQuickLichessEval
                        ? 'bg-[#1f2631] border border-[#2c3545] text-slate-100'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    {isCurrentlyAnalyzing
                      ? 'Analisi...'
                      : rev
                        ? 'Apri Coach'
                        : 'Revisiona'}
                  </button>
                </div>
              </div>
            );
          })}

          {settings.lichessUsername && (
            <button
              type="button"
              onClick={onLoadOlder}
              disabled={syncing}
              className="mt-1 h-11 rounded-2xl bg-[#161b22] border border-[#2c3545] text-xs font-semibold text-slate-300 flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50"
            >
              <History className="w-4 h-4" />
              {syncing ? 'Caricamento...' : 'Carica partite più vecchie'}
            </button>
          )}
        </div>
      )}

      {/* Import PGN Modal */}
      {showPgnModal && (
        <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleImportPgn}
            className="w-full max-w-[460px] rounded-3xl bg-[#161b22] border border-[#2c3545] p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Importa partita PGN</h3>
              <button
                type="button"
                onClick={() => setShowPgnModal(false)}
                className="w-8 h-8 rounded-full bg-[#1f2631] flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPgnColor('w')}
                className={`py-2 rounded-xl text-xs font-bold border ${
                  pgnColor === 'w'
                    ? 'bg-slate-100 text-slate-950 border-white'
                    : 'bg-[#0e1116] text-slate-400 border-[#2c3545]'
                }`}
              >
                Giocavo Bianco
              </button>
              <button
                type="button"
                onClick={() => setPgnColor('b')}
                className={`py-2 rounded-xl text-xs font-bold border ${
                  pgnColor === 'b'
                    ? 'bg-slate-700 text-white border-slate-500'
                    : 'bg-[#0e1116] text-slate-400 border-[#2c3545]'
                }`}
              >
                Giocavo Nero
              </button>
            </div>

            <textarea
              value={pgnText}
              onChange={(e) => setPgnText(e.target.value)}
              rows={6}
              placeholder="Incolla qui il testo PGN della partita..."
              className="w-full bg-[#0e1116] border border-[#2c3545] rounded-xl p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {pgnError && <p className="text-xs text-red-400">{pgnError}</p>}

            <button
              type="submit"
              disabled={!pgnText.trim()}
              className="h-11 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm active:scale-95 disabled:opacity-40"
            >
              Analizza con il Coach
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
