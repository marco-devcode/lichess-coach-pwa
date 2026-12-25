import { motion } from 'framer-motion';
import { cpToWinPercent } from '../analysis/gameReview';
import { SPRING_GENTLE } from './MotionUI';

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
      <div className="relative flex-1 h-3.5 rounded-full overflow-hidden bg-[#09100D] border border-[#3C4A42]/80">
        <motion.div
          animate={{ width: `${Math.max(4, Math.min(96, displayPct))}%` }}
          transition={SPRING_GENTLE}
          className="h-full rounded-full"
          style={{
            background:
              orientation === 'white'
                ? 'linear-gradient(90deg, #DDE4DF 0%, #FFFFFF 100%)'
                : 'linear-gradient(90deg, #1A211E 0%, #2F3633 100%)',
          }}
        />
      </div>
      <span
        className={`font-mono-chess min-w-[48px] text-center px-1.5 py-0.5 rounded-md text-[11px] font-bold border ${
          whiteAdvantage
            ? 'bg-[#DDE4DF] text-[#09100D] border-[#DDE4DF]'
            : 'bg-[#1A211E] text-[#BBCAC0] border-[#3C4A42]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
