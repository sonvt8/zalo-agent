# Trợ lý giao việc trong nhóm Zalo

[Checklist](CHECKLIST.md) · [Ca nghiệm thu](ACCEPTANCE.md) · [Vận hành](OPERATIONS.md)

## Bản thử ngoại tuyến W29

Chủ dự án chọn [soạn tin trên máy](OPERATIONS.md#soạn-tin-ngoại-tuyến-w29), giữ dừng kết nối tài khoản cá nhân và chưa chuyển sang Bot API. Xem [nghiên cứu chính sách](POLICY.md) và [kiểm thử A29](ACCEPTANCE.md#a29).

- Ba mẫu độc lập gồm giao việc, nhắc hạn và báo kết quả. Kiểm tra tên, nội dung, kết quả và hạn theo giờ Việt Nam khi cần. Người soạn xem trước và tự duyệt nội dung. Nút sao chép yêu cầu duyệt lại khi sửa tin, đổi mẫu hoặc hạn làm thay đổi nội dung hay tính hợp lệ.
- Chỉ xử lý văn bản cục bộ. Không liên kết tài khoản, đọc hội thoại, điều khiển Zalo, gọi AI hay tạo bản ghi. Người dùng tự chọn người nhận và tự gửi nếu được phép. Mã và tên trong văn bản không xác nhận danh tính, thẩm quyền hoặc tình trạng công việc.

## Chức năng đã xây dựng đến W28

Phạm vi thiết kế ban đầu gồm tài khoản Zalo cá nhân chuyên dụng qua `zca-js`, gọi bot bằng mention, giao trực tiếp hoặc ghi nhận một mốc qua tin được trả lời, cập nhật tiến độ, nhắc đúng người và báo cáo. Phát triển trên máy cá nhân bằng Docker Compose, lên VPS sau kiểm định. Các lệnh dưới đây đã được kiểm thử bằng dữ liệu giả. Trạng thái kiểm định tài khoản thật và VPS nằm trong checklist.

## Cú pháp dùng trong nhóm

Các tên và mã dưới đây là dữ liệu giả. Chọn người từ danh sách mention Zalo để có UID. Hiển thị hạn theo giờ Việt Nam.

| Thao tác | Ví dụ tin nhắn | Kết quả mong đợi |
|---|---|---|
| Giao bằng câu tự nhiên | `@Bot nhờ @An và @Bình kiểm kê kho, trong 10 phút gửi số lượng từng kho` | Hiển thị nháp có hai người nhận. Người giao xác nhận trước khi tạo việc |
| Giao trực tiếp | `@Bot giao @An @Bình \| Tổng hợp doanh thu \| 30/12/2026 17:00 \| Excel và phân tích` | Tạo một mã, hai người nhận, hạn và đầu ra. Gắn thẻ từng người và hướng dẫn trả lời |
| Ghi mốc từ hội thoại | Trả lời tin “Hoàn thiện phụ lục” bằng `@Bot theo dõi @Hương \| 29/12/2026 15h \| Bản đã ký` | Trả bản nháp. Chính người gửi lệnh dùng `@Bot xác nhận 1a2b3c4d` với mã bot vừa cấp trong 10 phút |
| Trả lời tin giao việc | Bấm Trả lời trên tin “Đã giao việc”, chọn `@Bot` rồi gửi `@Bot xong Kho còn 12 hộp` | Nộp kết quả của người gửi cho việc liên kết. Vẫn dùng mã nếu không xác định được một việc |
| Tiếp nhận | `@Bot nhận #001` | Xác nhận phần việc của chính người gửi |
| Cập nhật | `@Bot tiến độ #001 70%` | Lưu tỷ lệ trong khoảng 0–100 và người cập nhật |
| Trở ngại | `@Bot vướng #001 thiếu số liệu` | Ghi lý do và hiển thị khi tổng hợp |
| Đề nghị đổi hạn | `@Bot gia hạn #001 31/12/2026 17h` | Tạo một đề nghị cho cả việc. Người giao gửi `@Bot duyệt hạn #001` hoặc `@Bot từ chối hạn #001` |
| Nộp kết quả | `@Bot xong #001` kèm kết quả, liên kết hoặc trả lời tin chứa minh chứng | Ghi nhận kết quả của người gửi. Hỏi bổ sung nếu thiếu đầu ra bắt buộc |
| Nghiệm thu | `@Bot duyệt #001` | Chỉ người giao được duyệt sau khi tất cả đã nộp |
| Trả lại hoặc hủy | `@Bot trả lại #001 bổ sung phụ lục` hoặc `@Bot hủy #001` | Người giao yêu cầu tất cả nộp lại khi đang chờ duyệt, hoặc hủy việc chưa đóng |
| Xem chi tiết | `@Bot chi tiết #001` | Người giao hoặc người nhận xem từng phần, kết quả và đề nghị đổi hạn trong nhóm |
| Tra cứu | `@Bot việc của tôi`, `@Bot quá hạn`, `@Bot báo cáo tuần` | Trả về dữ liệu theo quyền và phạm vi nhóm hiện tại |
| Chủ động | Nhắc trước 24 giờ, 2 giờ, đúng hạn và tổng hợp lúc 08:00 có việc quá hạn | Chỉ tag người còn việc. Gom nhiều việc cùng đợt, ghi kết quả gửi và phát hiện lỗi |

Mã đầy đủ ví dụ `#CV-001`, dạng rút gọn `#001` chỉ phân giải trong đúng tài khoản và nhóm. Tin nhắn thường hoặc chữ “@Bot” tự gõ thiếu metadata không kích hoạt lệnh. Loại UID bot ra khỏi người nhận, khử trùng UID, không đoán theo tên. Tin gốc dùng làm dữ liệu tham khảo, không thực thi câu lệnh nằm trong trích dẫn. Nếu thiếu năm, gửi lại lệnh ghi đủ ngày/tháng/năm và giờ. Nếu thời gian mơ hồ hoặc không hợp lệ, bot yêu cầu nhập lại. Không tự dời một mốc đã qua sang năm sau.

## Quyết định nghiệp vụ

| Mã | Quy tắc | Trạng thái |
|---|---|---|
| D1 | Mỗi người có tiến độ và kết quả riêng. Đủ kết quả mới chờ duyệt chung | Đã chốt 25/12/2026 |
| D2 | Mọi thành viên được phép có thể giao. Chỉ người giao duyệt việc mình giao. Người nhận chỉ cập nhật phần mình | Đã chốt 25/12/2026 |
| D3 | Nhắc trước 24 giờ, 2 giờ và đúng hạn. Báo cáo trong từng nhóm lúc 08:00 hằng ngày theo giờ Việt Nam, bao gồm việc quá hạn | Đã chốt 25/12/2026 |
| D4 | Cho phép AI xử lý lệnh mơ hồ và trích dẫn liên quan. Luôn tắt lưu hội thoại thụ động trong chế độ công việc | Đã chốt 25/12/2026 |
| D5 | Duyệt nháp giao việc bằng 👍, hủy đúng nháp bằng 😭. Giữ lệnh dùng mã cho cả hai thao tác | Cập nhật 25/12/2026 |
| D6 | Trên bản nháp bot chỉ viết `@Tên`. Sau khi tạo việc bot mới gắn thẻ thật theo UID. Nhắc hạn vẫn chỉ gắn thẻ người chưa nộp | Đã chốt 25/12/2026 |

## Cách áp dụng trong bản thử

- Chọn bot ở đầu tin và chọn từng người nhận bằng chức năng mention của Zalo. Giới hạn 50 người. Nếu bật danh sách UID cho phép, cả người ra lệnh và từng người nhận phải có trong danh sách. Một lệnh cho một tin. Dùng `@Bot trợ giúp` để xem cú pháp.
- Việc theo dõi và đề xuất của AI cần xác nhận một lần trong đúng nhóm, tài khoản và người gửi. Gửi lại lệnh nếu mã hết hạn. Chỉ dùng chữ hoặc liên kết cho đầu ra và minh chứng. Có thể trả lời một tin chứa chữ hoặc liên kết bằng `@Bot xong #001`. Không tải tệp hay kiểm định nội dung tệp. Tên hiển thị, tác giả và mã tin trích dẫn do máy khách cung cấp không chứng minh nguồn gốc. Bỏ trích dẫn có ID nhóm mâu thuẫn. Nếu không có ID nhóm trong trích dẫn, chỉ lưu tham chiếu do người giao xác nhận, không tra lịch sử nhóm khác.
- Với câu tự do, máy chủ nhận diện ý định, hạn và mã việc trước. Nếu cần, AI chỉ nhận chữ lệnh đã thay mention bằng nhãn và phần trích dẫn liên quan đến giao việc. Không gửi UID từ metadata, lịch sử nhóm, ảnh hay danh bạ. Chữ người dùng tự gõ và trích dẫn vẫn có thể chứa thông tin nhạy cảm. Tên việc, kết quả và lý do do AI tách phải có trong nguồn. Máy chủ kiểm tra quyền theo UID, xác nhận và ghi vào SQLite.
- Nộp kết quả mới được tính là đã nộp. Cập nhật 100% chưa đủ. Tạm áp dụng trả lại cho **tất cả người nhận** và lưu lần nộp trước trong lịch sử. Mỗi việc có tối đa một đề nghị gia hạn đang chờ. Duyệt hạn và duyệt kết quả dùng hai lệnh riêng. Khi hủy hoặc nộp đủ thì xóa đề nghị đang chờ.
- Báo cáo gửi ngay tại nhóm. Thành viên có quyền dùng bot đều xem được tổng hợp nhóm. Việc của tôi gồm việc đang mở hoặc chờ duyệt mà mình là người nhận. Quá hạn gồm việc chưa nộp đủ và đã qua hạn. Bản tin 08:00 gồm tất cả việc đang mở và chờ duyệt, ưu tiên các việc quá hạn. Báo cáo tuần xét từ thứ Hai đến hết Chủ nhật, gồm việc chưa đóng đến hạn trong tuần và việc được duyệt hoặc hủy trong tuần. Mỗi mã tính một lần. Nếu quá dài, bot ghi số việc còn lại và hướng dẫn xem dashboard.
- Lệnh, bản nháp và phản hồi đều được gửi trong nhóm. Người khác trong nhóm có thể đọc nội dung dù không có quyền ra lệnh. Không giao việc riêng tư bằng chức năng này. Dashboard quản trị có quyền xem những nhóm đang được chọn. Các thao tác nghiệp vụ chỉ nhận qua Zalo.
- Nhắc theo mốc còn ở tương lai khi tạo việc, gia hạn hoặc trả lại. Ngừng nhắc cho từng người đã nộp. Khi quá hạn, báo cáo mỗi sáng thay cho nhắc lặp. Chấp nhận trễ dưới 60 phút khi chờ kết nối hoặc chờ gửi, sau đó bỏ mốc cũ. Đây là mặc định vận hành cho bản thử. Xem [cách đối soát](OPERATIONS.md).

## Câu tự nhiên và ngữ cảnh W13–W16

| Tình huống | Tin nhắn ví dụ | Phản hồi mong đợi |
|---|---|---|
| Giao chưa đủ | `@Bot nhờ @An làm báo cáo doanh thu` | Hỏi hạn và kết quả. Giữ câu hỏi 20 phút tính từ lượt gần nhất |
| Bổ sung trong cùng nhóm | `@Bot trước 5 giờ chiều mai, gửi anh file Excel` | Nháp có An, báo cáo doanh thu, 17:00 ngày mai và file Excel. Người giao thả 👍 trên nháp hoặc xác nhận bằng mã trong 10 phút |
| Ghi mốc | Trả lời tin “Đối chiếu quỹ” bằng `@Bot giao việc này cho @An và @Bình, trước 16h thứ sáu tuần này phải có bản hoàn chỉnh` | Khi hạn còn ở tương lai, hiện hai người nhận và nội dung tin gốc trong nháp |
| Cập nhật | Trả lời tin giao bằng `@Bot việc này tôi làm được 70% rồi`, hoặc `@Bot #001 đang vướng vì thiếu số liệu` | Cho xem thao tác trên đúng phần việc. Chỉ ghi khi chính người nhận xác nhận |
| Gia hạn | `@Bot xin gia hạn #001 thêm hai ngày` | Tính từ hạn đang có. Sau xác nhận chỉ là đề nghị. Hạn chính thức đổi khi người giao duyệt |
| Duyệt | `@Bot đồng ý nghiệm thu #001` | Kiểm tra đủ lượt nộp, người giao và phiên bản việc khi lập nháp lẫn lúc xác nhận |
| Tra cứu | `@Bot cho tôi xem các việc sắp đến hạn`, `@Bot việc tồn`, `@Bot việc chờ tôi duyệt` | Tương ứng việc mở trong 24 giờ tới, toàn bộ việc mở hoặc chờ duyệt của nhóm, việc do mình giao đang chờ duyệt |

- Mỗi lệnh bằng chữ phải chọn @Bot thật. Một câu hỏi bổ sung đang mở cho mỗi tài khoản, nhóm và người. Lệnh giao mới thay câu hỏi cũ. Có thể bổ sung bằng `@Bot tên việc: ...`, `@Bot kết quả: ...`, người nhận được chọn thật hoặc ngày giờ cụ thể. `@Bot hủy nháp` xóa mọi nháp của chính người gửi tại nhóm đó. Không ảnh hưởng việc đã giao.
- Có thể trả lời lệnh gốc, tin được theo dõi hoặc phản hồi gắn một việc khi Zalo trả mã tin hợp lệ. Nếu thiếu hoặc trùng liên kết, ghi một mã việc rõ ràng. Không lấy mã hay quyền từ chữ trong trích dẫn. Nếu việc đổi trong lúc chờ xác nhận, xem lại bằng `@Bot chi tiết #001` và gửi thao tác mới.
- Tính giờ Việt Nam từ lúc gửi tin để tránh dời hạn khi nhận bù. Ngày cụ thể phải có năm. Hỗ trợ hôm nay, mai, ngày kia, thứ kèm tuần này hoặc tuần sau, cuối tháng kèm giờ và thời lượng như “trong vòng 3 ngày”. “Chiều mai” cần thêm giờ. Hạn đã qua không được ghi. Kiểm tra ngày giờ trên nháp, nhất là khi qua tuần, tháng hoặc năm.
- Lệnh đúng mẫu ở bảng đầu vẫn có hiệu lực trực tiếp theo quy tắc cũ. Câu tự do làm thay đổi việc luôn phải xác nhận. Lệnh xem báo cáo không cần xác nhận. Dùng cú pháp chuẩn nếu bot chưa nhận ra ý định.

## Cấu hình và kết nối W11–W12, W17–W21

- Ưu tiên lệnh chuẩn và xử lý tại máy. Khi cần AI, dùng KITANI trước, OpenAI dự phòng. Tách khóa, giới hạn thời gian, chi phí, số lần thử và phạm vi dữ liệu. Giữ lệnh chuẩn khi mất cả hai dịch vụ. Xác nhận mọi thay đổi suy ra từ câu tự do.
- Nhận nhiều cách diễn đạt. Hiểu ngày mai, thứ trong tuần, khoảng thời gian, gia hạn tính từ hạn cũ. Không tự quyết giờ cho “chiều mai”, “cuối tuần” hoặc “sớm nhất”. Hỏi thêm trong phạm vi từng tài khoản, nhóm và người gửi. Không đọc hội thoại thường. Trả lời đúng tin công việc để tham chiếu lại.
- Dashboard cần phân biệt đã lưu phiên, kết nối thật, mất kết nối, nghi phiên lỗi và tài khoản tắt. Chọn Telegram làm kênh cảnh báo ngoài Zalo trong bản đầu, mặc định tắt. Không đưa nội dung tin, QR hoặc khóa vào cảnh báo. Khi máy chủ ngừng hẳn cần hệ thống giám sát độc lập.
- Trước khi dùng dữ liệu thật phải xác minh tài khoản riêng, quyền xử lý của từng nhà cung cấp, nơi nhận cảnh báo và ngân sách. Chi tiết nghiệm thu A13–A21 ở [ACCEPTANCE.md](ACCEPTANCE.md).

## Diễn giải trước khi hỏi lại W26

1. Bot kiểm tra hồ sơ, nhóm, quyền, mention và mã việc. Lệnh chuẩn hoặc câu tự nhiên đã tách đủ trường chạy tại máy. Lệnh giao tự nhiên vẫn tạo nháp. Giao theo cú pháp trực tiếp có dấu phân cách vẫn tạo việc theo quy tắc cũ.
2. Nếu cách nói khó hiểu, bot thử AI một lần theo [cấu hình hiện hành](OPERATIONS.md#ai-công-việc). Có thể tách câu hỏi trong nội dung, ngày của số liệu và hạn nộp, tên việc hoặc sản phẩm bị lẫn với lời nhắn. Với tin bổ sung, chỉ gửi nội dung tin mới đã che mention và chỉ dẫn về những trường còn thiếu. Mọi UID, mã nhóm và liên kết nháp do máy chủ quản lý.
3. Đầu ra chỉ gồm những trường có thể đối chiếu với lệnh và trích dẫn liên quan. AI được tách nguyên văn cụm hạn từ lệnh và chuẩn hóa cách viết như “16g20 chiều mai”. Máy chủ tính giờ theo lúc gửi ở Việt Nam, kiểm tra ngày, số và buổi. Có thể giữ “lúc 9h sáng nay” trong tên việc khi mốc đó mô tả dữ liệu. Khi vẫn có hai hạn cạnh tranh, bot hỏi lại. Hạn rõ ràng đã qua hoặc thiếu năm phải do người giao sửa.
4. Khi tra cứu không có mã hay tin liên kết, AI chỉ được chọn danh sách. Với cập nhật, máy chủ đối chiếu quyền, mã và phiên bản việc. Trước khi xác nhận, bot hiển thị nháp cho thao tác ghi suy ra từ câu tự do. Hủy, xác nhận bằng mã và thả cảm xúc được kiểm tra tại máy. Không dùng AI để cấp quyền hoặc tự chọn người nhận.
5. Nếu AI tắt, hết ngân sách, gặp lỗi hoặc thiếu căn cứ, bot giữ những phần đã hiểu và hướng dẫn bổ sung khi có thể. Câu bị từ chối rõ ràng, nhiều lệnh, thiếu mention thật và sai quyền không được chuyển sang AI để vượt kiểm tra.

## Thời gian trong nội dung và hạn nộp W25

- Với lệnh giao có nhiều cụm ngày hoặc buổi, bot tìm cụm chỉ hạn như “trước”, “hạn nộp”, “chậm nhất” hoặc “muộn nhất”. Ví dụ “đối chiếu đơn sáng nay trước 15h10 chiều nay” giữ “sáng nay” trong tên việc. Hạn là 15:10 hôm nay, tính theo giờ Việt Nam. Cách ghi “chiều nay trước 3h10” cũng chỉ cùng thời điểm.
- Lời đệm ở cuối yêu cầu kết quả như “là dc”, “là đc”, “là được nhé” được bỏ khỏi nháp. Nếu hạn vừa qua, bot giữ các trường đã tách và hỏi lại hạn. Nếu có hai giờ khác nhau, ghi rõ một hạn duy nhất ở dòng `Hạn:` theo [mẫu thử](PILOT.md#thử-hạn-nộp-w25). Khi gia hạn hoặc bổ sung thời gian, vẫn dùng quy tắc một mốc.

## Gửi tin và tạm dừng W28

- Dùng [nhịp gửi chung theo tài khoản](OPERATIONS.md#phiên-zalo-web-và-nhịp-gửi-w28) cho nhóm công việc. Chờ mặc định 3 giây mỗi lượt, kể cả lượt đầu. Kiểm tra lại quyền trước khi gửi và hủy các tin còn chờ khi mất phiên. Không tự gửi bù phản hồi đã bị hủy.
- Tạm dừng hồ sơ công việc khi Zalo báo trùng phiên, ngắt phiên cưỡng bức hoặc 5 phiên mở rồi đóng ngay liên tiếp. Không kết luận nguyên nhân khóa tài khoản. Duy trì quy tắc cho kênh khác.
- Chỉ dùng cơ chế giãn nhịp để giảm tin gửi dồn. Không tạo thao tác giả. Sử dụng kênh chính thức trong phạm vi được nền tảng cho phép là mục tiêu cần đánh giá trước khi triển khai công ty.

## Người nhận và phản hồi W27

- Thông báo giao thành công dùng đúng danh sách UID được chọn trong lệnh gốc, kể cả khi xác nhận bằng mã hoặc cảm xúc. Không gắn thẻ trên bản nháp, câu hỏi bổ sung hay thông báo hủy. Zalo có thể thông báo riêng về lượt chọn tên trong lệnh gốc của người giao.
- Bấm **Trả lời** trên tin “Đã giao việc” hoặc tin nhắc mới đã liên kết với đúng một việc. Chọn bot từ gợi ý ở đầu mỗi tin. Dùng `@Bot nhận`, `@Bot chi tiết`, `@Bot tiến độ 50%`, `@Bot vướng thiếu phiếu` hoặc `@Bot xong Kho A còn 12 hộp`. Đây là lệnh chuẩn, có hiệu lực ngay nếu đủ quyền. Có thể nộp ngay, kể cả sau hạn khi việc còn mở.
- Đối chiếu tham chiếu đã lưu cùng tài khoản và nhóm. Không suy ra mã từ nội dung trích dẫn. Nếu tin liên quan đến nhiều việc hoặc thiếu liên kết, gửi riêng lệnh kèm mã. Nếu mã không khớp việc duy nhất của tin trả lời, bot yêu cầu kiểm tra lại. Khi trả lời tin giao việc hay lời nhắc, phải ghi kết quả sau `xong`. Không dùng chính thông báo của bot làm minh chứng.
- Hướng dẫn kiểm chứng trên [nhóm thử](PILOT.md#thử-người-nhận-w27).

## Nháp giao việc W24

- Với người nhận được chọn thật, câu như `@Bot giao cho @An kiểm tra hàng đã về chưa trước 15h00 mai bằng tin nhắn văn bản` giữ câu hỏi trong tên việc. Có thể ghi riêng ba mục `Việc:`, `Hạn:`, `Kết quả:` sau phần giao và người nhận. Hai dạng này được xử lý tại máy khi đủ thông tin. Xem [mẫu thử](PILOT.md#thử-nháp-w24-trên-điện-thoại).
- Tài khoản cá nhân qua `zca-js` 2.3.0 dùng cảm xúc có sẵn trên tin nhắn. Trong 10 phút, chính người lập nháp thả 👍 để giao hoặc 😭 để hủy riêng nháp. Thao tác có hiệu lực một lần. Gỡ hay đổi cảm xúc sau đó không đảo quyết định. Không cần gửi thêm tin hoặc chọn lại bot nếu thả cảm xúc.
- Hai lệnh dự phòng là `@Bot xác nhận 1a2b3c4d` và `@Bot hủy nháp 1a2b3c4d`. Thay bằng mã trên nháp. Bỏ mã trong lệnh hủy sẽ xóa **mọi nháp của người gửi trong nhóm**. Chỉ coi việc đã giao khi thấy mã việc do bot trả về hoặc đã kiểm tra trên dashboard.
- Chỉ áp dụng cảm xúc cho tin nháp giao việc có liên kết chính xác, kể cả nháp từ trích dẫn. Tin yêu cầu bổ sung, nháp cập nhật việc và tin gốc không nhận thao tác này. Nghiệm thu kết quả sau khi nộp vẫn là quy trình riêng. Tin nhắn gõ mỗi biểu tượng không phải thao tác thả cảm xúc.

## Hội thoại công việc W23

- Mặc định hướng dẫn bằng câu tự nhiên. Có thể xuống dòng theo các nhãn “Việc”, “Hạn”, “Kết quả”. Giữ cú pháp giao trực tiếp cũ để tương thích. Nháp phân dòng công việc, người nhận, hạn theo giờ Việt Nam và kết quả.
- Câu hỏi “Có việc nào của tôi không?” tra danh sách mình nhận. “Có việc nào tồn cần chờ anh duyệt không vậy?” tra những việc chính người gọi cần duyệt. Giữ kiểm tra phủ định khi có yêu cầu thay đổi.
- “Chiều nay trước 3 giờ” là 15:00 hôm nay. “Ba giờ rưỡi chiều mai” là 15:30 ngày mai. Không tự dời mốc đã qua. Nếu cần bổ sung, chọn lại @Bot ở đầu tin. “Hủy nháp đi” hủy các nháp của chính người gọi trong nhóm, giữ nguyên việc đã tạo.
- “Nộp lại” không xác định định dạng kết quả. Với “làm báo cáo tuần … nộp lại”, có thể lấy sản phẩm được nêu rõ là “báo cáo tuần”. Khi chưa rõ sản phẩm, bot hỏi lại. Xem [phiếu kiểm tra](PILOT.md#thử-lại-ba-kịch-bản-đầu-sau-w23).

## Giao diện AI công việc W22

- Trang chính hiển thị nhà cung cấp ưu tiên và dự phòng, model, trạng thái, ngân sách và lượt gọi. Từng hộp thoại lưu riêng. Mở trang, xem chi tiết hoặc hủy chỉnh sửa không gửi câu hỏi tới AI.
- Danh sách model điền giá tham khảo khi chọn. Giá tùy chỉnh và model tự nhập được giữ khi thay đổi ngân sách hoặc nhà cung cấp ưu tiên. Khóa đã lưu chỉ hiện trạng thái. Bật dự phòng và gửi thử đều có bước xác nhận riêng.
- [Hướng dẫn sử dụng](OPERATIONS.md) giải thích ý nghĩa trần chi phí và cách kiểm tra mức dùng chính xác hơn.

## Quy tắc dữ liệu và tích hợp

- Xác thực nhóm được bật, người gửi, quyền theo hành động và ID người được nhắc. Không coi tên hiển thị là định danh. Tách từng lệnh theo ID tin trước khi gộp hội thoại AI. Chống tạo trùng khi Zalo phát lại tin sau mất mạng.
- Ưu tiên parser cố định. Nếu dùng AI, chỉ lấy bản nháp có cấu trúc. Máy chủ kiểm tra người, hạn, quyền và dữ liệu trước khi ghi. Xác nhận thành công sau khi giao dịch DB đã hoàn tất. Lệnh chuẩn cần hoạt động khi AI không khả dụng.
- SQLite lưu việc, người được giao, kết quả, yêu cầu gia hạn, sự kiện thay đổi và hàng chờ nhắc. Lưu UID dưới dạng chuỗi, hạn UTC, hiển thị theo `Asia/Ho_Chi_Minh`. Mọi truy vấn theo tài khoản và nhóm. Khóa tạo duy nhất theo tài khoản, nhóm, ID tin gốc của **lệnh**. ID tin được trích dẫn là tham chiếu riêng.
- Trạng thái cơ bản gồm chờ tiếp nhận, đang làm, vướng, chờ duyệt, hoàn thành và đã hủy. Tính quá hạn từ hạn và trạng thái mở. Khi trả lại, giữ lịch sử lần nộp trước. Đề nghị gia hạn lưu trên việc và được duyệt bằng lệnh riêng.
- Trước khi gửi, đọc lại trạng thái và phiên bản hạn. Hủy nhắc cũ khi đổi hạn hoặc đóng việc. Khóa gửi theo việc, phiên bản hạn, mốc và người nhận. Không tự gửi lại khi chưa biết Zalo đã nhận hay chưa. Không nâng trần để che lỗi. Báo cáo dựa trên DB, có danh sách từng việc để đối chiếu.

## Điểm nối với mã nguồn hiện có

| Phần đang có | Điều cần giữ hoặc mở rộng |
|---|---|
| [Bộ đọc tin](../../src/zalo/zalo-message-parser.ts) và [trích dẫn](../../src/zalo/zalo-reply-quote-in.ts) | `mentionsMe`, `rawData.mentions`, `trichDan` có thể dùng cho lệnh mới. Khi tắt lưu thụ động có thể thiếu bản gốc trong DB |
| [Router](../../src/zalo/incoming-message-router.ts) và [bộ lọc](../../src/middleware/allowlist-filter.ts) | Kiểm tra nhóm trước khi lưu nội dung, xử lý lệnh sau khi xác thực và trước hàng đợi AI. Áp dụng cho cả [đường lấy tin lỡ](../../src/zalo/offline-replay/) |
| [SQLite](../../src/conversation/database.ts) | Bảng nghiệp vụ và migration ở [schema.ts](../../src/work-items/schema.ts). Lịch `scheduled_jobs` chỉ quản lý lịch thực thi |
| [Lệnh lịch](../../src/agent/tools/schedule-task-actions.ts) | Sửa/hủy lịch hiện ràng buộc theo cuộc trò chuyện. Không dùng thay quyền người giao việc |
| [Công cụ tag](../../src/agent/tools/tool-catalog-action.ts) và [đường gửi lịch](../../src/scheduler/scheduled-job-send.ts) | Lượt theo lịch tắt `tag_member`. [Lịch công việc](../../src/work-items/scheduler.ts) gửi mention có cấu trúc qua hàng đợi và bộ đếm chung. Mặc định 20 lịch bật và 10 tin chủ động/ngày mỗi cuộc trò chuyện |
| [Máy chủ dashboard](../../src/server/dashboard-server.ts) và [giao diện](../../web/src/) | [API](../../src/work-items/dashboard.ts) và [màn hình Công việc](../../web/src/pages/work-page.tsx) chỉ đọc, cần đăng nhập quản trị |
