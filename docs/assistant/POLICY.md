# W29 · Đánh giá trợ lý công việc và chính sách Zalo

Đối chiếu ngày 28/12/2026 trên mã W28 [e16ab77](https://github.com/sonvt8/zalo-agent/commit/e16ab77) và tài liệu công khai. [Checklist](CHECKLIST.md) · [Thử nghiệm](ACCEPTANCE.md#a29) · [Vận hành](OPERATIONS.md#phiên-zalo-web-và-nhịp-gửi-w28)

**Bản thử W29** · [Tệp soạn tin dùng trên máy](SOAN-TIN.html) · [Cách mở và thử ba mẫu](OPERATIONS.md#soạn-tin-ngoại-tuyến-w29). Mở tệp bằng trình duyệt, chọn **Điền ví dụ → Duyệt tin → Sao chép tin** rồi thử dán vào trình soạn thảo. Giữ Docker ở trạng thái dừng.

## Kết luận cho người vận hành

Giữ dừng kết nối tài khoản cá nhân qua `zca-js`. Không tìm thấy bằng chứng Zalo đã chấp thuận cách kết nối của dự án. Điều 4.7 áp dụng ngay ở khâu đăng nhập và sử dụng dịch vụ. Việc chỉ giao việc nội bộ, có sự đồng ý trong nhóm, tắt AI, đợi lâu hơn hay duyệt tin bằng tay trước khi chương trình gửi đều chưa giải quyết được vấn đề này. Không có căn cứ quy kết một tài khoản cụ thể bị hạn chế vì thời gian phản hồi.

Chủ dự án chưa chọn Zalo Bot API. Giữ nguyên quyết định đó. Có thể tiếp tục thử nghiệp vụ bằng dữ liệu giả hoặc soạn tin cục bộ để người có quyền tự xem lại và tự gửi qua ứng dụng chính thức trong phạm vi được phép. Công cụ soạn tin không cần biết tài khoản, không đọc tin nhắn, không điều khiển ứng dụng Zalo và không cần khóa AI. Không dùng khi tài khoản đang bị hạn chế để tìm cách tiếp tục gửi.

## Điều gì đã được xác minh

| Nguồn công khai | Nội dung liên quan | Hệ quả với dự án |
|---|---|---|
| [Thỏa thuận sử dụng dịch vụ Zalo](https://zalo.vn/dieukhoan/), bản hiển thị cập nhật 28/08/2026, Điều 4.7 | Cấm đăng nhập và sử dụng dịch vụ qua phần mềm tương thích của bên thứ ba hoặc hệ thống không do Zalo phát triển, cấp quyền hoặc chấp thuận | Cần xác nhận quyền sử dụng cho đúng phương thức và phạm vi nhóm trước khi vận hành. Quét QR thành công chỉ chứng minh đã xác thực tài khoản |
| Cùng thỏa thuận, Điều 4.2, 4.10, 4.11 | Liên quan đến chuyển dữ liệu cho bên thứ ba, quyền đối với thông tin, bí mật kinh doanh và hành vi gây phiền | Rà quyền xử lý riêng với dữ liệu công ty, nhất là trích dẫn do người khác viết. Không tự suy ra quyền chuyển dữ liệu từ quyền xem trong nhóm |
| Cùng thỏa thuận, Điều 4.12, 5.7 và 14.1 | Lần lượt đề cập đến lạm dụng sản phẩm từ AI do Zalo triển khai, dữ liệu trong hệ thống AI của Zalo và kiểm duyệt nội dung công khai | Các mục này không xác lập lệnh cấm chung đối với mọi câu chữ do AI hỗ trợ, cũng không cấp phép kết nối hay chuyển nội dung nhóm cho mô hình bên ngoài |
| [Chính sách cộng đồng](https://help.zalo.me/huong-dan/chuyen-muc/chinh-sach-cong-dong-zalo/), các mục Nội dung rác, Tính chính danh và giả mạo, Quyền riêng tư và bảo mật | Có quy định về tần suất cao cả khi thực hiện thủ công và tự động, về giả mạo và dữ liệu cá nhân | Chỉ gửi thông tin cần thiết, nêu rõ vai trò trợ lý, tránh lặp và không giả danh. Chưa thấy ngưỡng giây hay số tin bảo đảm an toàn cho trường hợp này |
| [Tài khoản bị tạm thời vô hiệu hóa](https://help.zalo.me/huong-dan/chuyen-muc/quan-ly-tai-khoan-zalo/loi-thuong-gap/tai-khoan-zalo-bi-tam-thoi-vo-hieu-hoa/) | Zalo liệt kê công cụ bên thứ ba không do Zalo phát hành ở nhóm lý do liên quan đến tài khoản tự động, cùng nhiều lý do khác | Tình trạng vô hiệu hóa tạm thời cần được phân biệt với các loại hạn chế khác. Chỉ xử lý theo thông báo và kênh hỗ trợ chính thức |

## Đường đi của một lệnh trong W28

1. **Phiên hoạt động ngay cả khi không có lệnh.** [Zalo client](../../src/zalo/zalo-client.ts) đăng nhập QR hoặc dùng thông tin đã lưu. [Quản lý tài khoản](../../src/zalo/account-manager.ts) gắn kết nối nhận sự kiện và có thể khởi động hồ sơ đang bật khi chạy backend. Chặn tin gửi ở cuối luồng vẫn để phần đăng nhập hoạt động.
2. **Lọc trước khi xử lý.** [Bộ định tuyến](../../src/zalo/incoming-message-router.ts) kiểm tra hồ sơ, nhóm, quyền và mention bot đầu tin. Khi chấp nhận, nó có thể gửi biên nhận, ghi thông tin liên hệ và hoạt động nhóm, truy vấn tên nhóm. Tin công việc đi theo nhánh riêng, bỏ qua luồng hội thoại AI chung. Tắt lưu thụ động vẫn còn các bản ghi nghiệp vụ, liên hệ và tham chiếu.
3. **Diễn giải và kiểm tra.** [Router công việc](../../src/work-items/router.ts) ưu tiên lệnh chuẩn, rồi [tiếng Việt tự nhiên](../../src/work-items/natural.ts). Một số lệnh mơ hồ có thể gửi chữ lệnh và trích dẫn đến mô hình. [Mã phân tích](../../src/work-items/interpret.ts) thay mention đã xác thực trong lệnh bằng nhãn và kiểm tra cấu trúc đầu ra. Tên, email, số điện thoại, đường dẫn hoặc thông tin nhạy cảm viết tự do vẫn có thể còn trong văn bản.
4. **Nhà cung cấp thứ hai là một lần chia sẻ dữ liệu nữa.** [AI client](../../src/work-items/ai-client.ts) có thể gửi cùng nội dung đến nhà cung cấp dự phòng khi gặp một số lỗi và cấu hình cho phép. Cờ `zero_data_retention` và `store: false` là yêu cầu kỹ thuật. Cần xác minh chính sách, hợp đồng và quyền chuyển dữ liệu với từng nhà cung cấp.
5. **Ghi trước khi trả lời.** [Kho việc](../../src/work-items/store.ts) có thể ghi nháp, việc, sự kiện và người nhận trước khi gửi. [Hàng đợi W28](../../src/middleware/rate-limiter.ts) giãn lượt gửi chung theo tài khoản. Khi mất kết nối, một việc đã ghi có thể chưa có thông báo đến nhóm. Không giao lại cho đến khi đối chiếu.
6. **Các luồng khác.** [Lịch công việc](../../src/work-items/scheduler.ts) có thể tạo bản tin 08:00 kể cả khi không có việc. [Lấy bù](../../src/zalo/offline-replay/lay-bu-cho-account.ts) có thể xử lý lại tin cũ đủ điều kiện sau khi nối lại. [Sự kiện bạn bè](../../src/zalo/friend-event-handler.ts) có đường ghi và truy vấn hồ sơ riêng. Cần kiểm tra các luồng này độc lập với tính năng AI.

[Sáu sự kiện giả lập](ACCEPTANCE.md#a29) cho thấy có biên nhận ngay cả với tin trợ giúp bị lặp và email giả trong trích dẫn đi vào cả hai yêu cầu AI khi chuyển dự phòng. Đây là hành vi quan sát trong môi trường cô lập. Không có bằng chứng từ phép thử này về nội dung đã chuyển trong bất kỳ phiên thật nào.

## Những việc cần kiểm định trước khi cân nhắc kết nối

Đây là các tiêu chí đề xuất. Chưa phê duyệt thay đổi chính sách nhóm, nhà cung cấp, lịch hay triển khai.

- [ ] **Quyền kết nối.** Ghi nhận căn cứ chấp thuận của nền tảng cho đúng loại tài khoản, loại nhóm và quyền gửi. Không kiểm thử lại bằng tài khoản thật trong thời gian chờ. Chỉ dùng dữ liệu giả và môi trường cách ly.
- [ ] **Dữ liệu tối thiểu.** Mặc định xử lý tại máy trong môi trường thử. Nếu cần AI ngoài, tách quyền cho chữ lệnh, trích dẫn và từng nhà cung cấp theo nhóm. Khi chưa rõ quyền, yêu cầu người giao nhập phần còn thiếu. Không chuyển dự phòng khi quyền chỉ bao gồm nhà cung cấp đầu.
- [ ] **Thông báo minh bạch.** Nêu rõ chức năng trợ lý, loại dữ liệu và cách yêu cầu sửa hoặc xóa. Xác định thời hạn lưu cho nháp, nội dung việc, kết quả, liên hệ, nhật ký và bản sao lưu. Xác nhận với người phụ trách dữ liệu của công ty.
- [ ] **Giảm làm phiền.** Đề xuất tắt báo cáo rỗng, gộp nội dung trùng và kiểm tra việc còn hiệu lực trước khi nhắc. Giữ nguyên lịch W28 cho đến khi có quyết định. Không coi trần gửi chủ động là trần cho mọi phản hồi.
- [ ] **Kiểm thử lỗi.** Kiểm tra khi quyền thay đổi trong lúc đang diễn giải, trích dẫn chứa dữ liệu cá nhân, bản tin đến chậm, nhận lặp, nhiều nhóm, mất phiên sau khi ghi DB. Chứng minh không có lưu hay gửi vượt phạm vi.
- [ ] **Kiểm thử ngoại tuyến.** Tách hoàn toàn dữ liệu mẫu khỏi phiên thật, dịch vụ Zalo và khóa của doanh nghiệp. Không dựa vào một công tắc tắt gửi để tuyên bố hệ thống đã ngắt mọi kết nối.

## Mẫu yêu cầu hỗ trợ

Theo Điều 13.1 và 14.3, có thể yêu cầu xem xét lại và hỏi rõ phạm vi được phép qua [Zalo Hỗ Trợ](https://help.zalo.me/lien-he/), `feedback@zalo.me` hoặc OA hỗ trợ chính thức. Xem [quy trình khiếu nại](https://help.zalo.me/huong-dan/chuyen-muc/zalo-cong-viec/quy-trinh-tiep-nhan-va-xu-ly-khieu-nai/). Chỉ cung cấp thông tin xác minh cần thiết qua kênh chính thức. Không gửi OTP, QR, cookie, khóa hoặc nội dung nhóm.

> Kính gửi bộ phận hỗ trợ Zalo, tài khoản của tôi bị hạn chế từ [thời điểm]. Tôi đã dừng thử nghiệm trợ lý quản lý việc nội bộ có sử dụng thư viện bên thứ ba để đăng nhập và phản hồi trong nhóm. Nhờ Zalo xác nhận loại hạn chế, lý do nếu có thể cung cấp, quy trình xác minh và cách yêu cầu xem xét lại. Xin cho biết công ty có thể xin chấp thuận cho cơ chế trợ lý trong nhóm hiện có hay không, bao gồm nhận lệnh khi được gọi tên và nhắc hạn. Tôi sẽ tiếp tục giữ dừng kết nối trong thời gian chờ hướng dẫn.
