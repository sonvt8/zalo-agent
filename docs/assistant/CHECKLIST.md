# Tiến độ trợ lý công việc Zalo

**Cập nhật 29/12/2026 · Đã kiểm thử W01–W31 · Tạm dừng P03 trên Zalo thật**

[Hướng dẫn cho AI](../../AGENTS.md) · [Nghiệp vụ](SPEC.md) · [Git và cập nhật](UPSTREAM.md) · [Docker và VPS](OPERATIONS.md) · [Ma trận kiểm thử](ACCEPTANCE.md) · [Đánh giá W29](POLICY.md) · [Soạn tin ngoại tuyến](OPERATIONS.md#soạn-tin-ngoại-tuyến-w29)

## Bàn giao gần nhất

| Mục | Trạng thái |
|---|---|
| Nhánh tiếp tục | `develop`. Xem `git status -sb` và `git log -5 --oneline` để lấy SHA hiện hành |
| Nguồn tác giả đã nhập | [1c674e1 ngày 15/12/2026](https://github.com/vuhai0912/zalo-agent/commit/1c674e14fda7748fef7e5662f5c1c84d406619d3) |
| Mã đã kiểm tra | Codex · `63ff1b6` trên `feature/w31-simple-workflow`, tích hợp vào `develop`. [Quy tắc W31](SPEC.md#sửa-và-hoàn-thành-w31) · [Bằng chứng](ACCEPTANCE.md#a31) |
| Bắt đầu tiếp | Xem [phiếu W31](PILOT.md#kịch-bản-w31) để kiểm tra sửa bằng tin trả lời và web bằng dữ liệu giả. Giữ P03 dừng, chưa chuyển kênh. [Sổ việc W29](SOAN-TIN.html) là công cụ soạn thủ công riêng |
| Hồ sơ thử tại máy khởi tạo | Container bot W27 đang dừng, image `zalo-assistant-dev:w31` dựng riêng, bản xem thử `dist/w31-preview/Cong-viec.html` chỉ có trên máy phát triển. Không tự khởi động dịch vụ, đăng nhập lại, gửi tin hoặc dùng API thật. Xem [W29](POLICY.md) |
| Phụ thuộc bên ngoài | Nhóm thử, người nhận đồng ý và thời gian giám sát. Xác nhận phạm vi dữ liệu và chi phí trước khi thử nhà cung cấp khác |
| Cảnh báo | Chưa kiểm định W31 trên Zalo thật hoặc VPS. Nháp giao và cảm xúc cũ đã ngừng sử dụng. Sáu ca W29 là bằng chứng về W28. Kiểm tra quyền kết nối, dữ liệu qua nhà cung cấp AI, thời hạn lưu và phạm vi quản trị trước khi cân nhắc thử thật |

## F — Nền tảng

- [x] **F01** Tạo fork công khai đúng chủ sở hữu, giữ lịch sử MIT và thiết lập origin/upstream. Kiểm tra GitHub xác nhận parent `vuhai0912/zalo-agent`.
- [x] **F02** Tách develop khỏi mã gốc. Thêm công cụ kiểm tra và chuẩn bị merge. Đã diễn tập từ mốc 2dc09de qua 60 commit đến 1c674e1 trong bản sao, dừng trước commit và hủy merge thành công.
- [x] **F03** Dựng Compose cục bộ, bí mật riêng, DB trong volume và dashboard loopback. Kiểm tra HTTP 200, API chưa đăng nhập 401, đăng nhập và đăng xuất thành công.
- [x] **F04** Kiểm tra hồ sơ cá nhân thử trên máy khởi tạo, tắt listener, tắt nghe thụ động, yêu cầu mention, danh sách người được phép trống. Tạo lại container giữ cấu hình. Chưa kết nối tài khoản thật.
- [x] **F05** Cố định đồng hồ dữ liệu mẫu cho test trích dẫn. Chạy typecheck và bộ test trong container tách biệt. Xem nhật ký bên dưới.
- [x] **F06** Đưa vào kho hướng dẫn AI, đặc tả, vận hành, quy trình nhận cập nhật, checklist và tiêu chí kiểm định.

## W — Nghiệp vụ trên nhánh phát triển

Đánh dấu sau khi có test và bằng chứng trên nhánh tích hợp. Đặt nhánh đang làm, tên người hoặc AI thực hiện, phần còn vướng và bước tiếp theo ở mục bàn giao trên cùng.

- [x] **W01** Giới hạn theo tài khoản và nhóm được bật. Kiểm tra mention thật, bỏ lệnh ngoài nhóm, xử lý trước khi lưu nội dung, cả đường phát lại. A01.
- [x] **W02** Phân quyền theo UID người giao và người nhận của từng việc trong nhóm. A02, A11.
- [x] **W03** Phân tích cú pháp giao, nhiều người nhận, hạn giờ Việt Nam, đầu ra, hỏi lại khi mơ hồ. A03, A05.
- [x] **W04** Tạo bảng và migration SQLite, mã việc theo nhóm, chống trùng, giao dịch và nhật ký. Cần W01, D1. A02, A03, A12.
- [x] **W05** Nối lệnh giao và theo dõi vào router. Trích dẫn an toàn khi tắt nghe thụ động, xác nhận và hỏi lại. Cần W01–W04, D4. A03–A05.
- [x] **W06** Theo dõi tiến độ, báo vướng, nộp kết quả, hủy. W31 thay luồng nhận, duyệt, trả lại và gia hạn. Cần W05, D1–D2. A06–A07.
- [x] **W07** Nhắc việc theo trạng thái, tag đúng UID qua đường gửi có giới hạn, gom tin, chống trùng, xử lý mất mạng. Cần W06, D3. A08–A09.
- [x] **W08** Việc cá nhân, việc quá hạn, báo cáo tuần, báo cáo định kỳ theo phạm vi. Cần W06–W07, D3. A10.
- [x] **W09** API và giao diện quản lý việc, bộ lọc, lịch sử thao tác, bảo vệ dữ liệu. Cần W02, W06, D4. A11.
- [x] **W10** Diễn giải câu tự nhiên nếu cần, xác nhận trước thao tác mơ hồ, chạy được lệnh chuẩn khi AI lỗi. Cần W05 và D4. A04–A05.

## Mở rộng ngôn ngữ và kết nối

- [x] **W11** Hồ sơ AI công việc riêng trên dashboard, hai khóa mã hóa, chọn thứ tự KITANI và OpenAI, thử độc lập. A13.
- [x] **W12** Chuyển dự phòng có giới hạn, phân loại lỗi, tạm ngừng nhà cung cấp lỗi liên tục. A14.
- [x] **W13** Hiểu các cách nói khác nhau khi giao, nhận, cập nhật, duyệt, gia hạn và tra cứu. Hỏi xác nhận trước thay đổi diễn giải từ câu tự do. A15.
- [x] **W14** Tính hạn tương đối theo giờ Việt Nam và hỏi lại thời gian mơ hồ. A16.
- [x] **W15** Hỏi bổ sung trường còn thiếu, lưu bản nháp ngắn hạn theo người và nhóm. A17.
- [x] **W16** Liên kết tin trả lời, mã việc, bản nháp và kiểm tra quyền khi xác nhận. A17.
- [x] **W17** Theo dõi lượt, token, lỗi, chi phí ước tính và giới hạn tháng. A18.
- [x] **W18** Giảm dữ liệu gửi đi, bắt buộc KITANI ZDR, tách khóa và kiểm soát dự phòng. A13–A14.
- [x] **W19** Bộ kiểm thử 100–200 cách diễn đạt tiếng Việt và tình huống mơ hồ. A19.
- [x] **W20** Trạng thái kết nối Zalo theo listener, hiển thị và cập nhật dashboard. A20.
- [x] **W21** Cảnh báo gián đoạn và phục hồi qua Telegram tùy chọn, chống lặp. A21.
- [x] **W22** Thiết kế lại [AI công việc](OPERATIONS.md#ai-công-việc). Tách cấu hình từng dịch vụ, chọn model và điền giá tham khảo, xác nhận dự phòng và gửi thử, thu gọn thống kê token. A22.
- [x] **W23** Sửa ba kịch bản đầu. Trợ giúp chia mục, nhận câu hỏi và giờ nói tiếng Việt, giao nhiều người bằng câu tự nhiên, nháp có hướng dẫn bổ sung, tách trạng thái và thống kê công việc trên Overview. [A23](ACCEPTANCE.md#a23).
- [x] **W24** Tách câu hỏi trong nội dung giao việc, nhận mẫu có nhãn và hình thức báo lại. Người giao duyệt hoặc hủy bằng cảm xúc trên nháp, có mã dự phòng. W27 cập nhật biểu tượng hủy. [A24](ACCEPTANCE.md#a24).
- [x] **W25** Giữ ngày hoặc buổi trong nội dung khi lệnh có hạn riêng, bỏ từ đệm ở kết quả, hướng dẫn khi có nhiều hạn. [A25](ACCEPTANCE.md#a25).
- [x] **W26** Dùng AI khi lệnh tự nhiên chưa rõ, kiểm tra lại thời gian, quyền và nguồn dữ liệu trước khi tạo nháp. Thử KITANI bằng dữ liệu hư cấu và mô phỏng dự phòng. [A26](ACCEPTANCE.md#a26).
- [x] **W27** Hủy nháp bằng 😭, gắn thẻ sau khi giao, trả lời trực tiếp tin giao hoặc tin nhắc mới có một việc. [A27](ACCEPTANCE.md#a27).
- [x] **W28** Giãn gửi theo tài khoản, dừng hồ sơ khi xung đột phiên hoặc rớt nhanh liên tiếp, hủy tin chờ và cảnh báo dashboard. [A28](ACCEPTANCE.md#a28).
- [x] **W29** Đối chiếu chính sách Zalo và luồng dữ liệu W28, kiểm tra sáu sự kiện giả. Thêm ba mẫu soạn, duyệt và sao chép tin ngoại tuyến. [Báo cáo](POLICY.md) · [A29](ACCEPTANCE.md#a29).
- [x] **W30** Giao ngay, hướng dẫn gửi đủ khi thiếu trường, gắn thẻ thật, tra cứu theo tên và số thứ tự của tin, trả lời để cập nhật và duyệt. Gộp thẻ, chặn biên nhận trùng, bỏ báo cáo trống, làm mới bảng công việc và sao chép báo cáo. [A30](ACCEPTANCE.md#a30).

- [x] **W31** Giao vào trạng thái đang làm. Đủ kết quả tự hoàn thành. Nâng cấp dữ liệu cũ. Sửa qua tin trả lời theo UID và qua web quản trị theo phiên bản. Dừng nhắc người đã nộp, gắn thẻ người mới thêm. Rút gọn trợ giúp, hai danh sách cá nhân và chi tiết. [A31](ACCEPTANCE.md#a31).

Các dấu hoàn thành W11–W31 áp dụng cho mã và kiểm thử trong môi trường phát triển. Không suy ra độ chính xác của AI hoặc khả năng nhận tin thật từ kết quả A19.

## Việc cần xác minh trong P03

- [ ] **P03/W28–W29** Đang dừng. Chỉ cân nhắc thử lại sau khi xác minh quyền kết nối cho đúng kênh và nhóm, xử lý tình trạng tài khoản và thống nhất phạm vi dữ liệu theo [W29](POLICY.md). Không tạo xung đột phiên thật để thử cảnh báo.

- [ ] **P03/W31** Chờ điều kiện W29. Kiểm tra trên thiết bị thật bằng [phiếu W31](PILOT.md#kịch-bản-w31), gồm đổi người, tin trùng, kết quả riêng, xung đột web và nhắc theo hạn sửa. Xác minh quyền truy cập web trước khi mở cho người khác.

- [ ] **P03/W30** Khi được phép thử lại, xác nhận thẻ đến đúng tài khoản và thao tác Trả lời trên thiết bị thật, gồm danh sách và lời nhắc gộp. Kiểm tra lại câu hỏi lồng, mốc trong tên việc và hạn nộp. Kiểm tra AI riêng theo P03c. W30 thay các ca giao bằng nháp, cảm xúc và bổ sung từng tin của W23–W27.

- [ ] **P03a** Xác minh chủ phiên Zalo, nhóm thử, người nhận và giám sát. Đóng Zalo Web cùng tài khoản, không bật đồng thời ở hai máy.
- [ ] **P03b** Thử Z01–Z03 trên thiết bị thật với AI tắt. Kiểm tra mention, ID tin trả lời, tạo ngay, mã xác nhận thay đổi 10 phút, đủ kết quả, lịch gửi, phục hồi sau ngắt mạng.
- [ ] **P03c** A26 đã thử KITANI với hai câu. Cần phạm vi thử riêng cho OpenAI thật và chuyển dự phòng. Không tái sử dụng phê duyệt ba lệnh của W26. Đo chất lượng câu tự do trên dữ liệu mẫu. Ghi trường hợp sai và cập nhật bộ A19.
- [ ] **P03d** Xác nhận nơi nhận Telegram, kiểm tra cảnh báo và phục hồi. Chuẩn bị giám sát ngoài VPS cho P04. Nếu không bật kênh này, ghi quyết định và cách phát hiện sự cố.
- [ ] **P03e** Người giám sát tổng hợp bằng chứng đã ẩn dữ liệu. Ghi trường hợp chưa đạt, kiểm lại bản sửa rồi mới đánh dấu P03.

## P — Kiểm định và phát hành

- [x] **P01** Chốt D1–D4, mô hình quyền, cấu hình ít quyền và phạm vi dữ liệu cho bản thử. Xem SPEC và OPERATIONS.
- [x] **P02** Kiểm tra A01–A12 bằng dữ liệu giả tại `0719430`, A01–A21 tại `21ad155` và A22 tại `3bdd977`. Ghi kết quả test và ngoại lệ môi trường trong ACCEPTANCE. Nếu đổi code sau kiểm thử, kiểm lại ứng viên trước phát hành.
- [ ] **P03** Đang dừng. Khi đủ điều kiện, xác minh phiên và nhóm thử, chạy Z01–Z03 có giám sát. Xác nhận không nhắn sai nhóm và không gửi lặp.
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
| 25/12/2026 | `36ca62b`, `5122cc0`, `73e1cf9`, `1f86ad5` | Giao việc và duyệt, lịch nhắc và báo cáo, dashboard, diễn giải AI. Kiểm tra lần lượt 16, 21, 22 và 24 ca công việc đạt. |
| 25/12/2026 | `0719430` | Bảo toàn lệnh lấy bù, chặn agent đa dụng chạy theo lịch. 25/25 ca nghiệp vụ đạt. Typecheck backend và web đạt. Toàn bộ 3.755 ca gồm 3.745 đạt, 0 lỗi, 10 bỏ qua. Đã chạy bù đủ 10 ca trong image ứng dụng, 15/15 đạt gồm 5 ca trùng. |
| 25/12/2026 | `0719430` | Build và khởi động Compose thành công. A11 kiểm tra HTTP 200/401/403, giao diện với dữ liệu giả. A12 phục hồi khác volume và kiểm tra hai image. Xem [bằng chứng](ACCEPTANCE.md). Chưa thử tài khoản thật. |
| 25/12/2026 | `57aee10`, `bcedf77`, `599755b`, `21ad155` | W11–W21. 43/43 ca công việc đạt gồm 128 câu tiếng Việt. Typecheck backend và web đạt. 3.773 ca toàn dự án, 3.763 đạt, 0 lỗi, 10 bỏ qua. Chạy bù 15/15 đạt, gồm đủ 10 ca trước đó và 5 ca trùng. |
| 25/12/2026 | `21ad155` | Build, khôi phục A12 trên volume tạm, Docker dev healthy, HTTP 200/401/403, UI giả 390 và 1.366 px đạt. [Bằng chứng A13–A21](ACCEPTANCE.md). Kiểm tra upstream không có commit còn thiếu. Chưa thử dịch vụ thật, chưa triển khai VPS. |
| 25/12/2026 | `3bdd977` | W22. Kiểm tra kiểu và 170/170 ca liên quan đạt. Toàn bộ 3.777 ca đạt sau khi chạy bù 10 ca HEIC và yt-dlp. [A22](ACCEPTANCE.md#a22) kiểm tra giao diện sáng, tối và di động với API giả. Docker dev đã cập nhật, listener trực tuyến, giữ phiên và dữ liệu. |
| 25/12/2026 | `4d34f42` | W23. Kiểm tra kiểu và 3.785 ca đạt sau khi chạy bù 10 ca. Mô phỏng 25 lệnh, kiểm tra Overview trên Chrome và triển khai Docker dev. Xem [A23](ACCEPTANCE.md#a23). Chưa nghiệm thu lại trên nhóm. |
| 25/12/2026 | `0de806b` | W24. Kiểm tra kiểu và 3.795 ca đạt sau khi chạy bù 10 ca. Diễn tập A12 với W23, sao lưu SQLite và cập nhật Docker dev. Phiên đã kết nối. [A24](ACCEPTANCE.md#a24) chờ xác minh cảm xúc thật. |
| 25/12/2026 | `c40bf52` | W25. Kiểm tra kiểu và 3.800 ca đạt sau khi chạy bù 10 ca. Mô phỏng hai cách ghi hạn trên image ứng dụng. Đã cập nhật Docker dev và kiểm tra kết nối. [A25](ACCEPTANCE.md#a25). |
| 25/12/2026 | `22c956c` | W26. Kiểm tra kiểu và 3.808 ca đạt sau khi chạy bù 10 ca. Thử ba lệnh mẫu, hai lượt KITANI và một lệnh xử lý tại máy. Docker dev đã cập nhật. [A26](ACCEPTANCE.md#a26). |
| 25/12/2026 | `46d43db` | W27. Typecheck và 3.813 ca đạt sau khi chạy bù 10 ca. Docker dev đã cập nhật. [A27](ACCEPTANCE.md#a27). |
| 28/12/2026 | `e16ab77` | W28. Typecheck và 3.820 ca đạt sau khi chạy bù 10 ca. Đã dựng image riêng, chưa triển khai lên tài khoản thật. [A28](ACCEPTANCE.md#a28). |
| 28/12/2026 | `83d75f1` | W29. Kiểm thử ngoại tuyến Chrome và Edge đạt, không phát sinh yêu cầu mạng từ trang. Không chạy lại bot. [A29](ACCEPTANCE.md#a29). |
| 29/12/2026 | `63ff1b6` | W31. Kiểm tra kiểu đạt. 3.825 ca đạt sau chạy bù 10 ca. Kiểm tra image riêng với 12 lệnh và một sự kiện lặp. Thử web ngoại tuyến. [A31](ACCEPTANCE.md#a31). |
| 29/12/2026 | `bd9855e` | W30. Kiểm tra kiểu đạt. 3.818 ca đạt sau chạy bù 10 ca. Image W30 kiểm tra luồng giả, trang web thử ngoại tuyến. [A30](ACCEPTANCE.md#a30). |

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
