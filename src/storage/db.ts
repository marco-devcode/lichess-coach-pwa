import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { GameReview, StoredGame } from '../types/chess';

interface LichessCoachDB extends DBSchema {
  games: {
    key: string;
    value: StoredGame;
    indexes: { 'by-date': number };
  };
  reviews: {
    key: string;
    value: GameReview;
  };
}

const DB_NAME = 'lichess-coach-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<LichessCoachDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<LichessCoachDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('games')) {
          const gameStore = db.createObjectStore('games', { keyPath: 'id' });
          gameStore.createIndex('by-date', 'playedAt');
        }
        if (!db.objectStoreNames.contains('reviews')) {
          db.createObjectStore('reviews', { keyPath: 'gameId' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveGames(games: StoredGame[]): Promise<void> {
  if (games.length === 0) return;
  const db = await getDb();
  const tx = db.transaction('games', 'readwrite');
  for (const g of games) {
    await tx.store.put(g);
  }
  await tx.done;
}

export async function getAllGames(): Promise<StoredGame[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('games', 'by-date');
  return all.reverse(); // newest first
}

export async function getGame(id: string): Promise<StoredGame | undefined> {
  const db = await getDb();
  return db.get('games', id);
}

export async function saveReview(review: GameReview): Promise<void> {
  const db = await getDb();
  await db.put('reviews', review);
}

export async function getReview(gameId: string): Promise<GameReview | undefined> {
  const db = await getDb();
  return db.get('reviews', gameId);
}

export async function getAllReviews(): Promise<GameReview[]> {
  const db = await getDb();
  return db.getAll('reviews');
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['games', 'reviews'], 'readwrite');
  await tx.objectStore('games').clear();
  await tx.objectStore('reviews').clear();
  await tx.done;
}

export async function exportBackupJson(): Promise<string> {
  const [games, reviews] = await Promise.all([getAllGames(), getAllReviews()]);
  return JSON.stringify(
    {
      version: 1,
      exportedAt: Date.now(),
      games,
      reviews,
    },
    null,
    2
  );
}

export async function importBackupJson(raw: string): Promise<{ gamesCount: number; reviewsCount: number }> {
  const parsed = JSON.parse(raw) as { games?: StoredGame[]; reviews?: GameReview[] };
  const games = Array.isArray(parsed.games) ? parsed.games : [];
  const reviews = Array.isArray(parsed.reviews) ? parsed.reviews : [];

  const db = await getDb();
  const tx = db.transaction(['games', 'reviews'], 'readwrite');
  for (const g of games) {
    if (g && g.id) await tx.objectStore('games').put(g);
  }
  for (const r of reviews) {
    if (r && r.gameId) await tx.objectStore('reviews').put(r);
  }
  await tx.done;

  return { gamesCount: games.length, reviewsCount: reviews.length };
}
