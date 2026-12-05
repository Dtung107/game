import React from 'react';
import { Download, Smartphone, X, CheckCircle2, Github } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface ApkInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export const ApkInstallModal: React.FC<ApkInstallModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#131C16] border border-white/15 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-emerald-400 shrink-0" />
            <h2 id="apk-modal-title" className="font-arcade text-lg font-bold text-white">
              Cài đặt game lên điện thoại
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-300">
          {/* Option 1: Direct Standalone Web App (PWA) */}
          <div className="rounded-lg bg-[#0D140F] border border-white/10 p-3.5">
            <p className="font-semibold text-white">1. Cài trực tiếp (Chơi Offline độc lập)</p>
            <p className="mt-1 text-xs text-slate-400">
              Cài đặt ngay lên màn hình chính điện thoại Android/iPhone với biểu tượng riêng, chạy toàn màn hình không thanh trình duyệt.
            </p>

            {isInstalled ? (
              <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã cài đặt ở chế độ ứng dụng độc lập</span>
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={() => void install()}
                className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white transition-colors"
              >
                <Download className="w-4 h-4" />
                Cài đặt ngay lên màn hình chính
              </button>
            ) : isIOS ? (
              <p className="mt-2.5 text-xs text-amber-300">
                Trên Safari iPhone/iPad: Nhấn nút <strong>Chia sẻ (Share)</strong> ở thanh dưới cùng → chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong>.
              </p>
            ) : (
              <p className="mt-2.5 text-xs text-slate-400">
                Trên Chrome Android: Nhấn menu <strong>⋮</strong> góc trên phải → chọn <strong>Cài đặt ứng dụng / Thêm vào màn hình chính</strong>.
              </p>
            )}
          </div>

          {/* Option 2: GitHub -> APK via Capacitor Workflow */}
          <div className="rounded-lg bg-[#0D140F] border border-white/10 p-3.5">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Github className="w-4 h-4 text-amber-400 shrink-0" />
              <span>2. Xuất mã nguồn lên GitHub để tạo file APK</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Dự án đã cấu hình sẵn <code className="text-amber-300">capacitor.config.json</code> và workflow tự động <code className="text-amber-300">.github/workflows/build-apk.yml</code>:
            </p>
            <ol className="mt-2 space-y-1 text-xs text-slate-300 list-decimal list-inside">
              <li>Đẩy toàn bộ mã nguồn lên kho lưu trữ GitHub của bạn.</li>
              <li>Mở tab <strong>Actions</strong> → chạy workflow <strong>Build Android APK</strong>.</li>
              <li>Khi chạy xong, nhấn link tải trực tiếp <strong>Bomberman1985.apk</strong> ngay trong trang Summary hoặc mục <strong>Releases</strong> để cài lên điện thoại Android.</li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-lg bg-white/10 hover:bg-white/15 py-2.5 text-xs font-semibold text-white transition-colors"
        >
          Đóng
        </button>
      </div>
    </div>
  );
};
