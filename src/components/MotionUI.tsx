import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 30,
};

export const SPRING_POP = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 22,
};

export function PageTransition({
  children,
  pageKey,
  className = '',
}: {
  children: ReactNode;
  pageKey: string;
  className?: string;
}) {
  return (
    <motion.div
      key={pageKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -5 }}
      transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function BottomSheetModal({
  open,
  onClose,
  children,
  title,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: '100%', opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={SPRING_GENTLE}
            className="relative z-10 w-full max-w-[460px] rounded-t-3xl sm:rounded-3xl bg-[#161D1A] border border-[#3C4A42]/80 px-4 pt-2.5 pb-6 sm:m-3 max-h-[88dvh] overflow-y-auto shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-[#3C4A42] mx-auto mb-3 sm:hidden" />
            {title && (
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-base font-bold text-[#DDE4DF]">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-2.5 py-1 rounded-full bg-[#242C28] text-xs font-semibold text-[#BBCAC0] active:scale-95 transition"
                >
                  Chiudi
                </button>
              </div>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function SegmentedPillControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  size = 'md',
  activeClassName = 'bg-[#5AF0B3]',
  activeTextClassName = 'text-[#003825]',
}: {
  options: Array<{ key: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  size?: 'sm' | 'md';
  activeClassName?: string;
  activeTextClassName?: string;
}) {
  return (
    <div
      className={`grid bg-[#09100D] border border-[#3C4A42]/70 rounded-xl p-1 gap-0.5`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={`relative z-10 flex items-center justify-center gap-1 rounded-lg font-semibold transition-colors ${
              size === 'sm' ? 'py-1 px-2 text-[11px]' : 'py-1.5 px-2.5 text-xs'
            } ${active ? `${activeTextClassName} font-bold` : 'text-[#BBCAC0] hover:text-white'}`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                className={`absolute inset-0 -z-10 rounded-lg shadow-sm ${activeClassName}`}
              />
            )}
            {opt.icon}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AnimatedListCard({
  children,
  index = 0,
  className = '',
  onClick,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  onClick?: () => void;
}) {
  const delay = Math.min(index, 8) * 0.025;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay, ease: [0.2, 0, 0, 1] }}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      onClick={onClick}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedBadge({
  badgeKey,
  symbol,
  colorHex,
  isBrilliant,
  isBlunder,
  left,
  top,
}: {
  badgeKey: string;
  symbol: string;
  colorHex: string;
  isBrilliant?: boolean;
  isBlunder?: boolean;
  left: string;
  top: string;
}) {
  return (
    <motion.div
      key={badgeKey}
      initial={isBlunder ? { scale: 0.5, x: -3 } : { scale: 0.3, opacity: 0 }}
      animate={
        isBlunder
          ? { scale: 1, opacity: 1, x: [0, -3, 3, -2, 2, 0] }
          : { scale: 1, opacity: 1, x: 0 }
      }
      exit={{ scale: 0.4, opacity: 0 }}
      transition={isBlunder ? { duration: 0.32 } : SPRING_POP}
      className="pointer-events-none absolute z-20 -translate-x-[78%] translate-y-[8%] flex items-center justify-center rounded-full text-[11px] font-extrabold shadow-lg border border-[#09100D]/70"
      style={{
        left,
        top,
        width: '24px',
        height: '24px',
        backgroundColor: colorHex,
        color: '#09100D',
        boxShadow: isBrilliant
          ? '0 0 0 4px rgba(45, 212, 191, 0.32), 0 4px 12px rgba(0,0,0,0.5)'
          : '0 4px 10px rgba(0,0,0,0.45)',
      }}
    >
      {symbol}
    </motion.div>
  );
}
