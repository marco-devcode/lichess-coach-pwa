import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BookOpen,
  Download,
  GraduationCap,
  Settings,
  Swords,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { computeQuickReviewFromLichessEvals } from './analysis/gameReview';
import { CoachTab } from './components/CoachTab';
import { GameReviewScreen } from './components/GameReviewScreen';
import {
  BottomSheetModal,
  PageTransition,
  SegmentedPillControl,
  SPRING_SNAPPY,
} from './components/MotionUI';
import { OpeningLabTab } from './components/OpeningLabTab';
import { PlayTab } from './components/PlayTab';
import { StatsTab } from './components/StatsTab';
import { analysisQueue, type QueueState } from './services/analysisQueue';
import {
  fetchLichessGameById,
  fetchLichessGames,
  fetchLichessRatingHistory,
  fetchLichessUser,
} from './services/lichessApi';
import {
  fetchAuthenticatedUsername,
  getStoredAccessToken,
  handleOAuthCallbackIfPresent,
} from './services/lichessAuth';
import { setSoundEnabled } from './services/sound';
import {
  clearAllData,
  exportBackupJson,
  getAllGames,
  getAllReviews,
  importBackupJson,
  saveGames,
  saveReview,
} from './storage/db';
import type {
  AnalysisPreset,
  AppSettings,
  BoardTheme,
  GameReview,
  LichessUserProfile,
  RatingHistorySeries,
  StoredGame,
} from './types/chess';

type TabKey = 'coach' | 'stats' | 'lab' | 'play';

const SETTINGS_KEY = 'lc_app_settings';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return {
        lichessUsername: '',
        autoAnalyzeNew: true,
        analysisPreset: 'fast',
        soundEnabled: true,
        boardTheme: 'emerald',
        ...(JSON.parse(raw) as Partial<AppSettings>),
      };
    }
  } catch {
    // ignore
  }
  return {
    lichessUsername: '',
    autoAnalyzeNew: true,
    analysisPreset: 'fast',
    soundEnabled: true,
    boardTheme: 'emerald',
  };
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('coach');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [profile, setProfile] = useState<LichessUserProfile | null>(null);
  const [ratingHistory, setRatingHistory] = useState<RatingHistorySeries[]>([]);
  const [games, setGames] = useState<StoredGame[]>([]);
  const [reviews, setReviews] = useState<Record<string, GameReview>>({});
  const [selectedReviewGame, setSelectedReviewGame] = useState<StoredGame | null>(null);

  const [accessToken, setAccessToken] = useState<string | null>(() => getStoredAccessToken());
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [queueState, setQueueState] = useState<QueueState>({
    running: false,
    currentGameId: null,
    currentLabel: '',
    moveDone: 0,
    moveTotal: 0,
    pendingCount: 0,
    completedInBatch: 0,
    totalInBatch: 0,
    lastError: null,
  });

  const pendingOpenGameRef = useRef<StoredGame | null>(null);
  const [pendingOpenId, setPendingOpenId] = useState<string | null>(null);

  useEffect(() => {
    setSoundEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const reloadFromDb = useCallback(async () => {
    const [dbGames, dbReviews] = await Promise.all([getAllGames(), getAllReviews()]);
    const revMap: Record<string, GameReview> = {};
    for (const r of dbReviews) {
      revMap[r.gameId] = r;
    }
    setGames(dbGames);
    setReviews(revMap);
    return { dbGames, revMap };
  }, []);

  const syncGamesForUser = useCallback(
    async (
      username: string,
      maxGames = 80,
      token?: string | null,
      until?: number
    ) => {
      if (!username.trim()) return;
      setSyncing(true);
      setSyncError(null);
      try {
        const [fetched, userProf, history] = await Promise.all([
          fetchLichessGames(username, {
            max: maxGames,
            until,
            token: token ?? undefined,
          }),
          fetchLichessUser(username).catch(() => null),
          fetchLichessRatingHistory(username).catch(() => []),
        ]);
        if (userProf) setProfile(userProf);
        if (history.length > 0) setRatingHistory(history);

        const existingGames = await getAllGames();
        const existingIds = new Set(existingGames.map((g) => g.id));
        const existingReviews = await getAllReviews();
        const existingRevIds = new Set(existingReviews.map((r) => r.gameId));

        await saveGames(fetched);

        const newlyQueued: StoredGame[] = [];
        for (const g of fetched) {
          if (!existingRevIds.has(g.id)) {
            const quick = computeQuickReviewFromLichessEvals(g);
            if (quick) {
              await saveReview(quick);
            } else if (!existingIds.has(g.id)) {
              newlyQueued.push(g);
            }
          }
        }

        await reloadFromDb();

        if (!until && settings.autoAnalyzeNew && newlyQueued.length > 0) {
          analysisQueue.enqueueGames(newlyQueued.slice(0, 5), settings.analysisPreset);
        }
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Errore sincronizzazione Lichess');
      } finally {
        setSyncing(false);
      }
    },
    [reloadFromDb, settings.autoAnalyzeNew, settings.analysisPreset]
  );

  useEffect(() => {
    const unsub1 = analysisQueue.subscribe(setQueueState);
    const unsub2 = analysisQueue.onReviewCompleted((review) => {
      setReviews((prev) => ({ ...prev, [review.gameId]: review }));
      if (pendingOpenGameRef.current && pendingOpenGameRef.current.id === review.gameId) {
        const target = pendingOpenGameRef.current;
        pendingOpenGameRef.current = null;
        setPendingOpenId(null);
        setSelectedReviewGame(target);
      }
    });
    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  useEffect(() => {
    void (async () => {
      await reloadFromDb();

      try {
        const oauthRes = await handleOAuthCallbackIfPresent();
        if (oauthRes) {
          setAccessToken(oauthRes.token);
          updateSettings({ lichessUsername: oauthRes.username });
          await syncGamesForUser(oauthRes.username, 80, oauthRes.token);
          return;
        }
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Errore OAuth');
      }

      const token = getStoredAccessToken();
      if (token && !settings.lichessUsername) {
        const uname = await fetchAuthenticatedUsername(token);
        if (uname) {
          updateSettings({ lichessUsername: uname });
          await syncGamesForUser(uname, 80, token);
          return;
        }
      }

      if (settings.lichessUsername) {
        await syncGamesForUser(settings.lichessUsername, 40, token);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveUsername = async (username: string) => {
    setSyncError(null);
    setSyncing(true);
    try {
      const prof = await fetchLichessUser(username);
      setProfile(prof);
      updateSettings({ lichessUsername: prof.username });
      await syncGamesForUser(prof.username, 80, accessToken);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Utente non trovato');
      setSyncing(false);
    }
  };

  const handleLoadOlder = async () => {
    if (!settings.lichessUsername || games.length === 0) return;
    const oldest = games[games.length - 1];
    await syncGamesForUser(settings.lichessUsername, 60, accessToken, oldest.playedAt - 1);
  };

  const handleOpenReview = (game: StoredGame) => {
    const existing = reviews[game.id];
    if (existing) {
      setSelectedReviewGame(game);
      return;
    }
    const quick = computeQuickReviewFromLichessEvals(game);
    if (quick) {
      void saveReview(quick).then(() => {
        setReviews((prev) => ({ ...prev, [quick.gameId]: quick }));
        setSelectedReviewGame(game);
      });
      return;
    }
    pendingOpenGameRef.current = game;
    setPendingOpenId(game.id);
    analysisQueue.enqueueGames([game], settings.analysisPreset, true);
  };

  const handleImportOrLabGame = async (game: StoredGame) => {
    await saveGames([game]);
    await reloadFromDb();
    setActiveTab('coach');
    pendingOpenGameRef.current = game;
    setPendingOpenId(game.id);
    analysisQueue.enqueueGames([game], settings.analysisPreset, true);
  };

  const handleExportBackup = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lichess-coach-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importBackupJson(text);
    await reloadFromDb();
    setShowSettings(false);
  };

  const selectedReview = selectedReviewGame ? reviews[selectedReviewGame.id] : undefined;

  return (
    <div className="min-h-[100dvh] bg-[#0E1512] text-[#DDE4DF] flex flex-col pt-safe">
      {/* Top App Header */}
      {!selectedReviewGame && (
        <header className="sticky top-0 z-20 bg-[#0E1512]/85 backdrop-blur-lg border-b border-[#3C4A42]/60 px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/icon-192.png" alt="Logo" className="w-8 h-8 rounded-xl border border-[#3C4A42]" />
            <div>
              <h1 className="font-display text-sm font-bold tracking-tight text-[#DDE4DF] leading-none">
                Lichess Coach
              </h1>
              <span className="text-[10px] text-[#5AF0B3] font-semibold">
                Analisi, Statistiche &amp; Aperture
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-9 h-9 rounded-xl bg-[#1A211E] border border-[#3C4A42]/80 flex items-center justify-center text-[#BBCAC0] active:scale-95 transition"
            aria-label="Impostazioni"
          >
            <Settings className="w-4 h-4" />
          </button>
        </header>
      )}

      {/* Priority analyzing overlay */}
      <AnimatePresence>
        {pendingOpenId && queueState.running && queueState.currentGameId === pendingOpenId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={SPRING_SNAPPY}
              className="w-full max-w-[360px] rounded-3xl bg-[#161D1A] border border-[#5AF0B3]/40 p-5 flex flex-col gap-3 text-center shadow-2xl"
            >
              <div className="font-display text-sm font-bold text-[#DDE4DF]">
                Analisi Stockfish in corso...
              </div>
              <div className="font-mono-chess text-xs text-[#5AF0B3]">
                Posizione {queueState.moveDone} / {queueState.moveTotal}
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#09100D] overflow-hidden">
                <motion.div
                  animate={{
                    width: `${Math.round(
                      (queueState.moveDone / Math.max(1, queueState.moveTotal)) * 100
                    )}%`,
                  }}
                  transition={{ duration: 0.2 }}
                  className="h-full bg-[#5AF0B3] rounded-full"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  pendingOpenGameRef.current = null;
                  setPendingOpenId(null);
                  analysisQueue.cancelAll();
                }}
                className="mt-1 h-10 rounded-xl bg-[#242C28] border border-[#3C4A42] text-xs font-semibold text-[#BBCAC0] active:scale-95 transition"
              >
                Annulla
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content with smooth PageTransition */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          {selectedReviewGame && selectedReview ? (
            <PageTransition pageKey={`review-${selectedReviewGame.id}`}>
              <GameReviewScreen
                game={selectedReviewGame}
                review={selectedReview}
                boardTheme={settings.boardTheme}
                onBack={() => setSelectedReviewGame(null)}
                onReanalyzeFull={(g) => {
                  pendingOpenGameRef.current = g;
                  setPendingOpenId(g.id);
                  analysisQueue.enqueueGames([g], settings.analysisPreset, true);
                }}
                isAnalyzingThis={queueState.currentGameId === selectedReviewGame.id}
              />
            </PageTransition>
          ) : activeTab === 'coach' ? (
            <PageTransition pageKey="tab-coach">
              <CoachTab
                games={games}
                reviews={reviews}
                settings={settings}
                queueState={queueState}
                syncing={syncing}
                syncError={syncError}
                onSaveUsername={(u) => void handleSaveUsername(u)}
                onSyncNow={(n) => void syncGamesForUser(settings.lichessUsername, n, accessToken)}
                onLoadOlder={() => void handleLoadOlder()}
                onOpenReview={handleOpenReview}
                onAnalyzeBatch={(list) => analysisQueue.enqueueGames(list, settings.analysisPreset)}
                onCancelQueue={() => analysisQueue.cancelAll()}
                onToggleAutoAnalyze={(val) => updateSettings({ autoAnalyzeNew: val })}
                onImportCustomGame={(g) => void handleImportOrLabGame(g)}
              />
            </PageTransition>
          ) : activeTab === 'stats' ? (
            <PageTransition pageKey="tab-stats">
              <StatsTab
                games={games}
                reviews={reviews}
                profile={profile}
                ratingHistory={ratingHistory}
                onAnalyzeMissing={(list) => analysisQueue.enqueueGames(list, settings.analysisPreset)}
                isQueueRunning={queueState.running}
              />
            </PageTransition>
          ) : activeTab === 'lab' ? (
            <PageTransition pageKey="tab-lab">
              <OpeningLabTab
                boardTheme={settings.boardTheme}
                onSaveLabGameToCoach={(g) => void handleImportOrLabGame(g)}
              />
            </PageTransition>
          ) : (
            <PageTransition pageKey="tab-play">
              <PlayTab
                accessToken={accessToken}
                username={settings.lichessUsername}
                profile={profile}
                ratingHistory={ratingHistory}
                games={games}
                boardTheme={settings.boardTheme}
                onDisconnected={() => setAccessToken(null)}
                onGameFinished={(gameId) => {
                  if (settings.lichessUsername) {
                    void fetchLichessGameById(
                      gameId,
                      settings.lichessUsername,
                      accessToken ?? undefined
                    ).then((g) => {
                      if (g) {
                        void saveGames([g]).then(() => reloadFromDb());
                      } else {
                        void syncGamesForUser(settings.lichessUsername, 20, accessToken);
                      }
                    });
                  }
                }}
                onOpenCoachForGame={(g) => void handleImportOrLabGame(g)}
              />
            </PageTransition>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Frosted Glass iPhone Bottom Tab Bar */}
      {!selectedReviewGame && (
        <nav className="fixed bottom-0 inset-x-0 z-30 pb-safe px-3 pb-2 pointer-events-none">
          <div className="pointer-events-auto grid grid-cols-4 max-w-[500px] mx-auto h-16 rounded-2xl bg-[#161D1A]/90 backdrop-blur-xl border border-[#3C4A42]/80 shadow-2xl p-1">
            {(
              [
                ['coach', 'Coach', GraduationCap],
                ['stats', 'Statistiche', BarChart3],
                ['lab', 'Lab', BookOpen],
                ['play', 'Gioca', Swords],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                    active ? 'text-[#003825]' : 'text-[#BBCAC0]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="bottom-tab-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 -z-10 rounded-xl bg-[#5AF0B3]"
                    />
                  )}
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-bold">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Settings & Backup iOS Bottom Sheet */}
      <BottomSheetModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        title="Impostazioni & Backup"
      >
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[#BBCAC0]">Username Lichess</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={settings.lichessUsername}
                onChange={(e) => updateSettings({ lichessUsername: e.target.value })}
                placeholder="Username Lichess"
                className="flex-1 bg-[#09100D] border border-[#3C4A42] rounded-xl px-3 py-2 text-xs text-[#DDE4DF]"
              />
              <button
                type="button"
                onClick={() => {
                  void handleSaveUsername(settings.lichessUsername);
                  setShowSettings(false);
                }}
                className="px-3.5 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs active:scale-95 transition"
              >
                Salva
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[#BBCAC0]">Tema scacchiera</label>
            <SegmentedPillControl
              layoutId="settings-board-theme"
              size="sm"
              value={settings.boardTheme}
              onChange={(val: BoardTheme) => updateSettings({ boardTheme: val })}
              options={[
                { key: 'emerald', label: 'Smeraldo' },
                { key: 'wood', label: 'Legno' },
                { key: 'ocean', label: 'Oceano' },
              ]}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[#BBCAC0]">
              Velocità analisi Stockfish (iPhone)
            </label>
            <SegmentedPillControl
              layoutId="settings-analysis-preset"
              size="sm"
              value={settings.analysisPreset}
              onChange={(val: AnalysisPreset) => updateSettings({ analysisPreset: val })}
              options={[
                { key: 'fast', label: 'Veloce (11)' },
                { key: 'balanced', label: 'Bilanciata (14)' },
                { key: 'deep', label: 'Profonda (16)' },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className="h-10 rounded-xl bg-[#09100D] border border-[#3C4A42] px-3 flex items-center justify-between text-xs font-semibold text-[#DDE4DF] active:scale-[0.99] transition"
          >
            <span>Effetti sonori scacchiera</span>
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#5AF0B3]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#85948B]" />
            )}
          </button>

          <div className="rounded-2xl bg-[#09100D] border border-[#3C4A42]/80 p-3 text-xs text-[#BBCAC0] leading-relaxed">
            <div className="font-display font-bold text-[#5AF0B3] mb-1">
              Come installare su iPhone (PWA)
            </div>
            Apri questa pagina in <strong className="text-white">Safari</strong>, tocca il pulsante{' '}
            <strong className="text-white">Condividi</strong> in basso e scegli{' '}
            <strong className="text-white">&quot;Aggiungi alla schermata Home&quot;</strong>.
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleExportBackup()}
              className="h-10 rounded-xl bg-[#242C28] border border-[#3C4A42] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Download className="w-3.5 h-3.5 text-[#5AF0B3]" />
              Esporta JSON
            </button>
            <label className="h-10 rounded-xl bg-[#242C28] border border-[#3C4A42] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition">
              <Upload className="w-3.5 h-3.5 text-[#5AF0B3]" />
              Importa JSON
              <input
                type="file"
                accept="application/json"
                onChange={(e) => void handleImportBackup(e)}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              void clearAllData().then(() => {
                setGames([]);
                setReviews({});
                setShowSettings(false);
              });
            }}
            className="h-10 rounded-xl bg-[#93000A]/35 border border-[#FB7185]/40 text-[#FFA1AB] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Svuota cache locale
          </button>
        </div>
      </BottomSheetModal>
    </div>
  );
}
export default App;
