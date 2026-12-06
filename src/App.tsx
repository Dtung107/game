import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Flame,
  FolderOpen,
  Footprints,
  Heart,
  LogOut,
  Menu,
  Play,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { retroAudio } from './audio/retroAudio';
import { ApkInstallModal } from './components/ApkInstallModal';
import { SettingsModal } from './components/SettingsModal';
import {
  BOMB_BASE_SIZE,
  BombButton,
  ControlLayoutToolbar,
  CornerMenuButton,
  DETONATE_BASE_SIZE,
  DPAD_BASE_SIZE,
  DPadControl,
  DetonateButton,
  DraggableControlWrapper,
} from './components/TouchControls';
import {
  ControlId,
  ControlLayoutConfig,
  NormalizedPoint,
  getDefaultControlLayout,
  loadControlLayout,
  loadDifficulty,
  loadMapMode,
  saveControlLayout,
  saveDifficulty,
  saveMapMode,
} from './game/controlLayout';
import { BombermanEngine } from './game/engine';
import {
  COMPACT_GRID_COLS,
  DIFFICULTY_CONFIG,
  DifficultyLevel,
  Direction,
  GRID_ROWS,
  HudSnapshot,
  MapMode,
  STAGE_TIME_SECONDS,
  SavedGameState,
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
  mapMode: 'WIDE',
  difficulty: 'NORMAL',
  stage: 1,
  isBonusStage: false,
  score: 0,
  highScore: 0,
  lives: 3,
  maxBombs: 1,
  activeBombs: 0,
  fireRange: 1,
  speedLevel: 1,
  hasRemote: false,
  hasWallPass: false,
  hasBombPass: false,
  hasFlamePass: false,
  hasSpeedBoot: false,
  hasPierceBomb: false,
  mysteryTime: 0,
  enemiesRemaining: 7,
  doorUnlocked: false,
  timeLeft: STAGE_TIME_SECONDS,
  pontanActive: false,
  stageClearBonus: 0,
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BombermanEngine | null>(null);
  const viewSizeRef = useRef<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 800,
    h: typeof window !== 'undefined' ? window.innerHeight : 400,
  });

  const heldKeysRef = useRef<Set<string>>(new Set());
  const touchDirRef = useRef<Direction | null>(null);
  const bombQueuedRef = useRef<boolean>(false);
  const remoteDetonateQueuedRef = useRef<boolean>(false);

  const [mapMode, setMapMode] = useState<MapMode>(() => loadMapMode());
  const mapModeRef = useRef<MapMode>(mapMode);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(() =>
    loadDifficulty()
  );
  const difficultyRef = useRef<DifficultyLevel>(difficulty);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initialDifficulty = loadDifficulty();
    return {
      ...INITIAL_HUD,
      mapMode: loadMapMode(),
      difficulty: initialDifficulty,
      timeLeft: DIFFICULTY_CONFIG[initialDifficulty].stageTimeSeconds,
    };
  });
  const [muted, setMuted] = useState<boolean>(() => retroAudio.isMuted());
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(false);
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(() =>
    BombermanEngine.loadSavedGame()
  );
  const [saveConfirmStage, setSaveConfirmStage] = useState<number | null>(null);
  const [viewSize, setViewSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 800,
    h: typeof window !== 'undefined' ? window.innerHeight : 400,
  }));
  const [compactCanvasBox, setCompactCanvasBox] = useState<{
    w: number;
    h: number;
  }>({ w: 480, h: 416 });
  const [controlLayout, setControlLayout] = useState<ControlLayoutConfig>(() =>
    loadControlLayout(loadMapMode())
  );
  const [customizingLayout, setCustomizingLayout] = useState<boolean>(false);
  const [draftLayout, setDraftLayout] = useState<ControlLayoutConfig>(
    controlLayout
  );
  const [activeDragId, setActiveDragId] = useState<ControlId | null>(null);

  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleStartGame = useCallback(() => {
    setMenuOpen(false);
    setSaveConfirmStage(null);
    engineRef.current?.startNewGame();
  }, []);

  const handleRestartCurrentStage = useCallback(() => {
    setMenuOpen(false);
    setSaveConfirmStage(null);
    engineRef.current?.restartCurrentStage();
  }, []);

  const handleSaveCurrentGame = useCallback(() => {
    const saved = engineRef.current?.saveCurrentStage();
    if (saved) {
      setSavedGame(saved);
      setSaveConfirmStage(saved.stage);
    }
  }, []);

  const handleResumeSavedGame = useCallback(() => {
    setMenuOpen(false);
    setSaveConfirmStage(null);
    engineRef.current?.resumeSavedGame(savedGame);
  }, [savedGame]);

  const handleOpenMenu = useCallback(() => {
    const status = engineRef.current?.getStatus();
    if (status === 'PLAYING') {
      engineRef.current?.togglePause();
    }
    setSaveConfirmStage(null);
    setSavedGame(BombermanEngine.loadSavedGame());
    setMenuOpen(true);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setMenuOpen(false);
    setSaveConfirmStage(null);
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

  const handleOpenSettings = useCallback(() => {
    const status = engineRef.current?.getStatus();
    if (status === 'PLAYING') {
      engineRef.current?.togglePause();
    }
    setMenuOpen(false);
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    if (engineRef.current?.getStatus() === 'PAUSED') {
      setMenuOpen(true);
    }
  }, []);

  const handleSelectMapMode = useCallback((mode: MapMode) => {
    saveMapMode(mode);
    mapModeRef.current = mode;
    setMapMode(mode);
    const nextLayout = loadControlLayout(mode);
    setControlLayout(nextLayout);
    setDraftLayout(nextLayout);
    engineRef.current?.setMapMode(mode);
  }, []);

  const handleSelectDifficulty = useCallback((level: DifficultyLevel) => {
    saveDifficulty(level);
    difficultyRef.current = level;
    setDifficulty(level);
    engineRef.current?.setDifficulty(level);
  }, []);

  const handleSettingsScaleChange = useCallback(
    (scale: number) => {
      setControlLayout((prev) => {
        const next = { ...prev, scale };
        saveControlLayout(next, mapMode);
        setDraftLayout(next);
        return next;
      });
    },
    [mapMode]
  );

  const handleSettingsOpacityChange = useCallback(
    (opacity: number) => {
      setControlLayout((prev) => {
        const next = { ...prev, opacity };
        saveControlLayout(next, mapMode);
        setDraftLayout(next);
        return next;
      });
    },
    [mapMode]
  );

  const handleOpenControlSettings = useCallback(() => {
    const status = engineRef.current?.getStatus();
    if (status === 'PLAYING') {
      engineRef.current?.togglePause();
    }
    setSettingsOpen(false);
    setMenuOpen(false);
    setDraftLayout(controlLayout);
    setActiveDragId(null);
    setCustomizingLayout(true);
  }, [controlLayout]);

  const handleSaveControlSettings = useCallback(() => {
    saveControlLayout(draftLayout, mapMode);
    setControlLayout(draftLayout);
    setCustomizingLayout(false);
    setActiveDragId(null);
    if (engineRef.current?.getStatus() === 'PAUSED') {
      setMenuOpen(true);
    }
  }, [draftLayout, mapMode]);

  const handleCancelControlSettings = useCallback(() => {
    setDraftLayout(controlLayout);
    setCustomizingLayout(false);
    setActiveDragId(null);
    if (engineRef.current?.getStatus() === 'PAUSED') {
      setMenuOpen(true);
    }
  }, [controlLayout]);

  const handleResetControlSettings = useCallback(() => {
    setDraftLayout(getDefaultControlLayout(mapMode));
  }, [mapMode]);

  const handleDraftPositionChange = useCallback(
    (id: ControlId, next: NormalizedPoint) => {
      setDraftLayout((prev) => ({
        ...prev,
        [id]: next,
      }));
    },
    []
  );

  const showGameplayHudAndControls =
    hud.status === 'PLAYING' ||
    hud.status === 'PAUSED' ||
    hud.status === 'STAGE_INTRO' ||
    hud.status === 'STAGE_CLEAR';

  const isCompactMode = mapMode === 'COMPACT';
  const isCompactLandscape = viewSize.w >= viewSize.h;

  // Resize canvas dynamically for either WIDE full-bleed or COMPACT 19:13 center frame
  useEffect(() => {
    mapModeRef.current = mapMode;
    const syncCanvasSize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      const vw = Math.max(240, Math.round(rect.width));
      const vh = Math.max(180, Math.round(rect.height));
      setViewSize((prev) =>
        prev.w === vw && prev.h === vh ? prev : { w: vw, h: vh }
      );

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (mapModeRef.current === 'COMPACT') {
        const host = canvasHostRef.current ?? container;
        const hostRect = host.getBoundingClientRect();
        const ratio = COMPACT_GRID_COLS / GRID_ROWS;
        let boxW = Math.max(120, hostRect.width);
        let boxH = boxW / ratio;
        if (boxH > hostRect.height) {
          boxH = Math.max(100, hostRect.height);
          boxW = boxH * ratio;
        }
        const cw = Math.max(120, Math.round(boxW));
        const ch = Math.max(100, Math.round(boxH));
        setCompactCanvasBox((prev) =>
          prev.w === cw && prev.h === ch ? prev : { w: cw, h: ch }
        );
        viewSizeRef.current = { w: cw, h: ch };
        const targetW = Math.round(cw * dpr);
        const targetH = Math.round(ch * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      } else {
        viewSizeRef.current = { w: vw, h: vh };
        const targetW = Math.round(vw * dpr);
        const targetH = Math.round(vh * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }
    };

    syncCanvasSize();
    const rafSync = requestAnimationFrame(syncCanvasSize);
    const ro = new ResizeObserver(syncCanvasSize);
    if (containerRef.current) {
      ro.observe(containerRef.current);
    }
    if (canvasHostRef.current) {
      ro.observe(canvasHostRef.current);
    }
    window.addEventListener('resize', syncCanvasSize);
    window.addEventListener('orientationchange', syncCanvasSize);
    return () => {
      cancelAnimationFrame(rafSync);
      ro.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('orientationchange', syncCanvasSize);
    };
  }, [mapMode, showGameplayHudAndControls, customizingLayout, isCompactLandscape]);

  // Initialize game engine & 60fps loop once
  useEffect(() => {
    const engine = new BombermanEngine(
      (snapshot) => {
        setHud(snapshot);
      },
      mapModeRef.current,
      difficultyRef.current
    );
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
          const { w, h } = viewSizeRef.current;
          engine.render(ctx, w, h);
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
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }
      retroAudio.unlock();

      const status = engineRef.current?.getStatus();

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (settingsOpen) {
          handleCloseSettings();
          return;
        }
        if (customizingLayout) {
          handleCancelControlSettings();
          return;
        }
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

      if (customizingLayout || settingsOpen) return;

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
  }, [
    menuOpen,
    settingsOpen,
    customizingLayout,
    handleCancelControlSettings,
    handleCloseSettings,
  ]);

  const activeLayout = customizingLayout ? draftLayout : controlLayout;
  const draggingLabel =
    activeDragId === 'dpad'
      ? 'Cụm D-pad'
      : activeDragId === 'bomb'
        ? 'Nút Đặt bom'
        : activeDragId === 'detonate'
          ? 'Nút Kích nổ'
          : null;

  const compactScale = isCompactLandscape
    ? Math.min(activeLayout.scale, viewSize.w < 720 ? 0.85 : 1.15)
    : Math.min(activeLayout.scale, viewSize.w < 380 ? 0.85 : 1.15);
  const effectiveScale = isCompactMode ? compactScale : activeLayout.scale;
  const controlSafeTop = isCompactMode && isCompactLandscape ? 10 : 40;
  const scaledDpadSize = Math.round(DPAD_BASE_SIZE * compactScale);
  const scaledBombSize = Math.round(BOMB_BASE_SIZE * compactScale);
  const scaledDetonateSize = Math.round(DETONATE_BASE_SIZE * compactScale);

  const hudContent = (
    <>
      {/* Left: TIME, SCORE, LEFT */}
      <div className="flex items-center gap-3 sm:gap-5 text-xs font-mono-arcade tabular-nums">
        <div className="flex items-center gap-1">
          <span className="font-arcade text-[10px] tracking-wider text-slate-300">
            TIME
          </span>
          <span
            className={`font-bold ${
              hud.pontanActive || hud.timeLeft <= 45
                ? 'text-rose-400 animate-pulse'
                : 'text-white'
            }`}
          >
            {String(hud.timeLeft).padStart(3, '0')}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <span className="font-arcade text-[10px] tracking-wider text-slate-300">
            SCORE
          </span>
          <span className="font-bold text-amber-300">
            {String(hud.score).padStart(6, '0')}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
          <span className="font-arcade text-[10px] text-slate-300 hidden sm:inline">
            LEFT
          </span>
          <span className="font-bold text-white">{hud.lives}</span>
        </div>
      </div>

      {/* Right: Stage / Monsters + Owned Power-up Icons */}
      <div className="flex items-center gap-2 sm:gap-3 text-[11px] font-mono-arcade tabular-nums">
        {hud.isBonusStage ? (
          <span className="font-arcade font-bold text-amber-300 tracking-wider">
            BONUS
          </span>
        ) : (
          <span className="font-arcade font-bold text-emerald-300 tracking-wider">
            MÀN {hud.stage}
          </span>
        )}

        {!hud.isBonusStage && (
          <span
            className={`hidden xs:inline font-bold ${
              hud.doorUnlocked ? 'text-emerald-400' : 'text-rose-300'
            }`}
          >
            {hud.doorUnlocked ? 'CỬA MỞ' : `QUÁI ${hud.enemiesRemaining}`}
          </span>
        )}

        <div className="flex items-center gap-1.5 border-l border-white/15 pl-2">
          <span
            className="flex items-center gap-0.5 text-sky-300"
            title="Số bom"
          >
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-200 border border-slate-900" />
            <span>{hud.isBonusStage ? '∞' : hud.maxBombs}</span>
          </span>

          <span
            className="flex items-center gap-0.5 text-orange-400"
            title="Độ dài tia lửa"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{hud.fireRange}</span>
          </span>

          {hud.speedLevel > 1 && (
            <span
              className="flex items-center gap-0.5 text-cyan-300"
              title="Tốc độ"
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>{hud.speedLevel}</span>
            </span>
          )}

          {hud.hasRemote && (
            <span title="Kích nổ từ xa" className="text-sky-400">
              <Zap className="w-3.5 h-3.5 fill-sky-400" />
            </span>
          )}

          {hud.hasWallPass && (
            <span
              title="Đi xuyên gạch"
              className="px-1 rounded bg-purple-500/35 text-purple-200 font-arcade text-[9px] font-bold"
            >
              GẠCH
            </span>
          )}

          {hud.hasSpeedBoot && (
            <span
              title="Giày tăng tốc"
              className="px-1 rounded bg-amber-500/35 text-amber-200 font-arcade text-[9px] font-bold"
            >
              GIÀY
            </span>
          )}

          {hud.hasBombPass && (
            <span
              title="Đi xuyên bom"
              className="px-1 rounded bg-cyan-500/35 text-cyan-200 font-arcade text-[9px] font-bold"
            >
              BOM
            </span>
          )}

          {hud.hasPierceBomb && (
            <span
              title="Bom xuyên tường"
              className="px-1 rounded bg-rose-500/35 text-rose-200 font-arcade text-[9px] font-bold"
            >
              X.TƯỜNG
            </span>
          )}

          {hud.hasFlamePass && (
            <span title="Miễn nhiễm lửa" className="text-blue-400">
              <Shield className="w-3.5 h-3.5 fill-blue-400/40" />
            </span>
          )}

          {hud.mysteryTime > 0 && (
            <span className="flex items-center gap-0.5 text-pink-300 font-bold animate-pulse">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{hud.mysteryTime}s</span>
            </span>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div
      ref={containerRef}
      className="relative h-[100dvh] w-[100dvw] overflow-hidden bg-[#0A160D] text-white select-none flex flex-col"
    >
      {isCompactMode ? (
        <>
          {/* COMPACT PORTRAIT ONLY: Slim top HUD bar */}
          {(showGameplayHudAndControls || customizingLayout) &&
            !isCompactLandscape && (
              <header
                aria-label="Thông số màn chơi"
                className="relative z-10 h-7 shrink-0 bg-black/85 border-b border-white/15 px-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] flex items-center justify-between gap-2 pointer-events-none"
              >
                {hudContent}
              </header>
            )}

          {/* COMPACT PLAYFIELD + OUTSIDE WING RESERVES */}
          {showGameplayHudAndControls || customizingLayout ? (
            isCompactLandscape ? (
              <main className="flex-1 min-h-0 w-full flex flex-row items-stretch justify-between gap-1.5 pl-[max(0.375rem,env(safe-area-inset-left))] pr-[max(0.375rem,env(safe-area-inset-right))] py-0">
                {/* Left Wing: MENU top + reserved space for Detonate & Bomb */}
                <div
                  className="shrink-0 flex flex-col items-center justify-between py-1.5"
                  style={{ width: Math.max(84, scaledBombSize) }}
                >
                  <CornerMenuButton
                    onMenuPress={handleOpenMenu}
                    dimmed={customizingLayout}
                    solid
                  />
                  <div
                    aria-hidden="true"
                    style={{
                      width: scaledBombSize,
                      height: scaledBombSize + scaledDetonateSize + 8,
                    }}
                  />
                </div>

                {/* Center Full 19x13 Map: flush top & bottom edges (tràn viền) */}
                <div
                  ref={canvasHostRef}
                  className="flex-1 min-w-0 min-h-0 flex items-center justify-center"
                >
                  <div
                    className="relative border-x border-white/20 shadow-[0_0_24px_rgba(0,0,0,0.65)] overflow-hidden bg-[#146625]"
                    style={{
                      width: compactCanvasBox.w,
                      height: compactCanvasBox.h,
                    }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="block w-full h-full pixelated"
                    />
                  </div>
                </div>

                {/* Right Wing: Shrunken Game Progress HUD top + reserved space for D-Pad */}
                <div
                  className="shrink-0 flex flex-col items-center justify-between py-1.5"
                  style={{ width: Math.max(132, scaledDpadSize) }}
                >
                  {/* Compact Mini HUD outside map */}
                  <aside
                    aria-label="Thông số màn chơi"
                    className="w-full rounded-lg bg-black/75 border border-white/15 px-2 py-1.5 font-mono-arcade tabular-nums text-[10px] leading-tight space-y-1 pointer-events-none"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-arcade font-bold tracking-wider ${
                          hud.isBonusStage ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {hud.isBonusStage ? 'BONUS' : `MÀN ${hud.stage}`}
                      </span>
                      {!hud.isBonusStage && (
                        <span
                          className={`font-bold ${
                            hud.doorUnlocked ? 'text-emerald-400' : 'text-rose-300'
                          }`}
                        >
                          {hud.doorUnlocked ? 'CỬA MỞ' : `QUÁI ${hud.enemiesRemaining}`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span>
                        <span className="text-slate-400">TIME </span>
                        <span
                          className={`font-bold ${
                            hud.pontanActive || hud.timeLeft <= 45
                              ? 'text-rose-400 animate-pulse'
                              : 'text-white'
                          }`}
                        >
                          {String(hud.timeLeft).padStart(3, '0')}
                        </span>
                      </span>
                      <span className="flex items-center gap-0.5 font-bold text-white">
                        <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
                        <span>LEFT {hud.lives}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span className="text-slate-400">SCORE</span>
                      <span className="font-bold text-amber-300">
                        {String(hud.score).padStart(6, '0')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-1">
                      <span className="flex items-center gap-0.5 text-sky-300">
                        <span className="inline-block w-2 h-2 rounded-full bg-slate-200 border border-slate-900" />
                        <span>{hud.isBonusStage ? '∞' : hud.maxBombs}</span>
                      </span>
                      <span className="flex items-center gap-0.5 text-orange-400">
                        <Flame className="w-3 h-3" />
                        <span>{hud.fireRange}</span>
                      </span>
                      {hud.speedLevel > 1 && (
                        <span className="flex items-center gap-0.5 text-cyan-300">
                          <Footprints className="w-3 h-3" />
                          <span>{hud.speedLevel}</span>
                        </span>
                      )}
                      {hud.hasRemote && (
                        <Zap className="w-3 h-3 text-sky-400 fill-sky-400" />
                      )}
                      {hud.hasWallPass && (
                        <span className="px-1 rounded bg-purple-500/35 text-purple-200 font-arcade text-[8px] font-bold">
                          GẠCH
                        </span>
                      )}
                      {hud.hasSpeedBoot && (
                        <span className="px-1 rounded bg-amber-500/35 text-amber-200 font-arcade text-[8px] font-bold">
                          GIÀY
                        </span>
                      )}
                      {hud.hasBombPass && (
                        <span className="px-1 rounded bg-cyan-500/35 text-cyan-200 font-arcade text-[8px] font-bold">
                          BOM
                        </span>
                      )}
                      {hud.hasPierceBomb && (
                        <span className="px-1 rounded bg-rose-500/35 text-rose-200 font-arcade text-[8px] font-bold">
                          X.TƯỜNG
                        </span>
                      )}
                      {hud.hasFlamePass && (
                        <span className="w-3 h-3 text-blue-400 fill-blue-400/40 inline-flex items-center">
                          <Shield className="w-3 h-3 text-blue-400 fill-blue-400/40" />
                        </span>
                      )}
                      {hud.mysteryTime > 0 && (
                        <span className="flex items-center gap-0.5 text-pink-300 font-bold animate-pulse">
                          <Sparkles className="w-3 h-3" />
                          <span>{hud.mysteryTime}s</span>
                        </span>
                      )}
                    </div>
                  </aside>

                  <div
                    aria-hidden="true"
                    style={{ width: scaledDpadSize, height: scaledDpadSize }}
                  />
                </div>
              </main>
            ) : (
              /* Portrait Compact Layout: Top Menu, Center Full 19x13 Map, Reserved Bottom Deck */
              <main className="flex-1 min-h-0 w-full flex flex-col items-stretch justify-between gap-1.5 px-1.5 py-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                <div className="shrink-0 flex items-center justify-between px-1">
                  <CornerMenuButton
                    onMenuPress={handleOpenMenu}
                    dimmed={customizingLayout}
                    solid
                  />
                  <span className="font-arcade text-[10px] tracking-wider text-emerald-300/80">
                    BẢN ĐỒ GỌN 19×13
                  </span>
                </div>

                <div
                  ref={canvasHostRef}
                  className="flex-1 min-w-0 min-h-0 flex items-center justify-center"
                >
                  <div
                    className="relative border border-white/20 shadow-[0_0_24px_rgba(0,0,0,0.65)] overflow-hidden bg-[#146625]"
                    style={{
                      width: compactCanvasBox.w,
                      height: compactCanvasBox.h,
                    }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="block w-full h-full pixelated"
                    />
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="shrink-0"
                  style={{ height: Math.max(scaledDpadSize, scaledBombSize) }}
                />
              </main>
            )
          ) : (
            /* TITLE / GAME_OVER background canvas in COMPACT mode */
            <div
              ref={canvasHostRef}
              className="flex-1 min-w-0 min-h-0 flex items-center justify-center p-0"
            >
              <div
                className="relative border-x border-white/15 overflow-hidden bg-[#146625]"
                style={{
                  width: compactCanvasBox.w,
                  height: compactCanvasBox.h,
                }}
              >
                <canvas
                  ref={canvasRef}
                  className="block w-full h-full pixelated"
                />
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* WIDE MODE: 100% Fullscreen HTML5 Canvas */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 block h-full w-full pixelated"
          />

          {/* SLIM TOP HUD BAR OVERLAID */}
          {showGameplayHudAndControls && !customizingLayout && (
            <header
              aria-label="Thông số màn chơi"
              className="absolute top-0 inset-x-0 z-10 h-8 bg-black/75 border-b border-white/15 px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex items-center justify-between gap-2 pointer-events-none"
            >
              {hudContent}
            </header>
          )}

          {/* Compact MENU button at top-left corner in WIDE mode */}
          {(showGameplayHudAndControls || customizingLayout) && (
            <div className="absolute top-10 left-[max(0.75rem,env(safe-area-inset-left))] z-20">
              <CornerMenuButton
                onMenuPress={handleOpenMenu}
                dimmed={customizingLayout}
              />
            </div>
          )}
        </>
      )}

      {/* LAYOUT EDIT MODE SCRIM & GUIDE (Applies to ALL Map Modes) */}
      {customizingLayout && (
        <>
          <div className="absolute inset-0 z-15 bg-black/45 pointer-events-none" />
          <div className="absolute inset-y-0 left-1/2 w-px border-l border-dashed border-white/15 z-15 pointer-events-none" />
          <div className="absolute inset-x-0 top-1/2 h-px border-t border-dashed border-white/15 z-15 pointer-events-none" />
          <ControlLayoutToolbar
            draft={draftLayout}
            draggingLabel={draggingLabel}
            onChangeScale={(scale) =>
              setDraftLayout((prev) => ({ ...prev, scale }))
            }
            onChangeOpacity={(opacity) =>
              setDraftLayout((prev) => ({ ...prev, opacity }))
            }
            onReset={handleResetControlSettings}
            onCancel={handleCancelControlSettings}
            onSave={handleSaveControlSettings}
          />
        </>
      )}

      {/* DRAGGABLE TOUCH CONTROLS (Applies to BOTH WIDE & COMPACT Map Modes) */}
      {(showGameplayHudAndControls || customizingLayout) && (
        <>
          {/* Draggable ĐẶT BOM */}
          <DraggableControlWrapper
            id="bomb"
            label="ĐẶT BOM"
            position={activeLayout.bomb}
            defaultPositionStyle={
              isCompactMode
                ? isCompactLandscape
                  ? {
                      left: 'max(0.375rem, env(safe-area-inset-left))',
                      bottom: 'max(0.375rem, env(safe-area-inset-bottom))',
                    }
                  : {
                      left: '0.625rem',
                      bottom: 'max(0.5rem, env(safe-area-inset-bottom))',
                    }
                : {
                    left: 'max(0.75rem, env(safe-area-inset-left))',
                    bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                  }
            }
            defaultOrigin="bottom left"
            baseW={BOMB_BASE_SIZE}
            baseH={BOMB_BASE_SIZE}
            viewW={viewSize.w}
            viewH={viewSize.h}
            scale={effectiveScale}
            opacity={activeLayout.opacity}
            safeTop={controlSafeTop}
            editing={customizingLayout}
            isActiveDrag={activeDragId === 'bomb'}
            onDragStart={setActiveDragId}
            onPositionChange={handleDraftPositionChange}
            onDragEnd={() => setActiveDragId(null)}
          >
            <BombButton
              onBombPress={handleTouchBomb}
              disabled={customizingLayout}
            />
          </DraggableControlWrapper>

          {/* Draggable KÍCH NỔ */}
          <DraggableControlWrapper
            id="detonate"
            label="KÍCH NỔ"
            position={activeLayout.detonate}
            defaultPositionStyle={
              isCompactMode
                ? isCompactLandscape
                  ? {
                      left: `calc(max(0.375rem, env(safe-area-inset-left)) + ${Math.round(
                        ((BOMB_BASE_SIZE - DETONATE_BASE_SIZE) *
                          effectiveScale) /
                          2
                      )}px)`,
                      bottom: `calc(max(0.375rem, env(safe-area-inset-bottom)) + ${Math.round(
                        BOMB_BASE_SIZE * effectiveScale + 8
                      )}px)`,
                    }
                  : {
                      left: `calc(0.625rem + ${Math.round(
                        BOMB_BASE_SIZE * effectiveScale + 10
                      )}px)`,
                      bottom: 'max(0.5rem, env(safe-area-inset-bottom))',
                    }
                : {
                    left: `calc(max(0.75rem, env(safe-area-inset-left)) + ${Math.round(
                      BOMB_BASE_SIZE * effectiveScale + 12
                    )}px)`,
                    bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                  }
            }
            defaultOrigin="bottom left"
            baseW={DETONATE_BASE_SIZE}
            baseH={DETONATE_BASE_SIZE}
            viewW={viewSize.w}
            viewH={viewSize.h}
            scale={effectiveScale}
            opacity={activeLayout.opacity}
            safeTop={controlSafeTop}
            editing={customizingLayout}
            isActiveDrag={activeDragId === 'detonate'}
            onDragStart={setActiveDragId}
            onPositionChange={handleDraftPositionChange}
            onDragEnd={() => setActiveDragId(null)}
          >
            <DetonateButton
              onDetonatePress={handleTouchDetonate}
              hasRemote={hud.hasRemote}
              activeBombs={hud.activeBombs}
              editing={customizingLayout}
            />
          </DraggableControlWrapper>

          {/* Draggable D-PAD */}
          <DraggableControlWrapper
            id="dpad"
            label="D-PAD"
            position={activeLayout.dpad}
            defaultPositionStyle={
              isCompactMode
                ? isCompactLandscape
                  ? {
                      right: 'max(0.375rem, env(safe-area-inset-right))',
                      bottom: 'max(0.375rem, env(safe-area-inset-bottom))',
                    }
                  : {
                      right: '0.625rem',
                      bottom: 'max(0.5rem, env(safe-area-inset-bottom))',
                    }
                : {
                    right: 'max(0.75rem, env(safe-area-inset-right))',
                    bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                  }
            }
            defaultOrigin="bottom right"
            baseW={DPAD_BASE_SIZE}
            baseH={DPAD_BASE_SIZE}
            viewW={viewSize.w}
            viewH={viewSize.h}
            scale={effectiveScale}
            opacity={activeLayout.opacity}
            safeTop={controlSafeTop}
            editing={customizingLayout}
            isActiveDrag={activeDragId === 'dpad'}
            onDragStart={setActiveDragId}
            onPositionChange={handleDraftPositionChange}
            onDragEnd={() => setActiveDragId(null)}
          >
            <DPadControl
              onDirectionChange={handleTouchDirection}
              disabled={customizingLayout}
            />
          </DraggableControlWrapper>
        </>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.status === 'TITLE' &&
        !menuOpen &&
        !customizingLayout &&
        !settingsOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-black/65 p-4">
          <div className="w-full max-w-md text-center flex flex-col items-center">
            <svg
              className="w-14 h-14 sm:w-18 sm:h-18 mb-2 drop-shadow-[0_4px_0_rgba(0,0,0,0.65)]"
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

            <h1 className="font-arcade text-3xl sm:text-5xl font-bold tracking-tight text-white drop-shadow-[0_3px_0_#14532D]">
              BOMBERMAN 1985
            </h1>
            <p className="mt-1.5 max-w-sm text-xs sm:text-sm text-slate-200 leading-relaxed">
              {isCompactMode
                ? 'Chế độ Bản đồ Gọn 19×13 tràn viền trên-dưới · Hiển thị trọn bản đồ · Nút bấm nằm ngoài khung game.'
                : 'Phiên bản NES 31×13 cuộn ngang chuẩn gốc · 10 vật phẩm · Quái vật & Màn Thưởng mỗi 5 màn.'}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {savedGame && (
                <button
                  type="button"
                  onClick={handleResumeSavedGame}
                  className="flex items-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:translate-y-0.5 px-5 py-2.5 font-arcade text-sm sm:text-base font-bold text-slate-950 shadow-[0_4px_0_#047857] transition-all cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  TIẾP TỤC MÀN {savedGame.stage}
                </button>
              )}

              <button
                type="button"
                onClick={handleStartGame}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 px-6 py-2.5 font-arcade text-sm sm:text-base font-bold text-slate-950 shadow-[0_4px_0_#B45309] transition-all cursor-pointer whitespace-nowrap"
              >
                {savedGame ? 'CHƠI TỪ ĐẦU' : 'BẮT ĐẦU CHƠI'}
              </button>

              {isInstallable && !isInstalled ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_4px_0_#065F46] transition-all cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4" />
                  Cài lên điện thoại
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowInstallModal(true)}
                  className="flex items-center gap-2 rounded-lg bg-[#1C2820] hover:bg-[#25352A] border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  Cài ĐT / Xuất APK
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenSettings}
                className="flex items-center gap-2 rounded-lg bg-[#1C2820] hover:bg-[#25352A] border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-300" />
                Cài đặt
              </button>
            </div>

            {hud.highScore > 0 && (
              <p className="mt-3 font-mono-arcade text-xs text-amber-300">
                KỶ LỤC HIỆN TẠI: {hud.highScore}
              </p>
            )}

            <p className="mt-2.5 hidden sm:block text-xs text-slate-300">
              Mũi tên / WASD Di chuyển · Space Đặt bom · X Kích nổ · Esc Mở menu
            </p>
          </div>
        </div>
      )}

      {/* STAGE INTRO BANNER */}
      {hud.status === 'STAGE_INTRO' && !menuOpen && (
        <div className="absolute inset-0 z-25 flex items-center justify-center bg-black/80 pointer-events-none">
          <div className="text-center px-6 py-4">
            <p className="font-arcade text-xs tracking-widest text-amber-300">
              {hud.isBonusStage ? 'MÀN THƯỞNG ĐẶC BIỆT' : 'CHUẨN BỊ'}
            </p>
            <h2 className="mt-1 font-arcade text-3xl sm:text-5xl font-bold text-white tracking-wider">
              {hud.isBonusStage ? 'BONUS STAGE!' : `MÀN ${hud.stage}`}
            </h2>
            <p className="mt-2 font-mono-arcade text-xs sm:text-sm text-emerald-300">
              {hud.isBonusStage
                ? 'BOM KHÔNG GIỚI HẠN · BẤT TỬ · 35 GIÂY!'
                : 'TIÊU DIỆT QUÁI & TÌM CỬA THOÁT HIỂM'}
            </p>
          </div>
        </div>
      )}

      {/* MENU / PAUSE MODAL */}
      {menuOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/80 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Menu trò chơi"
        >
          <div className="w-full max-w-sm max-h-[94dvh] overflow-y-auto rounded-xl bg-[#131C16] border border-white/15 p-4 text-center shadow-2xl">
            <div className="flex items-center justify-center gap-2">
              <Menu className="w-5 h-5 text-amber-300" />
              <h2 className="font-arcade text-lg sm:text-xl font-bold text-white">
                MENU GAME
              </h2>
            </div>

            <p className="mt-1 font-mono-arcade text-xs text-slate-300">
              {hud.isBonusStage ? 'Bonus' : `Màn ${hud.stage}`} · Điểm {hud.score} · Mạng{' '}
              {hud.lives} · {isCompactMode ? 'Gọn 19×13' : 'Rộng 31×13'}
            </p>

            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleCloseMenu}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 py-2.5 font-arcade text-sm font-bold text-slate-950 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Tiếp tục
              </button>

              {hud.status !== 'TITLE' && (
                <div
                  className={`grid gap-2 ${
                    savedGame ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleSaveCurrentGame}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 px-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      saveConfirmStage === hud.stage
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                        : 'border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                    }`}
                  >
                    {saveConfirmStage === hud.stage ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Đã lưu Màn {hud.stage}!</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4 shrink-0" />
                        <span>Lưu (Màn {hud.stage})</span>
                      </>
                    )}
                  </button>

                  {savedGame && (
                    <button
                      type="button"
                      onClick={handleResumeSavedGame}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 py-2 px-2 text-xs sm:text-sm font-semibold text-sky-200 transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4 shrink-0" />
                      <span>Mở lưu (Màn {savedGame.stage})</span>
                    </button>
                  )}
                </div>
              )}

              {hud.status !== 'TITLE' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleRestartCurrentStage}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 py-2 px-2 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Chơi lại Màn {hud.stage}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 py-2 px-2 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Chơi lại từ đầu</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 py-2 px-2 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  {muted ? (
                    <>
                      <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>Âm thanh: Tắt</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Âm thanh: Bật</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleOpenSettings}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 py-2 px-2 text-xs sm:text-sm font-semibold text-amber-200 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Cài đặt</span>
                </button>
              </div>

              {hud.status !== 'TITLE' && window.AndroidHost?.exitApp && (
                <button
                  type="button"
                  onClick={handleReturnToTitle}
                  className="w-full rounded-lg bg-white/10 hover:bg-white/15 py-2 text-xs sm:text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
                >
                  Màn hình chính
                </button>
              )}

              <button
                type="button"
                onClick={handleExitGame}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 py-2 text-xs sm:text-sm font-bold text-rose-300 transition-colors cursor-pointer"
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
        <div className="absolute inset-0 z-25 flex items-center justify-center bg-black/65 p-4 pointer-events-none">
          <div className="rounded-xl bg-[#131C16] border border-emerald-400/40 px-6 py-5 text-center shadow-2xl">
            <p className="font-arcade text-xs font-bold tracking-widest text-emerald-400">
              {hud.isBonusStage ? 'KẾT THÚC MÀN THƯỞNG' : 'QUA MÀN THÀNH CÔNG'}
            </p>
            <h2 className="mt-1 font-arcade text-xl sm:text-3xl font-bold text-white">
              {hud.isBonusStage
                ? 'HOÀN THÀNH BONUS!'
                : `HOÀN THÀNH MÀN ${hud.stage}`}
            </h2>
            <p className="mt-2 font-mono-arcade text-sm text-amber-300">
              THƯỞNG: +{hud.stageClearBonus} ĐIỂM
            </p>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.status === 'GAME_OVER' && !menuOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-black/75 p-3">
          <div className="w-full max-w-xs rounded-xl bg-[#131C16] border border-rose-500/30 p-5 text-center shadow-2xl">
            <h2 className="font-arcade text-2xl sm:text-3xl font-bold text-rose-400">
              KẾT THÚC
            </h2>
            <div className="mt-3 space-y-1 text-sm text-slate-300">
              <p>
                Màn đạt được:{' '}
                <span className="font-mono-arcade font-bold text-white">
                  {hud.stage}
                </span>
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
                onClick={handleRestartCurrentStage}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 hover:bg-amber-300 py-2.5 font-arcade text-sm font-bold text-slate-950 shadow-[0_4px_0_#B45309] transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                CHƠI LẠI MÀN {hud.stage}
              </button>
              <button
                type="button"
                onClick={handleStartGame}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 py-2 text-sm font-semibold text-slate-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Chơi lại từ đầu (Màn 1)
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

      <SettingsModal
        open={settingsOpen}
        mapMode={mapMode}
        difficulty={difficulty}
        controlLayout={controlLayout}
        onSelectMapMode={handleSelectMapMode}
        onSelectDifficulty={handleSelectDifficulty}
        onChangeScale={handleSettingsScaleChange}
        onChangeOpacity={handleSettingsOpacityChange}
        onOpenDragEditor={handleOpenControlSettings}
        onClose={handleCloseSettings}
      />

      <ApkInstallModal
        open={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />
    </div>
  );
}
