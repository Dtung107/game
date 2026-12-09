import { PuzzleDef } from './types';

/**
 * Curated library of verified Vietnamese Xiangqi puzzles (Kho Cờ Thế).
 * Categories:
 *  - Trung Cuộc Sát Chiêu (3 thế)
 *  - Tàn Cuộc Kinh Điển (3 thế)
 *  - Cờ Thế Giang Hồ (3 thế)
 *
 * Every puzzle has:
 *  - Authentic, legal piece positions (no invalid palace/elephant/pawn squares, no starting in check)
 *  - Immediate Black counter-threat if Red delays
 *  - Verified forced checkmate main line stored in `solutionSteps` for step-by-step hints
 */
export const PUZZLES: PuzzleDef[] = [
  // =========================================================================
  // 1. TRUNG CUỘC SÁT CHIÊU
  // =========================================================================
  {
    id: 'song-xe-ngoa-tao',
    title: 'Ngọa Tào Song Xe',
    category: 'Trung Cuộc Sát Chiêu',
    difficulty: 1,
    description:
      'Đen dọa sát ở đáy. Đỏ phối hợp Ngọa Tào Mã và Song Xe đánh vỗ mặt rồi luồn hậu chiếu bí trong 3 nước.',
    fen: '3ak4/4a3R/9/R5N2/9/9/9/9/3rp4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak4/4a3R/9/R5N2/9/9/9/9/3rp4/5K3 r',
        side: 'r',
        from: 17,
        to: 8,
        notation: 'X1.1',
        note: 'Bước 1/3: Tấn Xe X1.1 xuống đáy chiếu tướng, buộc Sĩ tâm Đen phải thoái về đỡ.',
      },
      {
        fenKey: '3ak3R/4a4/9/R5N2/9/9/9/9/3rp4/5K3 b',
        side: 'b',
        from: 13,
        to: 5,
        notation: 'S5/6',
        note: 'Đen buộc phải thoái Sĩ S5/6 che chắn tuyến đáy.',
      },
      {
        fenKey: '3aka2R/9/9/R5N2/9/9/9/9/3rp4/5K3 r',
        side: 'r',
        from: 27,
        to: 31,
        notation: 'X9-5',
        note: 'Bước 2/3: Bình Xe X9-5 vào trung lộ có Mã giữ để chiếu tướng, ép Sĩ Đen phải lên lại.',
      },
      {
        fenKey: '3aka2R/9/9/4R1N2/9/9/9/9/3rp4/5K3 b',
        side: 'b',
        from: 3,
        to: 13,
        notation: 'S4.5',
        note: 'Đen phải chống Sĩ S4.5 che mặt Xe trung lộ.',
      },
      {
        fenKey: '4ka2R/4a4/9/4R1N2/9/9/9/9/3rp4/5K3 r',
        side: 'r',
        from: 8,
        to: 5,
        notation: 'X1-4',
        note: 'Bước 3/3: Chém Sĩ X1-4 chiếu bí (Thiết Môn kết hợp Ngọa Tào khóa đường Tướng)!',
      },
    ],
  },
  {
    id: 'thiet-mon-thuyen',
    title: 'Thiết Môn Thuyên',
    category: 'Trung Cuộc Sát Chiêu',
    difficulty: 2,
    description:
      'Đòn Thiết Môn Thuyên kinh điển: Tốt đầu kết hợp Pháo tâm khóa chặt trung lộ để Xe cánh trái đánh thẳng vào sườn cung.',
    fen: '3aka3/2R6/4c4/4P4/9/9/4C4/9/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3aka3/2R6/4c4/4P4/9/9/4C4/9/2r1p4/5K3 r',
        side: 'r',
        from: 31,
        to: 22,
        notation: 'B5.1',
        note: 'Bước 1/3: Tiến Tốt B5.1 chém Pháo trung lộ nhờ Pháo đầu giữ, mở đòn chiếu mặt.',
      },
      {
        fenKey: '3aka3/2R6/4P4/9/9/9/4C4/9/2r1p4/5K3 b',
        side: 'b',
        from: 3,
        to: 13,
        notation: 'S4.5',
        note: 'Đen buộc phải gác Sĩ S4.5 cản đòn chiếu của Pháo đầu.',
      },
      {
        fenKey: '4ka3/2R1a4/4P4/9/9/9/4C4/9/2r1p4/5K3 r',
        side: 'r',
        from: 22,
        to: 13,
        notation: 'B5.1',
        note: 'Bước 2/3: Đẩy tiếp Tốt B5.1 ăn Sĩ tâm chiếu tướng, buộc Tướng Đen phải xuất cung.',
      },
      {
        fenKey: '4ka3/2R1P4/9/9/9/9/4C4/9/2r1p4/5K3 b',
        side: 'b',
        from: 4,
        to: 3,
        notation: 'Tg5-4',
        note: 'Tướng Đen không thể ăn Tốt nên phải dạt sang Tg5-4.',
      },
      {
        fenKey: '3k1a3/2R1P4/9/9/9/9/4C4/9/2r1p4/5K3 r',
        side: 'r',
        from: 11,
        to: 12,
        notation: 'X7-6',
        note: 'Bước 3/3: Bình Xe X7-6 vỗ sườn chiếu bí, Tốt đỏ khóa đường về trung lộ!',
      },
    ],
  },
  {
    id: 'phe-xe-xuyen-tam',
    title: 'Phế Xe Xuyên Tâm',
    category: 'Trung Cuộc Sát Chiêu',
    difficulty: 3,
    description:
      'Thế Song Xe cùng Pháo Tốt trung lộ: thí một Xe phá Sĩ tâm để Xe còn lại phối hợp Pháo Tốt dứt điểm tuyệt sát.',
    fen: '3ak4/4ac3/1R2R4/4P4/9/4C4/9/9/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak4/4ac3/1R2R4/4P4/9/4C4/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 22,
        to: 13,
        notation: 'X5.1',
        note: 'Bước 1/3: Phế Xe X5.1 chém Sĩ tâm chiếu tướng, kéo Sĩ biên Đen vào giữa.',
      },
      {
        fenKey: '3ak4/4Rc3/1R7/4P4/9/4C4/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 3,
        to: 13,
        notation: 'S4.5',
        note: 'Đen buộc phải dùng Sĩ S4.5 ăn lại Xe đỏ.',
      },
      {
        fenKey: '4k4/4ac3/1R7/4P4/9/4C4/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 19,
        to: 1,
        notation: 'X8.2',
        note: 'Bước 2/3: Tấn Xe X8.2 xuống tuyến đáy chiếu tướng, buộc Xe Đen phải rút về cản.',
      },
      {
        fenKey: '1R2k4/4ac3/9/4P4/9/4C4/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 74,
        to: 2,
        notation: 'X3/8',
        note: 'Đen chỉ còn cách kéo Xe X3/8 từ đáy nhà đỏ về che chắn.',
      },
      {
        fenKey: '1Rr1k4/4ac3/9/4P4/9/4C4/9/9/4p4/5K3 r',
        side: 'r',
        from: 1,
        to: 2,
        notation: 'X8-7',
        note: 'Bước 3/3: Chém Xe X8-7 chiếu bí! Pháo Tốt trung lộ phong tỏa hoàn toàn lộ 5.',
      },
    ],
  },

  // =========================================================================
  // 2. TÀN CUỘC KINH ĐIỂN
  // =========================================================================
  {
    id: 'ma-hau-phao',
    title: 'Mã Hậu Pháo Kinh Điển',
    category: 'Tàn Cuộc Kinh Điển',
    difficulty: 1,
    description:
      'Đòn sát tàn cuộc mẫu mực: Mã nhảy Ngọa Tào ép Tướng xuất cung, sau đó bình Pháo lồng Sĩ tạo thành Mã Hậu Pháo sát cục.',
    fen: '3ak1b2/4a4/4c4/3N5/9/4C4/9/9/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak1b2/4a4/4c4/3N5/9/4C4/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 30,
        to: 23,
        notation: 'M6.4',
        note: 'Bước 1/2: Nhảy Mã M6.4 chiếu tướng, đồng thời khóa chặt chân Tướng trên tầng thượng.',
      },
      {
        fenKey: '3ak1b2/4a4/4cN3/9/9/4C4/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 4,
        to: 5,
        notation: 'Tg5-6',
        note: 'Đen chỉ còn nước né Tướng sang lộ 6 (Tg5-6).',
      },
      {
        fenKey: '3a1kb2/4a4/4cN3/9/9/4C4/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 49,
        to: 50,
        notation: 'P5-4',
        note: 'Bước 2/2: Bình Pháo P5-4 mượn ngòi Mã chiếu bí (thế Mã Hậu Pháo)!',
      },
    ],
  },
  {
    id: 'song-ma-am-tuyen',
    title: 'Song Mã Ẩm Tuyền',
    category: 'Tàn Cuộc Kinh Điển',
    difficulty: 2,
    description:
      'Thế tàn cuộc Xe Song Mã: kéo Xe xuống đáy phá vỡ vị trí Sĩ, mở đường cho Song Mã liên hoàn chiếu ép Tướng lên lầu rồi kết liễu.',
    fen: '3ak4/4a4/8R/3N5/5N3/9/9/9/3rp4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak4/4a4/8R/3N5/5N3/9/9/9/3rp4/5K3 r',
        side: 'r',
        from: 26,
        to: 8,
        notation: 'X1.2',
        note: 'Bước 1/3: Tấn Xe X1.2 xuống đáy chiếu tướng, ép Sĩ tâm thoái về lộ 6.',
      },
      {
        fenKey: '3ak3R/4a4/9/3N5/5N3/9/9/9/3rp4/5K3 b',
        side: 'b',
        from: 13,
        to: 5,
        notation: 'S5/6',
        note: 'Đen buộc thoái Sĩ S5/6 đỡ nước chiếu đáy.',
      },
      {
        fenKey: '3aka2R/9/9/3N5/5N3/9/9/9/3rp4/5K3 r',
        side: 'r',
        from: 30,
        to: 23,
        notation: 'M6.4',
        note: 'Bước 2/3: Nhảy Ngọa Tào Mã M6.4 chiếu tướng, buộc Tướng Đen phải leo lên hàng 2.',
      },
      {
        fenKey: '3aka2R/9/5N3/9/5N3/9/9/9/3rp4/5K3 b',
        side: 'b',
        from: 4,
        to: 13,
        notation: 'Tg5.1',
        note: 'Tướng Đen hết đường ngang, buộc phải tiến Tg5.1 lên tầng hai.',
      },
      {
        fenKey: '3a1a2R/4k4/5N3/9/5N3/9/9/9/3rp4/5K3 r',
        side: 'r',
        from: 8,
        to: 17,
        notation: 'X1/1',
        note: 'Bước 3/3: Thoái Xe X1/1 chiếu bí! Hai Mã đã khóa sạch các cửa thoát của Tướng Đen.',
      },
    ],
  },
  {
    id: 'song-binh-ap-cung',
    title: 'Song Binh Áp Cung',
    category: 'Tàn Cuộc Kinh Điển',
    difficulty: 3,
    description:
      'Hai Tốt áp sát cửu cung phối hợp Xe Pháo: đánh Xe xuống đáy phá thế Sĩ rồi dùng Tốt đầu ăn Tượng mở đường sát.',
    fen: '3ak4/4a4/4b1P2/4P4/7R1/9/4C4/9/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak4/4a4/4b1P2/4P4/7R1/9/4C4/9/2r1p4/5K3 r',
        side: 'r',
        from: 43,
        to: 7,
        notation: 'X2.4',
        note: 'Bước 1/3: Phóng Xe X2.4 xuống tuyến đáy chiếu tướng, ép Sĩ tâm thoái về.',
      },
      {
        fenKey: '3ak2R1/4a4/4b1P2/4P4/9/9/4C4/9/2r1p4/5K3 b',
        side: 'b',
        from: 13,
        to: 5,
        notation: 'S5/6',
        note: 'Đen phải thoái Sĩ S5/6 che đáy.',
      },
      {
        fenKey: '3aka1R1/9/4b1P2/4P4/9/9/4C4/9/2r1p4/5K3 r',
        side: 'r',
        from: 31,
        to: 22,
        notation: 'B5.1',
        note: 'Bước 2/3: Tiến Tốt B5.1 ăn Tượng chiếu mặt nhờ Pháo đầu làm giá đỡ.',
      },
      {
        fenKey: '3aka1R1/9/4P1P2/9/9/9/4C4/9/2r1p4/5K3 b',
        side: 'b',
        from: 3,
        to: 13,
        notation: 'S4.5',
        note: 'Đen buộc lên Sĩ S4.5 che mặt Pháo đầu.',
      },
      {
        fenKey: '4ka1R1/4a4/4P1P2/9/9/9/4C4/9/2r1p4/5K3 r',
        side: 'r',
        from: 7,
        to: 5,
        notation: 'X2-4',
        note: 'Bước 3/3: Chém Sĩ X2-4 chiếu bí! Tốt đỏ giữ chặt đường Tướng sang lộ 4.',
      },
    ],
  },

  // =========================================================================
  // 3. CỜ THẾ GIANG HỒ
  // =========================================================================
  {
    id: 'bach-ma-hien-de',
    title: 'Bạch Mã Hiến Đề',
    category: 'Cờ Thế Giang Hồ',
    difficulty: 3,
    description:
      'Danh cục giang hồ "Bạch Mã Hiến Đề": phế Xe chém Sĩ tâm buộc Tướng Đen xuất lầu, rồi kéo Mã hồi cung mở lưỡng chiếu cho Pháo Xe sát cục.',
    fen: '3rka3/4a4/4R3R/6N2/9/9/9/4C4/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3rka3/4a4/4R3R/6N2/9/9/9/4C4/2r1p4/5K3 r',
        side: 'r',
        from: 22,
        to: 13,
        notation: 'X5.1',
        note: 'Bước 1/3: Phế Xe X5.1 chém thẳng Sĩ tâm chiếu tướng, buộc Tướng Đen phải ăn xuống.',
      },
      {
        fenKey: '3rka3/4R4/8R/6N2/9/9/9/4C4/2r1p4/5K3 b',
        side: 'b',
        from: 4,
        to: 13,
        notation: 'Tg5.1',
        note: 'Tướng Đen buộc phải ăn Xe đỏ (Tg5.1).',
      },
      {
        fenKey: '3r1a3/4k4/8R/6N2/9/9/9/4C4/2r1p4/5K3 r',
        side: 'r',
        from: 33,
        to: 40,
        notation: 'M3/5',
        note: 'Bước 2/3: Thoái Mã M3/5 làm ngòi cho Pháo đầu chiếu tướng, ép Tướng Đen chạy sang biên.',
      },
      {
        fenKey: '3r1a3/4k4/8R/9/4N4/9/9/4C4/2r1p4/5K3 b',
        side: 'b',
        from: 13,
        to: 12,
        notation: 'Tg5-4',
        note: 'Do Xe đỏ canh lộ 6 và Mã chặn đầu, Tướng Đen chỉ còn nước né sang Tg5-4.',
      },
      {
        fenKey: '3r1a3/3k5/8R/9/4N4/9/9/4C4/2r1p4/5K3 r',
        side: 'r',
        from: 26,
        to: 21,
        notation: 'X1-6',
        note: 'Bước 3/3: Bình Xe X1-6 chiếu bí! Mã đỏ canh chặt lộ 4 và lộ 6 không cho Tướng xuống.',
      },
    ],
  },
  {
    id: 'phao-ma-pha-tuong',
    title: 'Pháo Mã Phá Tượng',
    category: 'Cờ Thế Giang Hồ',
    difficulty: 3,
    description:
      'Thế giang hồ khéo léo: lợi dụng Tượng tâm và Mã Pháo liên hoàn, đánh Xe phá tuyến đáy rồi tung đòn xiên sườn tuyệt sát.',
    fen: '3ak4/4a4/4b2R1/3N2C2/9/9/9/9/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak4/4a4/4b2R1/3N2C2/9/9/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 25,
        to: 7,
        notation: 'X2.2',
        note: 'Bước 1/3: Tấn Xe X2.2 xuống đáy chiếu tướng, ép Tượng hoặc Sĩ Đen phải về che.',
      },
      {
        fenKey: '3ak2R1/4a4/4b4/3N2C2/9/9/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 22,
        to: 6,
        notation: 'T5/7',
        note: 'Đen thoái Tượng T5/7 chắn mặt Xe đáy (nếu thoái Sĩ S5/6 sẽ thua nhanh hơn).',
      },
      {
        fenKey: '3ak1bR1/4a4/9/3N2C2/9/9/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 7,
        to: 6,
        notation: 'X2-3',
        note: 'Bước 2/3: Chém thẳng Tượng X2-3 nhờ Pháo giữ chân, tiếp tục chiếu tướng.',
      },
      {
        fenKey: '3ak1R2/4a4/9/3N2C2/9/9/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 13,
        to: 5,
        notation: 'S5/6',
        note: 'Đen buộc thoái Sĩ S5/6 để ngăn Xe đỏ đâm thẳng vào Tướng.',
      },
      {
        fenKey: '3akaR2/9/9/3N2C2/9/9/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 6,
        to: 5,
        notation: 'X3-4',
        note: 'Bước 3/3: Chém Sĩ X3-4 chiếu bí! Pháo lộ 3 và Mã lộ 6 khóa hết mọi cửa thoát.',
      },
    ],
  },
  {
    id: 'hoa-thieu-lien-doanh',
    title: 'Hỏa Thiêu Liên Doanh',
    category: 'Cờ Thế Giang Hồ',
    difficulty: 4,
    description:
      'Đại cục giang hồ 4 nước sát liên hoàn: bình Pháo đầu khóa cung, phi Mã ngòi ép Sĩ rối loạn, rồi phóng Xe đáy tiêu diệt toàn bộ phòng tuyến.',
    fen: '3ak4/4a4/1R3P3/3C2N2/9/9/9/9/2r1p4/5K3 w - - 0 1',
    solutionSteps: [
      {
        fenKey: '3ak4/4a4/1R3P3/3C2N2/9/9/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 30,
        to: 31,
        notation: 'P6-5',
        note: 'Bước 1/4: Bình Pháo đầu P6-5 mượn Tốt lụt làm ngòi chiếu tướng ngay lập tức.',
      },
      {
        fenKey: '3ak4/4a4/1R3P3/4C1N2/9/9/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 13,
        to: 5,
        notation: 'S5/6',
        note: 'Đen thoái Sĩ S5/6 che đỡ tuyến đáy trước sự uy hiếp của Xe đỏ.',
      },
      {
        fenKey: '3aka3/9/1R3P3/4C1N2/9/9/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 33,
        to: 22,
        notation: 'M3.5',
        note: 'Bước 2/4: Nhảy Mã M3.5 vào trung tâm tạo đòn Lưỡng Chiếu (Mã + Pháo đầu)!',
      },
      {
        fenKey: '3aka3/9/1R2NP3/4C4/9/9/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 3,
        to: 13,
        notation: 'S4.5',
        note: 'Đen buộc lên Sĩ S4.5 chặn mặt Pháo đầu và cắt đường Mã.',
      },
      {
        fenKey: '4ka3/4a4/1R2NP3/4C4/9/9/9/9/2r1p4/5K3 r',
        side: 'r',
        from: 19,
        to: 1,
        notation: 'X8.2',
        note: 'Bước 3/4: Tấn Xe X8.2 xuống đáy chiếu tướng, ép Xe Đen phải rút về cứu giá.',
      },
      {
        fenKey: '1R2ka3/4a4/4NP3/4C4/9/9/9/9/2r1p4/5K3 b',
        side: 'b',
        from: 74,
        to: 2,
        notation: 'X3/8',
        note: 'Đen buộc thoái Xe X3/8 về hàng đáy che chắn.',
      },
      {
        fenKey: '1Rr1ka3/4a4/4NP3/4C4/9/9/9/9/4p4/5K3 r',
        side: 'r',
        from: 1,
        to: 2,
        notation: 'X8-7',
        note: 'Bước 4/4: Chém Xe X8-7 chiếu bí! Mã Tốt khóa trọn trung lộ và lộ 4.',
      },
    ],
  },
];
