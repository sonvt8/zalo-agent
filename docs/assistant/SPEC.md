# Trợ lý giao việc trong nhóm Zalo

[Checklist](CHECKLIST.md) · [Ca nghiệm thu](ACCEPTANCE.md) · [Vận hành](OPERATIONS.md)

**Phạm vi được chấp thuận** gồm tài khoản Zalo cá nhân chuyên dụng qua `zca-js`, gọi bot bằng mention, giao trực tiếp hoặc ghi nhận một mốc qua tin được trả lời, cập nhật tiến độ, nhắc đúng người và báo cáo. Phát triển trên máy cá nhân bằng Docker Compose, lên VPS sau kiểm định. Các lệnh dưới đây là đặc tả cần triển khai. Đối chiếu tiến độ thực tế trong checklist.

## Đối thoại dự kiến

Các tên và mã dưới đây là dữ liệu giả. Chọn người từ danh sách mention Zalo để có UID. Hiển thị hạn theo giờ Việt Nam.

| Thao tác | Ví dụ tin nhắn | Kết quả mong đợi |
|---|---|---|
| Giao trực tiếp | `@Bot giao @An @Bình \| Tổng hợp doanh thu \| 30/12/2026 17:00 \| Excel và phân tích` | Tạo một mã, hai người nhận, hạn và đầu ra. Phản hồi tóm tắt kèm lịch nhắc |
| Ghi mốc từ hội thoại | Trả lời tin “Hoàn thiện phụ lục” bằng `@Bot theo dõi @Hương \| 29/12 15h \| Bản đã ký` | Liên kết tin gốc cùng nhóm, người theo dõi và hạn. Nếu thiếu nội dung đáng tin cậy, hỏi lại |
| Tiếp nhận | `@Bot nhận #001` | Xác nhận phần việc của chính người gửi |
| Cập nhật | `@Bot tiến độ #001 70%` | Lưu tỷ lệ trong khoảng 0–100 và người cập nhật |
| Trở ngại | `@Bot vướng #001 thiếu số liệu` | Ghi lý do và hiển thị khi tổng hợp |
| Đề nghị đổi hạn | `@Bot gia hạn #001 31/12 17h` | Tạo đề nghị. Người có quyền duyệt mới thay đổi hạn và lịch nhắc |
| Nộp kết quả | `@Bot xong #001` kèm kết quả, liên kết hoặc trả lời tin chứa minh chứng | Ghi nhận kết quả của người gửi. Hỏi bổ sung nếu thiếu đầu ra bắt buộc |
| Nghiệm thu | `@Bot duyệt #001` | Người giao hoặc quản lý có quyền duyệt kết quả, ghi nhật ký và đóng việc đủ điều kiện |
| Tra cứu | `@Bot việc của tôi`, `@Bot quá hạn`, `@Bot báo cáo tuần` | Trả về dữ liệu theo quyền và phạm vi nhóm hiện tại |
| Chủ động | Nhắc trước hạn, đúng hạn, quá hạn và tổng hợp buổi sáng | Chỉ tag người còn việc. Gom nhiều việc cùng đợt, ghi kết quả gửi và phát hiện lỗi |

Mã đầy đủ ví dụ `#CV-001`, dạng rút gọn `#001` chỉ phân giải trong đúng tài khoản và nhóm. Tin nhắn thường hoặc chữ “@Bot” tự gõ thiếu metadata không kích hoạt lệnh. Loại UID bot ra khỏi người nhận, khử trùng UID, không đoán theo tên. Tin gốc dùng làm dữ liệu tham khảo, không thực thi câu lệnh nằm trong trích dẫn. Thiếu năm hoặc thời gian mơ hồ thì hiển thị ngày giờ đầy đủ để xác nhận. Không tự dời một mốc đã qua sang năm sau.

## Các quyết định còn chờ chốt trước khi lập trình quy tắc

| Mã | Mặc định đề xuất để viết ca thử | Cần xác nhận |
|---|---|---|
| D1 | Mỗi người có tiến độ và kết quả riêng. Đủ kết quả mới chờ duyệt chung | Có cần chế độ một người chính và nhiều người phối hợp không? |
| D2 | Người giao hoặc quản lý nhóm duyệt, trả lại, hủy và đổi hạn. Nhân viên chỉ cập nhật phần của mình | Nguồn xác minh quản lý và quyền ủy nhiệm |
| D3 | Nhắc trước 24h, trước 2h và khi đến hạn. Báo cáo lúc 08:00 giờ Việt Nam | Giờ làm việc, ngày nghỉ, tần suất quá hạn, nơi nhận và mức ưu tiên |
| D4 | Chỉ ghi nhận lệnh được gọi cùng phần tin gốc cần thiết. Nghe thụ động tắt | Thời gian giữ dữ liệu, loại bằng chứng, quyền gửi dữ liệu tới nhà cung cấp AI |

## Quy tắc dữ liệu và tích hợp

- Xác thực nhóm được bật, người gửi, quyền theo hành động và ID người được nhắc. Không coi tên hiển thị là định danh. Tách từng lệnh theo ID tin trước khi gộp hội thoại AI. Chống tạo trùng khi Zalo phát lại tin sau mất mạng.
- Ưu tiên parser cố định. Nếu dùng AI, chỉ lấy bản nháp có cấu trúc. Máy chủ kiểm tra người, hạn, quyền và dữ liệu trước khi ghi. Xác nhận thành công sau khi giao dịch DB đã hoàn tất. Lệnh chuẩn cần hoạt động khi AI không khả dụng.
- Mô hình đề xuất gồm việc, người được giao, kết quả, yêu cầu gia hạn, sự kiện thay đổi và hàng chờ nhắc. Lưu UID dưới dạng chuỗi, hạn UTC, hiển thị theo `Asia/Ho_Chi_Minh`. Mọi truy vấn theo tài khoản và nhóm. Khóa tạo duy nhất theo tài khoản, nhóm, ID tin gốc của **lệnh**. ID tin được trích dẫn là tham chiếu riêng.
- Trạng thái cơ bản gồm chờ tiếp nhận, đang làm, vướng, chờ duyệt, hoàn thành và đã hủy. Tính quá hạn từ hạn và trạng thái mở. Khi trả lại, giữ lịch sử lần nộp trước. Đề nghị gia hạn có mã riêng để tránh nhầm với duyệt kết quả.
- Trước khi gửi, đọc lại trạng thái và phiên bản hạn. Hủy nhắc cũ khi đổi hạn hoặc đóng việc. Khóa gửi theo việc, phiên bản hạn, mốc và người nhận. Không tự gửi lại khi chưa biết Zalo đã nhận hay chưa. Không nâng trần để che lỗi. Báo cáo dựa trên DB, có danh sách từng việc để đối chiếu.

## Điểm nối với mã nguồn hiện có

| Phần đang có | Điều cần giữ hoặc mở rộng |
|---|---|
| [Bộ đọc tin](../../src/zalo/zalo-message-parser.ts) và [trích dẫn](../../src/zalo/zalo-reply-quote-in.ts) | `mentionsMe`, `rawData.mentions`, `trichDan` có thể dùng cho lệnh mới. Khi tắt lưu thụ động có thể thiếu bản gốc trong DB |
| [Router](../../src/zalo/incoming-message-router.ts) và [bộ lọc](../../src/middleware/allowlist-filter.ts) | Thêm kiểm tra nhóm sớm trước khi lưu nội dung, xử lý lệnh sau khi xác thực và trước hàng đợi AI. Kiểm tra cả [đường lấy tin lỡ](../../src/zalo/offline-replay/) |
| [SQLite](../../src/conversation/database.ts) | Tách bảng nghiệp vụ và migration sang module riêng. Lịch `scheduled_jobs` chỉ quản lý lịch thực thi |
| [Lệnh lịch](../../src/agent/tools/schedule-task-actions.ts) | Sửa/hủy lịch hiện ràng buộc theo cuộc trò chuyện. Không dùng thay quyền người giao việc |
| [Công cụ tag](../../src/agent/tools/tool-catalog-action.ts) và [đường gửi lịch](../../src/scheduler/scheduled-job-send.ts) | Lượt theo lịch tắt `tag_member`. Bổ sung gửi mention có cấu trúc qua đường kiểm soát và đếm tin. Mặc định 20 lịch bật và 10 tin chủ động/ngày mỗi cuộc trò chuyện |
| [Máy chủ dashboard](../../src/server/dashboard-server.ts) và [giao diện](../../web/src/) | Bổ sung API và màn hình công việc theo quyền. Không lấy quyền thao tác từ nội dung do AI tạo |
