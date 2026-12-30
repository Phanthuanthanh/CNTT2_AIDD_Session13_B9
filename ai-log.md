# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Triển khai S13 Bài 09 - Tách phần lịch ra file riêng trên dự án `starter-booking-app`: liệt kê các đường API và trường hợp chưa có test; chọn ít nhất 3 trường hợp viết test giữ hành vi hiện tại rồi commit trước khi refactor; tách các đường về lịch sang `server/bookings.js` mà không sửa file test; ghi lại hành vi lạ nếu có; so số test trước/sau, đọc danh sách file đổi; mở web kiểm tra đặt lịch, hủy một lịch và hủy một chuỗi lặp; hoàn thiện `answers.md`, `ai-log.md` và `evidence/`. | Agent sao chép `starter-booking-app` sang thư mục làm bài `ex09-booking-app`, khởi tạo Git với commit gốc `5df4933`, chạy `npm test` ghi nhận mốc 27/27 pass; rà soát toàn bộ 7 nhóm route trong `server/index.js`, chỉ ra các khoảng trống kiểm thử và 4 hành vi lạ. | Đọc đối chiếu từng route trong `server/index.js` với `tests/booking.api.test.js` và `tests/safety.api.test.js`, xác nhận các khoảng trống liệt kê đúng thực tế mã nguồn. |
| 2 | Bổ sung bộ characterization tests cho các trường hợp chưa có test (hành vi hiện tại) và commit trước khi refactor. | Agent tạo tệp `tests/bookings.characterization.test.js` gồm 6 test giữ hành vi hiện tại cho `GET /api/bookings`, `POST /api/bookings` lặp biên/trùng toàn bộ, `POST .../cancel` rỗng & hủy lại idempotent, `scope: 'following'` biên, `PATCH .../reschedule` JSON hỏng/rỗng & kiểm tra lưu bền vững, và fallback `404` / `GET /api/rooms` không có `date`; commit riêng tại `047b91a`. | Chạy `npm test` xác nhận tăng từ 27/27 lên 33/33 pass (4 suites), kiểm tra `git show --stat 047b91a` chỉ có 1 file test mới được thêm. |
| 3 | Tách toàn bộ các đường API về lịch sang `server/bookings.js`, giữ nguyên hành vi và không chỉnh sửa bất kỳ file test nào, sau đó commit và kiểm thử lại cả test tự động lẫn giao diện web. | Agent tạo `server/bookings.js` (`handleBookingRoutes` + 4 handler), rút gọn `server/index.js` từ 301 dòng còn 102 dòng, commit tại `662df9a`; chạy `npm test` (33/33 pass); chạy build và mở trình duyệt headless thật để thao tác đặt đơn, đặt chuỗi 3 tuần, hủy lịch đơn, hủy chuỗi lặp và reload xác minh, xuất 5 ảnh chụp màn hình và log vào `evidence/`. | Kiểm tra `git diff --name-status 047b91a..662df9a` xác nhận chỉ đổi `server/bookings.js` (A) và `server/index.js` (M), không chạm thư mục `tests/`; xem lại cả 5 ảnh chụp màn hình trong `evidence/` xác nhận trạng thái `Đã đặt` → `Đã hủy` đúng sau khi tải lại trang. |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì:
  1. Sau khi chạy `npm install`, npm tự động sửa nhẹ tệp `package-lock.json` trong working tree (`M package-lock.json`), làm phát sinh thay đổi ngoài phạm vi refactor nếu không để ý khi `git add .`.
  2. Trong lần chạy script kiểm thử trình duyệt headless để chụp ảnh `evidence/web-*.png`, quá trình dọn thư mục tạm Chrome trên Windows gặp lỗi `EBUSY` ở bước `finally` (`rmSync`) vì tiến trình Chrome nhả khóa file chậm hơn 300ms (dù toàn bộ thao tác web và 5 ảnh chụp đã hoàn tất thành công).
- Phát hiện bằng cách nào:
  1. Phát hiện qua lệnh `git status --short` ngay sau commit thêm test `047b91a`.
  2. Phát hiện khi đọc log chạy script kiểm thử web (`task-50.log`) và kiểm tra trực tiếp từng tệp ảnh PNG trong `evidence/`.
- Đã xử lý và kiểm lại ra sao:
  1. Chạy `git checkout -- package-lock.json` trước commit refactor `662df9a` để lịch sử git sạch, commit refactor chỉ chứa đúng 2 file `server/bookings.js` và `server/index.js`.
  2. Mở kiểm tra trực quan các ảnh `web-01` đến `web-05` trong `evidence/` cùng dữ liệu JSON thu được sau reload, xác nhận toàn bộ 5 ảnh đầy đủ, sắc nét và đúng quy tắc trong `AGENTS.md` (không ảnh hưởng đến mã nguồn hay repo bài nộp).
