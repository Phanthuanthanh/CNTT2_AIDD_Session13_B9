# Báo cáo bài làm — S13 Bài 09: Tách phần lịch ra file riêng

## 1. Danh sách đường API hiện có và các trường hợp chưa có test

Qua rà soát toàn bộ `server/index.js` và 3 bộ test gốc (`tests/booking.api.test.js`, `tests/safety.api.test.js`, `tests/date.test.js` — tổng 27 test), các đường API và khoảng trống kiểm thử như sau:

| STT | Method & Endpoint | Đã có test trong bộ gốc | Trường hợp chưa có test (test gaps) |
|---|---|---|---|
| 1 | `GET /api/health` | Trả `200 {ok: true}` | Không còn khoảng trống đáng kể |
| 2 | `GET /api/rooms` | Có `?date=YYYY-MM-DD` trả `bookedSlots` | **Chưa test** gọi không kèm `?date` (phải trả danh sách phòng **không có** trường `bookedSlots`) |
| 3 | `GET /api/bookings` | Lọc theo `?owner=Nam` | **Chưa test** gọi không kèm `?owner` (phải trả lịch của mọi chủ sở hữu theo thứ tự `date ASC, start_time ASC, id ASC`); **chưa test** `?owner=<không tồn tại>` trả `200 []` |
| 4 | `POST /api/bookings` | Tạo lịch đơn, trùng giờ `409`, payload lỗi `400`, JSON hỏng `400`, phòng/ngày không tồn tại `400`, lặp `weeks=1` (`400`), trùng một phần có/không `skipConflicts` | **Chưa test** `weeks > 12`, `weeks` không phải số nguyên (`2.5`, chuỗi `'3'`); **chưa test** tất cả tuần đều trùng (`availableDates.length === 0`) trả `409` ngay cả khi `skipConflicts: true`; **chưa test** `owner` chỉ gồm khoảng trắng |
| 5 | `PATCH /api/bookings/:id/cancel` và `POST /api/bookings/:id/cancel` | `PATCH` hủy đơn, `PATCH` hủy chuỗi (`scope: 'following'`), `404` không thấy id, `409` lịch đã qua/đang diễn ra, JSON hỏng `400` | **Chưa test** phương thức `POST .../cancel`; **chưa test** gửi body rỗng (mặc định `scope: 'single'`); **chưa test** hủy lại một lịch tương lai đã ở trạng thái `cancelled` (hiện trả `200` với `cancelledIds: []`); **chưa test** `scope: 'following'` khi toàn bộ buổi còn lại trong chuỗi đều đã qua (`409`); **chưa test** `scope: 'following'` trên lịch đơn (`seriesId === null`) |
| 6 | `PATCH /api/bookings/:id/reschedule` | `404`, giờ không hợp lệ `400`, lịch đã hủy `409`, lịch đã qua/đang diễn ra `409`, đổi sang giờ trống `200` (chỉ kiểm status), đổi đè lịch khác `409` | **Chưa test** JSON hỏng (`400` `'Dữ liệu không hợp lệ'`) và body rỗng (`400` `'Giờ kết thúc phải sau giờ bắt đầu'`); **chưa test** xác nhận đầy đủ payload JSON trả về `{ok: true, id, startTime, endTime}` và kiểm tra giờ mới được lưu vào `/api/bookings` cũng như phản ánh ở `/api/rooms?date=...` |
| 7 | Fallback `/api/*` không khớp route | Chưa có test | **Chưa test** route không hợp lệ như `DELETE /api/bookings/1` hoặc `PATCH /api/bookings/abc/cancel` trả `404 {error: 'Không tìm thấy'}` |

---

## 2. Các trường hợp đã chọn để bổ sung Characterization Tests (trước khi refactor)

Đã chọn **6 nhóm trường hợp** (vượt yêu cầu tối thiểu 3 trường hợp) và bổ sung vào tệp mới [`tests/bookings.characterization.test.js`](tests/bookings.characterization.test.js), sau đó commit trước khi refactor tại commit **`047b91a`**:

1. **`GET /api/bookings` không có `owner` & `owner` không tồn tại:** xác nhận trả về lịch của nhiều chủ sở hữu đúng thứ tự `date ASC, start_time ASC, id ASC`, và trả `200 []` khi không khớp `owner`.
2. **`POST /api/bookings` lặp hằng tuần ở biên và trùng toàn bộ:** xác nhận `weeks` là `13`, `2.5`, `'3'` trả `400`; khi mọi tuần đều có lịch chặn thì trả `409` (`Tất cả các tuần được chọn đều đã có lịch đặt`) kể cả khi `skipConflicts: true`.
3. **`POST /api/bookings/:id/cancel` với body rỗng & tính lũy đẳng (idempotent):** xác nhận phương thức `POST` không kèm body tự mặc định `scope = 'single'` và hủy lịch; gọi hủy lại lịch tương lai đã hủy trả `200` với `cancelledIds: []`.
4. **`PATCH /api/bookings/:id/cancel` với `scope: 'following'` ở 2 nhánh biên:** chuỗi toàn bộ buổi đã qua trả `409` (`Không thể hủy lịch đã bắt đầu hoặc đã qua`); lịch đơn (`seriesId = null`) vẫn hủy 1 lịch bình thường.
5. **`PATCH /api/bookings/:id/reschedule` với JSON hỏng/rỗng & kiểm tra lưu bền vững:** xác nhận JSON hỏng trả `400` (`Dữ liệu không hợp lệ`), body rỗng trả `400` (`Giờ kết thúc phải sau giờ bắt đầu`), và đổi giờ hợp lệ trả đúng `{ok: true, id, startTime, endTime}` đồng thời cập nhật trên `/api/bookings` và `/api/rooms?date=...`.
6. **Route không tồn tại & `GET /api/rooms` không có `?date`:** xác nhận `DELETE /api/bookings/1` và `PATCH /api/bookings/abc/cancel` trả `404 {error: 'Không tìm thấy'}`, và `GET /api/rooms` không có `?date` không đính kèm `bookedSlots`.

---

## 3. Tách phần lịch sang `server/bookings.js`

Tại commit **`662df9a`** (`refactor: extract booking API routes into server/bookings.js`):

- Tạo [`server/bookings.js`](server/bookings.js) chứa hàm điều phối `handleBookingRoutes(request, response, url, send)` và 4 hàm xử lý riêng biệt:
  - `listBookings` (`GET /api/bookings`)
  - `createBooking` (`POST /api/bookings`)
  - `cancelBooking` (`PATCH`/`POST /api/bookings/:id/cancel`)
  - `rescheduleBooking` (`PATCH /api/bookings/:id/reschedule`)
- Cập nhật [`server/index.js`](server/index.js) để chỉ giữ lại HTTP server, static frontend (`serveFrontend`), `/api/health`, `/api/rooms`, gọi `await handleBookingRoutes(request, response, url, send)`, và fallback `404`.
- **Không sửa bất kỳ file test nào** trong commit refactor (xem mục 5).

---

## 4. Các hành vi lạ / đáng chú ý phát hiện được (ghi lại, KHÔNG sửa trong commit refactor)

Tuân thủ quy tắc nghiệp vụ *"Thấy hành vi lạ thì ghi lại, không sửa trong commit refactor"*, các hành vi sau đã được giữ nguyên 100% và ghi nhận để xử lý ở task riêng nếu cần:

| STT | Endpoint | Hành vi hiện tại quan sát được | Ghi chú rủi ro / đề xuất sau này |
|---|---|---|---|
| 1 | `POST /api/bookings` | Cho phép tạo lịch ở ngày/giờ trong quá khứ (không kiểm `isBookingNotStarted`), và chỉ dùng `.trim()` khi kiểm tra rỗng (`isFilled`), còn giá trị lưu vào DB vẫn giữ nguyên khoảng trắng đầu/cuối. | Bộ test hiện có đang dựa vào việc tạo được lịch quá khứ để test nhánh `409` khi hủy/đổi giờ; nếu sau này siết chặt cần cập nhật test tạo fixture qua DB. |
| 2 | `PATCH/POST /api/bookings/:id/cancel` | Hủy một lịch **tương lai** đã ở trạng thái `cancelled` trả `200 {ok: true, ..., cancelledIds: []}` (idempotent), nhưng hủy một lịch **quá khứ** đã `cancelled` với `scope: 'single'` lại trả `409 'Không thể hủy lịch đã bắt đầu hoặc đã qua'`; còn với `scope: 'following'` mà mọi buổi đều đã `cancelled` (`candidates.length === 0`) lại trả `200` với `cancelledIds: []`. Ngoài ra giá trị `scope` lạ (vd. `'all'`) âm thầm rơi về `'single'`. | Chưa nhất quán giữa `single` và `following` khi gặp lịch đã hủy; nên thống nhất đặc tả ở task riêng. |
| 3 | `PATCH /api/bookings/:id/reschedule` | Chỉ kiểm tra lịch **hiện tại** chưa bắt đầu (`isBookingNotStarted(existing)`), không kiểm tra khung giờ **mới** (`startTime`) có rơi vào quá khứ trong cùng ngày hôm nay hay không. | Người dùng có thể đổi một lịch tối nay về khung giờ sáng nay đã qua; cần cân nhắc bổ sung check khi làm UI đổi giờ. |
| 4 | `POST /api/bookings` | Kiểm tra phòng bằng `Number(roomId) || 0`, nhưng lúc `INSERT` và kiểm tra `clashStmt` lại truyền thẳng `roomId` gốc (có thể là chuỗi `"1"` từ frontend). SQLite tự ép kiểu sang `INTEGER` nên hoạt động đúng, nhưng không đồng nhất kiểu dữ liệu. | Nên chuẩn hóa `const normalizedRoomId = Number(roomId)` ở một PR làm sạch riêng sau khi refactor xong. |

---

## 5. So sánh số test trước và sau & danh sách file thay đổi

### 5.1. So sánh kết quả `npm test`

| Giai đoạn | Commit | Số suite | Tổng số test | Pass | Fail | Minh chứng |
|---|---|---:|---:|---:|---:|---|
| 1. Mốc ban đầu (`starter-booking-app`) | `5df4933` | 3 | 27 | 27 | 0 | [evidence/test-01-baseline.txt](evidence/test-01-baseline.txt) |
| 2. Sau khi thêm characterization tests (trước refactor) | `047b91a` | 4 | 33 (+6) | 33 | 0 | [evidence/test-02-after-characterization.txt](evidence/test-02-after-characterization.txt) |
| 3. Sau khi tách `server/bookings.js` (không sửa file test) | `662df9a` | 4 | 33 (+0) | 33 | 0 | [evidence/test-03-after-refactor.txt](evidence/test-03-after-refactor.txt) |

### 5.2. Danh sách file thay đổi theo từng commit

Xem log đầy đủ tại [evidence/git-history-and-diff.txt](evidence/git-history-and-diff.txt):

- **Commit `047b91a` (`test: add characterization tests for booking API routes`):**
  - `A tests/bookings.characterization.test.js` (+274 dòng)
- **Commit `662df9a` (`refactor: extract booking API routes into server/bookings.js`):**
  - `A server/bookings.js` (+231 dòng)
  - `M server/index.js` (+3 / -202 dòng; giảm từ 301 dòng xuống 102 dòng)
  - **Số file trong `tests/` bị sửa khi refactor: 0 file.**

---

## 6. Kiểm thử trên giao diện web (sau refactor)

Đã build frontend (`npm run build`), chạy server thực tế (`node server/index.js` với CSDL sạch) và thực hiện trực tiếp trên trình duyệt web các luồng theo yêu cầu mục 4:

| STT | Kịch bản kiểm thử trên web | Kết quả quan sát được | Ảnh minh chứng |
|---|---|---|---|
| 1 | **Đặt một lịch đơn:** Phòng Sen, `"Họp kiểm thử đơn"`, ngày `05/04/2027`, `09:00–10:00` | Hiển thị thông báo xanh `"Đã đặt phòng"`, xuất hiện trên tab `Lịch của tôi` với trạng thái `Đã đặt` | [web-01-book-single.png](evidence/web-01-book-single.png) |
| 2 | **Đặt một chuỗi lặp hằng tuần:** Phòng Trúc, `"Họp chuỗi lặp 3 tuần"`, ngày `06/04/2027`, `14:00–15:00`, `Lặp hằng tuần`, `3` tuần | Hiển thị `"Đã đặt 3 buổi hằng tuần"`, tạo đủ 3 thẻ (`06/04/2027`, `13/04/2027`, `20/04/2027`) có nhãn `Lặp hằng tuần` | [web-02-book-recurring.png](evidence/web-02-book-recurring.png), [web-03-my-bookings-before-cancel.png](evidence/web-03-my-bookings-before-cancel.png) |
| 3 | **Hủy một lịch đơn:** Bấm `Hủy lịch` trên `"Họp kiểm thử đơn"` → hộp thoại xác nhận tiếng Việt → `Xác nhận hủy` | Thẻ đổi trạng thái thành `Đã hủy`, nút `Hủy lịch` biến mất; các lịch khác giữ nguyên `Đã đặt` | [web-04-cancel-single.png](evidence/web-04-cancel-single.png) |
| 4 | **Hủy một chuỗi lặp:** Bấm `Hủy lịch` trên buổi đầu tiên (`06/04/2027`) của `"Họp chuỗi lặp 3 tuần"` → chọn `Hủy các buổi còn lại` → tải lại trang (reload) | Cả 3 buổi (`06/04`, `13/04`, `20/04/2027`) đều đổi sang `Đã hủy` và vẫn giữ nguyên sau khi tải lại trang; 2 lịch mẫu ban đầu (`Họp nhóm tuần`, `Demo cho khách`) vẫn `Đã đặt` | [web-05-cancel-series.png](evidence/web-05-cancel-series.png) |
