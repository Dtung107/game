export const WIDE_GRID_COLS = 31;
export const COMPACT_GRID_COLS = 19;
export const GRID_COLS = 31;
export const GRID_ROWS = 13;
export const TILE_SIZE = 32;
export const WORLD_WIDTH = GRID_COLS * TILE_SIZE; // 992
export const WORLD_HEIGHT = GRID_ROWS * TILE_SIZE; // 416
export const BOMB_FUSE_SECONDS = 2.5;
export const FLAME_DURATION_SECONDS = 0.55;
export const STAGE_TIME_SECONDS = 200;
export const BONUS_TIME_SECONDS = 35;

export type MapMode = 'WIDE' | 'COMPACT';

export type DifficultyLevel = 'EASY' | 'NORMAL' | 'HARD';

export interface DifficultyPreset {
  enemySpeedMultiplier: number;
  stageTimeSeconds: number;
  label: string;
  badge: string;
  description: string;
}

export const DIFFICULTY_CONFIG: Record<DifficultyLevel, DifficultyPreset> = {
  EASY: {
    enemySpeedMultiplier: 0.78,
    stageTimeSeconds: 260,
    label: 'Dễ (Easy)',
    badge: '260s · Quái chậm',
    description: 'Quái chậm hơn 22%, thời gian màn 260 giây.',
  },
  NORMAL: {
    enemySpeedMultiplier: 1.0,
    stageTimeSeconds: 200,
    label: 'Thường (Normal)',
    badge: '200s · Chuẩn NES',
    description: 'Chuẩn NES 1985: tốc độ quái 100%, thời gian 200 giây.',
  },
  HARD: {
    enemySpeedMultiplier: 1.28,
    stageTimeSeconds: 150,
    label: 'Khó (Hard)',
    badge: '150s · Quái nhanh',
    description: 'Quái nhanh hơn 28%, thời gian màn 150 giây.',
  },
};

export type GameStatus =
  | 'TITLE'
  | 'STAGE_INTRO'
  | 'PLAYING'
  | 'PAUSED'
  | 'STAGE_CLEAR'
  | 'GAME_OVER';

export type Direction = 'up' | 'down' | 'left' | 'right';

export enum TileType {
  EMPTY = 0,
  SOLID = 1,
  BRICK = 2,
}

export type PowerUpType =
  | 'BOMB_UP'
  | 'FIRE_UP'
  | 'SPEED_UP'
  | 'SPEED_BOOT'
  | 'REMOTE'
  | 'WALL_PASS'
  | 'BOMB_PASS'
  | 'PIERCE_BOMB'
  | 'FLAME_PASS'
  | 'MYSTERY';

export type EnemyType = 'BALLOOM' | 'ONION' | 'BARREL' | 'GHOST' | 'PONTAN';

export interface HiddenCell {
  powerUp?: PowerUpType;
  isExit?: boolean;
}

export interface RevealedItem {
  id: number;
  col: number;
  row: number;
  type: PowerUpType;
  spawnImmunity: number;
}

export interface ExitDoor {
  col: number;
  row: number;
  revealed: boolean;
  unlocked: boolean;
  hitImmunity: number;
}

export interface Player {
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  walkTimer: number;
  stepToggle: boolean;
  speed: number;
  maxBombs: number;
  fireRange: number;
  hasRemote: boolean;
  hasWallPass: boolean;
  hasBombPass: boolean;
  hasFlamePass: boolean;
  hasSpeedBoot: boolean;
  hasPierceBomb: boolean;
  mysteryTimer: number;
  lives: number;
  alive: boolean;
  deathTimer: number;
  invulnTimer: number;
  passThroughBombIds: Set<number>;
}

export interface Bomb {
  id: number;
  col: number;
  row: number;
  timer: number;
  range: number;
  pulsePhase: number;
  pierceWalls?: boolean;
}

export interface FlameTile {
  col: number;
  row: number;
  kind: 'center' | 'h' | 'v' | 'up_end' | 'down_end' | 'left_end' | 'right_end';
}

export interface Flame {
  id: number;
  timer: number;
  tiles: FlameTile[];
}

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  dir: Direction;
  speed: number;
  animTimer: number;
  chasing: boolean;
  points: number;
  alive: boolean;
  deathTimer: number;
}

export interface BrickBreakAnim {
  col: number;
  row: number;
  timer: number;
}

export type ParticleKind = 'rubble' | 'dust' | 'spark';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  bombJustPressed: boolean;
  remoteDetonateJustPressed: boolean;
}

export interface HudSnapshot {
  status: GameStatus;
  mapMode: MapMode;
  difficulty: DifficultyLevel;
  stage: number;
  isBonusStage: boolean;
  score: number;
  highScore: number;
  lives: number;
  maxBombs: number;
  activeBombs: number;
  fireRange: number;
  speedLevel: number;
  hasRemote: boolean;
  hasWallPass: boolean;
  hasBombPass: boolean;
  hasFlamePass: boolean;
  hasSpeedBoot: boolean;
  hasPierceBomb: boolean;
  mysteryTime: number;
  enemiesRemaining: number;
  doorUnlocked: boolean;
  timeLeft: number;
  pontanActive: boolean;
  stageClearBonus: number;
}

export interface SavedGameState {
  stage: number;
  isBonusStage: boolean;
  pendingBonusStage: boolean;
  score: number;
  lives: number;
  maxBombs: number;
  fireRange: number;
  speed: number;
  hasRemote: boolean;
  hasWallPass: boolean;
  hasBombPass: boolean;
  hasFlamePass: boolean;
  hasSpeedBoot?: boolean;
  hasPierceBomb?: boolean;
  savedAt: number;
}
