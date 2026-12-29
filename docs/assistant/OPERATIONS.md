# Vận hành máy phát triển và chuẩn bị VPS

[Checklist](CHECKLIST.md) · [Nghiệp vụ](SPEC.md) · [Kiểm định](ACCEPTANCE.md) · [Cập nhật](UPSTREAM.md)

## Công việc W31

- Dùng dữ liệu giả cho tới khi P03 được mở lại. Xem [luồng W31](SPEC.md#sửa-và-hoàn-thành-w31) và [kiểm định](ACCEPTANCE.md#a31). Công cụ soạn tay W29 hoạt động riêng.
- **Chỉnh sửa** nằm trong chi tiết việc đang mở. Sửa tên, yêu cầu kết quả hoặc hạn rồi bấm **Lưu thay đổi**. Ô ngày giờ dùng định dạng trình duyệt theo giờ Việt Nam. **Hủy** đóng hộp thoại. Khi có xung đột, chọn **Tải lại** rồi đối chiếu trước khi nhập lại. Bộ lọc vẫn giữ sau khi lưu, việc vừa sửa có thể ra khỏi bộ lọc.
- `PATCH /api/work/:accountId/:groupId/:number` yêu cầu phiên quản trị, nhóm còn trong danh sách, JSON gồm `version` lấy từ chi tiết và các mục đổi trong `title`, `expected`, `due` (UTC, có mili giây). Mã 409 khi phiên bản cũ hoặc việc đã đóng. API từ chối trường khác, kể cả người thao tác, chủ việc, người nhận và trạng thái. Không chia sẻ mật khẩu dashboard cho người chỉ cần xem một việc.
- Trước lần nâng cấp có dữ liệu, sao lưu nhất quán SQLite và thử khôi phục riêng. Khi khởi động, W31 chuyển người đang chờ nhận sang đang làm, chuyển việc chờ duyệt đủ kết quả sang hoàn thành, đưa trường hợp còn thiếu về đang mở. Bỏ đề nghị gia hạn còn treo, giữ hạn có hiệu lực, kết quả và nhật ký. Dừng lịch chờ của việc đã đóng. Muốn quay lại trạng thái nghiệp vụ cũ cần dùng bản sao trước nâng cấp.

## Công việc W30

Giữ dừng P03. Kiểm tra mã bằng môi trường cô lập, không mở dịch vụ giữ phiên thật. [Cú pháp W30](SPEC.md#giao-việc-trực-tiếp-w30) · [Kiểm thử](ACCEPTANCE.md#a30).

- Trang **Công việc** tự chọn nếu chỉ có một nhóm. Chọn thẻ để lọc nhanh, bấm lại để bỏ lọc. Có thể tìm theo tên không dấu, người nhận hay mã rồi sắp xếp theo hạn, cập nhật gần đây hoặc tiến độ thấp. Thẻ đếm theo nhóm. Quá hạn là một phần của Đang mở.
- Bấm dòng để xem từng người, kết quả, vướng mắc, lịch sử và lịch nhắc. Tiến độ là trung bình phần trăm. Cột đã nộp đếm người thực sự gửi kết quả. Nút **Báo cáo** mở nội dung theo danh sách đang lọc. Bấm **Sao chép** khi đã kiểm tra quyền chia sẻ. Báo cáo không tự gửi.
- SQLite thêm cột nullable `work_links.position` khi khởi động. Không điền lại thứ tự cho các tin cũ. Lưu thứ tự theo ID bản tin sau khi gửi. Không đoán từ tên hay thứ tự truy vấn mới. Khi mất thông báo, đối chiếu trên web trước khi giao lại.
- Không gửi báo cáo trống. Chống lặp theo ID cả trước biên nhận khi đã xử lý hoặc đang chờ AI. Hai lệnh khác ID vẫn là hai lệnh. Giữ hàng đợi W28, trần gửi chủ động và đối soát tin chưa rõ kết quả. Kênh hội thoại có chỉ báo đang nhập. Luồng công việc không phát tín hiệu gõ giả. Không có bảo đảm tránh cờ spam hoặc được phép dùng kênh cá nhân.

## Soạn tin ngoại tuyến W29

**Tạm dừng P03 và giữ dịch vụ bot dừng.** Không khởi động Docker để xem dashboard, thử lại QR hoặc kiểm tra phiên. Hồ sơ đang bật có thể tự đăng nhập khi dịch vụ chạy. Chưa chuyển sang Bot API. Xem [căn cứ và hướng xử lý](POLICY.md).

1. Mở tệp [SOAN-TIN.html](SOAN-TIN.html) bằng Chrome hoặc Edge. Nếu xem trên GitHub, tải riêng tệp HTML từ nhánh `develop` bằng **Download raw file**, rồi mở bản đã lưu trên máy. Không cần máy chủ, mật khẩu, mã QR, ID nhóm hay khóa API.
2. Chọn **Giao việc**, **Nhắc hạn** hoặc **Báo kết quả**. Bấm **Điền ví dụ** để thử với dữ liệu giả. Ví dụ ở khung xem trước ban đầu chỉ để minh họa. Mã việc là tùy chọn, chẳng hạn `#002`. Nhập nhiều tên cách nhau bằng dấu phẩy.
3. Kiểm tra bản xem trước, đặc biệt là ngày theo thứ tự ngày/tháng/năm và giờ Việt Nam. Ô nhập có thể dùng định dạng ngày và giờ của hệ điều hành. Kiểm tra đồng hồ máy. Giao việc cần hạn trong tương lai. Nhắc hạn cho phép đã đến hạn. Báo kết quả không cần hạn.
4. Bấm **Duyệt tin** rồi **Sao chép tin**. Nếu trình duyệt chặn sao chép, phần văn bản sẽ được chọn để nhấn Ctrl+C. Có thể thử dán vào trình soạn thảo văn bản trống khi đang ngoại tuyến. Thay đổi nội dung hoặc đổi mẫu cần duyệt lại.
5. Khi được phép gửi thủ công, tự kiểm tra tài khoản, nhóm và tên người nhận trong ứng dụng chính thức. Muốn gắn thẻ thật, thay tên bằng lựa chọn từ gợi ý `@`. Muốn báo kết quả đúng luồng, chọn **Trả lời** trên tin giao việc trước khi dán. Không dùng để gửi hàng loạt hoặc tiếp tục gửi trên tài khoản bị hạn chế.

**Giới hạn.** Mỗi mẫu giữ nháp riêng trong bộ nhớ của trang. Xóa nội dung chỉ xóa mẫu đang mở. Tải lại hoặc đóng trang để bỏ toàn bộ. Không đồng bộ với DB, không sinh mã, gửi tin, lập lịch, xác thực người duyệt hay theo dõi việc đã giao. Cảnh báo dữ liệu riêng dựa trên một số dấu hiệu đơn giản, có thể bỏ sót. Tránh nhập bí mật. Kiểm tra cả lịch sử và đồng bộ bộ nhớ tạm của hệ điều hành, tiện ích trình duyệt và nơi dán.

## Khởi động trên máy cá nhân

Các lệnh dưới đây dành cho giai đoạn được phép triển khai lại. Không dùng cho W29.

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

## Tổng quan và AI công việc

Tổng quan phân biệt trợ lý đa dụng với hồ sơ chỉ dùng trong nhóm công việc. Khi chỉ chạy hồ sơ công việc, trang hiển thị dịch vụ ưu tiên, dự phòng, lệnh hôm nay, việc đang mở, việc hoàn thành và lượt AI. Cảnh báo thiếu LLM đa dụng chỉ liên quan tới trợ lý đa dụng. Không cần chép khóa công việc vào cấu hình chung.

Số lệnh gồm cả trợ giúp, tra cứu và thao tác nháp trong các nhóm đã chọn. Việc chỉ xuất hiện khi đã tạo thành công. Lượt AI gồm cả thao tác thử kết nối, tính chung các hồ sơ. Câu hiểu được tại máy có thể không phát sinh lượt AI. Trang tự cập nhật khoảng 30 giây một lần.

## AI công việc

1. Đăng nhập quản trị và mở [AI công việc](http://127.0.0.1:3900/work-ai). Mặc định cả hai dịch vụ và dự phòng đều tắt, ngân sách bằng 0. Cấu hình này dùng chung các hồ sơ công việc trên máy chủ. Chỉ bật khi chính sách của tất cả nhóm cho phép.
2. Ở dòng KITANI, chọn **Thiết lập** lần đầu hoặc **Cấu hình** nếu đã có khóa. Bật dịch vụ, chọn model đề xuất, nhập khóa riêng khi cần rồi **Lưu thay đổi**. Khóa đã lưu không xuất hiện trên màn hình. Bấm **Đổi khóa** để thay hoặc biểu tượng thùng rác rồi **Tắt và xóa khóa** để xóa. Khi thu hồi, nhớ thu hồi cả tại nhà cung cấp.
3. Trong **Ngân sách tháng**, chọn **Sửa**, nhập trần USD lớn hơn 0 theo mức đã duyệt rồi lưu. Mức 0 chặn cả lượt miễn phí và thử kết nối. **Đã bật** chỉ nói về cấu hình. Dùng **Thử kết nối → Gửi thử** để gửi một câu mẫu tới đúng dịch vụ. Lượt thử có thể tính phí. Không gửi khóa cho AI hay ghi vào Git.
4. Khi được phép chuyển dữ liệu, thiết lập OpenAI bằng khóa khác và thử kết nối riêng. Bật **Tự động chuyển sang OpenAI**, đọc thông báo rồi lưu. Nếu chưa có khóa, công tắc này mở phần thiết lập và nút **Lưu và bật dự phòng**. Tắt dịch vụ hoặc xóa khóa sẽ tắt chuyển dự phòng. Dùng **Đổi ưu tiên** nếu cần đổi thứ tự.
5. **Làm mới** tải lại trạng thái. Mở **Chi tiết** tại phần lượt gọi để xem token vào, ra, ước phí và kết quả gần nhất của từng dịch vụ. Phí dưới một xu được rút gọn trên màn hình chính. Con số này chưa trừ ưu đãi. Kiểm tra số tiền thực tế tại nhà cung cấp. Trang không tự gọi model hay đọc số dư khi tải.

Danh sách gợi ý cài sẵn trong [work-ai-options.ts](../../web/src/pages/work-ai-options.ts) gồm 4 model [KITANI](https://kitani.ai/docs/free-tier) và 3 model OpenAI ([Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [4.1 nano](https://developers.openai.com/api/docs/models/gpt-4.1-nano), [4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini)). Khi chọn model, ứng dụng điền giá tham khảo đã đối chiếu ngày 25/12/2026. Để dùng model khác, chọn **Tự nhập mã model**, nhập mã và đơn giá trong **Cài đặt nâng cao**. Kiểm tra quyền dùng, giá hiện tại và hỗ trợ ZDR trước khi bật. Không có cam kết miễn phí cho từng lượt.

| Dịch vụ | Giao thức và giá trị khởi tạo | Dữ liệu |
|---|---|---|
| [KITANI](https://kitani.ai/docs) | `https://api.kitani.ai/v1/chat/completions` · `qwen/qwen4-35b-a3b` · 8 giây | Luôn gửi `kitani.zero_data_retention=true`. Nếu model không hỗ trợ, kiểm tra cấu hình |
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-6-luna) | `https://api.openai.com/v1/responses` · `gpt-6-luna` · 12 giây | Gửi `store:false`. Cờ này không bảo đảm Zero Data Retention. Kiểm tra chính sách lưu dữ liệu của tổ chức |

- Giá khởi tạo theo triệu token vào/ra là 0,045/0,30 USD và 0,10/0,50 USD tương ứng. Kiểm tra [danh mục KITANI](https://api.kitani.ai/v1/models), giá và quyền truy cập thực tế trước khi thử. Khóa mã hóa trong SQLite, dashboard chỉ báo đã lưu hay chưa. Mã hóa phụ thuộc khóa của volume.
- Tối đa một lượt mỗi dịch vụ cho một lệnh. Lỗi mạng, hết thời gian, HTTP 408, 429, 5xx, 402 hay phản hồi không hợp lệ cho phép dự phòng khi đã bật. Tạm nghỉ ít nhất 60 giây sau ba lỗi tạm thời liên tiếp hoặc lỗi số dư, có xét Retry-After dạng số giây. Lỗi khóa, quyền, yêu cầu sai, thiếu thông tin cần hỏi người giao, hết ngân sách hoặc đã gỡ quyền đều không chuyển. Lệnh chuẩn, nhắc và báo cáo vẫn dùng được khi AI tắt.
- Mỗi tháng theo giờ Việt Nam, bot giữ trước chi phí ước tính của đầu vào và tối đa 900 token đầu ra. Sau đó đối chiếu số token dịch vụ trả về. Khi chưa biết chi phí do mất mạng, thiếu thống kê hoặc tiến trình dừng giữa lượt, vẫn giữ dự toán. Chi phí thực tế có thể khác.

### Đối chiếu luồng diễn giải W26

Khi bot hỏi lại, đối chiếu lượt và trạng thái lần gọi gần nhất trên trang AI công việc. Thử từng tin để dễ phân biệt lượt của nhóm khác. Lệnh rõ ràng có thể không phát sinh lượt nào. Lệnh cần diễn giải có thể gọi dịch vụ ưu tiên và chuyển dự phòng theo các điều kiện ở trên. Trường hợp trả về thiếu thông tin hợp lệ không tự gọi lại. Không có yêu cầu nhập lại khóa khi cập nhật W26.

Thử các [mẫu W26](PILOT.md#thử-diễn-giải-w26) để phân biệt lỗi dịch vụ và câu cần bổ sung. Nếu có kết quả nhưng bot vẫn thiếu hạn, kiểm tra cách ghi ngày, giờ và các mốc cạnh tranh. Có thể tách riêng `Việc:`, `Hạn:`, `Kết quả:`. Khi đối soát, chỉ ghi số lượt, thời điểm và loại lỗi, không sao chép nội dung nhóm hay khóa.

## Tài khoản cá nhân thử nghiệm

Quét QR cấp một phiên web cho backend bằng tài khoản đang đăng nhập trên điện thoại. Tin nhắn gửi đi mang danh tính tài khoản đó. Hồ sơ tắt vẫn có thể lưu phiên. Nếu đã quét nhầm tài khoản cá nhân, giữ hồ sơ tắt, kiểm tra và thu hồi đúng phiên trong danh sách thiết bị đăng nhập của Zalo. Quét lại bằng điện thoại đang dùng tài khoản chuyên dụng trước khi bật hồ sơ, hoặc tạo hồ sơ tách biệt và giữ hồ sơ cũ tắt. Không đưa mật khẩu Zalo vào dashboard.

Tin đến đi theo luồng Zalo → listener trong Docker → bộ lọc nhóm và UID → xử lý lệnh, lưu việc → gửi trả qua Zalo. Máy phát triển ngủ hay tắt thì bot dừng. Khi đã chuyển sang VPS có phiên hợp lệ và mạng, không cần bật máy cá nhân hay mở trình duyệt. Dùng tài khoản khác ở trình duyệt khác được. Tránh mở Zalo Web cùng tài khoản với listener kể cả trên Cốc Cốc hoặc hồ sơ trình duyệt riêng.

Hồ sơ `pilot` nằm trong volume máy đã khởi tạo. Máy clone mới chưa có hồ sơ này. Một hồ sơ trống không tạo tài khoản Zalo tại nhà cung cấp.

1. Tại Accounts, chọn hồ sơ có sẵn hoặc thêm tài khoản **cá nhân** mã `pilot`. Để tắt. Kiểm tra đúng loại trước khi đăng nhập vì loại kênh không đổi được sau khi tạo.
2. Bật trả lời nhóm, bắt buộc @mention. Tắt nghe thụ động, tự kết bạn, tự thả cảm xúc và chỉ báo gõ. Chọn danh sách người được phép, ban đầu để trống. Hạn chế công cụ ngoài phạm vi thử nghiệm.
3. Bật **Chỉ dùng trong nhóm công việc** trong phần Sửa của tài khoản cá nhân. Để trống danh sách thì mọi nhóm và tin riêng bị chặn. Tài khoản cá nhân tạo mới trên dashboard mặc định áp dụng chế độ này. Tài khoản cũ dùng chế độ thông thường đến khi bật. Tắt chế độ sẽ quay lại bot đa dụng có thể nhận tin riêng và các nhóm khác.
4. Trong **[AI công việc](http://127.0.0.1:3900/work-ai)**, chỉ cấu hình model và khóa đã được duyệt khi thử AI. Cài đặt nhà cung cấp của trợ lý đa dụng tách riêng. Không dùng hội thoại thật làm mẫu. Lệnh đúng mẫu và lịch nhắc không cần AI. Trong chế độ công việc, bot bỏ qua tin thường, lưu thông tin người gọi và hoạt động của nhóm khi nhận lệnh.
5. Chỉ khi có người vận hành và nhóm thử được phép, dùng tài khoản Zalo dành riêng cho bot, vào Login QR rồi quét bằng ứng dụng Zalo trên điện thoại. Không chia sẻ ảnh QR hoặc cookie. Chỉ chạy một listener cho một tài khoản.
6. Trong **Allowlist**, chọn **Trả lời tất cả mọi người** nếu cho phép mọi thành viên nhóm công việc gọi bot. Khi bật chế độ ở bước 3, quyền này áp dụng cho các nhóm đã chọn và cả nhóm được thêm sau này. Nếu chỉ cho phép một số người, nhập UID từng người vào danh sách giới hạn. Danh sách UID trống ở chế độ giới hạn sẽ chặn cả lệnh `@Bot trợ giúp`.
7. Khi thiết lập lần đầu, bật tài khoản với danh sách nhóm còn trống, mở Sửa → Chọn nhóm từ Zalo, chọn đúng ID rồi lưu. Có thể nhập ID nhóm thủ công và bấm Thêm khi chưa kết nối. Tên nhóm có thể trùng. Thử tin không gọi, tin riêng, tin ở nhóm khác và tin có @mention thật trong nhóm thử. Theo dõi kết nối và tắt ngay nếu có phản hồi ngoài dự kiến.
8. Khi mất phiên, dừng listener trùng, kiểm tra cảnh báo tài khoản rồi đăng nhập lại có người giám sát. Không lặp đăng nhập hoặc gửi dồn. `zca-js` không chính thức, có rủi ro khóa tài khoản.

## Phiên Zalo Web và nhịp gửi W28

Hồ sơ cá nhân dùng `zca-js` 2.3.0. [Mã đăng nhập](../../src/zalo/zalo-client.ts) gọi thư viện để lấy QR và lưu thông tin phiên đã mã hóa. Thư viện đọc một phần HTML của trang đăng nhập, trao đổi qua HTTP và nhận sự kiện qua WebSocket. Không có trình duyệt tự cuộn hay bấm nút. Thay đổi ở bước xác thực, cấu trúc trang đăng nhập, giao thức hoặc chính sách của nền tảng có thể làm kết nối ngừng hoạt động. Thay đổi bố cục trò chuyện đơn thuần thường ít ảnh hưởng.

Khi tài khoản bị hạn chế, giữ dịch vụ dừng, kiểm tra thông báo trong Zalo và liên hệ [Trung tâm trợ giúp Zalo](https://help.zalo.me/). Không suy ra lý do khóa từ mã thoát container, mã ngắt kết nối hoặc tốc độ trả lời. Tránh thử lại QR liên tục. Chỉ tiếp tục khi quyền sử dụng đã rõ. Một container đang dừng vẫn có thể đăng nhập bằng phiên đã lưu nếu khởi động lại với hồ sơ đang bật. Không dùng lệnh khởi động bot chỉ để xem dashboard trong thời gian này.

- **Cấu hình → [Gửi tin trên Zalo](http://127.0.0.1:3900/tuning/sending) → Khoảng chờ gửi tin công việc**. Mặc định 3 giây, có thể đặt 0–30 giây bằng dashboard hoặc `WORK_SEND_GAP_SECONDS`. Thay đổi trên dashboard áp dụng từ lần chờ tiếp theo. Mức tối thiểu chung `SEND_DELAY_MIN_MS` vẫn có hiệu lực nếu cao hơn.
- Mỗi tài khoản công việc có một hàng đợi chung cho các nhóm. Chờ trước mỗi lượt gửi phản hồi, bản nháp, thông báo gắn thẻ và lời nhắc. Thời gian xử lý lệnh, AI, xếp hàng và giới hạn gửi chủ động có thể kéo dài thời gian thực tế. Biên nhận kỹ thuật và đăng nhập nằm ngoài hàng đợi này. Mục đích là tránh gửi dồn. Không có ngưỡng đã được Zalo xác nhận là an toàn.
- Khi mất kết nối, bỏ tin còn chờ của phiên đó. Tin đã chuyển cho Zalo có thể vẫn đến. Việc đã ghi trong DB vẫn tồn tại. Kiểm tra trước khi giao lại. Các mốc chưa gửi vẫn theo chính sách lịch nhắc hiện hành.
- Nếu nhận mã đóng 3000 hoặc 3003, hoặc 5 phiên liên tiếp đều vừa mở đã đóng trong dưới 5 giây, dừng listener của hồ sơ công việc, lưu trạng thái tắt và báo trên Accounts. Lỗi mạng chưa mở được phiên vẫn theo cơ chế thử lại với thời gian chờ tăng dần. Sau khi khởi động lại, lý do tạm dừng trong bộ nhớ mất đi nhưng trạng thái tắt vẫn được giữ nếu DB ghi thành công. Chỉ bật lại thủ công sau khi kiểm tra.

Kênh Zalo Bot API chính thức của repo sử dụng token. Chế độ nhóm công việc hiện yêu cầu kênh cá nhân. Trước khi chuyển kênh, xác minh khả năng tham gia nhóm hiện có, nhận mention, trả lời theo ID tin, cảm xúc và quyền chủ động nhắc việc từ tài liệu chính thức hiện hành.

## Theo dõi kết nối và nhận cảnh báo

[Accounts](http://127.0.0.1:3900/accounts) làm mới mỗi 10 giây. Thanh bên kiểm tra mỗi 15 giây và Overview mỗi 30 giây. Khi mất kết nối, bot tạm hoãn gửi nhắc và bản tin. Một HTTP healthcheck thành công chỉ xác nhận backend còn phục vụ.

| Hiển thị | Kiểm tra |
|---|---|
| Đã lưu phiên QR | Có thông tin đăng nhập đã lưu. Xem thêm trạng thái kết nối để biết phiên còn hoạt động hay không |
| Đang tắt / Chưa kết nối | Kiểm tra tài khoản đã chọn, quyền bật và trạng thái đăng nhập |
| Đang kết nối / Đang kết nối lại | Kiểm tra mạng, tránh mở đồng thời Zalo Web cùng tài khoản. Chờ cơ chế thử lại |
| Đã kết nối Zalo | Listener vừa báo kết nối. Xác minh bằng một lệnh trong nhóm thử được phép |
| Tạm dừng · kiểm tra phiên | Đã dừng tự kết nối lại. Kiểm tra tài khoản trên điện thoại, các phiên đang hoạt động và quyền sử dụng trước khi bật lại |
| Cần kiểm tra phiên | Có lỗi khởi động hoặc nhiều lần rớt liên tiếp. Kiểm tra mạng, phiên Web cạnh tranh và thiết bị đăng nhập trước khi quét QR lại |

**Telegram tùy chọn** dùng chung cho các tài khoản cá nhân của tiến trình. Mặc định tắt. Sau khi duyệt nơi nhận, đặt `WORK_TELEGRAM_TOKEN` và `WORK_TELEGRAM_CHAT_ID` trong `.env.dev` cục bộ, hoặc tệp môi trường riêng của VPS khi được duyệt. Không công khai token hoặc ID. Tạo lại container bằng `docker compose -f compose.dev.yaml up -d --no-build --wait bot` vào lúc có thể ngắt dịch vụ. Xóa hai biến rồi tạo lại để tắt. Dòng “đã cấu hình” chỉ cho biết có cả hai biến, cần kiểm tra gửi nhận thật trong P03.

- Cứ 10 giây kiểm tra một lần. Cảnh báo khi mất kết nối từ 60 giây hoặc nghi phiên lỗi. Không lặp cảnh báo cùng sự cố sau khi gửi thành công. Chờ kết nối lại ổn định 60 giây trước khi báo phục hồi. Nếu gửi lỗi, xem Accounts và kiểm tra lại sau 5 phút. Thông báo chung không chứa ID tài khoản, tên nhóm, lệnh, khóa hay QR.
- Trạng thái cảnh báo nằm trong bộ nhớ. Tắt hồ sơ có chủ đích hoặc khởi động lại tiến trình sẽ xóa trạng thái. Nếu máy mất mạng hoàn toàn, Docker dừng hoặc VPS tắt, bot không thể chủ động gửi Telegram. Cần một dịch vụ giám sát độc lập cho VPS, đặt ngoài máy chủ và kiểm tra đường truy cập có giới hạn. Không mở dashboard công khai.

## Theo dõi tại máy phát triển

- Vào [Công việc](http://127.0.0.1:3900/work), chọn đúng tài khoản và ID nhóm. Dùng bộ lọc quá hạn, vướng mắc, đang mở, hoàn thành hoặc đã hủy. Bấm vào một dòng để xem người giao, người nhận, tiến độ, kết quả, lịch sử và các mốc nhắc. Dùng **Làm mới** sau thay đổi. Khi chưa có nhóm, trang dẫn về Accounts.
- Kiểm tra `SCHEDULER_ENABLED`, trạng thái kết nối, quyền trả lời, danh sách nhóm, UID và công tắc bot của hội thoại. Nhóm cần có ít nhất một lệnh hợp lệ để bot biết đúng hội thoại trước khi gửi chủ động. Dùng `@Bot trợ giúp` trong nhóm được phép khi bắt đầu kiểm định. Tránh dùng chung một hồ sơ với bot đa dụng. Lịch kiểu agent bị chặn trên hồ sơ công việc. Rà soát lịch gửi văn bản cũ vì chúng dùng chung hạn mức.
- Mặc định quét mỗi 30 giây. Hàng đợi chủ động giãn cách toàn cục 20 giây và còn có thời gian chờ của từng nhóm. Mốc thời gian là lúc đủ điều kiện gửi. Tin có thể tới muộn. Mặc định tối đa 10 tin chủ động mỗi nhóm mỗi ngày. Bot gom các nhắc cùng đợt trong giới hạn tin nhắn. Báo cáo sáng chiếm một suất riêng. Nếu bị chặn, kiểm tra trạng thái thay vì nâng trần.
- Mốc đến hạn mà chưa thể gửi có thể được xét lại trong chưa đầy 60 phút. Báo cáo sáng chỉ lên lịch trong khoảng 08:00 đến trước 09:00 tại Việt Nam. Nếu máy ngủ suốt khoảng này thì không có bản tin hôm đó. Trạng thái **Cần đối soát** nghĩa là có thể tin đã đến Zalo dù chưa nhận xác nhận. Kiểm tra trên điện thoại và đối chiếu mã, mốc, người nhận trước khi xử lý thủ công. Không tự đặt lại trạng thái. Nếu bị từ chối rõ ràng, hệ thống hoàn suất gửi và ghi **Zalo từ chối**.
- Bot lưu việc, người nhận, kết quả, nhật ký, mã chống trùng và lịch nhắc vào SQLite. Lệnh giao thiếu dữ liệu không lưu nháp. Mã xác nhận cho thay đổi việc cũ hết hiệu lực sau 10 phút. Gỡ quyền nhóm dừng truy cập và gửi. Dữ liệu trước đó vẫn còn, có thể xem lại nếu chọn lại nhóm. Xóa tài khoản sẽ xóa luôn phần dữ liệu công việc. Trước khi dùng dữ liệu công ty, thống nhất thời hạn lưu, quyền quản trị, bảo vệ volume và quy trình xóa với công ty.
- Khi thử thật, dùng [phiếu P03](PILOT.md). Chi tiết vận hành có thông tin nội bộ chỉ ghi trong hệ thống được phép của công ty. Không đưa ảnh màn hình thật lên fork.

## Kiểm tra gắn thẻ và trả lời W27

W30 giữ gắn thẻ thật theo UID sau giao dịch ghi việc. Danh sách dài có thể chia tin tại ranh giới người nhận. Khi thiếu ID trả về, tra cứu lại trước khi thử lệnh khác.

## Kiểm tra cảm xúc trên nháp W24

Chỉ áp dụng cho các phiên bản W24–W29. W30 ngừng xử lý cảm xúc trên nháp và không chạy lại nháp giao từ bản cũ.

- Trước khi nâng cấp, giữ image cũ và sao lưu SQLite nhất quán bằng API backup của SQLite vào nơi riêng có giới hạn truy cập. Kiểm tra `PRAGMA quick_check` trên bản sao và giữ khóa tương ứng. Bản sao trong cùng volume chỉ dùng để quay lui cục bộ, không phòng được mất volume. Không đưa dữ liệu vào Git.

## Diễn tập A12 với dữ liệu giả

Giữ image trước khi build phiên bản mới dưới một tag cục bộ riêng, ví dụ `docker image tag zalo-assistant-dev:local zalo-assistant-dev:before-upgrade`. Chọn tag chưa dùng. Bản trước cần hỗ trợ trường danh sách nhóm của W01. Sau khi build bản mới, chạy lệnh sau với tên image đã giữ.

```sh
node ops/assistant/rehearse-restore.mjs zalo-assistant-dev:before-upgrade zalo-assistant-dev:local
```

Script chỉ dùng image cục bộ, tự tạo hai volume có nhãn riêng và kiểm tra nhãn trước khi dọn. Không gắn volume đang chạy, không đọc `.env.dev`, không mở mạng hoặc khởi động listener. Lần lượt tạo tài khoản mẫu tắt ở bản cũ, nâng schema, tạo một việc hai người, đánh dấu một lần gửi chưa rõ, đóng DB, chép sang volume khác, kiểm tra tính toàn vẹn rồi mở lần lượt bằng bản mới, cũ và mới. `restoreMs` đo thời gian sao chép và kiểm tra lần đầu trên dữ liệu giả. Không dùng thời gian này để cam kết thời gian phục hồi của VPS.

Khi quay lại bản W10, tắt hồ sơ trước. Bản cũ không hiểu nháp cập nhật trạng thái và có thể dùng cấu hình AI đa dụng. Đối soát nháp đang chờ, phục hồi bản sao tương thích và kiểm tra quyền dữ liệu trước khi bật. A12 kiểm tra đọc dữ liệu việc cốt lõi trên hai image, không chứng minh mã cũ xử lý được mọi nháp mới.

## VPS sau nghiệm thu

**Chưa triển khai VPS.** Chỉ thực hiện sau khi các mục P trong [checklist](CHECKLIST.md) đủ bằng chứng và chủ dự án duyệt đợt triển khai. Dùng máy thử riêng trước khi áp dụng cho công ty.

1. Ghi tag/SHA đã duyệt, SHA đang chạy, định danh image cũ và schema DB. Chọn một phiên bản cụ thể, tránh tự kéo code mới khi chuẩn bị phát hành. Tạo môi trường độc lập, dùng `docker-compose.prod.yml` và project ổn định `zalo-assistant-prod`. Kiểm tra tên container cố định `zalo-agent`, tên image và cổng host chưa bị dịch vụ khác sử dụng.
2. Tạo `.env.production` từ `.env.production.example` trên máy chủ, giới hạn quyền đọc. Tạo khóa riêng và mật khẩu mạnh cho môi trường mới. Không dùng lại tệp dev. Khi nâng cấp phải giữ khóa production cũ. Dùng `DATA_DIR=/data`, không ghi đè host lắng nghe bên trong container. Đặt `ZALO_AGENT_DATA_DIR` trong `.env` của Compose nếu dùng thư mục host, đảm bảo UID 1001 ghi được.
3. Giữ dashboard sau HTTPS có giới hạn truy cập hoặc VPN. Nếu đặt sau proxy TLS, cấu hình proxy chuyển tiếp IP đúng và bật `DASHBOARD_BEHIND_PROXY=true`. Không công khai cổng 3900. Kiểm tra firewall, dung lượng đĩa và chính sách lưu log.
4. Trước thay đổi DB, dừng ghi rồi sao lưu toàn bộ `/data` gồm SQLite và tệp liên quan, lưu khóa tương ứng trong kho bí mật riêng. Mã hóa bản sao, kiểm tra khôi phục ở môi trường tách biệt không kết nối Zalo. Giữ image trước nâng cấp dưới tag khác vì Compose dùng `latest`.
5. Tại commit đã chốt, kiểm tra `docker compose -p zalo-assistant-prod -f docker-compose.prod.yml config --quiet`. Build bằng `docker compose -p zalo-assistant-prod -f docker-compose.prod.yml build`. Đối chiếu mã nguồn và build log. Cân nhắc các bước pull và prune trước khi dùng script deploy của tác giả.
6. Tắt tài khoản tương ứng ở dev trước khi bật production. Khi được duyệt chạy `docker compose -p zalo-assistant-prod -f docker-compose.prod.yml up -d --no-build --wait`. Kiểm tra health, đăng nhập, volume, listener, một nhóm thử, quyền và lịch đến hạn. Chỉ mở rộng sau khi đánh giá. Theo dõi lỗi gửi, việc nhắc trễ, lần ngắt kết nối và dung lượng.
7. Nếu nhắc sai người, rò dữ liệu, lỗi migration hoặc gửi trùng, dừng dịch vụ, giữ bằng chứng đã che dữ liệu. Phục hồi image của SHA trước và DB tương thích vào volume riêng, dùng khóa khớp. Kiểm tra tin đã gửi từ thời điểm backup để ngăn gửi lặp. Kiểm thử rồi mới mở lại từng nhóm và cập nhật nhật ký sự cố.
