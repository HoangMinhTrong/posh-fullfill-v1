# Bản đồ mã nguồn v1

Làm việc tại `~/Documents/posh-fullfill-v1`. Bản trong `Build Tool/posh-fulfill` là bản cũ. Dự án v2 phát triển riêng.

| Việc cần sửa | Điểm bắt đầu | Test liên quan trong tests/ |
| --- | --- | --- |
| Quét đơn, tải PDF, khôi phục lượt tải | extension/content.js, background.js | extension.test.js |
| Đọc listings.txt, giá, loại áo | extension/lister/listing-rules.js | lister.test.js, posh-auto.test.js |
| Giữ mẫu và xử lý tab đã đóng | extension/lister/reservations.js | lister.test.js |
| Chọn mẫu, đăng bài và bảng điều khiển | extension/lister/lister.js, posh-lib.js, dash.js, lister.html | lister.test.js, auto.test.js |
| Hội thoại, mẫu tin, trạng thái đơn | extension/inbox.js, msgkit.js, messages.js | extension.test.js |
| Offer, bundle, khách hàng, follow | extension/offers.js, bundles.js, shoppers.js, follow.js | auto.test.js, follow.test.js |
| Nhập file, đọc label, tách dòng đơn | app/src/files.ts, label.ts, rows.ts | app-rows.test.js |
| Nhận diện màu, mặt áo và zip | app/src/useOrderDetection.ts, colors.ts, fabric.ts, garment.ts | app-rows.test.js |
| Danh mục, cài đặt, giao diện | app/src/CatalogView.tsx, catalogFields.ts, SettingsView.tsx, FulfillUI.tsx | Build web và kiểm tra tab vừa sửa |
| Lưu đơn, dữ liệu dùng chung, Drive và Sheet | app/src/persist.ts, storage.ts, google.ts | app-rows.test.js cho phần chuẩn bị dòng |
| Gộp bundle trên Sheet và thử lại | app/src/sheetBundles.ts, google.ts | app-rows.test.js |
| Trùng đơn, kiểm tra vùng ghi, giao dịch Sheet | app/src/fulfillment.ts, google.ts | app-rows.test.js |
| Lọc, ghim cột, sửa hàng loạt và lịch sử | app/src/useOrders.ts, OrderTools.tsx, SheetHistory.tsx | app-rows.test.js và thử trên trình duyệt |
| Điều phối nhập đơn và ghi Google | app/src/App.tsx, hàm ingest và pushGoogle | Kiểm tra với dữ liệu thử |

## Khi thay đổi

- Chạy riêng một nhóm bằng `node --test tests/lister.test.js` hoặc thay tên file tương ứng. Chạy `npm run check` sau khi sửa và `npm run check:all` khi cần đối chiếu với công cụ ngoài.
- Extension nạp trực tiếp từ `extension/`. Khai báo script mới trong lister.html theo thứ tự phụ thuộc hoặc trong manifest.json nếu là content script. Giữ logic độc lập với DOM để Node có thể gọi trực tiếp.
- Khi đổi dữ liệu đơn, đối chiếu orders.json từ extension với PoshOrder trong app/src/types.ts và cách đọc trong App.tsx. Giữ khả năng đọc dữ liệu đã lưu.
- Cập nhật bảng này khi chuyển chức năng sang file khác. Giữ file cấu hình riêng, bản build và ZIP ngoài Git.
