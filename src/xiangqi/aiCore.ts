import { isInCheck, oppositeSide, parseFEN } from './engine';
import { lookupOpeningBook } from './openingBook';
import { AILevel, Move, PIECE, Side } from './types';

const INF = 1_000_000;
const MATE_SCORE = 100_000;
const MATE_BOUND = 90_000;
const MAX_PLY = 64;
const MOVE_BUF_STRIDE = 160;

// Packed move representation (18 bits): from (0..89) | (to << 7) | ((captured + 7) << 14)
function packMove(from: number, to: number, captured: number): number {
  return from | (to << 7) | ((captured + 7) << 14);
}

function unpackFrom(packed: number): number {
  return packed & 127;
}

function unpackTo(packed: number): number {
  return (packed >> 7) & 127;
}

function unpackCaptured(packed: number): number {
  return ((packed >> 14) & 15) - 7;
}

function unpackMove(packed: number): Move {
  return {
    from: packed & 127,
    to: (packed >> 7) & 127,
    captured: ((packed >> 14) & 15) - 7,
  };
}

// Tapered piece values [Opening/Middlegame, Endgame] in centipawns
const MG_VALUES = [0, 10000, 210, 200, 415, 920, 470, 90];
const EG_VALUES = [0, 10000, 220, 215, 455, 980, 415, 150];
const PIECE_VALUES = [0, 10000, 210, 205, 430, 950, 450, 115];

// Middlegame & Endgame Piece-Square Tables (Red perspective; Black mirrored via (9 - r)*9 + c)
const PST_PAWN_MG = new Int16Array([
   9,  9,  9, 11, 13, 11,  9,  9,  9,
  34, 46, 62, 74, 82, 74, 62, 46, 34,
  32, 44, 58, 70, 78, 70, 58, 44, 32,
  24, 34, 44, 54, 62, 54, 44, 34, 24,
  14, 22, 32, 42, 48, 42, 32, 22, 14,
   8,  0, 12,  0, 18,  0, 12,  0,  8,
   6,  0,  6,  0, 16,  0,  6,  0,  6,
   0,  0,  0,  0,  0,  0,  0,  0,  0,
   0,  0,  0,  0,  0,  0,  0,  0,  0,
   0,  0,  0,  0,  0,  0,  0,  0,  0,
]);

const PST_PAWN_EG = new Int16Array([
   6,  8, 12, 16, 18, 16, 12,  8,  6,
  44, 58, 78, 92, 98, 92, 78, 58, 44,
  40, 54, 72, 86, 94, 86, 72, 54, 40,
  28, 40, 54, 66, 74, 66, 54, 40, 28,
  16, 26, 36, 46, 52, 46, 36, 26, 16,
   4,  0,  8,  0, 12,  0,  8,  0,  4,
   2,  0,  4,  0,  8,  0,  4,  0,  2,
   0,  0,  0,  0,  0,  0,  0,  0,  0,
   0,  0,  0,  0,  0,  0,  0,  0,  0,
   0,  0,  0,  0,  0,  0,  0,  0,  0,
]);

const PST_HORSE = new Int16Array([
   0, -4,  2,  0,  2,  0,  2, -4,  0,
  -4,  4,  6, 10, -2, 10,  6,  4, -4,
   2, 10, 22, 18, 12, 18, 22, 10,  2,
   4, 14, 22, 26, 20, 26, 22, 14,  4,
   4, 18, 24, 30, 26, 30, 24, 18,  4,
   2, 14, 20, 22, 24, 22, 20, 14,  2,
   0, 10, 16, 16, 18, 16, 16, 10,  0,
  -4,  6, 14,  8, 12,  8, 14,  6, -4,
  -8,  0,  4,  6, -8,  6,  4,  0, -8,
 -10, -6,  0,  0, -6,  0,  0, -6,-10,
]);

const PST_CHARIOT = new Int16Array([
  14, 14, 12, 18, 14, 18, 12, 14, 14,
  18, 24, 20, 28, 24, 28, 20, 24, 18,
  12, 16, 14, 24, 22, 24, 14, 16, 12,
  12, 16, 14, 24, 26, 24, 14, 16, 12,
  10, 20, 18, 24, 26, 24, 18, 20, 10,
   8, 16, 14, 20, 22, 20, 14, 16,  8,
   6, 12, 12, 16, 18, 16, 12, 12,  6,
  -2, 10,  8, 14, 14, 14,  8, 10, -2,
   2, 10,  8, 14,  6, 14,  8, 10,  2,
 -12,  8,  6, 14,  0, 14,  6,  8,-12,
]);

const PST_CANNON = new Int16Array([
   4,  2,  0, -8,-10, -8,  0,  2,  4,
   2,  2,  0, -4, -6, -4,  0,  2,  2,
   2,  4,  4,  4,  6,  4,  4,  4,  2,
   0,  2,  4,  8, 12,  8,  4,  2,  0,
   0,  2,  6,  8, 14,  8,  6,  2,  0,
   0,  4,  4,  8, 16,  8,  4,  4,  0,
   0,  4,  4,  6, 14,  6,  4,  4,  0,
   4, 10,  6, 12, 34, 12,  6, 10,  4,
   0,  2,  2,  4,  8,  4,  2,  2,  0,
  -2,  0,  2,  4,  6,  4,  2,  0, -2,
]);

const PST_ADVISOR = new Int16Array([
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 6, 0, 6, 0, 0, 0,
  0, 0, 0, 0, 22, 0, 0, 0, 0,
  0, 0, 0, 8, 0, 8, 0, 0, 0,
]);

const PST_ELEPHANT = new Int16Array([
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 6, 0, 0, 0, 6, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  4, 0, 0, 0, 20, 0, 0, 0, 4,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 6, 0, 0, 0, 6, 0, 0,
]);

const PST_KING = new Int16Array([
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0,-6,-10,-6, 0, 0, 0,
  0, 0, 0,-2,  2,-2, 0, 0, 0,
  0, 0, 0, 8, 14, 8, 0, 0, 0,
]);

// Zobrist Hashing (64-bit split across two Uint32Arrays)
const ZOBRIST_HI = new Uint32Array(90 * 15);
const ZOBRIST_LO = new Uint32Array(90 * 15);
let ZOBRIST_TURN_HI = 0;
let ZOBRIST_TURN_LO = 0;

(function initZobrist() {
  let seed = 0x9e3779b9;
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed >>> 0;
  };
  for (let i = 0; i < 90 * 15; i++) {
    ZOBRIST_HI[i] = nextRand();
    ZOBRIST_LO[i] = nextRand();
  }
  ZOBRIST_TURN_HI = nextRand();
  ZOBRIST_TURN_LO = nextRand();
})();

// Flat Typed-Array Transposition Table (262,144 entries -> ~5MB, zero GC allocations)
const TT_SIZE = 1 << 19;
const TT_MASK = TT_SIZE - 1;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

const ttHi = new Uint32Array(TT_SIZE);
const ttLo = new Uint32Array(TT_SIZE);
const ttScore = new Int32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Uint8Array(TT_SIZE);
const ttAge = new Uint16Array(TT_SIZE);
const ttMove = new Int32Array(TT_SIZE);
let currentTTAge = 1;

function storeTT(
  hi: number,
  lo: number,
  depth: number,
  score: number,
  flag: number,
  move: number,
  ply: number
) {
  const idx = (hi ^ lo) & TT_MASK;
  // Prefer deeper entries or entries from the current search age
  if (
    ttFlag[idx] !== 0 &&
    ttAge[idx] === currentTTAge &&
    ttDepth[idx] > depth &&
    !(ttHi[idx] === hi && ttLo[idx] === lo)
  ) {
    return;
  }

  let normalized = score;
  if (normalized > MATE_BOUND) normalized += ply;
  else if (normalized < -MATE_BOUND) normalized -= ply;

  ttHi[idx] = hi;
  ttLo[idx] = lo;
  ttScore[idx] = normalized;
  ttDepth[idx] = depth;
  ttFlag[idx] = flag;
  ttAge[idx] = currentTTAge;
  ttMove[idx] = move;
}

function computeZobrist(board: Int8Array, turn: Side): [number, number] {
  let hi = 0;
  let lo = 0;
  for (let i = 0; i < 90; i++) {
    const p = board[i];
    if (p !== 0) {
      const slot = i * 15 + (p + 7);
      hi = (hi ^ ZOBRIST_HI[slot]) >>> 0;
      lo = (lo ^ ZOBRIST_LO[slot]) >>> 0;
    }
  }
  if (turn === 'b') {
    hi = (hi ^ ZOBRIST_TURN_HI) >>> 0;
    lo = (lo ^ ZOBRIST_TURN_LO) >>> 0;
  }
  return [hi, lo];
}

// Fast pseudo-legal packed move generator writing directly into pre-allocated Int32Array
function generatePseudoPacked(
  board: Int8Array,
  side: Side,
  outBuf: Int32Array,
  offset: number,
  capturesOnly: boolean
): number {
  let count = 0;
  const sign = side === 'r' ? 1 : -1;

  for (let idx = 0; idx < 90; idx++) {
    const p = board[idx];
    if (p === 0 || (side === 'r' ? p < 0 : p > 0)) continue;

    const r = (idx / 9) | 0;
    const c = idx % 9;
    const type = p * sign;

    switch (type) {
      case 1: {
        const rMin = side === 'r' ? 7 : 0;
        const rMax = side === 'r' ? 9 : 2;
        if (r - 1 >= rMin) {
          const to = idx - 9;
          const target = board[to];
          if (
            (capturesOnly ? target !== 0 : true) &&
            (target === 0 || (side === 'r' ? target < 0 : target > 0))
          ) {
            outBuf[offset + count++] = packMove(idx, to, target);
          }
        }
        if (r + 1 <= rMax) {
          const to = idx + 9;
          const target = board[to];
          if (
            (capturesOnly ? target !== 0 : true) &&
            (target === 0 || (side === 'r' ? target < 0 : target > 0))
          ) {
            outBuf[offset + count++] = packMove(idx, to, target);
          }
        }
        if (c - 1 >= 3) {
          const to = idx - 1;
          const target = board[to];
          if (
            (capturesOnly ? target !== 0 : true) &&
            (target === 0 || (side === 'r' ? target < 0 : target > 0))
          ) {
            outBuf[offset + count++] = packMove(idx, to, target);
          }
        }
        if (c + 1 <= 5) {
          const to = idx + 1;
          const target = board[to];
          if (
            (capturesOnly ? target !== 0 : true) &&
            (target === 0 || (side === 'r' ? target < 0 : target > 0))
          ) {
            outBuf[offset + count++] = packMove(idx, to, target);
          }
        }
        break;
      }

      case 2: {
        const rMin = side === 'r' ? 7 : 0;
        const rMax = side === 'r' ? 9 : 2;
        const dirs = [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const nr = r + dirs[d][0];
          const nc = c + dirs[d][1];
          if (nr >= rMin && nr <= rMax && nc >= 3 && nc <= 5) {
            const to = nr * 9 + nc;
            const target = board[to];
            if (
              (capturesOnly ? target !== 0 : true) &&
              (target === 0 || (side === 'r' ? target < 0 : target > 0))
            ) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
          }
        }
        break;
      }

      case 3: {
        const rMin = side === 'r' ? 5 : 0;
        const rMax = side === 'r' ? 9 : 4;
        const dirs = [
          [-2, -2, -1, -1],
          [-2, 2, -1, 1],
          [2, -2, 1, -1],
          [2, 2, 1, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const nr = r + dirs[d][0];
          const nc = c + dirs[d][1];
          if (nr >= rMin && nr <= rMax && nc >= 0 && nc <= 8) {
            if (board[(r + dirs[d][2]) * 9 + (c + dirs[d][3])] === 0) {
              const to = nr * 9 + nc;
              const target = board[to];
              if (
                (capturesOnly ? target !== 0 : true) &&
                (target === 0 || (side === 'r' ? target < 0 : target > 0))
              ) {
                outBuf[offset + count++] = packMove(idx, to, target);
              }
            }
          }
        }
        break;
      }

      case 4: {
        const jumps = [
          [-2, -1, -1, 0],
          [-2, 1, -1, 0],
          [2, -1, 1, 0],
          [2, 1, 1, 0],
          [-1, -2, 0, -1],
          [1, -2, 0, -1],
          [-1, 2, 0, 1],
          [1, 2, 0, 1],
        ];
        for (let d = 0; d < 8; d++) {
          const nr = r + jumps[d][0];
          const nc = c + jumps[d][1];
          if (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
            if (board[(r + jumps[d][2]) * 9 + (c + jumps[d][3])] === 0) {
              const to = nr * 9 + nc;
              const target = board[to];
              if (
                (capturesOnly ? target !== 0 : true) &&
                (target === 0 || (side === 'r' ? target < 0 : target > 0))
              ) {
                outBuf[offset + count++] = packMove(idx, to, target);
              }
            }
          }
        }
        break;
      }

      case 5: {
        // North
        for (let nr = r - 1; nr >= 0; nr--) {
          const to = nr * 9 + c;
          const target = board[to];
          if (target === 0) {
            if (!capturesOnly) outBuf[offset + count++] = packMove(idx, to, 0);
          } else {
            if (side === 'r' ? target < 0 : target > 0) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
            break;
          }
        }
        // South
        for (let nr = r + 1; nr < 10; nr++) {
          const to = nr * 9 + c;
          const target = board[to];
          if (target === 0) {
            if (!capturesOnly) outBuf[offset + count++] = packMove(idx, to, 0);
          } else {
            if (side === 'r' ? target < 0 : target > 0) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
            break;
          }
        }
        // West
        for (let nc = c - 1; nc >= 0; nc--) {
          const to = r * 9 + nc;
          const target = board[to];
          if (target === 0) {
            if (!capturesOnly) outBuf[offset + count++] = packMove(idx, to, 0);
          } else {
            if (side === 'r' ? target < 0 : target > 0) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
            break;
          }
        }
        // East
        for (let nc = c + 1; nc < 9; nc++) {
          const to = r * 9 + nc;
          const target = board[to];
          if (target === 0) {
            if (!capturesOnly) outBuf[offset + count++] = packMove(idx, to, 0);
          } else {
            if (side === 'r' ? target < 0 : target > 0) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
            break;
          }
        }
        break;
      }

      case 6: {
        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const dr = dirs[d][0];
          const dc = dirs[d][1];
          let nr = r + dr;
          let nc = c + dc;
          let jumped = false;
          while (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
            const to = nr * 9 + nc;
            const target = board[to];
            if (!jumped) {
              if (target === 0) {
                if (!capturesOnly)
                  outBuf[offset + count++] = packMove(idx, to, 0);
              } else {
                jumped = true;
              }
            } else {
              if (target !== 0) {
                if (side === 'r' ? target < 0 : target > 0) {
                  outBuf[offset + count++] = packMove(idx, to, target);
                }
                break;
              }
            }
            nr += dr;
            nc += dc;
          }
        }
        break;
      }

      case 7: {
        const forward = side === 'r' ? -1 : 1;
        const nr = r + forward;
        if (nr >= 0 && nr < 10) {
          const to = nr * 9 + c;
          const target = board[to];
          if (
            (capturesOnly ? target !== 0 : true) &&
            (target === 0 || (side === 'r' ? target < 0 : target > 0))
          ) {
            outBuf[offset + count++] = packMove(idx, to, target);
          }
        }
        if (side === 'r' ? r <= 4 : r >= 5) {
          if (c > 0) {
            const to = idx - 1;
            const target = board[to];
            if (
              (capturesOnly ? target !== 0 : true) &&
              (target === 0 || (side === 'r' ? target < 0 : target > 0))
            ) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
          }
          if (c < 8) {
            const to = idx + 1;
            const target = board[to];
            if (
              (capturesOnly ? target !== 0 : true) &&
              (target === 0 || (side === 'r' ? target < 0 : target > 0))
            ) {
              outBuf[offset + count++] = packMove(idx, to, target);
            }
          }
        }
        break;
      }
    }
  }

  return count;
}

/**
 * Checks whether `sq` is currently attacked (or defended) by `attackerSide`.
 * Used for safe-capture SEE heuristic in Quiescence Search.
 */
function isSquareAttackedBy(
  board: Int8Array,
  sq: number,
  attackerSide: Side
): boolean {
  const sr = (sq / 9) | 0;
  const sc = sq % 9;
  const dir = attackerSide === 'r' ? 1 : -1;
  const chariot = dir * 5;
  const cannon = dir * 6;
  const horse = dir * 4;
  const pawn = dir * 7;

  // Orthogonal rays (Chariot & Cannon)
  const ortho = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let d = 0; d < 4; d++) {
    let r = sr + ortho[d][0];
    let c = sc + ortho[d][1];
    let screens = 0;
    while (r >= 0 && r < 10 && c >= 0 && c < 9) {
      const p = board[r * 9 + c];
      if (p !== 0) {
        if (screens === 0) {
          if (p === chariot) return true;
          screens = 1;
        } else {
          if (p === cannon) return true;
          break;
        }
      }
      r += ortho[d][0];
      c += ortho[d][1];
    }
  }

  // Horse attacks (leg adjacent to the horse)
  const horseChecks = [
    [-2, -1, -1, -1],
    [-2, 1, -1, 1],
    [2, -1, 1, -1],
    [2, 1, 1, 1],
    [-1, -2, -1, -1],
    [1, -2, 1, -1],
    [-1, 2, -1, 1],
    [1, 2, 1, 1],
  ];
  for (let i = 0; i < 8; i++) {
    const r = sr + horseChecks[i][0];
    const c = sc + horseChecks[i][1];
    if (
      r >= 0 &&
      r < 10 &&
      c >= 0 &&
      c < 9 &&
      board[r * 9 + c] === horse &&
      board[(sr + horseChecks[i][2]) * 9 + (sc + horseChecks[i][3])] === 0
    ) {
      return true;
    }
  }

  // Pawn attacks
  const pr = attackerSide === 'r' ? sr + 1 : sr - 1;
  if (pr >= 0 && pr < 10 && board[pr * 9 + sc] === pawn) return true;
  if (attackerSide === 'r' ? sr <= 4 : sr >= 5) {
    if (sc > 0 && board[sr * 9 + sc - 1] === pawn) return true;
    if (sc < 8 && board[sr * 9 + sc + 1] === pawn) return true;
  }

  return false;
}

function getPSTBlended(
  absType: number,
  idx: number,
  isRedPiece: boolean,
  phase: number
): number {
  const pstIdx = isRedPiece ? idx : (9 - ((idx / 9) | 0)) * 9 + (idx % 9);
  switch (absType) {
    case 1:
      return PST_KING[pstIdx];
    case 2:
      return PST_ADVISOR[pstIdx];
    case 3:
      return PST_ELEPHANT[pstIdx];
    case 4:
      return PST_HORSE[pstIdx];
    case 5:
      return PST_CHARIOT[pstIdx];
    case 6:
      return PST_CANNON[pstIdx];
    case 7:
      return (
        ((PST_PAWN_MG[pstIdx] * phase +
          PST_PAWN_EG[pstIdx] * (256 - phase)) >>
          8) |
        0
      );
    default:
      return 0;
  }
}

// ---------------------------------------------------------------------------
// ĐÁNH GIÁ THẾ CỜ THEO BA GIAI ĐOẠN: KHAI CUỘC - TRUNG CUỘC - TÀN CUỘC
// ---------------------------------------------------------------------------
//  * Khai cuộc  (còn đủ Xe/Pháo/Mã, phaseScore >= 19): thưởng ra quân (Xe rời góc,
//    Mã ra khỏi vị trí gốc), phạt Tướng đi lạc, phạt xung tốt quá sớm.
//  * Trung cuộc: cơ động Xe/Mã, Pháo có ngòi, Xe-Pháo phối hợp, tấn công cung Tướng,
//    sức phòng thủ Sĩ-Tượng tăng lên khi địch còn nhiều quân tấn công.
//  * Tàn cuộc  (ít quân tấn công): quân tấn công áp sát Tướng địch, Tốt qua sông có
//    giá trị cao hơn, nhận biết thế cờ hòa lý thuyết (Sĩ Tượng toàn chống ít quân).
// Mọi cấp độ đều dùng cùng khung này; cấp thấp chỉ bỏ bớt các thành phần chiến thuật chi tiết.

const EV_STRIDE = 6;
const evPos = new Int16Array(2 * 8 * EV_STRIDE);
const evCnt = new Int8Array(2 * 8);
const evCrossed = new Int8Array(2);

function evalSide(
  board: Int8Array,
  s: number,
  phase: number,
  egW: number,
  openW: number,
  detail: number
): number {
  const isR = s === 0;
  const en = 1 - s;
  const base = s * 8;
  const eBase = en * 8;

  const cntA = evCnt[base + 2];
  const cntE = evCnt[base + 3];
  const cntH = evCnt[base + 4];
  const cntR = evCnt[base + 5];
  const cntC = evCnt[base + 6];
  const cntP = evCnt[base + 7];

  const myKing = evCnt[base + 1] > 0 ? evPos[(base + 1) * EV_STRIDE] : -1;
  const eKing = evCnt[eBase + 1] > 0 ? evPos[(eBase + 1) * EV_STRIDE] : -1;
  const eKr = eKing >= 0 ? (eKing / 9) | 0 : -1;
  const eKc = eKing >= 0 ? eKing % 9 : -1;
  const enemyAtt =
    evCnt[eBase + 4] + evCnt[eBase + 5] * 2 + evCnt[eBase + 6];
  const eAdv = evCnt[eBase + 2];
  const eEle = evCnt[eBase + 3];

  let score = 0;

  // ---- 1. Bảng điểm vị trí (mọi cấp độ) ----------------------------------
  for (let t = 1; t <= 7; t++) {
    const n = evCnt[base + t];
    for (let k = 0; k < n && k < EV_STRIDE; k++) {
      score += getPSTBlended(t, evPos[(base + t) * EV_STRIDE + k], isR, phase);
    }
  }

  // ---- 2. KHAI CUỘC: nguyên tắc ra quân (mọi cấp độ) ----------------------
  if (openW > 0) {
    let dev = 0;
    const corner0 = isR ? 81 : 0;
    const corner1 = isR ? 89 : 8;
    const horse0 = isR ? 82 : 1;
    const horse1 = isR ? 88 : 7;
    for (let k = 0; k < cntR && k < EV_STRIDE; k++) {
      const idx = evPos[(base + 5) * EV_STRIDE + k];
      if (idx !== corner0 && idx !== corner1) dev += 16; // Xe đã ra khỏi góc
    }
    for (let k = 0; k < cntH && k < EV_STRIDE; k++) {
      const idx = evPos[(base + 4) * EV_STRIDE + k];
      if (idx !== horse0 && idx !== horse1) dev += 10; // Mã đã ra quân
      if (idx % 9 === 0 || idx % 9 === 8) dev -= 10; // tránh Mã dạt biên
    }
    if (myKing >= 0 && myKing !== (isR ? 85 : 4)) dev -= 18; // Tướng không đi lạc
    for (let k = 0; k < cntP && k < EV_STRIDE; k++) {
      const idx = evPos[(base + 7) * EV_STRIDE + k];
      const r = (idx / 9) | 0;
      if (isR ? r <= 4 : r >= 5) dev -= 12; // không xung tốt qua sông quá sớm
    }
    score += (dev * openW) >> 4;
  }

  // ---- 3. Cấu trúc phòng thủ ----------------------------------------------
  if (detail >= 2) {
    // Sĩ Tượng toàn quan trọng hơn khi địch còn nhiều quân tấn công
    const guardScale = enemyAtt >= 4 ? 3 : 2; // chia 2
    if (cntA === 2) score += (22 * guardScale) >> 1;
    else if (cntA === 0) score -= (24 * guardScale) >> 1;
    if (cntE === 2) score += (16 * guardScale) >> 1;

    // Xe góc bị kẹt sau Mã chưa ra
    if (isR) {
      if (board[89] === PIECE.R_CHARIOT && board[88] === PIECE.R_HORSE) score -= 22;
      if (board[81] === PIECE.R_CHARIOT && board[82] === PIECE.R_HORSE) score -= 22;
    } else {
      if (board[8] === PIECE.B_CHARIOT && board[7] === PIECE.B_HORSE) score -= 22;
      if (board[0] === PIECE.B_CHARIOT && board[1] === PIECE.B_HORSE) score -= 22;
    }
  }

  let attackUnits = 0;
  let crossed = 0;

  // ---- 4. Xe ---------------------------------------------------------------
  for (let k = 0; k < cntR && k < EV_STRIDE; k++) {
    const i = evPos[(base + 5) * EV_STRIDE + k];
    const r = (i / 9) | 0;
    const c = i % 9;

    if (detail >= 2) {
      let friendlyOnFile = false;
      let enemyOnFile = false;
      let mob = 0;
      for (let rr = r - 1; rr >= 0; rr--) {
        const q = board[rr * 9 + c];
        if (q === 0) mob++;
        else {
          if (q > 0 === isR) friendlyOnFile = true;
          else enemyOnFile = true;
          break;
        }
      }
      for (let rr = r + 1; rr < 10; rr++) {
        const q = board[rr * 9 + c];
        if (q === 0) mob++;
        else {
          if (q > 0 === isR) friendlyOnFile = true;
          else enemyOnFile = true;
          break;
        }
      }
      for (let cc = c - 1; cc >= 0; cc--) {
        if (board[r * 9 + cc] === 0) mob++;
        else break;
      }
      for (let cc = c + 1; cc < 9; cc++) {
        if (board[r * 9 + cc] === 0) mob++;
        else break;
      }
      let bonus = mob * 2;
      if (!friendlyOnFile && !enemyOnFile) bonus += 16;
      else if (!friendlyOnFile) bonus += 9;
      // Xe xâm nhập hàng 2-3 của địch
      if (isR ? r <= 3 : r >= 6) {
        bonus += isR ? (r <= 2 ? 24 : 14) : r >= 7 ? 24 : 14;
        attackUnits += isR ? (r <= 2 ? 3 : 2) : r >= 7 ? 3 : 2;
      }
      score += bonus;
    }
    // Tàn cuộc / áp sát: Xe gần Tướng địch
    if (eKing >= 0) {
      const d = Math.abs(r - eKr) + Math.abs(c - eKc);
      if (d < 10) score += ((10 - d) * 3 * (64 + (egW >> 1))) >> 8;
    }
  }

  // ---- 5. Mã -----------------------------------------------------------------
  for (let k = 0; k < cntH && k < EV_STRIDE; k++) {
    const i = evPos[(base + 4) * EV_STRIDE + k];
    const r = (i / 9) | 0;
    const c = i % 9;

    if (detail >= 2) {
      // Cơ động thật của Mã (kể cả cản chân)
      let moves = 0;
      if (r > 1 && board[i - 9] === 0) {
        if (c > 0 && board[i - 19] * (isR ? 1 : -1) <= 0) moves++;
        if (c < 8 && board[i - 17] * (isR ? 1 : -1) <= 0) moves++;
      }
      if (r < 8 && board[i + 9] === 0) {
        if (c > 0 && board[i + 17] * (isR ? 1 : -1) <= 0) moves++;
        if (c < 8 && board[i + 19] * (isR ? 1 : -1) <= 0) moves++;
      }
      if (c > 1 && board[i - 1] === 0) {
        if (r > 0 && board[i - 11] * (isR ? 1 : -1) <= 0) moves++;
        if (r < 9 && board[i + 7] * (isR ? 1 : -1) <= 0) moves++;
      }
      if (c < 7 && board[i + 1] === 0) {
        if (r > 0 && board[i - 7] * (isR ? 1 : -1) <= 0) moves++;
        if (r < 9 && board[i + 11] * (isR ? 1 : -1) <= 0) moves++;
      }
      let bonus = (moves - 3) * 6;
      if (isR ? r <= 4 : r >= 5) {
        bonus += 12;
        if (isR ? r <= 3 : r >= 6) {
          if (c >= 2 && c <= 6) attackUnits += 2;
        }
      }
      score += bonus;
    }
    if (eKing >= 0) {
      const d = Math.abs(r - eKr) + Math.abs(c - eKc);
      if (d < 10) score += ((10 - d) * 4 * (64 + (egW >> 1))) >> 8;
    }
  }

  // ---- 6. Pháo ---------------------------------------------------------------
  for (let k = 0; k < cntC && k < EV_STRIDE; k++) {
    const i = evPos[(base + 6) * EV_STRIDE + k];
    const r = (i / 9) | 0;
    const c = i % 9;

    if (detail >= 3) {
      let bonus = 0;
      // Pháo đầu / Không đầu pháo
      if (c === 4 && eKing >= 0 && eKc === 4 && (isR ? r > eKr : r < eKr)) {
        let blockers = 0;
        const step = isR ? -1 : 1;
        for (let rr = r + step; rr !== eKr && rr >= 0 && rr < 10; rr += step) {
          if (board[rr * 9 + 4] !== 0) blockers++;
        }
        if (blockers === 0) {
          bonus += 42;
          attackUnits += 3;
        } else if (blockers === 1) {
          bonus += 18;
          attackUnits += 1;
        }
      }
      // Pháo có ngòi nhắm vào quân địch giá trị
      for (let d = 0; d < 4; d++) {
        const dr = d === 0 ? -1 : d === 1 ? 1 : 0;
        const dc = d === 2 ? -1 : d === 3 ? 1 : 0;
        let rr = r + dr;
        let cc = c + dc;
        let screens = 0;
        while (rr >= 0 && rr < 10 && cc >= 0 && cc < 9) {
          const q = board[rr * 9 + cc];
          if (q !== 0) {
            if (screens === 0) {
              screens = 1;
            } else {
              if (q > 0 !== isR) {
                const t = q > 0 ? q : -q;
                bonus += t === 1 ? 40 : t === 5 ? 22 : t === 4 || t === 6 ? 12 : 5;
              }
              break;
            }
          }
          rr += dr;
          cc += dc;
        }
      }
      if (isR ? r <= 4 : r >= 5) attackUnits += 1;
      score += bonus;
    } else if (detail >= 2) {
      if (c === 4 && (isR ? r <= 5 : r >= 4)) score += 4;
    }
    if (eKing >= 0) {
      const d = Math.abs(r - eKr) + Math.abs(c - eKc);
      if (d < 10) score += ((10 - d) * 2 * (64 + (egW >> 1))) >> 8;
    }
  }

  // ---- 7. Tốt ---------------------------------------------------------------
  for (let k = 0; k < cntP && k < EV_STRIDE; k++) {
    const i = evPos[(base + 7) * EV_STRIDE + k];
    const r = (i / 9) | 0;
    const c = i % 9;
    const crossedRiver = isR ? r <= 4 : r >= 5;
    if (crossedRiver) {
      crossed++;
      const own = isR ? PIECE.R_PAWN : PIECE.B_PAWN;
      let pBonus = 0;
      if (detail >= 3) {
        if (c > 0 && board[i - 1] === own) pBonus += 16;
        if (c < 8 && board[i + 1] === own) pBonus += 16;
        if (isR ? r <= 2 : r >= 7) {
          if (c >= 3 && c <= 5) {
            pBonus += 24;
            attackUnits += 2;
          }
        }
      }
      // Tàn cuộc: Tốt qua sông càng quý
      pBonus += (egW * 14) >> 8;
      score += pBonus;
      if (eKing >= 0) {
        const d = Math.abs(r - eKr) + Math.abs(c - eKc);
        if (d < 8) score += ((8 - d) * 2 * (64 + (egW >> 1))) >> 8;
      }
    }
  }
  evCrossed[s] = crossed;

  // ---- 8. Tấn công cung Tướng (trung cuộc) -----------------------------------
  if (detail >= 3 && attackUnits >= 3) {
    const defGap = Math.max(1, 5 - eAdv - eEle);
    score += attackUnits * attackUnits * (2 + defGap);
  }

  return score;
}

/**
 * Hàm đánh giá tổng hợp (centipawn, góc nhìn của bên đang đến lượt).
 */
export function evaluateBoard(
  board: Int8Array,
  sideToMove: Side,
  detailLevel: AILevel
): number {
  evCnt.fill(0);
  let mg0 = 0;
  let mg1 = 0;
  let eg0 = 0;
  let eg1 = 0;
  let phaseScore = 0;

  for (let i = 0; i < 90; i++) {
    const p = board[i];
    if (p === 0) continue;
    const s = p > 0 ? 0 : 1;
    const abs = p > 0 ? p : -p;
    if (s === 0) {
      mg0 += MG_VALUES[abs];
      eg0 += EG_VALUES[abs];
    } else {
      mg1 += MG_VALUES[abs];
      eg1 += EG_VALUES[abs];
    }
    if (abs === 4 || abs === 6) phaseScore += 1;
    else if (abs === 5) phaseScore += 4;
    const key = s * 8 + abs;
    const c = evCnt[key];
    if (c < EV_STRIDE) evPos[key * EV_STRIDE + c] = i;
    evCnt[key] = c + 1;
  }

  const ph = Math.min(24, phaseScore);
  const phase = Math.round((ph * 256) / 24);
  const egW = 256 - phase;
  const openW = Math.max(0, Math.min(16, Math.round(((phaseScore - 18) * 16) / 6)));

  const posR = evalSide(board, 0, phase, egW, openW, detailLevel);
  const posB = evalSide(board, 1, phase, egW, openW, detailLevel);

  const totalR = ((mg0 * phase + eg0 * egW) >> 8) + posR;
  const totalB = ((mg1 * phase + eg1 * egW) >> 8) + posB;
  let diff = totalR - totalB;

  // Nhận biết thế hòa lý thuyết của tàn cuộc: bên mạnh có quá ít lực tấn công
  // trong khi bên yếu còn Sĩ Tượng toàn.
  if (detailLevel >= 2) {
    const rR = evCnt[5];
    const rC = evCnt[6];
    const rH = evCnt[4];
    const bR = evCnt[8 + 5];
    const bC = evCnt[8 + 6];
    const bH = evCnt[8 + 4];
    const pwR = rR * 4 + rC * 2 + rH * 2 + evCrossed[0];
    const pwB = bR * 4 + bC * 2 + bH * 2 + evCrossed[1];
    const fullDefR = evCnt[2] === 2 && evCnt[3] === 2;
    const fullDefB = evCnt[8 + 2] === 2 && evCnt[8 + 3] === 2;

    if (diff > 0 && fullDefB) {
      if (pwR <= 2) diff = (diff * 2) / 5 | 0;
      else if (pwR === 4 && rR === 1 && rC + rH === 0 && evCrossed[0] === 0 && pwB === 0) {
        diff = (diff * 2) / 5 | 0;
      }
    } else if (diff < 0 && fullDefR) {
      if (pwB <= 2) diff = (diff * 2) / 5 | 0;
      else if (pwB === 4 && bR === 1 && bC + bH === 0 && evCrossed[1] === 0 && pwR === 0) {
        diff = (diff * 2) / 5 | 0;
      }
    }
  }

  // Thế chủ động (quyền đi trước)
  diff += sideToMove === 'r' ? 8 : -8;

  return sideToMove === 'r' ? diff : -diff;
}


export interface SearchResult {
  bestMove: Move | null;
  score: number;
  depth: number;
  nodes: number;
  fromBook?: boolean;
  bookName?: string;
}

interface SearchContext {
  board: Int8Array;
  level: AILevel;
  nodes: number;
  startTime: number;
  timeBudgetMs: number;
  aborted: boolean;
  killers: Int32Array;
  history: Int32Array;
  moveBuf: Int32Array;
  scoreBuf: Int32Array;
  rootSide: Side;
  contempt: number;
  pathHi: Uint32Array;
  pathLo: Uint32Array;
  histMap: Map<number, number> | null;
}

function scoreAndSortPacked(
  ctx: SearchContext,
  offset: number,
  count: number,
  ttBest: number,
  k1: number,
  k2: number
) {
  for (let i = 0; i < count; i++) {
    const m = ctx.moveBuf[offset + i];
    const from = unpackFrom(m);
    const to = unpackTo(m);
    const cap = unpackCaptured(m);

    let s: number;
    if (m === ttBest || (from === unpackFrom(ttBest) && to === unpackTo(ttBest) && ttBest !== 0)) {
      s = 10_000_000;
    } else if (cap !== 0) {
      const victimVal = PIECE_VALUES[Math.abs(cap)];
      const attackerVal = PIECE_VALUES[Math.abs(ctx.board[from])];
      s = 1_000_000 + victimVal * 12 - attackerVal;
    } else {
      const mk = from | (to << 7);
      if (mk === k1) s = 500_000;
      else if (mk === k2) s = 400_000;
      else {
        const piece = ctx.board[from];
        s = ctx.history[(piece + 7) * 90 + to];
      }
    }
    ctx.scoreBuf[offset + i] = s;
  }

  // Insertion sort (very fast for typical 30-50 moves)
  for (let i = 1; i < count; i++) {
    const m = ctx.moveBuf[offset + i];
    const s = ctx.scoreBuf[offset + i];
    let j = i - 1;
    while (j >= 0 && ctx.scoreBuf[offset + j] < s) {
      ctx.moveBuf[offset + j + 1] = ctx.moveBuf[offset + j];
      ctx.scoreBuf[offset + j + 1] = ctx.scoreBuf[offset + j];
      j--;
    }
    ctx.moveBuf[offset + j + 1] = m;
    ctx.scoreBuf[offset + j + 1] = s;
  }
}

function quiescence(
  ctx: SearchContext,
  side: Side,
  alpha: number,
  beta: number,
  ply: number,
  qPly: number
): number {
  ctx.nodes++;
  if ((ctx.nodes & 2047) === 0) {
    if (performance.now() - ctx.startTime > ctx.timeBudgetMs) {
      ctx.aborted = true;
      return 0;
    }
  }

  const inCheck = isInCheck(ctx.board, side);
  let standPat = -INF;

  if (!inCheck) {
    standPat = evaluateBoard(ctx.board, side, ctx.level);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  }

  const maxQ = ctx.level === 1 ? 3 : ctx.level === 2 ? 4 : ctx.level === 3 ? 6 : 8;
  if (qPly >= maxQ || ply >= MAX_PLY - 1) {
    return inCheck ? evaluateBoard(ctx.board, side, ctx.level) : alpha;
  }

  const offset = ply * MOVE_BUF_STRIDE;
  const count = generatePseudoPacked(ctx.board, side, ctx.moveBuf, offset, !inCheck);
  scoreAndSortPacked(ctx, offset, count, 0, 0, 0);

  let legalCount = 0;
  const opp = oppositeSide(side);

  for (let i = 0; i < count; i++) {
    const packed = ctx.moveBuf[offset + i];
    const from = unpackFrom(packed);
    const to = unpackTo(packed);
    const captured = unpackCaptured(packed);

    if (!inCheck) {
      const victimVal = PIECE_VALUES[Math.abs(captured)];
      // Delta pruning
      if (standPat + victimVal + 160 < alpha) continue;
      // Skip clearly losing defended captures on Level 3-4 unless capturing >= Rook or equal trade
      const attackerVal = PIECE_VALUES[Math.abs(ctx.board[from])];
      if (
        ctx.level >= 3 &&
        attackerVal > victimVal + 120 &&
        isSquareAttackedBy(ctx.board, to, opp)
      ) {
        continue;
      }
    }

    const moved = ctx.board[from];
    ctx.board[to] = moved;
    ctx.board[from] = 0;

    if (isInCheck(ctx.board, side)) {
      ctx.board[from] = moved;
      ctx.board[to] = captured;
      continue;
    }

    legalCount++;
    const score = -quiescence(ctx, opp, -beta, -alpha, ply + 1, qPly + 1);

    ctx.board[from] = moved;
    ctx.board[to] = captured;

    if (ctx.aborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  if (inCheck && legalCount === 0) {
    return -MATE_SCORE + ply;
  }

  return alpha;
}

function histKey(hi: number, lo: number): number {
  return (hi ^ Math.imul(lo, 0x9e3779b1)) >>> 0;
}

/** Điểm khi lặp thế: bên đang hơn tránh hòa, bên đang thua chấp nhận hòa. */
function drawScore(ctx: SearchContext, side: Side): number {
  return side === ctx.rootSide ? -ctx.contempt : ctx.contempt;
}

function countAttackers(board: Int8Array, side: Side): number {
  const dir = side === 'r' ? 1 : -1;
  let n = 0;
  for (let i = 0; i < 90; i++) {
    const p = board[i] * dir;
    if (p === 4 || p === 5 || p === 6) n++;
  }
  return n;
}

function alphaBeta(
  ctx: SearchContext,
  side: Side,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
  hi: number,
  lo: number,
  allowNull: boolean
): number {
  if (ctx.aborted) return 0;
  ctx.nodes++;

  if ((ctx.nodes & 2047) === 0 && ply > 0) {
    if (performance.now() - ctx.startTime > ctx.timeBudgetMs) {
      ctx.aborted = true;
      return 0;
    }
  }

  // Nhận diện lặp thế trong nhánh tìm kiếm và so với lịch sử ván đấu
  if (ply > 0) {
    ctx.pathHi[ply] = hi;
    ctx.pathLo[ply] = lo;
    for (let k = ply - 2; k >= 0; k -= 2) {
      if (ctx.pathHi[k] === hi && ctx.pathLo[k] === lo) {
        return drawScore(ctx, side);
      }
    }
    if (ctx.histMap !== null && ctx.histMap.has(histKey(hi, lo))) {
      return drawScore(ctx, side);
    }
  }

  const level = ctx.level;
  const inCheck = isInCheck(ctx.board, side);
  if (level >= 2 && inCheck && depth <= 6 && ply < MAX_PLY - 12) {
    depth++;
  }

  if (depth <= 0 || ply >= MAX_PLY - 1) {
    return quiescence(ctx, side, alpha, beta, ply, 0);
  }

  const isPV = beta - alpha > 1;

  // Bảng băm (transposition table)
  let ttBest = 0;
  if (level >= 2) {
    const idx = (hi ^ lo) & TT_MASK;
    if (ttFlag[idx] !== 0 && ttHi[idx] === hi && ttLo[idx] === lo) {
      ttBest = ttMove[idx];
      if (ttDepth[idx] >= depth && ply > 0) {
        let s = ttScore[idx];
        if (s > MATE_BOUND) s -= ply;
        else if (s < -MATE_BOUND) s += ply;
        const flag = ttFlag[idx];
        if (flag === TT_EXACT) return s;
        if (flag === TT_LOWER && s >= beta) return s;
        if (flag === TT_UPPER && s <= alpha) return s;
      }
    }
  }

  const opp = oppositeSide(side);

  // Điểm tĩnh dùng cho cắt tỉa (cấp 3-4, nút không phải PV, không bị chiếu)
  let staticEval = -INF;
  if (level >= 3 && !isPV && !inCheck) {
    staticEval = evaluateBoard(ctx.board, side, level);
  }

  // Null-move: chỉ khi còn đủ quân tấn công (tránh zugzwang ở tàn cuộc)
  if (
    level >= 3 &&
    allowNull &&
    !inCheck &&
    !isPV &&
    depth >= 3 &&
    staticEval >= beta &&
    countAttackers(ctx.board, side) >= 2
  ) {
    const R = 2 + (depth >= 6 ? 1 : 0) + (staticEval - beta > 220 ? 1 : 0);
    const nullScore = -alphaBeta(
      ctx,
      opp,
      depth - 1 - R,
      ply + 1,
      -beta,
      -beta + 1,
      (hi ^ ZOBRIST_TURN_HI) >>> 0,
      (lo ^ ZOBRIST_TURN_LO) >>> 0,
      false
    );
    if (ctx.aborted) return 0;
    if (nullScore >= beta) {
      return nullScore >= MATE_BOUND ? beta : nullScore;
    }
  }

  // Internal Iterative Deepening: tìm nước đi tốt để sắp xếp khi chưa có trong bảng băm
  if (level >= 3 && isPV && depth >= 5 && ttBest === 0) {
    alphaBeta(ctx, side, depth - 2, ply, alpha, beta, hi, lo, false);
    if (ctx.aborted) return 0;
    const idx = (hi ^ lo) & TT_MASK;
    if (ttFlag[idx] !== 0 && ttHi[idx] === hi && ttLo[idx] === lo) {
      ttBest = ttMove[idx];
    }
  }

  const offset = ply * MOVE_BUF_STRIDE;
  const count = generatePseudoPacked(ctx.board, side, ctx.moveBuf, offset, false);
  if (level >= 2) {
    const k1 = ctx.killers[ply * 2];
    const k2 = ctx.killers[ply * 2 + 1];
    scoreAndSortPacked(ctx, offset, count, ttBest, k1, k2);
  }

  const futilityMargin = depth === 1 ? 150 : depth === 2 ? 330 : 0;
  const canFutility =
    level >= 3 &&
    !isPV &&
    !inCheck &&
    depth <= 2 &&
    staticEval > -INF &&
    staticEval + futilityMargin <= alpha;

  let bestScore = -INF;
  let bestMovePacked = 0;
  let legalMoves = 0;
  const origAlpha = alpha;

  for (let i = 0; i < count; i++) {
    const packed = ctx.moveBuf[offset + i];
    const from = unpackFrom(packed);
    const to = unpackTo(packed);
    const captured = unpackCaptured(packed);
    const moved = ctx.board[from];

    ctx.board[to] = moved;
    ctx.board[from] = 0;

    if (isInCheck(ctx.board, side)) {
      ctx.board[from] = moved;
      ctx.board[to] = captured;
      continue;
    }

    legalMoves++;

    const givesCheck = level >= 3 ? isInCheck(ctx.board, opp) : false;

    // Cắt tỉa futility cho nước đi tĩnh không chiếu
    if (canFutility && legalMoves > 1 && captured === 0 && !givesCheck) {
      ctx.board[from] = moved;
      ctx.board[to] = captured;
      continue;
    }

    const sFrom = from * 15 + (moved + 7);
    const sToNew = to * 15 + (moved + 7);
    let nextHi =
      (hi ^ ZOBRIST_HI[sFrom] ^ ZOBRIST_HI[sToNew] ^ ZOBRIST_TURN_HI) >>> 0;
    let nextLo =
      (lo ^ ZOBRIST_LO[sFrom] ^ ZOBRIST_LO[sToNew] ^ ZOBRIST_TURN_LO) >>> 0;
    if (captured !== 0) {
      const sCap = to * 15 + (captured + 7);
      nextHi = (nextHi ^ ZOBRIST_HI[sCap]) >>> 0;
      nextLo = (nextLo ^ ZOBRIST_LO[sCap]) >>> 0;
    }

    let score: number;
    if (legalMoves === 1) {
      score = -alphaBeta(ctx, opp, depth - 1, ply + 1, -beta, -alpha, nextHi, nextLo, true);
    } else {
      // Late Move Reductions (cấp 3 và 4)
      let reduction = 0;
      if (level >= 3 && depth >= 3 && legalMoves >= 4 && captured === 0 && !inCheck && !givesCheck) {
        reduction = 1;
        if (legalMoves >= 10 && depth >= 4) reduction++;
        if (level === 4 && legalMoves >= 18 && depth >= 7) reduction++;
        const hv = ctx.history[(moved + 7) * 90 + to];
        if (hv > 40_000 && reduction > 0) reduction--;
        if (reduction > depth - 2) reduction = depth - 2;
        if (reduction < 0) reduction = 0;
      }

      score = -alphaBeta(
        ctx, opp, depth - 1 - reduction, ply + 1, -alpha - 1, -alpha, nextHi, nextLo, true
      );

      if (reduction > 0 && score > alpha && !ctx.aborted) {
        score = -alphaBeta(
          ctx, opp, depth - 1, ply + 1, -alpha - 1, -alpha, nextHi, nextLo, true
        );
      }
      if (score > alpha && score < beta && !ctx.aborted) {
        score = -alphaBeta(
          ctx, opp, depth - 1, ply + 1, -beta, -alpha, nextHi, nextLo, true
        );
      }
    }

    ctx.board[from] = moved;
    ctx.board[to] = captured;

    if (ctx.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMovePacked = packed;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (captured === 0) {
            const mk = from | (to << 7);
            if (ctx.killers[ply * 2] !== mk) {
              ctx.killers[ply * 2 + 1] = ctx.killers[ply * 2];
              ctx.killers[ply * 2] = mk;
            }
            const hIdx = (moved + 7) * 90 + to;
            ctx.history[hIdx] = Math.min(300_000, ctx.history[hIdx] + depth * depth * 4);
          }
          break;
        }
      }
    }
  }

  // Hết nước đi: bị chiếu bí hoặc hết nước (cả hai đều thua trong cờ tướng)
  if (legalMoves === 0) {
    return -MATE_SCORE + ply;
  }

  if (level >= 2 && bestMovePacked !== 0) {
    const flag =
      bestScore <= origAlpha ? TT_UPPER : bestScore >= beta ? TT_LOWER : TT_EXACT;
    storeTT(hi, lo, depth, bestScore, flag, bestMovePacked, ply);
  }

  return bestScore;
}

const persistentHistory = new Int32Array(15 * 90);
const sharedMoveBuf = new Int32Array(MAX_PLY * MOVE_BUF_STRIDE);
const sharedScoreBuf = new Int32Array(MAX_PLY * MOVE_BUF_STRIDE);

interface LevelConfig {
  maxDepth: number;
  timeMs: number;
  /** Biên độ chọn ngẫu nhiên giữa các nước gần tốt nhất (0 = luôn chọn tốt nhất) */
  noise: number;
  /** Cho phép tăng độ sâu ở tàn cuộc */
  endgameBonus: number;
}

const LEVELS: Record<AILevel, LevelConfig> = {
  1: { maxDepth: 2, timeMs: 450, noise: 55, endgameBonus: 0 },
  2: { maxDepth: 4, timeMs: 950, noise: 16, endgameBonus: 1 },
  3: { maxDepth: 9, timeMs: 2400, noise: 0, endgameBonus: 2 },
  4: { maxDepth: 16, timeMs: 4300, noise: 0, endgameBonus: 3 },
};

/** Tổng điểm "tấn công" còn lại trên bàn cờ (Xe=4, Pháo/Mã=1) để nhận biết giai đoạn */
function boardPhaseScore(board: Int8Array): number {
  let ph = 0;
  for (let i = 0; i < 90; i++) {
    const a = Math.abs(board[i]);
    if (a === 5) ph += 4;
    else if (a === 4 || a === 6) ph += 1;
  }
  return ph;
}

/**
 * Điểm vào chính của AI: tìm nước đi mạnh nhất cho `side` ở cấp `level`.
 * Dùng sách khai cuộc (mọi cấp), Iterative Deepening, Aspiration Window, PVS, NMP, LMR,
 * Futility, IID, Quiescence, đánh giá theo giai đoạn và nhận diện lặp thế.
 * `recentKeys`: danh sách thế cờ (FEN rút gọn "bàn_cờ lượt") đã xuất hiện trong ván.
 */
export function findBestMove(
  inputBoard: Int8Array,
  side: Side,
  level: AILevel,
  useBook: boolean = true,
  recentKeys: string[] = []
): SearchResult {
  const board = new Int8Array(inputBoard);

  const rootBuf = new Int32Array(MOVE_BUF_STRIDE);
  const pseudoCount = generatePseudoPacked(board, side, rootBuf, 0, false);
  const legalMoves: Move[] = [];
  for (let i = 0; i < pseudoCount; i++) {
    const packed = rootBuf[i];
    const from = unpackFrom(packed);
    const to = unpackTo(packed);
    const captured = unpackCaptured(packed);
    const moved = board[from];
    board[to] = moved;
    board[from] = 0;
    const illegal = isInCheck(board, side);
    board[from] = moved;
    board[to] = captured;
    if (!illegal) legalMoves.push({ from, to, captured });
  }

  if (legalMoves.length === 0) {
    return { bestMove: null, score: -MATE_SCORE, depth: 0, nodes: 0 };
  }
  if (legalMoves.length === 1) {
    return { bestMove: legalMoves[0], score: 0, depth: 1, nodes: 1 };
  }

  // Sách khai cuộc: dùng ở MỌI cấp độ (cấp thấp chọn ngẫu nhiên rộng hơn)
  if (useBook) {
    const bookEntry = lookupOpeningBook(board, side, level);
    if (bookEntry) {
      const matched = legalMoves.find(
        (m) => m.from === bookEntry.from && m.to === bookEntry.to
      );
      if (matched) {
        return {
          bestMove: matched,
          score: 20,
          depth: 0,
          nodes: 1,
          fromBook: true,
          bookName: bookEntry.name,
        };
      }
    }
  }

  currentTTAge = (currentTTAge + 1) & 0xffff;
  if (currentTTAge === 0) {
    ttFlag.fill(0);
    currentTTAge = 1;
  }
  for (let i = 0; i < persistentHistory.length; i++) {
    persistentHistory[i] >>= 1;
  }

  const cfg = LEVELS[level];
  const phaseNow = boardPhaseScore(board);

  // Tàn cuộc ít quân thì cây tìm kiếm hẹp: cho phép đi sâu hơn
  let targetDepth = cfg.maxDepth;
  if (phaseNow <= 6) targetDepth += cfg.endgameBonus;
  else if (phaseNow <= 11) targetDepth += Math.min(1, cfg.endgameBonus);
  let timeBudgetMs = cfg.timeMs;
  if (phaseNow <= 8 && level >= 3) timeBudgetMs = Math.round(timeBudgetMs * 1.25);

  const [rootHi, rootLo] = computeZobrist(board, side);
  const opp = oppositeSide(side);

  // Lịch sử ván đấu -> bảng băm để nhận diện lặp thế
  let histMap: Map<number, number> | null = null;
  if (recentKeys.length > 0) {
    histMap = new Map();
    for (const key of recentKeys) {
      const parsed = parseFEN(key);
      const [h, l] = computeZobrist(parsed.board, parsed.turn);
      const k = histKey(h, l);
      if (h === rootHi && l === rootLo) continue; // thế hiện tại không tính
      histMap.set(k, (histMap.get(k) ?? 0) + 1);
    }
    if (histMap.size === 0) histMap = null;
  }

  const rootEval = evaluateBoard(board, side, level);
  // Contempt: đang hơn thì né hòa, đang thua thì chấp nhận hòa
  const baseContempt = level >= 3 ? 12 : 0;
  const contempt = Math.max(-90, Math.min(160, Math.round(rootEval / 3) + baseContempt));

  const ctx: SearchContext = {
    board,
    level,
    nodes: 0,
    startTime: performance.now(),
    timeBudgetMs,
    aborted: false,
    killers: new Int32Array(MAX_PLY * 2),
    history: persistentHistory,
    moveBuf: sharedMoveBuf,
    scoreBuf: sharedScoreBuf,
    rootSide: side,
    contempt,
    pathHi: new Uint32Array(MAX_PLY + 2),
    pathLo: new Uint32Array(MAX_PLY + 2),
    histMap,
  };
  ctx.pathHi[0] = rootHi;
  ctx.pathLo[0] = rootLo;

  let overallBestMove: Move = legalMoves[0];
  let overallBestScore = -INF;
  let completedDepth = 1;

  const startDepth = level >= 2 ? 2 : targetDepth;

  const rootPacked = new Int32Array(legalMoves.length);
  for (let i = 0; i < legalMoves.length; i++) {
    rootPacked[i] = packMove(legalMoves[i].from, legalMoves[i].to, legalMoves[i].captured);
  }

  const noise = cfg.noise;

  for (let depth = startDepth; depth <= targetDepth; depth++) {
    ctx.aborted = false;

    const bestPacked = packMove(
      overallBestMove.from,
      overallBestMove.to,
      overallBestMove.captured
    );
    for (let i = 0; i < legalMoves.length; i++) ctx.moveBuf[i] = rootPacked[i];
    scoreAndSortPacked(ctx, 0, legalMoves.length, bestPacked, 0, 0);
    for (let i = 0; i < legalMoves.length; i++) rootPacked[i] = ctx.moveBuf[i];

    const useAsp = noise === 0 && level >= 3 && depth >= 4 && Math.abs(overallBestScore) < MATE_BOUND;
    let aspDelta = 40;
    let windowAlpha = useAsp ? overallBestScore - aspDelta : -INF;
    let windowBeta = useAsp ? overallBestScore + aspDelta : INF;

    let iterBestMove = unpackMove(rootPacked[0]);
    let iterBestScore = -INF;
    const scoredRoot: Array<{ move: Move; score: number }> = [];

    for (let aspIter = 0; aspIter < 5; aspIter++) {
      let alpha = windowAlpha;
      const beta = windowBeta;
      iterBestScore = -INF;
      scoredRoot.length = 0;

      for (let i = 0; i < legalMoves.length; i++) {
        const m = unpackMove(rootPacked[i]);
        const moved = board[m.from];
        board[m.to] = moved;
        board[m.from] = 0;

        const sFrom = m.from * 15 + (moved + 7);
        const sToNew = m.to * 15 + (moved + 7);
        let nextHi = (rootHi ^ ZOBRIST_HI[sFrom] ^ ZOBRIST_HI[sToNew] ^ ZOBRIST_TURN_HI) >>> 0;
        let nextLo = (rootLo ^ ZOBRIST_LO[sFrom] ^ ZOBRIST_LO[sToNew] ^ ZOBRIST_TURN_LO) >>> 0;
        if (m.captured !== 0) {
          const sCap = m.to * 15 + (m.captured + 7);
          nextHi = (nextHi ^ ZOBRIST_HI[sCap]) >>> 0;
          nextLo = (nextLo ^ ZOBRIST_LO[sCap]) >>> 0;
        }

        let score: number;
        if (noise > 0) {
          // Cấp thấp: cửa sổ rộng để mọi nước gần tốt nhất đều có điểm chính xác
          const low = iterBestScore === -INF ? -INF : iterBestScore - noise;
          score = -alphaBeta(ctx, opp, depth - 1, 1, -beta, -low, nextHi, nextLo, true);
          alpha = low;
        } else if (i === 0) {
          score = -alphaBeta(ctx, opp, depth - 1, 1, -beta, -alpha, nextHi, nextLo, true);
        } else {
          score = -alphaBeta(ctx, opp, depth - 1, 1, -alpha - 1, -alpha, nextHi, nextLo, true);
          if (score > alpha && score < beta && !ctx.aborted) {
            score = -alphaBeta(ctx, opp, depth - 1, 1, -beta, -alpha, nextHi, nextLo, true);
          }
        }

        board[m.from] = moved;
        board[m.to] = m.captured;

        if (ctx.aborted) break;

        if (noise > 0) {
          if (score > alpha) scoredRoot.push({ move: m, score });
        } else {
          scoredRoot.push({ move: m, score });
        }

        if (score > iterBestScore) {
          iterBestScore = score;
          iterBestMove = m;
          if (noise === 0 && score > alpha) {
            alpha = score;
            if (alpha >= beta) break;
          }
        }
      }

      if (ctx.aborted) break;

      if (noise === 0 && iterBestScore <= windowAlpha && windowAlpha > -INF) {
        aspDelta *= 3;
        windowAlpha = aspIter >= 2 || aspDelta > 500 ? -INF : windowAlpha - aspDelta;
      } else if (noise === 0 && iterBestScore >= windowBeta && windowBeta < INF) {
        aspDelta *= 3;
        windowBeta = aspIter >= 2 || aspDelta > 500 ? INF : windowBeta + aspDelta;
      } else {
        break;
      }
    }

    if (ctx.aborted && depth > startDepth) break;
    if (ctx.aborted && iterBestScore === -INF) break;

    if (noise > 0 && scoredRoot.length > 1) {
      const nearBest = scoredRoot.filter((item) => item.score >= iterBestScore - noise);
      const picked = nearBest[Math.floor(Math.random() * nearBest.length)];
      overallBestMove = picked.move;
      overallBestScore = picked.score;
    } else {
      overallBestMove = iterBestMove;
      overallBestScore = iterBestScore;
    }

    completedDepth = depth;

    if (
      overallBestScore > MATE_SCORE - 50 ||
      performance.now() - ctx.startTime > timeBudgetMs * 0.55
    ) {
      break;
    }
  }

  return {
    bestMove: overallBestMove,
    score: overallBestScore,
    depth: completedDepth,
    nodes: ctx.nodes,
  };
}
