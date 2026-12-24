import { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { computePeriodSummary, type EloPeriod } from '../analysis/eloStats';
import type { LichessUserProfile, RatingHistorySeries, Speed, StoredGame } from '../types/chess';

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
      ? 'text-slate-400'
      : delta > 0
        ? 'text-emerald-400'
        : delta < 0
          ? 'text-red-400'
          : 'text-slate-300';

  return (
    <div className="rounded-2xl bg-[#161b22] border border-[#2c3545] p-3.5 flex flex-col gap-3">
      {/* Header + Current ELO */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] text-slate-400 font-medium">Il tuo ELO attuale</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-white tabular-nums">
              {currentElo ?? '--'}
            </span>
            <span className="text-xs font-semibold text-emerald-400 uppercase">
              {selectedSpeed}
            </span>
          </div>
        </div>

        {delta !== null && (
          <div
            className={`px-2.5 py-1 rounded-xl bg-[#0e1116] border border-[#2c3545] flex items-center gap-1 text-xs font-bold tabular-nums ${deltaColor}`}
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
              className={`py-1.5 px-1 rounded-xl border text-center transition ${
                active
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#0e1116] border-[#2c3545] text-slate-400'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase">{label}</div>
              <div className="text-xs font-extrabold tabular-nums text-white mt-0.5">
                {r ?? '--'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Period segmented selector (Oggi / 7g / 30g / Tutto) */}
      <div className="grid grid-cols-4 gap-1 bg-[#0e1116] p-1 rounded-xl border border-[#2c3545]">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`py-1 rounded-lg text-[11px] font-semibold transition ${
              period === p.key ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Period KPIs */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-[#0e1116] border border-[#2c3545]/80 p-2 text-center">
          <div className="text-[10px] text-slate-400">Partite</div>
          <div className="text-sm font-extrabold text-white tabular-nums mt-0.5">
            {summary.gamesCount}
          </div>
          <div className="text-[10px] text-slate-400 tabular-nums">
            <span className="text-emerald-400">{summary.wins}V</span>/
            <span>{summary.draws}P</span>/
            <span className="text-red-400">{summary.losses}S</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#0e1116] border border-[#2c3545]/80 p-2 text-center">
          <div className="text-[10px] text-slate-400">Punti ELO</div>
          <div className={`text-sm font-extrabold tabular-nums mt-0.5 ${deltaColor}`}>
            {deltaText}
          </div>
          <div className="text-[10px] text-slate-500">nel periodo</div>
        </div>

        <div className="rounded-xl bg-[#0e1116] border border-[#2c3545]/80 p-2 text-center">
          <div className="text-[10px] text-slate-400">Picco ELO</div>
          <div className="text-sm font-extrabold text-cyan-300 tabular-nums mt-0.5">
            {summary.peakElo ?? '--'}
          </div>
          <div className="text-[10px] text-slate-500">massimo</div>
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
      <div className="h-24 rounded-xl bg-[#0e1116] border border-[#2c3545] flex items-center justify-center text-[11px] text-slate-500 px-3 text-center">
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
        className="w-full h-24 rounded-xl bg-[#0e1116] border border-[#2c3545]"
      >
        <defs>
          <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={0} y1={padY} x2={width} y2={padY} stroke="#1f2937" strokeDasharray="3 3" />
        <line
          x1={0}
          y1={height - padY}
          x2={width}
          y2={height - padY}
          stroke="#1f2937"
          strokeDasharray="3 3"
        />
        <path d={areaD} fill="url(#eloAreaGrad)" />
        <path d={lineD} fill="none" stroke="#10b981" strokeWidth="2.2" />
        <circle cx={last.x} cy={last.y} r="3.5" fill="#34d399" stroke="#0e1116" strokeWidth="1.5" />
        <text x={6} y={11} fill="#94a3b8" fontSize="9" fontWeight="600">
          {maxR}
        </text>
        <text x={6} y={height - 3} fill="#94a3b8" fontSize="9" fontWeight="600">
          {minR}
        </text>
      </svg>
      <div className="flex items-center justify-between text-[10px] text-slate-500 px-1 tabular-nums">
        <span>{formatShortDate(points[0].timestamp)}</span>
        <span>{formatShortDate(points[points.length - 1].timestamp)}</span>
      </div>
    </div>
  );
}
