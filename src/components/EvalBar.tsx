import { cpToWinPercent } from '../analysis/gameReview';

interface EvalBarProps {
  cp: number;
  mate?: number;
  orientation: 'white' | 'black';
  isCheckmate?: boolean;
}

export function EvalBar({ cp, mate, orientation, isCheckmate }: EvalBarProps) {
  const whitePct = cpToWinPercent(cp, mate);
  const displayPct = orientation === 'white' ? whitePct : 100 - whitePct;

  let label = '0.0';
  if (isCheckmate) {
    label = '#';
  } else if (mate !== undefined && mate !== 0) {
    label = `M${Math.abs(mate)}`;
  } else {
    const pawns = cp / 100;
    label = `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
  }

  const whiteAdvantage = (mate !== undefined && mate > 0) || (mate === undefined && cp >= 0);

  return (
    <div className="w-full max-w-[480px] mx-auto flex items-center gap-2">
      <div className="relative flex-1 h-4 rounded-full overflow-hidden bg-[#232933] border border-[#2c3545]">
        <div
          className="h-full transition-all duration-300 ease-out"
          style={{
            width: `${Math.max(4, Math.min(96, displayPct))}%`,
            backgroundColor: orientation === 'white' ? '#f1f5f9' : '#181c22',
          }}
        />
      </div>
      <span
        className={`min-w-[46px] text-right text-xs font-bold tabular-nums ${
          whiteAdvantage ? 'text-slate-100' : 'text-slate-400'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
