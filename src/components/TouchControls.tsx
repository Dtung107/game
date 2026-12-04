import React, { useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { Direction } from '../game/types';

interface DPadControlProps {
  onDirectionChange: (dir: Direction | null) => void;
  compact?: boolean;
}

export const DPadControl: React.FC<DPadControlProps> = ({
  onDirectionChange,
  compact = false,
}) => {
  const [activeDir, setActiveDir] = useState<Direction | null>(null);
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const resolveDirectionFromPoint = (clientX: number, clientY: number): Direction | null => {
    const el = dpadRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist < rect.width * 0.12) return null;

    if (Math.abs(dx) > Math.abs(dy)) {
      return dx < 0 ? 'left' : 'right';
    }
    return dy < 0 ? 'up' : 'down';
  };

  const updateDir = (next: Direction | null) => {
    setActiveDir(next);
    onDirectionChange(next);
  };

  const handleDpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const dir = resolveDirectionFromPoint(e.clientX, e.clientY);
    if (dir && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch {
        // ignore
      }
    }
    updateDir(dir);
  };

  const handleDpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    const dir = resolveDirectionFromPoint(e.clientX, e.clientY);
    if (dir !== activeDir) {
      updateDir(dir);
    }
  };

  const handleDpadPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    activePointerId.current = null;
    updateDir(null);
  };

  const padSize = compact ? 'w-34 h-34' : 'w-36 h-36 sm:w-40 sm:h-40';

  return (
    <div
      ref={dpadRef}
      role="group"
      aria-label="Phím điều hướng D-pad"
      onPointerDown={handleDpadPointerDown}
      onPointerMove={handleDpadPointerMove}
      onPointerUp={handleDpadPointerUpOrCancel}
      onPointerCancel={handleDpadPointerUpOrCancel}
      className={`relative ${padSize} touch-pad shrink-0 select-none`}
    >
      {/* Subtle circular console well */}
      <div className="absolute inset-0 rounded-full bg-[#151D18] border border-white/10 shadow-inner" />

      {/* Cross D-pad body */}
      <div className="absolute inset-2 grid grid-cols-3 grid-rows-3 pointer-events-none">
        {/* UP */}
        <div className="col-start-2 row-start-1 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-t-lg border-t-2 border-x-2 border-[#475569] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'up'
                ? 'bg-[#334155] translate-y-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-300'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 3L14 11H2L8 3Z" />
            </svg>
          </div>
        </div>

        {/* LEFT */}
        <div className="col-start-1 row-start-2 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-l-lg border-y-2 border-l-2 border-[#475569] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'left'
                ? 'bg-[#334155] translate-x-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-300'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
              <path d="M3 8L11 2V14L3 8Z" />
            </svg>
          </div>
        </div>

        {/* CENTER PIVOT */}
        <div className="col-start-2 row-start-2 bg-[#1E293B] flex items-center justify-center">
          <div className="w-4 h-4 rounded-full bg-[#0F172A] border border-[#334155]" />
        </div>

        {/* RIGHT */}
        <div className="col-start-3 row-start-2 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-r-lg border-y-2 border-r-2 border-[#475569] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'right'
                ? 'bg-[#334155] -translate-x-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-300'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
              <path d="M13 8L5 2V14L13 8Z" />
            </svg>
          </div>
        </div>

        {/* DOWN */}
        <div className="col-start-2 row-start-3 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-b-lg border-b-2 border-x-2 border-[#475569] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'down'
                ? 'bg-[#334155] -translate-y-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-300'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 13L14 5H2L8 13Z" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

interface BombWithMenuProps {
  onBombPress: () => void;
  onMenuPress: () => void;
  compact?: boolean;
}

export const BombWithMenu: React.FC<BombWithMenuProps> = ({
  onBombPress,
  onMenuPress,
  compact = false,
}) => {
  const [bombPressed, setBombPressed] = useState(false);

  const handleBombPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setBombPressed(true);
    if (navigator.vibrate) {
      try {
        navigator.vibrate(18);
      } catch {
        // ignore
      }
    }
    onBombPress();
  };

  const handleBombPointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setBombPressed(false);
  };

  const bombSize = compact ? 'w-22 h-22' : 'w-24 h-24 sm:w-26 sm:h-26';

  return (
    <div className="flex flex-col items-center gap-3 shrink-0 select-none">
      {/* Compact Menu Button directly above Bomb Button */}
      <button
        type="button"
        onClick={onMenuPress}
        aria-label="Mở menu game"
        className="flex items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-[#1B261F] hover:bg-[#243329] active:translate-y-0.5 px-3.5 py-2 text-xs font-bold tracking-wider text-slate-100 shadow-md transition-all cursor-pointer min-h-[40px]"
      >
        <Menu className="w-4 h-4 text-amber-300" />
        <span className="font-arcade">MENU</span>
      </button>

      {/* Tactile Arcade Bomb Button */}
      <button
        type="button"
        aria-label="Đặt bom"
        onPointerDown={handleBombPointerDown}
        onPointerUp={handleBombPointerEnd}
        onPointerLeave={handleBombPointerEnd}
        onPointerCancel={handleBombPointerEnd}
        className={`touch-pad ${bombSize} rounded-full border-4 border-[#7F1D1D] flex flex-col items-center justify-center shadow-[0_6px_0_#450A0A] transition-transform duration-75 select-none shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
          bombPressed
            ? 'bg-[#DC2626] translate-y-[4px] shadow-[0_2px_0_#450A0A]'
            : 'bg-[#EF4444] hover:bg-[#F87171]'
        }`}
      >
        <svg className="w-8 h-8 mb-0.5" viewBox="0 0 24 24" fill="none">
          <rect x="7" y="9" width="10" height="10" rx="4" fill="#111827" />
          <rect x="9" y="11" width="3" height="3" fill="#94A3B8" />
          <rect x="10" y="6" width="4" height="3" fill="#475569" />
          <rect x="13" y="4" width="3" height="2" fill="#F59E0B" />
          <rect x="16" y="2" width="3" height="3" fill="#FEF08A" />
        </svg>
        <span className="font-arcade text-xs font-bold tracking-wider text-white">
          ĐẶT BOM
        </span>
      </button>
    </div>
  );
};

interface TouchControlsProps {
  onDirectionChange: (dir: Direction | null) => void;
  onBombPress: () => void;
  onMenuPress: () => void;
  compact?: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onDirectionChange,
  onBombPress,
  onMenuPress,
  compact = false,
}) => {
  return (
    <div className="touch-pad flex w-full items-end justify-between px-4 sm:px-8 py-2.5 select-none">
      <BombWithMenu
        onBombPress={onBombPress}
        onMenuPress={onMenuPress}
        compact={compact}
      />
      <DPadControl onDirectionChange={onDirectionChange} compact={compact} />
    </div>
  );
};
