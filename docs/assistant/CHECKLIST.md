# Tiến độ trợ lý công việc Zalo

**Cập nhật 25/12/2026 · Đã dựng môi trường phát triển · Chưa nghiệm thu sản phẩm**

[Hướng dẫn cho AI](../../AGENTS.md) · [Nghiệp vụ](SPEC.md) · [Git và cập nhật](UPSTREAM.md) · [Docker và VPS](OPERATIONS.md) · [Ma trận kiểm thử](ACCEPTANCE.md)

## Bàn giao gần nhất

| Mục | Trạng thái |
|---|---|
| Nhánh tiếp tục | `develop`. Xem `git status -sb` và `git log -5 --oneline` để lấy SHA hiện hành |
| Nguồn tác giả đã nhập | [1c674e1 ngày 15/12/2026](https://github.com/vuhai0912/zalo-agent/commit/1c674e14fda7748fef7e5662f5c1c84d406619d3) |
| Đang làm | Đã có phạm vi nhóm W01. D1 và D2 đã chốt trong SPEC |
| Bắt đầu tiếp | **W02** quyền theo người giao và người nhận trong từng nhóm. Kiểm tra A02 |
| Có thể làm bằng dữ liệu giả | W02, phần parser của W03 và mô hình dữ liệu sơ bộ. Chưa cần đăng nhập Zalo |
| Phụ thuộc bên ngoài | Chốt D3–D4 cho các quy tắc liên quan. Đăng nhập QR và cấu hình nhà cung cấp AI khi thử thật. VPS chờ kiểm định |
| Cảnh báo | `schedule_task` hiện là lịch gửi, chưa quản lý việc. Các lệnh mới chưa hoạt động. Đã giới hạn nhóm trên hồ sơ thử, chưa tự động tag theo lịch |

## F — Nền tảng

- [x] **F01** Tạo fork công khai đúng chủ sở hữu, giữ lịch sử MIT và thiết lập origin/upstream. Kiểm tra GitHub xác nhận parent `vuhai0912/zalo-agent`.
- [x] **F02** Tách develop khỏi mã gốc. Thêm công cụ kiểm tra và chuẩn bị merge. Đã diễn tập từ mốc 2dc09de qua 60 commit đến 1c674e1 trong bản sao, dừng trước commit và hủy merge thành công.
- [x] **F03** Dựng Compose cục bộ, bí mật riêng, DB trong volume và dashboard loopback. Kiểm tra HTTP 200, API chưa đăng nhập 401, đăng nhập và đăng xuất thành công.
- [x] **F04** Kiểm tra hồ sơ cá nhân thử trên máy khởi tạo, tắt listener, tắt nghe thụ động, yêu cầu mention, danh sách người được phép trống. Tạo lại container giữ cấu hình. Chưa kết nối tài khoản thật.
- [x] **F05** Cố định đồng hồ dữ liệu mẫu cho test trích dẫn. Chạy typecheck và bộ test trong container tách biệt. Xem nhật ký bên dưới.
- [x] **F06** Đưa vào kho hướng dẫn AI, đặc tả, vận hành, quy trình nhận cập nhật, checklist và tiêu chí kiểm định.

## W — Nghiệp vụ cần xây dựng

Đánh dấu sau khi có test và bằng chứng trên nhánh tích hợp. Đặt nhánh đang làm, tên người hoặc AI thực hiện, phần còn vướng và bước tiếp theo ở mục bàn giao trên cùng.

- [x] **W01** Giới hạn theo tài khoản và nhóm được bật. Kiểm tra mention thật, bỏ lệnh ngoài nhóm, xử lý trước khi lưu nội dung, cả đường phát lại. A01.
- [ ] **W02** Phân quyền theo UID người giao và người nhận của từng việc trong nhóm. A02, A11.
- [ ] **W03** Phân tích cú pháp giao, nhiều người nhận, hạn giờ Việt Nam, đầu ra, hỏi lại khi mơ hồ. A03, A05.
- [ ] **W04** Tạo bảng và migration SQLite, mã việc theo nhóm, chống trùng, giao dịch và nhật ký. Cần W01, D1. A02, A03, A12.
- [ ] **W05** Nối lệnh giao và theo dõi vào router. Trích dẫn an toàn khi tắt nghe thụ động, xác nhận và hỏi lại. Cần W01–W04, D4. A03–A05.
- [ ] **W06** Nhận việc, tiến độ, báo vướng, nộp kết quả, duyệt, trả lại, gia hạn, hủy. Cần W05, D1–D2. A06–A07.
- [ ] **W07** Nhắc việc theo trạng thái, tag đúng UID qua đường gửi có giới hạn, gom tin, chống trùng, xử lý mất mạng. Cần W06, D3. A08–A09.
- [ ] **W08** Việc cá nhân, việc quá hạn, báo cáo tuần, báo cáo định kỳ theo phạm vi. Cần W06–W07, D3. A10.
- [ ] **W09** API và giao diện quản lý việc, bộ lọc, lịch sử thao tác, bảo vệ dữ liệu. Cần W02, W06, D4. A11.
- [ ] **W10** Diễn giải câu tự nhiên nếu cần, xác nhận trước thao tác mơ hồ, chạy được lệnh chuẩn khi AI lỗi. Cần W05 và D4. A04–A05.

## P — Kiểm định và phát hành

- [ ] **P01** Chốt D1–D4, mô hình quyền, cấu hình ít quyền và chính sách bảo mật. Ghi quyết định vào SPEC.
- [ ] **P02** Đạt A01–A12 trên ứng viên phát hành cụ thể. Ghi kết quả test, SHA, lỗi tồn và ngoại lệ được duyệt.
- [ ] **P03** Chuẩn bị nhóm thử, chủ tài khoản quét QR, chạy Z01–Z03 có giám sát. Xác nhận không nhắn sai nhóm và không gửi lặp.
- [ ] **P04** Diễn tập VPS thử, HTTPS, volume, backup, khôi phục DB và quay lại image trước. Ghi thời gian khôi phục và người chịu trách nhiệm.
- [ ] **P05** Chủ dự án phê duyệt phiên bản. Ghi tag, SHA, kế hoạch triển khai và phương án quay lui.
- [ ] **P06** Sau phê duyệt, chuyển một listener sang VPS, xác minh trên nhóm thử rồi mở dần. Ghi sự cố và kết quả sau triển khai.

## Nhật ký kiểm tra

| Ngày | Mốc | Kết quả và bằng chứng |
|---|---|---|
| 25/12/2026 | `0238e82` | Cố định giờ nhận trong test lịch sử trích dẫn theo dữ liệu mẫu. Không đổi quy tắc xử lý thời gian trong sản phẩm |
| 25/12/2026 | `47f7897` | Node 24, Docker Compose v2.40.3. Typecheck backend và web đạt. 3.730 ca, 3.720 đạt, 0 lỗi, 10 bỏ qua do thiếu mẫu HEIC và yt-dlp trong stage test. Kiểm thử mạng giả lập, chưa đo Zalo thật |
| 25/12/2026 | `47f7897` | Build, tạo lại container và kiểm tra đăng nhập trên loopback thành công. `node ops/assistant/upstream.mjs` báo 0 commit chưa nhập |
| 25/12/2026 | W01 | 8 ca A01 giả lập đạt, tổng 3.728 đạt, 0 lỗi, 10 bỏ qua. Dashboard kiểm tra quyền và hồ sơ thử sau khi nâng cấp. Chưa kết nối Zalo. |

## Mẫu bàn giao cho phiên sau

```text
Ngày và người thực hiện
Nhánh, commit, mã việc
Đã thay đổi gì và vì sao
Môi trường, lệnh hoặc mã ca, số đạt / lỗi / bỏ qua
Việc đang dở, tệp liên quan, trở ngại, quyết định chờ xác nhận
Hành động nhỏ nhất tiếp theo và điều kiện hoàn thành
```

Khi đổi yêu cầu, sửa SPEC và ca nghiệm thu liên quan trong cùng thay đổi. Chỉ ghi dữ liệu giả và bằng chứng đã loại thông tin nhạy cảm. Trước khi bắt đầu phiên mới kiểm tra lịch sử Git của checklist để tránh dựa vào bản cũ.
