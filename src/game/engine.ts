import { retroAudio } from '../audio/retroAudio';
import { renderWorld } from './sprites';
import {
  BOMB_FUSE_SECONDS,
  BONUS_TIME_SECONDS,
  Bomb,
  BrickBreakAnim,
  COMPACT_GRID_COLS,
  Direction,
  Enemy,
  EnemyType,
  ExitDoor,
  FLAME_DURATION_SECONDS,
  Flame,
  FlameTile,
  FloatingText,
  GRID_ROWS,
  GameStatus,
  HiddenCell,
  HudSnapshot,
  InputState,
  MapMode,
  Particle,
  Player,
  PowerUpType,
  RevealedItem,
  STAGE_TIME_SECONDS,
  TILE_SIZE,
  TileType,
  WIDE_GRID_COLS,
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
  private mapMode: MapMode = 'WIDE';
  private stage: number = 1;
  private isBonusStage: boolean = false;
  private pendingBonusStage: boolean = false;
  private score: number = 0;
  private highScore: number = 0;
  private timeLeft: number = STAGE_TIME_SECONDS;
  private stageClearBonus: number = 0;
  private pontanActive: boolean = false;

  private grid: TileType[][] = [];
  private hiddenCells: Map<string, HiddenCell> = new Map();
  private revealedItems: RevealedItem[] = [];
  private door: ExitDoor = {
    col: 1,
    row: 1,
    revealed: false,
    unlocked: false,
    hitImmunity: 0,
  };

  private player: Player;
  private bombs: Bomb[] = [];
  private flames: Flame[] = [];
  private enemies: Enemy[] = [];
  private brickAnims: BrickBreakAnim[] = [];
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];

  private nextEntityId: number = 1;
  private totalTime: number = 0;
  private stageIntroTimer: number = 0;
  private hitstopTimer: number = 0;
  private shakeTimer: number = 0;
  private shakeMagnitude: number = 0;
  private stageClearDelay: number = 0;
  private bonusWaveTimer: number = 0;

  // Smooth scrolling camera (in world pixels)
  private camX: number = 0;
  private camY: number = 0;
  private lastCamW: number = 528;
  private lastCamH: number = 297;

  // Demo attract mode timer for Title screen
  private demoTimer: number = 0;

  private onHudChange: (hud: HudSnapshot) => void;
  private lastHudPush: number = 0;

  constructor(
    onHudChange: (hud: HudSnapshot) => void,
    initialMapMode: MapMode = 'WIDE'
  ) {
    this.onHudChange = onHudChange;
    this.mapMode = initialMapMode;
    try {
      const saved = localStorage.getItem(HIGH_SCORE_KEY);
      if (saved) this.highScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      this.highScore = 0;
    }
    this.player = this.createFreshPlayer();
    this.setupStage(1, true, false);
    this.snapCamera();
    this.pushHud(true);
  }

  private get gridCols(): number {
    return this.mapMode === 'COMPACT' ? COMPACT_GRID_COLS : WIDE_GRID_COLS;
  }

  private get worldWidth(): number {
    return this.gridCols * TILE_SIZE;
  }

  private get worldHeight(): number {
    return GRID_ROWS * TILE_SIZE;
  }

  public getMapMode(): MapMode {
    return this.mapMode;
  }

  public setMapMode(mode: MapMode): void {
    if (this.mapMode === mode) return;
    this.mapMode = mode;
    this.player.passThroughBombIds.clear();
    if (this.status === 'TITLE') {
      this.setupStage(1, true, false);
    } else {
      this.setupStage(this.stage, false, this.isBonusStage);
    }
    this.snapCamera();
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
      hasWallPass: false,
      hasBombPass: false,
      hasFlamePass: false,
      mysteryTimer: 0,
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
    this.isBonusStage = false;
    this.pendingBonusStage = false;
    this.player = this.createFreshPlayer();
    this.enterStageIntro(1, false);
  }

  public nextStage(): void {
    if (this.pendingBonusStage) {
      this.pendingBonusStage = false;
      this.enterStageIntro(this.stage, true);
    } else {
      this.stage += 1;
      this.enterStageIntro(this.stage, false);
    }
  }

  private enterStageIntro(stageNum: number, bonus: boolean): void {
    this.isBonusStage = bonus;
    this.status = 'STAGE_INTRO';
    this.stageIntroTimer = 1.65;

    this.player.x = 1.5 * TILE_SIZE;
    this.player.y = 1.5 * TILE_SIZE;
    this.player.dir = 'down';
    this.player.moving = false;
    this.player.alive = true;
    this.player.deathTimer = 0;
    this.player.invulnTimer = bonus ? BONUS_TIME_SECONDS : 1.8;
    this.player.mysteryTimer = 0;
    this.player.passThroughBombIds.clear();

    this.setupStage(stageNum, false, bonus);
    this.snapCamera();

    retroAudio.stopBgm();
    retroAudio.playStageStart();
    retroAudio.startBgm(bonus, 1.55);
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
      retroAudio.stopBgm();
      this.pushHud(true);
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      const hurry =
        this.isBonusStage || this.pontanActive || this.timeLeft <= 45;
      retroAudio.startBgm(hurry, 0.05);
      this.pushHud(true);
    }
  }

  public returnToTitle(): void {
    this.status = 'TITLE';
    this.isBonusStage = false;
    this.pendingBonusStage = false;
    retroAudio.stopBgm();
    this.setupStage(1, true, false);
    this.snapCamera();
    this.pushHud(true);
  }

  private snapCamera(): void {
    if (this.mapMode === 'COMPACT') {
      this.camX = 0;
      this.camY = 0;
      this.lastCamW = this.worldWidth;
      this.lastCamH = this.worldHeight;
      return;
    }
    const maxCamX = Math.max(0, this.worldWidth - this.lastCamW);
    const maxCamY = Math.max(0, this.worldHeight - this.lastCamH);
    this.camX = Math.max(0, Math.min(maxCamX, this.player.x - this.lastCamW / 2));
    this.camY = Math.max(0, Math.min(maxCamY, this.player.y - this.lastCamH / 2));
  }

  private setupStage(stageNum: number, isDemo: boolean, bonus: boolean): void {
    this.grid = [];
    this.hiddenCells.clear();
    this.revealedItems = [];
    this.bombs = [];
    this.flames = [];
    this.enemies = [];
    this.brickAnims = [];
    this.particles = [];
    this.popups = [];
    this.timeLeft = bonus ? BONUS_TIME_SECONDS : STAGE_TIME_SECONDS;
    this.stageClearBonus = 0;
    this.pontanActive = false;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.bonusWaveTimer = 2.0;

    // 1. Build outer concrete walls + inner pillar grid (19x13 or 31x13)
    for (let r = 0; r < GRID_ROWS; r++) {
      const rowArr: TileType[] = [];
      for (let c = 0; c < this.gridCols; c++) {
        const isBorder =
          r === 0 || r === GRID_ROWS - 1 || c === 0 || c === this.gridCols - 1;
        const isPillar = r % 2 === 0 && c % 2 === 0;
        rowArr.push(isBorder || isPillar ? TileType.SOLID : TileType.EMPTY);
      }
      this.grid.push(rowArr);
    }

    if (bonus) {
      this.door = {
        col: 1,
        row: 1,
        revealed: false,
        unlocked: false,
        hitImmunity: 0,
      };
      this.spawnBonusWave(stageNum, this.mapMode === 'COMPACT' ? 5 : 8);
      this.player.x = Math.floor(this.gridCols / 2) * TILE_SIZE + TILE_SIZE / 2;
      this.player.y = Math.floor(GRID_ROWS / 2) * TILE_SIZE + TILE_SIZE / 2;
      return;
    }

    // 2. Place destructible bricks (safe zone around top-left spawn)
    const brickDensity = isDemo ? 0.34 : Math.min(0.54, 0.34 + (stageNum - 1) * 0.03);
    const brickCoords: { col: number; row: number }[] = [];

    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < this.gridCols - 1; c++) {
        if (this.grid[r][c] !== TileType.EMPTY) continue;
        if ((c <= 2 && r === 1) || (c === 1 && r <= 2)) {
          continue;
        }
        if (Math.random() < brickDensity) {
          this.grid[r][c] = TileType.BRICK;
          brickCoords.push({ col: c, row: r });
        }
      }
    }

    if (brickCoords.length < 10) {
      for (let r = 2; r < GRID_ROWS - 1 && brickCoords.length < 12; r++) {
        for (let c = 2; c < this.gridCols - 1 && brickCoords.length < 12; c++) {
          if (this.grid[r][c] === TileType.EMPTY) {
            this.grid[r][c] = TileType.BRICK;
            brickCoords.push({ col: c, row: r });
          }
        }
      }
    }

    // Shuffle bricks
    for (let i = brickCoords.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [brickCoords[i], brickCoords[j]] = [brickCoords[j], brickCoords[i]];
    }

    // Hide Exit Door behind a brick away from spawn
    const exitIdx = brickCoords.findIndex((b) => b.col + b.row >= 8);
    const chosenExit =
      exitIdx >= 0 ? brickCoords.splice(exitIdx, 1)[0] : brickCoords.pop()!;
    this.door = {
      col: chosenExit.col,
      row: chosenExit.row,
      revealed: false,
      unlocked: false,
      hitImmunity: 0,
    };
    this.hiddenCells.set(this.cellKey(chosenExit.col, chosenExit.row), {
      isExit: true,
    });

    // Place all 8 classic NES power-ups thoughtfully across stages
    const placeHiddenPowerUp = (type: PowerUpType) => {
      const b = brickCoords.pop();
      if (b) {
        this.hiddenCells.set(this.cellKey(b.col, b.row), { powerUp: type });
      }
    };

    if (!isDemo) {
      placeHiddenPowerUp('BOMB_UP');
      placeHiddenPowerUp('FIRE_UP');
      placeHiddenPowerUp('SPEED_UP');

      // Ensure Remote, Wall Pass, Bomb Pass, Flame Pass, Mystery are distributed
      const specialPool: PowerUpType[] = [];
      if (!this.player.hasRemote) specialPool.push('REMOTE');
      if (!this.player.hasWallPass) specialPool.push('WALL_PASS');
      if (!this.player.hasBombPass) specialPool.push('BOMB_PASS');
      if (!this.player.hasFlamePass) specialPool.push('FLAME_PASS');

      // Rotate or offer up to 2 special abilities + Mystery per stage so all 8 appear frequently
      const offset = (stageNum - 1) % Math.max(1, specialPool.length);
      if (specialPool.length > 0) {
        placeHiddenPowerUp(specialPool[offset]);
        if (specialPool.length > 1) {
          placeHiddenPowerUp(specialPool[(offset + 1) % specialPool.length]);
        }
      }
      placeHiddenPowerUp('MYSTERY');

      if (stageNum <= 2) {
        placeHiddenPowerUp('BOMB_UP');
        placeHiddenPowerUp('FIRE_UP');
      }
    }

    // 3. Spawn monsters across open tiles
    const openSpots: { col: number; row: number }[] = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < this.gridCols - 1; c++) {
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

    const spawnList: EnemyType[] = [];
    const isCompact = this.mapMode === 'COMPACT';
    if (isDemo) {
      spawnList.push(
        'BALLOOM',
        'BALLOOM',
        'ONION',
        'BARREL',
        ...(isCompact ? ([] as EnemyType[]) : (['BALLOOM', 'ONION', 'GHOST'] as EnemyType[]))
      );
    } else {
      const balloomCount = isCompact
        ? Math.max(2, 4 - Math.floor(stageNum / 3))
        : Math.max(2, 5 - Math.floor(stageNum / 3));
      const onionCount = isCompact
        ? Math.min(3, stageNum)
        : Math.min(5, 1 + stageNum);
      const barrelCount =
        stageNum >= 2
          ? Math.min(isCompact ? 2 : 4, Math.floor(stageNum / 2) + 1)
          : 0;
      const ghostCount =
        stageNum >= 3
          ? Math.min(isCompact ? 2 : 3, Math.floor((stageNum - 1) / 2))
          : 0;

      for (let i = 0; i < balloomCount; i++) spawnList.push('BALLOOM');
      for (let i = 0; i < onionCount; i++) spawnList.push('ONION');
      for (let i = 0; i < barrelCount; i++) spawnList.push('BARREL');
      for (let i = 0; i < ghostCount; i++) spawnList.push('GHOST');
    }

    for (let i = 0; i < spawnList.length && openSpots.length > 0; i++) {
      const spot = openSpots.pop()!;
      this.spawnEnemy(spawnList[i], spot.col, spot.row, stageNum);
    }

    this.player.x = 1.5 * TILE_SIZE;
    this.player.y = 1.5 * TILE_SIZE;
    this.player.dir = 'down';
    this.player.invulnTimer = isDemo ? 9999 : 1.8;
  }

  private spawnBonusWave(stageNum: number, count: number): void {
    const types: EnemyType[] = ['BALLOOM', 'ONION', 'BARREL', 'GHOST'];
    const spots: { col: number; row: number }[] = [];
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < this.gridCols - 1; c++) {
        if (this.grid[r][c] === TileType.EMPTY) {
          const px = Math.floor(this.player.x / TILE_SIZE);
          const py = Math.floor(this.player.y / TILE_SIZE);
          if (Math.abs(c - px) + Math.abs(r - py) >= 4) {
            spots.push({ col: c, row: r });
          }
        }
      }
    }
    for (let i = 0; i < count && spots.length > 0; i++) {
      const idx = Math.floor(Math.random() * spots.length);
      const spot = spots.splice(idx, 1)[0];
      const t = types[Math.floor(Math.random() * types.length)];
      this.spawnEnemy(t, spot.col, spot.row, stageNum);
    }
  }

  private spawnEnemy(
    type: EnemyType,
    col: number,
    row: number,
    stageNum: number
  ): void {
    const validDirs = ALL_DIRS.filter((d) => {
      const nc = col + DIR_DELTAS[d].dc;
      const nr = row + DIR_DELTAS[d].dr;
      if (type === 'PONTAN') return true;
      if (type === 'GHOST') {
        return this.grid[nr]?.[nc] !== undefined && this.grid[nr][nc] !== TileType.SOLID;
      }
      return this.grid[nr]?.[nc] === TileType.EMPTY;
    });
    const dir =
      validDirs[Math.floor(Math.random() * Math.max(1, validDirs.length))] ??
      'left';

    const speedBonus = Math.min(24, (stageNum - 1) * 3);
    let baseSpeed = 58 + speedBonus;
    let points = 100;
    if (type === 'ONION') {
      baseSpeed = 84 + speedBonus;
      points = 250;
    } else if (type === 'BARREL') {
      baseSpeed = 104 + speedBonus;
      points = 400;
    } else if (type === 'GHOST') {
      baseSpeed = 72 + speedBonus;
      points = 600;
    } else if (type === 'PONTAN') {
      baseSpeed = 142;
      points = 1000;
    }

    this.enemies.push({
      id: this.nextEntityId++,
      type,
      x: (col + 0.5) * TILE_SIZE,
      y: (row + 0.5) * TILE_SIZE,
      dir,
      speed: baseSpeed,
      animTimer: Math.random() * 5,
      chasing: type === 'PONTAN' || type === 'GHOST',
      points,
      alive: true,
      deathTimer: 0,
    });
  }

  private spawnAlarmWave(count: number, preferTypes: EnemyType[]): void {
    const spots: { col: number; row: number }[] = [];
    const pCol = Math.floor(this.player.x / TILE_SIZE);
    const pRow = Math.floor(this.player.y / TILE_SIZE);
    for (let r = 1; r < GRID_ROWS - 1; r++) {
      for (let c = 1; c < this.gridCols - 1; c++) {
        if (this.grid[r][c] === TileType.EMPTY) {
          if (Math.abs(c - pCol) + Math.abs(r - pRow) >= 4) {
            spots.push({ col: c, row: r });
          }
        }
      }
    }
    for (let i = 0; i < count && spots.length > 0; i++) {
      const idx = Math.floor(Math.random() * spots.length);
      const spot = spots.splice(idx, 1)[0];
      const t = preferTypes[i % preferTypes.length];
      this.spawnEnemy(t, spot.col, spot.row, this.stage);
    }
    this.door.unlocked = false;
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

    if (this.status === 'STAGE_INTRO') {
      this.stageIntroTimer -= dt;
      if (this.stageIntroTimer <= 0) {
        this.status = 'PLAYING';
        this.pushHud(true);
      }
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

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Timers
    if (this.door.hitImmunity > 0) {
      this.door.hitImmunity = Math.max(0, this.door.hitImmunity - dt);
    }

    if (this.player.alive) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);

      if (this.isBonusStage) {
        this.bonusWaveTimer -= dt;
        const aliveCount = this.enemies.filter((e) => e.alive).length;
        if (this.bonusWaveTimer <= 0 || aliveCount < 5) {
          this.bonusWaveTimer = 2.5;
          if (aliveCount < 11) {
            this.spawnBonusWave(this.stage, 4);
          }
        }
        if (this.timeLeft <= 0) {
          this.completeStage();
          return;
        }
      } else {
        if (this.timeLeft <= 45 && !this.pontanActive) {
          retroAudio.setHurryUp(true);
        }
        if (this.timeLeft <= 0 && !this.pontanActive) {
          this.triggerPontanEvent();
        }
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

  private triggerPontanEvent(): void {
    this.pontanActive = true;
    retroAudio.setHurryUp(true);
    retroAudio.playPontanAlarm();
    this.spawnAlarmWave(4, ['PONTAN']);
    this.popups.push({
      x: this.player.x,
      y: Math.max(24, this.player.y - 24),
      text: 'HẾT GIỜ! PONTAN XUẤT HIỆN!',
      color: '#FACC15',
      life: 2.0,
    });
    this.pushHud(true);
  }

  private updateDemoAttract(dt: number): void {
    this.demoTimer += dt;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.animTimer += dt;
      this.moveEnemyRandomly(enemy, dt, enemy.type === 'GHOST');
    }
    if (this.demoTimer > 2.4 && this.bombs.length < 3) {
      this.demoTimer = 0;
      const col = 3 + Math.floor(Math.random() * Math.max(1, this.gridCols - 6));
      const row = 3 + Math.floor(Math.random() * (GRID_ROWS - 6));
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
          p.x = 1.5 * TILE_SIZE;
          p.y = 1.5 * TILE_SIZE;
          p.dir = 'down';
          p.alive = true;
          p.invulnTimer = 2.2;
          p.passThroughBombIds.clear();
        } else {
          this.status = 'GAME_OVER';
          retroAudio.stopBgm();
          retroAudio.playGameOver();
          this.saveHighScore();
          this.pushHud(true);
        }
      }
      return;
    }

    if (p.invulnTimer > 0 && !this.isBonusStage) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }
    if (p.mysteryTimer > 0) {
      p.mysteryTimer = Math.max(0, p.mysteryTimer - dt);
    }

    if (input.bombJustPressed) {
      this.tryPlaceBomb();
    }

    if (
      input.remoteDetonateJustPressed &&
      p.hasRemote &&
      this.bombs.length > 0
    ) {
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

    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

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

    for (const bombId of Array.from(p.passThroughBombIds)) {
      const bomb = this.bombs.find((b) => b.id === bombId);
      if (
        !bomb ||
        !this.circleOverlapsTile(p.x, p.y, 11, bomb.col, bomb.row)
      ) {
        p.passThroughBombIds.delete(bombId);
      }
    }
  }

  private movePlayerWithCornerAssist(
    dx: number,
    dy: number,
    step: number
  ): void {
    const p = this.player;
    const radius = 11;

    const targetX = p.x + dx * step;
    const targetY = p.y + dy * step;

    if (!this.collidesWithObstacles(targetX, targetY, radius, true, false)) {
      p.x = targetX;
      p.y = targetY;
      return;
    }

    // Corner sliding assist
    const tileCol = Math.floor(p.x / TILE_SIZE);
    const tileRow = Math.floor(p.y / TILE_SIZE);
    const centerX = (tileCol + 0.5) * TILE_SIZE;
    const centerY = (tileRow + 0.5) * TILE_SIZE;
    const assistThreshold = TILE_SIZE * 0.48;

    if (dx !== 0) {
      const targetCol = Math.floor((p.x + dx * (radius + 5)) / TILE_SIZE);
      if (this.isTileWalkable(targetCol, tileRow, true, false)) {
        const offsetY = centerY - p.y;
        if (Math.abs(offsetY) <= assistThreshold && Math.abs(offsetY) > 0.4) {
          const nudge = Math.sign(offsetY) * Math.min(step, Math.abs(offsetY));
          if (!this.collidesWithObstacles(p.x, p.y + nudge, radius, true, false)) {
            p.y += nudge;
          }
        }
      }
    } else if (dy !== 0) {
      const targetRow = Math.floor((p.y + dy * (radius + 5)) / TILE_SIZE);
      if (this.isTileWalkable(tileCol, targetRow, true, false)) {
        const offsetX = centerX - p.x;
        if (Math.abs(offsetX) <= assistThreshold && Math.abs(offsetX) > 0.4) {
          const nudge = Math.sign(offsetX) * Math.min(step, Math.abs(offsetX));
          if (!this.collidesWithObstacles(p.x + nudge, p.y, radius, true, false)) {
            p.x += nudge;
          }
        }
      }
    }
  }

  private circleOverlapsTile(
    cx: number,
    cy: number,
    r: number,
    col: number,
    row: number
  ): boolean {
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

  private isTileWalkable(
    col: number,
    row: number,
    isPlayer: boolean,
    canPassBricks: boolean
  ): boolean {
    if (col < 0 || col >= this.gridCols || row < 0 || row >= GRID_ROWS) return false;
    const tile = this.grid[row][col];
    if (tile === TileType.SOLID) return false;
    if (tile === TileType.BRICK) {
      if (isPlayer) {
        if (!this.player.hasWallPass) return false;
      } else if (!canPassBricks) {
        return false;
      }
    }
    for (const bomb of this.bombs) {
      if (bomb.col === col && bomb.row === row) {
        if (
          isPlayer &&
          (this.player.hasBombPass || this.player.passThroughBombIds.has(bomb.id))
        ) {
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
    isPlayer: boolean,
    canPassBricks: boolean
  ): boolean {
    const minCol = Math.floor((cx - radius) / TILE_SIZE);
    const maxCol = Math.floor((cx + radius) / TILE_SIZE);
    const minRow = Math.floor((cy - radius) / TILE_SIZE);
    const maxRow = Math.floor((cy + radius) / TILE_SIZE);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        if (!this.isTileWalkable(c, r, isPlayer, canPassBricks)) {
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
    const effectiveMax = this.isBonusStage ? 99 : p.maxBombs;
    if (this.bombs.length >= effectiveMax) return;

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
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.025);

    const tiles = this.computeFlameTiles(bomb.col, bomb.row, bomb.range, true);
    this.flames.push({
      id: this.nextEntityId++,
      timer: FLAME_DURATION_SECONDS,
      tiles,
    });

    for (const ft of tiles) {
      const cx = (ft.col + 0.5) * TILE_SIZE;
      const cy = (ft.row + 0.5) * TILE_SIZE;
      this.spawnSparks(cx, cy, ft.kind === 'center' ? 8 : 4, false);

      for (const other of this.bombs) {
        if (
          other.col === ft.col &&
          other.row === ft.row &&
          other.timer > 0.03
        ) {
          other.timer = 0.03;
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
        if (c < 0 || c >= this.gridCols || r < 0 || r >= GRID_ROWS) break;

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
        this.door.hitImmunity = FLAME_DURATION_SECONDS + 0.25;
        this.door.unlocked =
          this.enemies.filter((e) => e.alive).length === 0;
      }
      if (hidden.powerUp) {
        this.revealedItems.push({
          id: this.nextEntityId++,
          col,
          row,
          type: hidden.powerUp,
          spawnImmunity: FLAME_DURATION_SECONDS + 0.2,
        });
      }
    }
  }

  private updateFlames(dt: number): void {
    for (let i = this.flames.length - 1; i >= 0; i--) {
      const f = this.flames[i];
      f.timer -= dt;

      const flameImmune =
        this.isBonusStage ||
        this.player.hasFlamePass ||
        this.player.mysteryTimer > 0 ||
        this.player.invulnTimer > 0;

      for (const ft of f.tiles) {
        if (this.player.alive && !flameImmune) {
          if (
            this.circleOverlapsTile(
              this.player.x,
              this.player.y,
              10,
              ft.col,
              ft.row
            )
          ) {
            this.killPlayer();
          }
        }

        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (
            this.circleOverlapsTile(enemy.x, enemy.y, 11, ft.col, ft.row)
          ) {
            this.killEnemy(enemy);
          }
        }

        // Classic NES rule: flame hitting revealed Exit Door spawns extra enemies!
        if (
          !this.isBonusStage &&
          this.door.revealed &&
          this.door.hitImmunity <= 0 &&
          this.door.col === ft.col &&
          this.door.row === ft.row
        ) {
          this.door.hitImmunity = 1.5;
          retroAudio.playPontanAlarm();
          this.spawnAlarmWave(3, ['ONION', 'BARREL', 'GHOST']);
          this.popups.push({
            x: (this.door.col + 0.5) * TILE_SIZE,
            y: this.door.row * TILE_SIZE,
            text: 'CỬA BỊ CHÁY! +QUÁI!',
            color: '#F87171',
            life: 1.5,
          });
          this.pushHud(true);
        }

        // Classic NES rule: flame hitting revealed Power-Up destroys it & spawns new enemies!
        for (let k = this.revealedItems.length - 1; k >= 0; k--) {
          const item = this.revealedItems[k];
          if (
            item.spawnImmunity <= 0 &&
            item.col === ft.col &&
            item.row === ft.row
          ) {
            this.spawnSparks(
              (item.col + 0.5) * TILE_SIZE,
              (item.row + 0.5) * TILE_SIZE,
              8,
              true
            );
            this.revealedItems.splice(k, 1);
            retroAudio.playPontanAlarm();
            this.spawnAlarmWave(2, ['BALLOOM', 'BARREL']);
            this.popups.push({
              x: (item.col + 0.5) * TILE_SIZE,
              y: item.row * TILE_SIZE,
              text: 'MẤT ĐỒ! +QUÁI!',
              color: '#FB923C',
              life: 1.4,
            });
            this.pushHud(true);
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
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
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
        : enemy.type === 'BARREL'
          ? ['#D97706', '#FDBA74', '#64748B']
          : enemy.type === 'GHOST'
            ? ['#A78BFA', '#DDD6FE', '#7C3AED']
            : enemy.type === 'PONTAN'
              ? ['#FACC15', '#FEF08A', '#EA580C']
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

    if (!this.isBonusStage) {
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
    }
    this.pushHud(true);
  }

  private killPlayer(): void {
    if (!this.player.alive) return;
    this.player.alive = false;
    this.player.deathTimer = 1.05;
    this.player.lives -= 1;
    this.triggerShake(0.35, 6);
    retroAudio.playDeath();
    this.pushHud(true);
  }

  private updateEnemies(dt: number): void {
    const enemyImmune =
      this.isBonusStage ||
      this.player.mysteryTimer > 0 ||
      this.player.invulnTimer > 0;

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

      if (e.type === 'PONTAN') {
        this.moveEnemyPontan(e, dt);
      } else if (e.type === 'GHOST') {
        this.moveEnemyChaser(e, dt, true);
      } else if (e.type === 'ONION' || e.type === 'BARREL') {
        this.moveEnemyChaser(e, dt, false);
      } else {
        this.moveEnemyRandomly(e, dt, false);
      }

      if (this.player.alive && !enemyImmune) {
        const dx = this.player.x - e.x;
        const dy = this.player.y - e.y;
        if (dx * dx + dy * dy < 19 * 19) {
          this.killPlayer();
        }
      }
    }
  }

  private moveEnemyPontan(e: Enemy, dt: number): void {
    // Flies smoothly straight toward player, ignoring all inner walls/bricks
    const dx = this.player.x - e.x;
    const dy = this.player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const step = e.speed * dt;
    e.x += (dx / dist) * step;
    e.y += (dy / dist) * step;
    e.x = Math.max(1.2 * TILE_SIZE, Math.min(this.worldWidth - 1.2 * TILE_SIZE, e.x));
    e.y = Math.max(1.2 * TILE_SIZE, Math.min(this.worldHeight - 1.2 * TILE_SIZE, e.y));
    if (Math.abs(dx) > Math.abs(dy)) {
      e.dir = dx < 0 ? 'left' : 'right';
    } else {
      e.dir = dy < 0 ? 'up' : 'down';
    }
  }

  private moveEnemyRandomly(
    e: Enemy,
    dt: number,
    canPassBricks: boolean
  ): void {
    const step = e.speed * dt;
    const col = Math.floor(e.x / TILE_SIZE);
    const row = Math.floor(e.y / TILE_SIZE);
    const centerX = (col + 0.5) * TILE_SIZE;
    const centerY = (row + 0.5) * TILE_SIZE;

    const delta = DIR_DELTAS[e.dir];
    const nextX = e.x + delta.dc * step;
    const nextY = e.y + delta.dr * step;

    const blocked = this.collidesWithObstacles(
      nextX,
      nextY,
      12,
      false,
      canPassBricks
    );
    const nearCenter =
      Math.abs(e.x - centerX) <= step + 1 &&
      Math.abs(e.y - centerY) <= step + 1;

    if (blocked || (nearCenter && Math.random() < 0.25)) {
      if (nearCenter) {
        e.x = centerX;
        e.y = centerY;
      }
      const openDirs = ALL_DIRS.filter((d) =>
        this.isTileWalkable(
          col + DIR_DELTAS[d].dc,
          row + DIR_DELTAS[d].dr,
          false,
          canPassBricks
        )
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
      if (delta.dc !== 0) e.y += (centerY - e.y) * Math.min(1, dt * 10);
      if (delta.dr !== 0) e.x += (centerX - e.x) * Math.min(1, dt * 10);
    }
  }

  private moveEnemyChaser(
    e: Enemy,
    dt: number,
    canPassBricks: boolean
  ): void {
    const step = e.speed * dt;
    const col = Math.floor(e.x / TILE_SIZE);
    const row = Math.floor(e.y / TILE_SIZE);
    const centerX = (col + 0.5) * TILE_SIZE;
    const centerY = (row + 0.5) * TILE_SIZE;

    const pCol = Math.floor(this.player.x / TILE_SIZE);
    const pRow = Math.floor(this.player.y / TILE_SIZE);

    const nearCenter =
      Math.abs(e.x - centerX) <= step + 1.5 &&
      Math.abs(e.y - centerY) <= step + 1.5;
    const delta = DIR_DELTAS[e.dir];
    const blocked = this.collidesWithObstacles(
      e.x + delta.dc * step,
      e.y + delta.dr * step,
      12,
      false,
      canPassBricks
    );

    if (nearCenter || blocked) {
      if (nearCenter) {
        e.x = centerX;
        e.y = centerY;
      }
      const chaseDir = this.findBfsDirection(
        col,
        row,
        pCol,
        pRow,
        canPassBricks
      );
      if (chaseDir) {
        e.dir = chaseDir;
        e.chasing = true;
      } else {
        e.chasing = false;
        const openDirs = ALL_DIRS.filter((d) =>
          this.isTileWalkable(
            col + DIR_DELTAS[d].dc,
            row + DIR_DELTAS[d].dr,
            false,
            canPassBricks
          )
        );
        if (openDirs.length > 0) {
          openDirs.sort((a, b) => {
            const da =
              Math.abs(col + DIR_DELTAS[a].dc - pCol) +
              Math.abs(row + DIR_DELTAS[a].dr - pRow);
            const db =
              Math.abs(col + DIR_DELTAS[b].dc - pCol) +
              Math.abs(row + DIR_DELTAS[b].dr - pRow);
            return da - db;
          });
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
    if (!this.collidesWithObstacles(nx, ny, 12, false, canPassBricks)) {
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
    goalRow: number,
    canPassBricks: boolean
  ): Direction | null {
    if (startCol === goalCol && startRow === goalRow) return null;

    const visited = new Set<string>();
    visited.add(this.cellKey(startCol, startRow));

    const queue: { col: number; row: number; firstDir: Direction }[] = [];

    for (const d of ALL_DIRS) {
      const nc = startCol + DIR_DELTAS[d].dc;
      const nr = startRow + DIR_DELTAS[d].dr;
      if (this.isTileWalkable(nc, nr, false, canPassBricks)) {
        if (nc === goalCol && nr === goalRow) return d;
        visited.add(this.cellKey(nc, nr));
        queue.push({ col: nc, row: nr, firstDir: d });
      }
    }

    let checks = 0;
    while (queue.length > 0 && checks < 420) {
      checks++;
      const cur = queue.shift()!;
      for (const d of ALL_DIRS) {
        const nc = cur.col + DIR_DELTAS[d].dc;
        const nr = cur.row + DIR_DELTAS[d].dr;
        const key = this.cellKey(nc, nr);
        if (visited.has(key)) continue;
        if (!this.isTileWalkable(nc, nr, false, canPassBricks)) continue;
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
        this.addScore(200);

        let label = '+VẬT PHẨM!';
        let color = '#FACC15';

        switch (item.type) {
          case 'BOMB_UP':
            this.player.maxBombs = Math.min(8, this.player.maxBombs + 1);
            label = '+1 BOM';
            color = '#60A5FA';
            break;
          case 'FIRE_UP':
            this.player.fireRange = Math.min(7, this.player.fireRange + 1);
            label = '+1 LỬA';
            color = '#FB923C';
            break;
          case 'SPEED_UP':
            this.player.speed = Math.min(184, this.player.speed + 18);
            label = '+TỐC ĐỘ!';
            color = '#38BDF8';
            break;
          case 'REMOTE':
            this.player.hasRemote = true;
            label = '+KÍCH NỔ!';
            color = '#38BDF8';
            break;
          case 'WALL_PASS':
            this.player.hasWallPass = true;
            label = '+XUYÊN GẠCH!';
            color = '#C084FC';
            break;
          case 'BOMB_PASS':
            this.player.hasBombPass = true;
            label = '+XUYÊN BOM!';
            color = '#67E8F9';
            break;
          case 'FLAME_PASS':
            this.player.hasFlamePass = true;
            label = '+MIỄN LỬA!';
            color = '#60A5FA';
            break;
          case 'MYSTERY':
            this.player.mysteryTimer = 10.0;
            label = 'BẤT TỬ 10s!';
            color = '#F472B6';
            break;
        }

        this.popups.push({
          x: (item.col + 0.5) * TILE_SIZE,
          y: item.row * TILE_SIZE,
          text: label,
          color,
          life: 1.2,
        });
        this.pushHud(true);
      }
    }
  }

  private checkWinCondition(): void {
    if (
      this.isBonusStage ||
      !this.player.alive ||
      !this.door.revealed ||
      !this.door.unlocked
    ) {
      return;
    }
    const pCol = Math.floor(this.player.x / TILE_SIZE);
    const pRow = Math.floor(this.player.y / TILE_SIZE);
    if (pCol === this.door.col && pRow === this.door.row) {
      this.completeStage();
    }
  }

  private completeStage(): void {
    this.status = 'STAGE_CLEAR';
    this.stageClearDelay = 2.6;
    if (this.isBonusStage) {
      this.stageClearBonus = 1000;
      this.pendingBonusStage = false;
    } else {
      this.stageClearBonus = Math.round(this.timeLeft) * 10 + this.stage * 200;
      if (this.stage % 5 === 0) {
        this.pendingBonusStage = true;
      }
    }
    this.addScore(this.stageClearBonus);
    this.saveHighScore();
    retroAudio.stopBgm();
    retroAudio.playStageClear();
    this.pushHud(true);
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

  private spawnSparks(
    cx: number,
    cy: number,
    count: number,
    electricBlue: boolean
  ): void {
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
      mapMode: this.mapMode,
      stage: this.stage,
      isBonusStage: this.isBonusStage,
      score: this.score,
      highScore: this.highScore,
      lives: this.player.lives,
      maxBombs: this.isBonusStage ? 99 : this.player.maxBombs,
      activeBombs: this.bombs.length,
      fireRange: this.player.fireRange,
      speedLevel: Math.round((this.player.speed - 112) / 18) + 1,
      hasRemote: this.player.hasRemote,
      hasWallPass: this.player.hasWallPass,
      hasBombPass: this.player.hasBombPass,
      hasFlamePass: this.player.hasFlamePass,
      mysteryTime: Math.ceil(this.player.mysteryTimer),
      enemiesRemaining: this.enemies.filter((e) => e.alive).length,
      doorUnlocked: this.door.unlocked,
      timeLeft: Math.ceil(this.timeLeft),
      pontanActive: this.pontanActive,
      stageClearBonus: this.stageClearBonus,
    });
  }

  public render(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    let camW: number;
    let camH: number;

    if (this.mapMode === 'COMPACT') {
      camW = this.worldWidth;
      camH = this.worldHeight;
      this.lastCamW = camW;
      this.lastCamH = camH;
      this.camX = 0;
      this.camY = 0;
    } else {
      const aspect = Math.max(0.45, viewW / Math.max(1, viewH));
      camH = Math.max(
        8.5 * TILE_SIZE,
        Math.min(
          this.worldHeight,
          Math.round((16.5 * TILE_SIZE) / Math.max(0.75, aspect))
        )
      );
      camW = camH * aspect;
      if (camW > this.worldWidth) {
        camW = this.worldWidth;
        camH = camW / aspect;
      }

      this.lastCamW = camW;
      this.lastCamH = camH;

      const maxCamX = Math.max(0, this.worldWidth - camW);
      const maxCamY = Math.max(0, this.worldHeight - camH);

      let targetCamX: number;
      let targetCamY: number;

      if (this.status === 'TITLE') {
        targetCamX = (Math.sin(this.totalTime * 0.25) * 0.5 + 0.5) * maxCamX;
        targetCamY = maxCamY * 0.5;
      } else {
        targetCamX = Math.max(0, Math.min(maxCamX, this.player.x - camW / 2));
        targetCamY = Math.max(0, Math.min(maxCamY, this.player.y - camH / 2));
      }

      const lerp = this.status === 'STAGE_INTRO' ? 1 : 0.14;
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;
    }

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
      this.camX,
      this.camY,
      camW,
      camH,
      sx,
      sy,
      this.isBonusStage
    );
  }
}
