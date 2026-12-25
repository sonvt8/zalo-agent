# Vận hành máy phát triển và chuẩn bị VPS

[Checklist](CHECKLIST.md) · [Nghiệp vụ](SPEC.md) · [Kiểm định](ACCEPTANCE.md) · [Cập nhật](UPSTREAM.md)

## Khởi động trên máy cá nhân

Docker Desktop dùng Linux containers, Compose v2.22 trở lên và Node.js 24. Chạy các lệnh ở gốc bản clone của fork. Nếu mới clone, thiết lập Git theo [UPSTREAM.md](UPSTREAM.md) trước.

```sh
node ops/assistant/init-dev.mjs
docker compose -f compose.dev.yaml config --quiet
docker compose -f compose.dev.yaml up -d --build --wait bot
docker compose -f compose.dev.yaml ps
```

- Mở [dashboard](http://127.0.0.1:3900) trên máy chạy Docker. [Health](http://127.0.0.1:3900/api/health) trả `{"ok":true}` khi HTTP hoạt động. Xác nhận kết nối Zalo riêng ở Accounts.
- Lấy mật khẩu lần đầu từ dòng `DASHBOARD_PASSWORD` trong tệp cục bộ `.env.dev`. Đổi trên dashboard sẽ ưu tiên giá trị lưu trong DB. Trình khởi tạo không ghi đè tệp cũ. Giữ riêng tệp này và hạn chế quyền đọc trên Windows. Không gửi tệp qua chat hoặc chụp màn hình.
- Giữ nguyên `CREDENTIALS_ENCRYPTION_KEY` khi dùng lại volume. Nếu mất khóa, không tạo khóa thay thế rồi kỳ vọng đọc được các phiên cũ. Khi cần phục hồi phải dùng khóa khớp bản sao lưu.
- Nếu cổng 3900 bận, đặt `$env:ASSISTANT_DEV_PORT='3910'` trong PowerShell trước khi chạy Compose và mở cổng đã chọn. Mặc định chỉ lắng nghe trên loopback máy chủ.
- Dịch vụ phát triển dùng chung Dockerfile với production, chạy bản biên dịch. Project `zalo-assistant-dev` có volume riêng cho `/data`. Container không tự khởi động lại sau khi thoát. Mỗi lần cập nhật mã chạy lại lệnh `up -d --build --wait bot`. Có thể dùng `docker compose -f compose.dev.yaml watch bot` để tự build lại khi sửa các đường dẫn được theo dõi. Tránh watch khi đang thử phiên Zalo thật vì rebuild gây ngắt kết nối.
- Dừng tạm bằng `docker compose -f compose.dev.yaml stop bot`. Gỡ container và giữ dữ liệu bằng `docker compose -f compose.dev.yaml down`. Tránh `down -v` vì sẽ xóa volume.
- Nếu lỗi, kiểm tra trạng thái Docker, cổng, log cục bộ `docker compose -f compose.dev.yaml logs --tail 50 bot` và quyền ghi volume. Che UID, nội dung tin, token và thông tin nội bộ trước khi chia sẻ.

## Kiểm thử cô lập

```sh
docker compose -f compose.dev.yaml run --rm --build check
```

Lệnh build stage `deps` dùng lockfile, sau đó chạy `pnpm typecheck` và `pnpm test`. Bước build cần truy cập kho gói khi chưa có cache. Container chạy test không có mạng ngoài, không gắn volume bot hoặc tệp cấu hình thật. Source được gắn chỉ đọc, evals được chép vào vùng tạm trong container để test ghi fixture. Không coi một lần bỏ qua test là đã chạy đạt. Xem tổng kết và mã thoát. Ví dụ chạy riêng hai nhóm test sau khi build check.

```sh
docker compose -f compose.dev.yaml run --rm check node --import tsx --test src/middleware/allowlist-filter.test.ts src/zalo/tin-tra-loi-lich-su.test.ts
```

Nếu thay đổi tệp phụ thuộc, luôn thêm `--build`. Nếu tác giả thêm test đọc tệp ở gốc, chỉ gắn đúng tệp vô hại mà test cần. Không gắn toàn bộ kho vì chứa `.env.dev`. Sau thay đổi nghiệp vụ, chạy thêm các ca trong [ACCEPTANCE.md](ACCEPTANCE.md).

## Tài khoản cá nhân thử nghiệm

Hồ sơ `pilot` nằm trong volume máy đã khởi tạo. Máy clone mới chưa có hồ sơ này. Một hồ sơ trống không tạo tài khoản Zalo tại nhà cung cấp.

1. Tại Accounts, chọn hồ sơ có sẵn hoặc thêm tài khoản **cá nhân** mã `pilot`. Để tắt. Kiểm tra đúng loại trước khi đăng nhập vì loại kênh không đổi được sau khi tạo.
2. Bật trả lời nhóm, bắt buộc @mention. Tắt nghe thụ động, tự kết bạn, tự thả cảm xúc và chỉ báo gõ. Chọn danh sách người được phép, ban đầu để trống. Hạn chế công cụ ngoài phạm vi thử nghiệm.
3. Bật **Chỉ dùng trong nhóm công việc** trong phần Sửa của tài khoản cá nhân. Để trống danh sách thì mọi nhóm và tin riêng bị chặn. Tài khoản cá nhân tạo mới trên dashboard mặc định áp dụng chế độ này. Tài khoản cũ dùng chế độ thông thường đến khi bật. Tắt chế độ sẽ quay lại bot đa dụng có thể nhận tin riêng và các nhóm khác.
4. Trong **Cấu hình → Nhà cung cấp** (`/tuning/providers`), chỉ cấu hình model và khóa đã được duyệt khi thử AI. Không dùng hội thoại thật làm mẫu. Lệnh đúng mẫu và lịch nhắc không cần AI. Trong chế độ công việc, bot bỏ qua tin thường, lưu thông tin người gọi và hoạt động của nhóm khi nhận lệnh.
5. Chỉ khi có người vận hành và nhóm thử được phép, dùng tài khoản Zalo dành riêng cho bot, vào Login QR rồi quét bằng ứng dụng Zalo trên điện thoại. Không chia sẻ ảnh QR hoặc cookie. Chỉ chạy một listener cho một tài khoản.
6. Giới hạn người thử bằng UID trong Allowlist. Bật tài khoản với danh sách nhóm còn trống, mở Sửa → Chọn nhóm từ Zalo, chọn đúng ID rồi lưu. Có thể nhập ID nhóm thủ công và bấm Thêm khi chưa kết nối. Tên nhóm có thể trùng. Thử tin không gọi, tin riêng, tin ở nhóm khác và tin có @mention thật trong nhóm thử. Theo dõi kết nối và tắt ngay nếu có phản hồi ngoài dự kiến.
7. Khi mất phiên, dừng listener trùng, kiểm tra cảnh báo tài khoản rồi đăng nhập lại có người giám sát. Không lặp đăng nhập hoặc gửi dồn. `zca-js` không chính thức, có rủi ro khóa tài khoản.

## Theo dõi tại máy phát triển

- Vào [Công việc](http://127.0.0.1:3900/work), chọn đúng tài khoản và ID nhóm. Dùng bộ lọc quá hạn, vướng mắc, đang mở, chờ duyệt, hoàn thành hoặc đã hủy. Bấm **Chi tiết** để xem người giao, người nhận, tiến độ, kết quả, lịch sử và các mốc nhắc. Dùng **Làm mới** sau thay đổi. Khi chưa có nhóm, trang dẫn về Accounts.
- Kiểm tra `SCHEDULER_ENABLED`, trạng thái kết nối, quyền trả lời, danh sách nhóm, UID và công tắc bot của hội thoại. Nhóm cần có ít nhất một lệnh hợp lệ để bot biết đúng hội thoại trước khi gửi chủ động. Dùng `@Bot trợ giúp` trong nhóm được phép khi bắt đầu kiểm định. Tránh dùng chung một hồ sơ với bot đa dụng. Lịch kiểu agent bị chặn trên hồ sơ công việc. Rà soát lịch gửi văn bản cũ vì chúng dùng chung hạn mức.
- Mặc định quét mỗi 30 giây. Hàng đợi chủ động giãn cách toàn cục 20 giây và còn có thời gian chờ của từng nhóm. Mốc thời gian là lúc đủ điều kiện gửi. Tin có thể tới muộn. Mặc định tối đa 10 tin chủ động mỗi nhóm mỗi ngày. Bot gom các nhắc cùng đợt trong giới hạn tin nhắn. Báo cáo sáng chiếm một suất riêng. Nếu bị chặn, kiểm tra trạng thái thay vì nâng trần.
- Mốc đến hạn mà chưa thể gửi có thể được xét lại trong chưa đầy 60 phút. Báo cáo sáng chỉ lên lịch trong khoảng 08:00 đến trước 09:00 tại Việt Nam. Nếu máy ngủ suốt khoảng này thì không có bản tin hôm đó. Trạng thái **Cần đối soát** nghĩa là có thể tin đã đến Zalo dù chưa nhận xác nhận. Kiểm tra trên điện thoại và đối chiếu mã, mốc, người nhận trước khi xử lý thủ công. Không tự đặt lại trạng thái. Nếu bị từ chối rõ ràng, hệ thống hoàn suất gửi và ghi **Zalo từ chối**.
- Bot lưu việc, người nhận, kết quả, nhật ký, mã chống trùng và lịch nhắc vào SQLite. Bản nháp hết hiệu lực sau 10 phút và được dọn khi quét hoặc tạo nháp tiếp theo. Gỡ quyền nhóm dừng truy cập và gửi. Dữ liệu trước đó vẫn còn, có thể xem lại nếu chọn lại nhóm. Xóa tài khoản sẽ xóa luôn phần dữ liệu công việc. Trước khi dùng dữ liệu công ty, thống nhất thời hạn lưu, quyền quản trị, bảo vệ volume và quy trình xóa với công ty.
- Khi thử thật, dùng [phiếu P03](PILOT.md). Chi tiết vận hành có thông tin nội bộ chỉ ghi trong hệ thống được phép của công ty. Không đưa ảnh màn hình thật lên fork.

## Diễn tập A12 với dữ liệu giả

Giữ image trước khi build phiên bản mới dưới một tag cục bộ riêng, ví dụ `docker image tag zalo-assistant-dev:local zalo-assistant-dev:before-upgrade`. Chọn tag chưa dùng. Bản trước cần hỗ trợ trường danh sách nhóm của W01. Sau khi build bản mới, chạy lệnh sau với tên image đã giữ.

```sh
node ops/assistant/rehearse-restore.mjs zalo-assistant-dev:before-upgrade zalo-assistant-dev:local
```

Script chỉ dùng image cục bộ, tự tạo hai volume có nhãn riêng và kiểm tra nhãn trước khi dọn. Không gắn volume đang chạy, không đọc `.env.dev`, không mở mạng hoặc khởi động listener. Lần lượt tạo tài khoản mẫu tắt ở bản cũ, nâng schema, tạo một việc hai người, đánh dấu một lần gửi chưa rõ, đóng DB, chép sang volume khác, kiểm tra tính toàn vẹn rồi mở lần lượt bằng bản mới, cũ và mới. `restoreMs` đo thời gian sao chép và kiểm tra lần đầu trên dữ liệu giả. Không dùng thời gian này để cam kết thời gian phục hồi của VPS.

## VPS sau nghiệm thu

**Chưa triển khai VPS.** Chỉ thực hiện sau khi các mục P trong [checklist](CHECKLIST.md) đủ bằng chứng và chủ dự án duyệt đợt triển khai. Dùng máy thử riêng trước khi áp dụng cho công ty.

1. Ghi tag/SHA đã duyệt, SHA đang chạy, định danh image cũ và schema DB. Chọn một phiên bản cụ thể, tránh tự kéo code mới khi chuẩn bị phát hành. Tạo môi trường độc lập, dùng `docker-compose.prod.yml` và project ổn định `zalo-assistant-prod`. Kiểm tra tên container cố định `zalo-agent`, tên image và cổng host chưa bị dịch vụ khác sử dụng.
2. Tạo `.env.production` từ `.env.production.example` trên máy chủ, giới hạn quyền đọc. Tạo khóa riêng và mật khẩu mạnh cho môi trường mới. Không dùng lại tệp dev. Khi nâng cấp phải giữ khóa production cũ. Dùng `DATA_DIR=/data`, không ghi đè host lắng nghe bên trong container. Đặt `ZALO_AGENT_DATA_DIR` trong `.env` của Compose nếu dùng thư mục host, đảm bảo UID 1001 ghi được.
3. Giữ dashboard sau HTTPS có giới hạn truy cập hoặc VPN. Nếu đặt sau proxy TLS, cấu hình proxy chuyển tiếp IP đúng và bật `DASHBOARD_BEHIND_PROXY=true`. Không công khai cổng 3900. Kiểm tra firewall, dung lượng đĩa và chính sách lưu log.
4. Trước thay đổi DB, dừng ghi rồi sao lưu toàn bộ `/data` gồm SQLite và tệp liên quan, lưu khóa tương ứng trong kho bí mật riêng. Mã hóa bản sao, kiểm tra khôi phục ở môi trường tách biệt không kết nối Zalo. Giữ image trước nâng cấp dưới tag khác vì Compose dùng `latest`.
5. Tại commit đã chốt, kiểm tra `docker compose -p zalo-assistant-prod -f docker-compose.prod.yml config --quiet`. Build bằng `docker compose -p zalo-assistant-prod -f docker-compose.prod.yml build`. Đối chiếu mã nguồn và build log. Cân nhắc các bước pull và prune trước khi dùng script deploy của tác giả.
6. Tắt tài khoản tương ứng ở dev trước khi bật production. Khi được duyệt chạy `docker compose -p zalo-assistant-prod -f docker-compose.prod.yml up -d --no-build --wait`. Kiểm tra health, đăng nhập, volume, listener, một nhóm thử, quyền và lịch đến hạn. Chỉ mở rộng sau khi đánh giá. Theo dõi lỗi gửi, việc nhắc trễ, lần ngắt kết nối và dung lượng.
7. Nếu nhắc sai người, rò dữ liệu, lỗi migration hoặc gửi trùng, dừng dịch vụ, giữ bằng chứng đã che dữ liệu. Phục hồi image của SHA trước và DB tương thích vào volume riêng, dùng khóa khớp. Kiểm tra tin đã gửi từ thời điểm backup để ngăn gửi lặp. Kiểm thử rồi mới mở lại từng nhóm và cập nhật nhật ký sự cố.
