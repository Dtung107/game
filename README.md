# Kỳ Đạo — Cờ Tướng Đỉnh Cao (Android APK + Web)

Ứng dụng Cờ Tướng chuyên nghiệp viết bằng React, TypeScript, HTML5 Canvas, Web Worker AI (4 cấp độ), WebRTC P2P (PeerJS) và Web Audio API, đã cấu hình sẵn Capacitor để đóng gói thành file `.apk` độc lập trên GitHub Actions.

## Cách build file APK tự động trên GitHub

1. Đẩy toàn bộ mã nguồn dự án này lên repository GitHub của bạn (nhánh `main` hoặc `master`).
2. Truy cập tab **Actions** trên GitHub → chọn workflow **Build Android APK** (tự động chạy khi push code, hoặc bấm **Run workflow** để chạy thủ công).
3. Sau khi workflow hoàn tất, tải file **`KyDao-CoTuong-debug.apk`** trong mục **Artifacts** ở cuối trang run để cài trực tiếp lên điện thoại Android.

### Ký APK bản Release (Tùy chọn)
Nếu muốn xuất bản APK Release có chữ ký riêng, hãy thêm 4 Repository Secrets trong GitHub (**Settings → Secrets and variables → Actions**):
- `ANDROID_KEYSTORE_BASE64`: Chuỗi base64 của file `.jks` / `.keystore`
- `ANDROID_KEYSTORE_PASSWORD`: Mật khẩu keystore
- `ANDROID_KEY_ALIAS`: Tên alias
- `ANDROID_KEY_PASSWORD`: Mật khẩu key

## Phát triển cục bộ

```bash
npm install
npm run dev       # Chạy bản web trên cổng 3000
npm run cap:sync  # Build web và đồng bộ vào thư mục android/
```

## Thuật toán máy (nâng cấp)

- Mọi cấp độ đều tuân theo ba giai đoạn **khai cuộc → trung cuộc → tàn cuộc** (xem `src/xiangqi/aiCore.ts`).
- Khai cuộc: dùng sách khai cuộc ở cả 4 cấp (cấp thấp chọn ngẫu nhiên rộng, cấp cao bám nước trọng số cao); ngoài sách thì hàm đánh giá thưởng ra quân (Xe rời góc, Mã ra quân), phạt Tướng đi lạc, Mã dạt biên, xung tốt quá sớm.
- Trung cuộc: cơ động Xe/Mã, Pháo có ngòi, Không đầu pháo, tấn công cung Tướng, sức phòng thủ Sĩ Tượng.
- Tàn cuộc: quân tấn công áp sát Tướng, Tốt qua sông, nhận biết thế hòa lý thuyết, tự động tìm sâu hơn khi còn ít quân.
- Tìm kiếm: alpha-beta, bảng băm, null-move, LMR, futility, IID, tìm yên tĩnh, nhận diện lặp thế theo toàn bộ lịch sử ván.
