import React from 'react';
import {
  Gauge,
  Maximize2,
  Minimize2,
  Move,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ControlLayoutConfig } from '../game/controlLayout';
import {
  DIFFICULTY_CONFIG,
  DifficultyLevel,
  MapMode,
} from '../game/types';

interface SettingsModalProps {
  open: boolean;
  mapMode: MapMode;
  difficulty: DifficultyLevel;
  controlLayout: ControlLayoutConfig;
  onSelectMapMode: (mode: MapMode) => void;
  onSelectDifficulty: (level: DifficultyLevel) => void;
  onChangeScale: (scale: number) => void;
  onChangeOpacity: (opacity: number) => void;
  onOpenDragEditor: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  mapMode,
  difficulty,
  controlLayout,
  onSelectMapMode,
  onSelectDifficulty,
  onChangeScale,
  onChangeOpacity,
  onOpenDragEditor,
  onClose,
}) => {
  if (!open) return null;

  const difficultyLevels: DifficultyLevel[] = ['EASY', 'NORMAL', 'HARD'];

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-xl bg-[#131C16] border border-white/15 p-4 sm:p-5 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-amber-300 shrink-0" />
            <h2
              id="settings-modal-title"
              className="font-arcade text-lg sm:text-xl font-bold text-white"
            >
              CÀI ĐẶT GAME
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Map Mode Selection */}
        <div className="mt-4">
          <p className="text-xs font-arcade font-bold tracking-wider text-amber-300">
            CHẾ ĐỘ BẢN ĐỒ
          </p>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSelectMapMode('WIDE')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer ${
                mapMode === 'WIDE'
                  ? 'border-amber-400 bg-amber-400/15 shadow-md'
                  : 'border-white/15 bg-[#0D140F] hover:border-white/30'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-arcade text-sm font-bold text-white">
                  <Maximize2 className="w-4 h-4 text-amber-300 shrink-0" />
                  Bản đồ Rộng (31×13)
                </span>
                {mapMode === 'WIDE' && (
                  <span className="text-[10px] font-arcade font-bold text-amber-300">
                    ĐANG CHỌN
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Chuẩn NES cuộn ngang toàn màn hình, các nút bấm đè mờ ở góc.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectMapMode('COMPACT')}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer ${
                mapMode === 'COMPACT'
                  ? 'border-emerald-400 bg-emerald-500/15 shadow-md'
                  : 'border-white/15 bg-[#0D140F] hover:border-white/30'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-arcade text-sm font-bold text-white">
                  <Minimize2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Bản đồ Gọn (19×13)
                </span>
                {mapMode === 'COMPACT' && (
                  <span className="text-[10px] font-arcade font-bold text-emerald-300">
                    ĐANG CHỌN
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Hiển thị đầy đủ 100% bản đồ tràn viền trên-dưới ở giữa, mọi nút bấm và thông số nằm bên ngoài.
              </p>
            </button>
          </div>
        </div>

        {/* 2. Difficulty Selection */}
        <div className="mt-4 pt-3.5 border-t border-white/10">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-arcade font-bold tracking-wider text-rose-300">
              <Gauge className="w-4 h-4 text-rose-300 shrink-0" />
              ĐỘ KHÓ (DIFFICULTY)
            </p>
            <span className="text-[11px] text-slate-400">
              {DIFFICULTY_CONFIG[difficulty].description}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2">
            {difficultyLevels.map((level) => {
              const preset = DIFFICULTY_CONFIG[level];
              const active = difficulty === level;
              const activeClass =
                level === 'EASY'
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200 shadow-md'
                  : level === 'HARD'
                    ? 'border-rose-400 bg-rose-500/15 text-rose-200 shadow-md'
                    : 'border-amber-400 bg-amber-400/15 text-amber-200 shadow-md';

              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => onSelectDifficulty(level)}
                  className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? activeClass
                      : 'border-white/15 bg-[#0D140F] text-slate-200 hover:border-white/30'
                  }`}
                >
                  <span className="font-arcade text-xs sm:text-sm font-bold">
                    {preset.label}
                  </span>
                  <span className="mt-0.5 text-[11px] opacity-85">
                    {preset.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Touch Controls Size, Opacity & Position */}
        <div className="mt-4 pt-3.5 border-t border-white/10">
          <p className="text-xs font-arcade font-bold tracking-wider text-sky-300">
            PHÍM ĐIỀU KHIỂN CẢM ỨNG
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-300 font-medium">Cỡ nút:</span>
              <div className="flex items-center gap-1 rounded-lg bg-black/40 p-0.5">
                {scaleOptions.map((opt) => {
                  const active = Math.abs(controlLayout.scale - opt.value) < 0.02;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onChangeScale(opt.value)}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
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

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-300 font-medium">Độ mờ:</span>
              <div className="flex items-center gap-1 rounded-lg bg-black/40 p-0.5">
                {opacityOptions.map((opt) => {
                  const active =
                    Math.abs(controlLayout.opacity - opt.value) < 0.05;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onChangeOpacity(opt.value)}
                      className={`rounded-md px-2.5 py-1 font-mono-arcade font-semibold transition-colors cursor-pointer ${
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

          <button
            type="button"
            onClick={onOpenDragEditor}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/15 hover:bg-amber-400/25 py-2.5 text-xs sm:text-sm font-semibold text-amber-200 transition-colors cursor-pointer"
          >
            <Move className="w-4 h-4" />
            <span>Kéo thả vị trí phím</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 py-2.5 font-arcade text-sm font-bold text-slate-950 transition-colors cursor-pointer"
        >
          XONG
        </button>
      </div>
    </div>
  );
};
