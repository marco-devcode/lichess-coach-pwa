export interface EngineLine {
  multiPv: number;
  cp: number; // White's perspective
  mate?: number; // White's perspective
  pv: string[];
}

export interface EngineEvalResult {
  lines: EngineLine[];
  bestMove?: string;
}

const WORKER_PATH = '/stockfish/stockfish-17.1-lite-single-03e3232.js';

class StockfishService {
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private currentListeners = new Set<(line: string) => void>();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(WORKER_PATH);
      this.worker.onmessage = (e) => {
        const text = typeof e.data === 'string' ? e.data : String(e.data ?? '');
        for (const fn of this.currentListeners) {
          fn(text);
        }
      };
    }
    return this.worker;
  }

  private send(cmd: string) {
    this.ensureWorker().postMessage(cmd);
  }

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const w = this.ensureWorker();
        const onMsg = (line: string) => {
          if (line.includes('uciok')) {
            this.send('setoption name Hash value 16');
            this.send('isready');
          } else if (line.includes('readyok')) {
            this.currentListeners.delete(onMsg);
            resolve();
          }
        };
        w.onerror = (err) => {
          this.currentListeners.delete(onMsg);
          this.initPromise = null;
          reject(err);
        };
        this.currentListeners.add(onMsg);
        this.send('uci');
      } catch (err) {
        this.initPromise = null;
        reject(err);
      }
    });
    return this.initPromise;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  async evaluate(
    fen: string,
    opts: { depth: number; multiPv?: number; signal?: AbortSignal }
  ): Promise<EngineEvalResult> {
    return this.enqueue(async () => {
      if (opts.signal?.aborted) {
        throw new DOMException('Analisi annullata', 'AbortError');
      }
      await this.init();

      const multiPv = opts.multiPv ?? 2;
      const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
      const sign = sideToMove === 'w' ? 1 : -1;

      return new Promise<EngineEvalResult>((resolve, reject) => {
        const linesMap = new Map<number, EngineLine>();
        let settled = false;

        const cleanup = () => {
          this.currentListeners.delete(onMsg);
          opts.signal?.removeEventListener('abort', onAbort);
        };

        const onAbort = () => {
          if (settled) return;
          settled = true;
          this.send('stop');
          cleanup();
          reject(new DOMException('Analisi annullata', 'AbortError'));
        };

        const onMsg = (raw: string) => {
          if (settled) return;
          if (raw.startsWith('info ') && raw.includes(' score ')) {
            const pvIdxMatch = raw.match(/\bmultipv\s+(\d+)/);
            const multiPvNum = pvIdxMatch ? Number(pvIdxMatch[1]) : 1;

            const cpMatch = raw.match(/\bscore\s+cp\s+(-?\d+)/);
            const mateMatch = raw.match(/\bscore\s+mate\s+(-?\d+)/);
            const pvMatch = raw.match(/\bpv\s+(.+)$/);

            let cp = 0;
            let mate: number | undefined;
            if (mateMatch) {
              const rawMate = Number(mateMatch[1]);
              if (rawMate === 0) {
                // Terminal checkmate: sideToMove is the checkmated player
                mate = sideToMove === 'b' ? 1 : -1;
                cp = mate > 0 ? 10000 : -10000;
              } else {
                mate = rawMate * sign;
                cp = mate > 0 ? 2000 : -2000;
              }
            } else if (cpMatch) {
              cp = Number(cpMatch[1]) * sign;
            }

            const pv = pvMatch ? pvMatch[1].trim().split(/\s+/) : [];
            linesMap.set(multiPvNum, { multiPv: multiPvNum, cp, mate, pv });
          } else if (raw.startsWith('bestmove ')) {
            settled = true;
            cleanup();
            const bestMove = raw.split(/\s+/)[1];
            const sorted = Array.from(linesMap.values()).sort((a, b) => a.multiPv - b.multiPv);
            if (sorted.length === 0 && bestMove && bestMove !== '(none)') {
              sorted.push({ multiPv: 1, cp: 0, pv: [bestMove] });
            }
            resolve({ lines: sorted, bestMove });
          }
        };

        opts.signal?.addEventListener('abort', onAbort, { once: true });
        this.currentListeners.add(onMsg);
        this.send(`setoption name UCI_LimitStrength value false`);
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.send(`position fen ${fen}`);
        this.send(`go depth ${opts.depth}`);
      });
    });
  }

  async bestMoveForBot(fen: string, opts: { elo: number; movetime?: number }): Promise<string> {
    return this.enqueue(async () => {
      await this.init();

      return new Promise<string>((resolve) => {
        let settled = false;
        const onMsg = (raw: string) => {
          if (settled) return;
          if (raw.startsWith('bestmove ')) {
            settled = true;
            this.currentListeners.delete(onMsg);
            const mv = raw.split(/\s+/)[1];
            resolve(mv && mv !== '(none)' ? mv : '');
          }
        };
        this.currentListeners.add(onMsg);
        this.send('setoption name MultiPV value 1');

        const clampedElo = Math.max(1320, Math.min(2850, Math.round(opts.elo)));
        if (opts.elo < 1320) {
          // Stockfish UCI_Elo floor is 1320; combine with Skill Level 0-4 and short movetime
          const skill = Math.max(0, Math.min(4, Math.round(((opts.elo - 800) / 520) * 4)));
          this.send('setoption name UCI_LimitStrength value false');
          this.send(`setoption name Skill Level value ${skill}`);
        } else {
          this.send('setoption name Skill Level value 20');
          this.send('setoption name UCI_LimitStrength value true');
          this.send(`setoption name UCI_Elo value ${clampedElo}`);
        }

        this.send(`position fen ${fen}`);
        const mt = opts.movetime ?? (opts.elo < 1200 ? 250 : 450);
        this.send(`go movetime ${mt}`);
      });
    });
  }

  stop() {
    if (this.worker) {
      this.send('stop');
    }
  }

  reset() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.initPromise = null;
      this.currentListeners.clear();
    }
  }
}

export const stockfishService = new StockfishService();
