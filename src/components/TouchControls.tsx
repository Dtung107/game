import React, { useRef, useState } from 'react';
import { Check, Menu, Move, RotateCcw, X } from 'lucide-react';
import {
  ControlId,
  ControlLayoutConfig,
  NormalizedPoint,
  getControlBounds,
  resolveControlCenter,
} from '../game/controlLayout';
import { Direction } from '../game/types';

export const DPAD_BASE_SIZE = 152;
export const BOMB_BASE_SIZE = 84;
export const DETONATE_BASE_SIZE = 68;

interface DPadControlProps {
  onDirectionChange: (dir: Direction | null) => void;
  disabled?: boolean;
}

export const DPadControl: React.FC<DPadControlProps> = ({
  onDirectionChange,
  disabled = false,
}) => {
  const [activeDir, setActiveDir] = useState<Direction | null>(null);
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);

  const resolveDirectionFromPoint = (
    clientX: number,
    clientY: number
  ): Direction | null => {
    const el = dpadRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist < rect.width * 0.11) return null;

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
    if (disabled) return;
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
    if (disabled || activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    const dir = resolveDirectionFromPoint(e.clientX, e.clientY);
    if (dir !== activeDir) {
      updateDir(dir);
    }
  };

  const handleDpadPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    activePointerId.current = null;
    updateDir(null);
  };

  return (
    <div
      ref={dpadRef}
      role="group"
      aria-label="Phím điều hướng D-pad"
      onPointerDown={handleDpadPointerDown}
      onPointerMove={handleDpadPointerMove}
      onPointerUp={handleDpadPointerUpOrCancel}
      onPointerCancel={handleDpadPointerUpOrCancel}
      className="relative w-[152px] h-[152px] touch-pad shrink-0 select-none"
    >
      <div className="absolute inset-0 rounded-full bg-[#0F1713]/90 border border-white/20 shadow-lg" />

      <div className="absolute inset-2 grid grid-cols-3 grid-rows-3 pointer-events-none">
        {/* UP */}
        <div className="col-start-2 row-start-1 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-t-lg border-t-2 border-x-2 border-[#64748B] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'up'
                ? 'bg-[#334155] translate-y-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-200'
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
            className={`w-full h-full rounded-l-lg border-y-2 border-l-2 border-[#64748B] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'left'
                ? 'bg-[#334155] translate-x-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-200'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
              <path d="M3 8L11 2V14L3 8Z" />
            </svg>
          </div>
        </div>

        {/* CENTER */}
        <div className="col-start-2 row-start-2 bg-[#1E293B] flex items-center justify-center">
          <div className="w-4 h-4 rounded-full bg-[#0F172A] border border-[#475569]" />
        </div>

        {/* RIGHT */}
        <div className="col-start-3 row-start-2 flex items-center justify-center">
          <div
            className={`w-full h-full rounded-r-lg border-y-2 border-r-2 border-[#64748B] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'right'
                ? 'bg-[#334155] -translate-x-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-200'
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
            className={`w-full h-full rounded-b-lg border-b-2 border-x-2 border-[#64748B] flex items-center justify-center transition-transform duration-75 ${
              activeDir === 'down'
                ? 'bg-[#334155] -translate-y-[1px] text-amber-300'
                : 'bg-[#1E293B] text-slate-200'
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

interface BombButtonProps {
  onBombPress: () => void;
  disabled?: boolean;
}

export const BombButton: React.FC<BombButtonProps> = ({
  onBombPress,
  disabled = false,
}) => {
  const [bombPressed, setBombPressed] = useState(false);

  const handleBombPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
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
    if (disabled) return;
    e.preventDefault();
    setBombPressed(false);
  };

  return (
    <button
      type="button"
      aria-label="Đặt bom"
      onPointerDown={handleBombPointerDown}
      onPointerUp={handleBombPointerEnd}
      onPointerLeave={handleBombPointerEnd}
      onPointerCancel={handleBombPointerEnd}
      className={`touch-pad w-[84px] h-[84px] rounded-full border-4 border-[#7F1D1D] flex flex-col items-center justify-center shadow-[0_5px_0_#450A0A] transition-transform duration-75 select-none shrink-0 cursor-pointer ${
        bombPressed
          ? 'bg-[#DC2626] translate-y-[4px] shadow-[0_1px_0_#450A0A]'
          : 'bg-[#EF4444] hover:bg-[#F87171]'
      }`}
    >
      <svg className="w-7 h-7 mb-0.5" viewBox="0 0 24 24" fill="none">
        <rect x="7" y="9" width="10" height="10" rx="4" fill="#111827" />
        <rect x="9" y="11" width="3" height="3" fill="#94A3B8" />
        <rect x="10" y="6" width="4" height="3" fill="#475569" />
        <rect x="13" y="4" width="3" height="2" fill="#F59E0B" />
        <rect x="16" y="2" width="3" height="3" fill="#FEF08A" />
      </svg>
      <span className="font-arcade text-[11px] font-bold tracking-wider text-white leading-none">
        ĐẶT BOM
      </span>
    </button>
  );
};

interface DetonateButtonProps {
  onDetonatePress: () => void;
  hasRemote: boolean;
  activeBombs: number;
  editing?: boolean;
}

export const DetonateButton: React.FC<DetonateButtonProps> = ({
  onDetonatePress,
  hasRemote,
  activeBombs,
  editing = false,
}) => {
  const [detonatePressed, setDetonatePressed] = useState(false);

  const handleDetonatePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (editing || !hasRemote) return;
    e.preventDefault();
    setDetonatePressed(true);
    if (navigator.vibrate) {
      try {
        navigator.vibrate(22);
      } catch {
        // ignore
      }
    }
    onDetonatePress();
  };

  const handleDetonatePointerEnd = (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (editing) return;
    e.preventDefault();
    setDetonatePressed(false);
  };

  const canDetonateNow = hasRemote && activeBombs > 0;

  return (
    <button
      type="button"
      disabled={!editing && !hasRemote}
      aria-label="Kích nổ bom"
      onPointerDown={handleDetonatePointerDown}
      onPointerUp={handleDetonatePointerEnd}
      onPointerLeave={handleDetonatePointerEnd}
      onPointerCancel={handleDetonatePointerEnd}
      className={`touch-pad w-[68px] h-[68px] rounded-full border-3 flex flex-col items-center justify-center gap-0.5 transition-transform duration-75 select-none shrink-0 ${
        !hasRemote && !editing
          ? 'border-dashed border-white/25 bg-[#0F1713]/85 text-slate-400 cursor-not-allowed opacity-75'
          : canDetonateNow
            ? `border-amber-300 bg-sky-500 text-slate-950 shadow-[0_4px_0_#0369A1] cursor-pointer ${
                detonatePressed
                  ? 'translate-y-[3px] shadow-[0_1px_0_#0369A1]'
                  : 'animate-pulse'
              }`
            : `border-sky-400/70 bg-sky-900/90 text-sky-100 shadow-[0_3px_0_#0C4A6E] cursor-pointer ${
                detonatePressed ? 'translate-y-[2px]' : ''
              }`
      }`}
    >
      <svg className="w-5 h-5" viewBox="0 0 16 16" fill="currentColor">
        <path d="M9.5 1L3 9h4.5L6.5 15L13 7H8.5L9.5 1Z" />
      </svg>
      <span className="font-arcade text-[10px] font-bold tracking-wide leading-none">
        KÍCH NỔ
      </span>
    </button>
  );
};

interface DraggableControlWrapperProps {
  id: ControlId;
  label: string;
  position: NormalizedPoint | null;
  defaultPositionStyle: React.CSSProperties;
  defaultOrigin: string;
  baseW: number;
  baseH: number;
  viewW: number;
  viewH: number;
  scale: number;
  opacity: number;
  safeTop?: number;
  editing: boolean;
  isActiveDrag: boolean;
  onDragStart: (id: ControlId) => void;
  onPositionChange: (id: ControlId, next: NormalizedPoint) => void;
  onDragEnd: () => void;
  children: React.ReactNode;
}

export const DraggableControlWrapper: React.FC<DraggableControlWrapperProps> = ({
  id,
  label,
  position,
  defaultPositionStyle,
  defaultOrigin,
  baseW,
  baseH,
  viewW,
  viewH,
  scale,
  opacity,
  safeTop = 40,
  editing,
  isActiveDrag,
  onDragStart,
  onPositionChange,
  onDragEnd,
  children,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const grabOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    grabOffsetRef.current = {
      x: e.clientX - centerX,
      y: e.clientY - centerY,
    };
    pointerIdRef.current = e.pointerId;
    el.setPointerCapture(e.pointerId);
    onDragStart(id);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editing || pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const rawCx = e.clientX - grabOffsetRef.current.x;
    const rawCy = e.clientY - grabOffsetRef.current.y;
    const bounds = getControlBounds(viewW, viewH, baseW, baseH, scale, safeTop);
    const cx = Math.max(bounds.minCx, Math.min(bounds.maxCx, rawCx));
    const cy = Math.max(bounds.minCy, Math.min(bounds.maxCy, rawCy));
    const nx =
      bounds.maxCx > bounds.minCx
        ? (cx - bounds.minCx) / (bounds.maxCx - bounds.minCx)
        : 0.5;
    const ny =
      bounds.maxCy > bounds.minCy
        ? (cy - bounds.minCy) / (bounds.maxCy - bounds.minCy)
        : 0.5;
    onPositionChange(id, { nx, ny });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editing || pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = null;
    onDragEnd();
  };

  let positionedStyle: React.CSSProperties;
  if (position) {
    const { cx, cy } = resolveControlCenter(
      position,
      viewW,
      viewH,
      baseW,
      baseH,
      scale,
      safeTop
    );
    positionedStyle = {
      left: `${cx}px`,
      top: `${cy}px`,
      transform: `translate(-50%, -50%) scale(${scale})`,
      transformOrigin: 'center center',
      opacity: editing ? Math.max(0.88, opacity) : opacity,
    };
  } else {
    positionedStyle = {
      ...defaultPositionStyle,
      transform: `scale(${scale})`,
      transformOrigin: defaultOrigin,
      opacity: editing ? Math.max(0.88, opacity) : opacity,
    };
  }

  return (
    <div
      ref={wrapperRef}
      style={positionedStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className={`absolute z-20 touch-pad select-none ${
        editing
          ? `cursor-grab active:cursor-grabbing rounded-full p-1 border-2 border-dashed ${
              isActiveDrag
                ? 'border-emerald-400 bg-emerald-500/15 z-30'
                : 'border-amber-400/90 bg-black/25'
            }`
          : ''
      }`}
    >
      {editing && (
        <div
          className={`absolute -top-6 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-arcade font-bold whitespace-nowrap pointer-events-none shadow ${
            isActiveDrag
              ? 'bg-emerald-400 text-slate-950'
              : 'bg-amber-400 text-slate-950'
          }`}
        >
          <Move className="w-2.5 h-2.5" />
          <span>{label}</span>
        </div>
      )}
      <div className={editing ? 'pointer-events-none' : ''}>{children}</div>
    </div>
  );
};

interface ControlLayoutToolbarProps {
  draft: ControlLayoutConfig;
  draggingLabel: string | null;
  onChangeScale: (scale: number) => void;
  onChangeOpacity: (opacity: number) => void;
  onReset: () => void;
  onCancel: () => void;
  onSave: () => void;
}

export const ControlLayoutToolbar: React.FC<ControlLayoutToolbarProps> = ({
  draft,
  draggingLabel,
  onChangeScale,
  onChangeOpacity,
  onReset,
  onCancel,
  onSave,
}) => {
  const scaleOptions = [
    { label: 'Nhỏ', value: 0.85 },
    { label: 'Vừa', value: 1.0 },
    { label: 'Lớn', value: 1.15 },
  ];
  const opacityOptions = [
    { label: '50%', value: 0.5 },
    { label: '70%', value: 0.7 },
    { label: '90%', value: 0.9 },
    { label: '100%', value: 1.0 },
  ];

  return (
    <div
      role="dialog"
      aria-label="Tùy chỉnh vị trí phím điều khiển"
      className="absolute top-2 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,640px)] rounded-xl border border-white/20 bg-[#131C16]/95 px-3 py-2.5 shadow-2xl select-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
          <Move className="w-4 h-4 shrink-0" />
          <span>
            {draggingLabel
              ? `Đang kéo: ${draggingLabel}`
              : 'Kéo thả D-pad, Đặt bom và Kích nổ tới vị trí vừa tay'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Mặc định
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            Hủy
          </button>
          <button
            type="button"
            onClick={onSave}
            className="flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 font-arcade text-xs font-bold text-slate-950 cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Lưu
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-white/10 pt-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-300 font-medium">Cỡ nút:</span>
          <div className="flex items-center gap-1 rounded-lg bg-black/40 p-0.5">
            {scaleOptions.map((opt) => {
              const active = Math.abs(draft.scale - opt.value) < 0.02;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChangeScale(opt.value)}
                  className={`rounded-md px-2 py-1 font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-300 font-medium">Độ mờ:</span>
          <div className="flex items-center gap-1 rounded-lg bg-black/40 p-0.5">
            {opacityOptions.map((opt) => {
              const active = Math.abs(draft.opacity - opt.value) < 0.05;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChangeOpacity(opt.value)}
                  className={`rounded-md px-2 py-1 font-mono-arcade font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface CornerMenuButtonProps {
  onMenuPress: () => void;
  dimmed?: boolean;
  solid?: boolean;
}

export const CornerMenuButton: React.FC<CornerMenuButtonProps> = ({
  onMenuPress,
  dimmed = false,
  solid = false,
}) => {
  return (
    <button
      type="button"
      onClick={dimmed ? undefined : onMenuPress}
      disabled={dimmed}
      aria-label="Mở menu game"
      className={`flex items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-[#121C16]/90 px-3 py-1.5 min-h-[38px] text-xs font-bold tracking-wider text-slate-100 shadow-md transition-all select-none ${
        dimmed
          ? 'opacity-40 border-dashed cursor-default'
          : solid
            ? 'opacity-100 hover:bg-[#1B2A21] active:translate-y-0.5 cursor-pointer'
            : 'opacity-70 hover:opacity-100 active:opacity-100 active:translate-y-0.5 cursor-pointer'
      }`}
    >
      <Menu className="w-4 h-4 text-amber-300" />
      <span className="font-arcade">MENU</span>
    </button>
  );
};
