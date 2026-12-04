import { retroAudio } from '../audio/retroAudio';
import { renderWorld } from './sprites';
import {
  BOMB_FUSE_SECONDS,
  Bomb,
  BrickBreakAnim,
  Direction,
  Enemy,
  EnemyType,
  ExitDoor,
  FLAME_DURATION_SECONDS,
  Flame,
  FlameTile,
  FloatingText,
  GRID_COLS,
  GRID_ROWS,
  GameStatus,
  HiddenCell,
  HudSnapshot,
  InputState,
  Particle,
  Player,
  PowerUpType,
  RevealedItem,
  TILE_SIZE,
  TileType,
} from './types';

const HIGH_SCORE_KEY = 'bomberman85_highscore';

const DIR_DELTAS: Record<Direction, { dc: number; dr: number }> = {
  up: { dc: 0, dr: -1 },
  down: { dc: 0, dr: 1 },
  left: { dc: -1, dr: 0 },
  right: { dc: 1, dr: 0 },
};

const ALL_DIRS: Direction[] = ['up', 'down', 'left', 'right'];

export class BombermanEngine {
  private status: GameStatus = 'TITLE';
  private stage: number = 1;
  private score: number = 0;
  private highScore: number = 0;
  private timeLeft: number = 200;
  private stageClearBonus: number = 0;

  private grid: TileType[][] = [];
  private hiddenCells: Map<string, HiddenCell> = new Map();
  private revealedItems: RevealedItem[] = [];
  private door: ExitDoor = { col: 1, row: 1, revealed: false, unlocked: false };

  private player: Player;
  private bombs: Bomb[] = [];
  private flames: Flame[] = [];
  private enemies: Enemy[] = [];
  private brickAnims: BrickBreakAnim[] = [];
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];

  private nextEntityId: number = 1;
  private totalTime: number = 0;
  private hitstopTimer: number = 0;
  private shakeTimer: number = 0;
  private shakeMagnitude: number = 0;
  private stageClearDelay: number = 0;

  // Demo attract mode timer for Title screen
  private demoTimer: number = 0;

  private onHudChange: (hud: HudSnapshot) => void;
  private lastHudPush: number = 0;

  constructor(onHudChange: (hud: HudSnapshot) => void) {
    this.onHudChange = onHudChange;
    try {
      const saved = localStorage.getItem(HIGH_SCORE_KEY);
      if (saved) this.highScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      this.highScore = 0;
    }
    this.player = this.createFreshPlayer();
    this.setupStage(1, true);
    this.pushHud(true);
  }

  private createFreshPlayer(): Player {
    return {
      x: 1.5 * TILE_SIZE,
      y: 1.5 * TILE_SIZE,
      dir: 'down',
      moving: false,
      walkTimer: 0,
      stepToggle: false,
      speed: 112,
      maxBombs: 1,
      fireRange: 1,
      hasRemote: false,
      lives: 3,
      alive: true,
      deathTimer: 0,
      invulnTimer: 0,
      passThroughBombIds: new Set<number>(),
    };
  }

  private cellKey(col: number, row: number): string {
    return `${col},${row}`;
  }

  private saveHighScore(): void {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
      } catch {
        // ignore
      }
    }
  }

  public getStatus(): GameStatus {
    return this.status;
  }

  public startNewGame(): void {
    retroAudio.unlock();
    this.score = 0;
    this.stage = 1;
    this.player = this.createFreshPlayer();
    this.status = 'PLAYING';
    this.setupStage(1, false);
    retroAudio.startBgm();
    this.pushHud(true);
  }

  public nextStage(): void {
    this.stage += 1;
    this.status = 'PLAYING';
    // Keep player's Bomb Up & Fire Up upgrades across stages!
    this.player.x = 1.5 * TILE_SIZE;
    this.player.y = 1.5 * TILE_SIZE;
    this.player.dir = 'down';
    this.player.alive = true;
    this.player.deathTimer = 0;
    this.player.invulnTimer = 1.4;
    this.player.passThroughBombIds.clear();
    this.setupStage(this.stage, false);
    retroAudio.startBgm();
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
      retroAudio.stopBgm();
      this.pushHud(true);
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      retroAudio.startBgm();
      this.pushHud(true);
    }
  }

  public returnToTitle(): void {
    this.status = 'TITLE';
    retroAudio.stopBgm();
    this.setupStage(1, true);
    this.pushHud(true);
  }

  private setupStage(stageNum: number, isDemo: boolean): void {
    this.grid = [];
    this.hiddenCells.clear();
    this.revealedItems = [];
    this.bombs = [];
    this.flames = [];
    this.enemies = [];
    this.brickAnims = [];
    this.particles = [];
    this.popups = [];
    this.timeLeft = 200;
    this.stageClearBonus = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;

    // 1. Build outer walls + inner concrete pillar grid
    for (let r = 0; r < GRID_ROWS; r++) {
      const rowArr: TileType[] = [];
      for (let c = 0; c < GRID_COLS; c++) {
        const isBorder = r === 0 || r === GRID_ROWS - 1 || c === 0 || c === GRID_COLS - 1;
        const isPillar = r % 2 === 0 && c % 2 === 0;
        rowArr.push(isBorder || isPillar ? TileType.SOLID : TileType.EMPTY);
      }
      this.grid.push(rowArr);
    }

    // 2. Place destructible soft brick blocks (never in top-left spawn safe zone)
    const brickDensity = isDemo ? 0.36 : Math.min(0.56, 0.36 + (stageNum - 1) * 0.04);
    const brickCoords: { col: number; row: number }[] = [];

    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
        if (this.grid[r][c] !== TileType.EMPTY) continue;
        // Safe spawn zone at (1,1), (1,2), (2,1)
        if ((c === 1 && r === 1) || (c === 2 && r === 1) || (c === 1 && r === 2)) {
          continue;
        }
        if (Math.random() < brickDensity) {
          this.grid[r][c] = TileType.BRICK;
          brickCoords.push({ col: c, row: r });
        }
      }
    }

    // Ensure enough bricks exist for hidden items + exit
    if (brickCoords.length < 6) {
      for (let r = 2; r < GRID_ROWS - 1 && brickCoords.length < 8; r++) {
        for (let c = 2; c < GRID_COLS - 1 && brickCoords.length < 8; c++) {
          if (this.grid[r][c] === TileType.EMPTY) {
            this.grid[r][c] = TileType.BRICK;
            brickCoords.push({ col: c, row: r });
          }
        }
      }
    }

    // Shuffle bricks to place hidden Exit Door, Bomb Up, and Fire Up
    for (let i = brickCoords.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [brickCoords[i], brickCoords[j]] = [brickCoords[j], brickCoords[i]];
    }

    // Exit door hidden behind one brick (preferring further from spawn)
    const exitIdx = brickCoords.findIndex((b) => b.col + b.row >= 8);
    const chosenExit = exitIdx >= 0 ? brickCoords.splice(exitIdx, 1)[0] : brickCoords.pop()!;
    this.door = {
      col: chosenExit.col,
      row: chosenExit.row,
      revealed: false,
      unlocked: false,
    };
    this.hiddenCells.set(this.cellKey(chosenExit.col, chosenExit.row), { isExit: true });

    // Place Bomb Up & Fire Up power-ups inside bricks
    const bombUpCount = stageNum === 1 ? 2 : 1 + (stageNum % 2);
    const fireUpCount = stageNum === 1 ? 2 : 1 + ((stageNum + 1) % 2);

    const placeHiddenPowerUp = (type: PowerUpType) => {
      const b = brickCoords.pop();
      if (b) {
        this.hiddenCells.set(this.cellKey(b.col, b.row), { powerUp: type });
      }
    };
    for (let i = 0; i < bombUpCount; i++) placeHiddenPowerUp('BOMB_UP');
    for (let i = 0; i < fireUpCount; i++) placeHiddenPowerUp('FIRE_UP');
    if (!isDemo && !this.player.hasRemote) {
      placeHiddenPowerUp('REMOTE');
    }

    // 3. Spawn enemies on open tiles away from player spawn
    const openSpots: { col: number; row: number }[] = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < GRID_COLS - 1; c++) {
        if (this.grid[r][c] === TileType.EMPTY) {
          const dist = Math.abs(c - 1) + Math.abs(r - 1);
          if (dist >= 5) {
            openSpots.push({ col: c, row: r });
          }
        }
      }
    }

    for (let i = openSpots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [openSpots[i], openSpots[j]] = [openSpots[j], openSpots[i]];
    }

    const balloomCount = isDemo ? 3 : Math.max(2, 5 - Math.floor(stageNum / 2));
    const onionCount = isDemo ? 2 : Math.min(6, stageNum + (stageNum >= 2 ? 1 : 0));

    const spawnList: EnemyType[] = [
      ...Array<EnemyType>(balloomCount).fill('BALLOOM'),
      ...Array<EnemyType>(onionCount).fill('ONION'),
    ];

    for (let i = 0; i < spawnList.length && openSpots.length > 0; i++) {
      const spot = openSpots.pop()!;
      this.spawnEnemy(spawnList[i], spot.col, spot.row, stageNum);
    }

    this.player.x = 1.5 * TILE_SIZE;
    this.player.y = 1.5 * TILE_SIZE;
    this.player.dir = 'down';
    this.player.invulnTimer = isDemo ? 9999 : 1.5;
  }

  private spawnEnemy(type: EnemyType, col: number, row: number, stageNum: number): void {
    const validDirs = ALL_DIRS.filter((d) => {
      const nc = col + DIR_DELTAS[d].dc;
      const nr = row + DIR_DELTAS[d].dr;
      return this.grid[nr]?.[nc] === TileType.EMPTY;
    });
    const dir = validDirs[Math.floor(Math.random() * Math.max(1, validDirs.length))] ?? 'left';

    const baseSpeed =
      type === 'BALLOOM'
        ? 56 + Math.min(20, (stageNum - 1) * 4)
        : 80 + Math.min(34, (stageNum - 1) * 5);

    this.enemies.push({
      id: this.nextEntityId++,
      type,
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      dir,
      speed: baseSpeed,
      animTimer: Math.random() * 5,
      chasing: false,
      points: type === 'BALLOOM' ? 100 : 250,
      alive: true,
      deathTimer: 0,
    });
  }

  public update(rawDt: number, input: InputState): void {
    const dt = Math.min(rawDt, 0.05);
    this.totalTime += dt;

    if (this.status === 'PAUSED' || this.status === 'GAME_OVER') {
      return;
    }

    if (this.status === 'TITLE') {
      this.updateDemoAttract(dt);
      return;
    }

    if (this.status === 'STAGE_CLEAR') {
      this.updateParticlesAndPopups(dt);
      this.stageClearDelay -= dt;
      if (this.stageClearDelay <= 0) {
        this.nextStage();
      }
      return;
    }

    // Active PLAYING state
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Stage countdown timer
    if (this.player.alive) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.killPlayer();
      }
    }

    this.updatePlayer(dt, input);
    this.updateBombs(dt);
    this.updateFlames(dt);
    this.updateBrickAnims(dt);
    this.updateEnemies(dt);
    this.updateItems(dt);
    this.updateParticlesAndPopups(dt);
    this.checkWinCondition();

    this.pushHud(false);
  }

  private updateDemoAttract(dt: number): void {
    this.demoTimer += dt;
    // Animate enemies wandering gently on the Title background
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.animTimer += dt;
      this.moveEnemyRandomly(enemy, dt);
    }
    // Periodically spawn a harmless visual bomb on the demo arena
    if (this.demoTimer > 2.8 && this.bombs.length < 2) {
      this.demoTimer = 0;
      const col = 3 + Math.floor(Math.random() * 9);
      const row = 3 + Math.floor(Math.random() * 7);
      if (this.grid[row]?.[col] === TileType.EMPTY) {
        this.bombs.push({
          id: this.nextEntityId++,
          col,
          row,
          timer: BOMB_FUSE_SECONDS,
          range: 2,
          pulsePhase: Math.random() * Math.PI * 2,
        });
      }
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      this.bombs[i].timer -= dt;
      if (this.bombs[i].timer <= 0) {
        const b = this.bombs.splice(i, 1)[0];
        this.createVisualFlameOnly(b.col, b.row, b.range);
      }
    }
    for (let i = this.flames.length - 1; i >= 0; i--) {
      this.flames[i].timer -= dt;
      if (this.flames[i].timer <= 0) this.flames.splice(i, 1);
    }
    this.updateParticlesAndPopups(dt);
  }

  private createVisualFlameOnly(col: number, row: number, range: number): void {
    const tiles = this.computeFlameTiles(col, row, range, false);
    this.flames.push({
      id: this.nextEntityId++,
      timer: FLAME_DURATION_SECONDS,
      tiles,
    });
  }

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    if (!p.alive) {
      p.deathTimer -= dt;
      if (p.deathTimer <= 0) {
        if (p.lives > 0) {
          // Respawn at safe corner
          p.x = 1.5 * TILE_SIZE;
          p.y = 1.5 * TILE_SIZE;
          p.dir = 'down';
          p.alive = true;
          p.invulnTimer = 2.0;
          p.passThroughBombIds.clear();
        } else {
          this.status = 'GAME_OVER';
          retroAudio.stopBgm();
          this.saveHighScore();
          this.pushHud(true);
        }
      }
      return;
    }

    if (p.invulnTimer > 0) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }

    // Place bomb on edge-triggered press
    if (input.bombJustPressed) {
      this.tryPlaceBomb();
    }

    // Remote detonate earliest bomb when player has Remote item
    if (input.remoteDetonateJustPressed && p.hasRemote && this.bombs.length > 0) {
      let oldestIdx = 0;
      for (let i = 1; i < this.bombs.length; i++) {
        if (this.bombs[i].timer < this.bombs[oldestIdx].timer) {
          oldestIdx = i;
        }
      }
      const targetBomb = this.bombs.splice(oldestIdx, 1)[0];
      retroAudio.playDetonateTrigger();
      this.detonateBomb(targetBomb);
      this.pushHud(true);
    }

    // Determine movement vector
    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

    // Classic 4-way movement with smooth axis priority
    if (dx !== 0 && dy !== 0) {
      if (p.dir === 'up' || p.dir === 'down') {
        dx = 0;
      } else {
        dy = 0;
      }
    }

    p.moving = dx !== 0 || dy !== 0;

    if (p.moving) {
      if (dx < 0) p.dir = 'left';
      else if (dx > 0) p.dir = 'right';
      else if (dy < 0) p.dir = 'up';
      else if (dy > 0) p.dir = 'down';

      const prevStepPhase = Math.floor(p.walkTimer * 6);
      p.walkTimer += dt;
      const nextStepPhase = Math.floor(p.walkTimer * 6);
      if (nextStepPhase !== prevStepPhase) {
        p.stepToggle = !p.stepToggle;
        retroAudio.playStep(p.stepToggle);
      }

      const step = p.speed * dt;
      this.movePlayerWithCornerAssist(dx, dy, step);
    }

    // Clean up passThroughBombIds once player steps completely off those bombs
    for (const bombId of Array.from(p.passThroughBombIds)) {
      const bomb = this.bombs.find((b) => b.id === bombId);
      if (!bomb || !this.circleOverlapsTile(p.x, p.y, 11, bomb.col, bomb.row)) {
        p.passThroughBombIds.delete(bombId);
      }
    }
  }

  private movePlayerWithCornerAssist(dx: number, dy: number, step: number): void {
    const p = this.player;
    const radius = 11; // Slightly smaller than half-tile (16) for forgiving corridor feel

    const targetX = p.x + dx * step;
    const targetY = p.y + dy * step;

    if (!this.collidesWithObstacles(targetX, targetY, radius, true)) {
      p.x = targetX;
      p.y = targetY;
      return;
    }

    // Corner sliding assist: nudge player toward open lane center
    const tileCol = Math.floor(p.x / TILE_SIZE);
    const tileRow = Math.floor(p.y / TILE_SIZE);
    const centerX = (tileCol + 0.5) * TILE_SIZE;
    const centerY = (tileRow + 0.5) * TILE_SIZE;
    const assistThreshold = TILE_SIZE * 0.45;

    if (dx !== 0) {
      const targetCol = Math.floor((p.x + dx * (radius + 4)) / TILE_SIZE);
      if (this.isTileWalkable(targetCol, tileRow, true)) {
        const offsetY = centerY - p.y;
        if (Math.abs(offsetY) <= assistThreshold && Math.abs(offsetY) > 0.5) {
          const nudge = Math.sign(offsetY) * Math.min(step, Math.abs(offsetY));
          if (!this.collidesWithObstacles(p.x, p.y + nudge, radius, true)) {
            p.y += nudge;
          }
        }
      }
    } else if (dy !== 0) {
      const targetRow = Math.floor((p.y + dy * (radius + 4)) / TILE_SIZE);
      if (this.isTileWalkable(tileCol, targetRow, true)) {
        const offsetX = centerX - p.x;
        if (Math.abs(offsetX) <= assistThreshold && Math.abs(offsetX) > 0.5) {
          const nudge = Math.sign(offsetX) * Math.min(step, Math.abs(offsetX));
          if (!this.collidesWithObstacles(p.x + nudge, p.y, radius, true)) {
            p.x += nudge;
          }
        }
      }
    }
  }

  private circleOverlapsTile(cx: number, cy: number, r: number, col: number, row: number): boolean {
    const left = col * TILE_SIZE;
    const right = left + TILE_SIZE;
    const top = row * TILE_SIZE;
    const bottom = top + TILE_SIZE;
    const closestX = Math.max(left, Math.min(cx, right));
    const closestY = Math.max(top, Math.min(cy, bottom));
    const distX = cx - closestX;
    const distY = cy - closestY;
    return distX * distX + distY * distY < r * r;
  }

  private isTileWalkable(col: number, row: number, isPlayer: boolean): boolean {
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return false;
    if (this.grid[row][col] !== TileType.EMPTY) return false;
    for (const bomb of this.bombs) {
      if (bomb.col === col && bomb.row === row) {
        if (isPlayer && this.player.passThroughBombIds.has(bomb.id)) {
          continue;
        }
        return false;
      }
    }
    return true;
  }

  private collidesWithObstacles(
    cx: number,
    cy: number,
    radius: number,
    isPlayer: boolean
  ): boolean {
    const minCol = Math.floor((cx - radius) / TILE_SIZE);
    const maxCol = Math.floor((cx + radius) / TILE_SIZE);
    const minRow = Math.floor((cy - radius) / TILE_SIZE);
    const maxRow = Math.floor((cy + radius) / TILE_SIZE);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (!this.isTileWalkable(c, r, isPlayer)) {
          if (this.circleOverlapsTile(cx, cy, radius, c, r)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private tryPlaceBomb(): void {
    const p = this.player;
    if (!p.alive) return;
    if (this.bombs.length >= p.maxBombs) return;

    const col = Math.floor(p.x / TILE_SIZE);
    const row = Math.floor(p.y / TILE_SIZE);

    if (this.grid[row]?.[col] !== TileType.EMPTY) return;
    if (this.bombs.some((b) => b.col === col && b.row === row)) return;

    const bomb: Bomb = {
      id: this.nextEntityId++,
      col,
      row,
      timer: BOMB_FUSE_SECONDS,
      range: p.fireRange,
      pulsePhase: this.totalTime,
    };
    this.bombs.push(bomb);
    p.passThroughBombIds.add(bomb.id);
    retroAudio.playPlaceBomb();
    this.pushHud(true);
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      this.bombs[i].timer -= dt;
      if (this.bombs[i].timer <= 0) {
        const bomb = this.bombs.splice(i, 1)[0];
        this.detonateBomb(bomb);
      }
    }
  }

  private detonateBomb(bomb: Bomb): void {
    retroAudio.playExplosion();
    this.triggerShake(0.22, 4.5);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.03);

    const tiles = this.computeFlameTiles(bomb.col, bomb.row, bomb.range, true);
    this.flames.push({
      id: this.nextEntityId++,
      timer: FLAME_DURATION_SECONDS,
      tiles,
    });

    // Spawn electric & fire sparks along explosion cross
    for (const ft of tiles) {
      const cx = (ft.col + 0.5) * TILE_SIZE;
      const cy = (ft.row + 0.5) * TILE_SIZE;
      this.spawnSparks(cx, cy, ft.kind === 'center' ? 8 : 4, false);

      // Chain-detonate any bomb hit by this flame
      for (const other of this.bombs) {
        if (other.col === ft.col && other.row === ft.row && other.timer > 0.04) {
          other.timer = 0.04;
          this.spawnSparks(
            (other.col + 0.5) * TILE_SIZE,
            (other.row + 0.5) * TILE_SIZE,
            6,
            true
          );
        }
      }
    }
  }

  private computeFlameTiles(
    originCol: number,
    originRow: number,
    range: number,
    destroyBricks: boolean
  ): FlameTile[] {
    const tiles: FlameTile[] = [{ col: originCol, row: originRow, kind: 'center' }];

    const dirs: {
      dc: number;
      dr: number;
      mid: FlameTile['kind'];
      end: FlameTile['kind'];
    }[] = [
      { dc: 0, dr: -1, mid: 'v', end: 'up_end' },
      { dc: 0, dr: 1, mid: 'v', end: 'down_end' },
      { dc: -1, dr: 0, mid: 'h', end: 'left_end' },
      { dc: 1, dr: 0, mid: 'h', end: 'right_end' },
    ];

    for (const d of dirs) {
      for (let step = 1; step <= range; step++) {
        const c = originCol + d.dc * step;
        const r = originRow + d.dr * step;
        if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) break;

        const cell = this.grid[r][c];
        if (cell === TileType.SOLID) break;

        if (cell === TileType.BRICK) {
          if (destroyBricks) {
            this.destroyBrickAt(c, r);
          }
          tiles.push({ col: c, row: r, kind: d.end });
          break;
        }

        const isLast = step === range;
        tiles.push({
          col: c,
          row: r,
          kind: isLast ? d.end : d.mid,
        });
      }
    }

    return tiles;
  }

  private destroyBrickAt(col: number, row: number): void {
    this.grid[row][col] = TileType.EMPTY;
    this.brickAnims.push({ col, row, timer: 0.32 });
    this.addScore(10);

    const cx = (col + 0.5) * TILE_SIZE;
    const cy = (row + 0.5) * TILE_SIZE;
    this.spawnBrickDebris(cx, cy);
    this.spawnSparks(cx, cy, 5, false);

    const key = this.cellKey(col, row);
    const hidden = this.hiddenCells.get(key);
    if (hidden) {
      this.hiddenCells.delete(key);
      if (hidden.isExit) {
        this.door.revealed = true;
        this.door.unlocked = this.enemies.filter((e) => e.alive).length === 0;
      }
      if (hidden.powerUp) {
        this.revealedItems.push({
          id: this.nextEntityId++,
          col,
          row,
          type: hidden.powerUp,
          spawnImmunity: FLAME_DURATION_SECONDS + 0.15,
        });
      }
    }
  }

  private updateFlames(dt: number): void {
    for (let i = this.flames.length - 1; i >= 0; i--) {
      const f = this.flames[i];
      f.timer -= dt;

      // Check damage against player, enemies, and exposed items
      for (const ft of f.tiles) {
        if (this.player.alive && this.player.invulnTimer <= 0) {
          if (this.circleOverlapsTile(this.player.x, this.player.y, 10, ft.col, ft.row)) {
            this.killPlayer();
          }
        }

        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (this.circleOverlapsTile(enemy.x, enemy.y, 11, ft.col, ft.row)) {
            this.killEnemy(enemy);
          }
        }

        // Only destroy exposed power-ups if their spawn immunity expired
        for (let k = this.revealedItems.length - 1; k >= 0; k--) {
          const item = this.revealedItems[k];
          if (item.spawnImmunity <= 0 && item.col === ft.col && item.row === ft.row) {
            this.spawnSparks(
              (item.col + 0.5) * TILE_SIZE,
              (item.row + 0.5) * TILE_SIZE,
              8,
              true
            );
            this.revealedItems.splice(k, 1);
          }
        }
      }

      if (f.timer <= 0) {
        this.flames.splice(i, 1);
      }
    }
  }

  private killEnemy(enemy: Enemy): void {
    enemy.alive = false;
    enemy.deathTimer = 0.45;
    this.addScore(enemy.points);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    retroAudio.playEnemyKill();

    this.popups.push({
      x: enemy.x,
      y: enemy.y - 8,
      text: `+${enemy.points}`,
      color: '#FEF08A',
      life: 0.9,
    });

    const shardColors =
      enemy.type === 'BALLOOM'
        ? ['#EF4444', '#FCA5A5', '#B91C1C']
        : ['#4ADE80', '#22C55E', '#FEF08A'];
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const spd = 65 + Math.random() * 85;
      this.pushParticle({
        kind: 'rubble',
        x: enemy.x,
        y: enemy.y,
        prevX: enemy.x,
        prevY: enemy.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 35,
        gravity: 240,
        drag: 0.96,
        size: 4,
        color: shardColors[i % shardColors.length],
        life: 0.45,
        maxLife: 0.45,
      });
    }
    this.spawnSparks(enemy.x, enemy.y, 6, true);

    // Unlock exit door if all enemies are now defeated
    const aliveCount = this.enemies.filter((e) => e.alive).length;
    if (aliveCount === 0 && !this.door.unlocked) {
      this.door.unlocked = true;
      retroAudio.playDoorUnlock();
      if (this.door.revealed) {
        this.popups.push({
          x: (this.door.col + 0.5) * TILE_SIZE,
          y: this.door.row * TILE_SIZE,
          text: 'CỬA MỞ!',
          color: '#34D399',
          life: 1.4,
        });
      }
    }
    this.pushHud(true);
  }

  private killPlayer(): void {
    if (!this.player.alive) return;
    this.player.alive = false;
    this.player.deathTimer = 1.0;
    this.player.lives -= 1;
    this.triggerShake(0.35, 6);
    retroAudio.playDeath();
    this.pushHud(true);
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        e.deathTimer -= dt;
        if (e.deathTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      e.animTimer += dt;

      if (e.type === 'BALLOOM') {
        this.moveEnemyRandomly(e, dt);
      } else {
        this.moveEnemyOnion(e, dt);
      }

      // Check player collision
      if (this.player.alive && this.player.invulnTimer <= 0) {
        const dx = this.player.x - e.x;
        const dy = this.player.y - e.y;
        if (dx * dx + dy * dy < 19 * 19) {
          this.killPlayer();
        }
      }
    }
  }

  private moveEnemyRandomly(e: Enemy, dt: number): void {
    const step = e.speed * dt;
    const col = Math.floor(e.x / TILE_SIZE);
    const row = Math.floor(e.y / TILE_SIZE);
    const centerX = (col + 0.5) * TILE_SIZE;
    const centerY = (row + 0.5) * TILE_SIZE;

    const delta = DIR_DELTAS[e.dir];
    const nextX = e.x + delta.dc * step;
    const nextY = e.y + delta.dr * step;

    const blocked = this.collidesWithObstacles(nextX, nextY, 12, false);
    const nearCenter = Math.abs(e.x - centerX) <= step + 1 && Math.abs(e.y - centerY) <= step + 1;

    if (blocked || (nearCenter && Math.random() < 0.25)) {
      if (nearCenter) {
        e.x = centerX;
        e.y = centerY;
      }
      const openDirs = ALL_DIRS.filter((d) =>
        this.isTileWalkable(col + DIR_DELTAS[d].dc, row + DIR_DELTAS[d].dr, false)
      );
      if (openDirs.length > 0) {
        const opposite: Record<Direction, Direction> = {
          up: 'down',
          down: 'up',
          left: 'right',
          right: 'left',
        };
        const nonReverse = openDirs.filter((d) => d !== opposite[e.dir]);
        const choices = nonReverse.length > 0 ? nonReverse : openDirs;
        e.dir = choices[Math.floor(Math.random() * choices.length)];
      }
    } else {
      e.x = nextX;
      e.y = nextY;
      // Keep aligned to corridor axis
      if (delta.dc !== 0) e.y += (centerY - e.y) * Math.min(1, dt * 10);
      if (delta.dr !== 0) e.x += (centerX - e.x) * Math.min(1, dt * 10);
    }
  }

  private moveEnemyOnion(e: Enemy, dt: number): void {
    const step = e.speed * dt;
    const col = Math.floor(e.x / TILE_SIZE);
    const row = Math.floor(e.y / TILE_SIZE);
    const centerX = (col + 0.5) * TILE_SIZE;
    const centerY = (row + 0.5) * TILE_SIZE;

    const pCol = Math.floor(this.player.x / TILE_SIZE);
    const pRow = Math.floor(this.player.y / TILE_SIZE);

    const nearCenter = Math.abs(e.x - centerX) <= step + 1.5 && Math.abs(e.y - centerY) <= step + 1.5;
    const delta = DIR_DELTAS[e.dir];
    const blocked = this.collidesWithObstacles(
      e.x + delta.dc * step,
      e.y + delta.dr * step,
      12,
      false
    );

    if (nearCenter || blocked) {
      if (nearCenter) {
        e.x = centerX;
        e.y = centerY;
      }
      const chaseDir = this.findBfsDirection(col, row, pCol, pRow);
      if (chaseDir) {
        e.dir = chaseDir;
        e.chasing = true;
      } else {
        e.chasing = false;
        // Fallback: choose open tile minimizing Manhattan distance to player
        const openDirs = ALL_DIRS.filter((d) =>
          this.isTileWalkable(col + DIR_DELTAS[d].dc, row + DIR_DELTAS[d].dr, false)
        );
        if (openDirs.length > 0) {
          openDirs.sort((a, b) => {
            const da =
              Math.abs(col + DIR_DELTAS[a].dc - pCol) + Math.abs(row + DIR_DELTAS[a].dr - pRow);
            const db =
              Math.abs(col + DIR_DELTAS[b].dc - pCol) + Math.abs(row + DIR_DELTAS[b].dr - pRow);
            return da - db;
          });
          // Slight randomness so it explores around bricks
          e.dir =
            Math.random() < 0.78
              ? openDirs[0]
              : openDirs[Math.floor(Math.random() * openDirs.length)];
        }
      }
    }

    const activeDelta = DIR_DELTAS[e.dir];
    const nx = e.x + activeDelta.dc * step;
    const ny = e.y + activeDelta.dr * step;
    if (!this.collidesWithObstacles(nx, ny, 12, false)) {
      e.x = nx;
      e.y = ny;
      if (activeDelta.dc !== 0) e.y += (centerY - e.y) * Math.min(1, dt * 12);
      if (activeDelta.dr !== 0) e.x += (centerX - e.x) * Math.min(1, dt * 12);
    }
  }

  private findBfsDirection(
    startCol: number,
    startRow: number,
    goalCol: number,
    goalRow: number
  ): Direction | null {
    if (startCol === goalCol && startRow === goalRow) return null;

    const visited = new Set<string>();
    visited.add(this.cellKey(startCol, startRow));

    const queue: { col: number; row: number; firstDir: Direction }[] = [];

    for (const d of ALL_DIRS) {
      const nc = startCol + DIR_DELTAS[d].dc;
      const nr = startRow + DIR_DELTAS[d].dr;
      if (this.isTileWalkable(nc, nr, false)) {
        if (nc === goalCol && nr === goalRow) return d;
        visited.add(this.cellKey(nc, nr));
        queue.push({ col: nc, row: nr, firstDir: d });
      }
    }

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const d of ALL_DIRS) {
        const nc = cur.col + DIR_DELTAS[d].dc;
        const nr = cur.row + DIR_DELTAS[d].dr;
        const key = this.cellKey(nc, nr);
        if (visited.has(key)) continue;
        if (!this.isTileWalkable(nc, nr, false)) continue;
        if (nc === goalCol && nr === goalRow) {
          return cur.firstDir;
        }
        visited.add(key);
        queue.push({ col: nc, row: nr, firstDir: cur.firstDir });
      }
    }

    return null;
  }

  private updateItems(dt: number): void {
    const pCol = Math.floor(this.player.x / TILE_SIZE);
    const pRow = Math.floor(this.player.y / TILE_SIZE);

    for (let i = this.revealedItems.length - 1; i >= 0; i--) {
      const item = this.revealedItems[i];
      if (item.spawnImmunity > 0) {
        item.spawnImmunity = Math.max(0, item.spawnImmunity - dt);
      }
      if (this.player.alive && item.col === pCol && item.row === pRow) {
        this.revealedItems.splice(i, 1);
        retroAudio.playPowerUp();
        this.addScore(150);

        if (item.type === 'BOMB_UP') {
          this.player.maxBombs = Math.min(8, this.player.maxBombs + 1);
          this.popups.push({
            x: (item.col + 0.5) * TILE_SIZE,
            y: item.row * TILE_SIZE,
            text: '+1 BOM',
            color: '#60A5FA',
            life: 1.0,
          });
        } else if (item.type === 'FIRE_UP') {
          this.player.fireRange = Math.min(7, this.player.fireRange + 1);
          this.popups.push({
            x: (item.col + 0.5) * TILE_SIZE,
            y: item.row * TILE_SIZE,
            text: '+1 LỬA',
            color: '#FB923C',
            life: 1.0,
          });
        } else {
          this.player.hasRemote = true;
          this.popups.push({
            x: (item.col + 0.5) * TILE_SIZE,
            y: item.row * TILE_SIZE,
            text: '+KÍCH NỔ!',
            color: '#38BDF8',
            life: 1.2,
          });
        }
        this.pushHud(true);
      }
    }
  }

  private checkWinCondition(): void {
    if (!this.player.alive || !this.door.revealed || !this.door.unlocked) return;
    const pCol = Math.floor(this.player.x / TILE_SIZE);
    const pRow = Math.floor(this.player.y / TILE_SIZE);
    if (pCol === this.door.col && pRow === this.door.row) {
      this.status = 'STAGE_CLEAR';
      this.stageClearDelay = 2.6;
      this.stageClearBonus = Math.round(this.timeLeft) * 10 + this.stage * 200;
      this.addScore(this.stageClearBonus);
      this.saveHighScore();
      retroAudio.stopBgm();
      retroAudio.playStageClear();
      this.pushHud(true);
    }
  }

  private updateBrickAnims(dt: number): void {
    for (let i = this.brickAnims.length - 1; i >= 0; i--) {
      this.brickAnims[i].timer -= dt;
      if (this.brickAnims[i].timer <= 0) {
        this.brickAnims.splice(i, 1);
      }
    }
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= 240) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private spawnBrickDebris(cx: number, cy: number): void {
    const brickPalette = ['#D2642A', '#EB8A4B', '#943A10', '#BA501D'];
    for (let i = 0; i < 9; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 95;
      const x = cx + (Math.random() - 0.5) * 16;
      const y = cy + (Math.random() - 0.5) * 16;
      const maxLife = 0.4 + Math.random() * 0.25;
      this.pushParticle({
        kind: 'rubble',
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        gravity: 340,
        drag: 0.97,
        size: i % 3 === 0 ? 5 : 4,
        color: brickPalette[i % brickPalette.length],
        life: maxLife,
        maxLife,
      });
    }

    const dustPalette = ['#D6D3D1', '#A8A29E', '#E7E5E4'];
    for (let i = 0; i < 6; i++) {
      const x = cx + (Math.random() - 0.5) * 20;
      const y = cy + (Math.random() - 0.5) * 20;
      const maxLife = 0.45 + Math.random() * 0.25;
      this.pushParticle({
        kind: 'dust',
        x,
        y,
        prevX: x,
        prevY: y,
        vx: (Math.random() - 0.5) * 36,
        vy: -15 - Math.random() * 28,
        gravity: -18,
        drag: 0.93,
        size: 5,
        color: dustPalette[i % dustPalette.length],
        life: maxLife,
        maxLife,
      });
    }
  }

  private spawnSparks(cx: number, cy: number, count: number, electricBlue: boolean): void {
    const sparkPalette = electricBlue
      ? ['#38BDF8', '#7DD3FC', '#FACC15']
      : ['#FACC15', '#38BDF8', '#F97316'];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 130 + Math.random() * 130;
      const x = cx + (Math.random() - 0.5) * 10;
      const y = cy + (Math.random() - 0.5) * 10;
      const maxLife = 0.22 + Math.random() * 0.16;
      this.pushParticle({
        kind: 'spark',
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 90,
        drag: 0.9,
        size: 3,
        color: sparkPalette[i % sparkPalette.length],
        life: maxLife,
        maxLife,
      });
    }
  }

  private updateParticlesAndPopups(dt: number): void {
    const dragStep = dt * 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      const damping = Math.pow(p.drag, dragStep);
      p.vx *= damping;
      p.vy = p.vy * damping + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const f = this.popups[i];
      f.y -= 24 * dt;
      f.life -= dt;
      if (f.life <= 0) this.popups.splice(i, 1);
    }
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
  }

  private triggerShake(duration: number, magnitude: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 100) return;
    this.lastHudPush = now;
    this.onHudChange({
      status: this.status,
      stage: this.stage,
      score: this.score,
      highScore: this.highScore,
      lives: this.player.lives,
      maxBombs: this.player.maxBombs,
      activeBombs: this.bombs.length,
      fireRange: this.player.fireRange,
      hasRemote: this.player.hasRemote,
      enemiesRemaining: this.enemies.filter((e) => e.alive).length,
      doorUnlocked: this.door.unlocked,
      timeLeft: Math.ceil(this.timeLeft),
      stageClearBonus: this.stageClearBonus,
    });
  }

  public render(ctx: CanvasRenderingContext2D): void {
    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      const decay = this.shakeTimer / 0.35;
      sx = (Math.random() * 2 - 1) * this.shakeMagnitude * decay;
      sy = (Math.random() * 2 - 1) * this.shakeMagnitude * decay;
    }

    renderWorld(
      ctx,
      this.grid,
      this.door,
      this.revealedItems,
      this.brickAnims,
      this.bombs,
      this.flames,
      this.enemies,
      this.player,
      this.particles,
      this.popups,
      this.totalTime,
      sx,
      sy
    );
  }
}
