import { useMemo, useState } from 'react';
import { Award, Lightbulb, PlayCircle, TrendingUp } from 'lucide-react';
import { CLASSIFICATION_META, emptyCounts } from '../analysis/gameReview';
import type {
  GameReview,
  LichessUserProfile,
  MoveClassification,
  RatingHistorySeries,
  Speed,
  StoredGame,
} from '../types/chess';
import { EloOverviewCard } from './EloOverviewCard';
import { SegmentedPillControl } from './MotionUI';

interface StatsTabProps {
  games: StoredGame[];
  reviews: Record<string, GameReview>;
  profile: LichessUserProfile | null;
  ratingHistory: RatingHistorySeries[];
  onAnalyzeMissing: (games: StoredGame[]) => void;
  isQueueRunning: boolean;
}

const DISPLAY_CLASSES: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export function StatsTab({
  games,
  reviews,
  profile,
  ratingHistory,
  onAnalyzeMissing,
  isQueueRunning,
}: StatsTabProps) {
  const [speedFilter, setSpeedFilter] = useState<'all' | Speed>('all');
  const [colorFilter, setColorFilter] = useState<'all' | 'w' | 'b'>('all');

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (speedFilter !== 'all' && g.speed !== speedFilter) return false;
      if (colorFilter !== 'all' && g.userColor !== colorFilter) return false;
      return true;
    });
  }, [games, speedFilter, colorFilter]);

  const stats = useMemo(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    const accList: Array<{ accuracy: number; playedAt: number }> = [];
    const totalCounts = emptyCounts();
    let fullAnalyzedCount = 0;
    let anyReviewCount = 0;

    const openingMap = new Map<
      string,
      { name: string; total: number; wins: number; accSum: number; accN: number }
    >();

    for (const g of filteredGames) {
      if (g.result === 'win') wins++;
      else if (g.result === 'draw') draws++;
      else losses++;

      const rev = reviews[g.id];
      if (rev) {
        anyReviewCount++;
        if (!rev.isQuickLichessEval) fullAnalyzedCount++;
        accList.push({ accuracy: rev.userAccuracy, playedAt: g.playedAt });
        const userCounts = g.userColor === 'w' ? rev.counts.white : rev.counts.black;
        for (const k of DISPLAY_CLASSES) {
          totalCounts[k] += userCounts[k];
        }
      }

      const opName = g.opening?.name ?? 'Altra apertura';
      const entry = openingMap.get(opName) ?? {
        name: opName,
        total: 0,
        wins: 0,
        accSum: 0,
        accN: 0,
      };
      entry.total++;
      if (g.result === 'win') entry.wins++;
      if (rev) {
        entry.accSum += rev.userAccuracy;
        entry.accN++;
      }
      openingMap.set(opName, entry);
    }

    const avgAccuracy =
      accList.length > 0
        ? Number((accList.reduce((s, a) => s + a.accuracy, 0) / accList.length).toFixed(1))
        : null;

    const blundersPerGame =
      anyReviewCount > 0 ? Number((totalCounts.blunder / anyReviewCount).toFixed(2)) : null;

    const topOpenings = Array.from(openingMap.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const bestOpening = Array.from(openingMap.values())
      .filter((o) => o.total >= 2)
      .sort((a, b) => b.wins / b.total - a.wins / a.total)[0];

    const trend = [...accList].sort((a, b) => a.playedAt - b.playedAt).slice(-20);

    return {
      total: filteredGames.length,
      wins,
      draws,
      losses,
      avgAccuracy,
      blundersPerGame,
      totalCounts,
      fullAnalyzedCount,
      anyReviewCount,
      topOpenings,
      bestOpening,
      trend,
    };
  }, [filteredGames, reviews]);

  const missingGames = useMemo(
    () => filteredGames.filter((g) => !reviews[g.id] || reviews[g.id].isQuickLichessEval),
    [filteredGames, reviews]
  );

  return (
    <div className="px-4 pt-3 pb-28 flex flex-col gap-3 max-w-[540px] mx-auto w-full">
      <EloOverviewCard profile={profile} ratingHistory={ratingHistory} games={games} />

      {/* Filters */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ['all', 'Tutte'],
              ['bullet', 'Bullet'],
              ['blitz', 'Blitz'],
              ['rapid', 'Rapid'],
              ['classical', 'Classical'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSpeedFilter(k)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition active:scale-95 ${
                speedFilter === k
                  ? 'bg-[#5AF0B3] text-[#003825] border-[#5AF0B3] font-bold'
                  : 'bg-[#161D1A] text-[#BBCAC0] border-[#3C4A42]/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <SegmentedPillControl
          layoutId="stats-color-filter"
          size="sm"
          value={colorFilter}
          onChange={setColorFilter}
          options={[
            { key: 'all', label: 'Tutti i colori' },
            { key: 'w', label: 'Con il Bianco' },
            { key: 'b', label: 'Con il Nero' },
          ]}
        />
      </div>

      {/* Coach Insights Card */}
      {stats.total > 0 && (
        <div className="rounded-2xl bg-[#1C503A]/30 border border-[#5AF0B3]/35 p-3 flex gap-2.5">
          <Lightbulb className="w-4 h-4 text-[#5AF0B3] shrink-0 mt-0.5" />
          <div className="text-xs text-[#DDE4DF] leading-relaxed">
            <span className="font-bold text-[#5AF0B3]">Consiglio del Coach: </span>
            {stats.blundersPerGame !== null && stats.blundersPerGame >= 1.5
              ? `Fai in media ${stats.blundersPerGame} blunder a partita: prima di muovere controlla sempre i pezzi indifesi e gli scacchi avversari.`
              : stats.bestOpening
                ? `La tua apertura più efficace finora è "${stats.bestOpening.name}" (${Math.round(
                    (stats.bestOpening.wins / stats.bestOpening.total) * 100
                  )}% vittorie su ${stats.bestOpening.total} partite).`
                : 'Analizza qualche partita con il Coach per ricevere consigli personalizzati sulle tue aperture e sui tuoi errori.'}
          </div>
        </div>
      )}

      {/* Coverage Banner */}
      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-[#DDE4DF]">
            {stats.anyReviewCount} su {stats.total} partite con dati di precisione
          </div>
          <div className="text-[11px] text-[#85948B]">
            ({stats.fullAnalyzedCount} analizzate a fondo dal Coach locale)
          </div>
        </div>
        {missingGames.length > 0 && !isQueueRunning && (
          <button
            type="button"
            onClick={() => onAnalyzeMissing(missingGames.slice(0, 15))}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-[#5AF0B3] text-[#003825] font-bold text-xs flex items-center gap-1 active:scale-95 transition"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            Analizza {Math.min(15, missingGames.length)}
          </button>
        )}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
          <div className="text-[11px] text-[#BBCAC0]">Precisione media</div>
          <div className="font-mono-chess text-2xl font-extrabold text-[#5AF0B3] mt-0.5">
            {stats.avgAccuracy !== null ? `${stats.avgAccuracy}%` : '--'}
          </div>
          <div className="text-[11px] text-[#85948B] mt-0.5">
            Su {stats.anyReviewCount} partite
          </div>
        </div>

        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
          <div className="text-[11px] text-[#BBCAC0]">Blunder / partita</div>
          <div className="font-mono-chess text-2xl font-extrabold text-[#FB7185] mt-0.5">
            {stats.blundersPerGame !== null ? stats.blundersPerGame : '--'}
          </div>
          <div className="font-mono-chess text-[11px] text-[#2DD4BF] mt-0.5">
            Mosse Geniali (!!): {stats.totalCounts.brilliant}
          </div>
        </div>
      </div>

      {/* Win / Draw / Loss Bar */}
      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
        <div className="flex items-center justify-between text-xs font-semibold mb-2">
          <span className="text-[#DDE4DF]">Bilancio ({stats.total} partite)</span>
          <span className="font-mono-chess text-[#BBCAC0]">
            <span className="text-[#5AF0B3]">{stats.wins}V</span> /{' '}
            <span className="text-[#85948B]">{stats.draws}P</span> /{' '}
            <span className="text-[#FB7185]">{stats.losses}S</span>
          </span>
        </div>
        {stats.total > 0 && (
          <div className="h-3 rounded-full overflow-hidden flex bg-[#09100D]">
            <div
              className="bg-[#34D399] h-full transition-all duration-300"
              style={{ width: `${(stats.wins / stats.total) * 100}%` }}
            />
            <div
              className="bg-[#85948B] h-full transition-all duration-300"
              style={{ width: `${(stats.draws / stats.total) * 100}%` }}
            />
            <div
              className="bg-[#FB7185] h-full transition-all duration-300"
              style={{ width: `${(stats.losses / stats.total) * 100}%` }}
            />
          </div>
        )}
      </div>

      {/* Accuracy Trend Chart */}
      {stats.trend.length >= 2 && (
        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
          <div className="flex items-center gap-1.5 font-display text-xs font-bold text-[#DDE4DF] mb-2">
            <TrendingUp className="w-4 h-4 text-[#5AF0B3]" />
            Andamento precisione (ultime {stats.trend.length} analizzate)
          </div>
          <svg viewBox="0 0 320 80" className="w-full h-20 rounded-xl bg-[#09100D] border border-[#3C4A42]/70">
            <line x1={0} y1={40} x2={320} y2={40} stroke="#242C28" strokeDasharray="3 3" />
            <path
              fill="none"
              stroke="#5AF0B3"
              strokeWidth="2.5"
              d={stats.trend
                .map((pt, idx) => {
                  const x = (idx / (stats.trend.length - 1)) * 310 + 5;
                  const y = 75 - (Math.max(0, Math.min(100, pt.accuracy)) / 100) * 70;
                  return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(' ')}
            />
          </svg>
        </div>
      )}

      {/* Classification Totals */}
      <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
        <div className="flex items-center gap-1.5 font-display text-xs font-bold text-[#DDE4DF] mb-2.5">
          <Award className="w-4 h-4 text-[#2DD4BF]" />
          Riepilogo qualità delle tue mosse
        </div>
        <div className="grid grid-cols-2 gap-2">
          {DISPLAY_CLASSES.map((cls) => {
            const meta = CLASSIFICATION_META[cls];
            return (
              <div
                key={cls}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#09100D] border border-[#3C4A42]/60 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-extrabold text-[#09100D] shrink-0"
                    style={{ backgroundColor: meta.colorHex }}
                  >
                    {meta.shortSymbol}
                  </span>
                  <span className="truncate text-[#BBCAC0]">{meta.label}</span>
                </div>
                <span className="font-mono-chess font-bold text-[#DDE4DF]">
                  {stats.totalCounts[cls]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top Openings */}
      {stats.topOpenings.length > 0 && (
        <div className="rounded-2xl bg-[#1A211E] border border-[#3C4A42]/80 p-3.5">
          <div className="font-display text-xs font-bold text-[#DDE4DF] mb-2">
            Aperture più giocate
          </div>
          <div className="flex flex-col gap-2">
            {stats.topOpenings.map((op) => {
              const wr = Math.round((op.wins / op.total) * 100);
              const acc = op.accN > 0 ? (op.accSum / op.accN).toFixed(0) : null;
              return (
                <div
                  key={op.name}
                  className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[#3C4A42]/40 last:border-0"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#DDE4DF] truncate">{op.name}</div>
                    <div className="text-[11px] text-[#85948B]">{op.total} partite</div>
                  </div>
                  <div className="font-mono-chess text-right shrink-0">
                    <div className="font-bold text-[#5AF0B3]">{wr}% vittorie</div>
                    {acc && <div className="text-[11px] text-[#85948B]">Prec. {acc}%</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
