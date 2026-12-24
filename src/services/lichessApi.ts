import type {
  LichessEvalPoint,
  LichessUserProfile,
  RatingHistorySeries,
  Speed,
  StoredGame,
} from '../types/chess';

interface LichessApiGame {
  id: string;
  rated: boolean;
  speed: string;
  status: string;
  createdAt: number;
  lastMoveAt?: number;
  players: {
    white: {
      user?: { name: string; id: string };
      rating?: number;
      ratingDiff?: number;
      aiLevel?: number;
    };
    black: {
      user?: { name: string; id: string };
      rating?: number;
      ratingDiff?: number;
      aiLevel?: number;
    };
  };
  winner?: 'white' | 'black';
  moves?: string;
  pgn?: string;
  opening?: { eco: string; name: string; ply?: number };
  analysis?: Array<{ eval?: number; mate?: number }>;
  clock?: { initial: number; increment: number };
}

function mapSpeed(raw: string): Speed {
  switch (raw) {
    case 'ultraBullet':
    case 'bullet':
      return 'bullet';
    case 'blitz':
      return 'blitz';
    case 'rapid':
      return 'rapid';
    case 'classical':
      return 'classical';
    case 'correspondence':
      return 'correspondence';
    default:
      return 'rapid';
  }
}

export async function fetchLichessUser(username: string): Promise<LichessUserProfile> {
  const clean = username.trim();
  const res = await fetch(`https://lichess.org/api/user/${encodeURIComponent(clean)}`);
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(`Utente "${clean}" non trovato su Lichess.`);
    }
    throw new Error(`Errore Lichess (${res.status}).`);
  }
  return (await res.json()) as LichessUserProfile;
}

export async function fetchLichessGames(
  username: string,
  opts: { max?: number; since?: number; until?: number; token?: string } = {}
): Promise<StoredGame[]> {
  const clean = username.trim();
  const params = new URLSearchParams({
    max: String(opts.max ?? 60),
    evals: 'true',
    opening: 'true',
    pgnInJson: 'true',
    clocks: 'true',
  });
  if (opts.since) {
    params.set('since', String(opts.since));
  }
  if (opts.until) {
    params.set('until', String(opts.until));
  }

  const headers: Record<string, string> = {
    Accept: 'application/x-ndjson',
  };
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }

  const res = await fetch(
    `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?${params.toString()}`,
    { headers }
  );

  if (!res.ok) {
    if (res.status === 404) throw new Error(`Utente "${clean}" non trovato.`);
    throw new Error(`Impossibile scaricare le partite (${res.status}).`);
  }

  const text = await res.text();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const lowerUser = clean.toLowerCase();
  const games: StoredGame[] = [];

  for (const line of lines) {
    try {
      const g = JSON.parse(line) as LichessApiGame;
      const whiteName =
        g.players.white.user?.name ??
        (g.players.white.aiLevel ? `Stockfish Liv. ${g.players.white.aiLevel}` : 'Anonimo');
      const blackName =
        g.players.black.user?.name ??
        (g.players.black.aiLevel ? `Stockfish Liv. ${g.players.black.aiLevel}` : 'Anonimo');

      const whiteId = g.players.white.user?.id?.toLowerCase() ?? whiteName.toLowerCase();
      const userColor: 'w' | 'b' = whiteId === lowerUser ? 'w' : 'b';

      let result: 'win' | 'loss' | 'draw' = 'draw';
      if (g.winner === 'white') result = userColor === 'w' ? 'win' : 'loss';
      else if (g.winner === 'black') result = userColor === 'b' ? 'win' : 'loss';

      const lichessEvals: LichessEvalPoint[] | undefined = Array.isArray(g.analysis)
        ? g.analysis.map((a) => ({ eval: a.eval, mate: a.mate }))
        : undefined;

      games.push({
        id: g.id,
        playedAt: g.createdAt,
        speed: mapSpeed(g.speed),
        rated: g.rated,
        whiteName,
        whiteRating: g.players.white.rating,
        whiteRatingDiff: g.players.white.ratingDiff,
        blackName,
        blackRating: g.players.black.rating,
        blackRatingDiff: g.players.black.ratingDiff,
        userColor,
        result,
        status: g.status,
        pgn: g.pgn ?? '',
        opening: g.opening,
        lichessEvals,
        clock: g.clock,
        source: 'lichess',
      });
    } catch {
      // Skip malformed NDJSON lines
    }
  }

  return games;
}

export async function fetchLichessGameById(
  gameId: string,
  username: string,
  token?: string
): Promise<StoredGame | null> {
  const params = new URLSearchParams({
    evals: 'true',
    opening: 'true',
    pgnInJson: 'true',
    clocks: 'true',
  });
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(
    `https://lichess.org/game/export/${encodeURIComponent(gameId)}?${params.toString()}`,
    { headers }
  );
  if (!res.ok) return null;

  const g = (await res.json()) as LichessApiGame;
  const lowerUser = username.trim().toLowerCase();
  const whiteName =
    g.players.white.user?.name ??
    (g.players.white.aiLevel ? `Stockfish Liv. ${g.players.white.aiLevel}` : 'Anonimo');
  const blackName =
    g.players.black.user?.name ??
    (g.players.black.aiLevel ? `Stockfish Liv. ${g.players.black.aiLevel}` : 'Anonimo');
  const whiteId = g.players.white.user?.id?.toLowerCase() ?? whiteName.toLowerCase();
  const userColor: 'w' | 'b' = whiteId === lowerUser ? 'w' : 'b';
  let result: 'win' | 'loss' | 'draw' = 'draw';
  if (g.winner === 'white') result = userColor === 'w' ? 'win' : 'loss';
  else if (g.winner === 'black') result = userColor === 'b' ? 'win' : 'loss';

  return {
    id: g.id,
    playedAt: g.createdAt,
    speed: mapSpeed(g.speed),
    rated: g.rated,
    whiteName,
    whiteRating: g.players.white.rating,
    whiteRatingDiff: g.players.white.ratingDiff,
    blackName,
    blackRating: g.players.black.rating,
    blackRatingDiff: g.players.black.ratingDiff,
    userColor,
    result,
    status: g.status,
    pgn: g.pgn ?? '',
    opening: g.opening,
    lichessEvals: Array.isArray(g.analysis)
      ? g.analysis.map((a) => ({ eval: a.eval, mate: a.mate }))
      : undefined,
    clock: g.clock,
    source: 'lichess',
  };
}

function mapHistorySpeed(name: string): Speed | null {
  switch (name.toLowerCase()) {
    case 'bullet':
      return 'bullet';
    case 'blitz':
      return 'blitz';
    case 'rapid':
      return 'rapid';
    case 'classical':
      return 'classical';
    case 'correspondence':
      return 'correspondence';
    default:
      return null;
  }
}

export async function fetchLichessRatingHistory(
  username: string
): Promise<RatingHistorySeries[]> {
  const clean = username.trim();
  if (!clean) return [];
  const res = await fetch(
    `https://lichess.org/api/user/${encodeURIComponent(clean)}/rating-history`
  );
  if (!res.ok) return [];
  const raw = (await res.json()) as Array<{
    name: string;
    points: Array<[number, number, number, number]>;
  }>;
  if (!Array.isArray(raw)) return [];

  const result: RatingHistorySeries[] = [];
  for (const item of raw) {
    const speed = mapHistorySpeed(item.name);
    if (!speed || !Array.isArray(item.points) || item.points.length === 0) continue;
    result.push({
      name: item.name,
      speed,
      points: item.points.map(([year, month0, day, rating]) => ({
        timestamp: Date.UTC(year, month0, day),
        rating,
      })),
    });
  }
  return result;
}
