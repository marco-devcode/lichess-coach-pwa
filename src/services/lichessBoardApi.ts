// Lichess Board API client for live Rapid/Classical/Correspondence, direct challenges & AI

export interface IncomingEvent {
  type: 'gameStart' | 'gameFinish' | 'challenge' | 'challengeCanceled' | 'challengeDeclined';
  game?: {
    gameId: string;
    fullId?: string;
    color: 'white' | 'black';
    opponent?: { username?: string; rating?: number };
    speed?: string;
  };
  challenge?: {
    id: string;
    challenger?: { name?: string; rating?: number };
    speed?: string;
    rated?: boolean;
    timeControl?: { show?: string };
  };
}

export interface BoardGameStateEvent {
  type: 'gameFull' | 'gameState' | 'chatLine' | 'opponentGone';
  id?: string;
  white?: { id?: string; name?: string; rating?: number; aiLevel?: number };
  black?: { id?: string; name?: string; rating?: number; aiLevel?: number };
  speed?: string;
  initialFen?: string;
  state?: {
    moves: string;
    wtime: number;
    btime: number;
    winc: number;
    binc: number;
    status: string;
    winner?: 'white' | 'black';
  };
  moves?: string;
  wtime?: number;
  btime?: number;
  status?: string;
  winner?: 'white' | 'black';
}

async function readNdjsonStream<T>(
  url: string,
  token: string,
  onItem: (item: T) => void,
  signal: AbortSignal
): Promise<void> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/x-ndjson',
    },
    signal,
  });

  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok || !res.body) {
    throw new Error(`Stream Lichess interrotto (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        onItem(JSON.parse(trimmed) as T);
      } catch {
        // Ignore non-JSON keepalive
      }
    }
  }
}

export function streamIncomingEvents(
  token: string,
  onEvent: (ev: IncomingEvent) => void,
  signal: AbortSignal
): Promise<void> {
  return readNdjsonStream('https://lichess.org/api/stream/event', token, onEvent, signal);
}

export function streamBoardGame(
  token: string,
  gameId: string,
  onEvent: (ev: BoardGameStateEvent) => void,
  signal: AbortSignal
): Promise<void> {
  return readNdjsonStream(
    `https://lichess.org/api/board/game/stream/${encodeURIComponent(gameId)}`,
    token,
    onEvent,
    signal
  );
}

export interface NowPlayingGame {
  gameId: string;
  fullId: string;
  color: 'white' | 'black';
  speed: string;
  fen: string;
  lastMove?: string;
  isMyTurn: boolean;
  opponent?: {
    id?: string;
    username?: string;
    rating?: number;
  };
}

export async function fetchNowPlaying(token: string): Promise<NowPlayingGame[]> {
  const res = await fetch('https://lichess.org/api/account/playing', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(`Errore lettura partite in corso (${res.status})`);
  }
  const data = (await res.json()) as { nowPlaying?: NowPlayingGame[] };
  return Array.isArray(data.nowPlaying) ? data.nowPlaying : [];
}

export async function createBoardSeek(
  token: string,
  opts: {
    timeMinutes: number;
    incrementSeconds: number;
    rated?: boolean;
    color?: 'random' | 'white' | 'black';
    days?: number;
  },
  signal: AbortSignal
): Promise<void> {
  const body = new URLSearchParams({
    rated: String(opts.rated ?? true),
    variant: 'standard',
  });
  if (opts.color === 'white' || opts.color === 'black') {
    body.set('color', opts.color);
  }
  if (opts.days) {
    body.set('days', String(opts.days));
  } else {
    body.set('time', String(opts.timeMinutes));
    body.set('increment', String(opts.incrementSeconds));
  }

  // Lichess keeps the seek active ONLY while the HTTP response body stream stays open & read
  const res = await fetch('https://lichess.org/api/board/seek', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
    signal,
  });

  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Impossibile creare la ricerca (${res.status})`);
  }

  if (!res.body) return;
  const reader = res.body.getReader();
  const onAbort = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    while (!signal.aborted) {
      const { done } = await reader.read();
      if (done) break;
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
    void reader.cancel().catch(() => undefined);
  }
}

export async function challengeLichessAi(
  token: string,
  opts: { level: number; clockLimit: number; clockIncrement: number; color?: 'random' | 'white' | 'black' }
): Promise<{ id: string }> {
  const body = new URLSearchParams({
    level: String(opts.level),
    'clock.limit': String(opts.clockLimit),
    'clock.increment': String(opts.clockIncrement),
    color: opts.color ?? 'random',
  });

  const res = await fetch('https://lichess.org/api/challenge/ai', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Impossibile sfidare Stockfish (${res.status})`);
  }
  return (await res.json()) as { id: string };
}

export async function challengeLichessUser(
  token: string,
  username: string,
  opts: { clockLimit: number; clockIncrement: number; rated?: boolean; color?: 'random' | 'white' | 'black' }
): Promise<{ id: string }> {
  const body = new URLSearchParams({
    rated: String(opts.rated ?? false),
    'clock.limit': String(opts.clockLimit),
    'clock.increment': String(opts.clockIncrement),
    color: opts.color ?? 'random',
  });

  const res = await fetch(`https://lichess.org/api/challenge/${encodeURIComponent(username.trim())}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Sfida non riuscita (${res.status})`);
  }
  return (await res.json()) as { id: string };
}

export async function sendBoardMove(token: string, gameId: string, uci: string): Promise<void> {
  const res = await fetch(
    `https://lichess.org/api/board/game/${encodeURIComponent(gameId)}/move/${encodeURIComponent(uci)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Mossa rifiutata (${res.status})`);
  }
}

export async function resignBoardGame(token: string, gameId: string): Promise<void> {
  await fetch(`https://lichess.org/api/board/game/${encodeURIComponent(gameId)}/resign`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function abortBoardGame(token: string, gameId: string): Promise<void> {
  await fetch(`https://lichess.org/api/board/game/${encodeURIComponent(gameId)}/abort`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function offerOrAcceptDraw(token: string, gameId: string): Promise<void> {
  await fetch(`https://lichess.org/api/board/game/${encodeURIComponent(gameId)}/draw/yes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function acceptIncomingChallenge(token: string, challengeId: string): Promise<void> {
  const res = await fetch(
    `https://lichess.org/api/challenge/${encodeURIComponent(challengeId)}/accept`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) throw new Error(`Impossibile accettare sfida (${res.status})`);
}

export async function declineIncomingChallenge(token: string, challengeId: string): Promise<void> {
  await fetch(`https://lichess.org/api/challenge/${encodeURIComponent(challengeId)}/decline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}
