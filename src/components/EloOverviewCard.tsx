import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { computePeriodSummary, type EloPeriod } from '../analysis/eloStats';
import type { LichessUserProfile, RatingHistorySeries, Speed, StoredGame } from '../types/chess';
import { SegmentedPillControl } from './MotionUI';

interface EloOverviewCardProps {
  profile: LichessUserProfile | null;
  ratingHistory: RatingHistorySeries[];
  games: StoredGame[];
}

const SPEEDS: Array<{ key: Speed; label: string }> = [
  { key: 'rapid', label: 'Rapid' },
  { key: 'blitz', label: 'Blitz' },
  { key: 'bullet', label: 'Bullet' },
  { key: 'classical', label: 'Classical' },
];

const PERIODS: Array<{ key: EloPeriod; label: string }> = [
  { key: 'day', label: 'Oggi' },
  { key: 'week', label: '7 giorni' },
  { key: 'month', label: '30 giorni' },
  { key: 'all', label: 'Tutto' },
];

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function EloOverviewCard({ profile, ratingHistory, games }: EloOverviewCardProps) {
  const [selectedSpeed, setSelectedSpeed] = useState<Speed>('rapid');
  const [period, setPeriod] = useState<EloPeriod>('month');

  const getCurrentRating = (sp: Speed): number | undefined => {
    if (sp === 'bullet') return profile?.perfs?.bullet?.rating;
    if (sp === 'blitz') return profile?.perfs?.blitz?.rating;
    if (sp === 'rapid') return profile?.perfs?.rapid?.rating;
    if (sp === 'classical') return profile?.perfs?.classical?.rating;
    return undefined;
  };

  const activeSeries = useMemo(
    () => ratingHistory.find((s) => s.speed === selectedSpeed),
    [ratingHistory, selectedSpeed]
  );

  const summary = useMemo(
    () => computePeriodSummary(games, activeSeries, selectedSpeed, period),
    [games, activeSeries, selectedSpeed, period]
  );

  const currentElo =
    getCurrentRating(selectedSpeed) ??
    (activeSeries?.points.length
      ? activeSeries.points[activeSeries.points.length - 1].rating
      : undefined);

  if (!profile && ratingHistory.length === 0 && games.length === 0) {
    return null;
  }

  const delta = summary.eloDelta;
  const deltaText =
    delta === null ? '--' : delta > 0 ? `+${delta}` : delta < 0 ? `${delta}` : '0';
  const deltaColor =
    delta === null
      ? 'text-[#85948B]'
      : delta > 0
        ? 'text-[#5AF0B3]'
        : delta < 0
          ? 'text-[#FB7185]'
          : 'text-[#BBCAC0]';

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#1A211E] to-[#161D1A] border border-[#3C4A42]/80 p-3.5 flex flex-col gap-3 shadow-sm">
      {/* Header + Current ELO */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] text-[#BBCAC0] font-medium">Il tuo ELO attuale</div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-chess text-3xl font-extrabold text-[#DDE4DF]">
              {currentElo ?? '--'}
            </span>
            <span className="text-xs font-bold text-[#5AF0B3] uppercase tracking-wide">
              {selectedSpeed}
            </span>
          </div>
        </div>

        {delta !== null && (
          <div
            className={`font-mono-chess px-2.5 py-1 rounded-xl bg-[#09100D] border border-[#3C4A42]/80 flex items-center gap-1 text-xs font-bold ${deltaColor}`}
          >
            {delta >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5" />
            )}
            {deltaText} ELO
          </div>
        )}
      </div>

      {/* Speed selector pills */}
      <div className="grid grid-cols-4 gap-1.5">
        {SPEEDS.map(({ key, label }) => {
          const r = getCurrentRating(key);
          const active = selectedSpeed === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedSpeed(key)}
              className={`py-1.5 px-1 rounded-xl border text-center transition active:scale-95 ${
                active
                  ? 'bg-[#1C503A]/70 border-[#5AF0B3] text-[#C6FDDF]'
                  : 'bg-[#09100D] border-[#3C4A42]/70 text-[#85948B]'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase">{label}</div>
              <div className="font-mono-chess text-xs font-extrabold text-[#DDE4DF] mt-0.5">
                {r ?? '--'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Period segmented selector with sliding pill */}
      <SegmentedPillControl
        layoutId="elo-period-pill"
        size="sm"
        value={period}
        onChange={setPeriod}
        options={PERIODS}
      />

      {/* Period KPIs */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-[#09100D] border border-[#3C4A42]/70 p-2 text-center">
          <div className="text-[10px] text-[#85948B]">Partite</div>
          <div className="font-mono-chess text-sm font-extrabold text-[#DDE4DF] mt-0.5">
            {summary.gamesCount}
          </div>
          <div className="font-mono-chess text-[10px] text-[#85948B]">
            <span className="text-[#5AF0B3]">{summary.wins}V</span>/
            <span>{summary.draws}P</span>/
            <span className="text-[#FB7185]">{summary.losses}S</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#09100D] border border-[#3C4A42]/70 p-2 text-center">
          <div className="text-[10px] text-[#85948B]">Punti ELO</div>
          <div className={`font-mono-chess text-sm font-extrabold mt-0.5 ${deltaColor}`}>
            {deltaText}
          </div>
          <div className="text-[10px] text-[#85948B]">nel periodo</div>
        </div>

        <div className="rounded-xl bg-[#09100D] border border-[#3C4A42]/70 p-2 text-center">
          <div className="text-[10px] text-[#85948B]">Picco ELO</div>
          <div className="font-mono-chess text-sm font-extrabold text-[#2DD4BF] mt-0.5">
            {summary.peakElo ?? '--'}
          </div>
          <div className="text-[10px] text-[#85948B]">massimo</div>
        </div>
      </div>

      {/* Graphical ELO History SVG Chart */}
      <EloHistoryChart points={summary.chartPoints} />
    </div>
  );
}

function EloHistoryChart({ points }: { points: Array<{ timestamp: number; rating: number }> }) {
  if (points.length < 2) {
    return (
      <div className="h-24 rounded-xl bg-[#09100D] border border-[#3C4A42]/70 flex items-center justify-center text-[11px] text-[#85948B] px-3 text-center">
        Collega o sincronizza il tuo profilo Lichess per vedere il grafico storico ELO.
      </div>
    );
  }

  const width = 320;
  const height = 96;
  const padX = 8;
  const padY = 12;

  const ratings = points.map((p) => p.rating);
  const minR = Math.min(...ratings);
  const maxR = Math.max(...ratings);
  const span = Math.max(10, maxR - minR);

  const coords = points.map((p, idx) => {
    const x = padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((p.rating - minR) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const lineD = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;
  const last = coords[coords.length - 1];

  return (
    <div className="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-24 rounded-xl bg-[#09100D] border border-[#3C4A42]/70"
      >
        <defs>
          <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5AF0B3" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#5AF0B3" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={0} y1={padY} x2={width} y2={padY} stroke="#242C28" strokeDasharray="3 3" />
        <line
          x1={0}
          y1={height - padY}
          x2={width}
          y2={height - padY}
          stroke="#242C28"
          strokeDasharray="3 3"
        />
        <path d={areaD} fill="url(#eloAreaGrad)" />
        <motion.path
          d={lineD}
          fill="none"
          stroke="#5AF0B3"
          strokeWidth="2.2"
          initial={{ pathLength: 0.4, opacity: 0.7 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        />
        <circle cx={last.x} cy={last.y} r="3.8" fill="#5AF0B3" stroke="#09100D" strokeWidth="1.5" />
        <text x={6} y={11} fill="#85948B" fontSize="9" fontWeight="600">
          {maxR}
        </text>
        <text x={6} y={height - 3} fill="#85948B" fontSize="9" fontWeight="600">
          {minR}
        </text>
      </svg>
      <div className="font-mono-chess flex items-center justify-between text-[10px] text-[#85948B] px-1">
        <span>{formatShortDate(points[0].timestamp)}</span>
        <span>{formatShortDate(points[points.length - 1].timestamp)}</span>
      </div>
    </div>
  );
}
