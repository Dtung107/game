import { findBestMove } from '../xiangqi/aiCore';
import { getLegalMoves, parseFEN } from '../xiangqi/engine';
import { AILevel, Side } from '../xiangqi/types';

export interface AIWorkerRequest {
  requestId: number;
  fen: string;
  side: Side;
  level: AILevel;
  useBook?: boolean;
  recentKeys?: string[];
  forbiddenMoves?: Array<{ from: number; to: number }>;
}

export interface AIWorkerResponse {
  requestId: number;
  bestMove: { from: number; to: number; captured: number } | null;
  score: number;
  depth: number;
  nodes: number;
  fromBook?: boolean;
  bookName?: string;
}

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  const {
    requestId,
    fen,
    side,
    level,
    useBook = true,
    recentKeys = [],
    forbiddenMoves = [],
  } = event.data;
  const { board } = parseFEN(fen);

  try {
    const result = findBestMove(
      board,
      side,
      level,
      useBook,
      recentKeys,
      forbiddenMoves
    );
    const response: AIWorkerResponse = {
      requestId,
      bestMove: result.bestMove,
      score: result.score,
      depth: result.depth,
      nodes: result.nodes,
      fromBook: result.fromBook,
      bookName: result.bookName,
    };
    self.postMessage(response);
  } catch {
    const fallbackMoves = getLegalMoves(board, side);
    self.postMessage({
      requestId,
      bestMove: fallbackMoves[0] ?? null,
      score: 0,
      depth: 1,
      nodes: 1,
    } satisfies AIWorkerResponse);
  }
};
