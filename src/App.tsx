import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Flag,
  Handshake,
  Lightbulb,
  RotateCcw,
  RotateCw,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine, triggerHaptic } from './audio/soundEngine';
import { StartGameConfig, TitleLobby } from './components/TitleLobby';
import { XiangqiBoard } from './components/XiangqiBoard';
import { P2PManager, P2PMessage, P2PStatus } from './network/p2pManager';
import type { AIWorkerRequest, AIWorkerResponse } from './workers/ai.worker';
import {
  applyMove,
  belongsTo,
  boardPositionKey,
  boardToFEN,
  findKing,
  formatVietnameseMove,
  getLegalMoves,
  getLegalMovesFrom,
  isInCheck,
  isInsufficientMaterial,
  oppositeSide,
  parseFEN,
} from './xiangqi/engine';
import {
  analyzeRepetitionForMove,
  getForbiddenPerpetualMoves,
  PERPETUAL_FOUL_LABELS,
} from './xiangqi/rules';
import { PUZZLES } from './xiangqi/puzzles';
import {
  AILevel,
  GameMode,
  GameOutcome,
  Move,
  MoveRecord,
  PIECE_CHAR_MAP,
  PuzzleDef,
  Side,
  START_FEN,
} from './xiangqi/types';

type ScreenState = 'TITLE_MENU' | 'PLAYING';

interface Snapshot {
  fen: string;
  redTimeMs: number;
  blackTimeMs: number;
  halfMoveClock: number;
}

const AI_LEVEL_LABELS: Record<AILevel, string> = {
  1: 'Máy Nghiệp dư',
  2: 'Máy Kỳ thủ',
  3: 'Máy Cao thủ',
  4: 'Máy Kiện tướng',
};

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  // Check URL ?room=XXXX for instant QR join
  const initialRoomParam = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const r = params.get('room') ?? '';
    return r.replace(/\D/g, '').slice(0, 4);
  }, []);

  const [screen, setScreen] = useState<ScreenState>('TITLE_MENU');
  const [muted, setMuted] = useState<boolean>(false);

  // Active Match Configuration
  const [mode, setMode] = useState<GameMode>('ai');
  const [aiLevel, setAiLevel] = useState<AILevel>(2);
  const [playerSide, setPlayerSide] = useState<Side>('r');
  const [timeLimitSec, setTimeLimitSec] = useState<number>(900);
  const [rotateBlackPieces, setRotateBlackPieces] = useState<boolean>(false);
  const [activePuzzle, setActivePuzzle] = useState<PuzzleDef | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);

  // Core Game State
  const [board, setBoard] = useState<Int8Array>(() => parseFEN(START_FEN).board);
  const [turn, setTurn] = useState<Side>('r');
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [capturedByRed, setCapturedByRed] = useState<number[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<number[]>([]);
  const [outcome, setOutcome] = useState<GameOutcome>('ONGOING');
  const [foulReason, setFoulReason] = useState<string>('');
  const [halfMoveClock, setHalfMoveClock] = useState<number>(0);

  // Interactive Selection & Cues
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [legalTargets, setLegalTargets] = useState<Move[]>([]);
  const [lastMove, setLastMove] = useState<{ from: number; to: number } | null>(
    null
  );
  const [checkedKingIdx, setCheckedKingIdx] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ from: number; to: number } | null>(
    null
  );
  const [hintNote, setHintNote] = useState<string>('');
  const [warnedFoulMove, setWarnedFoulMove] = useState<{
    ply: number;
    from: number;
    to: number;
    foulLabel: string;
    notation: string;
  } | null>(null);
  const [isAIThinking, setIsAIThinking] = useState<boolean>(false);
  const [isHintLoading, setIsHintLoading] = useState<boolean>(false);
  const [showHistorySheet, setShowHistorySheet] = useState<boolean>(false);

  // Clocks
  const [redTimeMs, setRedTimeMs] = useState<number>(900_000);
  const [blackTimeMs, setBlackTimeMs] = useState<number>(900_000);

  // P2P State
  const [p2pStatus, setP2pStatus] = useState<P2PStatus>('IDLE');
  const [p2pDetail, setP2pDetail] = useState<string>('');
  const [p2pRoomCode, setP2pRoomCode] = useState<string>('');
  const [p2pQrUrl, setP2pQrUrl] = useState<string>('');
  const [p2pHostSide, setP2pHostSide] = useState<Side>('r');
  const [p2pTimeSec, setP2pTimeSec] = useState<number>(900);
  const [incomingDrawOffer, setIncomingDrawOffer] = useState<boolean>(false);
  const [drawOfferSent, setDrawOfferSent] = useState<boolean>(false);
  const [incomingRematch, setIncomingRematch] = useState<boolean>(false);

  // Refs for async Worker & P2P handlers
  const workerRef = useRef<Worker | null>(null);
  const aiReqIdRef = useRef<number>(0);
  const hintReqIdRef = useRef<number>(0);
  const p2pRef = useRef<P2PManager | null>(null);
  const posCountsRef = useRef<Map<string, number>>(new Map());
  const stateRef = useRef({
    board,
    turn,
    history,
    snapshots,
    outcome,
    mode,
    aiLevel,
    playerSide,
    timeLimitSec,
    redTimeMs,
    blackTimeMs,
    p2pHostSide,
    p2pTimeSec,
    activePuzzle,
    halfMoveClock,
    warnedFoulMove,
  });

  stateRef.current = {
    board,
    turn,
    history,
    snapshots,
    outcome,
    mode,
    aiLevel,
    playerSide,
    timeLimitSec,
    redTimeMs,
    blackTimeMs,
    p2pHostSide,
    p2pTimeSec,
    activePuzzle,
    halfMoveClock,
    warnedFoulMove,
  };

  // Initialize Web Worker
  useEffect(() => {
    const worker = new Worker(
      new URL('./workers/ai.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const toggleMute = () => {
    soundEngine.unlock();
    const next = !muted;
    soundEngine.muted = next;
    setMuted(next);
  };

  const startMatch = useCallback((cfg: StartGameConfig) => {
    soundEngine.unlock();
    aiReqIdRef.current++;
    hintReqIdRef.current++;

    const initialFen = cfg.puzzle ? cfg.puzzle.fen : START_FEN;
    const parsed = parseFEN(initialFen);
    const ms = cfg.timeLimitSec * 1000;

    posCountsRef.current = new Map([[boardPositionKey(parsed.board, parsed.turn), 1]]);

    setMode(cfg.mode);
    setAiLevel(cfg.aiLevel);
    setPlayerSide(cfg.playerSide);
    setTimeLimitSec(cfg.timeLimitSec);
    setRotateBlackPieces(cfg.rotateBlackPieces);
    setActivePuzzle(cfg.puzzle ?? null);
    setFlipped(cfg.mode !== 'local' && cfg.playerSide === 'b');

    setBoard(parsed.board);
    setTurn(parsed.turn);
    setHistory([]);
    setSnapshots([
      { fen: initialFen, redTimeMs: ms, blackTimeMs: ms, halfMoveClock: 0 },
    ]);
    setCapturedByRed([]);
    setCapturedByBlack([]);
    setOutcome('ONGOING');
    setFoulReason('');
    setHalfMoveClock(0);
    setWarnedFoulMove(null);
    setSelectedIdx(null);
    setLegalTargets([]);
    setLastMove(null);
    setCheckedKingIdx(
      isInCheck(parsed.board, parsed.turn)
        ? findKing(parsed.board, parsed.turn)
        : null
    );
    setHintMove(null);
    setHintNote('');
    setIsAIThinking(false);
    setIsHintLoading(false);
    setShowHistorySheet(false);
    setRedTimeMs(ms);
    setBlackTimeMs(ms);
    setIncomingDrawOffer(false);
    setDrawOfferSent(false);
    setIncomingRematch(false);
    setScreen('PLAYING');
  }, []);

  // Core move execution with full Xiangqi rule verification
  const commitMove = useCallback(
    (
      move: Move,
      options?: {
        fromRemote?: boolean;
        fromAI?: boolean;
        remoteRedMs?: number;
        remoteBlackMs?: number;
      }
    ) => {
      const cur = stateRef.current;
      if (cur.outcome !== 'ONGOING') return false;

      const movingPiece = cur.board[move.from];
      if (!belongsTo(movingPiece, cur.turn)) return false;

      const notation = formatVietnameseMove(cur.board, move, cur.turn);
      const snapshotFens = cur.snapshots.map((s) => s.fen);
      const repAnalysis = analyzeRepetitionForMove(
        cur.history,
        snapshotFens,
        cur.board,
        move,
        cur.turn
      );

      // Rule 3: Perpetual Check / Threat / Chase prohibition on 3rd repetition
      if (
        !options?.fromRemote &&
        !options?.fromAI &&
        repAnalysis.status === 'FORBIDDEN_PERPETUAL' &&
        repAnalysis.foulType
      ) {
        const foulLabel = PERPETUAL_FOUL_LABELS[repAnalysis.foulType];
        const alreadyWarned =
          cur.warnedFoulMove &&
          cur.warnedFoulMove.ply === cur.history.length &&
          cur.warnedFoulMove.from === move.from &&
          cur.warnedFoulMove.to === move.to;

        if (!alreadyWarned) {
          setWarnedFoulMove({
            ply: cur.history.length,
            from: move.from,
            to: move.to,
            foulLabel,
            notation,
          });
          setSelectedIdx(null);
          setLegalTargets([]);
          triggerHaptic(40);
          return false;
        }

        // Player ignored warning and repeated the exact forbidden move -> LOSS
        const reason = `${cur.turn === 'r' ? 'Đỏ' : 'Đen'} vi phạm luật cấm "${foulLabel}" lần thứ 3 (${notation})`;
        const foulOutcome: GameOutcome =
          cur.turn === 'r'
            ? 'BLACK_WIN_PERPETUAL_FOUL'
            : 'RED_WIN_PERPETUAL_FOUL';
        setWarnedFoulMove(null);
        setSelectedIdx(null);
        setLegalTargets([]);
        setFoulReason(reason);
        setOutcome(foulOutcome);
        soundEngine.playGameEnd(false);
        if (cur.mode === 'p2p') {
          p2pRef.current?.send({ type: 'FOUL_LOSS', reason });
        }
        return false;
      }

      setWarnedFoulMove(null);

      const nextBoard = applyMove(cur.board, move);
      const nextTurn = oppositeSide(cur.turn);
      const opponentChecked = isInCheck(nextBoard, nextTurn);
      const fenAfter = boardToFEN(nextBoard, nextTurn);
      const nextHalfMoveClock =
        move.captured !== 0 ? 0 : cur.halfMoveClock + 1;

      // Update repetition count
      const posKey = boardPositionKey(nextBoard, nextTurn);
      const count = (posCountsRef.current.get(posKey) ?? 0) + 1;
      posCountsRef.current.set(posKey, count);

      // Track captured piece
      if (move.captured !== 0) {
        if (cur.turn === 'r') {
          setCapturedByRed((prev) => [...prev, move.captured]);
        } else {
          setCapturedByBlack((prev) => [...prev, move.captured]);
        }
      }

      const nextRedMs =
        options?.remoteRedMs !== undefined ? options.remoteRedMs : cur.redTimeMs;
      const nextBlackMs =
        options?.remoteBlackMs !== undefined
          ? options.remoteBlackMs
          : cur.blackTimeMs;

      if (options?.remoteRedMs !== undefined) setRedTimeMs(nextRedMs);
      if (options?.remoteBlackMs !== undefined) setBlackTimeMs(nextBlackMs);

      const record: MoveRecord = {
        from: move.from,
        to: move.to,
        piece: movingPiece,
        captured: move.captured,
        notation,
        isCheck: opponentChecked,
        fenAfter,
      };

      setBoard(nextBoard);
      setTurn(nextTurn);
      setHistory((prev) => [...prev, record]);
      setSnapshots((prev) => [
        ...prev,
        {
          fen: fenAfter,
          redTimeMs: nextRedMs,
          blackTimeMs: nextBlackMs,
          halfMoveClock: nextHalfMoveClock,
        },
      ]);
      setHalfMoveClock(nextHalfMoveClock);
      setLastMove({ from: move.from, to: move.to });
      setSelectedIdx(null);
      setLegalTargets([]);
      setHintMove(null);
      setHintNote('');
      setCheckedKingIdx(opponentChecked ? findKing(nextBoard, nextTurn) : null);

      // Sound & haptic feedback
      if (opponentChecked) {
        soundEngine.playCheck();
        triggerHaptic(28);
      } else {
        soundEngine.playMove(move.captured !== 0);
        triggerHaptic(move.captured !== 0 ? 18 : 10);
      }

      // Check game-ending conditions:
      // 1. No legal moves (Checkmate OR Stalemate => immediate LOSS in Xiangqi)
      // 2. Forced perpetual foul (e.g. AI forced into 3rd foul)
      // 3. Insufficient material draw
      // 4. 50-move (100-ply) no-capture draw
      // 5. Mutual idle / equivalent 3-fold repetition draw
      const oppLegal = getLegalMoves(nextBoard, nextTurn);
      let nextOutcome: GameOutcome = 'ONGOING';
      if (oppLegal.length === 0) {
        if (opponentChecked) {
          nextOutcome =
            cur.turn === 'r' ? 'RED_WIN_CHECKMATE' : 'BLACK_WIN_CHECKMATE';
        } else {
          nextOutcome =
            cur.turn === 'r' ? 'RED_WIN_STALEMATE' : 'BLACK_WIN_STALEMATE';
        }
      } else if (
        repAnalysis.status === 'FORBIDDEN_PERPETUAL' &&
        repAnalysis.foulType
      ) {
        setFoulReason(
          `${cur.turn === 'r' ? 'Đỏ' : 'Đen'} vi phạm luật cấm "${PERPETUAL_FOUL_LABELS[repAnalysis.foulType]}" lần thứ 3`
        );
        nextOutcome =
          cur.turn === 'r'
            ? 'BLACK_WIN_PERPETUAL_FOUL'
            : 'RED_WIN_PERPETUAL_FOUL';
      } else if (isInsufficientMaterial(nextBoard)) {
        nextOutcome = 'DRAW_INSUFFICIENT';
      } else if (nextHalfMoveClock >= 100) {
        nextOutcome = 'DRAW_FIFTY_MOVE';
      } else if (repAnalysis.status === 'DRAW_REPETITION') {
        nextOutcome = 'DRAW_REPETITION';
      }

      if (nextOutcome !== 'ONGOING') {
        setOutcome(nextOutcome);
        const humanWon =
          (cur.mode === 'ai' || cur.mode === 'p2p' || cur.mode === 'puzzle') &&
          ((cur.playerSide === 'r' &&
            (nextOutcome === 'RED_WIN_CHECKMATE' ||
              nextOutcome === 'RED_WIN_STALEMATE' ||
              nextOutcome === 'RED_WIN_PERPETUAL_FOUL')) ||
            (cur.playerSide === 'b' &&
              (nextOutcome === 'BLACK_WIN_CHECKMATE' ||
                nextOutcome === 'BLACK_WIN_STALEMATE' ||
                nextOutcome === 'BLACK_WIN_PERPETUAL_FOUL')));
        setTimeout(() => soundEngine.playGameEnd(humanWon || cur.mode === 'local'), 180);
      }

      // Broadcast move over WebRTC P2P if local move
      if (cur.mode === 'p2p' && !options?.fromRemote) {
        p2pRef.current?.send({
          type: 'MOVE',
          from: move.from,
          to: move.to,
          moveIndex: cur.history.length,
          redTimeMs: nextRedMs,
          blackTimeMs: nextBlackMs,
        });
      }

      return true;
    },
    []
  );

  // Trigger AI move automatically when it's AI's turn (or curated defense in Cờ Thế)
  useEffect(() => {
    if (screen !== 'PLAYING') return;
    if (outcome !== 'ONGOING') return;
    if (mode !== 'ai' && mode !== 'puzzle') return;

    const aiSide: Side = mode === 'puzzle' ? 'b' : oppositeSide(playerSide);
    if (turn !== aiSide) return;

    const reqId = ++aiReqIdRef.current;

    // In puzzle mode, follow the verified optimal defense line when available
    if (mode === 'puzzle' && activePuzzle) {
      const posKey = boardPositionKey(board, aiSide);
      const curatedDefense = activePuzzle.solutionSteps.find(
        (s) => s.side === aiSide && s.fenKey === posKey
      );
      if (curatedDefense) {
        const legalMove = getLegalMovesFrom(
          board,
          curatedDefense.from,
          aiSide
        ).find((m) => m.to === curatedDefense.to);
        if (legalMove) {
          setIsAIThinking(true);
          const timer = window.setTimeout(() => {
            if (reqId !== aiReqIdRef.current) return;
            setIsAIThinking(false);
            if (stateRef.current.outcome !== 'ONGOING') return;
            commitMove(legalMove);
          }, 340);
          return () => window.clearTimeout(timer);
        }
      }
    }

    const worker = workerRef.current;
    if (!worker) return;

    setIsAIThinking(true);
    const fen = boardToFEN(board, turn);
    const snapshotFens = stateRef.current.snapshots.map((s) => s.fen);
    const recentKeys = snapshotFens
      .slice(-12)
      .map((f) => f.split(' ').slice(0, 2).join(' '));
    const forbiddenMoves = getForbiddenPerpetualMoves(
      stateRef.current.history,
      snapshotFens,
      board,
      aiSide
    );

    const handleWorkerMessage = (e: MessageEvent<AIWorkerResponse>) => {
      const data = e.data;
      if (data.requestId !== aiReqIdRef.current) return;
      worker.removeEventListener('message', handleWorkerMessage);
      worker.removeEventListener('error', handleWorkerError);
      setIsAIThinking(false);

      if (data.bestMove && stateRef.current.outcome === 'ONGOING') {
        const delay = data.fromBook ? 260 : 120;
        setTimeout(() => {
          if (reqId !== aiReqIdRef.current) return;
          if (stateRef.current.outcome !== 'ONGOING') return;
          commitMove(data.bestMove!, { fromAI: true });
        }, delay);
      }
    };

    const handleWorkerError = () => {
      if (reqId !== aiReqIdRef.current) return;
      worker.removeEventListener('message', handleWorkerMessage);
      worker.removeEventListener('error', handleWorkerError);
      setIsAIThinking(false);
    };

    worker.addEventListener('message', handleWorkerMessage);
    worker.addEventListener('error', handleWorkerError);
    const req: AIWorkerRequest = {
      requestId: reqId,
      fen,
      side: aiSide,
      level: mode === 'puzzle' ? 4 : aiLevel,
      useBook: mode !== 'puzzle',
      recentKeys,
      forbiddenMoves,
    };
    worker.postMessage(req);

    return () => {
      worker.removeEventListener('message', handleWorkerMessage);
      worker.removeEventListener('error', handleWorkerError);
    };
  }, [
    screen,
    outcome,
    mode,
    playerSide,
    turn,
    board,
    aiLevel,
    activePuzzle,
    commitMove,
  ]);

  // Chess Clock Countdown
  useEffect(() => {
    if (screen !== 'PLAYING' || outcome !== 'ONGOING' || timeLimitSec <= 0) {
      return;
    }

    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;

      if (stateRef.current.turn === 'r') {
        setRedTimeMs((prev) => {
          const next = Math.max(0, prev - dt);
          if (next === 0 && stateRef.current.outcome === 'ONGOING') {
            setOutcome('BLACK_WIN_TIMEOUT');
            soundEngine.playGameEnd(stateRef.current.playerSide === 'b');
          }
          return next;
        });
      } else {
        setBlackTimeMs((prev) => {
          const next = Math.max(0, prev - dt);
          if (next === 0 && stateRef.current.outcome === 'ONGOING') {
            setOutcome('RED_WIN_TIMEOUT');
            soundEngine.playGameEnd(stateRef.current.playerSide === 'r');
          }
          return next;
        });
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [screen, outcome, timeLimitSec]);

  // P2P Manager initialization & message handling
  const ensureP2PManager = useCallback(() => {
    if (p2pRef.current) return p2pRef.current;

    const mgr = new P2PManager({
      onStatusChange: (status, detail) => {
        setP2pStatus(status);
        if (detail) setP2pDetail(detail);

        if (status === 'CONNECTED') {
          const cur = stateRef.current;
          if (mgr.isHost) {
            // Host sends match config and launches game
            mgr.send({
              type: 'HELLO',
              hostSide: cur.p2pHostSide,
              timeLimitSec: cur.p2pTimeSec,
            });
            startMatch({
              mode: 'p2p',
              aiLevel: 4,
              playerSide: cur.p2pHostSide,
              timeLimitSec: cur.p2pTimeSec,
              rotateBlackPieces: false,
            });
          }
        }
      },
      onMessage: (msg: P2PMessage) => {
        const cur = stateRef.current;
        switch (msg.type) {
          case 'HELLO': {
            const guestSide = oppositeSide(msg.hostSide);
            startMatch({
              mode: 'p2p',
              aiLevel: 4,
              playerSide: guestSide,
              timeLimitSec: msg.timeLimitSec,
              rotateBlackPieces: false,
            });
            break;
          }
          case 'MOVE': {
            // Idempotency check
            if (msg.moveIndex !== cur.history.length) return;
            const legal = getLegalMoves(cur.board, cur.turn);
            const matched = legal.find(
              (m) => m.from === msg.from && m.to === msg.to
            );
            if (matched) {
              commitMove(matched, {
                fromRemote: true,
                remoteRedMs: msg.redTimeMs,
                remoteBlackMs: msg.blackTimeMs,
              });
            }
            break;
          }
          case 'OFFER_DRAW':
            setIncomingDrawOffer(true);
            break;
          case 'ACCEPT_DRAW':
            setDrawOfferSent(false);
            setOutcome('DRAW_AGREED');
            soundEngine.playGameEnd(false);
            break;
          case 'DECLINE_DRAW':
            setDrawOfferSent(false);
            break;
          case 'RESIGN': {
            const winOutcome =
              cur.playerSide === 'r' ? 'RED_WIN_RESIGN' : 'BLACK_WIN_RESIGN';
            setOutcome(winOutcome);
            soundEngine.playGameEnd(true);
            break;
          }
          case 'FOUL_LOSS': {
            const winOutcome =
              cur.playerSide === 'r'
                ? 'RED_WIN_PERPETUAL_FOUL'
                : 'BLACK_WIN_PERPETUAL_FOUL';
            setFoulReason(msg.reason);
            setOutcome(winOutcome);
            soundEngine.playGameEnd(true);
            break;
          }
          case 'REMATCH_REQUEST':
            setIncomingRematch(true);
            break;
          case 'REMATCH_ACCEPT': {
            setIncomingRematch(false);
            const mySide = p2pRef.current?.isHost
              ? msg.hostSide
              : oppositeSide(msg.hostSide);
            startMatch({
              mode: 'p2p',
              aiLevel: 4,
              playerSide: mySide,
              timeLimitSec: msg.timeLimitSec,
              rotateBlackPieces: false,
            });
            break;
          }
        }
      },
    });

    p2pRef.current = mgr;
    return mgr;
  }, [commitMove, startMatch]);

  useEffect(() => {
    return () => {
      p2pRef.current?.destroy();
      p2pRef.current = null;
    };
  }, []);

  const handleCreateP2PRoom = async () => {
    const mgr = ensureP2PManager();
    try {
      const code = await mgr.createRoom();
      setP2pRoomCode(code);
      const qr = await mgr.generateRoomQR(code);
      setP2pQrUrl(qr);
    } catch {
      // handled in onStatusChange
    }
  };

  const handleJoinP2PRoom = async (code: string) => {
    const mgr = ensureP2PManager();
    try {
      await mgr.joinRoom(code);
    } catch {
      // handled in onStatusChange
    }
  };

  const handleCancelP2P = () => {
    p2pRef.current?.destroy();
    setP2pRoomCode('');
    setP2pQrUrl('');
    setP2pStatus('IDLE');
    setP2pDetail('');
  };

  // Square tap handler
  const handleSquareTap = (idx: number) => {
    soundEngine.unlock();
    if (outcome !== 'ONGOING') return;

    // Prevent interacting during opponent's turn in AI / Puzzle / P2P
    if (mode === 'ai' && turn !== playerSide) return;
    if (mode === 'puzzle' && turn !== 'r') return;
    if (mode === 'p2p' && turn !== playerSide) return;

    const tappedPiece = board[idx];

    // If a piece is already selected, check if tapping a legal target square
    if (selectedIdx !== null) {
      const move = legalTargets.find((m) => m.to === idx);
      if (move) {
        commitMove(move);
        return;
      }
      // Tapping same piece deselects
      if (idx === selectedIdx) {
        setSelectedIdx(null);
        setLegalTargets([]);
        return;
      }
    }

    // Select friendly piece
    if (belongsTo(tappedPiece, turn)) {
      const moves = getLegalMovesFrom(board, idx, turn);
      setSelectedIdx(idx);
      setLegalTargets(moves);
      soundEngine.playSelect();
      triggerHaptic(8);
    } else {
      setSelectedIdx(null);
      setLegalTargets([]);
    }
  };

  // Undo (Đi lại) in AI / Local / Puzzle modes
  const handleUndo = () => {
    if (mode === 'p2p' || history.length === 0) return;

    aiReqIdRef.current++;
    hintReqIdRef.current++;
    setIsAIThinking(false);
    setIsHintLoading(false);

    // In AI / Puzzle mode, revert both AI's response and player's last move (2 plies if it's player's turn)
    let stepsBack = 1;
    if (
      (mode === 'ai' || mode === 'puzzle') &&
      turn === (mode === 'puzzle' ? 'r' : playerSide) &&
      history.length >= 2
    ) {
      stepsBack = 2;
    }

    const newHistLen = Math.max(0, history.length - stepsBack);
    const targetSnap = snapshots[newHistLen];
    if (!targetSnap) return;

    const parsed = parseFEN(targetSnap.fen);
    const nextHistory = history.slice(0, newHistLen);

    // Rebuild captured lists & position counts
    const capR: number[] = [];
    const capB: number[] = [];
    const counts = new Map<string, number>();
    const startSnap = snapshots[0];
    if (startSnap) {
      const sp = parseFEN(startSnap.fen);
      counts.set(boardPositionKey(sp.board, sp.turn), 1);
    }

    nextHistory.forEach((h, i) => {
      if (h.captured !== 0) {
        const moverSide =
          snapshots[i] && parseFEN(snapshots[i].fen).turn === 'r' ? 'r' : 'b';
        if (moverSide === 'r') capR.push(h.captured);
        else capB.push(h.captured);
      }
      const pAfter = parseFEN(h.fenAfter);
      const k = boardPositionKey(pAfter.board, pAfter.turn);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });

    posCountsRef.current = counts;

    setBoard(parsed.board);
    setTurn(parsed.turn);
    setHistory(nextHistory);
    setSnapshots(snapshots.slice(0, newHistLen + 1));
    setCapturedByRed(capR);
    setCapturedByBlack(capB);
    setRedTimeMs(targetSnap.redTimeMs);
    setBlackTimeMs(targetSnap.blackTimeMs);
    setHalfMoveClock(targetSnap.halfMoveClock ?? 0);
    setOutcome('ONGOING');
    setFoulReason('');
    setWarnedFoulMove(null);
    setSelectedIdx(null);
    setLegalTargets([]);
    setHintMove(null);
    setHintNote('');
    const prevMove = nextHistory[nextHistory.length - 1];
    setLastMove(prevMove ? { from: prevMove.from, to: prevMove.to } : null);
    setCheckedKingIdx(
      isInCheck(parsed.board, parsed.turn)
        ? findKing(parsed.board, parsed.turn)
        : null
    );
  };

  // AI Hint / Step-by-Step Puzzle Solution (Gợi ý nước đi tiếp theo)
  const handleHint = () => {
    if (outcome !== 'ONGOING' || isAIThinking || isHintLoading) return;
    if (mode === 'p2p') return;
    if (mode === 'ai' && turn !== playerSide) return;
    if (mode === 'puzzle' && turn !== 'r') return;

    // Look up curated step-by-step solution matching the current board position
    if (mode === 'puzzle' && activePuzzle) {
      const curKey = boardPositionKey(board, turn);
      const step = activePuzzle.solutionSteps.find(
        (s) => s.side === turn && s.fenKey === curKey
      );
      if (step) {
        const isStillLegal = getLegalMovesFrom(board, step.from, turn).some(
          (m) => m.to === step.to
        );
        if (isStillLegal) {
          setHintMove({ from: step.from, to: step.to });
          setHintNote(`Lời giải (${step.notation}): ${step.note}`);
          return;
        }
      }
    }

    const worker = workerRef.current;
    if (!worker) return;

    const reqId = ++hintReqIdRef.current;
    setIsHintLoading(true);
    const fen = boardToFEN(board, turn);
    const snapshotFens = snapshots.map((s) => s.fen);
    const recentKeys = snapshotFens
      .slice(-12)
      .map((s) => s.split(' ').slice(0, 2).join(' '));
    const forbiddenMoves = getForbiddenPerpetualMoves(
      history,
      snapshotFens,
      board,
      turn
    );

    const onHintReply = (e: MessageEvent<AIWorkerResponse>) => {
      if (e.data.requestId !== reqId) return;
      worker.removeEventListener('message', onHintReply);
      worker.removeEventListener('error', onHintError);
      setIsHintLoading(false);

      if (e.data.bestMove) {
        const mvStr = formatVietnameseMove(board, e.data.bestMove, turn);
        setHintMove({ from: e.data.bestMove.from, to: e.data.bestMove.to });
        setHintNote(
          mode === 'puzzle'
            ? `Gợi ý nước tiếp theo (biến phụ): ${mvStr}`
            : `Máy Kiện tướng gợi ý: ${mvStr}`
        );
      }
    };

    const onHintError = () => {
      worker.removeEventListener('message', onHintReply);
      worker.removeEventListener('error', onHintError);
      setIsHintLoading(false);
    };

    worker.addEventListener('message', onHintReply);
    worker.addEventListener('error', onHintError);
    worker.postMessage({
      requestId: reqId,
      fen,
      side: turn,
      level: 4,
      useBook: mode !== 'puzzle',
      recentKeys,
      forbiddenMoves,
    } satisfies AIWorkerRequest);
  };

  const handleLeaveToMenu = () => {
    aiReqIdRef.current++;
    hintReqIdRef.current++;
    if (mode === 'p2p') {
      handleCancelP2P();
    }
    setScreen('TITLE_MENU');
  };

  const handleResign = () => {
    if (outcome !== 'ONGOING') return;
    if (mode === 'p2p') {
      p2pRef.current?.send({ type: 'RESIGN' });
      setOutcome(
        playerSide === 'r' ? 'BLACK_WIN_RESIGN' : 'RED_WIN_RESIGN'
      );
      soundEngine.playGameEnd(false);
    } else if (mode === 'local') {
      setOutcome(turn === 'r' ? 'BLACK_WIN_RESIGN' : 'RED_WIN_RESIGN');
      soundEngine.playGameEnd(false);
    } else {
      setOutcome(
        playerSide === 'r' ? 'BLACK_WIN_RESIGN' : 'RED_WIN_RESIGN'
      );
      soundEngine.playGameEnd(false);
    }
  };

  const handleRestartOrRematch = () => {
    if (mode === 'p2p') {
      p2pRef.current?.send({ type: 'REMATCH_REQUEST' });
      setDrawOfferSent(false);
      return;
    }
    startMatch({
      mode,
      aiLevel,
      playerSide,
      timeLimitSec,
      rotateBlackPieces,
      puzzle: activePuzzle ?? undefined,
    });
  };

  const handleNextPuzzle = () => {
    if (!activePuzzle) return;
    const idx = PUZZLES.findIndex((p) => p.id === activePuzzle.id);
    const next = PUZZLES[(idx + 1) % PUZZLES.length];
    startMatch({
      mode: 'puzzle',
      aiLevel: 4,
      playerSide: 'r',
      timeLimitSec: 0,
      rotateBlackPieces: false,
      puzzle: next,
    });
  };

  if (screen === 'TITLE_MENU') {
    return (
      <TitleLobby
        initialTab={initialRoomParam ? 'p2p' : 'ai'}
        initialJoinCode={initialRoomParam}
        muted={muted}
        onToggleMute={toggleMute}
        onStartMatch={startMatch}
        p2pStatus={p2pStatus}
        p2pDetail={p2pDetail}
        p2pRoomCode={p2pRoomCode}
        p2pQrUrl={p2pQrUrl}
        p2pTimeSec={p2pTimeSec}
        p2pHostSide={p2pHostSide}
        onChangeP2PTimeSec={setP2pTimeSec}
        onChangeP2PHostSide={setP2pHostSide}
        onCreateP2PRoom={handleCreateP2PRoom}
        onJoinP2PRoom={handleJoinP2PRoom}
        onCancelP2P={handleCancelP2P}
      />
    );
  }

  // Labels & Player Metadata for Top (far) and Bottom (near) sides
  const topSide: Side = flipped ? 'r' : 'b';
  const bottomSide: Side = flipped ? 'b' : 'r';

  const labelForSide = (s: Side) => {
    if (mode === 'ai') {
      return s === playerSide ? 'Bạn' : AI_LEVEL_LABELS[aiLevel];
    }
    if (mode === 'puzzle') {
      return s === 'r' ? 'Bạn (Phá thế)' : 'Thế trận AI';
    }
    if (mode === 'p2p') {
      return s === playerSide ? `Bạn · P2P (${p2pRoomCode})` : 'Đối thủ P2P';
    }
    return s === 'r' ? 'Phe Đỏ (Tiên)' : 'Phe Đen (Hậu)';
  };

  const capturedForSide = (s: Side) =>
    s === 'r' ? capturedByRed : capturedByBlack;

  const clockForSide = (s: Side) => (s === 'r' ? redTimeMs : blackTimeMs);

  const outcomeDisplay = (() => {
    switch (outcome) {
      case 'RED_WIN_CHECKMATE':
        return { title: 'Đỏ Thắng · Chiếu Bí', winner: 'r' as Side };
      case 'BLACK_WIN_CHECKMATE':
        return { title: 'Đen Thắng · Chiếu Bí', winner: 'b' as Side };
      case 'RED_WIN_STALEMATE':
        return { title: 'Đỏ Thắng · Hết Nước Đi', winner: 'r' as Side };
      case 'BLACK_WIN_STALEMATE':
        return { title: 'Đen Thắng · Hết Nước Đi', winner: 'b' as Side };
      case 'RED_WIN_TIMEOUT':
        return { title: 'Đỏ Thắng · Đen Hết Giờ', winner: 'r' as Side };
      case 'BLACK_WIN_TIMEOUT':
        return { title: 'Đen Thắng · Đỏ Hết Giờ', winner: 'b' as Side };
      case 'RED_WIN_RESIGN':
        return { title: 'Đỏ Thắng · Đen Đầu Hàng', winner: 'r' as Side };
      case 'BLACK_WIN_RESIGN':
        return { title: 'Đen Thắng · Đỏ Đầu Hàng', winner: 'b' as Side };
      case 'RED_WIN_PERPETUAL_FOUL':
        return { title: 'Đỏ Thắng · Đen Phạm Luật Lặp Lại', winner: 'r' as Side };
      case 'BLACK_WIN_PERPETUAL_FOUL':
        return { title: 'Đen Thắng · Đỏ Phạm Luật Lặp Lại', winner: 'b' as Side };
      case 'DRAW_AGREED':
        return { title: 'Hòa Cờ · Hai Bên Thuận Hòa', winner: null };
      case 'DRAW_INSUFFICIENT':
        return { title: 'Hòa Cờ · Không Đủ Quân Chiếu Bí', winner: null };
      case 'DRAW_FIFTY_MOVE':
        return { title: 'Hòa Cờ · 50 Nước Không Ăn Quân', winner: null };
      case 'DRAW_REPETITION':
        return { title: 'Hòa Cờ · Lặp Lại Thế Cờ', winner: null };
      default:
        return null;
    }
  })();

  const turnBannerText = (() => {
    if (outcomeDisplay) return outcomeDisplay.title;
    if (isAIThinking) {
      return mode === 'puzzle'
        ? 'Đen đang đối phó...'
        : `${AI_LEVEL_LABELS[aiLevel]} đang tính toán...`;
    }
    if (checkedKingIdx !== null) {
      return turn === 'r' ? 'Chiếu Tướng! Lượt Đỏ' : 'Chiếu Tướng! Lượt Đen';
    }
    const base = turn === 'r' ? 'Lượt Đỏ (Tiên)' : 'Lượt Đen (Hậu)';
    if (halfMoveClock >= 60) {
      return `${base} · ${Math.floor(halfMoveClock / 2)}/50 nước`;
    }
    return base;
  })();

  const isLandscapeCompact =
    'lg:flex-row [@media(orientation:landscape)_and_(max-height:600px)]:flex-row';

  const primaryBtnCls =
    'bg-gradient-to-b from-[#059669] to-[#047857] hover:from-[#10B981] hover:to-[#059669] border border-[#34D399]/75 text-[#ECFDF5] [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] shadow-[0_6px_18px_rgba(4,120,87,0.42)]';
  const secondaryBtnCls =
    'bg-[#0D2420] hover:bg-[#12332D] border border-[#1A3B34] hover:border-[#34D399]/60 text-[#ECFDF5]';

  return (
    <div
      className={`relative w-full h-[100dvh] bg-[#061412] text-[#ECFDF5] flex flex-col ${isLandscapeCompact} overflow-hidden`}
    >
      {/* Main Column: Top Bar + Top Player + Edge-to-Edge Board + Bottom Player + Thumb Action Bar */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Compact Top Navigation Bar */}
        <header className="shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-4 pt-[max(6px,env(safe-area-inset-top))] pb-1.5 border-b border-[#1A3B34] bg-[#091B18]">
          <button
            type="button"
            onClick={handleLeaveToMenu}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-colors ${secondaryBtnCls}`}
          >
            <ArrowLeft className="w-4 h-4 text-[#94B8AE]" />
            <span className="hidden sm:inline">Sảnh</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                checkedKingIdx !== null
                  ? 'bg-[#FB7185] shadow-[0_0_8px_rgba(251,113,133,0.85)]'
                  : isAIThinking
                    ? 'bg-[#34D399] animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                    : turn === 'r'
                      ? 'bg-[#34D399]'
                      : 'bg-[#FDE68A]'
              }`}
            />
            <span className="text-xs sm:text-sm font-semibold truncate text-[#ECFDF5]">
              {activePuzzle ? `${activePuzzle.title} · ` : ''}
              {turnBannerText}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              aria-label="Xoay bàn cờ"
              className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#FDE68A] active:scale-95 transition-colors ${secondaryBtnCls}`}
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#FDE68A] active:scale-95 transition-colors ${secondaryBtnCls}`}
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#94B8AE]" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Portrait Top Player Strip (hidden on desktop/landscape side-panel view) */}
        <div
          className={`lg:hidden [@media(orientation:landscape)_and_(max-height:600px)]:hidden shrink-0 flex items-center justify-between px-3 py-1.5 border-b transition-colors ${
            turn === topSide && outcome === 'ONGOING'
              ? 'bg-[#12332D] border-[#34D399]/60'
              : 'bg-[#0D2420] border-[#1A3B34]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-hanzi shrink-0 border shadow-sm ${
                topSide === 'r'
                  ? 'bg-[#F5E4C3] text-[#B91C1C] border-[#FB7185]'
                  : 'bg-[#F5E4C3] text-[#1E1B18] border-[#1A3B34]'
              }`}
            >
              {topSide === 'r' ? '帥' : '將'}
            </span>
            <span
              className={`text-xs font-semibold truncate ${
                turn === topSide && outcome === 'ONGOING'
                  ? 'text-[#ECFDF5]'
                  : 'text-[#94B8AE]'
              }`}
            >
              {labelForSide(topSide)}
            </span>
            <div className="flex items-center gap-0.5 overflow-hidden ml-1">
              {capturedForSide(topSide)
                .slice(-8)
                .map((p, i) => (
                  <span
                    key={i}
                    className={`font-hanzi text-[11px] leading-none px-0.5 ${
                      p > 0 ? 'text-[#FB7185]' : 'text-[#94B8AE]'
                    }`}
                  >
                    {PIECE_CHAR_MAP[p]}
                  </span>
                ))}
            </div>
          </div>

          {timeLimitSec > 0 && (
            <span
              className={`font-mono-tabular text-sm font-bold px-2.5 py-0.5 rounded-lg border ${
                turn === topSide && outcome === 'ONGOING'
                  ? 'bg-[#059669] border-[#34D399]/70 text-[#ECFDF5]'
                  : 'bg-[#061412] border-[#1A3B34] text-[#94B8AE]'
              }`}
            >
              {formatClock(clockForSide(topSide))}
            </span>
          )}
        </div>

        {/* Perpetual Rule Warning Banner (Rule 3: 3rd repetition prohibited) */}
        {warnedFoulMove && outcome === 'ONGOING' && (
          <div className="shrink-0 px-3 py-2 bg-[#3B121B] border-b border-[#FB7185] text-xs text-[#FECDD3] flex items-start justify-between gap-2">
            <span className="leading-snug">
              <strong className="text-[#FB7185]">Cảnh báo nước đi không hợp lệ (Cấm lặp lại lần 3):</strong>{' '}
              Nước <strong>{warnedFoulMove.notation}</strong> phạm lỗi{' '}
              <strong>{warnedFoulMove.foulLabel}</strong>. Vui lòng chọn nước đi khác — nếu cố tình đi lại nước này sẽ bị xử THUA.
            </span>
            <button
              type="button"
              onClick={() => setWarnedFoulMove(null)}
              aria-label="Đóng cảnh báo"
              className="shrink-0 p-1 text-[#FECDD3] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Hint / Solution Banner (inline readable explanation when active) */}
        {hintNote && (
          <div className="shrink-0 px-3 py-2 bg-[#12332D] border-b border-[#34D399]/60 text-xs text-[#FDE68A] flex items-start justify-between gap-2">
            <span className="leading-snug">{hintNote}</span>
            <button
              type="button"
              onClick={() => {
                setHintMove(null);
                setHintNote('');
              }}
              aria-label="Đóng gợi ý"
              className="shrink-0 p-1 text-[#FDE68A] hover:text-[#ECFDF5]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Central Edge-to-Edge Board Area */}
        <div className="flex-1 min-h-0 flex items-center justify-center px-1.5 sm:px-3 py-1.5 sm:py-2.5 bg-[#061412]">
          <XiangqiBoard
            board={board}
            selectedIdx={selectedIdx}
            legalTargets={legalTargets}
            lastMove={lastMove}
            checkedKingIdx={checkedKingIdx}
            hintMove={hintMove}
            flipped={flipped}
            rotateBlackPieces={mode === 'local' && rotateBlackPieces}
            disabled={outcome !== 'ONGOING' || isAIThinking}
            onSquareTap={handleSquareTap}
          />
        </div>

        {/* Portrait Bottom Player Strip */}
        <div
          className={`lg:hidden [@media(orientation:landscape)_and_(max-height:600px)]:hidden shrink-0 flex items-center justify-between px-3 py-1.5 border-t transition-colors ${
            turn === bottomSide && outcome === 'ONGOING'
              ? 'bg-[#12332D] border-[#34D399]/60'
              : 'bg-[#0D2420] border-[#1A3B34]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-hanzi shrink-0 border shadow-sm ${
                bottomSide === 'r'
                  ? 'bg-[#F5E4C3] text-[#B91C1C] border-[#FB7185]'
                  : 'bg-[#F5E4C3] text-[#1E1B18] border-[#1A3B34]'
              }`}
            >
              {bottomSide === 'r' ? '帥' : '將'}
            </span>
            <span
              className={`text-xs font-semibold truncate ${
                turn === bottomSide && outcome === 'ONGOING'
                  ? 'text-[#ECFDF5]'
                  : 'text-[#94B8AE]'
              }`}
            >
              {labelForSide(bottomSide)}
            </span>
            <div className="flex items-center gap-0.5 overflow-hidden ml-1">
              {capturedForSide(bottomSide)
                .slice(-8)
                .map((p, i) => (
                  <span
                    key={i}
                    className={`font-hanzi text-[11px] leading-none px-0.5 ${
                      p > 0 ? 'text-[#FB7185]' : 'text-[#94B8AE]'
                    }`}
                  >
                    {PIECE_CHAR_MAP[p]}
                  </span>
                ))}
            </div>
          </div>

          {timeLimitSec > 0 && (
            <span
              className={`font-mono-tabular text-sm font-bold px-2.5 py-0.5 rounded-lg border ${
                turn === bottomSide && outcome === 'ONGOING'
                  ? 'bg-[#059669] border-[#34D399]/70 text-[#ECFDF5]'
                  : 'bg-[#061412] border-[#1A3B34] text-[#94B8AE]'
              }`}
            >
              {formatClock(clockForSide(bottomSide))}
            </span>
          )}
        </div>

        {/* Portrait Bottom Thumb Action Bar */}
        <nav className="lg:hidden [@media(orientation:landscape)_and_(max-height:600px)]:hidden shrink-0 grid grid-cols-4 gap-2 px-2.5 py-2 pb-[max(10px,env(safe-area-inset-bottom))] bg-[#091B18] border-t border-[#1A3B34]">
          {mode !== 'p2p' ? (
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0 || isAIThinking}
              className={`min-h-[46px] rounded-xl disabled:opacity-40 text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-colors ${secondaryBtnCls}`}
            >
              <Undo2 className="w-4 h-4 text-[#94B8AE]" />
              <span>Đi lại</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                p2pRef.current?.send({ type: 'OFFER_DRAW' });
                setDrawOfferSent(true);
              }}
              disabled={outcome !== 'ONGOING' || drawOfferSent}
              className={`min-h-[46px] rounded-xl disabled:opacity-40 text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-colors ${secondaryBtnCls}`}
            >
              <Handshake className="w-4 h-4 text-[#94B8AE]" />
              <span>{drawOfferSent ? 'Đã mời' : 'Xin hòa'}</span>
            </button>
          )}

          {mode !== 'p2p' ? (
            <button
              type="button"
              onClick={handleHint}
              disabled={outcome !== 'ONGOING' || isAIThinking || isHintLoading}
              className="min-h-[46px] rounded-xl bg-[#0D2420] hover:bg-[#12332D] disabled:opacity-40 border border-[#1A3B34] hover:border-[#34D399] text-xs font-medium text-[#FDE68A] flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-colors"
            >
              <Lightbulb className="w-4 h-4" />
              <span>
                {isHintLoading
                  ? 'Đang tìm'
                  : mode === 'puzzle'
                    ? 'Gợi ý'
                    : 'Gợi ý'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResign}
              disabled={outcome !== 'ONGOING'}
              className="min-h-[46px] rounded-xl bg-[#0D2420] hover:bg-[#12332D] disabled:opacity-40 border border-[#1A3B34] hover:border-[#FB7185]/60 text-xs font-medium text-[#FB7185] flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-colors"
            >
              <Flag className="w-4 h-4" />
              <span>Đầu hàng</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHistorySheet(true)}
            className={`min-h-[46px] rounded-xl text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-colors ${secondaryBtnCls}`}
          >
            <BookOpen className="w-4 h-4 text-[#94B8AE]" />
            <span>Kỳ phổ ({history.length})</span>
          </button>

          <button
            type="button"
            onClick={handleRestartOrRematch}
            className={`min-h-[46px] rounded-xl text-xs font-semibold flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all ${primaryBtnCls}`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{mode === 'p2p' ? 'Đấu lại' : 'Ván mới'}</span>
          </button>
        </nav>
      </div>

      {/* Landscape & Desktop Right Sidebar */}
      <aside className="hidden lg:flex [@media(orientation:landscape)_and_(max-height:600px)]:flex flex-col w-[270px] sm:w-[300px] lg:w-[340px] shrink-0 bg-[#091B18] border-l border-[#1A3B34] p-3 lg:p-4 gap-3 overflow-hidden">
        {/* Top Player Card */}
        <div
          className={`p-3 rounded-xl border transition-all ${
            turn === topSide && outcome === 'ONGOING'
              ? 'bg-[#12332D] border-[#34D399] shadow-[0_0_0_1px_rgba(52,211,153,0.32),0_4px_14px_rgba(52,211,153,0.12)]'
              : 'bg-[#0D2420] border-[#1A3B34]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold font-hanzi shrink-0 border ${
                  topSide === 'r'
                    ? 'bg-[#F5E4C3] text-[#B91C1C] border-[#FB7185]/70'
                    : 'bg-[#F5E4C3] text-[#1E1B18] border-[#1A3B34]'
                }`}
              >
                {topSide === 'r' ? '帥' : '將'}
              </span>
              <span className="text-sm font-semibold truncate text-[#ECFDF5]">
                {labelForSide(topSide)}
              </span>
            </div>
            {timeLimitSec > 0 && (
              <span
                className={`font-mono-tabular text-base font-bold px-2 py-0.5 rounded-lg ${
                  turn === topSide && outcome === 'ONGOING'
                    ? 'bg-[#059669] text-[#ECFDF5] border border-[#34D399]/70'
                    : 'text-[#94B8AE]'
                }`}
              >
                {formatClock(clockForSide(topSide))}
              </span>
            )}
          </div>
          {capturedForSide(topSide).length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-[#1A3B34]">
              {capturedForSide(topSide).map((p, i) => (
                <span
                  key={i}
                  className={`font-hanzi text-xs px-1 rounded bg-[#061412] border border-[#1A3B34] ${
                    p > 0 ? 'text-[#FB7185]' : 'text-[#94B8AE]'
                  }`}
                >
                  {PIECE_CHAR_MAP[p]}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Puzzle Info if active */}
        {activePuzzle && (
          <div className="p-3 rounded-xl bg-[#0D2420] border border-[#1A3B34] text-xs space-y-1">
            <div className="font-semibold text-[#FDE68A]">
              {activePuzzle.title} · {activePuzzle.category}
            </div>
            <p className="text-[#94B8AE] leading-relaxed">
              {activePuzzle.description}
            </p>
          </div>
        )}

        {/* Live Move History (Kỳ phổ) */}
        <div className="flex-1 min-h-0 flex flex-col bg-[#0D2420] border border-[#1A3B34] rounded-xl overflow-hidden">
          <div className="px-3 py-2 border-b border-[#1A3B34] flex items-center justify-between text-xs font-semibold text-[#94B8AE]">
            <span>Kỳ Phổ Thi Đấu</span>
            <span className="font-mono-tabular text-[#ECFDF5]">
              {history.length} nước
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto wood-scroll p-2">
            {history.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#94B8AE]/70">
                Chưa có nước đi nào
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs font-mono-tabular">
                {Array.from({ length: Math.ceil(history.length / 2) }).map(
                  (_, roundIdx) => {
                    const redMove = history[roundIdx * 2];
                    const blackMove = history[roundIdx * 2 + 1];
                    return (
                      <React.Fragment key={roundIdx}>
                        <div className="px-2 py-1 rounded bg-[#061412] border border-[#1A3B34]/70 text-[#FB7185] flex items-center justify-between">
                          <span className="text-[#94B8AE] mr-1">
                            {roundIdx + 1}.
                          </span>
                          <span>
                            {redMove?.notation}
                            {redMove?.isCheck ? '+' : ''}
                          </span>
                        </div>
                        <div className="px-2 py-1 rounded bg-[#061412] border border-[#1A3B34]/70 text-[#ECFDF5] flex items-center justify-end">
                          {blackMove
                            ? `${blackMove.notation}${blackMove.isCheck ? '+' : ''}`
                            : '—'}
                        </div>
                      </React.Fragment>
                    );
                  }
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Player Card */}
        <div
          className={`p-3 rounded-xl border transition-all ${
            turn === bottomSide && outcome === 'ONGOING'
              ? 'bg-[#12332D] border-[#34D399] shadow-[0_0_0_1px_rgba(52,211,153,0.32),0_4px_14px_rgba(52,211,153,0.12)]'
              : 'bg-[#0D2420] border-[#1A3B34]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold font-hanzi shrink-0 border ${
                  bottomSide === 'r'
                    ? 'bg-[#F5E4C3] text-[#B91C1C] border-[#FB7185]/70'
                    : 'bg-[#F5E4C3] text-[#1E1B18] border-[#1A3B34]'
                }`}
              >
                {bottomSide === 'r' ? '帥' : '將'}
              </span>
              <span className="text-sm font-semibold truncate text-[#ECFDF5]">
                {labelForSide(bottomSide)}
              </span>
            </div>
            {timeLimitSec > 0 && (
              <span
                className={`font-mono-tabular text-base font-bold px-2 py-0.5 rounded-lg ${
                  turn === bottomSide && outcome === 'ONGOING'
                    ? 'bg-[#059669] text-[#ECFDF5] border border-[#34D399]/70'
                    : 'text-[#94B8AE]'
                }`}
              >
                {formatClock(clockForSide(bottomSide))}
              </span>
            )}
          </div>
          {capturedForSide(bottomSide).length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-[#1A3B34]">
              {capturedForSide(bottomSide).map((p, i) => (
                <span
                  key={i}
                  className={`font-hanzi text-xs px-1 rounded bg-[#061412] border border-[#1A3B34] ${
                    p > 0 ? 'text-[#FB7185]' : 'text-[#94B8AE]'
                  }`}
                >
                  {PIECE_CHAR_MAP[p]}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 shrink-0">
          {mode !== 'p2p' ? (
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0 || isAIThinking}
              className={`min-h-[44px] px-3 rounded-xl disabled:opacity-40 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${secondaryBtnCls}`}
            >
              <Undo2 className="w-4 h-4 text-[#94B8AE]" />
              <span>Đi lại</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                p2pRef.current?.send({ type: 'OFFER_DRAW' });
                setDrawOfferSent(true);
              }}
              disabled={outcome !== 'ONGOING' || drawOfferSent}
              className={`min-h-[44px] px-3 rounded-xl disabled:opacity-40 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${secondaryBtnCls}`}
            >
              <Handshake className="w-4 h-4 text-[#94B8AE]" />
              <span>{drawOfferSent ? 'Đã mời hòa' : 'Xin hòa'}</span>
            </button>
          )}

          {mode !== 'p2p' ? (
            <button
              type="button"
              onClick={handleHint}
              disabled={outcome !== 'ONGOING' || isAIThinking || isHintLoading}
              className="min-h-[44px] px-3 rounded-xl bg-[#0D2420] hover:bg-[#12332D] disabled:opacity-40 border border-[#1A3B34] hover:border-[#34D399] text-xs font-medium text-[#FDE68A] flex items-center justify-center gap-1.5 transition-colors"
            >
              <Lightbulb className="w-4 h-4" />
              <span>
                {isHintLoading
                  ? 'Đang tính...'
                  : mode === 'puzzle'
                    ? 'Gợi ý lời giải'
                    : 'Gợi ý nước đi'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResign}
              disabled={outcome !== 'ONGOING'}
              className="min-h-[44px] px-3 rounded-xl bg-[#0D2420] hover:bg-[#12332D] disabled:opacity-40 border border-[#1A3B34] hover:border-[#FB7185]/60 text-xs font-medium text-[#FB7185] flex items-center justify-center gap-1.5 transition-colors"
            >
              <Flag className="w-4 h-4" />
              <span>Đầu hàng</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRestartOrRematch}
            className={`col-span-2 min-h-[46px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${primaryBtnCls}`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{mode === 'p2p' ? 'Mời Đấu Lại' : 'Chơi Lại Ván Mới'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Move History Sheet (Kỳ phổ) */}
      {showHistorySheet && (
        <div
          className="fixed inset-0 z-40 bg-[#040D0B]/80 backdrop-blur-[2px] flex items-end justify-center"
          onClick={() => setShowHistorySheet(false)}
        >
          <div
            className="w-full max-w-lg max-h-[70dvh] bg-[#0D2420] border-t border-[#34D399]/50 rounded-t-3xl p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#1A3B34] rounded-full mx-auto mb-3" />
            <div className="flex items-center justify-between pb-2 border-b border-[#1A3B34]">
              <h3 className="text-sm font-semibold text-[#ECFDF5]">
                Kỳ Phổ · {history.length} nước đi
              </h3>
              <button
                type="button"
                onClick={() => setShowHistorySheet(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94B8AE] hover:text-[#ECFDF5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto wood-scroll py-3">
              {history.length === 0 ? (
                <p className="text-center text-xs text-[#94B8AE] py-6">
                  Chưa có nước đi nào.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                  {Array.from({ length: Math.ceil(history.length / 2) }).map(
                    (_, roundIdx) => {
                      const rMove = history[roundIdx * 2];
                      const bMove = history[roundIdx * 2 + 1];
                      return (
                        <React.Fragment key={roundIdx}>
                          <div className="px-3 py-2 rounded-lg bg-[#061412] border border-[#1A3B34] text-[#FB7185] flex justify-between">
                            <span className="text-[#94B8AE]">{roundIdx + 1}.</span>
                            <span>
                              {rMove?.notation}
                              {rMove?.isCheck ? '+' : ''}
                            </span>
                          </div>
                          <div className="px-3 py-2 rounded-lg bg-[#061412] border border-[#1A3B34] text-[#ECFDF5] flex justify-end">
                            {bMove
                              ? `${bMove.notation}${bMove.isCheck ? '+' : ''}`
                              : '—'}
                          </div>
                        </React.Fragment>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* P2P Incoming Draw Offer Modal */}
      {incomingDrawOffer && outcome === 'ONGOING' && (
        <div className="fixed inset-0 z-50 bg-[#040D0B]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#0D2420] border border-[#34D399] shadow-[0_0_0_1px_rgba(52,211,153,0.35),0_12px_32px_rgba(0,0,0,0.65)] rounded-2xl p-5 text-center space-y-4">
            <h3 className="font-display text-xl font-bold text-[#ECFDF5]">
              Đối Thủ Xin Hòa
            </h3>
            <p className="text-xs text-[#94B8AE]">
              Bạn có đồng ý kết thúc ván đấu với kết quả hòa?
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIncomingDrawOffer(false);
                  p2pRef.current?.send({ type: 'DECLINE_DRAW' });
                }}
                className="min-h-[44px] rounded-xl bg-[#061412] border border-[#1A3B34] hover:border-[#2C5E53] text-sm font-medium text-[#ECFDF5]"
              >
                Từ chối
              </button>
              <button
                type="button"
                onClick={() => {
                  setIncomingDrawOffer(false);
                  p2pRef.current?.send({ type: 'ACCEPT_DRAW' });
                  setOutcome('DRAW_AGREED');
                  soundEngine.playGameEnd(false);
                }}
                className={`min-h-[44px] rounded-xl text-sm font-semibold ${primaryBtnCls}`}
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}

      {/* P2P Incoming Rematch Modal */}
      {incomingRematch && (
        <div className="fixed inset-0 z-50 bg-[#040D0B]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#0D2420] border border-[#34D399] shadow-[0_0_0_1px_rgba(52,211,153,0.35),0_12px_32px_rgba(0,0,0,0.65)] rounded-2xl p-5 text-center space-y-4">
            <h3 className="font-display text-xl font-bold text-[#ECFDF5]">
              Mời Đấu Lại
            </h3>
            <p className="text-xs text-[#94B8AE]">
              Đối thủ muốn bắt đầu ván mới (đổi bên đi tiên).
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIncomingRematch(false)}
                className="min-h-[44px] rounded-xl bg-[#061412] border border-[#1A3B34] hover:border-[#2C5E53] text-sm font-medium text-[#ECFDF5]"
              >
                Để sau
              </button>
              <button
                type="button"
                onClick={() => {
                  setIncomingRematch(false);
                  const nextHostSide = oppositeSide(p2pHostSide);
                  setP2pHostSide(nextHostSide);
                  p2pRef.current?.send({
                    type: 'REMATCH_ACCEPT',
                    hostSide: nextHostSide,
                    timeLimitSec: p2pTimeSec,
                  });
                  const mySide = p2pRef.current?.isHost
                    ? nextHostSide
                    : oppositeSide(nextHostSide);
                  startMatch({
                    mode: 'p2p',
                    aiLevel: 4,
                    playerSide: mySide,
                    timeLimitSec: p2pTimeSec,
                    rotateBlackPieces: false,
                  });
                }}
                className={`min-h-[44px] rounded-xl text-sm font-semibold ${primaryBtnCls}`}
              >
                Đấu ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Victory Modal */}
      {outcomeDisplay && (
        <div className="fixed inset-0 z-50 bg-[#040D0B]/80 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0D2420] border border-[#34D399]/80 shadow-[0_0_0_1px_rgba(52,211,153,0.28),0_18px_40px_rgba(0,0,0,0.75)] rounded-2xl p-6 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-full bg-[#F5E4C3] border-2 border-[#34D399] shadow-md flex items-center justify-center">
              <span
                className={`font-hanzi text-3xl font-black ${
                  outcomeDisplay.winner === 'b'
                    ? 'text-[#1E1B18]'
                    : 'text-[#B91C1C]'
                }`}
              >
                {outcomeDisplay.winner === 'b' ? '將' : '帥'}
              </span>
            </div>

            <div>
              <h2 className="font-display text-2xl font-bold text-[#ECFDF5]">
                {outcomeDisplay.title}
              </h2>
              {foulReason && (
                <p className="text-xs text-[#FB7185] mt-1 font-medium">
                  {foulReason}
                </p>
              )}
              <p className="text-xs text-[#94B8AE] mt-1">
                Tổng cộng {history.length} nước đi ·{' '}
                {activePuzzle
                  ? activePuzzle.title
                  : mode === 'ai'
                    ? AI_LEVEL_LABELS[aiLevel]
                    : mode === 'p2p'
                      ? 'Đấu P2P trực tiếp'
                      : '2 Người trên 1 máy'}
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              {mode === 'puzzle' && outcomeDisplay.winner === 'r' && (
                <button
                  type="button"
                  onClick={handleNextPuzzle}
                  className="w-full min-h-[48px] rounded-xl bg-[#12332D] hover:bg-[#16423A] border border-[#34D399] text-[#ECFDF5] font-bold text-sm shadow-[0_0_0_1px_rgba(52,211,153,0.3)]"
                >
                  Thế Cờ Tiếp Theo
                </button>
              )}

              <button
                type="button"
                onClick={handleRestartOrRematch}
                className={`w-full min-h-[48px] rounded-xl font-semibold text-sm ${primaryBtnCls}`}
              >
                {mode === 'p2p' ? 'Gửi Lời Mời Đấu Lại' : 'Chơi Lại'}
              </button>

              <button
                type="button"
                onClick={handleLeaveToMenu}
                className="w-full min-h-[44px] rounded-xl bg-[#061412] border border-[#1A3B34] hover:border-[#2C5E53] text-[#ECFDF5] text-sm font-medium"
              >
                Về Sảnh Chính
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
