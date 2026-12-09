import {
  boardPositionKey,
  getLegalMovesFrom,
  idxOf,
  oppositeSide,
  parseFEN,
} from './engine';
import { Side, START_FEN } from './types';

export interface BookEntry {
  from: number;
  to: number;
  weight: number;
  name: string;
}

type BookMap = Map<string, BookEntry[]>;

/**
 * Registers an opening line as [fromRow, fromCol, toRow, toCol, weight?, name?]
 * from START_FEN, and optionally mirrors it left-right across the board (c -> 8 - c)
 * so both Right-side and Left-side openings are covered seamlessly.
 */
function addLine(
  book: BookMap,
  steps: Array<[number, number, number, number, number?, string?]>,
  mirror: boolean = true
) {
  const register = (mirrored: boolean) => {
    const { board } = parseFEN(START_FEN);
    let turn: Side = 'r';

    for (const [
      r1,
      c1Raw,
      r2,
      c2Raw,
      weight = 20,
      name = 'Khai cuộc chuẩn',
    ] of steps) {
      const c1 = mirrored ? 8 - c1Raw : c1Raw;
      const c2 = mirrored ? 8 - c2Raw : c2Raw;
      const key = boardPositionKey(board, turn);
      const from = idxOf(r1, c1);
      const to = idxOf(r2, c2);

      // Verify piece exists on `from` and the move is legal before registering
      if (board[from] === 0) break;
      if (!getLegalMovesFrom(board, from, turn).some((m) => m.to === to)) break;

      const list = book.get(key) ?? [];
      const existing = list.find((e) => e.from === from && e.to === to);
      if (existing) {
        existing.weight = Math.max(existing.weight, weight);
      } else {
        list.push({ from, to, weight, name });
      }
      book.set(key, list);

      board[to] = board[from];
      board[from] = 0;
      turn = oppositeSide(turn);
    }
  };

  register(false);
  if (mirror) register(true);
}

let cachedBook: BookMap | null = null;

function buildOpeningBook(): BookMap {
  const book: BookMap = new Map();

  // =========================================================================
  // 1. PHÁO ĐẦU ĐỐI BÌNH PHONG MÃ (Central Cannon vs Screen Horses)
  // =========================================================================

  // 1a. Ngũ Thất Pháo / Cấp Tiến Trung Binh
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Bình phong mã tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 8, 0, 7, 42, 'Hoành/Trực xa (X9-8)'],
    [6, 6, 5, 6, 36, 'Binh 7 tiến 1 đối công (B7.1)'],
    [0, 1, 2, 2, 42, 'Bình phong mã hoàn chỉnh (M2.3)'],
    [9, 1, 7, 2, 38, 'Mã 8 tiến 7 (M8.7)'],
    [0, 3, 1, 4, 34, 'Bổ Sĩ củng cố trung lộ (S4.5)'],
    [6, 4, 5, 4, 32, 'Cấp tiến trung binh (B5.1)'],
    [2, 7, 2, 8, 30, 'Bình pháo mời đấu xe (P8-9)'],
  ]);

  // 1b. Tả Mã Bàn Hà (Left Riverbank Horse counterattack)
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [0, 8, 0, 7, 40, 'Trực xa (X9-8)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [3, 6, 4, 6, 40, 'Tiến tốt 7 thông mã (B7.1)'],
    [9, 7, 7, 6, 0], // fallback skipped automatically if duplicate
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [0, 1, 2, 2, 40, 'Bình phong mã (M2.3)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [3, 6, 4, 6, 40, 'Tiến tốt 7 (B7.1)'],
    [9, 7, 7, 6, 0],
  ]);

  // 1c. Pháo đầu Quá Hà Xa đối Bình Phong Mã Bình Pháo Đổi Xe
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 1, 2, 2, 42, 'Bình phong mã (M2.3)'],
    [9, 7, 9, 7, 0],
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 1, 2, 2, 42, 'Bình phong mã (M2.3)'],
    [9, 7, 9, 7, 0],
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 1, 2, 2, 42, 'Bình phong mã (M2.3)'],
    [9, 7, 9, 7, 0],
  ]);

  // Clean deep Pháo đầu Quá Hà Xa vs Bình Pháo Đổi Xe (10-ply)
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 8, 0, 7, 42, 'Trực xa (X9-8)'],
    [9, 7, 9, 7, 0],
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 8, 0, 7, 42, 'Trực xa (X9-8)'],
    [9, 7, 9, 7, 0],
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 8, 0, 7, 42, 'Trực xa (X9-8)'],
    [9, 7, 9, 7, 0],
  ]);

  // Clean deep 1d: Ngũ Thất Pháo đối Bình Phong Mã
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 1, 2, 2, 42, 'Bình phong mã (M2.3)'],
    [6, 2, 5, 2, 34, 'Tiến binh 7 (B7.1)'],
    [0, 2, 2, 4, 34, 'Phi tượng (T3.5)'],
    [9, 1, 7, 2, 36, 'Mã 8 tiến 7 (M8.7)'],
    [0, 8, 0, 7, 36, 'Ra xe (X9-8)'],
    [7, 1, 7, 2, 30, 'Ngũ thất pháo (P8-7)'],
  ]);

  // Clean deep 1e: Quá Hà Xa đối Bình Pháo Đổi Xe
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 42, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 45, 'Trực xa (X1-2)'],
    [0, 8, 0, 7, 42, 'Trực xa (X9-8)'],
    [9, 7, 3, 7, 38, 'Quá hà xa (X2.6)'],
    [0, 1, 2, 2, 40, 'Bình phong mã (M2.3)'],
    [9, 1, 7, 2, 36, 'Mã 8 tiến 7 (M8.7)'],
    [2, 7, 2, 8, 36, 'Bình pháo đổi xe (P8-9)'],
  ]);

  // 1f. Hoành Xa vs Bình Phong Mã
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 7, 2, 6, 45, 'Bình phong mã (M8.7)'],
    [9, 7, 7, 6, 45, 'Chính mã (M2.3)'],
    [0, 8, 0, 7, 40, 'Trực xa (X9-8)'],
    [9, 8, 8, 8, 28, 'Hoành xa (X1.1)'],
    [0, 1, 2, 2, 40, 'Bình phong mã (M2.3)'],
    [8, 8, 8, 5, 32, 'Hoành xa chiếm sườn (X1-4)'],
    [0, 3, 1, 4, 34, 'Bổ Sĩ (S4.5)'],
  ]);

  // =========================================================================
  // 2. THUẬN PHÁO (Same-Direction Cannons)
  // =========================================================================
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [2, 7, 2, 4, 30, 'Thuận pháo (P8-5)'],
    [9, 7, 7, 6, 42, 'Chính mã (M2.3)'],
    [0, 7, 2, 6, 40, 'Chính mã (M8.7)'],
    [9, 8, 9, 7, 40, 'Trực xa (X1-2)'],
    [0, 8, 0, 7, 38, 'Trực xa (X9-8)'],
    [9, 1, 7, 2, 35, 'Mã 8 tiến 7 (M8.7)'],
    [0, 1, 2, 2, 35, 'Mã 2 tiến 3 (M2.3)'],
    [9, 0, 8, 0, 32, 'Hoành xa (X9.1)'],
    [3, 6, 4, 6, 30, 'Tiến tốt 7 thông mã (B7.1)'],
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [2, 7, 2, 4, 30, 'Thuận pháo (P8-5)'],
    [9, 7, 7, 6, 42, 'Chính mã (M2.3)'],
    [0, 7, 2, 6, 40, 'Chính mã (M8.7)'],
    [9, 8, 9, 7, 40, 'Trực xa (X1-2)'],
    [0, 8, 1, 8, 32, 'Thuận pháo hoành xa (X9.1)'],
    [6, 6, 5, 6, 32, 'Tiến binh 3 (B3.1)'],
    [1, 8, 1, 3, 30, 'Hoành xa chiếm lộ 4 (X9-4)'],
  ]);

  // =========================================================================
  // 3. NGHỊCH PHÁO (Opposite-Direction Cannons)
  // =========================================================================
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [2, 1, 2, 4, 24, 'Nghịch pháo (P2-5)'],
    [9, 7, 7, 6, 40, 'Chính mã (M2.3)'],
    [0, 1, 2, 2, 38, 'Chính mã (M2.3)'],
    [9, 8, 9, 7, 40, 'Trực xa (X1-2)'],
    [0, 0, 0, 1, 36, 'Trực xa (X1-2)'],
    [9, 1, 7, 2, 34, 'Mã 8 tiến 7 (M8.7)'],
    [0, 7, 2, 6, 34, 'Mã 8 tiến 7 (M8.7)'],
  ]);

  // =========================================================================
  // 4. PHÁO ĐẦU ĐỐI PHẢN CUNG MÃ (Central Cannon vs Sandwiched Horse)
  // =========================================================================
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 1, 2, 2, 28, 'Phản cung mã (M2.3)'],
    [9, 7, 7, 6, 42, 'Chính mã (M2.3)'],
    [2, 1, 2, 5, 32, 'Sĩ giác pháo (P2-6)'],
    [9, 8, 9, 7, 40, 'Trực xa (X1-2)'],
    [0, 7, 2, 6, 35, 'Mã 8 tiến 7 (M8.7)'],
    [6, 6, 5, 6, 34, 'Tiến binh 3 (B3.1)'],
    [0, 0, 0, 1, 32, 'Ra xe trái (X1-2)'],
  ]);

  // =========================================================================
  // 5. TIÊN NHÂN CHỈ LỘ (Pawn Opening B7.1 / B3.1)
  // =========================================================================
  addLine(book, [
    [6, 2, 5, 2, 28, 'Tiên nhân chỉ lộ (B7.1)'],
    [2, 7, 2, 2, 36, 'Tốt để pháo (P8-3)'],
    [7, 1, 7, 4, 34, 'Hoàn trung pháo (P8-5)'],
    [0, 7, 2, 6, 36, 'Mã 8 tiến 7 (M8.7)'],
    [9, 1, 7, 2, 34, 'Mã 8 tiến 7 (M8.7)'],
    [0, 8, 0, 7, 32, 'Trực xa (X9-8)'],
    [9, 0, 9, 1, 32, 'Ra xe trái (X9-8)'],
    [0, 2, 2, 4, 30, 'Phi tượng (T3.5)'],
  ]);

  addLine(book, [
    [6, 2, 5, 2, 28, 'Tiên nhân chỉ lộ (B7.1)'],
    [3, 2, 4, 2, 30, 'Đối binh cục (B3.1)'],
    [9, 6, 7, 4, 32, 'Phi tượng (T3.5)'],
    [2, 1, 2, 4, 32, 'Trung pháo (P2-5)'],
    [9, 7, 7, 6, 34, 'Chính mã (M2.3)'],
    [0, 1, 2, 2, 32, 'Chính mã (M2.3)'],
  ]);

  // =========================================================================
  // 6. PHI TƯỢNG CỤC & KHỞI MÃ CỤC
  // =========================================================================
  addLine(book, [
    [9, 6, 7, 4, 24, 'Phi tượng cục (T3.5)'],
    [2, 1, 2, 4, 34, 'Tả trung pháo (P2-5)'],
    [9, 1, 7, 2, 34, 'Mã 8 tiến 7 (M8.7)'],
    [0, 1, 2, 2, 34, 'Mã 2 tiến 3 (M2.3)'],
    [9, 7, 7, 6, 34, 'Mã 2 tiến 3 (M2.3)'],
    [0, 0, 0, 1, 32, 'Trực xa (X1-2)'],
    [7, 1, 7, 3, 30, 'Sĩ giác pháo (P8-6)'],
  ]);

  addLine(book, [
    [9, 7, 7, 6, 22, 'Khởi mã cục (M2.3)'],
    [3, 2, 4, 2, 30, 'Tiến tốt 3 cản mã (B3.1)'],
    [7, 1, 7, 4, 32, 'Pháo 8 bình 5 (P8-5)'],
    [0, 7, 2, 6, 34, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 32, 'Ra xe phải (X1-2)'],
    [0, 1, 2, 2, 32, 'Mã 2 tiến 3 (M2.3)'],
  ]);

  // 7. Quá Cung Pháo (Cross-Palace Cannon)
  addLine(book, [
    [7, 7, 7, 3, 20, 'Quá cung pháo (P2-6)'],
    [0, 7, 2, 6, 34, 'Mã 8 tiến 7 (M8.7)'],
    [9, 7, 7, 6, 32, 'Chính mã (M2.3)'],
    [3, 6, 4, 6, 32, 'Tiến tốt 7 (B7.1)'],
    [9, 8, 9, 7, 32, 'Trực xa (X1-2)'],
    [0, 2, 2, 4, 30, 'Phi tượng (T3.5)'],
  ]);

  // =========================================================================
  // 8. THUẬN PHÁO / LIỆT PHÁO (Pháo đầu đối Pháo đầu)
  // =========================================================================
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [2, 1, 2, 4, 36, 'Thuận pháo - đối pháo đầu'],
    [9, 7, 7, 6, 46, 'Chính mã (M2.3)'],
    [0, 7, 2, 6, 40, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 44, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 40, 'Ra xe (X9-8)'],
    [9, 1, 7, 2, 38, 'Mã 8 tiến 7 (M8.7)'],
    [0, 1, 2, 2, 36, 'Mã 2 tiến 3 (M2.3)'],
  ]);

  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [2, 7, 2, 4, 34, 'Liệt pháo - đối pháo đầu'],
    [9, 7, 7, 6, 46, 'Chính mã (M2.3)'],
    [0, 7, 2, 6, 40, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 44, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 40, 'Ra xe (X9-8)'],
    [9, 1, 7, 2, 36, 'Mã 8 tiến 7 (M8.7)'],
    [0, 1, 2, 2, 36, 'Mã 2 tiến 3 (M2.3)'],
  ]);

  // Phản cung mã
  addLine(book, [
    [7, 7, 7, 4, 50, 'Pháo đầu (P2-5)'],
    [0, 1, 2, 0, 18, 'Phản cung mã'],
    [9, 7, 7, 6, 44, 'Chính mã (M2.3)'],
    [0, 7, 2, 6, 34, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 40, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 32, 'Ra xe (X9-8)'],
  ]);

  // =========================================================================
  // 9. TIÊN NHÂN CHỈ LỘ (xung tốt đầu)
  // =========================================================================
  addLine(book, [
    [6, 2, 5, 2, 22, 'Tiên nhân chỉ lộ (B7.1)'],
    [2, 7, 2, 4, 36, 'Pháo đầu phản kích'],
    [9, 7, 7, 6, 40, 'Mã ra quân (M2.3)'],
    [0, 7, 2, 6, 38, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 38, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 36, 'Ra xe (X9-8)'],
    [7, 1, 7, 4, 32, 'Pháo 8 bình 5 (P8-5)'],
    [0, 1, 2, 2, 32, 'Mã 2 tiến 3 (M2.3)'],
  ]);

  addLine(book, [
    [6, 2, 5, 2, 22, 'Tiên nhân chỉ lộ (B7.1)'],
    [3, 2, 4, 2, 30, 'Đối binh (B3.1)'],
    [9, 7, 7, 6, 40, 'Mã ra quân (M2.3)'],
    [0, 7, 2, 6, 38, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 36, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 34, 'Ra xe (X9-8)'],
  ]);

  // =========================================================================
  // 10. PHI TƯỢNG CỤC (Tượng ra trung lộ)
  // =========================================================================
  addLine(book, [
    [9, 6, 7, 4, 20, 'Phi tượng cục (T3.5)'],
    [2, 7, 2, 4, 36, 'Pháo đầu'],
    [9, 7, 7, 6, 38, 'Mã ra quân (M2.3)'],
    [0, 7, 2, 6, 38, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 36, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 34, 'Ra xe (X9-8)'],
  ]);

  // =========================================================================
  // 11. PHÁO 8 BÌNH 5 (Pháo đầu cánh trái)
  // =========================================================================
  addLine(book, [
    [7, 1, 7, 4, 34, 'Pháo đầu cánh trái (P8-5)'],
    [0, 7, 2, 6, 42, 'Bình phong mã (M8.7)'],
    [9, 1, 7, 2, 42, 'Chính mã (M8.7)'],
    [0, 1, 2, 2, 40, 'Mã 2 tiến 3 (M2.3)'],
    [9, 0, 9, 1, 40, 'Ra xe (X9-8)'],
    [0, 0, 0, 1, 38, 'Ra xe (X1-2)'],
  ]);

  addLine(book, [
    [7, 1, 7, 4, 34, 'Pháo đầu cánh trái (P8-5)'],
    [2, 7, 2, 4, 28, 'Đối pháo đầu'],
    [9, 1, 7, 2, 40, 'Chính mã (M8.7)'],
    [0, 7, 2, 6, 38, 'Mã 8 tiến 7 (M8.7)'],
    [9, 0, 9, 1, 38, 'Ra xe (X9-8)'],
    [0, 0, 0, 1, 36, 'Ra xe (X1-2)'],
  ]);

  // =========================================================================
  // 12. Đáp Sĩ giác pháo & Khởi mã cục bằng Pháo đầu
  // =========================================================================
  addLine(book, [
    [7, 1, 7, 3, 30, 'Sĩ giác pháo (P8-6)'],
    [2, 7, 2, 4, 34, 'Pháo đầu'],
    [9, 7, 7, 6, 40, 'Mã ra quân (M2.3)'],
    [0, 7, 2, 6, 38, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 36, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 34, 'Ra xe (X9-8)'],
  ]);

  addLine(book, [
    [9, 7, 7, 6, 22, 'Khởi mã cục (M2.3)'],
    [2, 7, 2, 4, 30, 'Pháo đầu đối khởi mã'],
    [7, 1, 7, 4, 34, 'Pháo 8 bình 5 (P8-5)'],
    [0, 7, 2, 6, 34, 'Mã 8 tiến 7 (M8.7)'],
    [9, 8, 9, 7, 34, 'Ra xe (X1-2)'],
    [0, 8, 0, 7, 32, 'Ra xe (X9-8)'],
  ]);

  return book;
}

/**
 * Tra sách khai cuộc. Mọi cấp độ đều dùng sách để tuân thủ nguyên tắc khai cuộc;
 * cấp càng thấp càng chọn ngẫu nhiên rộng, cấp càng cao càng bám nước đi trọng số cao.
 *   level 1: chọn ngẫu nhiên theo trọng số đã làm phẳng (mọi nước hợp lý)
 *   level 2: chọn theo trọng số
 *   level 3: chỉ chọn trong nhóm >= 60% trọng số cao nhất
 *   level 4: chỉ chọn trong nhóm >= 85% trọng số cao nhất
 */
export function lookupOpeningBook(
  board: Int8Array,
  turn: Side,
  level: number = 4
): BookEntry | null {
  if (!cachedBook) {
    cachedBook = buildOpeningBook();
  }
  const key = boardPositionKey(board, turn);
  const all = cachedBook.get(key);
  if (!all || all.length === 0) return null;

  // Bỏ các nước trọng số 0 (chỉ dùng để đánh dấu dòng cờ)
  const candidates = all.filter((e) => e.weight > 0);
  if (candidates.length === 0) return null;

  let maxW = 0;
  for (const c of candidates) if (c.weight > maxW) maxW = c.weight;

  let pool = candidates;
  let weightOf = (e: BookEntry) => e.weight;
  if (level >= 4) pool = candidates.filter((c) => c.weight >= maxW * 0.85);
  else if (level === 3) pool = candidates.filter((c) => c.weight >= maxW * 0.6);
  else if (level === 1) weightOf = (e) => 10 + e.weight * 0.3;

  const total = pool.reduce((acc, c) => acc + weightOf(c), 0);
  let r = Math.random() * total;
  for (const c of pool) {
    r -= weightOf(c);
    if (r <= 0) return c;
  }
  return pool[0];
}
