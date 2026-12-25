# Phiếu kiểm định nhóm Zalo thử

[Checklist](CHECKLIST.md) · [Cú pháp](SPEC.md) · [Vận hành](OPERATIONS.md) · [Kiểm thử](ACCEPTANCE.md)

**Chưa thực hiện trên tài khoản thật.** Phiếu này dùng cho P03. Mọi tên, mã việc, thời điểm bên dưới đều là ví dụ. Không lưu UID, tên công ty, cookie hoặc QR trong tài liệu công khai.

## Trước khi kết nối

- [ ] Xác định SHA ứng viên, tình trạng container, người giám sát, một nhóm thử riêng, hai người nhận, một người giao và thời gian thử. Chỉ dùng dữ liệu giả và người đồng ý nhận tin. Rà soát nguy cơ khóa tài khoản do `zca-js`.
- [ ] Dùng tài khoản cá nhân chuyên dụng. Xác nhận chỉ có một listener. Chọn **Chỉ dùng trong nhóm công việc**, bắt buộc mention, tắt lưu thụ động, giữ nhóm trống, giới hạn UID, tắt tự kết bạn và kiểm tra không có lịch gửi cũ.
- [ ] Chủ tài khoản quét QR tại máy qua dashboard. Không gửi QR qua chat. Xác nhận kết nối, bật đúng tài khoản và chọn đúng ID nhóm có đồng thuận theo [hướng dẫn](OPERATIONS.md). Thử lệnh chuẩn trước khi cấu hình AI.
- [ ] Đảm bảo máy không ngủ trong thời gian hẹn, giờ máy chính xác và còn suất tin chủ động. Ghi dữ liệu đối chiếu ở nơi nội bộ.

## Z01 · Nhận lệnh và giới hạn nhóm

- [ ] Gửi chữ bình thường, chữ tự gõ giống @Bot và tin riêng. Bot phải im lặng. Thử nhóm thứ hai chỉ khi nhóm đó cũng đồng ý thử, giữ nhóm này ngoài danh sách. Kiểm tra không có lịch sử thụ động.
- [ ] Chọn bot thật trong danh sách gợi ý Zalo, gửi `@Bot trợ giúp`. Đối chiếu đúng nhóm trong dashboard.
- [ ] Đặt hạn đầy đủ theo giờ Việt Nam ở tương lai. Gửi `@Bot giao @An @Bình | Rà soát hợp đồng mẫu | 30/12/2027 17:00 | PDF`. Đối chiếu một mã việc và hai UID trên dashboard. Thay mã trong các lệnh sau bằng mã thực tế.
- [ ] Trả lời một tin có nội dung mẫu bằng `@Bot theo dõi @An | 30/12/2027 18:00 | Bản ký`. Người khác thử xác nhận phải bị từ chối. Chính người gọi dùng mã trong 10 phút. Thử thêm câu tự do chỉ khi được phép dùng nhà cung cấp AI.

## Z02 · Nộp, duyệt và nhắc

- [ ] An gửi `@Bot nhận #001`, `@Bot tiến độ #001 70%` và `@Bot xong #001 báo cáo A`. Bình gửi `@Bot vướng #001 thiếu số liệu`. Thử duyệt sớm, phải bị từ chối.
- [ ] Chọn mốc đến hạn đủ gần để giám sát. Kiểm tra chỉ Bình được tag thật trên điện thoại. Muốn thử mốc 2 giờ hoặc 24 giờ, tạo việc từ trước mốc đó và theo dõi qua đúng thời gian thực. Không thay đổi đồng hồ máy đang chạy bot.
- [ ] Bình nộp riêng, người khác thử duyệt phải bị từ chối. Người giao trả lại có lý do, cả hai nộp lại rồi người giao duyệt. Xác nhận đủ lịch sử và không nhắc sau đóng.
- [ ] Dùng việc khác để thử đề nghị gia hạn, từ chối rồi duyệt hạn mới, đối chiếu mốc cũ bị hủy trước khi đến giờ. Hủy một việc chưa đóng và kiểm tra không còn nhắc.

## Z03 · Báo cáo và kết nối lại

- [ ] Trước 08:00 chuẩn bị một việc mở quá hạn, một việc chờ duyệt và một việc đóng. Kiểm tra bản tin chỉ đếm hai việc chưa đóng, trong đó một việc quá hạn. So sánh với `@Bot quá hạn`, `@Bot việc của tôi`, `@Bot báo cáo tuần` và dashboard. Tính theo tuần Việt Nam.
- [ ] Thử ngắt kết nối có giám sát rồi nối lại. Kiểm tra không tạo trùng, không nhắc lặp và không gửi bù hàng loạt. Đối soát mọi trạng thái không rõ. Kết thúc bằng cách tắt hồ sơ thử, kiểm tra listener đã dừng và gỡ nhóm khỏi phạm vi khi không còn dùng.
- [ ] Ghi kết quả từng bước, mốc giờ, SHA, số tin thực nhận, lỗi và người xác nhận vào biên bản nội bộ. Chỉ ghi kết quả đã ẩn thông tin vào checklist.

**Dừng ngay** nếu sai nhóm, sai người, gửi trùng, lộ dữ liệu hoặc Zalo cảnh báo. Tắt tài khoản trên dashboard. Nếu không truy cập được, dùng `docker compose -f compose.dev.yaml stop bot`. Giữ volume và bằng chứng. Chỉ tiếp tục sau khi xác định nguyên nhân và kiểm thử lại.
