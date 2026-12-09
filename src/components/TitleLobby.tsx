import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cpu,
  Grid2x2,
  Puzzle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { P2PStatus } from '../network/p2pManager';
import { PUZZLES } from '../xiangqi/puzzles';
import { AILevel, GameMode, PuzzleDef, Side } from '../xiangqi/types';

export interface StartGameConfig {
  mode: GameMode;
  aiLevel: AILevel;
  playerSide: Side;
  timeLimitSec: number; // 0 = unlimited
  rotateBlackPieces: boolean;
  puzzle?: PuzzleDef;
}

interface TitleLobbyProps {
  initialTab?: GameMode;
  initialJoinCode?: string;
  muted: boolean;
  onToggleMute: () => void;
  onStartMatch: (cfg: StartGameConfig) => void;
  // P2P props
  p2pStatus: P2PStatus;
  p2pDetail: string;
  p2pRoomCode: string;
  p2pQrUrl: string;
  p2pTimeSec: number;
  p2pHostSide: Side;
  onChangeP2PTimeSec: (sec: number) => void;
  onChangeP2PHostSide: (side: Side) => void;
  onCreateP2PRoom: () => void;
  onJoinP2PRoom: (code: string) => void;
  onCancelP2P: () => void;
}

const AI_LEVEL_META: Array<{
  level: AILevel;
  name: string;
  shortLabel: string;
  depthTag: string;
  summary: string;
  capabilities: string;
}> = [
  {
    level: 1,
    name: 'Cấp 1 · Nghiệp dư',
    shortLabel: 'Nghiệp dư',
    depthTag: 'Độ sâu 3 nước',
    summary: 'Độ sâu 3 nước, biết bảo vệ quân và kiểm soát trung lộ.',
    capabilities: 'Giữ căn bảo vệ quân · Tránh mất quân không căn · Kiểm soát trục giữa',
  },
  {
    level: 2,
    name: 'Cấp 2 · Kỳ thủ (Mặc định)',
    shortLabel: 'Kỳ thủ',
    depthTag: 'Độ sâu 5 nước',
    summary: 'Độ sâu 5 nước, Alpha-Beta kết hợp khai, trung, tàn cuộc.',
    capabilities: 'Alpha-Beta + Bảng thế cờ · Khai cuộc chuẩn · Chuyển pha Trung–Tàn cuộc',
  },
  {
    level: 3,
    name: 'Cấp 3 · Cao thủ',
    shortLabel: 'Cao thủ',
    depthTag: 'Độ sâu 7+ nước',
    summary: 'Độ sâu trên 6 nước, khai – trung – tàn cuộc chuyên sâu.',
    capabilities: 'Khai–Trung–Tàn chuyên sâu · Đánh giá SEE · Phối hợp Xe Pháo Mã sát cục',
  },
  {
    level: 4,
    name: 'Cấp 4 · Kiện tướng',
    shortLabel: 'Kiện tướng',
    depthTag: 'Độ sâu 10 nước',
    summary: 'Độ sâu trên 8 nước, PVS, Quiescence & Opening Book.',
    capabilities: 'PVS + Aspiration + LMR · Quiescence sâu · Thư viện Khai Cuộc Kiện Tướng',
  },
];

const TIME_OPTIONS = [
  { label: '10 phút', sec: 600 },
  { label: '15 phút', sec: 900 },
  { label: '30 phút', sec: 1800 },
  { label: 'Không giới hạn', sec: 0 },
];

const SELECTED_CARD_CLS =
  'bg-[#12332D] border-[#34D399] text-[#ECFDF5] shadow-[0_0_0_1px_rgba(52,211,153,0.32),0_4px_14px_rgba(52,211,153,0.12)]';
const UNSELECTED_CARD_CLS =
  'bg-[#091B18] border-[#1A3B34] text-[#94B8AE] hover:border-[#2C5E53] hover:text-[#ECFDF5]';
const PRIMARY_CTA_CLS =
  'bg-gradient-to-b from-[#059669] to-[#047857] hover:from-[#10B981] hover:to-[#059669] border border-[#34D399]/75 text-[#ECFDF5] [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] shadow-[0_6px_18px_rgba(4,120,87,0.42)]';
const ACTIVE_TAB_CLS =
  'bg-[#12332D] text-[#ECFDF5] border-t-2 border-t-[#34D399] shadow-[inset_0_1px_0_rgba(52,211,153,0.28)]';
const INACTIVE_TAB_CLS =
  'text-[#94B8AE] border-t-2 border-t-transparent hover:text-[#ECFDF5] hover:bg-[#0D2420]';

export const TitleLobby: React.FC<TitleLobbyProps> = ({
  initialTab = 'ai',
  initialJoinCode = '',
  muted,
  onToggleMute,
  onStartMatch,
  p2pStatus,
  p2pDetail,
  p2pRoomCode,
  p2pQrUrl,
  p2pTimeSec,
  p2pHostSide,
  onChangeP2PTimeSec,
  onChangeP2PHostSide,
  onCreateP2PRoom,
  onJoinP2PRoom,
  onCancelP2P,
}) => {
  const [tab, setTab] = useState<GameMode>(initialTab);
  const [aiLevel, setAiLevel] = useState<AILevel>(2);
  const [aiMenuOpen, setAiMenuOpen] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [playerSide, setPlayerSide] = useState<Side>('r');
  const [timeLimitSec, setTimeLimitSec] = useState<number>(900);
  const [rotateBlack, setRotateBlack] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [p2pSubTab, setP2pSubTab] = useState<'create' | 'join'>(
    initialJoinCode ? 'join' : 'create'
  );
  const [puzzleFilter, setPuzzleFilter] = useState<string>('all');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const aiDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aiMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        aiDropdownRef.current &&
        !aiDropdownRef.current.contains(e.target as Node)
      ) {
        setAiMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAiMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [aiMenuOpen]);

  const currentAiMeta =
    AI_LEVEL_META.find((a) => a.level === aiLevel) ?? AI_LEVEL_META[1];

  const filteredPuzzles =
    puzzleFilter === 'all'
      ? PUZZLES
      : PUZZLES.filter((p) => p.category === puzzleFilter);

  const handleCopyCode = async () => {
    if (!p2pRoomCode) return;
    try {
      await navigator.clipboard.writeText(p2pRoomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="relative w-full h-[100dvh] bg-[#061412] text-[#ECFDF5] flex flex-col overflow-hidden">
      {/* Subtle Deep Forest emerald & gold ambient depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(circle at 20% 16%, rgba(52,211,153,0.14), transparent 55%), radial-gradient(circle at 82% 84%, rgba(253,230,138,0.08), transparent 52%)',
        }}
      />

      {/* Compact Top Header */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-6 pt-[max(12px,env(safe-area-inset-top))] pb-3 border-b border-[#1A3B34] bg-[#091B18]/95">
        <div className="flex items-center gap-3">
          {/* Bespoke Xiangqi Seal SVG */}
          <svg
            viewBox="0 0 40 40"
            className="w-9 h-9 shrink-0 drop-shadow-md"
            aria-hidden="true"
          >
            <circle
              cx="20"
              cy="20"
              r="18"
              fill="#F5E4C3"
              stroke="#34D399"
              strokeWidth="1.8"
            />
            <circle
              cx="20"
              cy="20"
              r="14.5"
              fill="none"
              stroke="#B91C1C"
              strokeWidth="1.2"
            />
            <text
              x="20"
              y="22"
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#B91C1C"
              fontSize="18"
              fontWeight="900"
              className="font-hanzi"
            >
              帥
            </text>
          </svg>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#ECFDF5] leading-none">
              Kỳ Đạo
            </h1>
            <p className="text-xs text-[#94B8AE] mt-0.5">
              Cờ Tướng Chuyên Nghiệp
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0D2420] border border-[#1A3B34] text-[#FDE68A] hover:border-[#34D399] active:scale-95 transition-all"
        >
          {muted ? (
            <VolumeX className="w-5 h-5 text-[#94B8AE]" />
          ) : (
            <Volume2 className="w-5 h-5" />
          )}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 px-3 sm:px-6 py-3 sm:py-5 max-w-7xl w-full mx-auto overflow-hidden">
        {/* Left Showcase Column (Desktop / Large Screens) */}
        <section className="hidden lg:flex lg:col-span-5 flex-col justify-between rounded-2xl bg-[#0D2420] border border-[#1A3B34] p-7 overflow-hidden relative shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
          <div>
            <p className="text-xs tracking-widest uppercase text-[#34D399] font-medium">
              Sở Hà · Hán Giới
            </p>
            <h2 className="font-display text-4xl font-bold text-[#ECFDF5] mt-3 leading-tight text-balance">
              Đấu trí cùng Kiện Tướng & Kết nối P2P trực tiếp
            </h2>
            <p className="text-sm text-[#94B8AE] mt-4 leading-relaxed">
              Engine tính toán độc lập trên Web Worker với khai cuộc, trung cuộc và tàn cuộc bài bản, kết nối trực tiếp 2 điện thoại qua mã phòng hoặc QR.
            </p>
          </div>

          {/* Decorative Deep Forest Hardwood Board Silhouette SVG */}
          <div className="my-6 flex items-center justify-center">
            <svg
              viewBox="0 0 280 180"
              className="w-full max-w-[300px] drop-shadow-[0_14px_26px_rgba(0,0,0,0.55)]"
              aria-hidden="true"
            >
              {/* Thick outer pine frame */}
              <rect
                x="6"
                y="6"
                width="268"
                height="168"
                rx="12"
                fill="#0A1E1A"
                stroke="#24584D"
                strokeWidth="2"
              />
              {/* Inlaid cream gold trim line */}
              <rect
                x="11"
                y="11"
                width="258"
                height="158"
                rx="9"
                fill="none"
                stroke="#FDE68A"
                strokeOpacity="0.55"
                strokeWidth="0.9"
              />
              {/* Inner warm bamboo board */}
              <rect
                x="15"
                y="15"
                width="250"
                height="150"
                rx="6"
                fill="#D8BA84"
                stroke="#11302A"
                strokeWidth="1.5"
              />
              <rect
                x="26"
                y="24"
                width="228"
                height="132"
                fill="none"
                stroke="#2E2318"
                strokeWidth="1.4"
              />
              {[50, 76, 104, 130].map((y) => (
                <line
                  key={y}
                  x1="26"
                  y1={y}
                  x2="254"
                  y2={y}
                  stroke="#2E2318"
                  strokeWidth="1"
                />
              ))}
              {[54, 83, 111, 140, 169, 197, 226].map((x) => (
                <g key={x}>
                  <line
                    x1={x}
                    y1="24"
                    x2={x}
                    y2="76"
                    stroke="#2E2318"
                    strokeWidth="1"
                  />
                  <line
                    x1={x}
                    y1="104"
                    x2={x}
                    y2="156"
                    stroke="#2E2318"
                    strokeWidth="1"
                  />
                </g>
              ))}
              <line
                x1="111"
                y1="24"
                x2="169"
                y2="76"
                stroke="#2E2318"
                strokeWidth="1"
              />
              <line
                x1="169"
                y1="24"
                x2="111"
                y2="76"
                stroke="#2E2318"
                strokeWidth="1"
              />
              <line
                x1="111"
                y1="104"
                x2="169"
                y2="156"
                stroke="#2E2318"
                strokeWidth="1"
              />
              <line
                x1="169"
                y1="104"
                x2="111"
                y2="156"
                stroke="#2E2318"
                strokeWidth="1"
              />
              <text
                x="82"
                y="92"
                textAnchor="middle"
                fill="#2E2318"
                fontSize="14"
                fontWeight="700"
                className="font-hanzi"
              >
                楚 河
              </text>
              <text
                x="198"
                y="92"
                textAnchor="middle"
                fill="#2E2318"
                fontSize="14"
                fontWeight="700"
                className="font-hanzi"
              >
                漢 界
              </text>
              {/* Sample Pieces */}
              <g transform="translate(140,24)">
                <circle cx="1" cy="2" r="13" fill="rgba(6,20,18,0.35)" />
                <circle
                  r="13"
                  fill="#F6E6C9"
                  stroke="#854D27"
                  strokeWidth="1.5"
                />
                <text
                  y="5"
                  textAnchor="middle"
                  fill="#1E1B18"
                  fontSize="14"
                  fontWeight="900"
                  className="font-hanzi"
                >
                  將
                </text>
              </g>
              <g transform="translate(140,156)">
                <circle cx="1" cy="2" r="13" fill="rgba(6,20,18,0.35)" />
                <circle
                  r="13"
                  fill="#F6E6C9"
                  stroke="#854D27"
                  strokeWidth="1.5"
                />
                <text
                  y="5"
                  textAnchor="middle"
                  fill="#B91C1C"
                  fontSize="14"
                  fontWeight="900"
                  className="font-hanzi"
                >
                  帥
                </text>
              </g>
              <g transform="translate(140,130)">
                <circle cx="1" cy="2" r="13" fill="rgba(6,20,18,0.35)" />
                <circle
                  r="13"
                  fill="#F6E6C9"
                  stroke="#854D27"
                  strokeWidth="1.5"
                />
                <text
                  y="5"
                  textAnchor="middle"
                  fill="#B91C1C"
                  fontSize="14"
                  fontWeight="900"
                  className="font-hanzi"
                >
                  炮
                </text>
              </g>
              <g transform="translate(197,50)">
                <circle cx="1" cy="2" r="13" fill="rgba(6,20,18,0.35)" />
                <circle
                  r="13"
                  fill="#F6E6C9"
                  stroke="#854D27"
                  strokeWidth="1.5"
                />
                <text
                  y="5"
                  textAnchor="middle"
                  fill="#1E1B18"
                  fontSize="14"
                  fontWeight="900"
                  className="font-hanzi"
                >
                  馬
                </text>
              </g>
            </svg>
          </div>

          <div className="flex items-center justify-between text-xs text-[#94B8AE] border-t border-[#1A3B34] pt-4">
            <span>Luật Cờ Tướng Quốc Tế</span>
            <span aria-hidden="true">·</span>
            <span>Máy Kiện Tướng</span>
            <span aria-hidden="true">·</span>
            <span>WebRTC P2P</span>
          </div>
        </section>

        {/* Right Interactive Mode Configurator */}
        <section className="flex-1 min-h-0 lg:col-span-7 flex flex-col bg-[#0D2420] border border-[#1A3B34] rounded-2xl overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.45)]">
          {/* 4-Mode Segmented Navigation Bar */}
          <div className="grid grid-cols-4 gap-1 p-1.5 bg-[#091B18] border-b border-[#1A3B34] shrink-0">
            <button
              type="button"
              onClick={() => setTab('ai')}
              className={`min-h-[46px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1.5 sm:px-2 py-1.5 rounded-xl text-[11px] sm:text-sm font-medium transition-all whitespace-nowrap ${
                tab === 'ai' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS
              }`}
            >
              <Cpu
                className={`w-4 h-4 shrink-0 ${
                  tab === 'ai' ? 'text-[#34D399]' : ''
                }`}
              />
              <span>Đấu với máy</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('local')}
              className={`min-h-[46px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                tab === 'local' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS
              }`}
            >
              <Users
                className={`w-4 h-4 shrink-0 ${
                  tab === 'local' ? 'text-[#34D399]' : ''
                }`}
              />
              <span>2 Người</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('p2p')}
              className={`min-h-[46px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                tab === 'p2p' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS
              }`}
            >
              <Smartphone
                className={`w-4 h-4 shrink-0 ${
                  tab === 'p2p' ? 'text-[#34D399]' : ''
                }`}
              />
              <span>Đấu P2P</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('puzzle')}
              className={`min-h-[46px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                tab === 'puzzle' ? ACTIVE_TAB_CLS : INACTIVE_TAB_CLS
              }`}
            >
              <Puzzle
                className={`w-4 h-4 shrink-0 ${
                  tab === 'puzzle' ? 'text-[#34D399]' : ''
                }`}
              />
              <span>Cờ Thế</span>
            </button>
          </div>

          {/* Scrollable Body for Selected Mode */}
          <div className="flex-1 min-h-0 overflow-y-auto wood-scroll p-4 sm:p-6">
            {tab === 'ai' && (
              <div className="space-y-4">
                {/* Consolidated Machine Difficulty Dropdown Selector */}
                <div ref={aiDropdownRef} className="relative">
                  <label
                    htmlFor="ai-mode-dropdown-btn"
                    className="block text-sm font-semibold text-[#ECFDF5] mb-2"
                  >
                    Lựa chọn chế độ máy
                  </label>
                  <button
                    id="ai-mode-dropdown-btn"
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={aiMenuOpen}
                    onClick={() => setAiMenuOpen((prev) => !prev)}
                    className={`w-full min-h-[64px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                      aiMenuOpen
                        ? 'bg-[#12332D] border-[#34D399] shadow-[0_0_0_1px_rgba(52,211,153,0.35)]'
                        : 'bg-[#091B18] border-[#1A3B34] hover:border-[#34D399]/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0" />
                          <span className="text-sm sm:text-base font-semibold text-[#ECFDF5] truncate">
                            {currentAiMeta.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-tabular text-[#FDE68A] shrink-0">
                          {currentAiMeta.depthTag}
                        </span>
                      </div>
                      <p className="text-xs text-[#94B8AE] mt-1 pl-4.5 truncate">
                        {currentAiMeta.summary}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-[#FDE68A] shrink-0 transition-transform duration-200 ${
                        aiMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {aiMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Lựa chọn chế độ máy"
                      className="mt-2 rounded-xl bg-[#091B18] border border-[#34D399]/60 shadow-[0_14px_34px_rgba(0,0,0,0.65)] overflow-hidden divide-y divide-[#1A3B34]"
                    >
                      {AI_LEVEL_META.map((item) => {
                        const active = aiLevel === item.level;
                        return (
                          <button
                            key={item.level}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setAiLevel(item.level);
                              setAiMenuOpen(false);
                            }}
                            className={`w-full min-h-[56px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                              active
                                ? 'bg-[#12332D] text-[#ECFDF5]'
                                : 'text-[#94B8AE] hover:bg-[#0D2420] hover:text-[#ECFDF5]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-[#ECFDF5]">
                                  {item.name}
                                </span>
                                <span className="text-[11px] font-mono-tabular text-[#34D399] shrink-0">
                                  {item.depthTag}
                                </span>
                              </div>
                              <div className="text-xs text-[#94B8AE] mt-0.5 leading-snug">
                                {item.summary}
                              </div>
                            </div>
                            {active && (
                              <Check className="w-4 h-4 text-[#34D399] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-2 px-3 py-2 rounded-lg bg-[#091B18]/75 border border-[#1A3B34] text-[11px] text-[#34D399]">
                    {currentAiMeta.capabilities}
                  </div>
                </div>

                {/* Side Selection & Time Control */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#ECFDF5] mb-2">
                      Chọn phe thi đấu
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPlayerSide('r')}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                          playerSide === 'r'
                            ? SELECTED_CARD_CLS
                            : UNSELECTED_CARD_CLS
                        }`}
                      >
                        <span className="font-hanzi text-base text-[#FB7185]">
                          帥
                        </span>
                        <span>Đỏ (Đi tiên)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayerSide('b')}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                          playerSide === 'b'
                            ? SELECTED_CARD_CLS
                            : UNSELECTED_CARD_CLS
                        }`}
                      >
                        <span className="font-hanzi text-base text-[#FDE68A]">
                          將
                        </span>
                        <span>Đen (Đi hậu)</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#ECFDF5] mb-2">
                      Thời gian ván đấu
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {TIME_OPTIONS.map((opt) => (
                        <button
                          key={opt.sec}
                          type="button"
                          onClick={() => setTimeLimitSec(opt.sec)}
                          className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                            timeLimitSec === opt.sec
                              ? SELECTED_CARD_CLS
                              : UNSELECTED_CARD_CLS
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Collapsible Standard Xiangqi Rules Card */}
                <div className="rounded-xl bg-[#091B18] border border-[#1A3B34] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setRulesOpen((v) => !v)}
                    aria-expanded={rulesOpen}
                    className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#12332D]/50 transition-colors"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-[#ECFDF5]">
                      <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
                      <span>Bộ Quy Tắc Thi Đấu Cờ Tướng Chuẩn Đã Kích Hoạt</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#94B8AE] shrink-0 transition-transform ${
                        rulesOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {rulesOpen && (
                    <div className="px-3.5 pb-3 pt-1 border-t border-[#1A3B34] space-y-1.5 text-xs text-[#94B8AE] leading-relaxed">
                      <p>
                        <strong className="text-[#ECFDF5]">1. Bí quân (Hết nước đi):</strong>{' '}
                        Bên không còn nước hợp lệ (dù không bị chiếu) bị xử THUA ngay, không hòa.
                      </p>
                      <p>
                        <strong className="text-[#ECFDF5]">2. Hòa hợp lệ:</strong>{' '}
                        Không đủ quân chiếu bí, đủ 50 nước (100 lượt) không ăn quân, hoặc lặp 3 lần nước chờ / lỗi tương đương.
                      </p>
                      <p>
                        <strong className="text-[#FB7185]">3. Cấm lặp lại lần 3:</strong>{' '}
                        Nghiêm cấm chiếu mãi, dọa hết mãi hoặc đuổi bắt mãi quân không có căn. Cảnh báo cấm đi; cố tình vi phạm xử THUA.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'local' && (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-[#091B18] border border-[#1A3B34]">
                  <h3 className="text-base font-semibold text-[#ECFDF5]">
                    Đấu 2 Người Trên Cùng 1 Máy
                  </h3>
                  <p className="text-xs sm:text-sm text-[#94B8AE] mt-1 leading-relaxed">
                    Hai kỳ thủ ngồi đối diện nhau và lần lượt đi quân trên cùng màn hình cảm ứng.
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#ECFDF5] mb-2">
                    Hướng chữ quân Đen
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRotateBlack(true)}
                      className={`min-h-[54px] p-3.5 rounded-xl border text-left transition-all ${
                        rotateBlack ? SELECTED_CARD_CLS : UNSELECTED_CARD_CLS
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#ECFDF5]">
                        Xoay ngược quân Đen 180°
                      </div>
                      <div className="text-xs text-[#94B8AE] mt-0.5">
                        Thuận tiện khi 2 người ngồi đối diện nhau
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateBlack(false)}
                      className={`min-h-[54px] p-3.5 rounded-xl border text-left transition-all ${
                        !rotateBlack ? SELECTED_CARD_CLS : UNSELECTED_CARD_CLS
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#ECFDF5]">
                        Giữ cùng chiều nhìn
                      </div>
                      <div className="text-xs text-[#94B8AE] mt-0.5">
                        Thuận tiện khi cùng nhìn từ một phía
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#ECFDF5] mb-2">
                    Đồng hồ thi đấu
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TIME_OPTIONS.map((opt) => (
                      <button
                        key={opt.sec}
                        type="button"
                        onClick={() => setTimeLimitSec(opt.sec)}
                        className={`min-h-[46px] px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                          timeLimitSec === opt.sec
                            ? SELECTED_CARD_CLS
                            : UNSELECTED_CARD_CLS
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'p2p' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#091B18] rounded-xl border border-[#1A3B34]">
                  <button
                    type="button"
                    onClick={() => setP2pSubTab('create')}
                    className={`min-h-[44px] rounded-lg text-sm font-semibold border transition-all ${
                      p2pSubTab === 'create'
                        ? SELECTED_CARD_CLS
                        : 'border-transparent text-[#94B8AE] hover:text-[#ECFDF5]'
                    }`}
                  >
                    Tạo Bàn Đấu
                  </button>
                  <button
                    type="button"
                    onClick={() => setP2pSubTab('join')}
                    className={`min-h-[44px] rounded-lg text-sm font-semibold border transition-all ${
                      p2pSubTab === 'join'
                        ? SELECTED_CARD_CLS
                        : 'border-transparent text-[#94B8AE] hover:text-[#ECFDF5]'
                    }`}
                  >
                    Vào Bàn Đấu
                  </button>
                </div>

                {p2pSubTab === 'create' ? (
                  <div className="space-y-4">
                    {!p2pRoomCode ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <h4 className="text-xs font-semibold text-[#94B8AE] mb-2">
                              Phe của bạn (Chủ phòng)
                            </h4>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => onChangeP2PHostSide('r')}
                                className={`min-h-[46px] rounded-xl border text-sm font-semibold transition-all ${
                                  p2pHostSide === 'r'
                                    ? SELECTED_CARD_CLS
                                    : UNSELECTED_CARD_CLS
                                }`}
                              >
                                Đỏ (Tiên)
                              </button>
                              <button
                                type="button"
                                onClick={() => onChangeP2PHostSide('b')}
                                className={`min-h-[46px] rounded-xl border text-sm font-semibold transition-all ${
                                  p2pHostSide === 'b'
                                    ? SELECTED_CARD_CLS
                                    : UNSELECTED_CARD_CLS
                                }`}
                              >
                                Đen (Hậu)
                              </button>
                            </div>
                          </div>

                          <div>
                            <h4 className="text-xs font-semibold text-[#94B8AE] mb-2">
                              Thời gian mỗi bên
                            </h4>
                            <div className="grid grid-cols-2 gap-2">
                              {TIME_OPTIONS.slice(0, 2).map((opt) => (
                                <button
                                  key={opt.sec}
                                  type="button"
                                  onClick={() => onChangeP2PTimeSec(opt.sec)}
                                  className={`min-h-[46px] rounded-xl border text-sm font-medium transition-all ${
                                    p2pTimeSec === opt.sec
                                      ? SELECTED_CARD_CLS
                                      : UNSELECTED_CARD_CLS
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={onCreateP2PRoom}
                          disabled={p2pStatus === 'CREATING'}
                          className={`w-full min-h-[48px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.99] ${PRIMARY_CTA_CLS}`}
                        >
                          <QrCode className="w-4 h-4" />
                          <span>
                            {p2pStatus === 'CREATING'
                              ? 'Đang tạo mã phòng...'
                              : 'Tạo Bàn Đấu P2P (Nhận Mã 4 Số & QR)'}
                          </span>
                        </button>
                      </>
                    ) : (
                      <div className="p-4 rounded-xl bg-[#091B18] border border-[#1A3B34] flex flex-col sm:flex-row items-center gap-5">
                        {p2pQrUrl && (
                          <img
                            src={p2pQrUrl}
                            alt={`Mã QR bàn đấu ${p2pRoomCode}`}
                            className="w-36 h-36 rounded-xl border-2 border-[#34D399] shrink-0 bg-[#ECFDF5]"
                          />
                        )}
                        <div className="flex-1 text-center sm:text-left space-y-2.5">
                          <div className="text-xs text-[#94B8AE]">
                            Mã phòng 4 số · Chia sẻ cho đối thủ
                          </div>
                          <div className="flex items-center justify-center sm:justify-start gap-3">
                            <span className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-[0.2em] text-[#FDE68A]">
                              {p2pRoomCode}
                            </span>
                            <button
                              type="button"
                              onClick={handleCopyCode}
                              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0D2420] border border-[#1A3B34] text-xs font-medium text-[#ECFDF5] hover:border-[#34D399]"
                            >
                              {copiedCode ? 'Đã chép' : 'Sao chép'}
                            </button>
                          </div>
                          <p className="text-xs text-[#94B8AE]">
                            {p2pDetail ||
                              'Đang chờ đối thủ quét QR hoặc nhập mã...'}
                          </p>
                          <button
                            type="button"
                            onClick={onCancelP2P}
                            className="min-h-[40px] px-4 py-1.5 rounded-lg border border-[#1A3B34] text-xs text-[#94B8AE] hover:text-[#ECFDF5]"
                          >
                            Hủy phòng
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4 p-4 rounded-xl bg-[#091B18] border border-[#1A3B34]">
                    <div>
                      <label
                        htmlFor="p2p-room-input"
                        className="block text-sm font-semibold text-[#ECFDF5] mb-2"
                      >
                        Nhập mã phòng 4 số từ máy đối thủ
                      </label>
                      <input
                        id="p2p-room-input"
                        type="tel"
                        inputMode="numeric"
                        maxLength={4}
                        value={joinCode}
                        onChange={(e) =>
                          setJoinCode(
                            e.target.value.replace(/\D/g, '').slice(0, 4)
                          )
                        }
                        placeholder="Ví dụ: 4829"
                        className="w-full min-h-[52px] px-4 rounded-xl bg-[#061412] border border-[#1A3B34] text-center font-mono-tabular text-2xl tracking-[0.35em] text-[#FDE68A] placeholder:text-[#5F8479] placeholder:tracking-normal placeholder:text-base focus:outline-none focus:border-[#34D399]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onJoinP2PRoom(joinCode)}
                      disabled={
                        joinCode.length !== 4 || p2pStatus === 'CONNECTING'
                      }
                      className={`w-full min-h-[48px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 disabled:shadow-none ${PRIMARY_CTA_CLS}`}
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${
                          p2pStatus === 'CONNECTING' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {p2pStatus === 'CONNECTING'
                          ? 'Đang kết nối WebRTC...'
                          : 'Kết Nối & Bắt Đầu'}
                      </span>
                    </button>
                  </div>
                )}

                {p2pStatus === 'ERROR' && p2pDetail && (
                  <div className="p-3 rounded-xl bg-[#3A121C] border border-[#FB7185]/60 text-xs text-[#FECDD3]">
                    {p2pDetail}
                  </div>
                )}
              </div>
            )}

            {tab === 'puzzle' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {[
                    { key: 'all', label: 'Tất cả' },
                    { key: 'Trung Cuộc Sát Chiêu', label: 'Trung cuộc' },
                    { key: 'Tàn Cuộc Kinh Điển', label: 'Tàn cuộc' },
                    { key: 'Cờ Thế Giang Hồ', label: 'Giang hồ' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setPuzzleFilter(f.key)}
                      className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-all ${
                        puzzleFilter === f.key
                          ? SELECTED_CARD_CLS
                          : UNSELECTED_CARD_CLS
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredPuzzles.map((p) => {
                    const redMovesCount = Math.ceil(
                      p.solutionSteps.filter((s) => s.side === 'r').length
                    );
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onStartMatch({
                            mode: 'puzzle',
                            aiLevel: 4,
                            playerSide: 'r',
                            timeLimitSec: 0,
                            rotateBlackPieces: false,
                            puzzle: p,
                          })
                        }
                        className="min-h-[92px] text-left p-3.5 rounded-xl bg-[#091B18] border border-[#1A3B34] hover:border-[#34D399] hover:bg-[#12332D] hover:shadow-[0_0_0_1px_rgba(52,211,153,0.3)] transition-all flex flex-col justify-between"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-[#ECFDF5]">
                            {p.title}
                          </span>
                          <span className="text-xs font-mono-tabular text-[#FDE68A] shrink-0">
                            {'★'.repeat(p.difficulty)}
                          </span>
                        </div>
                        <p className="text-xs text-[#94B8AE] mt-1 line-clamp-2">
                          {p.description}
                        </p>
                        <div className="text-[11px] text-[#34D399] mt-2">
                          {p.category} · Đỏ tiên thắng ({redMovesCount} nước)
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Primary Start CTA Footer for AI & Local Modes */}
          {(tab === 'ai' || tab === 'local') && (
            <div className="p-3 sm:p-4 bg-[#091B18] border-t border-[#1A3B34] shrink-0 pb-[max(12px,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() =>
                  onStartMatch({
                    mode: tab,
                    aiLevel,
                    playerSide: tab === 'local' ? 'r' : playerSide,
                    timeLimitSec,
                    rotateBlackPieces: tab === 'local' ? rotateBlack : false,
                  })
                }
                className={`w-full min-h-[50px] rounded-xl font-semibold text-base flex items-center justify-center gap-2.5 active:scale-[0.99] transition-all ${PRIMARY_CTA_CLS}`}
              >
                <Swords className="w-5 h-5" />
                <span>
                  {tab === 'ai'
                    ? `Vào Trận · ${currentAiMeta.name}`
                    : 'Bắt Đầu Ván Đấu 2 Người'}
                </span>
              </button>
            </div>
          )}

          {tab === 'puzzle' && (
            <div className="px-4 py-2.5 bg-[#091B18] border-t border-[#1A3B34] text-xs text-[#94B8AE] flex items-center justify-between shrink-0 pb-[max(10px,env(safe-area-inset-bottom))]">
              <span className="flex items-center gap-1.5">
                <Grid2x2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                Chạm thế cờ để giải · Xem từng bước lời giải trong nút Gợi ý
              </span>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
