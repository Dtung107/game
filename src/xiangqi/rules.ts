import {
  applyMove,
  boardPositionKey,
  generatePseudoMoves,
  getLegalMoves,
  isInCheck,
  oppositeSide,
  parseFEN,
} from './engine';
import { Move, PIECE, PerpetualFoulType, Side } from './types';

export type TacticalMoveTag = PerpetualFoulType | 'IDLE';

export interface RepetitionAnalysis {
  count: number;
  status: 'CONTINUE' | 'DRAW_REPETITION' | 'FORBIDDEN_PERPETUAL';
  foulType?: PerpetualFoulType;
}

const FOUL_PRIORITY: Record<TacticalMoveTag, number> = {
  IDLE: 0,
  CHASE: 1,
  THREAT: 2,
  CHECK: 3,
};

export const PERPETUAL_FOUL_LABELS: Record<PerpetualFoulType, string> = {
  CHECK: 'Chiếu mãi',
  THREAT: 'Dọa hết mãi',
  CHASE: 'Đuổi bắt mãi quân không có căn',
};

/**
 * Checks whether `side` has at least one legal move that captures on `targetSq`.
 */
export function canSideLegallyCaptureSquare(
  board: Int8Array,
  targetSq: number,
  side: Side
): boolean {
  const pseudo = generatePseudoMoves(board, side);
  for (let i = 0; i < pseudo.length; i++) {
    const m = pseudo[i];
    if (m.to !== targetSq) continue;
    const moved = board[m.from];
    board[m.to] = moved;
    board[m.from] = 0;
    const illegal = isInCheck(board, side);
    board[m.from] = moved;
    board[m.to] = m.captured;
    if (!illegal) return true;
  }
  return false;
}

/**
 * Checks whether the piece at `sq` belonging to `ownerSide` is legally defended
 * (có căn bảo vệ) if captured by an enemy piece.
 */
export function isPieceProtected(
  board: Int8Array,
  sq: number,
  ownerSide: Side
): boolean {
  const original = board[sq];
  if (original === 0) return false;
  const dummyAttacker = ownerSide === 'r' ? PIECE.B_PAWN : PIECE.R_PAWN;
  const testBoard = new Int8Array(board);
  testBoard[sq] = dummyAttacker;
  return canSideLegallyCaptureSquare(testBoard, sq, ownerSide);
}

/**
 * Tests whether `attackingSide` threatens immediate checkmate/stalemate on `boardAfter`
 * if `opp` were to make a null move (stay motionless).
 */
export function isImmediateMateThreat(
  boardAfter: Int8Array,
  attackingSide: Side
): boolean {
  const opp = oppositeSide(attackingSide);
  if (isInCheck(boardAfter, opp)) return false;

  const myMoves = getLegalMoves(boardAfter, attackingSide);
  for (let i = 0; i < myMoves.length; i++) {
    const m = myMoves[i];
    const next = applyMove(boardAfter, m);
    if (isInCheck(next, opp) && getLegalMoves(next, opp).length === 0) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether `move` by `side` creates/continues a chase against an
 * unprotected enemy piece (quân không có căn bảo vệ, loại trừ Tướng & Tốt chưa qua sông).
 */
function isChasingUnprotectedPiece(
  boardBefore: Int8Array,
  boardAfter: Int8Array,
  move: Move,
  side: Side,
  prevOppMoveTo: number
): boolean {
  const opp = oppositeSide(side);
  for (let sq = 0; sq < 90; sq++) {
    const p = boardAfter[sq];
    if (p === 0) continue;
    const belongsToOpp = opp === 'r' ? p > 0 : p < 0;
    if (!belongsToOpp) continue;

    const absType = Math.abs(p);
    // Exclude King
    if (absType === 1) continue;
    // Exclude Pawns that have not crossed the river yet
    if (absType === 7) {
      const r = (sq / 9) | 0;
      const crossed = opp === 'r' ? r <= 4 : r >= 5;
      if (!crossed) continue;
    }

    // Must be legally attacked by `side` after the move
    if (!canSideLegallyCaptureSquare(boardAfter, sq, side)) continue;

    // Must be unprotected (không có căn bảo vệ)
    if (isPieceProtected(boardAfter, sq, opp)) continue;

    // Count as chase if this attack did NOT exist before `move`
    // OR the enemy piece just fled to `sq` on the preceding ply (`prevOppMoveTo === sq`)
    const wasAttackedBefore =
      sq !== prevOppMoveTo && canSideLegallyCaptureSquare(boardBefore, sq, side);
    if (!wasAttackedBefore) {
      return true;
    }
  }
  return false;
}

/**
 * Classifies a move into CHECK > THREAT > CHASE > IDLE under Xiangqi repetition rules.
 */
export function evaluateMoveTacticalTag(
  boardBefore: Int8Array,
  move: Move,
  side: Side,
  prevOppMoveTo: number = -1
): TacticalMoveTag {
  const boardAfter = applyMove(boardBefore, move);
  const opp = oppositeSide(side);

  if (isInCheck(boardAfter, opp)) {
    return 'CHECK';
  }
  if (isImmediateMateThreat(boardAfter, side)) {
    return 'THREAT';
  }
  if (
    isChasingUnprotectedPiece(boardBefore, boardAfter, move, side, prevOppMoveTo)
  ) {
    return 'CHASE';
  }
  return 'IDLE';
}

function summarizeCycleTags(tags: TacticalMoveTag[]): TacticalMoveTag {
  if (tags.length === 0) return 'IDLE';
  if (tags.every((t) => t === 'CHECK')) return 'CHECK';
  if (tags.every((t) => t === 'CHECK' || t === 'THREAT')) return 'THREAT';
  if (tags.every((t) => t === 'CHECK' || t === 'THREAT' || t === 'CHASE')) {
    return 'CHASE';
  }
  return 'IDLE';
}

export interface RepetitionHistoryEntry {
  from: number;
  to: number;
  captured: number;
}

/**
 * Evaluates whether playing `move` creates a 3-fold repetition, and classifies it as:
 * - 'CONTINUE': < 3 repetitions, or the moving side is defending against a stricter foul
 * - 'DRAW_REPETITION': 3-fold mutual idle repetition or equivalent mutual fouls
 * - 'FORBIDDEN_PERPETUAL': 3-fold unilateral Perpetual Check / Threat / Chase
 */
export function analyzeRepetitionForMove(
  history: RepetitionHistoryEntry[],
  snapshotFens: string[],
  boardBefore: Int8Array,
  move: Move,
  side: Side
): RepetitionAnalysis {
  // Captures permanently alter material and cannot repeat any earlier position
  if (move.captured !== 0) {
    return { count: 1, status: 'CONTINUE' };
  }

  const nextBoard = applyMove(boardBefore, move);
  const nextTurn = oppositeSide(side);
  const nextKey = boardPositionKey(nextBoard, nextTurn);

  // Find earliest index since last capture
  let cutoff = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].captured !== 0) {
      cutoff = i + 1;
      break;
    }
  }

  let prevMatches = 0;
  let lastMatchIdx = -1;
  for (let i = cutoff; i < snapshotFens.length; i++) {
    const key = snapshotFens[i].split(' ').slice(0, 2).join(' ');
    if (key === nextKey) {
      prevMatches++;
      lastMatchIdx = i;
    }
  }

  const totalOccurrences = prevMatches + 1;
  if (totalOccurrences < 3 || lastMatchIdx === -1) {
    return { count: totalOccurrences, status: 'CONTINUE' };
  }

  // Analyze the closed cycle [lastMatchIdx .. history.length]
  const myTags: TacticalMoveTag[] = [];
  const oppTags: TacticalMoveTag[] = [];

  for (let idx = lastMatchIdx; idx <= history.length; idx++) {
    const isCandidate = idx === history.length;
    const snapFen = snapshotFens[idx];
    const parsed = isCandidate
      ? { board: boardBefore, turn: side }
      : parseFEN(snapFen);
    const curMove: Move = isCandidate
      ? move
      : {
          from: history[idx].from,
          to: history[idx].to,
          captured: history[idx].captured,
        };
    const prevMoveTo = idx > 0 ? history[idx - 1].to : -1;
    const tag = evaluateMoveTacticalTag(
      parsed.board,
      curMove,
      parsed.turn,
      prevMoveTo
    );

    if (parsed.turn === side) {
      myTags.push(tag);
    } else {
      oppTags.push(tag);
    }
  }

  const mySummary = summarizeCycleTags(myTags);
  const oppSummary = summarizeCycleTags(oppTags);
  const myPrio = FOUL_PRIORITY[mySummary];
  const oppPrio = FOUL_PRIORITY[oppSummary];

  if (myPrio > oppPrio && mySummary !== 'IDLE') {
    return {
      count: totalOccurrences,
      status: 'FORBIDDEN_PERPETUAL',
      foulType: mySummary,
    };
  }

  if (myPrio === oppPrio) {
    return { count: totalOccurrences, status: 'DRAW_REPETITION' };
  }

  // Moving side is defending/fleeing against opponent's stricter perpetual offense.
  // Allow it so the attacker must break the cycle on their own turn; cap at 5 repeats for safety.
  if (totalOccurrences >= 5) {
    return { count: totalOccurrences, status: 'DRAW_REPETITION' };
  }

  return { count: totalOccurrences, status: 'CONTINUE' };
}

/**
 * Returns all legal moves for `side` on `board` that would trigger a 3rd-time
 * forbidden perpetual offense, so the AI can avoid illegal perpetuals.
 */
export function getForbiddenPerpetualMoves(
  history: RepetitionHistoryEntry[],
  snapshotFens: string[],
  board: Int8Array,
  side: Side
): Array<{ from: number; to: number }> {
  // Quick pre-check: only inspect moves if at least 4 plies have occurred since last capture
  let cutoff = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].captured !== 0) {
      cutoff = i + 1;
      break;
    }
  }
  if (history.length - cutoff < 4) return [];

  const legal = getLegalMoves(board, side);
  const forbidden: Array<{ from: number; to: number }> = [];
  for (let i = 0; i < legal.length; i++) {
    const m = legal[i];
    if (m.captured !== 0) continue;
    const res = analyzeRepetitionForMove(
      history,
      snapshotFens,
      board,
      m,
      side
    );
    if (res.status === 'FORBIDDEN_PERPETUAL') {
      forbidden.push({ from: m.from, to: m.to });
    }
  }
  return forbidden;
}
