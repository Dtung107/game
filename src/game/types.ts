export const GRID_COLS = 15;
export const GRID_ROWS = 13;
export const TILE_SIZE = 32;
export const CANVAS_WIDTH = GRID_COLS * TILE_SIZE; // 480
export const CANVAS_HEIGHT = GRID_ROWS * TILE_SIZE; // 416
export const BOMB_FUSE_SECONDS = 2.5;
export const FLAME_DURATION_SECONDS = 0.55;

export type GameStatus = 'TITLE' | 'PLAYING' | 'PAUSED' | 'STAGE_CLEAR' | 'GAME_OVER';

export type Direction = 'up' | 'down' | 'left' | 'right';

export enum TileType {
  EMPTY = 0,
  SOLID = 1,
  BRICK = 2,
}

export type PowerUpType = 'BOMB_UP' | 'FIRE_UP' | 'REMOTE';

export type EnemyType = 'BALLOOM' | 'ONION';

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
}

export interface Player {
  x: number; // pixel center X
  y: number; // pixel center Y
  dir: Direction;
  moving: boolean;
  walkTimer: number;
  stepToggle: boolean;
  speed: number; // pixels/sec
  maxBombs: number;
  fireRange: number;
  hasRemote: boolean;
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
  timer: number; // counts down from 2.5
  range: number;
  pulsePhase: number;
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
  stage: number;
  score: number;
  highScore: number;
  lives: number;
  maxBombs: number;
  activeBombs: number;
  fireRange: number;
  hasRemote: boolean;
  enemiesRemaining: number;
  doorUnlocked: boolean;
  timeLeft: number;
  stageClearBonus: number;
}
