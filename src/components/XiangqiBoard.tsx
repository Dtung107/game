import React, { useEffect, useRef, useState } from 'react';
import { colOf, rowOf } from '../xiangqi/engine';
import { Move, PIECE_CHAR_MAP } from '../xiangqi/types';

interface XiangqiBoardProps {
  board: Int8Array;
  selectedIdx: number | null;
  legalTargets: Move[];
  lastMove: { from: number; to: number } | null;
  checkedKingIdx: number | null;
  hintMove?: { from: number; to: number } | null;
  flipped?: boolean;
  rotateBlackPieces?: boolean;
  disabled?: boolean;
  onSquareTap: (idx: number) => void;
}

interface BoardMetrics {
  width: number;
  height: number;
  dpr: number;
  padX: number;
  padY: number;
  cell: number;
  pieceRadius: number;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export const XiangqiBoard: React.FC<XiangqiBoardProps> = ({
  board,
  selectedIdx,
  legalTargets,
  lastMove,
  checkedKingIdx,
  hintMove,
  flipped = false,
  rotateBlackPieces = false,
  disabled = false,
  onSquareTap,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<BoardMetrics>({
    width: 360,
    height: 400,
    dpr: 2,
    padX: 24,
    padY: 24,
    cell: 36,
    pieceRadius: 16,
  });

  const [size, setSize] = useState<{ w: number; h: number }>({ w: 360, h: 400 });

  // Animation state for smooth piece sliding (~150ms)
  const animRef = useRef<{
    from: number;
    to: number;
    piece: number;
    startTime: number;
    duration: number;
  } | null>(null);
  const prevLastMoveRef = useRef<{ from: number; to: number } | null>(null);

  // Compute responsive edge-to-edge 9:10 board size inside available container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // Target board aspect ratio: 9 columns (8 intervals + 1.75 frame/padding) x 10 rows (9 intervals + 1.75 frame/padding)
      const aspect = 9.75 / 10.75;
      let w = rect.width;
      let h = w / aspect;

      if (h > rect.height) {
        h = rect.height;
        w = h * aspect;
      }

      setSize({ w: Math.floor(w), h: Math.floor(h) });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Trigger slide animation whenever lastMove advances
  useEffect(() => {
    if (
      lastMove &&
      (!prevLastMoveRef.current ||
        prevLastMoveRef.current.from !== lastMove.from ||
        prevLastMoveRef.current.to !== lastMove.to)
    ) {
      const movedPiece = board[lastMove.to];
      if (movedPiece !== 0) {
        animRef.current = {
          from: lastMove.from,
          to: lastMove.to,
          piece: movedPiece,
          startTime: performance.now(),
          duration: 145,
        };
      }
    }
    prevLastMoveRef.current = lastMove;
  }, [lastMove, board]);

  // Build cached static wood board background whenever dimensions or flip change
  useEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const width = Math.max(240, size.w);
    const height = Math.max(266, size.h);
    const cell = Math.min(width / 9.75, height / 10.75);
    const padX = (width - cell * 8) / 2;
    const padY = (height - cell * 9) / 2;
    const pieceRadius = cell * 0.445;

    metricsRef.current = {
      width,
      height,
      dpr,
      padX,
      padY,
      cell,
      pieceRadius,
    };

    const bg = document.createElement('canvas');
    bg.width = Math.round(width * dpr);
    bg.height = Math.round(height * dpr);
    const ctx = bg.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);

    // 1. Thick monolithic Deep Forest Pine outer frame (#13352E -> #061412, rim #276256)
    const outerRadius = Math.max(10, cell * 0.26);
    const frameThickness = Math.max(8, cell * 0.25);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, outerRadius);
    ctx.clip();

    const frameGrad = ctx.createLinearGradient(0, 0, width, height);
    frameGrad.addColorStop(0, '#13352E');
    frameGrad.addColorStop(0.55, '#0D2420');
    frameGrad.addColorStop(1, '#061412');
    ctx.fillStyle = frameGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle dark pine grain sheen across the frame
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.045)';
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y + Math.sin(y * 0.07) * 2);
      ctx.stroke();
    }

    // Outer frame bevel stroke
    const rimLineW = Math.max(1.8, cell * 0.048);
    ctx.strokeStyle = '#24584D';
    ctx.lineWidth = rimLineW;
    ctx.beginPath();
    ctx.roundRect(
      rimLineW * 0.5,
      rimLineW * 0.5,
      width - rimLineW,
      height - rimLineW,
      Math.max(8, outerRadius - rimLineW * 0.5)
    );
    ctx.stroke();

    // Recessed inlaid Cream Gold line
    const goldInset = frameThickness * 0.5;
    const goldRadius = Math.max(6, outerRadius - goldInset);
    ctx.strokeStyle = 'rgba(4, 15, 13, 0.72)';
    ctx.lineWidth = Math.max(2, cell * 0.052);
    ctx.beginPath();
    ctx.roundRect(
      goldInset,
      goldInset + 0.6,
      width - goldInset * 2,
      height - goldInset * 2,
      goldRadius
    );
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 230, 138, 0.72)';
    ctx.lineWidth = Math.max(1, cell * 0.026);
    ctx.beginPath();
    ctx.roundRect(
      goldInset,
      goldInset,
      width - goldInset * 2,
      height - goldInset * 2,
      goldRadius
    );
    ctx.stroke();

    // 2. Inner recessed warm bamboo/sandalwood playing surface for peak piece legibility
    const innerX = frameThickness;
    const innerY = frameThickness;
    const innerW = width - frameThickness * 2;
    const innerH = height - frameThickness * 2;
    const innerRadius = Math.max(4, cell * 0.11);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(innerX, innerY, innerW, innerH, innerRadius);
    ctx.clip();

    const woodGrad = ctx.createLinearGradient(innerX, innerY, width, height);
    woodGrad.addColorStop(0, '#E4CA99');
    woodGrad.addColorStop(0.5, '#D8BA84');
    woodGrad.addColorStop(1, '#CAA569');
    ctx.fillStyle = woodGrad;
    ctx.fillRect(innerX, innerY, innerW, innerH);

    // Subtle horizontal grain lines on playing board
    ctx.strokeStyle = 'rgba(65, 48, 22, 0.045)';
    ctx.lineWidth = 1;
    for (let y = innerY; y < innerY + innerH; y += 3.5) {
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      const wave = Math.sin(y * 0.08) * 3;
      ctx.bezierCurveTo(
        innerX + innerW * 0.33,
        y + wave,
        innerX + innerW * 0.66,
        y - wave,
        innerX + innerW,
        y + Math.cos(y * 0.05) * 2
      );
      ctx.stroke();
    }

    // Warm inner vignette & recessed inner-frame shadow
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      innerW * 0.25,
      width / 2,
      height / 2,
      innerW * 0.78
    );
    vig.addColorStop(0, 'rgba(255, 250, 232, 0.09)');
    vig.addColorStop(1, 'rgba(6, 20, 18, 0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(innerX, innerY, innerW, innerH);

    // Recessed step shadow from the thick forest-wood frame onto the board face
    ctx.strokeStyle = 'rgba(6, 20, 18, 0.52)';
    ctx.lineWidth = Math.max(2.5, cell * 0.065);
    ctx.beginPath();
    ctx.roundRect(innerX, innerY, innerW, innerH, innerRadius);
    ctx.stroke();
    ctx.restore();

    // Inner lip highlight separating frame and board face
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.32)';
    ctx.lineWidth = Math.max(1, cell * 0.025);
    ctx.beginPath();
    ctx.roundRect(innerX, innerY, innerW, innerH, innerRadius);
    ctx.stroke();
    ctx.restore();

    const gridColor = '#2E2318';
    ctx.strokeStyle = gridColor;
    ctx.lineCap = 'square';

    const xAt = (c: number) => padX + c * cell;
    const yAt = (r: number) => padY + r * cell;

    // 2. Double outer board border around grid
    const borderOffset = Math.max(4, cell * 0.12);
    ctx.lineWidth = Math.max(2, cell * 0.055);
    ctx.strokeRect(
      padX - borderOffset,
      padY - borderOffset,
      cell * 8 + borderOffset * 2,
      cell * 9 + borderOffset * 2
    );

    ctx.lineWidth = Math.max(1.1, cell * 0.03);
    ctx.strokeRect(padX, padY, cell * 8, cell * 9);

    // 3. Horizontal rank lines (1..8)
    for (let r = 1; r < 9; r++) {
      ctx.beginPath();
      ctx.moveTo(xAt(0), yAt(r));
      ctx.lineTo(xAt(8), yAt(r));
      ctx.stroke();
    }

    // 4. Vertical file lines (split at River between r=4 and r=5, except outer edges c=0 and c=8)
    for (let c = 1; c < 8; c++) {
      ctx.beginPath();
      ctx.moveTo(xAt(c), yAt(0));
      ctx.lineTo(xAt(c), yAt(4));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(xAt(c), yAt(5));
      ctx.lineTo(xAt(c), yAt(9));
      ctx.stroke();
    }

    // 5. Palace X diagonals (Cửu Cung: rows 0..2 and 7..9, cols 3..5)
    const drawCross = (rTop: number) => {
      ctx.beginPath();
      ctx.moveTo(xAt(3), yAt(rTop));
      ctx.lineTo(xAt(5), yAt(rTop + 2));
      ctx.moveTo(xAt(5), yAt(rTop));
      ctx.lineTo(xAt(3), yAt(rTop + 2));
      ctx.stroke();
    };
    drawCross(0);
    drawCross(7);

    // 6. Traditional L-shaped corner markers (Hoa thị) for Cannons & Soldiers
    const drawCornerMark = (r: number, c: number) => {
      const cx = xAt(c);
      const cy = yAt(r);
      const gap = cell * 0.095;
      const len = cell * 0.17;
      const drawLeft = c > 0;
      const drawRight = c < 8;

      const corners: Array<[number, number]> = [];
      if (drawLeft) {
        corners.push([-1, -1], [-1, 1]);
      }
      if (drawRight) {
        corners.push([1, -1], [1, 1]);
      }

      ctx.beginPath();
      for (const [sx, sy] of corners) {
        const ox = cx + sx * gap;
        const oy = cy + sy * gap;
        ctx.moveTo(ox + sx * len, oy);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox, oy + sy * len);
      }
      ctx.stroke();
    };

    const markerCoords: Array<[number, number]> = [
      [2, 1],
      [2, 7],
      [7, 1],
      [7, 7],
      [3, 0],
      [3, 2],
      [3, 4],
      [3, 6],
      [3, 8],
      [6, 0],
      [6, 2],
      [6, 4],
      [6, 6],
      [6, 8],
    ];
    for (const [r, c] of markerCoords) {
      drawCornerMark(r, c);
    }

    // 7. River Calligraphy: 楚河 · 漢界 (Sở Hà · Hán Giới)
    const riverY = yAt(4.5);
    ctx.save();
    ctx.fillStyle = 'rgba(58, 30, 14, 0.82)';
    const riverFontSize = Math.max(14, cell * 0.48);
    ctx.font = `700 ${riverFontSize}px "Noto Serif SC", "Songti SC", "SimSun", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const leftText = flipped ? '漢 界' : '楚 河';
    const rightText = flipped ? '楚 河' : '漢 界';

    ctx.fillText(leftText, xAt(2), riverY + 1);
    ctx.fillText(rightText, xAt(6), riverY + 1);
    ctx.restore();

    bgCanvasRef.current = bg;
  }, [size, flipped]);

  // Render dynamic pieces, selection halos, legal move indicators, and animations
  useEffect(() => {
    let rafId = 0;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      const bg = bgCanvasRef.current;
      if (!canvas || !bg) return;

      const { width, height, dpr, padX, padY, cell, pieceRadius } =
        metricsRef.current;

      if (
        canvas.width !== Math.round(width * dpr) ||
        canvas.height !== Math.round(height * dpr)
      ) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Blit cached wood board
      ctx.drawImage(bg, 0, 0, width, height);

      const toScreen = (idx: number): [number, number] => {
        const r = rowOf(idx);
        const c = colOf(idx);
        const sr = flipped ? 9 - r : r;
        const sc = flipped ? 8 - c : c;
        return [padX + sc * cell, padY + sr * cell];
      };

      // 1. Last move square brackets
      if (lastMove) {
        const drawBrackets = (idx: number, color: string) => {
          const [cx, cy] = toScreen(idx);
          const half = cell * 0.45;
          const arm = cell * 0.16;
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.8, cell * 0.05);
          ctx.beginPath();
          // Top-left
          ctx.moveTo(cx - half, cy - half + arm);
          ctx.lineTo(cx - half, cy - half);
          ctx.lineTo(cx - half + arm, cy - half);
          // Top-right
          ctx.moveTo(cx + half - arm, cy - half);
          ctx.lineTo(cx + half, cy - half);
          ctx.lineTo(cx + half, cy - half + arm);
          // Bottom-left
          ctx.moveTo(cx - half, cy + half - arm);
          ctx.lineTo(cx - half, cy + half);
          ctx.lineTo(cx - half + arm, cy + half);
          // Bottom-right
          ctx.moveTo(cx + half - arm, cy + half);
          ctx.lineTo(cx + half, cy + half);
          ctx.lineTo(cx + half, cy + half - arm);
          ctx.stroke();
        };
        drawBrackets(lastMove.from, 'rgba(5, 150, 105, 0.65)');
        drawBrackets(lastMove.to, 'rgba(253, 230, 138, 0.95)');
      }

      // 2. Checked King danger aura (Coral Rose #FB7185)
      if (checkedKingIdx !== null && checkedKingIdx >= 0) {
        const [kx, ky] = toScreen(checkedKingIdx);
        const aura = ctx.createRadialGradient(
          kx,
          ky,
          pieceRadius * 0.4,
          kx,
          ky,
          pieceRadius * 1.45
        );
        aura.addColorStop(0, 'rgba(251, 113, 133, 0.82)');
        aura.addColorStop(0.65, 'rgba(225, 29, 72, 0.34)');
        aura.addColorStop(1, 'rgba(225, 29, 72, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(kx, ky, pieceRadius * 1.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Draw static pieces (skipping animated destination piece during slide)
      const activeAnim = animRef.current;
      let animProgress = 1;
      if (activeAnim) {
        animProgress = (now - activeAnim.startTime) / activeAnim.duration;
        if (animProgress >= 1) {
          animRef.current = null;
          animProgress = 1;
        }
      }

      const drawPiece = (
        piece: number,
        cx: number,
        cy: number,
        isSelected: boolean
      ) => {
        const r = isSelected ? pieceRadius * 1.07 : pieceRadius;
        const isRedPiece = piece > 0;
        const char = PIECE_CHAR_MAP[piece] ?? '';

        ctx.save();
        ctx.translate(cx, cy);

        // Selection Mint Emerald halo underneath (#34D399)
        if (isSelected) {
          ctx.shadowColor = 'rgba(52, 211, 153, 0.9)';
          ctx.shadowBlur = 13;
          ctx.beginPath();
          ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // 3D drop shadow so pieces stand out cleanly over #D8B47C wood
        ctx.save();
        ctx.shadowColor = isSelected
          ? 'rgba(15, 7, 2, 0.65)'
          : 'rgba(15, 7, 2, 0.52)';
        ctx.shadowBlur = isSelected ? 11 : 6.5;
        ctx.shadowOffsetX = isSelected ? 2.5 : 1.5;
        ctx.shadowOffsetY = isSelected ? 5 : 3.2;

        // Turned wooden rim base
        const rimGrad = ctx.createLinearGradient(-r, -r, r, r);
        rimGrad.addColorStop(0, '#FDF1D6');
        rimGrad.addColorStop(0.55, '#E4C391');
        rimGrad.addColorStop(1, '#9A632F');

        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = rimGrad;
        ctx.fill();
        ctx.restore();

        // Top ivory/pearwood flat disc face
        const faceR = r * 0.87;
        const faceGrad = ctx.createRadialGradient(
          -faceR * 0.25,
          -faceR * 0.25,
          faceR * 0.1,
          0,
          0,
          faceR
        );
        faceGrad.addColorStop(0, '#FFF8E8');
        faceGrad.addColorStop(0.75, '#F5E4C3');
        faceGrad.addColorStop(1, '#DFC08E');

        ctx.beginPath();
        ctx.arc(0, 0, faceR, 0, Math.PI * 2);
        ctx.fillStyle = faceGrad;
        ctx.fill();

        // Thin rim crease
        ctx.strokeStyle = 'rgba(110, 65, 25, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Engraved inner colored ring
        const inkColor = isRedPiece ? '#B91C1C' : '#1E1B18';
        ctx.beginPath();
        ctx.arc(0, 0, faceR * 0.86, 0, Math.PI * 2);
        ctx.strokeStyle = isRedPiece
          ? 'rgba(185, 28, 28, 0.72)'
          : 'rgba(30, 27, 24, 0.72)';
        ctx.lineWidth = Math.max(1.2, r * 0.065);
        ctx.stroke();

        // Rotate Black pieces 180° in 2-player face-to-face mode
        if (!isRedPiece && rotateBlackPieces && !flipped) {
          ctx.rotate(Math.PI);
        }

        // Engraved Hanzi character with subtle emboss highlight
        const fontSize = Math.round(r * 1.12);
        ctx.font = `900 ${fontSize}px "Noto Serif SC", "Songti SC", "SimSun", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Light bottom highlight for carved-in-wood look
        ctx.fillStyle = 'rgba(255, 252, 240, 0.65)';
        ctx.fillText(char, 0, 1.3);

        ctx.fillStyle = inkColor;
        ctx.fillText(char, 0, 0.3);

        ctx.restore();
      };

      for (let i = 0; i < 90; i++) {
        const p = board[i];
        if (p === 0) continue;
        if (activeAnim && animProgress < 1 && i === activeAnim.to) {
          continue; // Drawn interpolated below
        }
        const [cx, cy] = toScreen(i);
        drawPiece(p, cx, cy, i === selectedIdx);
      }

      // 4. Draw sliding animated piece
      if (activeAnim && animProgress < 1) {
        const [x1, y1] = toScreen(activeAnim.from);
        const [x2, y2] = toScreen(activeAnim.to);
        const t = easeOutCubic(Math.min(1, Math.max(0, animProgress)));
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        drawPiece(activeAnim.piece, cx, cy, false);
      }

      // 5. Legal move indicators (drawn on top so captures are unmistakably clear)
      if (selectedIdx !== null && legalTargets.length > 0) {
        for (const m of legalTargets) {
          const [tx, ty] = toScreen(m.to);
          if (m.captured !== 0) {
            // Capture target ring (Coral Rose #FB7185)
            ctx.save();
            ctx.beginPath();
            ctx.arc(tx, ty, pieceRadius * 1.04, 0, Math.PI * 2);
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = Math.max(2.5, cell * 0.068);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(tx, ty, pieceRadius * 0.26, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(225, 29, 72, 0.9)';
            ctx.fill();
            ctx.restore();
          } else {
            // Empty intersection dot (Emerald #059669 / #34D399)
            ctx.save();
            ctx.beginPath();
            ctx.arc(tx, ty, Math.max(4.8, cell * 0.145), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(5, 150, 105, 0.92)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(236, 253, 245, 0.92)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 6. AI / Puzzle Hint overlay arrow (Cream Gold #FDE68A + Emerald glow)
      if (hintMove) {
        const [hx1, hy1] = toScreen(hintMove.from);
        const [hx2, hy2] = toScreen(hintMove.to);

        ctx.save();
        ctx.shadowColor = 'rgba(6, 20, 18, 0.65)';
        ctx.shadowBlur = 6;
        ctx.strokeStyle = '#059669';
        ctx.fillStyle = '#34D399';
        ctx.lineWidth = Math.max(3.2, cell * 0.09);
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(hx1, hy1);
        ctx.lineTo(hx2, hy2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Source ring
        ctx.beginPath();
        ctx.arc(hx1, hy1, pieceRadius * 1.08, 0, Math.PI * 2);
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 2.8;
        ctx.stroke();

        // Destination pulsing target
        ctx.beginPath();
        ctx.arc(hx2, hy2, pieceRadius * 0.56, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.42)';
        ctx.fill();
        ctx.strokeStyle = '#059669';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      if (animRef.current) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    board,
    size,
    selectedIdx,
    legalTargets,
    lastMove,
    checkedKingIdx,
    hintMove,
    flipped,
    rotateBlackPieces,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const { padX, padY, cell } = metricsRef.current;
    const sc = Math.round((x - padX) / cell);
    const sr = Math.round((y - padY) / cell);

    if (sc < 0 || sc > 8 || sr < 0 || sr > 9) return;

    // Generous touch tolerance around intersection
    const ix = padX + sc * cell;
    const iy = padY + sr * cell;
    const dist = Math.hypot(x - ix, y - iy);
    if (dist > cell * 0.54) return;

    const r = flipped ? 9 - sr : sr;
    const c = flipped ? 8 - sc : sc;
    onSquareTap(r * 9 + c);
  };

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex items-center justify-center overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        style={{ width: `${size.w}px`, height: `${size.h}px` }}
        className="rounded-2xl shadow-[0_22px_54px_rgba(0,0,0,0.75)] touch-manipulation cursor-pointer"
      />
    </div>
  );
};
