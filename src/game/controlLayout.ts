import { MapMode } from './types';

export type ControlId = 'dpad' | 'bomb' | 'detonate';

export interface NormalizedPoint {
  nx: number;
  ny: number;
}

export interface ControlLayoutConfig {
  dpad: NormalizedPoint | null;
  bomb: NormalizedPoint | null;
  detonate: NormalizedPoint | null;
  scale: number; // 0.85 | 1.0 | 1.15
  opacity: number; // 0.5 | 0.7 | 0.9
}

export const DEFAULT_CONTROL_LAYOUT: ControlLayoutConfig = {
  dpad: null,
  bomb: null,
  detonate: null,
  scale: 1.0,
  opacity: 0.7,
};

const STORAGE_KEY = 'bomberman85_control_layout_v1';
const MAP_MODE_KEY = 'bomberman85_map_mode_v1';

export function loadMapMode(): MapMode {
  try {
    const raw = localStorage.getItem(MAP_MODE_KEY);
    return raw === 'COMPACT' ? 'COMPACT' : 'WIDE';
  } catch {
    return 'WIDE';
  }
}

export function saveMapMode(mode: MapMode): void {
  try {
    localStorage.setItem(MAP_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

function sanitizePoint(val: unknown): NormalizedPoint | null {
  if (!val || typeof val !== 'object') return null;
  const obj = val as Record<string, unknown>;
  if (typeof obj.nx !== 'number' || typeof obj.ny !== 'number') return null;
  if (!Number.isFinite(obj.nx) || !Number.isFinite(obj.ny)) return null;
  return {
    nx: Math.max(0, Math.min(1, obj.nx)),
    ny: Math.max(0, Math.min(1, obj.ny)),
  };
}

export function loadControlLayout(): ControlLayoutConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONTROL_LAYOUT };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const scale =
      typeof parsed.scale === 'number' &&
      parsed.scale >= 0.75 &&
      parsed.scale <= 1.3
        ? parsed.scale
        : 1.0;
    const opacity =
      typeof parsed.opacity === 'number' &&
      parsed.opacity >= 0.4 &&
      parsed.opacity <= 1.0
        ? parsed.opacity
        : 0.7;

    return {
      dpad: sanitizePoint(parsed.dpad),
      bomb: sanitizePoint(parsed.bomb),
      detonate: sanitizePoint(parsed.detonate),
      scale,
      opacity,
    };
  } catch {
    return { ...DEFAULT_CONTROL_LAYOUT };
  }
}

export function saveControlLayout(config: ControlLayoutConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function getControlBounds(
  viewW: number,
  viewH: number,
  baseW: number,
  baseH: number,
  scale: number
) {
  const halfW = (baseW * scale) / 2;
  const halfH = (baseH * scale) / 2;
  const safeSide = 10;
  const safeTop = 40; // keeps below 32px top HUD bar
  const safeBottom = 10;

  const minCx = safeSide + halfW;
  const maxCx = Math.max(minCx, viewW - safeSide - halfW);
  const minCy = safeTop + halfH;
  const maxCy = Math.max(minCy, viewH - safeBottom - halfH);

  return { minCx, maxCx, minCy, maxCy };
}

export function resolveControlCenter(
  point: NormalizedPoint,
  viewW: number,
  viewH: number,
  baseW: number,
  baseH: number,
  scale: number
): { cx: number; cy: number } {
  const { minCx, maxCx, minCy, maxCy } = getControlBounds(
    viewW,
    viewH,
    baseW,
    baseH,
    scale
  );
  return {
    cx: minCx + point.nx * (maxCx - minCx),
    cy: minCy + point.ny * (maxCy - minCy),
  };
}
