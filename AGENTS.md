# Bàn giao trợ lý công việc Zalo

Bản phát triển của [sonvt8/zalo-agent](https://github.com/sonvt8/zalo-agent) kế thừa [vuhai0912/zalo-agent](https://github.com/vuhai0912/zalo-agent) theo MIT. Giữ LICENSE. Đây là fork công khai. Tài liệu của tác giả ở README, CLAUDE.md, docs/ và plans/ mô tả dự án gốc. Tiến độ riêng của trợ lý nằm tại [CHECKLIST.md](docs/assistant/CHECKLIST.md).

## Khi bắt đầu một phiên

1. Đọc [checklist và bàn giao](docs/assistant/CHECKLIST.md), nhất là mục đang làm và lần kiểm tra cuối. Đọc [nghiệp vụ](docs/assistant/SPEC.md) và [ca nghiệm thu](docs/assistant/ACCEPTANCE.md) ứng với mã việc.
2. Kiểm tra đúng thư mục bằng `git rev-parse --show-toplevel`, `git status -sb`, `git branch -vv` và `git log -5 --oneline`. Giữ nguyên mọi thay đổi chưa commit của người khác. Tránh làm trong bản ZIP, bản tạm hoặc repo của tác giả.
3. Từ `develop` đã cập nhật, tạo nhánh `feature/<ma>-<ten>` hoặc `fix/<ma>-<ten>`. Nếu đang tiếp tục công việc dở, kiểm tra nhánh ghi ở checklist trước. Xem [quy trình Git](docs/assistant/UPSTREAM.md) khi phát triển hoặc nhập tính năng từ tác giả.
4. Làm theo [hướng dẫn Docker](docs/assistant/OPERATIONS.md). Kiểm tra dữ liệu thử hiện đang dùng trước khi khởi động lại một bot đã đăng nhập. Thao tác với môi trường thật cần có phạm vi và người nhận đã được chủ dự án đồng ý.

## Giới hạn quan trọng

- [W31](docs/assistant/SPEC.md#sửa-và-hoàn-thành-w31) bỏ nhận và duyệt. Chỉ người giao sửa qua Trả lời, quản trị sửa nội dung trên web. Đủ kết quả là hoàn thành. W30 áp dụng [giao việc trực tiếp](docs/assistant/SPEC.md#giao-việc-trực-tiếp-w30). Không khôi phục nháp giao và cảm xúc từ các phiếu cũ. W29 đang [tạm dừng thử thật](docs/assistant/POLICY.md). Chỉ thử [soạn tin ngoại tuyến](docs/assistant/OPERATIONS.md#soạn-tin-ngoại-tuyến-w29) hoặc dùng dữ liệu giả trong môi trường cô lập. Không tự khởi động dịch vụ giữ phiên `zca-js`, quét QR, gọi AI thật hay chuyển sang Bot API. VPS chỉ dùng sau kiểm định và phê duyệt triển khai.
- Không đưa dữ liệu thật, khóa, ảnh QR, cookie, mật khẩu, UID, tên phòng ban, log hội thoại hoặc tệp sao lưu lên GitHub. Không in `.env.dev`, `docker inspect` toàn bộ hay kết quả `docker compose config` chứa bí mật. Dùng `config --quiet`. Mã nội bộ cần giữ kín phải ở kho riêng tư trước lần push đầu tiên.
- Kiểm thử mặc định dùng dữ liệu giả, API giả, DB tạm. Gọi `setupTestEnv()` trước khi import động module mở DB. Không gửi tin thật khi chạy test.
- Ưu tiên đặt nghiệp vụ mới trong `src/work-items/` và giữ điểm nối với tác giả nhỏ. Kiểm quyền bằng ID từ sự kiện Zalo ở phía máy chủ. Lưu trạng thái vào DB. AI chỉ hỗ trợ diễn giải. Không dùng lịch nhắn, bộ nhớ AI hoặc nội dung trích dẫn để cấp quyền.
- Giữ giới hạn gửi, chống gửi trùng, tách nhóm và tài khoản. Nếu thiếu người nhận hoặc mốc thời gian rõ ràng, gửi mẫu để người dùng nhập lại cả lệnh. Không tự bật lưu hội thoại thụ động.

## Khi kết thúc một phiên

Chạy test phù hợp và kiểm tra `git diff --check`. Rà soát các tệp sắp commit. Cập nhật đúng dòng trong checklist, thêm bằng chứng, lỗi còn lại và hành động kế tiếp. Phân biệt test giả lập, kiểm thử Zalo thật và nghiệm thu VPS. Bàn giao nhánh và commit chính xác. Không tự phê duyệt production.
