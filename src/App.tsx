import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LogOut,
  Menu,
  Play,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { retroAudio } from './audio/retroAudio';
import { ApkInstallModal } from './components/ApkInstallModal';
import {
  BombWithMenu,
  DPadControl,
  TouchControls,
} from './components/TouchControls';
import { BombermanEngine } from './game/engine';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  Direction,
  HudSnapshot,
} from './game/types';
import { usePWAInstall } from './hooks/usePWAInstall';

declare global {
  interface Window {
    AndroidHost?: {
      exitApp: () => void;
    };
  }
}

const INITIAL_HUD: HudSnapshot = {
  status: 'TITLE',
  stage: 1,
  score: 0,
  highScore: 0,
  lives: 3,
  maxBombs: 1,
  activeBombs: 0,
  fireRange: 1,
  hasRemote: false,
  enemiesRemaining: 5,
  doorUnlocked: false,
  timeLeft: 200,
  stageClearBonus: 0,
};

function useIsLandscapeHandheld(): boolean {
  const [isLandscape, setIsLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight && window.innerHeight <= 580;
  });

  useEffect(() => {
    const check = () => {
      setIsLandscape(window.innerWidth > window.innerHeight && window.innerHeight <= 580);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  return isLandscape;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BombermanEngine | null>(null);

  const heldKeysRef = useRef<Set<string>>(new Set());
  const touchDirRef = useRef<Direction | null>(null);
  const bombQueuedRef = useRef<boolean>(false);
  const remoteDetonateQueuedRef = useRef<boolean>(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState<boolean>(() => retroAudio.isMuted());
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(false);

  const isLandscapeHandheld = useIsLandscapeHandheld();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleStartGame = useCallback(() => {
    setMenuOpen(false);
    engineRef.current?.startNewGame();
  }, []);

  const handleOpenMenu = useCallback(() => {
    const status = engineRef.current?.getStatus();
    if (status === 'PLAYING') {
      engineRef.current?.togglePause();
    }
    setMenuOpen(true);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setMenuOpen(false);
    if (engineRef.current?.getStatus() === 'PAUSED') {
      engineRef.current.togglePause();
    }
  }, []);

  const handleExitGame = useCallback(() => {
    setMenuOpen(false);
    if (window.AndroidHost?.exitApp) {
      window.AndroidHost.exitApp();
      return;
    }
    engineRef.current?.returnToTitle();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setMenuOpen(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    retroAudio.unlock();
    const nextMuted = retroAudio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleTouchDirection = useCallback((dir: Direction | null) => {
    retroAudio.unlock();
    touchDirRef.current = dir;
  }, []);

  const handleTouchBomb = useCallback(() => {
    retroAudio.unlock();
    const status = engineRef.current?.getStatus();
    if (status === 'PLAYING') {
      bombQueuedRef.current = true;
    }
  }, []);

  const handleTouchDetonate = useCallback(() => {
    retroAudio.unlock();
    const status = engineRef.current?.getStatus();
    if (status === 'PLAYING') {
      remoteDetonateQueuedRef.current = true;
    }
  }, []);

  // Initialize game engine & 60fps loop once
  useEffect(() => {
    const engine = new BombermanEngine((snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      const keys = heldKeysRef.current;
      const tDir = touchDirRef.current;

      const up = keys.has('ArrowUp') || keys.has('KeyW') || tDir === 'up';
      const down = keys.has('ArrowDown') || keys.has('KeyS') || tDir === 'down';
      const left = keys.has('ArrowLeft') || keys.has('KeyA') || tDir === 'left';
      const right = keys.has('ArrowRight') || keys.has('KeyD') || tDir === 'right';
      const bombJustPressed = bombQueuedRef.current;
      bombQueuedRef.current = false;
      const remoteDetonateJustPressed = remoteDetonateQueuedRef.current;
      remoteDetonateQueuedRef.current = false;

      engine.update(rawDt, {
        up,
        down,
        left,
        right,
        bombJustPressed,
        remoteDetonateJustPressed,
      });

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          engine.render(ctx);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      retroAudio.stopBgm();
    };
  }, []);

  // Keyboard & window blur bindings
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
      ) {
        e.preventDefault();
      }
      retroAudio.unlock();

      const status = engineRef.current?.getStatus();

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (status === 'PLAYING') {
          engineRef.current?.togglePause();
          setMenuOpen(true);
        } else if (status === 'PAUSED') {
          setMenuOpen(false);
          engineRef.current?.togglePause();
        } else {
          setMenuOpen((prev) => !prev);
        }
        return;
      }

      if (status === 'TITLE' || status === 'GAME_OVER') {
        if (!menuOpen && (e.code === 'Enter' || e.code === 'Space')) {
          engineRef.current?.startNewGame();
          return;
        }
      }

      if (status === 'PLAYING') {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyZ') {
          if (!e.repeat) {
            bombQueuedRef.current = true;
          }
        }
        if (
          e.code === 'KeyX' ||
          e.code === 'KeyE' ||
          e.code === 'ShiftLeft' ||
          e.code === 'ShiftRight'
        ) {
          if (!e.repeat) {
            remoteDetonateQueuedRef.current = true;
          }
        }
      }

      heldKeysRef.current.add(e.code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current.delete(e.code);
    };

    const clearInputs = () => {
      heldKeysRef.current.clear();
      touchDirRef.current = null;
      bombQueuedRef.current = false;
      remoteDetonateQueuedRef.current = false;
    };

    const handleVisibility = () => {
      if (document.hidden) {
        clearInputs();
        if (engineRef.current?.getStatus() === 'PLAYING') {
          engineRef.current.togglePause();
          setMenuOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [menuOpen]);

  return (
    <div className="relative flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#0B120E] text-white">
      {/* Full-Height Main Area (no top HUD bar; reaches top edge cleanly) */}
      <main
        className={`relative flex flex-1 min-h-0 w-full ${
          isLandscapeHandheld
            ? 'flex-row items-center justify-between'
            : 'items-center justify-center'
        }`}
      >
        {/* Left Edge Wing (Landscape Handheld): Menu, Kích nổ & Bomb Button flush left */}
        {isLandscapeHandheld && (
          <div className="flex h-full shrink-0 items-center justify-start px-3 sm:px-5">
            <BombWithMenu
              onBombPress={handleTouchBomb}
              onDetonatePress={handleTouchDetonate}
              onMenuPress={handleOpenMenu}
              hasRemote={hud.hasRemote}
              activeBombs={hud.activeBombs}
              compact
            />
          </div>
        )}

        {/* Center Playfield Viewport (Full screen height from top edge to bottom edge) */}
        <div
          className={`relative flex h-full min-w-0 items-center justify-center ${
            isLandscapeHandheld ? 'flex-1' : 'w-full p-1 sm:p-2'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className={`pixelated aspect-[15/13] bg-[#146625] shadow-2xl ${
              isLandscapeHandheld
                ? 'h-full max-h-full max-w-full w-auto border-x-2 border-[#3E4752]'
                : 'max-h-full max-w-full rounded-md border-2 border-[#3E4752]'
            }`}
          />

          {/* TITLE SCREEN OVERLAY */}
          {hud.status === 'TITLE' && !menuOpen && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/65 p-3 sm:p-4">
              <div className="w-full max-w-md text-center flex flex-col items-center">
                <svg
                  className={`${
                    isLandscapeHandheld ? 'w-10 h-10 mb-1.5' : 'w-16 h-16 sm:w-20 sm:h-20 mb-3'
                  } drop-shadow-[0_4px_0_rgba(0,0,0,0.6)]`}
                  viewBox="0 0 32 32"
                  shapeRendering="crispEdges"
                >
                  <rect x="13" y="2" width="6" height="3" fill="#EC4899" />
                  <rect x="9" y="5" width="14" height="2" fill="#0F172A" />
                  <rect x="7" y="7" width="18" height="11" fill="#F8FAFC" />
                  <rect x="6" y="8" width="1" height="9" fill="#0F172A" />
                  <rect x="25" y="8" width="1" height="9" fill="#0F172A" />
                  <rect x="10" y="9" width="12" height="7" fill="#FED7AA" />
                  <rect x="12" y="10" width="2" height="4" fill="#0F172A" />
                  <rect x="18" y="10" width="2" height="4" fill="#0F172A" />
                  <rect x="9" y="18" width="14" height="7" fill="#1D4ED8" />
                  <rect x="11" y="19" width="10" height="4" fill="#F8FAFC" />
                  <rect x="9" y="23" width="14" height="2" fill="#0F172A" />
                  <rect x="14" y="23" width="4" height="2" fill="#FACC15" />
                  <rect x="9" y="25" width="5" height="4" fill="#EC4899" />
                  <rect x="18" y="25" width="5" height="4" fill="#EC4899" />
                </svg>

                <h1
                  className={`font-arcade font-bold tracking-tight text-white drop-shadow-[0_3px_0_#14532D] text-balance ${
                    isLandscapeHandheld ? 'text-2xl' : 'text-3xl sm:text-5xl'
                  }`}
                >
                  BOMBERMAN 1985
                </h1>
                <p
                  className={`max-w-sm text-slate-200 leading-relaxed ${
                    isLandscapeHandheld ? 'mt-1 text-xs' : 'mt-2 text-xs sm:text-sm'
                  }`}
                >
                  Phá gạch tìm vật phẩm Bomb Up, Fire Up, tiêu diệt toàn bộ quái vật và mở cửa thoát hiểm.
                </p>

                <div
                  className={`flex flex-wrap items-center justify-center gap-2.5 ${
                    isLandscapeHandheld ? 'mt-3' : 'mt-5 gap-3'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className={`rounded-lg bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 font-arcade font-bold text-slate-950 shadow-[0_4px_0_#B45309] transition-all cursor-pointer whitespace-nowrap ${
                      isLandscapeHandheld
                        ? 'px-5 py-2 text-sm'
                        : 'px-7 py-3 text-sm sm:text-base'
                    }`}
                  >
                    BẮT ĐẦU CHƠI
                  </button>

                  {isInstallable && !isInstalled ? (
                    <button
                      type="button"
                      onClick={() => void install()}
                      className={`flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold text-white shadow-[0_4px_0_#065F46] transition-all cursor-pointer whitespace-nowrap ${
                        isLandscapeHandheld ? 'px-3.5 py-2 text-xs' : 'px-4 py-3 text-xs sm:text-sm'
                      }`}
                    >
                      <Smartphone className="w-4 h-4" />
                      Cài lên điện thoại
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowInstallModal(true)}
                      className={`flex items-center gap-2 rounded-lg bg-[#1C2820] hover:bg-[#25352A] border border-white/20 font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap ${
                        isLandscapeHandheld ? 'px-3.5 py-2 text-xs' : 'px-4 py-3 text-xs sm:text-sm'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 text-emerald-400" />
                      Cài ĐT / Xuất APK
                    </button>
                  )}
                </div>

                {hud.highScore > 0 && (
                  <p
                    className={`font-mono-arcade text-xs text-amber-300 ${
                      isLandscapeHandheld ? 'mt-2' : 'mt-4'
                    }`}
                  >
                    KỶ LỤC HIỆN TẠI: {hud.highScore}
                  </p>
                )}

                {!isLandscapeHandheld && (
                  <p className="mt-4 text-[11px] sm:text-xs text-slate-300">
                    Mũi tên / WASD Di chuyển · Space Đặt bom · X Kích nổ · Esc Mở menu
                  </p>
                )}
              </div>
            </div>
          )}

          {/* MENU / PAUSE MODAL (Triggered by MENU button above ĐẶT BOM or Esc) */}
          {menuOpen && (
            <div
              className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/80 p-3"
              role="dialog"
              aria-modal="true"
              aria-label="Menu trò chơi"
            >
              <div className="w-full max-w-xs rounded-xl bg-[#131C16] border border-white/15 p-4 sm:p-5 text-center shadow-2xl">
                <div className="flex items-center justify-center gap-2">
                  <Menu className="w-5 h-5 text-amber-300" />
                  <h2 className="font-arcade text-xl sm:text-2xl font-bold text-white">
                    MENU GAME
                  </h2>
                </div>

                <p className="mt-1.5 font-mono-arcade text-xs text-slate-300">
                  Màn {hud.stage} · Điểm {hud.score} · Mạng {hud.lives} · Quái {hud.enemiesRemaining}
                </p>

                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleCloseMenu}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 py-2.5 font-arcade text-sm font-bold text-slate-950 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Tiếp tục
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    {muted ? (
                      <>
                        <VolumeX className="w-4 h-4 text-rose-400" />
                        <span>Âm thanh: Đang tắt (Bật)</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4 text-emerald-400" />
                        <span>Âm thanh: Đang bật (Tắt)</span>
                      </>
                    )}
                  </button>

                  {hud.status !== 'TITLE' && (
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 py-2.5 text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Chơi lại từ đầu
                    </button>
                  )}

                  {hud.status !== 'TITLE' && window.AndroidHost?.exitApp && (
                    <button
                      type="button"
                      onClick={handleReturnToTitle}
                      className="w-full rounded-lg bg-white/10 hover:bg-white/15 py-2.5 text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
                    >
                      Màn hình chính
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleExitGame}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 py-2.5 text-sm font-bold text-rose-300 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Thoát game
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STAGE CLEAR OVERLAY */}
          {hud.status === 'STAGE_CLEAR' && !menuOpen && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/65 p-4 pointer-events-none">
              <div className="rounded-xl bg-[#131C16] border border-emerald-400/40 px-6 py-5 text-center shadow-2xl">
                <p className="font-arcade text-xs font-bold tracking-widest text-emerald-400">
                  QUA MÀN THÀNH CÔNG
                </p>
                <h2 className="mt-1 font-arcade text-xl sm:text-3xl font-bold text-white">
                  HOÀN THÀNH MÀN {hud.stage}
                </h2>
                <p className="mt-2 font-mono-arcade text-sm text-amber-300">
                  THƯỞNG THỜI GIAN: +{hud.stageClearBonus} ĐIỂM
                </p>
              </div>
            </div>
          )}

          {/* GAME OVER MODAL */}
          {hud.status === 'GAME_OVER' && !menuOpen && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/75 p-3">
              <div className="w-full max-w-xs rounded-xl bg-[#131C16] border border-rose-500/30 p-5 text-center shadow-2xl">
                <h2 className="font-arcade text-2xl sm:text-3xl font-bold text-rose-400">
                  KẾT THÚC
                </h2>
                <div className="mt-3 space-y-1 text-sm text-slate-300">
                  <p>
                    Màn đạt được:{' '}
                    <span className="font-mono-arcade font-bold text-white">{hud.stage}</span>
                  </p>
                  <p>
                    Tổng điểm:{' '}
                    <span className="font-mono-arcade font-bold text-amber-300">
                      {hud.score}
                    </span>
                  </p>
                  <p>
                    Kỷ lục:{' '}
                    <span className="font-mono-arcade font-bold text-emerald-400">
                      {hud.highScore}
                    </span>
                  </p>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 py-2.5 font-arcade text-sm font-bold text-slate-950 shadow-[0_4px_0_#B45309] transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    CHƠI LẠI
                  </button>
                  <button
                    type="button"
                    onClick={handleReturnToTitle}
                    className="w-full rounded-lg bg-white/10 hover:bg-white/15 py-2 text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
                  >
                    Màn hình chính
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Edge Wing (Landscape Handheld): D-Pad flush right */}
        {isLandscapeHandheld && (
          <div className="flex h-full shrink-0 items-center justify-end px-3 sm:px-5">
            <DPadControl onDirectionChange={handleTouchDirection} compact />
          </div>
        )}
      </main>

      {/* Bottom Touch Controls Deck (Portrait & Desktop) */}
      {!isLandscapeHandheld && (
        <section
          aria-label="Bộ điều khiển cảm ứng"
          className="shrink-0 border-t border-white/10 bg-[#0E1611] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="mx-auto max-w-2xl">
            <TouchControls
              onDirectionChange={handleTouchDirection}
              onBombPress={handleTouchBomb}
              onDetonatePress={handleTouchDetonate}
              onMenuPress={handleOpenMenu}
              hasRemote={hud.hasRemote}
              activeBombs={hud.activeBombs}
            />
          </div>
        </section>
      )}

      <ApkInstallModal
        open={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />
    </div>
  );
}
