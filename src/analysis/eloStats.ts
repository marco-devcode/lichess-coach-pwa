import type { RatingHistoryPoint, RatingHistorySeries, Speed, StoredGame } from '../types/chess';

export type EloPeriod = 'day' | 'week' | 'month' | 'all';

const PERIOD_WINDOW_MS: Record<EloPeriod, number> = {
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  all: Infinity,
};

export interface PeriodSummary {
  gamesCount: number;
  wins: number;
  draws: number;
  losses: number;
  eloDelta: number | null;
  peakElo: number | null;
  chartPoints: RatingHistoryPoint[];
}

export function computePeriodSummary(
  games: StoredGame[],
  historySeries: RatingHistorySeries | undefined,
  speed: Speed | 'all',
  period: EloPeriod,
  nowMs = Date.now()
): PeriodSummary {
  const windowMs = PERIOD_WINDOW_MS[period];
  const cutoff = windowMs === Infinity ? 0 : nowMs - windowMs;

  const filtered = games.filter((g) => {
    if (g.source !== 'lichess') return false;
    if (speed !== 'all' && g.speed !== speed) return false;
    if (g.playedAt < cutoff) return false;
    return true;
  });

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let diffSum = 0;
  let hasDiff = false;
  let peakFromGames: number | null = null;

  for (const g of filtered) {
    if (g.result === 'win') wins++;
    else if (g.result === 'draw') draws++;
    else losses++;

    const userRating = g.userColor === 'w' ? g.whiteRating : g.blackRating;
    const userDiff = g.userColor === 'w' ? g.whiteRatingDiff : g.blackRatingDiff;
    if (userRating !== undefined) {
      peakFromGames = peakFromGames === null ? userRating : Math.max(peakFromGames, userRating);
    }
    if (g.rated && userDiff !== undefined) {
      diffSum += userDiff;
      hasDiff = true;
    }
  }

  // Build chart points from Lichess rating history (filtered to period) or fallback to synced games
  const rawHistory = historySeries?.points ?? [];
  let chartPoints: RatingHistoryPoint[] = [];

  if (rawHistory.length > 0) {
    const inWindow =
      cutoff === 0 ? rawHistory : rawHistory.filter((p) => p.timestamp >= cutoff);
    if (inWindow.length >= 2) {
      chartPoints = inWindow;
    } else if (inWindow.length === 1) {
      // Include previous point so the chart shows a meaningful segment
      const idx = rawHistory.indexOf(inWindow[0]);
      chartPoints = idx > 0 ? [rawHistory[idx - 1], inWindow[0]] : inWindow;
    } else {
      // No rating change in this short window: show last 2 points flat/recent
      chartPoints = rawHistory.slice(-2);
    }
  } else if (speed !== 'all') {
    chartPoints = filtered
      .map((g) => ({
        timestamp: g.playedAt,
        rating: (g.userColor === 'w' ? g.whiteRating : g.blackRating) ?? 0,
      }))
      .filter((p) => p.rating > 0)
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  // Compute ELO delta:
  // - For 'day' and 'week': prefer exact per-game ratingDiff sum when available
  // - For 'month' and 'all': prefer rating-history delta across the period when >= 2 points exist
  let eloDelta: number | null = null;
  if ((period === 'day' || period === 'week') && hasDiff) {
    eloDelta = diffSum;
  } else if (rawHistory.length >= 2) {
    const baseline =
      cutoff === 0
        ? rawHistory[0]
        : ([...rawHistory].reverse().find((p) => p.timestamp <= cutoff) ?? rawHistory[0]);
    const latest = rawHistory[rawHistory.length - 1];
    eloDelta = latest.rating - baseline.rating;
  } else if (hasDiff) {
    eloDelta = diffSum;
  }

  let peakElo = peakFromGames;
  for (const pt of chartPoints) {
    peakElo = peakElo === null ? pt.rating : Math.max(peakElo, pt.rating);
  }

  return {
    gamesCount: filtered.length,
    wins,
    draws,
    losses,
    eloDelta,
    peakElo,
    chartPoints,
  };
}
