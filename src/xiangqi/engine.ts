import { Move, PIECE, PIECE_SHORT_VI, Side, START_FEN } from './types';

export const BOARD_ROWS = 10;
export const BOARD_COLS = 9;
export const BOARD_SIZE = 90;

export function rowOf(idx: number): number {
  return (idx / 9) | 0;
}

export function colOf(idx: number): number {
  return idx % 9;
}

export function idxOf(row: number, col: number): number {
  return row * 9 + col;
}

export function sideOf(piece: number): Side | null {
  if (piece > 0) return 'r';
  if (piece < 0) return 'b';
  return null;
}

export function isRed(piece: number): boolean {
  return piece > 0;
}

export function isBlack(piece: number): boolean {
  return piece < 0;
}

export function belongsTo(piece: number, side: Side): boolean {
  return side === 'r' ? piece > 0 : piece < 0;
}

export function oppositeSide(side: Side): Side {
  return side === 'r' ? 'b' : 'r';
}

const FEN_TO_PIECE: Record<string, number> = {
  K: PIECE.R_KING,
  A: PIECE.R_ADVISOR,
  E: PIECE.R_ELEPHANT,
  B: PIECE.R_ELEPHANT, // support standard Xiangqi FEN 'b'/'B' for Elephant
  H: PIECE.R_HORSE,
  N: PIECE.R_HORSE,
  R: PIECE.R_CHARIOT,
  C: PIECE.R_CANNON,
  P: PIECE.R_PAWN,
  k: PIECE.B_KING,
  a: PIECE.B_ADVISOR,
  e: PIECE.B_ELEPHANT,
  b: PIECE.B_ELEPHANT,
  h: PIECE.B_HORSE,
  n: PIECE.B_HORSE,
  r: PIECE.B_CHARIOT,
  c: PIECE.B_CANNON,
  p: PIECE.B_PAWN,
};

const PIECE_TO_FEN: Record<number, string> = {
  [PIECE.R_KING]: 'K',
  [PIECE.R_ADVISOR]: 'A',
  [PIECE.R_ELEPHANT]: 'B',
  [PIECE.R_HORSE]: 'N',
  [PIECE.R_CHARIOT]: 'R',
  [PIECE.R_CANNON]: 'C',
  [PIECE.R_PAWN]: 'P',
  [PIECE.B_KING]: 'k',
  [PIECE.B_ADVISOR]: 'a',
  [PIECE.B_ELEPHANT]: 'b',
  [PIECE.B_HORSE]: 'n',
  [PIECE.B_CHARIOT]: 'r',
  [PIECE.B_CANNON]: 'c',
  [PIECE.B_PAWN]: 'p',
};

export function parseFEN(fen: string = START_FEN): {
  board: Int8Array;
  turn: Side;
} {
  const board = new Int8Array(BOARD_SIZE);
  const parts = fen.trim().split(/\s+/);
  const rows = parts[0].split('/');

  for (let r = 0; r < 10 && r < rows.length; r++) {
    let c = 0;
    const rowStr = rows[r];
    for (let i = 0; i < rowStr.length; i++) {
      const ch = rowStr[i];
      if (ch >= '1' && ch <= '9') {
        c += Number(ch);
      } else {
        const piece = FEN_TO_PIECE[ch];
        if (piece !== undefined && c < 9) {
          board[r * 9 + c] = piece;
        }
        c++;
      }
    }
  }

  const turn: Side = parts[1] === 'b' ? 'b' : 'r';
  return { board, turn };
}

export function boardToFEN(board: Int8Array, turn: Side): string {
  const rows: string[] = [];
  for (let r = 0; r < 10; r++) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 9; c++) {
      const p = board[r * 9 + c];
      if (p === 0) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += PIECE_TO_FEN[p] ?? '';
      }
    }
    if (empty > 0) {
      rowStr += String(empty);
    }
    rows.push(rowStr);
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}

/** Board-only FEN key for repetition detection */
export function boardPositionKey(board: Int8Array, turn: Side): string {
  return `${boardToFEN(board, turn).split(' ').slice(0, 2).join(' ')}`;
}

export function findKing(board: Int8Array, side: Side): number {
  const target = side === 'r' ? PIECE.R_KING : PIECE.B_KING;
  const rStart = side === 'r' ? 7 : 0;
  const rEnd = side === 'r' ? 9 : 2;
  for (let r = rStart; r <= rEnd; r++) {
    for (let c = 3; c <= 5; c++) {
      const idx = r * 9 + c;
      if (board[idx] === target) return idx;
    }
  }
  // Fallback full scan if custom position
  for (let i = 0; i < 90; i++) {
    if (board[i] === target) return i;
  }
  return -1;
}

/**
 * Checks whether `side`'s General is currently under attack,
 * including the Flying General (Lộ mặt Tướng) rule.
 */
export function isInCheck(board: Int8Array, side: Side): boolean {
  const kIdx = findKing(board, side);
  if (kIdx === -1) return true;

  const kr = (kIdx / 9) | 0;
  const kc = kIdx % 9;
  const enemyDir = side === 'r' ? -1 : 1; // sign of enemy pieces
  const enemyKing = enemyDir * 1;
  const enemyHorse = enemyDir * 4;
  const enemyChariot = enemyDir * 5;
  const enemyCannon = enemyDir * 6;
  const enemyPawn = enemyDir * 7;

  // 1. Orthogonal rays: Chariot, Cannon, and Flying General (Lộ mặt Tướng)
  const orthoDirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (let d = 0; d < 4; d++) {
    const dr = orthoDirs[d][0];
    const dc = orthoDirs[d][1];
    let r = kr + dr;
    let c = kc + dc;
    let screenCount = 0;

    while (r >= 0 && r < 10 && c >= 0 && c < 9) {
      const p = board[r * 9 + c];
      if (p !== 0) {
        if (screenCount === 0) {
          if (p === enemyChariot || p === enemyKing) {
            return true;
          }
          screenCount = 1;
        } else {
          if (p === enemyCannon) {
            return true;
          }
          break;
        }
      }
      r += dr;
      c += dc;
    }
  }

  // 2. Enemy Horse attacks (note: blocking leg is adjacent to the horse, NOT the king)
  // From the king's perspective, a horse at (kr + hr, kc + hc) attacks king if leg at (kr + lr, kc + lc) is empty
  const horseChecks: [number, number, number, number][] = [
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
    const [hr, hc, lr, lc] = horseChecks[i];
    const r = kr + hr;
    const c = kc + hc;
    if (r >= 0 && r < 10 && c >= 0 && c < 9) {
      if (board[r * 9 + c] === enemyHorse) {
        if (board[(kr + lr) * 9 + (kc + lc)] === 0) {
          return true;
        }
      }
    }
  }

  // 3. Enemy Pawn attacks
  // Black pawns move down (+1 row), so a Black pawn attacking Red king is at kr - 1 (above) or sideways
  // Red pawns move up (-1 row), so a Red pawn attacking Black king is at kr + 1 (below) or sideways
  const forwardSourceRow = side === 'r' ? kr - 1 : kr + 1;
  if (forwardSourceRow >= 0 && forwardSourceRow < 10) {
    if (board[forwardSourceRow * 9 + kc] === enemyPawn) return true;
  }
  if (kc > 0 && board[kr * 9 + (kc - 1)] === enemyPawn) return true;
  if (kc < 8 && board[kr * 9 + (kc + 1)] === enemyPawn) return true;

  return false;
}

/**
 * Generates pseudo-legal moves for `side` (or a single square if `onlyFrom` >= 0).
 */
export function generatePseudoMoves(
  board: Int8Array,
  side: Side,
  onlyFrom: number = -1
): Move[] {
  const moves: Move[] = [];
  const start = onlyFrom >= 0 ? onlyFrom : 0;
  const end = onlyFrom >= 0 ? onlyFrom + 1 : 90;
  const sign = side === 'r' ? 1 : -1;

  for (let idx = start; idx < end; idx++) {
    const p = board[idx];
    if (p === 0 || (side === 'r' ? p < 0 : p > 0)) continue;

    const r = (idx / 9) | 0;
    const c = idx % 9;
    const type = p * sign; // 1..7

    switch (type) {
      case 1: {
        // General (Tướng)
        const rMin = side === 'r' ? 7 : 0;
        const rMax = side === 'r' ? 9 : 2;
        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const nr = r + dirs[d][0];
          const nc = c + dirs[d][1];
          if (nr >= rMin && nr <= rMax && nc >= 3 && nc <= 5) {
            const to = nr * 9 + nc;
            const target = board[to];
            if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
              moves.push({ from: idx, to, captured: target });
            }
          }
        }
        break;
      }

      case 2: {
        // Advisor (Sĩ)
        const rMin = side === 'r' ? 7 : 0;
        const rMax = side === 'r' ? 9 : 2;
        const diags = [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const nr = r + diags[d][0];
          const nc = c + diags[d][1];
          if (nr >= rMin && nr <= rMax && nc >= 3 && nc <= 5) {
            const to = nr * 9 + nc;
            const target = board[to];
            if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
              moves.push({ from: idx, to, captured: target });
            }
          }
        }
        break;
      }

      case 3: {
        // Elephant (Tượng) - cannot cross river, checks eye (cản mắt tượng)
        const rMin = side === 'r' ? 5 : 0;
        const rMax = side === 'r' ? 9 : 4;
        const diags = [
          [-2, -2, -1, -1],
          [-2, 2, -1, 1],
          [2, -2, 1, -1],
          [2, 2, 1, 1],
        ];
        for (let d = 0; d < 4; d++) {
          const nr = r + diags[d][0];
          const nc = c + diags[d][1];
          if (nr >= rMin && nr <= rMax && nc >= 0 && nc <= 8) {
            const eyeIdx = (r + diags[d][2]) * 9 + (c + diags[d][3]);
            if (board[eyeIdx] === 0) {
              const to = nr * 9 + nc;
              const target = board[to];
              if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
                moves.push({ from: idx, to, captured: target });
              }
            }
          }
        }
        break;
      }

      case 4: {
        // Horse (Mã) - checks leg (cản chân mã)
        const jumps: [number, number, number, number][] = [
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
          const [dr, dc, lr, lc] = jumps[d];
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
            if (board[(r + lr) * 9 + (c + lc)] === 0) {
              const to = nr * 9 + nc;
              const target = board[to];
              if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
                moves.push({ from: idx, to, captured: target });
              }
            }
          }
        }
        break;
      }

      case 5: {
        // Chariot (Xe)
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
          while (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
            const to = nr * 9 + nc;
            const target = board[to];
            if (target === 0) {
              moves.push({ from: idx, to, captured: 0 });
            } else {
              if (side === 'r' ? target < 0 : target > 0) {
                moves.push({ from: idx, to, captured: target });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
        break;
      }

      case 6: {
        // Cannon (Pháo)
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
                moves.push({ from: idx, to, captured: 0 });
              } else {
                jumped = true;
              }
            } else {
              if (target !== 0) {
                if (side === 'r' ? target < 0 : target > 0) {
                  moves.push({ from: idx, to, captured: target });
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
        // Pawn / Soldier (Binh / Tốt)
        const forward = side === 'r' ? -1 : 1;
        const nr = r + forward;
        if (nr >= 0 && nr < 10) {
          const to = nr * 9 + c;
          const target = board[to];
          if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
            moves.push({ from: idx, to, captured: target });
          }
        }
        const crossedRiver = side === 'r' ? r <= 4 : r >= 5;
        if (crossedRiver) {
          if (c > 0) {
            const to = r * 9 + (c - 1);
            const target = board[to];
            if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
              moves.push({ from: idx, to, captured: target });
            }
          }
          if (c < 8) {
            const to = r * 9 + (c + 1);
            const target = board[to];
            if (target === 0 || (side === 'r' ? target < 0 : target > 0)) {
              moves.push({ from: idx, to, captured: target });
            }
          }
        }
        break;
      }
    }
  }

  return moves;
}

export function getLegalMoves(board: Int8Array, side: Side): Move[] {
  const pseudo = generatePseudoMoves(board, side);
  const legal: Move[] = [];
  for (let i = 0; i < pseudo.length; i++) {
    const m = pseudo[i];
    const moved = board[m.from];
    board[m.to] = moved;
    board[m.from] = 0;
    const illegal = isInCheck(board, side);
    board[m.from] = moved;
    board[m.to] = m.captured;
    if (!illegal) {
      legal.push(m);
    }
  }
  return legal;
}

export function getLegalMovesFrom(
  board: Int8Array,
  from: number,
  side: Side
): Move[] {
  const pseudo = generatePseudoMoves(board, side, from);
  const legal: Move[] = [];
  for (let i = 0; i < pseudo.length; i++) {
    const m = pseudo[i];
    const moved = board[m.from];
    board[m.to] = moved;
    board[m.from] = 0;
    const illegal = isInCheck(board, side);
    board[m.from] = moved;
    board[m.to] = m.captured;
    if (!illegal) {
      legal.push(m);
    }
  }
  return legal;
}

export function applyMove(board: Int8Array, move: Move): Int8Array {
  const next = new Int8Array(board);
  next[move.to] = next[move.from];
  next[move.from] = 0;
  return next;
}

/**
 * Checks if neither side has any attacking pieces (R/H/C/P) left,
 * making checkmate impossible (Hòa do không đủ quân chiếu bí).
 */
export function isInsufficientMaterial(board: Int8Array): boolean {
  for (let i = 0; i < 90; i++) {
    const abs = Math.abs(board[i]);
    if (abs === 4 || abs === 5 || abs === 6 || abs === 7) {
      return false;
    }
  }
  return true;
}

/**
 * Formats a move into standard Vietnamese Xiangqi notation (Ký hiệu cờ tướng Việt Nam),
 * e.g., P2-5, M8.7, X1/2, Tg5-4, B7.1.
 */
export function formatVietnameseMove(
  boardBefore: Int8Array,
  move: Move,
  side: Side
): string {
  const piece = boardBefore[move.from];
  const absType = Math.abs(piece);
  const short = PIECE_SHORT_VI[absType] ?? '?';

  const r1 = (move.from / 9) | 0;
  const c1 = move.from % 9;
  const r2 = (move.to / 9) | 0;
  const c2 = move.to % 9;

  // File numbers: Red counts 1..9 from right to left (9 - c), Black counts 1..9 from left to right (c + 1)
  const file1 = side === 'r' ? 9 - c1 : c1 + 1;
  const file2 = side === 'r' ? 9 - c2 : c2 + 1;

  // Disambiguate if another same-type friendly piece is on the same column (except Advisor/Elephant usually clear, though useful for R/H/C/P)
  let prefix = short;
  let posTag = String(file1);

  if (absType >= 4) {
    const sameColRows: number[] = [];
    for (let r = 0; r < 10; r++) {
      if (boardBefore[r * 9 + c1] === piece) {
        sameColRows.push(r);
      }
    }
    if (sameColRows.length >= 2) {
      // For Red, smaller row index is "Tiền" (t); for Black, larger row index is "Tiền" (t)
      const isFront =
        side === 'r' ? r1 === Math.min(...sameColRows) : r1 === Math.max(...sameColRows);
      const isBack =
        side === 'r' ? r1 === Math.max(...sameColRows) : r1 === Math.min(...sameColRows);
      if (sameColRows.length === 2) {
        prefix = `${short}${isFront ? 't' : 's'}`;
        posTag = String(file1);
      } else {
        prefix = `${short}${isFront ? 't' : isBack ? 's' : 'g'}`;
        posTag = String(file1);
      }
    }
  }

  let dirSymbol = '-';
  let dest = String(file2);

  if (r1 === r2) {
    dirSymbol = '-';
    dest = String(file2);
  } else {
    const isForward = side === 'r' ? r2 < r1 : r2 > r1;
    dirSymbol = isForward ? '.' : '/';
    // Straight movers (K, R, C, P) use step distance; diagonal movers (A, E, H) use destination file
    if (absType === 1 || absType === 5 || absType === 6 || absType === 7) {
      dest = String(Math.abs(r2 - r1));
    } else {
      dest = String(file2);
    }
  }

  return `${prefix}${posTag}${dirSymbol}${dest}`;
}
