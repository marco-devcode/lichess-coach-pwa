import { analyzeGameWithStockfish } from '../analysis/gameReview';
import { saveReview } from '../storage/db';
import type { AnalysisPreset, GameReview, StoredGame } from '../types/chess';
import { acquireWakeLock, releaseWakeLock } from './wakeLock';

export interface QueueState {
  running: boolean;
  currentGameId: string | null;
  currentLabel: string;
  moveDone: number;
  moveTotal: number;
  pendingCount: number;
  completedInBatch: number;
  totalInBatch: number;
  lastError: string | null;
}

type Listener = (state: QueueState) => void;
type ReviewCompletedListener = (review: GameReview) => void;

const PRESET_DEPTH: Record<AnalysisPreset, number> = {
  fast: 11,
  balanced: 14,
  deep: 16,
};

class AnalysisQueueManager {
  private queue: Array<{ game: StoredGame; depth: number }> = [];
  private abortController: AbortController | null = null;
  private listeners = new Set<Listener>();
  private completedListeners = new Set<ReviewCompletedListener>();

  private state: QueueState = {
    running: false,
    currentGameId: null,
    currentLabel: '',
    moveDone: 0,
    moveTotal: 0,
    pendingCount: 0,
    completedInBatch: 0,
    totalInBatch: 0,
    lastError: null,
  };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  onReviewCompleted(fn: ReviewCompletedListener): () => void {
    this.completedListeners.add(fn);
    return () => this.completedListeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) {
      fn({ ...this.state });
    }
  }

  enqueueGames(games: StoredGame[], preset: AnalysisPreset, priority = false) {
    const depth = PRESET_DEPTH[preset];
    const existingIds = new Set(this.queue.map((q) => q.game.id));
    const filtered = games.filter(
      (g) => !existingIds.has(g.id) && g.id !== this.state.currentGameId
    );
    if (filtered.length === 0) return;

    const items = filtered.map((game) => ({ game, depth }));
    if (priority) {
      this.queue = [...items, ...this.queue];
    } else {
      this.queue.push(...items);
    }

    this.state.totalInBatch += items.length;
    this.state.pendingCount = this.queue.length;
    this.state.lastError = null;
    this.emit();

    if (!this.state.running) {
      void this.processLoop();
    }
  }

  cancelAll() {
    this.queue = [];
    if (this.abortController) {
      this.abortController.abort();
    }
    this.state = {
      running: false,
      currentGameId: null,
      currentLabel: '',
      moveDone: 0,
      moveTotal: 0,
      pendingCount: 0,
      completedInBatch: 0,
      totalInBatch: 0,
      lastError: null,
    };
    this.emit();
    void releaseWakeLock();
  }

  private async processLoop() {
    this.state.running = true;
    this.emit();
    await acquireWakeLock();

    try {
      while (this.queue.length > 0) {
        const next = this.queue.shift()!;
        this.state.pendingCount = this.queue.length;
        this.state.currentGameId = next.game.id;
        const opp =
          next.game.userColor === 'w' ? next.game.blackName : next.game.whiteName;
        this.state.currentLabel = `vs ${opp}`;
        this.state.moveDone = 0;
        this.state.moveTotal = 1;
        this.emit();

        this.abortController = new AbortController();

        try {
          const review = await analyzeGameWithStockfish(next.game, {
            depth: next.depth,
            signal: this.abortController.signal,
            onProgress: (done, total) => {
              this.state.moveDone = done;
              this.state.moveTotal = total;
              this.emit();
            },
          });

          await saveReview(review);
          this.state.completedInBatch += 1;
          for (const cb of this.completedListeners) {
            cb(review);
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            break;
          }
          this.state.lastError =
            err instanceof Error ? err.message : 'Errore durante analisi Stockfish';
        }
      }
    } finally {
      this.abortController = null;
      this.state.running = false;
      this.state.currentGameId = null;
      this.state.pendingCount = 0;
      if (this.queue.length === 0) {
        this.state.completedInBatch = 0;
        this.state.totalInBatch = 0;
      }
      this.emit();
      await releaseWakeLock();
    }
  }
}

export const analysisQueue = new AnalysisQueueManager();
