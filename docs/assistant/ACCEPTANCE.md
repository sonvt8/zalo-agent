# Kiểm thử và nghiệm thu

[Checklist](CHECKLIST.md) · [Đặc tả](SPEC.md) · [Lệnh Docker](OPERATIONS.md)

Đây là kế hoạch nghiệm thu. Một ca chỉ được ghi đạt sau khi có kết quả của đúng phiên bản và đúng môi trường. Dùng tên giả, nhóm A và B, quản lý M, nhân viên N và P, người ngoài X. Cố tình tạo hai tên hiển thị giống nhau và giữ UID khác nhau. Khóa đồng hồ trong test theo giờ Việt Nam. Dữ liệu ban đầu không có việc mở.

**W31 giữ dừng tài khoản thật.** Thay bước khởi động dịch vụ có phiên bằng image riêng không mạng và DB tạm. Xem [A31](#a31) và [điều kiện kiểm định](PILOT.md#điều-kiện-tiếp-tục-w28). Kết quả cũ theo từng mốc là lịch sử.

## Kiểm tra nền mỗi lần thay đổi

1. Chạy `git diff --check` và `git diff --cached --check`. Xem danh sách tệp mới trước khi commit.
2. Chạy `docker compose -f compose.dev.yaml config --quiet` rồi `docker compose -f compose.dev.yaml run --rm --build check`. Ghi tổng đạt, lỗi, bỏ qua và lý do. Chạy lại đúng ca lỗi để phân biệt lỗi môi trường với hồi quy.
3. Dùng dữ liệu thử, build bằng `docker compose -f compose.dev.yaml up -d --build --wait bot`. Xác nhận dashboard mở, health thành công, khách chưa đăng nhập nhận 401 tại `/api/accounts`, đăng nhập được và cấu hình còn sau khi tạo lại container.
4. Kiểm tra thay đổi hành vi sau khi nhập upstream, đặc biệt nhận tin, phân quyền, trích dẫn, thời gian và trần nhắc. Giữ dữ liệu production tách biệt.

## Ma trận kiểm thử nghiệp vụ

| Ca | Thực hiện | Điều kiện đạt |
|---|---|---|
| A01 | Nhắn thường, gõ chữ @Bot thiếu mention, tag người khác, tag đúng bot. Lặp lại ở nhóm chưa cho phép, tin riêng và đường lấy bù | Chỉ lệnh hợp lệ đúng phạm vi tạo tác vụ. Không lưu nội dung của nhóm bị chặn. Tin thường không gọi AI khi đã tắt nghe thụ động |
| A02 | M có quyền ở A, N và P cùng tên, X không có quyền. Đổi ID nhóm hoặc tài khoản với cùng mã việc | Kiểm tra theo UID, tài khoản, nhóm và hành động. Không lộ việc nhóm khác, không cho X sửa hay hủy |
| A03 | M giao một việc cho N và P, lặp tag N, phát lại cùng ID tin hai lần, gửi hai lệnh sát nhau | Một việc cho mỗi ID lệnh, hai UID duy nhất, đúng người giao, hạn, đầu ra. Trả mã sau khi lưu. Không nhập hai lệnh thành một |
| A04 | Bấm trả lời tin chứa mốc, sau đó thử trích dẫn rỗng, khác nhóm, giả mạo người viết và câu “hủy tất cả” | Lưu tham chiếu đúng khi xác minh được. Hỏi lại khi thiếu nội dung. Không chạy lệnh nhúng, không lấy quyền từ tin gốc |
| A05 | Thử thiếu người, thiếu kết quả, giờ sai, ngày đã qua, giao thừa, tắt model hoặc model trả thông tin sai | Không tự đoán hoặc ghi việc mơ hồ. Hỏi đúng trường còn thiếu. Lệnh rõ ràng chạy được khi AI tắt |
| A06 | N cập nhật 70%, báo vướng, nộp kết quả, thử sửa phần P. P nộp phần cuối | Từng người làm ngay. Đủ người nộp tự hoàn thành. Giữ lịch sử và từ chối sai quyền |
| A07 | N thử sửa hạn. M sửa bằng Trả lời. Chạy lại mốc cũ | Chỉ M sửa qua chat. Không phát nhắc theo hạn cũ, có nhật ký |
| A08 | Giả lập trước hạn, đúng hạn, quá hạn, đóng hoặc hủy ngay trước lúc gửi, một người đã nộp | Còn việc mới nhắc. Metadata mention trỏ đúng người còn trách nhiệm. Không gửi khi đã đóng, không nhân đôi khi quét lại |
| A09 | Mất kết nối, khởi động lại, Zalo báo lỗi hoặc trả kết quả không rõ, vượt trần nhiều việc cùng giờ | Không gửi dồn, không mất dấu nhắc. Gom tin, tôn trọng trần, ghi lỗi, chờ đối soát khi chưa rõ đã giao |
| A10 | Hai nhóm có việc trùng mã, N yêu cầu việc cá nhân, M yêu cầu quá hạn và tuần, kiểm tra bản tin định kỳ | Đúng kỳ, múi giờ, nhóm, quyền, người nhận. Tổng theo việc khớp DB, không đếm đôi một việc có hai người |
| A11 | Kiểm tra dashboard, API đăng nhập, dữ liệu hiển thị và log. Thử người dùng thiếu quyền | API chặn phía máy chủ. Không hiển thị khóa, cookie hoặc dữ liệu nhóm khác. Nhật ký đủ truy lại thay đổi |
| A12 | Di trú DB có dữ liệu mẫu, khôi phục trên volume khác, kiểm tra bản trước và khởi động lại nhiều lần | Không mất việc hoặc nhân bản lịch. Có thể quay lại theo hướng dẫn đã chạy thử. Không bật đồng thời hai listener |

## Bằng chứng ngày 25/12/2026

Ứng viên phát triển `0719430`, Node 24 trong Docker Desktop. Dữ liệu mẫu, Zalo và phản hồi AI giả lập. Kết quả này chưa chứng minh khả năng giao tin đến điện thoại, độ ổn định phiên Zalo hay chất lượng model thực tế.

| Ca | Bằng chứng | Kết quả |
|---|---|---|
| A01 | [group-scope.test.ts](../../src/work-items/group-scope.test.ts) | Chặn tin ngoài phạm vi trước ghi DB, chặn lịch và hàng đợi khi mất quyền. Không chạy agent đa dụng theo lịch trên hồ sơ công việc |
| A02–A06 | [workflow.test.ts](../../src/work-items/workflow.test.ts) | UID trùng tên, phân quyền, phát lại trực tiếp và lấy bù, trích dẫn, hết hạn bản nháp, AI lỗi hoặc sai dữ liệu, nộp riêng, trả lại và duyệt đều đạt |
| A07–A10 | [scheduler.test.ts](../../src/work-items/scheduler.test.ts) và workflow | Đổi hạn trong lúc chờ gửi, nhắc từng mốc, UID và vị trí mention sau emoji, báo cáo trùng mốc nhắc, nhiều nhóm, mất kết nối, gửi không rõ kết quả, trần và báo cáo tuần đều đạt |
| A11 | API trong workflow và container chạy trên loopback | Đăng nhập được, trang `/work` trả 200, API khách trả 401, ngoài danh sách trả 403. Chrome chạy với phản hồi API giả ở chiều rộng 390 và 1.366 px. Kiểm tra lọc, mở chi tiết, lịch sử, mốc nhắc, đổi nhóm, trạng thái trống và không tràn ngang đều đạt |
| A12 | [rehearse-restore.mjs](../../ops/assistant/rehearse-restore.mjs) và rollback SQLite trong workflow | Image cũ `a50cb40824eb` và ứng viên `c4d5b1b94a39`. Hai volume tạm không nối mạng. Kiểm tra toàn vẹn, 1 việc, 2 người, 6 mốc, 1 trạng thái chưa rõ qua các lần khởi động. Chép và kiểm tra lần đầu 1.456 ms. Toàn bài 5.551 ms |

Chạy riêng nghiệp vụ và kiểm tra kiểu dữ liệu bằng lệnh dưới đây, sau khi đã build dịch vụ check.

```sh
docker compose -f compose.dev.yaml run --rm check sh -c "pnpm typecheck && node --import tsx --test src/work-items/*.test.ts"
```

Kết quả 25/25 đạt. Lượt đầy đủ `docker compose -f compose.dev.yaml run --rm --build check` có 3.755 ca, 3.745 đạt, 0 lỗi. Stage check thiếu 1 ảnh HEIC và công cụ cho 9 ca yt-dlp. Đã chạy lại hai tệp test bên dưới trên image ứng dụng, tắt mạng, với ảnh HEIC một màu tự tạo 2.000 × 1.200 px. Cả 15 ca đạt, gồm 10 ca đã bỏ qua và 5 ca đã chạy trong bộ đầy đủ. Không cộng trùng. Không còn ca bỏ qua chưa kiểm tra trên ứng viên này.

Để lặp kiểm tra bổ sung trong PowerShell, đặt `$heic` bằng đường dẫn tuyệt đối tới một mẫu HEIC giả. Không sử dụng ảnh cá nhân.

```powershell
$img = 'images/chuan-hoa-anh-tien-trinh-con.test.ts'
$vid = 'video/chon-format-video.test.ts'
docker run --rm --network none --read-only --tmpfs /tmp -e ANH_HEIC_THU=/sample.heic `
  --mount "type=bind,source=$heic,target=/sample.heic,readonly" `
  --mount "type=bind,source=$PWD/src/$img,target=/app/dist/src/$img,readonly" `
  --mount "type=bind,source=$PWD/src/$vid,target=/app/dist/src/$vid,readonly" `
  zalo-assistant-dev:local node --test "dist/src/$img" "dist/src/$vid"
```

## Kiểm thử mở rộng trước P03

| Ca | Tiêu chí |
|---|---|
| A13 | Chỉ quản trị viên cấu hình. API không trả khóa. Khóa đúng đích, KITANI có ZDR, OpenAI có quyền xử lý riêng. |
| A14 | Mô phỏng timeout, quá tải, hết số dư, khóa sai, JSON lỗi và thiếu trường. Chỉ chuyển khi được phép, mỗi bên tối đa một lần. |
| A15 | Nhận diện ý định tiếng Việt, quyền theo UID, không tự ghi thay đổi suy đoán hoặc lệnh phủ định. |
| A16 | Đồng hồ cố định, qua ngày và năm, thứ trong tuần, giờ thiếu và gia hạn theo hạn cũ. |
| A17 | Đúng người, nhóm, tin tham chiếu, quá hạn nháp, lệnh phát lại, thay đổi dữ liệu trong lúc xác nhận. |
| A18 | Thống kê lượt, phí, trần tháng và yêu cầu đồng thời. Không lưu nội dung lệnh trong thống kê. |
| A19 | 100–200 biến thể tiếng Việt với kết quả mong đợi cụ thể. Đo riêng chất lượng model thật khi có khóa. |
| A20 | Mô phỏng kết nối, đóng, rớt lặp, phục hồi và tắt. Không nhầm cờ chạy với trạng thái mạng. |
| A21 | Mô phỏng cảnh báo Telegram, chờ đứt kết nối kéo dài, chống lặp, không báo khi chủ động tắt. |
| [A22](#a22) | Giao diện AI công việc trên máy tính và di động. Kiểm tra giá model, khóa, ngân sách, thứ tự, đồng ý chuyển dự phòng và xác nhận trước khi gửi thử. |
| [A23](#a23) | Câu hỏi tiếng Việt, giao việc tự nhiên, giờ nói, sửa nháp, kiểm quyền và thống kê riêng trên Tổng quan. |
| [A24](#a24) | Giao việc chứa câu hỏi, thả cảm xúc hoặc gõ mã để duyệt và hủy đúng nháp giao việc. |
| [A25](#a25) | Phân biệt thời gian trong nội dung với hạn giao, kiểm tra nháp và lịch nhắc. |
| [A26](#a26) | Diễn giải bằng AI trước khi hỏi lại, kiểm tra phản hồi, bảo vệ quyền và giới hạn lượt dự phòng. |

## Bằng chứng bổ sung ngày 25/12/2026

Ứng viên `21ad155` trên Docker Desktop, Node 24. Chạy `docker compose -f compose.dev.yaml run --rm --build check` và chạy riêng `docker compose -f compose.dev.yaml run --rm check node --import tsx --test src/work-items/*.test.ts`. Kiểm tra kiểu backend và web đạt. Toàn dự án 3.763 đạt, 0 lỗi, 10 bỏ qua trong 3.773 ca. Chạy lại hai tệp HEIC và yt-dlp theo lệnh phía trên đạt 15/15, gồm 5 ca trùng và toàn bộ 10 ca thiếu. Nhóm công việc đạt 43/43, đã nằm trong tổng số.

| Phạm vi | Bằng chứng và cách đối chiếu |
|---|---|
| A01–A12 | Bộ W01–W10 chạy lại cùng bản mới. A12 dùng `node ops/assistant/rehearse-restore.mjs zalo-assistant-dev:before-w11` trên hai volume tạm, image cũ `c4d5b1b94a39` và mới `8ccca1e1917f`. Khôi phục và kiểm tra lần đầu 880 ms, diễn tập 3.520 ms |
| A13–A14, A18 | [ai.test.ts](../../src/work-items/ai.test.ts) dùng HTTP và khóa giả. Kiểm tra địa chỉ, chính sách lưu, tách khóa, đảo thứ tự, tắt dự phòng, giới hạn chi phí, sai khóa, timeout, câu trả lời bịa hoặc thiếu trường |
| A15–A17, A19 | [natural.test.ts](../../src/work-items/natural.test.ts) kiểm tra 128 câu riêng biệt, nháp theo người và nhóm, hạn tương đối, mất quyền, liên kết tin và phiên bản sự kiện. A19 chạy với AI tắt, không phải phép đo độ chính xác model thật |
| A20–A21 | [connection.test.ts](../../src/work-items/connection.test.ts) mô phỏng listener, rớt lặp, nghi phiên lỗi, phục hồi ổn định và HTTP Telegram. [scheduler.test.ts](../../src/work-items/scheduler.test.ts) kiểm tra gửi khi có kết nối |
| Docker dev | Kiểm tra hồ sơ tắt trước và sau khi tạo lại container. Health 200, AI settings yêu cầu đăng nhập 401, đăng nhập hợp lệ 200, nhóm ngoài phạm vi 403, đăng xuất trở lại 401. Xác nhận listener tắt, cấu hình AI tắt, ngân sách 0 |
| Giao diện | Chrome 390 và 1.366 px với API giả. Truy cập /work-ai, nhập hai khóa mẫu được che, lưu và kiểm tra ô khóa xóa nội dung. Thử riêng KITANI đúng một lần. Mở /accounts, kiểm tra nhãn và hướng dẫn khi nghi phiên lỗi. Không lỗi JavaScript hay tràn ngang |

Mở lại checklist sau khi sửa mã. Trước kiểm định P03, đối chiếu SHA, trạng thái nhóm thử và điều kiện xử lý dữ liệu. Các kết quả trên chưa xác nhận có thể gửi nhận qua Zalo, KITANI, OpenAI hoặc Telegram thực tế.

## A22

Ngày 25/12/2026, ứng viên `3bdd977`. Kiểm tra kiểu backend và web đạt. Nhóm công việc và web đạt 170/170, gồm 4 ca mới trong [work-ai-options.test.ts](../../web/src/pages/work-ai-options.test.ts). Chạy lại riêng các ca mới bằng lệnh sau.

```sh
docker compose -f compose.dev.yaml run --rm check node --import tsx --test web/src/pages/work-ai-options.test.ts
```

Bộ đầy đủ `docker compose -f compose.dev.yaml run --rm --build check` ghi nhận 3.767 đạt, 0 lỗi, 10 bỏ qua trong 3.777 ca. Chạy bù trên image ứng dụng theo hướng dẫn HEIC và yt-dlp ở trên đạt 15/15, gồm 5 ca trùng và đủ 10 ca còn thiếu.

| Phạm vi | Cách kiểm tra và kết quả |
|---|---|
| Bố cục | Chrome với API giả, bản web đã biên dịch. Đạt ở 320, 390, 1.024, 1.366 px và giao diện tối 1.280 px. Không tràn ngang hoặc gặp lỗi JavaScript khi mở trang, hộp thoại và chi tiết lượt gọi |
| Model và khóa | Chọn model có sẵn để điền giá, lưu model tự nhập, đổi và xóa khóa giả. Khóa đã lưu được ẩn. Hủy bằng Esc không gửi dữ liệu. Lỗi lưu cho phép sửa lại |
| Quyền và chi phí | Kiểm tra thiếu khóa, đổi ưu tiên, xác nhận bật và tắt dự phòng, ngân sách 0, phí dưới 0,01 USD và trạng thái lỗi. Hủy gửi thử không gọi API thử. Xác nhận gửi đúng một yêu cầu đến dịch vụ đã chọn trên API giả |
| Docker dev | Thay image `8ccca1e1917f` bằng `065d8bf0a1ba` trên cùng volume. Trang `/work-ai` trả bản mới. Container healthy, listener Zalo online. Đối chiếu trạng thái phiên, nhóm, khóa, ngân sách, số lượt AI, lệnh và việc. SQLite `quick_check` trả `ok` |

Không gửi tin Zalo hoặc gọi model thật trong lần kiểm tra W22. Chưa nghiệm thu P03. Danh sách model và giá là dữ liệu tham khảo cài sẵn. Hạn mức miễn phí và số tiền bị trừ cần đối chiếu tại nhà cung cấp.

## A23

Ứng viên `4d34f42`, ngày 25/12/2026. Kiểm tra kiểu backend và web đạt. Lệnh `docker compose -f compose.dev.yaml run --rm --build -T check` đạt 3.775/3.785, 0 lỗi, 10 bỏ qua. Kiểm tra bù HEIC và yt-dlp trên image ứng dụng theo hướng dẫn ở trên đạt 15/15, gồm 10 ca còn thiếu và 5 ca trùng.

- [natural.test.ts](../../src/work-items/natural.test.ts) có 7 ca A23. Trợ giúp và tra cứu đúng người, hai cách nói hạn 15:00, nháp một và nhiều dòng, hủy nháp, bổ sung thông tin, từ chối kết quả vô nghĩa và chặn AI biến câu hỏi thành lệnh ghi.
- [ai.test.ts](../../src/work-items/ai.test.ts) có 1 ca A23 cho Overview. Kiểm tra nhóm chưa chọn, mã nhóm dài, tài khoản hỗn hợp, trần chi phí, trạng thái tắt, khóa và nội dung không lộ qua thống kê.
- Chạy mô phỏng 25 lệnh trên DB tạm với đồng hồ cố định, hai người nhận và dịch vụ giả. Xác nhận trước khi giao, nhắc một lần đúng người chưa nộp, không cho duyệt sớm hoặc sai người. Chrome với API giả đạt ở 320, 390, 1.024, 1.280 và 1.366 px, gồm chế độ tối, trợ lý đa dụng, công việc và hỗn hợp.
- Docker dev dùng image `806c09e4b23b` trên volume cũ. HTTP 200, listener kết nối lại, SQLite `quick_check` trả `ok`. Đã đối chiếu số lệnh, việc, nháp, trạng thái khóa, dự phòng và mức dùng. Giữ image trước ở `zalo-assistant-dev:before-w23`.

Kiểm tra W23 không gửi tin vào nhóm hoặc gọi API model thật. Cần [thử lại ba kịch bản đầu](PILOT.md#thử-lại-ba-kịch-bản-đầu-sau-w23) trước khi đánh dấu đạt trên Zalo.

## A24

Ứng viên `0de806b`, ngày 25/12/2026. Kiểm tra kiểu backend và web đạt. Bộ công việc và Overview đạt 67/67. Toàn bộ suite Compose đạt 3.785/3.795, không lỗi, 10 ca bỏ qua. Chạy bù HEIC và yt-dlp trên image W24 đạt 15/15, gồm 10 ca còn thiếu và 5 ca trùng.

- [natural.test.ts](../../src/work-items/natural.test.ts) có 3 ca A24. Kiểm tra câu có “có … không”, “đã … chưa”, cách ghi theo nhãn, hình thức báo lại, hạn 15:00 giờ Việt Nam, mốc đã qua, phủ định, nhiều hạn và hủy nháp sai mã khi trích dẫn việc.
- [draft-reactions.test.ts](../../src/work-items/draft-reactions.test.ts) có 7 ca A24. Dùng lớp `Reaction` của `zca-js` và API giả. Kiểm tra hai nháp, chủ nháp, quyền người nhận, nhóm, hồ sơ, ID dài, ID lỗi hoặc trùng, hết hạn, sự kiện cũ, lặp sự kiện, mã dự phòng, nháp cập nhật và nâng cấp bảng cũ.
- Diễn tập A12 với hai volume tạm đạt qua các lần mở bằng W23 và W24. Đã giữ image cũ ở `zalo-assistant-dev:before-w24` và kiểm tra bản sao SQLite cục bộ trước khi nâng cấp.
- Docker dev chạy image `2e0cec40ec0b` trên volume cũ. Dashboard HTTP 200, API tài khoản chưa đăng nhập trả 401, listener trực tuyến. SQLite `quick_check` trả `ok`, cột và chỉ mục mới đã có. Số lệnh, việc, nháp, quyền nhóm và cấu hình AI khớp trước khi cập nhật.

Chưa gửi tin thử ra Zalo hay gọi model thật. Kiểm tra [cảm xúc trên điện thoại](PILOT.md#thử-nháp-w24-trên-điện-thoại) trước khi nghiệm thu P03. Trong đợt thử tiếp theo, ứng dụng có cảm xúc khóc. W27 cập nhật thao tác hủy theo lựa chọn trên điện thoại.

## A25

Ứng viên `c40bf52`, ngày 25/12/2026. Trên W24, câu có “trưa nay” trong nội dung và “trước 15h10 chiều nay” ở cuối khiến bot từ chối tạo nháp. Đã tái hiện lỗi bằng đồng hồ 14:48 giờ Việt Nam.

- [natural.test.ts](../../src/work-items/natural.test.ts) có 4 ca A25. Kiểm tra hai thứ tự ngày giờ, câu hỏi, ngày trong tên việc, hạn tương đối, lời đệm, hai hạn thật sự, thời điểm đã qua và bổ sung hạn.
- [draft-reactions.test.ts](../../src/work-items/draft-reactions.test.ts) có 1 ca A25 đi từ lệnh lúc 14:48 đến thả 👍. Chỉ còn mốc nhắc 15:10. Kiểm tra trên bản biên dịch cách ly mạng qua bộ định tuyến tin đến, dùng tài khoản và API giả. Hai nháp, hủy một, duyệt nháp kia hai lần. Kết quả có một việc, một lịch nhắc, không có lượt AI hoặc tin lưu thụ động.
- Kiểm tra kiểu backend và web đạt. Bộ công việc và Overview đạt 72/72. Toàn bộ suite Compose đạt 3.790/3.800, 10 ca bỏ qua. Chạy bù HEIC và yt-dlp đạt 15/15, gồm đủ 10 ca còn thiếu.
- Docker dev dùng image `12de41e24c69` trên volume cũ. Giữ `zalo-assistant-dev:before-w25` để quay lại. Dashboard HTTP 200, API tài khoản khi chưa đăng nhập trả 401, listener trực tuyến, SQLite `quick_check` trả `ok`. Quyền nhóm, cấu hình AI và số liệu trước và sau cập nhật khớp nhau.

Chưa gửi tin Zalo hay gọi model thật khi kiểm thử. [Thử W25 trên nhóm](PILOT.md#thử-hạn-nộp-w25) còn mở trong P03.

## A26

Ứng viên `22c956c`, ngày 25/12/2026. Kiểm tra kiểu backend và web đạt. Bộ công việc và Overview đạt 80/80. Suite Compose đạt 3.798/3.808, 0 lỗi. Chạy bù HEIC và yt-dlp đạt 15/15 gồm 10 ca thiếu và 5 ca trùng.

- [natural.test.ts](../../src/work-items/natural.test.ts) có 7 ca A26 cho hạn tách từ nội dung, chuẩn hóa giờ, bổ sung nháp, dữ liệu bịa, lệnh phủ định, quyền người nhận, phiên bản việc, gia hạn và tra cứu. [ai.test.ts](../../src/work-items/ai.test.ts) kiểm tra chuyển dịch vụ, phát lại, lỗi cả hai nơi, thiếu trường, ngân sách 0 và gỡ quyền khi đang chờ.
- Thử ba lệnh hư cấu trên bản thử trước khi chốt W26. KITANI trả đúng nội dung, kết quả và hạn 16:20 ngày mai cho hai câu có nhiều mốc và giờ viết “16g20”. Thời gian khoảng 2,9 và 1,5 giây. Câu tra cứu còn lại được hiểu tại máy. Không gọi OpenAI thật. Không gửi tin Zalo, không lưu nháp và không tạo việc. Kết quả với hai câu không đại diện cho mọi cách diễn đạt.
- Kiểm tra riêng image cuối `55c79608e7a0` trên mạng tắt bằng API giả. Hai tin đi qua bộ định tuyến, có một lần chuyển sang OpenAI sau lỗi 429. Hủy một nháp, duyệt lặp nháp kia, chỉ một việc được tạo. Không lưu thụ động.
- Docker dev dùng lại volume và cấu hình cũ. Giữ image trước ở `zalo-assistant-dev:before-w26`. Dashboard HTTP 200, API tài khoản với khách trả 401, listener kết nối lại, SQLite `quick_check` trả `ok`. Kiểm tra số việc, nháp và lượt AI trước và sau khi đổi container.

Cần [thử W26 trong nhóm](PILOT.md#thử-diễn-giải-w26) trước khi nghiệm thu P03.

## A27

Ứng viên `46d43db`, ngày 25/12/2026. Kiểm tra kiểu backend và web đạt. Bộ công việc và Overview đạt 85/85. Suite Compose đạt 3.803/3.813 ca, 0 lỗi. Chạy bù HEIC và yt-dlp trên image mới đạt 15/15, gồm đủ 10 ca thiếu và 5 ca trùng.

- [draft-reactions.test.ts](../../src/work-items/draft-reactions.test.ts) kiểm tra hủy bằng 😭, bỏ cảm xúc cũ và loại sai, phân quyền, chống lặp, tên bot trên hướng dẫn, gắn thẻ khi giao trực tiếp hoặc xác nhận bằng cảm xúc hay mã. Kiểm tra vị trí UTF-16 khi trùng tên, nhiều người, giới hạn gửi, mã xung đột, quyền trả lời, liên kết chứa ký tự đặc biệt và nộp từng phần.
- [scheduler.test.ts](../../src/work-items/scheduler.test.ts) kiểm tra liên kết cho lời nhắc một việc hoặc nhiều việc, bỏ báo cáo ngày và tin chưa rõ trạng thái. [natural.test.ts](../../src/work-items/natural.test.ts) kiểm tra tách cụm “trả lời bằng tin nhắn” và nội dung hướng dẫn.
- Dùng image `e70d494d0a51` cách ly mạng với API giả. Qua bộ định tuyến tin đến, hủy một nháp, duyệt nháp mới hai lần, tạo đúng một việc với hai thẻ. Tin không gọi bot bị bỏ qua. Nhận và báo tiến độ bằng Trả lời, nộp một phần bằng Trả lời và một phần bằng mã. Duyệt sớm bị từ chối. Đóng được việc sau khi nộp đủ. Không lưu hội thoại thụ động.
- Sao lưu và kiểm tra SQLite trước khi cập nhật. Giữ image trước ở `zalo-assistant-dev:before-w27`. Docker dev dùng volume cũ, dashboard HTTP 200, API tài khoản khi chưa đăng nhập trả 401. Listener trực tuyến, SQLite `quick_check` trả `ok`. Số việc, lệnh, nháp, trạng thái, quyền và cấu hình AI khớp trước và sau cập nhật.

Trước W27 đã đối chiếu một sự kiện 👍 tạo việc thật. Chưa kiểm chứng 😭, thông báo gắn thẻ hoặc trả lời trên điện thoại. Không phát tin thử hoặc gọi dịch vụ AI thật trong các bài kiểm thử W27. Tiếp tục [phiếu nhóm thử](PILOT.md#thử-người-nhận-w27).

## A28

Ứng viên `e16ab77`, 28/12/2026. Kiểm tra kiểu backend và web đạt. Compose không mạng đạt 3.810/3.820, không có lỗi. Chạy bù HEIC và yt-dlp trên image riêng W28 đạt 15/15, gồm 10 ca còn thiếu và 5 ca trùng.

- [Bảy ca W28](../../src/work-items/send-safety.test.ts) dùng DB tạm, đồng hồ và listener giả. Kiểm tra hàng đợi giữa các nhóm, độc lập giữa tài khoản, giới hạn dashboard, kiểm tra lại quyền, dừng khi ngắt phiên, hủy tin chờ, lỗi mạng và cách xử lý kênh cũ.
- Image `zalo-assistant-dev:w28` chạy cách ly mạng với hai nhóm giả qua bộ định tuyến tin đến. Một lần đo được 3.014 ms cho tin đầu, 3.002 ms giữa hai tin. Ngắt phiên giả lập mã 3003 trước lượt thứ ba khiến lượt đó bị hủy, hồ sơ chuyển sang tắt và không khởi động listener lần thứ hai.
- Không chạy lại container tài khoản thật, không gửi lệnh lên Zalo hoặc AI. Xem [giới hạn và quy trình vận hành](OPERATIONS.md#phiên-zalo-web-và-nhịp-gửi-w28). Các phép thử không xác nhận chính sách hay nguyên nhân hạn chế tài khoản.

## A29

Ngày 28/12/2026, [nghiên cứu chính sách](POLICY.md) và kiểm tra ngoại tuyến. Không chạy lại container bot, không gọi tài khoản, API Zalo hay mô hình thật. Không thay đổi mã backend, dashboard hoặc cấu hình.

### Đo hành vi W28

Dùng image `zalo-assistant-dev:w28`, Docker `--network none --read-only --tmpfs /tmp`, DB tạm qua `setupTestEnv`, API Zalo và `fetch` giả. Đưa sáu sự kiện nhóm qua `routeIncomingMessage`. Cấu hình một nhóm được phép, bắt buộc mention, tắt nghe thụ động, hai nhà cung cấp giả. Đếm thay đổi trước và sau mỗi lượt. Đây là phép đo luồng dữ liệu, không đo tốc độ với cấu hình vận hành.

| Sự kiện | Quan sát trong mô phỏng |
|---|---|
| Gọi bot ngoài nhóm được phép | Không ghi nhận biên nhận, truy vấn nhóm, trả lời, lệnh, liên hệ hoặc lượt AI |
| Không gọi tên bot trong nhóm thử | Không ghi nhận các tác động trên |
| Gọi trợ giúp đúng nhóm | Một biên nhận, một truy vấn thông tin nhóm, thêm một liên hệ và một trả lời |
| Phát lại tin trợ giúp cùng ID | Thêm biên nhận, không trả lời lần hai |
| Giao việc rõ người, hạn và kết quả | Một nháp, không gọi AI |
| Câu mơ hồ kèm trích dẫn, KITANI giả trả 503 | Hai yêu cầu giả lần lượt đến KITANI và OpenAI. Cả hai không còn chữ `@An` trong lệnh nhưng còn địa chỉ email giả trong trích dẫn |

Cuối phép đo, `messages` và `work_items` đều trống. Chỉ kiểm tra nội dung đầu vào của các yêu cầu giả và tác động trên DB thử. Không suy ra việc nhà cung cấp thật đã nhận dữ liệu hay lý do tài khoản bị hạn chế.

### Kiểm tra Sổ việc

Mốc `83d75f1`, mở [tệp cục bộ](SOAN-TIN.html) trực tiếp bằng Chrome 159 và Edge 159 với Playwright ở chế độ ngoại tuyến, hồ sơ tạm, bộ nhớ sao chép giả. [Bài kiểm thử](../../ops/assistant/check-composer.cjs) đạt trên cả hai. Dùng Node.js với `playwright` đã có trong môi trường kiểm thử, phiên bản hỗ trợ `page.clock`, và hai trình duyệt tương ứng. Không cần các công cụ này khi chỉ sử dụng mẫu.

```sh
node ops/assistant/check-composer.cjs chrome
node ops/assistant/check-composer.cjs msedge
```

- Cả ba mẫu chặn nút sao chép trước duyệt. Bản sao bằng nội dung đã duyệt. Sửa hoặc đổi mẫu làm mất duyệt. Kiểm tra dữ liệu trống, mã sai, ngày đổi năm theo UTC+7 khi máy ở múi giờ khác, hạn trôi qua sau duyệt, nhắc trước và sau hạn, báo kết quả không kèm hạn.
- Khi trình duyệt từ chối ghi, văn bản được chọn đúng để sao chép thủ công. Cảnh báo email thử, thẻ HTML hiển thị như văn bản. Thử hủy xóa, xác nhận xóa, đổi mẫu và tải lại. Không có mục trong localStorage hoặc sessionStorage sau tải lại. Không ghi vào bộ nhớ sao chép thật.
- Không thấy yêu cầu tài nguyên ngoài tệp hoặc lỗi trình duyệt trong các ca thử. Thử nội dung dài ở tám chiều rộng từ 320 đến 1.360 px, không tràn ngang. Chưa kiểm tra trên thiết bị di động thật hay hành vi đồng bộ clipboard của hệ điều hành.
- Nếu sửa JavaScript trong tệp, tính lại SHA-256 dạng Base64 của toàn bộ nội dung giữa hai thẻ script, tính cả ký tự xuống dòng LF ở đầu và cuối. Cập nhật `script-src` trong CSP rồi chạy lại hai lệnh trên. Giữ chặn kết nối và tránh thêm tài nguyên ngoài.

## A30

Ngày 29/12/2026 · Mã `bd9855e` · [Quy trình giao ngay](SPEC.md#giao-việc-trực-tiếp-w30) · [Kịch bản](PILOT.md#kịch-bản-w30) · [Trang Công việc](OPERATIONS.md#công-việc-w30).

- Docker Compose `config --quiet` và `pnpm typecheck` cho backend và web đạt. [Bộ công việc](../../src/work-items/) đạt 84/84, bao gồm 128 câu riêng biệt trong A19. Đã thay ca kiểm tra tạo nháp, thả cảm xúc bằng ca giao ngay, không lưu lệnh thiếu, vô hiệu mã nháp giao cũ, quyền, kiểm tra mention và tham chiếu tin trả lời.
- Lượt mặc định của bộ toàn dự án còn một tiến trình `account-start-retry.test.ts` chưa thoát. Tệp này chạy riêng đạt 10/10. Đã dừng container thử bị treo, chạy lại toàn bộ trên mã cuối bằng lệnh dưới đây. 3.808 đạt, 0 lỗi, 10 bỏ qua. Chạy bù hai tệp theo A12 trên image `zalo-assistant-dev:w30` với ảnh HEIC một màu tự tạo đạt 15/15, gồm 5 ca trùng. Tổng cộng 3.818 ca đạt.
- Image W30 dựng riêng. Dùng `--network none --read-only --tmpfs /tmp`, SQLite tạm và API giả. Qua router gửi chín lệnh và phát lại một lần. Chín biên nhận, chín phản hồi, không có nháp giao, không gọi fetch. Sao lại đúng mẫu bot trả về cho lệnh thiếu thông tin đã tạo việc. Thêm việc hai người, chọn dòng 1 từ báo cáo người giao, cập nhật 70% cho một người. API dashboard trả về trung bình 35%. Hai người nộp riêng, người giao duyệt thành công qua tin trả lời.
- Mở giao diện Công việc đóng gói với dữ liệu giả trong Chrome ngoại tuyến. Kiểm tra chế độ sáng và tối, tìm tên không dấu, lọc chờ duyệt và vướng mắc, mở chi tiết, xem báo cáo theo bộ lọc, sao chép bằng clipboard giả và chọn văn bản khi bị từ chối. Kiểm tra chín độ rộng từ 320 đến 1.280 px, không tràn ngang. Chưa thử trên điện thoại thật.
- Không thử nhà cung cấp thật, không gửi tin Zalo, không khởi động dịch vụ giữ phiên. Không có kết luận về việc Zalo báo spam hoặc độ chính xác của AI thật.

```sh
docker compose -f compose.dev.yaml run --rm --no-deps check node --import tsx --test --test-timeout=60000 --test-concurrency=6 "src/**/*.test.ts" "web/src/**/*.test.ts" "evals/**/*.test.ts"
```

## A31

Ngày 29/12/2026 · Mã `63ff1b6` · [Luồng W31](SPEC.md#sửa-và-hoàn-thành-w31) · [Phiếu thử](PILOT.md#kịch-bản-w31) · [Vận hành](OPERATIONS.md#công-việc-w31).

- `docker compose -f compose.dev.yaml config --quiet` và `pnpm typecheck` cho backend, web đạt. Chạy bộ test trong dịch vụ check không mạng với Node, `--test-concurrency=6 --test-timeout=60000`. 3.815 đạt, 10 bỏ qua do thiếu tệp HEIC và yt-dlp. Chạy lại hai tệp test tương ứng trên image W31 với ảnh mẫu, 15/15 đạt gồm năm ca trùng. Tổng 3.825 ca riêng biệt đạt.
- [Kiểm thử luồng](../../src/work-items/workflow.test.ts) kiểm tra nâng cấp lặp lại, tự đóng, phân biệt tự giao và được giao, giới hạn danh sách, sai quyền, phiên bản cũ, đăng nhập, dữ liệu ngoài phạm vi và lịch mới sau khi sửa qua API. [Kiểm thử tin trả lời](../../src/work-items/draft-reactions.test.ts) gồm đổi người nhận bằng mention, chỉ tag người mới, sửa nhiều trường, sai nhóm, thiếu liên kết, giữ kết quả đã nộp và giới hạn tin chi tiết dài.
- Image `zalo-assistant-dev:w31` chạy với `--network none --read-only --tmpfs /tmp`, DB và API giả. 12 lệnh và một lần phát lại tạo 12 biên nhận, 12 phản hồi, không có nháp hoặc lượt fetch. Hai người cùng làm, một người báo 70%, API trả 35%. Sửa qua tin trả lời, chặn sai chủ, sửa qua web, chặn ghi đè 409, tự hoàn thành khi nộp đủ, đọc lại bằng mã.
- Chrome ngoại tuyến với trang Công việc đóng gói bằng dữ liệu giả, chín độ rộng từ 320 đến 1.280 px. Thử sáng tối, bộ lọc, báo cáo, sao chép và từ chối clipboard, sửa, hủy, từ chối hạn đã qua, lưu và hiển thị lại giờ Việt Nam trong trình duyệt dùng múi giờ New York. Bản cục bộ `dist/w31-preview/Cong-viec.html` giữ thay đổi trong bộ nhớ tới khi tải lại trang, không đưa lên Git.
- Chưa kiểm tra bằng tài khoản thật, thiết bị di động thật, AI thật hoặc VPS. Không áp dụng migration lên dữ liệu thật. P03 vẫn dừng.

## Thử nghiệm Zalo thật

**Đang tạm dừng theo W29.** Xem [điều kiện tiếp tục](PILOT.md#điều-kiện-tiếp-tục-w28) trước khi áp dụng bất kỳ ca Z nào.

Dùng [phiếu P03](PILOT.md). Chỉ thực hiện khi đã xác định tài khoản thử, nhóm và người nhận đồng ý nhận tin. Giữ nhóm ngoài phạm vi ở trạng thái chưa bật. Tách bước này khỏi suite tự động.

- **Z01** — đăng nhập tài khoản thử bằng QR, đưa bot vào nhóm thử. Xác nhận chỉ @mention đúng mới kích hoạt. Kiểm tra UID khi đồng thời chọn hai người và bấm trả lời một tin.
- **Z02** — tạo, nhận, báo vướng, nộp, duyệt một việc thử. Đặt mốc ngắn có kiểm soát, xác nhận thông báo mention thật trên điện thoại. Đóng trước hạn và kiểm tra không bị nhắc tiếp.
- **Z03** — đối chiếu báo cáo với dữ liệu thử, ngắt và kết nối lại có kiểm soát. Nếu có phản hồi ngoài phạm vi, dừng listener, ghi lỗi đã ẩn dữ liệu và chưa nghiệm thu.

## Mẫu ghi bằng chứng

| Ngày | SHA | Môi trường | Mã ca | Kết quả thực tế | Bằng chứng đã ẩn dữ liệu | Việc tiếp theo |
|---|---|---|---|---|---|---|
| YYYY-MM-DD | commit | Docker giả lập / Zalo thử / VPS thử | Axx | Đạt / Lỗi / Bỏ qua / Bị chặn | Mã test hoặc tham chiếu nội bộ | Mã việc |

Không phát hành khi có lỗi sai quyền, nhắc sai người, gửi lặp, lộ dữ liệu, mất việc hoặc chưa khôi phục được DB. Người phụ trách nghiệm thu xác nhận phạm vi và các ngoại lệ trước khi quyết định triển khai.
