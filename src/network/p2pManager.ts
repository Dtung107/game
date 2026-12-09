import Peer, { DataConnection } from 'peerjs';
import QRCode from 'qrcode';
import { Side } from '../xiangqi/types';

const PEER_PREFIX = 'cotuong-kientuong-v1-';

export type P2PMessage =
  | { type: 'HELLO'; hostSide: Side; timeLimitSec: number }
  | {
      type: 'MOVE';
      from: number;
      to: number;
      moveIndex: number;
      redTimeMs: number;
      blackTimeMs: number;
    }
  | { type: 'OFFER_DRAW' }
  | { type: 'ACCEPT_DRAW' }
  | { type: 'DECLINE_DRAW' }
  | { type: 'RESIGN' }
  | { type: 'FOUL_LOSS'; reason: string }
  | { type: 'REMATCH_REQUEST' }
  | { type: 'REMATCH_ACCEPT'; hostSide: Side; timeLimitSec: number };

export type P2PStatus =
  | 'IDLE'
  | 'CREATING'
  | 'WAITING_PEER'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'ERROR';

export interface P2PCallbacks {
  onStatusChange: (status: P2PStatus, detail?: string) => void;
  onMessage: (msg: P2PMessage) => void;
}

export class P2PManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: P2PCallbacks;
  public roomCode: string = '';
  public isHost: boolean = false;

  constructor(callbacks: P2PCallbacks) {
    this.callbacks = callbacks;
  }

  private randomRoomCode(): string {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  public async generateRoomQR(code: string): Promise<string> {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?room=${code}`
        : code;
    return QRCode.toDataURL(url, {
      width: 200,
      margin: 2,
      color: {
        dark: '#221813',
        light: '#F7EBD3',
      },
    });
  }

  public createRoom(attempt: number = 0): Promise<string> {
    this.destroy();
    this.isHost = true;
    const code = this.randomRoomCode();
    this.roomCode = code;
    this.callbacks.onStatusChange('CREATING', 'Đang khởi tạo bàn P2P...');

    return new Promise((resolve, reject) => {
      const peer = new Peer(`${PEER_PREFIX}${code}`, {
        debug: 0,
      });
      this.peer = peer;

      let settled = false;

      peer.on('open', () => {
        if (settled) return;
        settled = true;
        this.callbacks.onStatusChange('WAITING_PEER', `Mã phòng: ${code}`);
        resolve(code);
      });

      peer.on('connection', (connection) => {
        // Accept first incoming guest connection
        if (this.conn && this.conn.open) {
          connection.close();
          return;
        }
        this.attachConnection(connection);
      });

      peer.on('error', (err) => {
        if (!settled && err.type === 'unavailable-id' && attempt < 5) {
          settled = true;
          peer.destroy();
          this.createRoom(attempt + 1).then(resolve).catch(reject);
          return;
        }
        const msg =
          err.type === 'network' || err.type === 'server-error'
            ? 'Không thể kết nối máy chủ tín hiệu WebRTC. Kiểm tra Wi-Fi/4G.'
            : `Lỗi kết nối P2P: ${err.type || err.message}`;
        this.callbacks.onStatusChange('ERROR', msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });

      peer.on('disconnected', () => {
        if (this.conn && this.conn.open) return; // WebRTC direct data stays alive
        this.callbacks.onStatusChange('DISCONNECTED', 'Mất tín hiệu phòng.');
      });
    });
  }

  public joinRoom(rawCode: string): Promise<void> {
    const code = rawCode.trim().replace(/\D/g, '').slice(0, 4);
    if (code.length !== 4) {
      this.callbacks.onStatusChange('ERROR', 'Vui lòng nhập đủ 4 chữ số mã phòng.');
      return Promise.reject(new Error('Mã phòng không hợp lệ'));
    }

    this.destroy();
    this.isHost = false;
    this.roomCode = code;
    this.callbacks.onStatusChange('CONNECTING', `Đang kết nối phòng ${code}...`);

    return new Promise((resolve, reject) => {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;
      let settled = false;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.callbacks.onStatusChange(
            'ERROR',
            `Không tìm thấy phòng ${code} hoặc quá thời gian chờ.`
          );
          this.destroy();
          reject(new Error('Hết thời gian kết nối'));
        }
      }, 12000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${code}`, {
          reliable: true,
        });
        this.attachConnection(conn, () => {
          clearTimeout(timeout);
          if (!settled) {
            settled = true;
            resolve();
          }
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        const msg =
          err.type === 'peer-unavailable'
            ? `Không tìm thấy bàn đấu mã ${code}.`
            : `Lỗi kết nối P2P: ${err.type || err.message}`;
        this.callbacks.onStatusChange('ERROR', msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  private attachConnection(conn: DataConnection, onOpenCb?: () => void) {
    this.conn = conn;

    conn.on('open', () => {
      this.callbacks.onStatusChange('CONNECTED', 'Đã kết nối trực tiếp P2P');
      onOpenCb?.();
    });

    conn.on('data', (data) => {
      if (data && typeof data === 'object' && 'type' in data) {
        this.callbacks.onMessage(data as P2PMessage);
      }
    });

    conn.on('close', () => {
      this.callbacks.onStatusChange(
        'DISCONNECTED',
        'Đối thủ đã ngắt kết nối.'
      );
    });

    conn.on('error', () => {
      this.callbacks.onStatusChange('ERROR', 'Kết nối P2P gặp sự cố.');
    });
  }

  public send(msg: P2PMessage): boolean {
    if (this.conn && this.conn.open) {
      this.conn.send(msg);
      return true;
    }
    return false;
  }

  public destroy() {
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}
