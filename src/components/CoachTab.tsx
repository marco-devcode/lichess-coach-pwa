import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { motion } from 'framer-motion';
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
  Zap,
} from 'lucide-react';
import { DEMO_GAME } from '../analysis/gameReview';
import type { QueueState } from '../services/analysisQueue';
import type { AppSettings, GameReview, Speed, StoredGame } from '../types/chess';
import { AnimatedListCard, BottomSheetModal, SegmentedPillControl } from './MotionUI';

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
      return <Flame className="w-3.5 h-3.5 text-[#FBBF24]" />;
    case 'blitz':
      return <Zap className="w-3.5 h-3.5 text-[#FBBF24]" />;
    case 'rapid':
      return <Clock className="w-3.5 h-3.5 text-[#5AF0B3]" />;
    case 'bot':
      return <Cpu className="w-3.5 h-3.5 text-[#2DD4BF]" />;
    default:
      return <Clock className="w-3.5 h-3.5 text-[#9DD2B6]" />;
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
    <div className="px-4 pt-3 pb-28 flex flex-col gap-3 max-w-[540px] mx-auto w-full">
      {/* Lichess Profile Sync Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#1A211E] to-[#161D1A] border border-[#3C4A42]/80 p-3.5 shadow-sm">
        {!settings.lichessUsername ? (
          <form onSubmit={handleConnectSubmit} className="flex flex-col gap-2.5">
            <div className="font-display text-sm font-bold text-[#DDE4DF]">
              Collega il tuo profilo Lichess
            </div>
            <p className="text-xs text-[#BBCAC0] leading-relaxed">
              Inserisci il tuo username Lichess per scaricare tutte le partite (Bullet, Blitz,
              Rapid, Classical) e attivare il Chess Coach.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Es. DrNykterstein"
                className="flex-1 bg-[#09100D] border border-[#3C4A42] rounded-xl px-3 py-2 text-sm text-[#DDE4DF] placeholder:text-[#85948B] focus:outline-none focus:border-[#5AF0B3] transition"
              />
              <button
                type="submit"
                disabled={syncing || !usernameInput.trim()}
                className="px-4 py-2 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-sm active:scale-95 disabled:opacity-50 transition"
              >
                {syncing ? '...' : 'Collega'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#1C503A] flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4 text-[#5AF0B3]" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-[#DDE4DF] truncate">
                    {settings.lichessUsername}
                  </div>
                  <div className="font-mono-chess text-[11px] text-[#85948B]">
                    {games.length} partite sincronizzate
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSyncNow(80)}
                disabled={syncing}
                className="px-3 py-1.5 rounded-xl bg-[#242C28] border border-[#3C4A42] text-xs font-semibold text-[#DDE4DF] flex items-center gap-1.5 active:scale-95 disabled:opacity-50 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#5AF0B3] ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizzo...' : 'Sincronizza'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#3C4A42]/50">
              <label className="flex items-center gap-2 text-xs text-[#BBCAC0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoAnalyzeNew}
                  onChange={(e) => onToggleAutoAnalyze(e.target.checked)}
                  className="accent-[#5AF0B3] w-4 h-4 rounded"
                />
                Analisi automatica nuove partite
              </label>

              <button
                type="button"
                onClick={() => setShowPgnModal(true)}
                className="text-xs text-[#5AF0B3] font-semibold flex items-center gap-1 shrink-0 active:opacity-75"
              >
                <FileText className="w-3.5 h-3.5" />
                Importa PGN
              </button>
            </div>
          </div>
        )}

        {syncError && <p className="text-xs text-[#FB7185] mt-2">{syncError}</p>}
      </div>

      {/* Quick actions when no games exist yet */}
      {games.length === 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onImportCustomGame({ ...DEMO_GAME, id: `demo-${Date.now()}`, playedAt: Date.now() })
            }
            className="h-11 rounded-2xl bg-[#1C503A]/50 border border-[#5AF0B3]/40 text-[#C6FDDF] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Sparkles className="w-4 h-4 text-[#5AF0B3]" />
            Prova partita demo
          </button>
          <button
            type="button"
            onClick={() => setShowPgnModal(true)}
            className="h-11 rounded-2xl bg-[#1A211E] border border-[#3C4A42] text-[#DDE4DF] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <FileText className="w-4 h-4 text-[#9DD2B6]" />
            Incolla un PGN
          </button>
        </div>
      )}

      {/* Live Queue Progress Banner */}
      {queueState.running && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-[#1C503A]/35 border border-[#2DD4BF]/50 p-3 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-[#C6FDDF]">
              Coach al lavoro: {queueState.currentLabel} ({queueState.completedInBatch + 1}/
              {Math.max(1, queueState.totalInBatch)})
            </div>
            <button
              type="button"
              onClick={onCancelQueue}
              className="px-2.5 py-1 rounded-lg bg-[#93000A]/60 border border-[#FB7185]/40 text-[#FFDAD6] text-[11px] font-semibold flex items-center gap-1 active:scale-95"
            >
              <Square className="w-3 h-3 fill-current" />
              Ferma
            </button>
          </div>
          <div className="w-full h-2 rounded-full bg-[#09100D] overflow-hidden">
            <motion.div
              animate={{
                width: `${Math.round(
                  (queueState.moveDone / Math.max(1, queueState.moveTotal)) * 100
                )}%`,
              }}
              transition={{ duration: 0.2 }}
              className="h-full bg-[#2DD4BF] rounded-full"
            />
          </div>
          <div className="font-mono-chess text-[11px] text-[#9DD2B6]">
            Posizione {queueState.moveDone}/{queueState.moveTotal} (in coda:{' '}
            {queueState.pendingCount})
          </div>
        </motion.div>
      )}

      {/* Batch analyze historical games */}
      {unreviewedGames.length > 0 && !queueState.running && (
        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#DDE4DF]">
              {unreviewedGames.length} partite da analizzare a fondo
            </div>
            <div className="text-[11px] text-[#85948B]">
              Avvia la coda per aggiornare anche le statistiche
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              className="bg-[#09100D] border border-[#3C4A42] rounded-xl px-2 py-1.5 text-xs text-[#DDE4DF]"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <button
              type="button"
              onClick={() => onAnalyzeBatch(unreviewedGames.slice(0, batchSize))}
              className="px-3 py-1.5 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs flex items-center gap-1 active:scale-95 transition"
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
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition active:scale-95 ${
              filter === key
                ? 'bg-[#5AF0B3] text-[#003825] border-[#5AF0B3] font-bold'
                : 'bg-[#161D1A] text-[#BBCAC0] border-[#3C4A42]/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Games list */}
      {games.length > 0 && (
        <div className="px-1 text-[11px] text-[#85948B]">
          <strong className="text-[#BBCAC0]">Prec. %</strong> = precisione media delle tue mosse
          rispetto a Stockfish (0-100%).
        </div>
      )}

      {filteredGames.length === 0 ? (
        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-6 text-center text-xs text-[#85948B]">
          {games.length === 0
            ? 'Nessuna partita ancora scaricata. Collega il tuo username Lichess oppure prova la partita demo.'
            : 'Nessuna partita corrisponde a questo filtro.'}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filteredGames.map((g, idx) => {
            const rev = reviews[g.id];
            const oppName = g.userColor === 'w' ? g.blackName : g.whiteName;
            const oppRating = g.userColor === 'w' ? g.blackRating : g.whiteRating;
            const isCurrentlyAnalyzing = queueState.currentGameId === g.id;

            const stripeColor =
              g.result === 'win' ? '#34D399' : g.result === 'loss' ? '#FB7185' : '#85948B';
            const resultBadge =
              g.result === 'win'
                ? 'bg-[#1C503A]/60 text-[#5AF0B3] border-[#34D399]/40'
                : g.result === 'loss'
                  ? 'bg-[#93000A]/40 text-[#FFA1AB] border-[#FB7185]/40'
                  : 'bg-[#242C28] text-[#BBCAC0] border-[#3C4A42]';
            const resultText = g.result === 'win' ? 'Vinta' : g.result === 'loss' ? 'Persa' : 'Patta';

            return (
              <AnimatedListCard
                key={g.id}
                index={idx}
                className="relative overflow-hidden rounded-2xl bg-[#1A211E] border border-[#3C4A42]/70 p-3 pl-4 flex items-center justify-between gap-2.5"
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-1"
                  style={{ backgroundColor: stripeColor }}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <SpeedIcon speed={g.speed} />
                    <span className="text-[11px] font-semibold text-[#BBCAC0] uppercase">
                      {SPEED_LABEL[g.speed]}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${resultBadge}`}
                    >
                      {resultText}
                    </span>
                    <span className="text-[10px] text-[#85948B]">
                      {g.userColor === 'w' ? 'Bianco' : 'Nero'}
                    </span>
                  </div>

                  <div className="font-display text-sm font-bold text-[#DDE4DF] truncate mt-1">
                    vs {oppName}{' '}
                    {oppRating ? (
                      <span className="font-mono-chess text-xs text-[#85948B] font-normal">
                        ({oppRating})
                      </span>
                    ) : (
                      ''
                    )}
                  </div>

                  <div className="text-[11px] text-[#85948B] truncate mt-0.5">
                    {g.opening?.name ?? 'Apertura non classificata'}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {rev && (
                    <div
                      title="Precisione media delle tue mosse rispetto a Stockfish (0-100%)"
                      className={`font-mono-chess flex items-center gap-1 text-xs font-bold ${
                        rev.userAccuracy >= 80
                          ? 'text-[#5AF0B3]'
                          : rev.userAccuracy >= 65
                            ? 'text-[#FBBF24]'
                            : 'text-[#FB7185]'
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
                        ? 'bg-[#242C28] border border-[#3C4A42] text-[#DDE4DF]'
                        : 'bg-[#5AF0B3] text-[#003825]'
                    }`}
                  >
                    {isCurrentlyAnalyzing ? 'Analisi...' : rev ? 'Apri Coach' : 'Revisiona'}
                  </button>
                </div>
              </AnimatedListCard>
            );
          })}

          {settings.lichessUsername && (
            <button
              type="button"
              onClick={onLoadOlder}
              disabled={syncing}
              className="mt-1 h-11 rounded-2xl bg-[#161D1A] border border-[#3C4A42] text-xs font-semibold text-[#BBCAC0] flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 transition"
            >
              <History className="w-4 h-4 text-[#5AF0B3]" />
              {syncing ? 'Caricamento...' : 'Carica partite più vecchie'}
            </button>
          )}
        </div>
      )}

      {/* Import PGN Bottom Sheet */}
      <BottomSheetModal
        open={showPgnModal}
        onClose={() => setShowPgnModal(false)}
        title="Importa partita PGN"
      >
        <form onSubmit={handleImportPgn} className="flex flex-col gap-3">
          <SegmentedPillControl
            layoutId="pgn-color-pill"
            value={pgnColor}
            onChange={setPgnColor}
            options={[
              { key: 'w', label: 'Giocavo Bianco' },
              { key: 'b', label: 'Giocavo Nero' },
            ]}
          />

          <textarea
            value={pgnText}
            onChange={(e) => setPgnText(e.target.value)}
            rows={6}
            placeholder="Incolla qui il testo PGN della partita..."
            className="w-full bg-[#09100D] border border-[#3C4A42] rounded-xl p-3 text-xs text-[#DDE4DF] placeholder:text-[#85948B] focus:outline-none focus:border-[#5AF0B3]"
          />
          {pgnError && <p className="text-xs text-[#FB7185]">{pgnError}</p>}

          <button
            type="submit"
            disabled={!pgnText.trim()}
            className="h-11 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-sm active:scale-95 disabled:opacity-40 transition"
          >
            Analizza con il Coach
          </button>
        </form>
      </BottomSheetModal>
    </div>
  );
}
