import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Cpu,
  Flag,
  Handshake,
  Info,
  LogIn,
  LogOut,
  Play,
  ShieldCheck,
  Swords,
  Users,
} from 'lucide-react';
import {
  abortBoardGame,
  acceptIncomingChallenge,
  challengeLichessAi,
  challengeLichessUser,
  createBoardSeek,
  declineIncomingChallenge,
  fetchNowPlaying,
  offerOrAcceptDraw,
  resignBoardGame,
  sendBoardMove,
  streamBoardGame,
  streamIncomingEvents,
  type IncomingEvent,
  type NowPlayingGame,
} from '../services/lichessBoardApi';
import { clearStoredAccessToken, startLichessLogin } from '../services/lichessAuth';
import { playGameEndSound, playMoveSound } from '../services/sound';
import type {
  BoardTheme,
  LichessUserProfile,
  RatingHistorySeries,
  Speed,
  StoredGame,
} from '../types/chess';
import { ChessBoardView } from './ChessBoardView';
import { EloOverviewCard } from './EloOverviewCard';
import { SegmentedPillControl } from './MotionUI';

interface PlayTabProps {
  accessToken: string | null;
  username: string;
  profile: LichessUserProfile | null;
  ratingHistory: RatingHistorySeries[];
  games: StoredGame[];
  boardTheme?: BoardTheme;
  onDisconnected: () => void;
  onGameFinished: (gameId: string) => void;
  onOpenCoachForGame: (game: StoredGame) => void;
}

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function mapSpeed(raw?: string): Speed {
  if (
    raw === 'bullet' ||
    raw === 'blitz' ||
    raw === 'rapid' ||
    raw === 'classical' ||
    raw === 'correspondence'
  ) {
    return raw;
  }
  return 'rapid';
}

export function PlayTab({
  accessToken,
  username,
  profile,
  ratingHistory,
  games,
  boardTheme = 'emerald',
  onDisconnected,
  onGameFinished,
  onOpenCoachForGame,
}: PlayTabProps) {
  const [seeking, setSeeking] = useState(false);
  const [seekSeconds, setSeekSeconds] = useState(0);
  const [ratedMode, setRatedMode] = useState<'rated' | 'casual'>('rated');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingEvent['challenge'] | null>(
    null
  );
  const [ongoingGames, setOngoingGames] = useState<NowPlayingGame[]>([]);

  const [friendName, setFriendName] = useState('');
  const [friendMinutes, setFriendMinutes] = useState(5);
  const [aiLevel, setAiLevel] = useState(3);

  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [whiteName, setWhiteName] = useState('Bianco');
  const [blackName, setBlackName] = useState('Nero');
  const [fen, setFen] = useState(() => new Chess().fen());
  const [plyCount, setPlyCount] = useState(0);
  const [lastMove, setLastMove] = useState<[string, string] | undefined>(undefined);
  const [wtime, setWtime] = useState(0);
  const [btime, setBtime] = useState(0);
  const [gameStatus, setGameStatus] = useState<string>('started');
  const [finishedGame, setFinishedGame] = useState<StoredGame | null>(null);

  const seekAbortRef = useRef<AbortController | null>(null);
  const knownGameIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      seekAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!accessToken || activeGameId) return;
    let cancelled = false;
    void fetchNowPlaying(accessToken)
      .then((list) => {
        if (!cancelled) {
          setOngoingGames(list);
          knownGameIdsRef.current = new Set(list.map((g) => g.gameId));
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof Error && err.message === 'UNAUTHORIZED') {
          setErrorMsg('Sessione Lichess scaduta: esci e riaccedi.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, activeGameId]);

  useEffect(() => {
    if (!accessToken) return;
    const ctrl = new AbortController();

    const runLoop = async () => {
      while (!ctrl.signal.aborted) {
        try {
          await streamIncomingEvents(
            accessToken,
            (ev) => {
              if (ev.type === 'gameStart' && ev.game) {
                seekAbortRef.current?.abort();
                setSeeking(false);
                setStatusMsg(null);
                setIncomingChallenge(null);
                setFinishedGame(null);
                setActiveGameId(ev.game.gameId);
                setUserColor(ev.game.color === 'black' ? 'b' : 'w');
              } else if (ev.type === 'gameFinish' && ev.game) {
                playGameEndSound();
                onGameFinished(ev.game.gameId);
              } else if (ev.type === 'challenge' && ev.challenge) {
                setIncomingChallenge(ev.challenge);
              } else if (ev.type === 'challengeCanceled') {
                setIncomingChallenge(null);
              }
            },
            ctrl.signal
          );
        } catch (err) {
          if (ctrl.signal.aborted) break;
          if (err instanceof Error && err.message === 'UNAUTHORIZED') {
            setErrorMsg('Sessione Lichess scaduta: esci e riaccedi.');
            break;
          }
        }
        if (!ctrl.signal.aborted) {
          await new Promise((r) => setTimeout(r, 2500));
        }
      }
    };

    void runLoop();
    return () => ctrl.abort();
  }, [accessToken, onGameFinished]);

  useEffect(() => {
    if (!seeking || !accessToken) return;
    setSeekSeconds(0);
    const secTimer = setInterval(() => {
      setSeekSeconds((s) => s + 1);
    }, 1000);

    const pollTimer = setInterval(() => {
      void fetchNowPlaying(accessToken)
        .then((list) => {
          const fresh = list.find((g) => !knownGameIdsRef.current.has(g.gameId));
          if (fresh) {
            seekAbortRef.current?.abort();
            setSeeking(false);
            setStatusMsg(null);
            setFinishedGame(null);
            setUserColor(fresh.color === 'black' ? 'b' : 'w');
            setActiveGameId(fresh.gameId);
          }
        })
        .catch(() => undefined);
    }, 2500);

    return () => {
      clearInterval(secTimer);
      clearInterval(pollTimer);
    };
  }, [seeking, accessToken]);

  useEffect(() => {
    if (!activeGameId || (gameStatus !== 'started' && gameStatus !== 'created') || plyCount < 2) {
      return;
    }
    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const interval = setInterval(() => {
      if (turn === 'w') {
        setWtime((t) => Math.max(0, t - 250));
      } else {
        setBtime((t) => Math.max(0, t - 250));
      }
    }, 250);
    return () => clearInterval(interval);
  }, [activeGameId, gameStatus, plyCount, fen]);

  useEffect(() => {
    if (!accessToken || !activeGameId) return;
    const ctrl = new AbortController();
    let localColor: 'w' | 'b' = userColor;
    let wN = whiteName;
    let bN = blackName;
    let detectedSpeed: Speed = 'rapid';

    void streamBoardGame(
      accessToken,
      activeGameId,
      (ev) => {
        let movesStr = '';
        let st = 'started';
        let winner: 'white' | 'black' | undefined;

        if (ev.type === 'gameFull' && ev.state) {
          wN = ev.white?.name ?? (ev.white?.aiLevel ? `Stockfish ${ev.white.aiLevel}` : 'Bianco');
          bN = ev.black?.name ?? (ev.black?.aiLevel ? `Stockfish ${ev.black.aiLevel}` : 'Nero');
          detectedSpeed = mapSpeed(ev.speed);
          setWhiteName(wN);
          setBlackName(bN);
          if (username && ev.black?.id?.toLowerCase() === username.toLowerCase()) {
            localColor = 'b';
            setUserColor('b');
          } else {
            localColor = 'w';
            setUserColor('w');
          }
          movesStr = ev.state.moves;
          setWtime(ev.state.wtime);
          setBtime(ev.state.btime);
          st = ev.state.status;
          winner = ev.state.winner;
        } else if (ev.type === 'gameState') {
          movesStr = ev.moves ?? '';
          if (ev.wtime !== undefined) setWtime(ev.wtime);
          if (ev.btime !== undefined) setBtime(ev.btime);
          st = ev.status ?? 'started';
          winner = ev.winner;
        } else {
          return;
        }

        const c = new Chess();
        const uciList = movesStr.trim() ? movesStr.trim().split(/\s+/) : [];
        let last: [string, string] | undefined;
        let lastSan: string | undefined;
        for (const uci of uciList) {
          try {
            const m = c.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci.length > 4 ? uci[4] : undefined,
            });
            if (m) {
              last = [m.from, m.to];
              lastSan = m.san;
            }
          } catch {
            break;
          }
        }
        if (lastSan && ev.type === 'gameState') {
          playMoveSound(lastSan);
        }
        setFen(c.fen());
        setPlyCount(uciList.length);
        setLastMove(last);
        setGameStatus(st);

        if (st !== 'started' && st !== 'created') {
          let result: 'win' | 'loss' | 'draw' = 'draw';
          if (winner === 'white') result = localColor === 'w' ? 'win' : 'loss';
          else if (winner === 'black') result = localColor === 'b' ? 'win' : 'loss';

          setFinishedGame({
            id: activeGameId,
            playedAt: Date.now(),
            speed: detectedSpeed,
            rated: false,
            whiteName: wN,
            blackName: bN,
            userColor: localColor,
            result,
            status: st,
            pgn: c.pgn(),
            uciMoves: uciList,
            source: 'lichess',
          });
        }
      },
      ctrl.signal
    ).catch((err) => {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg(err instanceof Error ? err.message : 'Connessione partita interrotta');
    });

    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, activeGameId]);

  const startSeek = async (timeMinutes: number, incrementSeconds: number, days?: number) => {
    if (!accessToken) return;
    seekAbortRef.current?.abort();
    setErrorMsg(null);
    const isRated = ratedMode === 'rated';

    try {
      const current = await fetchNowPlaying(accessToken);
      knownGameIdsRef.current = new Set(current.map((g) => g.gameId));
    } catch {
      // continue
    }

    setSeeking(true);
    setStatusMsg(
      days
        ? `Cerco partita Corrispondenza (${days}g)...`
        : `Cerco avversario ${timeMinutes}+${incrementSeconds} (${isRated ? 'Classificata' : 'Amichevole'})...`
    );

    const ctrl = new AbortController();
    seekAbortRef.current = ctrl;

    try {
      await createBoardSeek(
        accessToken,
        { timeMinutes, incrementSeconds, rated: isRated, days },
        ctrl.signal
      );
      if (!ctrl.signal.aborted) {
        const after = await fetchNowPlaying(accessToken).catch(() => []);
        const fresh = after.find((g) => !knownGameIdsRef.current.has(g.gameId));
        if (fresh) {
          setFinishedGame(null);
          setUserColor(fresh.color === 'black' ? 'b' : 'w');
          setActiveGameId(fresh.gameId);
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          setErrorMsg('Sessione Lichess scaduta: esci e riaccedi.');
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Errore ricerca partita');
        }
      }
    } finally {
      if (seekAbortRef.current === ctrl) {
        seekAbortRef.current = null;
        setSeeking(false);
        setStatusMsg(null);
      }
    }
  };

  const handleCancelSeek = () => {
    seekAbortRef.current?.abort();
    seekAbortRef.current = null;
    setSeeking(false);
    setStatusMsg(null);
  };

  const handleUserMove = (from: string, to: string, promotion?: string) => {
    if (!accessToken || !activeGameId || gameStatus !== 'started') return;
    const uci = `${from}${to}${promotion ?? ''}`;
    void sendBoardMove(accessToken, activeGameId, uci).catch((err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Mossa non valida');
    });
  };

  if (!accessToken) {
    return (
      <div className="px-4 pt-3 pb-28 flex flex-col gap-3 max-w-[500px] mx-auto w-full">
        <EloOverviewCard profile={profile} ratingHistory={ratingHistory} games={games} />

        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 font-display text-base font-bold text-[#DDE4DF]">
            <Swords className="w-5 h-5 text-[#5AF0B3]" />
            Gioca sui server ufficiali Lichess
          </div>
          <p className="text-xs text-[#BBCAC0] leading-relaxed">
            Accedi con il tuo account Lichess (OAuth2 sicuro) per giocare partite{' '}
            <strong className="text-white">Rapid, Classical, Corrispondenza</strong>, sfidare amici
            (anche Blitz) o l&apos;AI di Lichess direttamente da qui. Appena finisci, puoi aprire il{' '}
            <strong className="text-[#5AF0B3]">Chess Coach</strong> con un tocco.
          </p>
          <button
            type="button"
            onClick={() => void startLichessLogin()}
            className="h-11 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition"
          >
            <LogIn className="w-4 h-4" />
            Accedi con Lichess
          </button>
        </div>

        <div className="rounded-2xl bg-[#161D1A] border border-[#3C4A42]/70 p-3.5 flex gap-2.5 text-xs text-[#BBCAC0]">
          <Info className="w-4 h-4 text-[#2DD4BF] shrink-0 mt-0.5" />
          <div>
            Per regolamento Lichess (Board API), le partite pubbliche{' '}
            <strong className="text-white">Bullet e Blitz</strong> si giocano su lichess.org, ma
            vengono comunque importate e analizzate automaticamente nel nostro Chess Coach!
          </div>
        </div>
      </div>
    );
  }

  if (activeGameId) {
    const isEnded = gameStatus !== 'started' && gameStatus !== 'created';
    const chessTurn = fen.split(' ')[1] as 'w' | 'b';
    const isMyTurn = chessTurn === userColor && !isEnded;

    return (
      <div className="px-4 pt-2.5 pb-28 flex flex-col gap-2.5 max-w-[500px] mx-auto w-full">
        <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#1C503A]/40 border border-[#5AF0B3]/35 text-[11px] text-[#C6FDDF]">
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5AF0B3]" />
            Fair Play attivo: motore e guida disabilitati
          </span>
          <span className="font-bold">{isMyTurn ? 'Tocca a te' : isEnded ? 'Finita' : 'Turno avv.'}</span>
        </div>

        {/* Opponent clock */}
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="font-display font-bold text-[#DDE4DF]">
            {userColor === 'w' ? blackName : whiteName}
          </span>
          <span
            className={`font-mono-chess px-3 py-1 rounded-xl border font-bold transition ${
              !isMyTurn && !isEnded
                ? 'bg-[#242C28] border-[#5AF0B3] text-[#5AF0B3]'
                : 'bg-[#161D1A] border-[#3C4A42] text-[#BBCAC0]'
            }`}
          >
            {formatMs(userColor === 'w' ? btime : wtime)}
          </span>
        </div>

        <ChessBoardView
          fen={fen}
          orientation={userColor === 'w' ? 'white' : 'black'}
          interactive={isMyTurn}
          movableColor={userColor === 'w' ? 'white' : 'black'}
          lastMove={lastMove}
          boardTheme={boardTheme}
          onUserMove={handleUserMove}
        />

        {/* User clock */}
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="font-display font-bold text-[#5AF0B3]">
            {userColor === 'w' ? whiteName : blackName} (Tu)
          </span>
          <span
            className={`font-mono-chess px-3 py-1 rounded-xl border font-bold transition ${
              isMyTurn
                ? 'bg-[#1C503A] border-[#5AF0B3] text-white'
                : 'bg-[#161D1A] border-[#3C4A42] text-[#DDE4DF]'
            }`}
          >
            {formatMs(userColor === 'w' ? wtime : btime)}
          </span>
        </div>

        {errorMsg && <p className="text-xs text-[#FB7185] px-1">{errorMsg}</p>}

        {isEnded && finishedGame ? (
          <div className="rounded-2xl bg-[#1A211E] border border-[#5AF0B3]/40 p-3.5 flex flex-col gap-2">
            <div className="font-display text-sm font-bold text-white">
              Partita conclusa ({gameStatus})
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenCoachForGame(finishedGame)}
                className="h-11 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs active:scale-95 transition"
              >
                Analizza con il Coach
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveGameId(null);
                  setFinishedGame(null);
                }}
                className="h-11 rounded-xl bg-[#242C28] border border-[#3C4A42] text-xs font-semibold"
              >
                Nuova partita
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void abortBoardGame(accessToken, activeGameId)}
              className="h-10 rounded-xl bg-[#1A211E] border border-[#3C4A42] text-xs font-semibold text-[#BBCAC0] active:scale-95 transition"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={() => void offerOrAcceptDraw(accessToken, activeGameId)}
              className="h-10 rounded-xl bg-[#1A211E] border border-[#3C4A42] text-xs font-semibold text-[#DDE4DF] flex items-center justify-center gap-1 active:scale-95 transition"
            >
              <Handshake className="w-3.5 h-3.5" />
              Patta
            </button>
            <button
              type="button"
              onClick={() => void resignBoardGame(accessToken, activeGameId)}
              className="h-10 rounded-xl bg-[#93000A]/40 border border-[#FB7185]/40 text-xs font-semibold text-[#FFA1AB] flex items-center justify-center gap-1 active:scale-95 transition"
            >
              <Flag className="w-3.5 h-3.5" />
              Abbandona
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="px-4 pt-3 pb-28 flex flex-col gap-3 max-w-[500px] mx-auto w-full">
      <EloOverviewCard profile={profile} ratingHistory={ratingHistory} games={games} />

      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3 flex items-center justify-between">
        <div>
          <div className="text-xs text-[#85948B]">Connesso a Lichess come</div>
          <div className="font-display text-sm font-bold text-[#5AF0B3]">
            {username || 'Account collegato'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            handleCancelSeek();
            clearStoredAccessToken();
            onDisconnected();
          }}
          className="px-3 py-1.5 rounded-xl bg-[#242C28] border border-[#3C4A42] text-xs text-[#BBCAC0] flex items-center gap-1 active:scale-95 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          Esci
        </button>
      </div>

      {/* Ongoing Games Banner */}
      {ongoingGames.length > 0 && (
        <div className="rounded-2xl bg-[#1C503A]/40 border border-[#5AF0B3]/50 p-3 flex flex-col gap-2">
          <div className="text-xs font-bold text-[#C6FDDF]">
            Hai {ongoingGames.length} partita in corso su Lichess
          </div>
          {ongoingGames.map((g) => (
            <div key={g.gameId} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#DDE4DF] truncate">
                vs {g.opponent?.username ?? 'Avversario'} ({g.speed})
              </span>
              <button
                type="button"
                onClick={() => {
                  setUserColor(g.color === 'black' ? 'b' : 'w');
                  setActiveGameId(g.gameId);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs flex items-center gap-1 shrink-0 active:scale-95 transition"
              >
                <Play className="w-3 h-3 fill-current" />
                Riprendi
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Incoming Challenge Banner */}
      {incomingChallenge && (
        <div className="rounded-2xl bg-[#1C503A]/40 border border-[#2DD4BF]/50 p-3 flex items-center justify-between gap-2">
          <div className="text-xs">
            <div className="font-bold text-[#C6FDDF]">
              Sfida da {incomingChallenge.challenger?.name ?? 'Utente'}
            </div>
            <div className="text-[#BBCAC0]">
              {incomingChallenge.speed ?? ''} {incomingChallenge.timeControl?.show ?? ''}
            </div>
          </div>
          <div className="flex gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                void acceptIncomingChallenge(accessToken, incomingChallenge.id).catch((e) =>
                  setErrorMsg(e instanceof Error ? e.message : 'Errore')
                );
              }}
              className="px-3 py-1.5 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs active:scale-95"
            >
              Accetta
            </button>
            <button
              type="button"
              onClick={() => {
                void declineIncomingChallenge(accessToken, incomingChallenge.id);
                setIncomingChallenge(null);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#242C28] text-[#BBCAC0] text-xs"
            >
              Rifiuta
            </button>
          </div>
        </div>
      )}

      {seeking && (
        <div className="rounded-2xl bg-[#1C503A]/40 border border-[#5AF0B3]/40 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#C6FDDF] truncate">{statusMsg}</div>
              <div className="font-mono-chess text-[11px] text-[#5AF0B3]">
                Attesa: {formatSec(seekSeconds)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelSeek}
              className="px-3 py-1.5 rounded-lg bg-[#93000A]/50 border border-[#FB7185]/40 text-xs font-bold text-[#FFDAD6] shrink-0 active:scale-95"
            >
              Annulla
            </button>
          </div>
          {seekSeconds >= 20 && (
            <p className="text-[11px] text-[#BBCAC0] leading-relaxed border-t border-[#5AF0B3]/20 pt-2">
              La Board API pubblica la richiesta nella Lobby di Lichess (più lenta del Quick
              Pairing del sito). Se non trovi subito avversari, prova <strong>Rapid 10+0</strong>{' '}
              oppure sfida un amico o Stockfish qui sotto.
            </p>
          )}
        </div>
      )}

      {errorMsg && <p className="text-xs text-[#FB7185] px-1">{errorMsg}</p>}

      {/* Quick Start Grid */}
      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-display text-xs font-bold text-[#DDE4DF]">
            Partita pubblica Lichess
          </div>
          <div className="w-40">
            <SegmentedPillControl
              layoutId="play-rated-mode"
              size="sm"
              value={ratedMode}
              onChange={setRatedMode}
              options={[
                { key: 'rated', label: 'Classificata' },
                { key: 'casual', label: 'Amichevole' },
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: 'Rapid 10+0', m: 10, inc: 0 },
            { label: 'Rapid 10+5', m: 10, inc: 5 },
            { label: 'Rapid 15+10', m: 15, inc: 10 },
            { label: 'Classical 30+0', m: 30, inc: 0 },
          ].map((tc) => (
            <button
              key={tc.label}
              type="button"
              disabled={seeking}
              onClick={() => void startSeek(tc.m, tc.inc)}
              className="font-mono-chess h-12 rounded-xl bg-[#09100D] border border-[#3C4A42] text-xs font-bold text-[#DDE4DF] active:scale-95 disabled:opacity-40 transition"
            >
              {tc.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={seeking}
          onClick={() => void startSeek(0, 0, 2)}
          className="w-full h-10 rounded-xl bg-[#09100D] border border-[#3C4A42] text-xs font-semibold text-[#BBCAC0] active:scale-95 transition"
        >
          Corrispondenza (2 giorni / mossa)
        </button>
      </div>

      {/* Challenge Friend */}
      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5 flex flex-col gap-2">
        <div className="flex items-center gap-1.5 font-display text-xs font-bold text-[#DDE4DF]">
          <Users className="w-4 h-4 text-[#2DD4BF]" />
          Sfida un amico (anche Blitz)
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            placeholder="Username amico"
            className="flex-1 bg-[#09100D] border border-[#3C4A42] rounded-xl px-3 py-2 text-xs text-[#DDE4DF]"
          />
          <select
            value={friendMinutes}
            onChange={(e) => setFriendMinutes(Number(e.target.value))}
            className="font-mono-chess bg-[#09100D] border border-[#3C4A42] rounded-xl px-2 py-2 text-xs text-[#DDE4DF]"
          >
            <option value={3}>3+0</option>
            <option value={5}>5+0</option>
            <option value={10}>10+0</option>
          </select>
          <button
            type="button"
            disabled={!friendName.trim()}
            onClick={() => {
              setErrorMsg(null);
              void challengeLichessUser(accessToken, friendName, {
                clockLimit: friendMinutes * 60,
                clockIncrement: 0,
              }).catch((err) =>
                setErrorMsg(err instanceof Error ? err.message : 'Sfida fallita')
              );
            }}
            className="px-3 rounded-xl bg-[#2DD4BF] text-[#003825] font-bold text-xs disabled:opacity-40 active:scale-95 transition"
          >
            Sfida
          </button>
        </div>
      </div>

      {/* Challenge Lichess AI */}
      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-xs font-bold text-[#DDE4DF]">
          <Cpu className="w-4 h-4 text-[#5AF0B3]" />
          Stockfish Lichess
        </div>
        <div className="flex items-center gap-2">
          <select
            value={aiLevel}
            onChange={(e) => setAiLevel(Number(e.target.value))}
            className="bg-[#09100D] border border-[#3C4A42] rounded-xl px-2 py-1.5 text-xs text-[#DDE4DF]"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
              <option key={lvl} value={lvl}>
                Livello {lvl}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              void challengeLichessAi(accessToken, {
                level: aiLevel,
                clockLimit: 600,
                clockIncrement: 0,
              })
                .then((res) => {
                  if (res?.id) {
                    setFinishedGame(null);
                    setActiveGameId(res.id);
                  }
                })
                .catch((err) =>
                  setErrorMsg(err instanceof Error ? err.message : 'Errore sfida AI')
                );
            }}
            className="px-3 py-1.5 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs active:scale-95 transition"
          >
            Gioca
          </button>
        </div>
      </div>
    </div>
  );
}
