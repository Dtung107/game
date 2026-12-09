export type Side = 'r' | 'b';

export type PieceType = 'k' | 'a' | 'e' | 'h' | 'r' | 'c' | 'p';

/**
 * Signed integer piece codes for ultra-fast Int8Array(90) board representation.
 * Positive = Red (Tiên), Negative = Black (Hậu), 0 = Empty.
 */
export const PIECE = {
  EMPTY: 0,
  R_KING: 1,
  R_ADVISOR: 2,
  R_ELEPHANT: 3,
  R_HORSE: 4,
  R_CHARIOT: 5,
  R_CANNON: 6,
  R_PAWN: 7,
  B_KING: -1,
  B_ADVISOR: -2,
  B_ELEPHANT: -3,
  B_HORSE: -4,
  B_CHARIOT: -5,
  B_CANNON: -6,
  B_PAWN: -7,
} as const;

export type PieceCode = number;

export interface Move {
  from: number;
  to: number;
  captured: number;
}

export interface MoveRecord {
  from: number;
  to: number;
  piece: number;
  captured: number;
  notation: string;
  isCheck: boolean;
  fenAfter: string;
}

export type GameMode = 'ai' | 'local' | 'p2p' | 'puzzle';

export type AILevel = 1 | 2 | 3 | 4;

export type PerpetualFoulType = 'CHECK' | 'THREAT' | 'CHASE';

export type GameOutcome =
  | 'ONGOING'
  | 'RED_WIN_CHECKMATE'
  | 'BLACK_WIN_CHECKMATE'
  | 'RED_WIN_STALEMATE'
  | 'BLACK_WIN_STALEMATE'
  | 'RED_WIN_TIMEOUT'
  | 'BLACK_WIN_TIMEOUT'
  | 'RED_WIN_RESIGN'
  | 'BLACK_WIN_RESIGN'
  | 'RED_WIN_PERPETUAL_FOUL'
  | 'BLACK_WIN_PERPETUAL_FOUL'
  | 'DRAW_AGREED'
  | 'DRAW_INSUFFICIENT'
  | 'DRAW_FIFTY_MOVE'
  | 'DRAW_REPETITION';

export interface PuzzleSolutionStep {
  fenKey: string;
  side: Side;
  from: number;
  to: number;
  notation: string;
  note: string;
}

export interface PuzzleDef {
  id: string;
  title: string;
  category: 'Cờ Thế Giang Hồ' | 'Trung Cuộc Sát Chiêu' | 'Tàn Cuộc Kinh Điển';
  difficulty: 1 | 2 | 3 | 4;
  description: string;
  fen: string;
  /** Verified step-by-step main-line solution (Red attack & Black optimal defense) */
  solutionSteps: PuzzleSolutionStep[];
}

export const PIECE_CHAR_MAP: Record<number, string> = {
  [PIECE.R_KING]: '帥',
  [PIECE.R_ADVISOR]: '仕',
  [PIECE.R_ELEPHANT]: '相',
  [PIECE.R_HORSE]: '傌',
  [PIECE.R_CHARIOT]: '俥',
  [PIECE.R_CANNON]: '炮',
  [PIECE.R_PAWN]: '兵',
  [PIECE.B_KING]: '將',
  [PIECE.B_ADVISOR]: '士',
  [PIECE.B_ELEPHANT]: '象',
  [PIECE.B_HORSE]: '馬',
  [PIECE.B_CHARIOT]: '車',
  [PIECE.B_CANNON]: '砲',
  [PIECE.B_PAWN]: '卒',
};

export const PIECE_NAME_VI: Record<number, string> = {
  1: 'Tướng',
  2: 'Sĩ',
  3: 'Tượng',
  4: 'Mã',
  5: 'Xe',
  6: 'Pháo',
  7: 'Tốt',
};

export const PIECE_SHORT_VI: Record<number, string> = {
  1: 'Tg',
  2: 'S',
  3: 'T',
  4: 'M',
  5: 'X',
  6: 'P',
  7: 'B',
};

export const START_FEN =
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';
