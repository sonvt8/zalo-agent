# Trợ lý giao việc trong nhóm Zalo

[Checklist](CHECKLIST.md) · [Ca nghiệm thu](ACCEPTANCE.md) · [Vận hành](OPERATIONS.md)

## Sửa và hoàn thành W31

W31 thay các bước nhận, duyệt, trả lại và duyệt gia hạn của các phiên bản trước. Giữ [điều kiện tạm dừng thử thật](POLICY.md). Dùng [phiếu W31](PILOT.md#kịch-bản-w31) để kiểm tra.

| Nhu cầu | Cách thực hiện |
|---|---|
| Xem việc mình giao | `@Bot việc tôi đã giao` gồm việc đang mở do mình tạo, kể cả tự giao |
| Xem việc mình nhận | `@Bot việc của tôi` chỉ gồm việc đang mở do người khác giao cho mình |
| Xem một việc | `@Bot chi tiết #001` hoặc `@Bot chi tiết #CV-001`. Chỉ người giao và người nhận trong nhóm được xem, kể cả sau khi đóng |
| Sửa một mục | Người giao bấm **Trả lời** tin giao việc hoặc tin chi tiết, chọn bot rồi gửi `@Bot sửa hạn 16h ngày mai`, `@Bot sửa nội dung: Kiểm kê kho B` hoặc `@Bot sửa kết quả: Bảng Excel` |
| Thay danh sách nhận | Trả lời bằng `@Bot sửa người nhận: @An và @Bình`. Chọn **đủ danh sách mới** bằng gợi ý @, kể cả người giữ lại |
| Hoàn thành | Mỗi người trả lời `@Bot xong Đã kiểm đủ 12 hộp` hoặc ghi liên kết sau `xong`. Đủ người nộp thì tự đóng |

Để sửa nhiều mục, trả lời **một tin của đúng việc**. Mỗi dòng một mục. Có thể bỏ bất kỳ dòng nào không đổi dưới dòng đầu.

```text
@Bot sửa
Việc: Kiểm kê kho B
Hạn: 16h ngày mai
Kết quả: Bảng kê số lượng
```

- Xác định việc từ ID tin đã liên kết trong đúng nhóm và tài khoản. Chỉ sửa khi liên kết trỏ tới đúng một việc đang mở. Không kèm mã khác trong lệnh. Không dùng AI để chọn việc hoặc sửa theo suy đoán. Nếu lỗi ở bất kỳ mục nào, giữ nguyên toàn bộ việc và lịch.
- Khi đổi danh sách, bot chỉ gắn thẻ người thêm mới. Giữ tiến độ và kết quả của người còn lại. Không loại người đang có tiến độ, vướng mắc hoặc kết quả. Không cho bỏ hết người chưa nộp để ép đóng việc.
- Trang **Công việc → chọn dòng → Chỉnh sửa** dành cho phiên quản trị. Cho sửa tên việc, kết quả cần nộp và hạn giờ Việt Nam. Không đổi người nhận trên web. Ghi lịch sử với tên Quản trị web, giữ riêng danh tính người giao. Từ chối phiên bản cũ nếu có thao tác khác trong khi sửa. Không gửi tin Zalo khi lưu.
- Danh sách cá nhân thống kê tất cả việc mở đúng vai trò, trả tối đa năm dòng gần hạn nhất trong một tin. Chi tiết quá dài được rút gọn, ưu tiên phần của người gọi. Dữ liệu đầy đủ ở web quản trị. Nội dung bot trả lời hiển thị cho cả nhóm.

## Giao việc trực tiếp W30

**Phạm vi hiện tại** · Kiểm thử cô lập. Giữ tài khoản thật dừng theo [W29](POLICY.md). Bản soạn tin cục bộ dưới đây là công cụ riêng.

1. Chọn bot và từng người từ gợi ý @. Gửi `@Bot nhờ @An và @Bình kiểm kê kho trước 15h ngày mai, gửi bảng kê`. Bot ghi một việc, hai người nhận và lịch nhắc trong cùng giao dịch. Gắn thẻ bằng UID sau khi ghi thành công. Không cần thả cảm xúc hay xác nhận giao việc.
2. Thiếu thông tin thì xem phần cần sửa và gửi lại **toàn bộ** yêu cầu trong một tin. Có thể xuống dòng với các nhãn `Việc:`, `Hạn:`, `Kết quả:`. Không lưu nháp giao việc hoặc ghép với tin trước. Tách riêng các việc có người thực hiện khác nhau.
3. Mọi người bắt đầu được ngay. Trả lời tin giao, tin chi tiết hoặc lời nhắc gắn một việc bằng `@Bot 70%`, `@Bot vướng thiếu phiếu` hoặc `@Bot xong Đã kiểm đủ 12 hộp`. Chỉ người giao được hủy việc chưa đóng.
4. Xem [ba lệnh tra cứu chính](#sửa-và-hoàn-thành-w31). Vẫn có thể dùng `@Bot tìm kiem ke` để tìm trong việc mình giao hoặc nhận, theo tên việc hoặc người nhận, không phân biệt dấu. Tiến độ là trung bình của mọi người. Số đã nộp tính riêng.
5. **Trả lời danh sách** bằng `@Bot xem 2` để mở dòng 2 trên chính bản tin đó. Bấm Trả lời tin chi tiết để cập nhật. Bot chỉ dùng ID tin đã liên kết trong đúng nhóm và tài khoản, kiểm tra lại quyền khi mở. Khi thiếu ID hoặc có xung đột, yêu cầu danh sách mới hoặc dùng mã dự phòng. Nếu danh sách bị giới hạn độ dài, tìm theo tên hoặc mở web.
6. Các lệnh cập nhật ngắn nêu trên có hiệu lực ngay. Các **thay đổi việc cũ** do bot suy diễn từ câu tự do vẫn có thể cần xác nhận trong 10 phút, có kiểm tra lại quyền và phiên bản việc.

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
| Giao bằng câu tự nhiên | `@Bot nhờ @An và @Bình kiểm kê kho, trong 10 phút gửi số lượng từng kho` | Tạo việc ngay và gắn thẻ hai người nhận |
| Giao trực tiếp | `@Bot giao @An @Bình \| Tổng hợp doanh thu \| 30/12/2026 17:00 \| Excel và phân tích` | Tạo một mã, hai người nhận, hạn và đầu ra. Gắn thẻ từng người và hướng dẫn trả lời |
| Ghi mốc từ hội thoại | Trả lời tin “Hoàn thiện phụ lục” bằng `@Bot theo dõi @Hương \| 29/12/2026 15h \| Bản đã ký` | Tạo ngay với nội dung tin trích dẫn làm tên việc, gắn thẻ người nhận |
| Trả lời tin giao việc | Bấm Trả lời trên tin “Đã giao việc”, chọn `@Bot` rồi gửi `@Bot xong Kho còn 12 hộp` | Nộp kết quả của người gửi cho việc liên kết. Vẫn dùng mã nếu không xác định được một việc |
| Chỉnh sửa | Trả lời tin giao bằng `@Bot sửa việc: Chốt sổ kho B` | Chỉ người giao sửa được trên nhóm |
| Cập nhật | `@Bot tiến độ #001 70%` | Lưu tỷ lệ trong khoảng 0–100 và người cập nhật |
| Trở ngại | `@Bot vướng #001 thiếu số liệu` | Ghi lý do và hiển thị khi tổng hợp |
| Đổi hạn | Trả lời tin giao bằng `@Bot sửa hạn 16h ngày mai` | Cập nhật trực tiếp, tính lại mốc chưa tới |
| Nộp kết quả | `@Bot xong #001` kèm kết quả, liên kết hoặc trả lời tin chứa minh chứng | Ghi nhận kết quả của người gửi. Hỏi bổ sung nếu thiếu đầu ra bắt buộc |
| Hủy | `@Bot hủy #001` | Người giao hủy việc chưa đóng |
| Xem chi tiết | `@Bot chi tiết #001` | Người giao hoặc người nhận xem từng phần, kết quả và hạn trong nhóm |
| Tra cứu | `@Bot việc của tôi`, `@Bot quá hạn`, `@Bot báo cáo tuần` | Trả về dữ liệu theo quyền và phạm vi nhóm hiện tại |
| Chủ động | Nhắc trước 24 giờ, 2 giờ, đúng hạn và tổng hợp lúc 08:00 có việc quá hạn | Chỉ tag người còn việc. Gom nhiều việc cùng đợt, ghi kết quả gửi và phát hiện lỗi |

Mã đầy đủ ví dụ `#CV-001`, dạng rút gọn `#001` chỉ phân giải trong đúng tài khoản và nhóm. Tin nhắn thường hoặc chữ “@Bot” tự gõ thiếu metadata không kích hoạt lệnh. Loại UID bot ra khỏi người nhận, khử trùng UID, không đoán theo tên. Tin gốc dùng làm dữ liệu tham khảo, không thực thi câu lệnh nằm trong trích dẫn. Nếu thiếu năm, gửi lại lệnh ghi đủ ngày/tháng/năm và giờ. Nếu thời gian mơ hồ hoặc không hợp lệ, bot yêu cầu nhập lại. Không tự dời một mốc đã qua sang năm sau.

## Quyết định nghiệp vụ

| Mã | Quy tắc | Trạng thái |
|---|---|---|
| D1 | Mỗi người có tiến độ và kết quả riêng. Tự hoàn thành khi đủ kết quả | W31 · 29/12/2026 |
| D2 | Thành viên được phép có thể giao. Người giao sửa qua tin trả lời. Người nhận cập nhật phần mình. Quản trị có thể chỉnh nội dung và hạn trên web | W31 · 29/12/2026 |
| D3 | Nhắc trước 24 giờ, 2 giờ và đúng hạn. Báo cáo trong từng nhóm lúc 08:00 hằng ngày theo giờ Việt Nam, bao gồm việc quá hạn | Đã chốt 25/12/2026 |
| D4 | Cho phép AI xử lý lệnh mơ hồ và trích dẫn liên quan. Luôn tắt lưu hội thoại thụ động trong chế độ công việc | Đã chốt 25/12/2026 |
| D5 | Tạo ngay khi đủ thông tin. Nếu thiếu, gửi mẫu nhập lại cả lệnh. Bỏ cảm xúc và xác nhận giao việc | Chốt 29/12/2026 |
| D6 | Gắn thẻ thật theo UID sau khi tạo. Nhắc hạn chỉ gắn thẻ người chưa nộp, mỗi người một lần trong một bản tin gộp | Cập nhật 29/12/2026 |

## Cách áp dụng trong bản thử

- Chọn bot ở đầu tin và chọn từng người nhận bằng chức năng mention của Zalo. Giới hạn 50 người. Nếu bật danh sách UID cho phép, cả người ra lệnh và từng người nhận phải có trong danh sách. Một lệnh cho một tin. Dùng `@Bot trợ giúp` để xem cú pháp.
- Lệnh giao mới đã đủ dữ liệu được ghi ngay, kể cả khi dùng trích dẫn hoặc AI hỗ trợ tách thông tin. Chỉ dùng chữ hoặc liên kết cho đầu ra và minh chứng. Có thể trả lời một tin chứa chữ hoặc liên kết bằng `@Bot xong #001`. Không tải tệp hay kiểm định nội dung tệp. Tên hiển thị, tác giả và mã tin trích dẫn do máy khách cung cấp không chứng minh nguồn gốc. Bỏ trích dẫn có ID nhóm mâu thuẫn. Nếu không có ID nhóm trong trích dẫn, chỉ lưu tham chiếu từ lệnh người giao gửi, không tra lịch sử nhóm khác.
- Với câu tự do, máy chủ nhận diện ý định, hạn và mã việc trước. Nếu cần, AI chỉ nhận chữ lệnh đã thay mention bằng nhãn và phần trích dẫn liên quan đến giao việc. Không gửi UID từ metadata, lịch sử nhóm, ảnh hay danh bạ. Chữ người dùng tự gõ và trích dẫn vẫn có thể chứa thông tin nhạy cảm. Tên việc, kết quả và lý do do AI tách phải có trong nguồn. Máy chủ kiểm tra quyền theo UID và dữ liệu trước khi ghi vào SQLite.
- Cập nhật 100% chưa thay cho nộp kết quả. Khi nhận kết quả cuối cùng, đóng việc và ngừng lịch trong cùng giao dịch. Các lệnh nhận, duyệt, trả lại và xin gia hạn cũ chỉ trả hướng dẫn.
- Bản tin 08:00 chỉ gửi khi có việc mở, ưu tiên quá hạn. Báo cáo tuần tính từ thứ Hai đến hết Chủ nhật, gồm việc mở đến hạn trong tuần và việc hoàn thành hoặc hủy trong tuần. Mỗi mã tính một lần.
- Lệnh, bản nháp và phản hồi đều được gửi trong nhóm. Người khác trong nhóm có thể đọc nội dung dù không có quyền ra lệnh. Không giao việc riêng tư bằng chức năng này. Dashboard quản trị có quyền xem những nhóm đang được chọn. Quản trị có quyền sửa theo phạm vi W31. Không chia sẻ tài khoản quản trị cho thành viên nhóm.
- Nhắc theo mốc còn ở tương lai khi tạo việc, đổi hạn hoặc đổi danh sách người nhận. Ngừng nhắc cho từng người đã nộp. Khi quá hạn, báo cáo mỗi sáng thay cho nhắc lặp. Chấp nhận trễ dưới 60 phút khi chờ kết nối hoặc chờ gửi, sau đó bỏ mốc cũ. Đây là mặc định vận hành cho bản thử. Xem [cách đối soát](OPERATIONS.md).

## Câu tự nhiên và ngữ cảnh W13–W16

| Tình huống | Tin nhắn ví dụ | Phản hồi mong đợi |
|---|---|---|
| Giao chưa đủ | `@Bot nhờ @An làm báo cáo doanh thu` | Hỏi hạn và kết quả. Gửi lại một lệnh đủ thông tin |
| Ghi mốc | Trả lời tin “Đối chiếu quỹ” bằng `@Bot giao việc này cho @An và @Bình, trước 16h ngày mai phải có bản hoàn chỉnh` | Tạo ngay với tên việc từ tin gốc |
| Cập nhật | Trả lời tin giao bằng `@Bot việc này tôi làm được 70% rồi`, hoặc `@Bot #001 đang vướng vì thiếu số liệu` | Cho xem thao tác trên đúng phần việc. Chỉ ghi khi chính người nhận xác nhận |
| Đổi hạn | Trả lời tin bằng `@Bot đổi hạn sang 3 giờ chiều mai` | Chỉ người giao sửa khi có ngày giờ rõ ràng |
| Tra cứu | `@Bot cho tôi xem các việc sắp đến hạn`, `@Bot việc tồn` | Việc mở trong 24 giờ tới hoặc toàn bộ việc mở của nhóm |

- Mỗi lệnh bằng chữ phải chọn @Bot thật. Lệnh mới độc lập với các tin thiếu thông tin. `@Bot hủy nháp` chỉ xóa nháp thay đổi đang chờ của chính người đó trong nhóm.
- Có thể trả lời lệnh gốc, tin được theo dõi hoặc phản hồi gắn một việc khi Zalo trả mã tin hợp lệ. Nếu thiếu hoặc trùng liên kết, ghi một mã việc rõ ràng. Không lấy mã hay quyền từ chữ trong trích dẫn. Nếu việc đổi trong lúc chờ xác nhận, xem lại bằng `@Bot chi tiết #001` và gửi thao tác mới.
- Tính giờ Việt Nam từ lúc gửi tin để tránh dời hạn khi nhận bù. Ngày cụ thể phải có năm. Hỗ trợ hôm nay, mai, ngày kia, thứ kèm tuần này hoặc tuần sau, cuối tháng kèm giờ và thời lượng như “trong vòng 3 ngày”. “Chiều mai” cần thêm giờ. Hạn đã qua không được ghi. Kiểm tra ngày giờ trên thông báo, nhất là khi qua tuần, tháng hoặc năm.
- Lệnh đúng mẫu ở bảng đầu vẫn có hiệu lực trực tiếp theo quy tắc cũ. Thay đổi suy diễn từ câu tự do có thể cần xác nhận. Lệnh xem báo cáo không cần xác nhận. Dùng cú pháp chuẩn nếu bot chưa nhận ra ý định.

## Cấu hình và kết nối W11–W12, W17–W21

- Ưu tiên lệnh chuẩn và xử lý tại máy. Khi cần AI, dùng KITANI trước, OpenAI dự phòng. Tách khóa, giới hạn thời gian, chi phí, số lần thử và phạm vi dữ liệu. Giữ lệnh chuẩn khi mất cả hai dịch vụ. Xác nhận mọi thay đổi suy ra từ câu tự do.
- Nhận nhiều cách diễn đạt. Hiểu ngày mai, thứ trong tuần, khoảng thời gian, gia hạn tính từ hạn cũ. Không tự quyết giờ cho “chiều mai”, “cuối tuần” hoặc “sớm nhất”. Hỏi thêm trong phạm vi từng tài khoản, nhóm và người gửi. Không đọc hội thoại thường. Trả lời đúng tin công việc để tham chiếu lại.
- Dashboard cần phân biệt đã lưu phiên, kết nối thật, mất kết nối, nghi phiên lỗi và tài khoản tắt. Chọn Telegram làm kênh cảnh báo ngoài Zalo trong bản đầu, mặc định tắt. Không đưa nội dung tin, QR hoặc khóa vào cảnh báo. Khi máy chủ ngừng hẳn cần hệ thống giám sát độc lập.
- Trước khi dùng dữ liệu thật phải xác minh tài khoản riêng, quyền xử lý của từng nhà cung cấp, nơi nhận cảnh báo và ngân sách. Chi tiết nghiệm thu A13–A21 ở [ACCEPTANCE.md](ACCEPTANCE.md).

## Diễn giải trước khi hỏi lại W26

1. Bot kiểm tra hồ sơ, nhóm, quyền, mention và mã việc. Lệnh chuẩn hoặc câu tự nhiên đã tách đủ trường chạy tại máy. W30 ghi ngay khi đủ dữ liệu.
2. Nếu cách nói khó hiểu, bot thử AI một lần theo [cấu hình hiện hành](OPERATIONS.md#ai-công-việc). Có thể tách câu hỏi trong nội dung, ngày của số liệu và hạn nộp, tên việc hoặc sản phẩm bị lẫn với lời nhắn. Máy chủ quản lý UID, mã nhóm và liên kết tin nhắn.
3. Đầu ra chỉ gồm những trường có thể đối chiếu với lệnh và trích dẫn liên quan. AI được tách nguyên văn cụm hạn từ lệnh và chuẩn hóa cách viết như “16g20 chiều mai”. Máy chủ tính giờ theo lúc gửi ở Việt Nam, kiểm tra ngày, số và buổi. Có thể giữ “lúc 9h sáng nay” trong tên việc khi mốc đó mô tả dữ liệu. Khi vẫn có hai hạn cạnh tranh, bot hỏi lại. Hạn rõ ràng đã qua hoặc thiếu năm phải do người giao sửa.
4. Khi tra cứu không có mã hay tin liên kết, AI chỉ được chọn danh sách. Với cập nhật, máy chủ đối chiếu quyền, mã và phiên bản việc. Khi suy diễn thay đổi cho việc hiện có, bot có thể đưa ra bản nháp cần xác nhận bằng mã. Không dùng AI để cấp quyền hoặc tự chọn người nhận.
5. Nếu AI tắt, hết ngân sách, gặp lỗi hoặc thiếu căn cứ, bot hướng dẫn gửi lại cả lệnh nếu thiếu dữ liệu. Câu bị từ chối rõ ràng, nhiều lệnh, thiếu mention thật và sai quyền không được chuyển sang AI để vượt kiểm tra.

## Thời gian trong nội dung và hạn nộp W25

- Với lệnh giao có nhiều cụm ngày hoặc buổi, bot tìm cụm chỉ hạn như “trước”, “hạn nộp”, “chậm nhất” hoặc “muộn nhất”. Ví dụ “đối chiếu đơn sáng nay trước 15h10 chiều nay” giữ “sáng nay” trong tên việc. Hạn là 15:10 hôm nay, tính theo giờ Việt Nam. Cách ghi “chiều nay trước 3h10” cũng chỉ cùng thời điểm.
- Lời đệm ở cuối yêu cầu kết quả như “là dc”, “là đc”, “là được nhé” được bỏ khỏi kết quả. Nếu hạn đã qua, cần gửi lại lệnh với hạn mới. Nếu có hai giờ khác nhau, ghi rõ một hạn duy nhất ở dòng `Hạn:` theo [mẫu thử](PILOT.md#thử-hạn-nộp-w25). Khi gia hạn hoặc bổ sung thời gian, vẫn dùng quy tắc một mốc.

## Gửi tin và tạm dừng W28

- Dùng [nhịp gửi chung theo tài khoản](OPERATIONS.md#phiên-zalo-web-và-nhịp-gửi-w28) cho nhóm công việc. Chờ mặc định 3 giây mỗi lượt, kể cả lượt đầu. Kiểm tra lại quyền trước khi gửi và hủy các tin còn chờ khi mất phiên. Không tự gửi bù phản hồi đã bị hủy.
- Tạm dừng hồ sơ công việc khi Zalo báo trùng phiên, ngắt phiên cưỡng bức hoặc 5 phiên mở rồi đóng ngay liên tiếp. Không kết luận nguyên nhân khóa tài khoản. Duy trì quy tắc cho kênh khác.
- Chỉ dùng cơ chế giãn nhịp để giảm tin gửi dồn. Không tạo thao tác giả. Sử dụng kênh chính thức trong phạm vi được nền tảng cho phép là mục tiêu cần đánh giá trước khi triển khai công ty.

## Người nhận và phản hồi W27

- W30 giữ cách gắn thẻ theo UID trong thông báo giao, bổ sung chọn việc từ bản tin và mở rộng các lệnh Trả lời. Xem [luồng hiện hành](#giao-việc-trực-tiếp-w30).
- Không suy ra mã hoặc người thực hiện từ chữ trong trích dẫn. Ghi rõ kết quả sau `xong` khi trả lời tin của bot.

## Nháp giao việc W24

W30 thay toàn bộ quy trình W24. Không còn nhận cảm xúc để tạo việc. Không thực thi mã nháp giao việc từ bản cũ. Nháp thay đổi việc cũ vẫn có thời hạn và kiểm tra phiên bản.

## Hội thoại công việc W23

- Mặc định hướng dẫn bằng câu tự nhiên. Có thể xuống dòng theo các nhãn “Việc”, “Hạn”, “Kết quả”. Giữ cú pháp giao trực tiếp cũ để tương thích. Thông báo phân dòng công việc, người nhận, hạn theo giờ Việt Nam và kết quả.
- Câu hỏi “Có việc nào của tôi không?” tra danh sách mình nhận. Câu hỏi về việc chờ duyệt được hướng dẫn xem việc đã giao. Giữ kiểm tra phủ định khi có yêu cầu thay đổi.
- “Chiều nay trước 3 giờ” là 15:00 hôm nay. “Ba giờ rưỡi chiều mai” là 15:30 ngày mai. Không tự dời mốc đã qua. Nếu cần bổ sung, gửi lại đầy đủ với @Bot ở đầu tin. “Hủy nháp đi” hủy các nháp của chính người gọi trong nhóm, giữ nguyên việc đã tạo.
- “Nộp lại” không xác định định dạng kết quả. Với “làm báo cáo tuần … nộp lại”, có thể lấy sản phẩm được nêu rõ là “báo cáo tuần”. Khi chưa rõ sản phẩm, bot hỏi lại. Xem [phiếu kiểm tra](PILOT.md#thử-lại-ba-kịch-bản-đầu-sau-w23).

## Giao diện AI công việc W22

- Trang chính hiển thị nhà cung cấp ưu tiên và dự phòng, model, trạng thái, ngân sách và lượt gọi. Từng hộp thoại lưu riêng. Mở trang, xem chi tiết hoặc hủy chỉnh sửa không gửi câu hỏi tới AI.
- Danh sách model điền giá tham khảo khi chọn. Giá tùy chỉnh và model tự nhập được giữ khi thay đổi ngân sách hoặc nhà cung cấp ưu tiên. Khóa đã lưu chỉ hiện trạng thái. Bật dự phòng và gửi thử đều có bước xác nhận riêng.
- [Hướng dẫn sử dụng](OPERATIONS.md) giải thích ý nghĩa trần chi phí và cách kiểm tra mức dùng chính xác hơn.

## Quy tắc dữ liệu và tích hợp

- Xác thực nhóm được bật, người gửi, quyền theo hành động và ID người được nhắc. Không coi tên hiển thị là định danh. Tách từng lệnh theo ID tin trước khi gộp hội thoại AI. Chống tạo trùng khi Zalo phát lại tin sau mất mạng.
- Ưu tiên parser cố định. Nếu dùng AI, chỉ lấy dữ liệu có cấu trúc. Máy chủ kiểm tra người, hạn, quyền và dữ liệu trước khi ghi. Xác nhận thành công sau khi giao dịch DB đã hoàn tất. Lệnh chuẩn cần hoạt động khi AI không khả dụng.
- SQLite lưu việc, người được giao, kết quả, sự kiện thay đổi và hàng chờ nhắc. Lưu UID dưới dạng chuỗi, hạn UTC, hiển thị theo `Asia/Ho_Chi_Minh`. Mọi truy vấn theo tài khoản và nhóm. Khóa tạo duy nhất theo tài khoản, nhóm, ID tin gốc của **lệnh**. ID tin được trích dẫn là tham chiếu riêng.
- Trạng thái việc gồm đang mở, hoàn thành và đã hủy. Mỗi người có trạng thái đang làm, vướng hoặc đã nộp. Tính quá hạn từ hạn của việc mở.
- Trước khi gửi, đọc lại trạng thái và phiên bản hạn. Hủy nhắc cũ khi đổi hạn hoặc đóng việc. Khóa gửi theo việc, phiên bản hạn, mốc và người nhận. Không tự gửi lại khi chưa biết Zalo đã nhận hay chưa. Không nâng trần để che lỗi. Báo cáo dựa trên DB, có danh sách từng việc để đối chiếu.

## Điểm nối với mã nguồn hiện có

| Phần đang có | Điều cần giữ hoặc mở rộng |
|---|---|
| [Bộ đọc tin](../../src/zalo/zalo-message-parser.ts) và [trích dẫn](../../src/zalo/zalo-reply-quote-in.ts) | `mentionsMe`, `rawData.mentions`, `trichDan` có thể dùng cho lệnh mới. Khi tắt lưu thụ động có thể thiếu bản gốc trong DB |
| [Router](../../src/zalo/incoming-message-router.ts) và [bộ lọc](../../src/middleware/allowlist-filter.ts) | Kiểm tra nhóm trước khi lưu nội dung, xử lý lệnh sau khi xác thực và trước hàng đợi AI. Áp dụng cho cả [đường lấy tin lỡ](../../src/zalo/offline-replay/) |
| [SQLite](../../src/conversation/database.ts) | Bảng nghiệp vụ và migration ở [schema.ts](../../src/work-items/schema.ts). Lịch `scheduled_jobs` chỉ quản lý lịch thực thi |
| [Lệnh lịch](../../src/agent/tools/schedule-task-actions.ts) | Sửa/hủy lịch hiện ràng buộc theo cuộc trò chuyện. Không dùng thay quyền người giao việc |
| [Công cụ tag](../../src/agent/tools/tool-catalog-action.ts) và [đường gửi lịch](../../src/scheduler/scheduled-job-send.ts) | Lượt theo lịch tắt `tag_member`. [Lịch công việc](../../src/work-items/scheduler.ts) gửi mention có cấu trúc qua hàng đợi và bộ đếm chung. Mặc định 20 lịch bật và 10 tin chủ động/ngày mỗi cuộc trò chuyện |
| [Máy chủ dashboard](../../src/server/dashboard-server.ts) và [giao diện](../../web/src/) | [API](../../src/work-items/dashboard.ts) và [màn hình Công việc](../../web/src/pages/work-page.tsx) yêu cầu phiên quản trị khi xem và chỉnh sửa |
