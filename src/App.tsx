import { useCallback, useEffect, useRef, useState } from 'react';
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
  X,
} from 'lucide-react';
import { computeQuickReviewFromLichessEvals } from './analysis/gameReview';
import { CoachTab } from './components/CoachTab';
import { GameReviewScreen } from './components/GameReviewScreen';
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

  // Track game the user explicitly clicked "Revisiona" on so we open it automatically when done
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

  // Subscribe to Stockfish analysis queue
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

  // Init DB, OAuth callback, and auto-sync on mount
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
    <div className="min-h-[100dvh] bg-[#0e1116] text-slate-100 flex flex-col pt-safe">
      {/* Top App Header */}
      {!selectedReviewGame && (
        <header className="sticky top-0 z-20 bg-[#0e1116]/90 backdrop-blur-md border-b border-[#2c3545] px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/icon-192.png" alt="Logo" className="w-7 h-7 rounded-lg" />
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-white leading-none">
                Lichess Coach
              </h1>
              <span className="text-[10px] text-emerald-400 font-medium">
                Analisi, Statistiche &amp; Aperture
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-9 h-9 rounded-xl bg-[#161b22] border border-[#2c3545] flex items-center justify-center text-slate-300 active:scale-95"
            aria-label="Impostazioni"
          >
            <Settings className="w-4 h-4" />
          </button>
        </header>
      )}

      {/* Priority analyzing overlay when user clicked "Revisiona" */}
      {pendingOpenId && queueState.running && queueState.currentGameId === pendingOpenId && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[360px] rounded-3xl bg-[#161b22] border border-cyan-500/40 p-5 flex flex-col gap-3 text-center">
            <div className="text-sm font-bold text-white">Analisi Stockfish in corso...</div>
            <div className="text-xs text-cyan-300">
              Posizione {queueState.moveDone} / {queueState.moveTotal}
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#0e1116] overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{
                  width: `${Math.round(
                    (queueState.moveDone / Math.max(1, queueState.moveTotal)) * 100
                  )}%`,
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                pendingOpenGameRef.current = null;
                setPendingOpenId(null);
                analysisQueue.cancelAll();
              }}
              className="mt-1 h-10 rounded-xl bg-[#1f2631] border border-[#2c3545] text-xs font-semibold text-slate-300"
            >
              Annulla
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {selectedReviewGame && selectedReview ? (
          <GameReviewScreen
            game={selectedReviewGame}
            review={selectedReview}
            onBack={() => setSelectedReviewGame(null)}
            onReanalyzeFull={(g) => {
              pendingOpenGameRef.current = g;
              setPendingOpenId(g.id);
              analysisQueue.enqueueGames([g], settings.analysisPreset, true);
            }}
            isAnalyzingThis={queueState.currentGameId === selectedReviewGame.id}
          />
        ) : activeTab === 'coach' ? (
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
        ) : activeTab === 'stats' ? (
          <StatsTab
            games={games}
            reviews={reviews}
            profile={profile}
            ratingHistory={ratingHistory}
            onAnalyzeMissing={(list) => analysisQueue.enqueueGames(list, settings.analysisPreset)}
            isQueueRunning={queueState.running}
          />
        ) : activeTab === 'lab' ? (
          <OpeningLabTab onSaveLabGameToCoach={(g) => void handleImportOrLabGame(g)} />
        ) : (
          <PlayTab
            accessToken={accessToken}
            username={settings.lichessUsername}
            profile={profile}
            ratingHistory={ratingHistory}
            games={games}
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
        )}
      </main>

      {/* Fixed Bottom iPhone Tab Bar */}
      {!selectedReviewGame && (
        <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#161b22]/95 backdrop-blur-lg border-t border-[#2c3545] pb-safe">
          <div className="grid grid-cols-4 max-w-[540px] mx-auto h-16">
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
                  className={`flex flex-col items-center justify-center gap-1 transition ${
                    active ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Settings & iPhone PWA Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-[460px] rounded-3xl bg-[#161b22] border border-[#2c3545] p-4 flex flex-col gap-3.5 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Impostazioni &amp; Backup</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="w-8 h-8 rounded-full bg-[#1f2631] flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-300">Username Lichess</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={settings.lichessUsername}
                  onChange={(e) => updateSettings({ lichessUsername: e.target.value })}
                  placeholder="Username Lichess"
                  className="flex-1 bg-[#0e1116] border border-[#2c3545] rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleSaveUsername(settings.lichessUsername);
                    setShowSettings(false);
                  }}
                  className="px-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
                >
                  Salva
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Velocità analisi Stockfish (iPhone)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['fast', 'Veloce (11)'],
                    ['balanced', 'Bilanciata (14)'],
                    ['deep', 'Profonda (16)'],
                  ] as Array<[AnalysisPreset, string]>
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateSettings({ analysisPreset: preset })}
                    className={`py-2 rounded-xl text-[11px] font-semibold border ${
                      settings.analysisPreset === preset
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-[#0e1116] border-[#2c3545] text-slate-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
              className="h-10 rounded-xl bg-[#0e1116] border border-[#2c3545] px-3 flex items-center justify-between text-xs font-semibold text-slate-200"
            >
              <span>Effetti sonori scacchiera</span>
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
            </button>

            <div className="rounded-2xl bg-[#0e1116] border border-[#2c3545] p-3 text-xs text-slate-300 leading-relaxed">
              <div className="font-bold text-emerald-400 mb-1">
                Come installare su iPhone (PWA)
              </div>
              Apri questa pagina in <strong>Safari</strong>, tocca il pulsante{' '}
              <strong>Condividi</strong> in basso e scegli{' '}
              <strong>&quot;Aggiungi alla schermata Home&quot;</strong>. Avrai l&apos;app a schermo
              intero come un&apos;app nativa.
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleExportBackup()}
                className="h-10 rounded-xl bg-[#1f2631] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Esporta JSON
              </button>
              <label className="h-10 rounded-xl bg-[#1f2631] border border-[#2c3545] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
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
              className="h-10 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Svuota cache locale
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
