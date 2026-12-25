export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence' | 'bot';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface LichessEvalPoint {
  eval?: number;
  mate?: number;
}

export interface StoredGame {
  id: string;
  playedAt: number; // epoch ms
  speed: Speed;
  rated: boolean;
  whiteName: string;
  whiteRating?: number;
  whiteRatingDiff?: number;
  blackName: string;
  blackRating?: number;
  blackRatingDiff?: number;
  userColor: 'w' | 'b';
  result: 'win' | 'loss' | 'draw';
  status: string;
  pgn: string;
  uciMoves?: string[];
  opening?: {
    eco: string;
    name: string;
    ply?: number;
  };
  lichessEvals?: LichessEvalPoint[];
  clock?: {
    initial: number;
    increment: number;
  };
  source: 'lichess' | 'lab';
}

export interface MoveReview {
  ply: number; // 1-indexed half-move
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number; // White perspective
  evalAfterCp: number; // White perspective
  mateBefore?: number; // White perspective (+ = White mates)
  mateAfter?: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  pvSan?: string[];
  winBefore: number; // Moving player's win % before move
  winAfter: number; // Moving player's win % after move
  winDrop: number; // winBefore - winAfter
  accuracy: number; // 0-100
  classification: MoveClassification;
  coachText: string;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface GameReview {
  gameId: string;
  analyzedAt: number;
  depth: number;
  isQuickLichessEval?: boolean;
  whiteAccuracy: number;
  blackAccuracy: number;
  userAccuracy: number;
  whitePerfElo: number;
  blackPerfElo: number;
  counts: {
    white: ClassificationCounts;
    black: ClassificationCounts;
  };
  moves: MoveReview[];
}

export type AnalysisPreset = 'fast' | 'balanced' | 'deep';
export type BoardTheme = 'emerald' | 'wood' | 'ocean';

export interface AppSettings {
  lichessUsername: string;
  autoAnalyzeNew: boolean;
  analysisPreset: AnalysisPreset;
  soundEnabled: boolean;
  boardTheme: BoardTheme;
}

export interface RatingHistoryPoint {
  timestamp: number; // UTC ms
  rating: number;
}

export interface RatingHistorySeries {
  name: string;
  speed: Speed;
  points: RatingHistoryPoint[];
}

export interface LichessUserProfile {
  id: string;
  username: string;
  perfs?: {
    bullet?: { rating: number; games: number };
    blitz?: { rating: number; games: number };
    rapid?: { rating: number; games: number };
    classical?: { rating: number; games: number };
  };
}
