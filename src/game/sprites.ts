import {
  Bomb,
  BrickBreakAnim,
  Enemy,
  ExitDoor,
  Flame,
  FloatingText,
  GRID_COLS,
  GRID_ROWS,
  Particle,
  Player,
  RevealedItem,
  TILE_SIZE,
  TileType,
} from './types';

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawGrassBackground(
  ctx: CanvasRenderingContext2D,
  minCol: number,
  maxCol: number,
  minRow: number,
  maxRow: number,
  worldW: number,
  worldH: number
): void {
  px(ctx, 0, 0, worldW, worldH, '#146625');
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const tx = c * TILE_SIZE;
      const ty = r * TILE_SIZE;
      if ((r + c) % 2 === 0) {
        px(ctx, tx, ty, TILE_SIZE, TILE_SIZE, '#17722A');
      }
      if ((r * 7 + c * 13) % 3 === 0) {
        px(ctx, tx + 6, ty + 8, 2, 4, '#22963A');
        px(ctx, tx + 8, ty + 10, 2, 2, '#22963A');
      }
      if ((r * 11 + c * 5) % 4 === 0) {
        px(ctx, tx + 22, ty + 20, 2, 4, '#0F4D1B');
        px(ctx, tx + 24, ty + 22, 2, 2, '#22963A');
      }
    }
  }
}

export function drawSolidWall(ctx: CanvasRenderingContext2D, col: number, row: number): void {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE;
  if (row < GRID_ROWS - 1) {
    px(ctx, x, y + TILE_SIZE, TILE_SIZE, 4, 'rgba(0, 0, 0, 0.28)');
  }
  px(ctx, x, y, TILE_SIZE, TILE_SIZE, '#7D8790');
  px(ctx, x, y, TILE_SIZE, 3, '#CFD6DC');
  px(ctx, x, y, 3, TILE_SIZE, '#B4BDC6');
  px(ctx, x, y + TILE_SIZE - 3, TILE_SIZE, 3, '#3F474F');
  px(ctx, x + TILE_SIZE - 3, y, 3, TILE_SIZE, '#4B545D');
  px(ctx, x + 5, y + 5, TILE_SIZE - 10, TILE_SIZE - 10, '#8E98A1');
  px(ctx, x + 5, y + 5, TILE_SIZE - 10, 2, '#A7B0B8');
  px(ctx, x + 5, y + TILE_SIZE - 7, TILE_SIZE - 10, 2, '#5F6870');
  px(ctx, x + 7, y + 7, 2, 2, '#4B545D');
  px(ctx, x + TILE_SIZE - 9, y + 7, 2, 2, '#4B545D');
  px(ctx, x + 7, y + TILE_SIZE - 9, 2, 2, '#4B545D');
  px(ctx, x + TILE_SIZE - 9, y + TILE_SIZE - 9, 2, 2, '#4B545D');
}

export function drawBrickBlock(ctx: CanvasRenderingContext2D, col: number, row: number): void {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE;
  if (row < GRID_ROWS - 1) {
    px(ctx, x, y + TILE_SIZE, TILE_SIZE, 3, 'rgba(0, 0, 0, 0.25)');
  }
  px(ctx, x, y, TILE_SIZE, TILE_SIZE, '#5E230B');
  px(ctx, x + 1, y + 1, 14, 8, '#D2642A');
  px(ctx, x + 1, y + 1, 14, 2, '#EB8A4B');
  px(ctx, x + 17, y + 1, 14, 8, '#C85A22');
  px(ctx, x + 17, y + 1, 14, 2, '#EB8A4B');

  px(ctx, x + 1, y + 11, 7, 9, '#BA501D');
  px(ctx, x + 1, y + 11, 7, 2, '#DF7A3D');
  px(ctx, x + 10, y + 11, 13, 9, '#D2642A');
  px(ctx, x + 10, y + 11, 13, 2, '#EB8A4B');
  px(ctx, x + 25, y + 11, 6, 9, '#BA501D');
  px(ctx, x + 25, y + 11, 6, 2, '#DF7A3D');

  px(ctx, x + 1, y + 22, 14, 9, '#C85A22');
  px(ctx, x + 1, y + 22, 14, 2, '#DF7A3D');
  px(ctx, x + 17, y + 22, 14, 9, '#BA501D');
  px(ctx, x + 17, y + 22, 14, 2, '#DF7A3D');
}

export function drawBrickBreak(ctx: CanvasRenderingContext2D, anim: BrickBreakAnim): void {
  const x = anim.col * TILE_SIZE;
  const y = anim.row * TILE_SIZE;
  const progress = 1 - anim.timer / 0.32;
  const spread = Math.round(progress * 8);
  const alpha = Math.max(0, 1 - progress);
  ctx.save();
  ctx.globalAlpha = alpha;
  px(ctx, x + 4 - spread, y + 4 - spread, 9, 7, '#D2642A');
  px(ctx, x + 18 + spread, y + 4 - spread, 9, 7, '#EB8A4B');
  px(ctx, x + 4 - spread, y + 18 + spread, 9, 7, '#BA501D');
  px(ctx, x + 18 + spread, y + 18 + spread, 9, 7, '#D2642A');
  ctx.restore();
}

export function drawExitDoor(
  ctx: CanvasRenderingContext2D,
  door: ExitDoor,
  time: number
): void {
  if (!door.revealed) return;
  const x = door.col * TILE_SIZE;
  const y = door.row * TILE_SIZE;

  px(ctx, x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4, '#1E293B');
  px(ctx, x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8, '#64748B');
  px(ctx, x + 4, y + 4, TILE_SIZE - 8, 2, '#CBD5E1');

  if (door.unlocked) {
    const pulse = Math.sin(time * 8) > 0;
    px(ctx, x + 7, y + 7, TILE_SIZE - 14, TILE_SIZE - 14, pulse ? '#10B981' : '#34D399');
    px(ctx, x + 10, y + 10, TILE_SIZE - 20, TILE_SIZE - 20, '#FEF08A');
    px(ctx, x + 9, y + 18, 14, 2, '#065F46');
    px(ctx, x + 9, y + 22, 14, 2, '#065F46');
  } else {
    px(ctx, x + 7, y + 7, TILE_SIZE - 14, TILE_SIZE - 14, '#334155');
    px(ctx, x + 9, y + 10, 14, 2, '#94A3B8');
    px(ctx, x + 9, y + 15, 14, 2, '#94A3B8');
    px(ctx, x + 9, y + 20, 14, 2, '#94A3B8');
    px(ctx, x + 14, y + 13, 4, 5, '#EF4444');
  }
}

export function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  item: RevealedItem,
  time: number
): void {
  const x = item.col * TILE_SIZE;
  const y = item.row * TILE_SIZE;
  const flash = Math.sin(time * 10) > 0;

  px(ctx, x + 3, y + 3, TILE_SIZE - 6, TILE_SIZE - 6, '#0F172A');
  px(ctx, x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8, flash ? '#FACC15' : '#EAB308');
  px(ctx, x + 6, y + 6, TILE_SIZE - 12, TILE_SIZE - 12, '#1E293B');

  switch (item.type) {
    case 'BOMB_UP':
      px(ctx, x + 11, y + 13, 10, 10, '#020617');
      px(ctx, x + 13, y + 11, 6, 2, '#94A3B8');
      px(ctx, x + 15, y + 9, 2, 2, '#F97316');
      px(ctx, x + 13, y + 15, 3, 3, '#CBD5E1');
      px(ctx, x + 20, y + 8, 2, 6, '#4ADE80');
      px(ctx, x + 18, y + 10, 6, 2, '#4ADE80');
      break;

    case 'FIRE_UP':
      px(ctx, x + 13, y + 8, 6, 14, '#F97316');
      px(ctx, x + 10, y + 12, 12, 10, '#EF4444');
      px(ctx, x + 13, y + 14, 6, 8, '#FACC15');
      px(ctx, x + 15, y + 17, 2, 5, '#FEF9C3');
      break;

    case 'SPEED_UP':
      // Classic winged skate / lightning boot
      px(ctx, x + 9, y + 19, 14, 4, '#38BDF8');
      px(ctx, x + 10, y + 13, 7, 6, '#0284C7');
      px(ctx, x + 10, y + 9, 5, 4, '#E0F2FE');
      px(ctx, x + 17, y + 10, 6, 3, '#FACC15');
      px(ctx, x + 19, y + 14, 5, 2, '#FEF08A');
      break;

    case 'SPEED_BOOT':
      // Turbo Speed Boot: crimson-gold winged racing boot
      px(ctx, x + 8, y + 19, 16, 4, '#F59E0B');
      px(ctx, x + 9, y + 20, 14, 2, '#FEF08A');
      px(ctx, x + 9, y + 13, 8, 6, '#DC2626');
      px(ctx, x + 10, y + 8, 6, 5, '#EF4444');
      px(ctx, x + 10, y + 8, 6, 2, '#FDE047');
      px(ctx, x + 17, y + 9, 6, 3, '#F8FAFC');
      px(ctx, x + 19, y + 12, 5, 3, '#FACC15');
      px(ctx, x + 21, y + 15, 3, 2, '#F97316');
      break;

    case 'REMOTE':
      px(ctx, x + 19, y + 7, 2, 6, '#94A3B8');
      px(ctx, x + 18, y + 6, 4, 2, '#EF4444');
      px(ctx, x + 10, y + 12, 12, 12, '#0284C7');
      px(ctx, x + 11, y + 13, 10, 10, '#38BDF8');
      px(ctx, x + 13, y + 16, 6, 4, '#EF4444');
      px(ctx, x + 14, y + 17, 2, 2, '#FEF08A');
      break;

    case 'WALL_PASS':
      // Brick + ghost arrow passing through
      px(ctx, x + 9, y + 10, 14, 12, '#9A3412');
      px(ctx, x + 9, y + 15, 14, 2, '#451A03');
      px(ctx, x + 13, y + 8, 6, 16, '#E2E8F0');
      px(ctx, x + 11, y + 11, 10, 4, '#A855F7');
      break;

    case 'BOMB_PASS':
      // Bomb silhouette with cyan pass-through aura
      px(ctx, x + 10, y + 11, 12, 12, '#020617');
      px(ctx, x + 12, y + 13, 8, 8, '#38BDF8');
      px(ctx, x + 14, y + 15, 4, 4, '#020617');
      px(ctx, x + 15, y + 8, 2, 3, '#FACC15');
      break;

    case 'PIERCE_BOMB':
      // Wall-piercing bomb: glowing crimson/orange bomb blasting through brick
      px(ctx, x + 8, y + 10, 16, 12, '#7C2D12');
      px(ctx, x + 8, y + 15, 16, 2, '#451A03');
      px(ctx, x + 11, y + 12, 10, 10, '#020617');
      px(ctx, x + 13, y + 14, 6, 6, '#F97316');
      px(ctx, x + 15, y + 15, 2, 4, '#FEF08A');
      px(ctx, x + 8, y + 15, 4, 2, '#FACC15');
      px(ctx, x + 20, y + 15, 4, 2, '#FACC15');
      px(ctx, x + 15, y + 8, 2, 4, '#EF4444');
      break;

    case 'FLAME_PASS':
      // Blue shield with orange flame inside (immune to fire)
      px(ctx, x + 9, y + 9, 14, 12, '#2563EB');
      px(ctx, x + 11, y + 21, 10, 3, '#1D4ED8');
      px(ctx, x + 13, y + 11, 6, 9, '#F97316');
      px(ctx, x + 14, y + 14, 4, 5, '#FEF08A');
      break;

    case 'MYSTERY':
      // Flashing golden star / invincibility crest
      px(ctx, x + 14, y + 8, 4, 16, flash ? '#FEF08A' : '#F472B6');
      px(ctx, x + 8, y + 13, 16, 4, flash ? '#F472B6' : '#38BDF8');
      px(ctx, x + 11, y + 10, 10, 10, '#FACC15');
      px(ctx, x + 14, y + 13, 4, 4, '#FFFFFF');
      break;
  }
}

export function drawBomb(ctx: CanvasRenderingContext2D, bomb: Bomb, time: number): void {
  const cx = bomb.col * TILE_SIZE + TILE_SIZE / 2;
  const cy = bomb.row * TILE_SIZE + TILE_SIZE / 2;
  const urgent = bomb.timer < 0.75;
  const speed = urgent ? 18 : 8;
  const throb = Math.sin(time * speed + bomb.pulsePhase) > 0 ? 1 : 0;
  const r = 10 + throb;

  px(ctx, cx - 9, cy + 8, 18, 4, 'rgba(0,0,0,0.35)');
  const bodyColor = bomb.pierceWalls
    ? urgent && throb
      ? '#7F1D1D'
      : '#450A0A'
    : urgent && throb
      ? '#331616'
      : '#111827';
  px(ctx, cx - r + 2, cy - r + 2, (r - 2) * 2, (r - 2) * 2, bodyColor);
  px(ctx, cx - r, cy - r + 4, r * 2, (r - 4) * 2, bodyColor);
  px(ctx, cx - r + 4, cy - r, (r - 4) * 2, r * 2, bodyColor);

  px(ctx, cx - 6, cy - 5, 4, 3, bomb.pierceWalls ? '#F97316' : '#64748B');
  px(ctx, cx - 7, cy - 3, 2, 4, bomb.pierceWalls ? '#FACC15' : '#CBD5E1');
  px(ctx, cx - 3, cy - r - 2, 6, 3, '#64748B');
  px(ctx, cx, cy - r - 5, 3, 3, '#D97706');

  const sparkOn = Math.floor(time * 24) % 2 === 0;
  px(ctx, cx + 2, cy - r - 7, 4, 4, sparkOn ? '#FEF08A' : '#EF4444');
  if (sparkOn) {
    px(ctx, cx + 4, cy - r - 9, 2, 2, '#F97316');
  }
}

export function drawFlame(ctx: CanvasRenderingContext2D, flame: Flame): void {
  const ratio = flame.timer / 0.55;
  const shrink = ratio < 0.25 ? 3 : 0;

  for (const t of flame.tiles) {
    const x = t.col * TILE_SIZE;
    const y = t.row * TILE_SIZE;

    if (t.kind === 'center') {
      px(ctx, x + 2 + shrink, y + 2 + shrink, TILE_SIZE - 4 - shrink * 2, TILE_SIZE - 4 - shrink * 2, '#EA580C');
      px(ctx, x + 5 + shrink, y + 5 + shrink, TILE_SIZE - 10 - shrink * 2, TILE_SIZE - 10 - shrink * 2, '#FACC15');
      px(ctx, x + 9 + shrink, y + 9 + shrink, TILE_SIZE - 18 - shrink * 2, TILE_SIZE - 18 - shrink * 2, '#FEF9C3');
    } else if (t.kind === 'h') {
      px(ctx, x, y + 4 + shrink, TILE_SIZE, TILE_SIZE - 8 - shrink * 2, '#EA580C');
      px(ctx, x, y + 8 + shrink, TILE_SIZE, TILE_SIZE - 16 - shrink * 2, '#FACC15');
      px(ctx, x, y + 12 + shrink, TILE_SIZE, TILE_SIZE - 24 - shrink * 2, '#FEF9C3');
    } else if (t.kind === 'v') {
      px(ctx, x + 4 + shrink, y, TILE_SIZE - 8 - shrink * 2, TILE_SIZE, '#EA580C');
      px(ctx, x + 8 + shrink, y, TILE_SIZE - 16 - shrink * 2, TILE_SIZE, '#FACC15');
      px(ctx, x + 12 + shrink, y, TILE_SIZE - 24 - shrink * 2, TILE_SIZE, '#FEF9C3');
    } else if (t.kind === 'left_end') {
      px(ctx, x + 4, y + 4 + shrink, TILE_SIZE - 4, TILE_SIZE - 8 - shrink * 2, '#EA580C');
      px(ctx, x + 8, y + 8 + shrink, TILE_SIZE - 8, TILE_SIZE - 16 - shrink * 2, '#FACC15');
      px(ctx, x + 12, y + 12 + shrink, TILE_SIZE - 12, TILE_SIZE - 24 - shrink * 2, '#FEF9C3');
    } else if (t.kind === 'right_end') {
      px(ctx, x, y + 4 + shrink, TILE_SIZE - 4, TILE_SIZE - 8 - shrink * 2, '#EA580C');
      px(ctx, x, y + 8 + shrink, TILE_SIZE - 8, TILE_SIZE - 16 - shrink * 2, '#FACC15');
      px(ctx, x, y + 12 + shrink, TILE_SIZE - 12, TILE_SIZE - 24 - shrink * 2, '#FEF9C3');
    } else if (t.kind === 'up_end') {
      px(ctx, x + 4 + shrink, y + 4, TILE_SIZE - 8 - shrink * 2, TILE_SIZE - 4, '#EA580C');
      px(ctx, x + 8 + shrink, y + 8, TILE_SIZE - 16 - shrink * 2, TILE_SIZE - 8, '#FACC15');
      px(ctx, x + 12 + shrink, y + 12, TILE_SIZE - 24 - shrink * 2, TILE_SIZE - 12, '#FEF9C3');
    } else if (t.kind === 'down_end') {
      px(ctx, x + 4 + shrink, y, TILE_SIZE - 8 - shrink * 2, TILE_SIZE - 4, '#EA580C');
      px(ctx, x + 8 + shrink, y, TILE_SIZE - 16 - shrink * 2, TILE_SIZE - 8, '#FACC15');
      px(ctx, x + 12 + shrink, y, TILE_SIZE - 24 - shrink * 2, TILE_SIZE - 12, '#FEF9C3');
    }
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: Player,
  time: number,
  isBonusStage: boolean
): void {
  if (!player.alive) {
    const p = 1 - Math.max(0, player.deathTimer) / 1.0;
    const cx = Math.round(player.x);
    const cy = Math.round(player.y);
    const s = Math.max(2, Math.round(12 * (1 - p)));
    if (Math.floor(time * 24) % 2 === 0) {
      px(ctx, cx - s, cy - s, s * 2, s * 2, '#F8FAFC');
      px(ctx, cx - s / 2, cy - s - 4, s, 4, '#F43F5E');
    } else {
      px(ctx, cx - s, cy - s, s * 2, s * 2, '#FACC15');
    }
    return;
  }

  if (player.invulnTimer > 0 && player.mysteryTimer <= 0 && !isBonusStage) {
    if (Math.floor(time * 18) % 2 === 0) return;
  }

  const cx = Math.round(player.x);
  const cy = Math.round(player.y);
  const walkPhase = player.moving ? Math.floor(player.walkTimer * 12) % 4 : 0;
  const bob = player.moving && walkPhase % 2 === 1 ? -1 : 0;
  const leftFootY = walkPhase === 1 ? 8 : 10;
  const rightFootY = walkPhase === 3 ? 8 : 10;

  // Mystery / Bonus rainbow aura shimmer
  if (player.mysteryTimer > 0 || isBonusStage) {
    const auraColors = ['#FACC15', '#38BDF8', '#EC4899', '#4ADE80'];
    const c = auraColors[Math.floor(time * 14) % auraColors.length];
    ctx.save();
    ctx.globalAlpha = 0.45;
    px(ctx, cx - 13, cy - 16, 26, 30, c);
    ctx.restore();
  }

  px(ctx, cx - 8, cy + 10, 16, 4, 'rgba(0,0,0,0.35)');
  const bootColor = player.hasSpeedBoot ? '#F59E0B' : '#EC4899';
  px(ctx, cx - 7, cy + leftFootY, 5, 4, bootColor);
  px(ctx, cx + 2, cy + rightFootY, 5, 4, bootColor);
  if (player.hasSpeedBoot) {
    px(ctx, cx - 7, cy + leftFootY + 2, 5, 2, '#FEF08A');
    px(ctx, cx + 2, cy + rightFootY + 2, 5, 2, '#FEF08A');
  }

  px(ctx, cx - 7, cy + 1 + bob, 14, 9, '#1D4ED8');
  px(ctx, cx - 5, cy + 2 + bob, 10, 6, '#F8FAFC');
  px(ctx, cx - 7, cy + 6 + bob, 14, 2, '#0F172A');
  px(ctx, cx - 2, cy + 6 + bob, 4, 2, '#FACC15');

  const armSwing = walkPhase === 1 ? -2 : walkPhase === 3 ? 2 : 0;
  px(ctx, cx - 10, cy + 1 + bob + armSwing, 4, 6, '#F8FAFC');
  px(ctx, cx - 10, cy + 5 + bob + armSwing, 4, 3, '#EC4899');
  px(ctx, cx + 6, cy + 1 + bob - armSwing, 4, 6, '#F8FAFC');
  px(ctx, cx + 6, cy + 5 + bob - armSwing, 4, 3, '#EC4899');

  px(ctx, cx - 9, cy - 12 + bob, 18, 13, '#0F172A');
  px(ctx, cx - 8, cy - 11 + bob, 16, 11, '#F8FAFC');
  px(ctx, cx - 6, cy - 13 + bob, 12, 2, '#F8FAFC');
  px(ctx, cx - 6, cy - 13 + bob, 12, 1, '#CBD5E1');
  px(ctx, cx - 2, cy - 16 + bob, 4, 3, '#EC4899');
  px(ctx, cx - 1, cy - 16 + bob, 2, 1, '#FBCFE8');

  if (player.dir === 'up') {
    px(ctx, cx - 6, cy - 9 + bob, 12, 7, '#E2E8F0');
    px(ctx, cx - 4, cy - 7 + bob, 8, 2, '#94A3B8');
  } else {
    const faceShift = player.dir === 'left' ? -2 : player.dir === 'right' ? 2 : 0;
    px(ctx, cx - 6 + faceShift, cy - 8 + bob, 12, 7, '#FED7AA');
    if (player.dir === 'left') {
      px(ctx, cx - 5, cy - 7 + bob, 2, 4, '#0F172A');
      px(ctx, cx - 1, cy - 7 + bob, 2, 4, '#0F172A');
    } else if (player.dir === 'right') {
      px(ctx, cx - 1, cy - 7 + bob, 2, 4, '#0F172A');
      px(ctx, cx + 3, cy - 7 + bob, 2, 4, '#0F172A');
    } else {
      px(ctx, cx - 4, cy - 7 + bob, 2, 4, '#0F172A');
      px(ctx, cx + 2, cy - 7 + bob, 2, 4, '#0F172A');
    }
  }
}

export function drawEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy, time: number): void {
  const cx = Math.round(enemy.x);
  const cy = Math.round(enemy.y);

  if (!enemy.alive) {
    const p = 1 - Math.max(0, enemy.deathTimer) / 0.45;
    const s = Math.max(2, Math.round(12 * (1 - p)));
    const popCol =
      enemy.type === 'BALLOOM'
        ? '#FCA5A5'
        : enemy.type === 'ONION'
          ? '#86EFAC'
          : enemy.type === 'BARREL'
            ? '#FDBA74'
            : enemy.type === 'GHOST'
              ? '#DDD6FE'
              : '#FEF08A';
    px(ctx, cx - s, cy - s, s * 2, s * 2, popCol);
    return;
  }

  const bob = Math.round(Math.sin(enemy.animTimer * 8) * 2);
  const eyeOff = enemy.dir === 'left' ? -2 : enemy.dir === 'right' ? 2 : 0;

  px(ctx, cx - 8, cy + 10, 16, 4, 'rgba(0,0,0,0.32)');

  if (enemy.type === 'BALLOOM') {
    px(ctx, cx - 10, cy - 10 + bob, 20, 18, '#991B1B');
    px(ctx, cx - 9, cy - 11 + bob, 18, 17, '#EF4444');
    px(ctx, cx - 7, cy - 13 + bob, 14, 2, '#EF4444');
    px(ctx, cx - 6, cy + 6 + bob, 12, 3, '#DC2626');
    px(ctx, cx - 7, cy - 9 + bob, 4, 4, '#FCA5A5');
    px(ctx, cx - 6 + eyeOff, cy - 5 + bob, 4, 5, '#FFFFFF');
    px(ctx, cx + 2 + eyeOff, cy - 5 + bob, 4, 5, '#FFFFFF');
    px(ctx, cx - 5 + eyeOff, cy - 4 + bob, 2, 3, '#0F172A');
    px(ctx, cx + 3 + eyeOff, cy - 4 + bob, 2, 3, '#0F172A');
    px(ctx, cx - 4, cy + 2 + bob, 8, 2, '#450A0A');
  } else if (enemy.type === 'ONION') {
    const leafSway = Math.sin(time * 12) > 0 ? 1 : -1;
    px(ctx, cx - 2 + leafSway, cy - 16 + bob, 4, 5, '#4ADE80');
    px(ctx, cx - 6, cy - 14 + bob, 4, 3, '#22C55E');
    px(ctx, cx + 2, cy - 14 + bob, 4, 3, '#22C55E');
    px(ctx, cx - 10, cy - 8 + bob, 20, 16, '#14532D');
    px(ctx, cx - 9, cy - 9 + bob, 18, 15, '#16A34A');
    px(ctx, cx - 6, cy - 11 + bob, 12, 3, '#22C55E');
    px(ctx, cx - 7, cy - 6 + bob, 4, 8, '#4ADE80');
    const step = Math.floor(enemy.animTimer * 14) % 2;
    px(ctx, cx - 7, cy + 7 + (step ? 0 : 2), 4, 4, '#15803D');
    px(ctx, cx + 3, cy + 7 + (step ? 2 : 0), 4, 4, '#15803D');
    const eyeColor = enemy.chasing ? '#FEF08A' : '#FFFFFF';
    px(ctx, cx - 6 + eyeOff, cy - 4 + bob, 5, 4, eyeColor);
    px(ctx, cx + 1 + eyeOff, cy - 4 + bob, 5, 4, eyeColor);
    px(ctx, cx - 4 + eyeOff, cy - 3 + bob, 2, 2, '#991B1B');
    px(ctx, cx + 2 + eyeOff, cy - 3 + bob, 2, 2, '#991B1B');
  } else if (enemy.type === 'BARREL') {
    // Classic NES Doll / Barrel monster (Thùng phi)
    px(ctx, cx - 10, cy - 11 + bob, 20, 20, '#451A03');
    px(ctx, cx - 9, cy - 10 + bob, 18, 18, '#D97706');
    // Iron barrel hoops
    px(ctx, cx - 10, cy - 7 + bob, 20, 3, '#64748B');
    px(ctx, cx - 10, cy + 3 + bob, 20, 3, '#64748B');
    // Vertical wood slats
    px(ctx, cx - 4, cy - 10 + bob, 2, 18, '#92400E');
    px(ctx, cx + 2, cy - 10 + bob, 2, 18, '#92400E');
    // Fierce eyes
    px(ctx, cx - 6 + eyeOff, cy - 3 + bob, 4, 4, '#FFFFFF');
    px(ctx, cx + 2 + eyeOff, cy - 3 + bob, 4, 4, '#FFFFFF');
    px(ctx, cx - 5 + eyeOff, cy - 2 + bob, 2, 2, '#DC2626');
    px(ctx, cx + 3 + eyeOff, cy - 2 + bob, 2, 2, '#DC2626');
  } else if (enemy.type === 'GHOST') {
    // Wall-phasing violet-white Ghost (Ma xuyên tường)
    ctx.save();
    ctx.globalAlpha = 0.85 + Math.sin(time * 8) * 0.12;
    px(ctx, cx - 9, cy - 12 + bob, 18, 16, '#7C3AED');
    px(ctx, cx - 7, cy - 13 + bob, 14, 15, '#C4B5FD');
    px(ctx, cx - 9, cy + 2 + bob, 5, 6, '#A78BFA');
    px(ctx, cx - 2, cy + 3 + bob, 4, 6, '#C4B5FD');
    px(ctx, cx + 4, cy + 2 + bob, 5, 6, '#A78BFA');
    px(ctx, cx - 6 + eyeOff, cy - 6 + bob, 4, 5, '#0F172A');
    px(ctx, cx + 2 + eyeOff, cy - 6 + bob, 4, 5, '#0F172A');
    px(ctx, cx - 5 + eyeOff, cy - 5 + bob, 2, 2, '#38BDF8');
    px(ctx, cx + 3 + eyeOff, cy - 5 + bob, 2, 2, '#38BDF8');
    ctx.restore();
  } else {
    // PONTAN (Đồng xu ma bay cực nhanh)
    const spinPhase = Math.floor(time * 16) % 2;
    const width = spinPhase === 0 ? 22 : 16;
    const half = width / 2;
    px(ctx, cx - half, cy - 11 + bob, width, 22, '#B45309');
    px(ctx, cx - half + 2, cy - 10 + bob, width - 4, 20, '#FACC15');
    px(ctx, cx - half + 4, cy - 8 + bob, width - 8, 16, '#FEF08A');
    // Glowing angry eyes
    px(ctx, cx - 5, cy - 4 + bob, 3, 5, '#DC2626');
    px(ctx, cx + 2, cy - 4 + bob, 3, 5, '#DC2626');
    px(ctx, cx - 4, cy + 3 + bob, 8, 3, '#991B1B');
  }
}

export function drawParticlesAndPopups(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  popups: FloatingText[]
): void {
  for (const p of particles) {
    const t = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = p.kind === 'dust' ? t * 0.65 : t;

    if (p.kind === 'spark') {
      const dx = p.x - p.prevX;
      const dy = p.y - p.prevY;
      const midX = p.x - dx * 0.65;
      const midY = p.y - dy * 0.65;
      px(ctx, midX - 1, midY - 1, 2, 2, p.color);
      px(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, '#FEF9C3');
    } else if (p.kind === 'rubble') {
      px(ctx, p.x - p.size / 2 + 1, p.y - p.size / 2 + 1, p.size, p.size, 'rgba(0,0,0,0.35)');
      px(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color);
    } else {
      const s = Math.max(2, Math.round(p.size * (0.6 + (1 - t) * 0.7)));
      px(ctx, p.x - s / 2, p.y - s / 2, s, s, p.color);
    }

    ctx.restore();
  }
  for (const f of popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    ctx.restore();
  }
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  grid: TileType[][],
  door: ExitDoor,
  revealedItems: RevealedItem[],
  brickAnims: BrickBreakAnim[],
  bombs: Bomb[],
  flames: Flame[],
  enemies: Enemy[],
  player: Player,
  particles: Particle[],
  popups: FloatingText[],
  time: number,
  camX: number,
  camY: number,
  camW: number,
  camH: number,
  shakeX: number,
  shakeY: number,
  isBonusStage: boolean
): void {
  const canvasW = ctx.canvas.width;
  const canvasH = ctx.canvas.height;
  const scaleX = canvasW / camW;
  const scaleY = canvasH / camH;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.save();
  ctx.scale(scaleX, scaleY);
  ctx.translate(Math.round(-camX + shakeX), Math.round(-camY + shakeY));

  const gridRows = grid.length || GRID_ROWS;
  const gridCols = grid[0]?.length || GRID_COLS;
  const minCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
  const maxCol = Math.min(gridCols - 1, Math.ceil((camX + camW) / TILE_SIZE) + 1);
  const minRow = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
  const maxRow = Math.min(gridRows - 1, Math.ceil((camY + camH) / TILE_SIZE) + 1);

  drawGrassBackground(
    ctx,
    minCol,
    maxCol,
    minRow,
    maxRow,
    gridCols * TILE_SIZE,
    gridRows * TILE_SIZE
  );
  drawExitDoor(ctx, door, time);

  for (const item of revealedItems) {
    if (item.col >= minCol && item.col <= maxCol) {
      drawPowerUp(ctx, item, time);
    }
  }

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      if (grid[r][c] === TileType.SOLID) {
        drawSolidWall(ctx, c, r);
      } else if (grid[r][c] === TileType.BRICK) {
        drawBrickBlock(ctx, c, r);
      }
    }
  }

  for (const anim of brickAnims) {
    drawBrickBreak(ctx, anim);
  }

  for (const bomb of bombs) {
    drawBomb(ctx, bomb, time);
  }

  for (const flame of flames) {
    drawFlame(ctx, flame);
  }

  for (const enemy of enemies) {
    drawEnemy(ctx, enemy, time);
  }

  drawPlayer(ctx, player, time, isBonusStage);
  drawParticlesAndPopups(ctx, particles, popups);

  ctx.restore();
}
