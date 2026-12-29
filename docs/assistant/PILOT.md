# Phiếu kiểm định nhóm Zalo thử

[Checklist](CHECKLIST.md) · [Cú pháp](SPEC.md) · [Vận hành](OPERATIONS.md) · [Kiểm thử](ACCEPTANCE.md)

**P03 đang tạm dừng.** Trong W29, [thử soạn tin ngoại tuyến](OPERATIONS.md#soạn-tin-ngoại-tuyến-w29) với dữ liệu giả và dán vào trình soạn thảo văn bản. Không gửi tin thử lên nhóm. Kiểm tra [trạng thái bàn giao](CHECKLIST.md) trước khi thao tác. Mọi tên, mã việc, thời điểm bên dưới đều là ví dụ. Không lưu UID, tên công ty, cookie hoặc QR trong tài liệu công khai.

## Điều kiện tiếp tục W28

**Tạm dừng thử trên Zalo thật khi tài khoản bị hạn chế hoặc chưa rõ quyền sử dụng.** Không khởi động lại container đang giữ phiên chỉ để kiểm tra. Xem [quy trình khi gặp sự cố](OPERATIONS.md#phiên-zalo-web-và-nhịp-gửi-w28). Chủ dự án chưa chọn chuyển sang Bot API. Chỉ xem xét mở lại khi đã xác nhận quyền kết nối cho phương thức và nhóm dự kiến, tài khoản được phép sử dụng, phạm vi dữ liệu và kế hoạch thử được duyệt. Xem [đánh giá W29](POLICY.md). Các bước P03 dưới đây mô tả cách thử cũ cần đối chiếu lại khi đủ điều kiện.

## Kịch bản W31

Dùng API mô phỏng, SQLite tạm và bản web giả theo [A31](ACCEPTANCE.md#a31). Các ô dưới đây dành cho lần kiểm định được phép trong tương lai. P03 vẫn dừng.

- [ ] Giao `@Bot nhờ @An và @Bình kiểm kê kho trước 15h ngày mai, gửi bảng kê`. Có một việc đang mở, hai người đều bắt đầu được và được gắn thẻ đúng một lần. Không cần nhận hoặc duyệt.
- [ ] Người giao trả lời đúng tin bằng `@Bot sửa hạn 16h ngày mai`. Kiểm tra hạn và lịch. Sửa nhiều mục theo [mẫu W31](SPEC.md#sửa-và-hoàn-thành-w31). Người khác thử sửa, thử hai hạn hoặc trả lời danh sách nhiều việc, dữ liệu phải giữ nguyên.
- [ ] Trước khi có tiến độ, đổi danh sách qua `@Bot sửa người nhận: @An và @Chi`. Kiểm tra Chi được gắn thẻ, An không bị báo lần nữa, Bình không còn quyền và lịch. Không dùng tên tự gõ.
- [ ] Đối chiếu `@Bot việc tôi đã giao`, `@Bot việc của tôi`, `@Bot chi tiết #001` và web. Việc tự giao chỉ ở danh sách đã giao. Việc mở nhiều hơn năm vẫn tính đủ tổng. Chi tiết dài chỉ có một tin.
- [ ] An trả lời `@Bot xong Kho A đủ 12 hộp`. Đối chiếu 1/2. Quản trị sửa yêu cầu và hạn trên web, kiểm tra không phát tin và giữ nguyên phần An. Mở hai cửa sổ, lưu một bên rồi lưu bên còn lại. Bên sau phải yêu cầu tải lại.
- [ ] Chi nộp phần cuối. Kiểm tra hoàn thành 2/2, lịch dừng, không cần duyệt, không sửa được việc đã đóng. Người liên quan xem lại được bằng mã.

## Kịch bản W30

P03 vẫn dừng. Dùng trình mô phỏng và dữ liệu giả theo [A30](ACCEPTANCE.md#a30). Các bước liên quan tài khoản thật chỉ áp dụng sau khi đủ điều kiện.

- [ ] Gửi một lệnh thiếu hạn. Kiểm tra hướng dẫn gửi lại mẫu, không có nháp, thẻ, việc hay lịch.
- [ ] Gửi [lệnh giao đủ cho hai người](SPEC.md#giao-việc-trực-tiếp-w30). Kiểm tra tạo ngay, mỗi người được gắn thẻ chính xác một lần, không có bước duyệt giao. Phát lại cùng ID không tạo thêm tác động.
- [ ] Giao việc thứ hai. Tra danh sách việc mình giao, thêm một việc có hạn sớm hơn. Trả lời danh sách cũ bằng `@Bot xem 2` và kiểm tra vẫn mở đúng việc. Thử sai nhóm, sai quyền, số ngoài danh sách và trích dẫn giả.
- [ ] Trả lời để báo 70%, báo vướng rồi nộp. Dùng quy tắc hoàn thành của [W31](#kịch-bản-w31).
- [ ] Kiểm tra báo cáo rỗng, lời nhắc gộp không lặp thẻ, lọc và sao chép báo cáo trên trang Công việc.

## Trước khi thử

- [ ] Xác định SHA ứng viên, tình trạng container, người giám sát, một nhóm thử riêng, hai người nhận, một người giao và thời gian thử. Chỉ dùng dữ liệu giả và người đồng ý nhận tin. Rà soát nguy cơ khóa tài khoản do `zca-js`.
- [ ] Dùng tài khoản cá nhân chuyên dụng. Xác nhận chỉ có một listener. Chọn **Chỉ dùng trong nhóm công việc**, bắt buộc mention, tắt lưu thụ động, rà soát danh sách nhóm và [quyền người gửi](OPERATIONS.md#tài-khoản-cá-nhân-thử-nghiệm), tắt tự kết bạn và kiểm tra không có lịch gửi cũ.
- [ ] Nếu đã dùng nhầm tài khoản cho hồ sơ, giữ tắt và thu hồi đúng phiên trên điện thoại. Kiểm tra tài khoản chuyên dụng trên điện thoại trước khi quét QR mới tại dashboard. Không gửi QR qua chat. Khi đã lưu phiên, bật đúng tài khoản, kiểm tra kết nối và chọn ID nhóm có đồng thuận theo [hướng dẫn](OPERATIONS.md). Nếu AI đang bật, thống nhất với người vận hành trước khi tạm tắt để thử quy tắc tại máy. Ghi nhận cấu hình để khôi phục sau khi thử.
- [ ] Đảm bảo máy không ngủ trong thời gian hẹn, giờ máy chính xác và còn suất tin chủ động. Ghi dữ liệu đối chiếu ở nơi nội bộ.

## Thử người nhận W27

**Lưu trữ lịch sử W23–W27.** Các kịch bản nháp, bổ sung từng tin và cảm xúc dưới đây đã được thay thế bởi [W30](#kịch-bản-w30). Không dùng các bước đó để nghiệm thu W30.

Chọn bot từ gợi ý của Zalo ở đầu mỗi tin. Thay mã minh họa bằng mã bot trả về. Trong nhóm, mọi người đều đọc được câu trả lời.

- [ ] Gửi `@Bot nhờ @An và @Bình kiểm kê kho trong 10 phút, gửi số lượng từng kho`. Kiểm tra nháp chỉ hiện chữ `@An, @Bình`. Phân biệt với thông báo do chính người giao đã chọn tên trong lệnh gốc.
- [ ] Chính người giao thả 😭 trên bản nháp trong 10 phút. Kiểm tra chưa tạo việc, chưa có thông báo gắn thẻ từ bot. Thử lại lệnh và thả 👍 trên **nháp mới**. Xác nhận cả hai thẻ trong tin “Đã giao việc” mở đúng tài khoản. Kiểm tra trên thiết bị từng người nhận.
- [ ] An bấm **Trả lời** tin “Đã giao việc” mỗi lần, gửi lần lượt `@Bot nhận`, `@Bot tiến độ 50%`, `@Bot chi tiết` và `@Bot xong Kho A còn 12 hộp`. Chỉ phần của An được cập nhật. Thử nộp thiếu kết quả trước khi nộp thật. Bot cần hỏi lại.
- [ ] Bình gửi riêng `@Bot việc của tôi`, `@Bot chi tiết #001` và `@Bot vướng #001 thiếu phiếu`. Kiểm tra chỉ Bình nhận nhắc hạn. Nếu lời nhắc mới chỉ có một việc, bấm Trả lời rồi gửi `@Bot xong Kho B còn 15 hộp`. Nếu không xác định được việc, gửi tin mới `@Bot xong #001 Kho B còn 15 hộp`.
- [ ] Kiểm tra người ngoài không thể nộp thay. Người giao xem `@Bot chi tiết #001` và gửi `@Bot duyệt #001` khi đủ 2/2 phần. Xác minh thử duyệt sớm bị từ chối.

## Thử diễn giải W26

Chỉ dùng dữ liệu mẫu trong nhóm được duyệt. Chọn bot và người nhận từ gợi ý. Kiểm tra trạng thái AI, ngân sách và lượt gọi trên dashboard trước và sau mỗi tin. Có thể cần chờ trang cập nhật. Không cần thay cấu hình để thử.

- [ ] Gửi `@Bot nhờ @An kiểm kê kho trước 16h20 chiều mai, gửi file Excel`. Đủ dữ liệu tại máy, số lượt AI giữ nguyên. Hủy nháp.
- [ ] Gửi `@Bot nhờ @An đối chiếu số liệu lúc 9h sáng nay, đến 16h20 chiều mai cho anh bảng chênh lệch`. Khi dịch vụ hiểu đúng, nháp giữ 9h trong nội dung, hạn ngày mai 16:20 và kết quả “bảng chênh lệch”. Kiểm tra người nhận và hủy nháp.
- [ ] Gửi `@Bot Phiền @An rà soát hàng tồn, cho mình bản Excel trước 16g20 chiều mai nhé`. Kiểm tra giờ 16:20 và “bản Excel”. Nếu không muốn tạo việc, hủy đúng nháp đó.
- [ ] Gửi `@Bot nhờ @An đối chiếu quỹ trước 17h mai`. Nếu được hỏi kết quả, gửi `@Bot chỉ cần bản ký là được`. Kiểm tra giữ nguyên người, việc, hạn rồi hủy.
- [ ] Thử `@Bot Đến lượt mình phải làm những gì nhỉ?`. Chỉ nhận danh sách việc của mình. Không tạo việc hoặc tăng số nháp.
- [ ] Ghi nhận riêng câu nào dùng AI, kết quả thực tế, thời gian chờ, lượt dự phòng và chi phí. Không cố ý làm hỏng khóa thật hoặc làm cạn ngân sách để thử lỗi.

## Thử hạn nộp W25

- [ ] Chọn bot và người nhận từ gợi ý Zalo. Gửi `@Bot giao việc cho @An báo lại anh trưa nay có đủ hàng không trước 15h10 chiều nay, gửi lại tin nhắn bằng văn bản là dc`. Nếu đã qua 15:10, đổi riêng phần hạn thành “trước 15h10 chiều mai”.
- [ ] Kiểm tra nháp giữ nguyên câu hỏi có “trưa nay”, hiện đúng người, đúng ngày lúc 15:10 và kết quả “tin nhắn bằng văn bản”. Trước khi duyệt, số việc không tăng. Thử [duyệt nháp](#thử-nháp-w24-trên-điện-thoại) và đối chiếu mã việc cùng hạn trên dashboard.
- [ ] Thử một hạn đã qua. Bot cần giữ người, việc và kết quả. Gửi thêm `@Bot trước 16h chiều mai` trong 20 phút rồi kiểm tra nháp và hủy riêng nháp này.
- [ ] Thử “trước 15h hôm nay và trước 16h mai”. Bot cần yêu cầu ghi rõ một hạn. Không có mã xác nhận cho câu có hai hạn.

## Thử nháp W24 trên điện thoại

Chọn bot và người nhận thật từ gợi ý Zalo. Mỗi mẫu bên dưới là một tin. Thử trong nhóm đã đồng ý và dùng người nhận thay cho tên ví dụ. Nếu cần thử “hôm nay”, gửi trước 15:00 giờ Việt Nam.

1. Gửi `@Bot giao cho @An báo lại anh là bên kho có đủ hàng không trước 15h00 mai bằng tin nhắn văn bản`. Nháp cần có nguyên câu hỏi, người nhận, 15:00 ngày mai và “tin nhắn văn bản”. Chưa tạo việc.
2. Gửi thêm một tin gồm bốn dòng. Kiểm tra bot giữ dấu hỏi, đúng người, đúng hạn và “Nhắn Zalo”.

```text
@Bot giao cho @An
Việc: Kiểm tra hàng đã về chưa?
Hạn: trước 15h00 mai
Kết quả: Nhắn Zalo
```

- [ ] Nhờ người khác thả 👍 trên nháp đầu. Bot phải bỏ qua. Chính người giao thả 😭 trên nháp thứ hai, chờ “Đã hủy bản nháp này”. Nháp đầu vẫn còn.
- [ ] Trong 10 phút, người giao thả 👍 trực tiếp trên **tin nháp đầu do bot gửi**. Chờ “Đã giao việc” và mã dạng `#CV-001`. Đối chiếu đúng một việc trên dashboard. Gỡ, đổi cảm xúc hoặc dùng lại mã không tạo thêm việc và không đảo thao tác đã xử lý.
- [ ] Nếu thiếu 😭 hoặc bot không phản hồi, kiểm tra danh sách trước. Khi chưa có việc, dùng mã 8 ký tự ở cuối đúng nháp để gửi `@Bot xác nhận 1a2b3c4d` hoặc `@Bot hủy nháp 1a2b3c4d`. Không gửi lại lệnh giao khi chưa rõ kết quả. Ghi riêng kết quả thử cảm xúc và kết quả thử mã.
- [ ] Thử trên nháp mới đã quá 10 phút. Cảm xúc không có hiệu lực. Lệnh xác nhận bằng mã báo hết hạn hoặc mã không hợp lệ.

## Thử lại ba kịch bản đầu sau W23

Mỗi dòng là một tin riêng. Chọn tên bot và người nhận từ gợi ý Zalo. Dùng dữ liệu mẫu, đối chiếu với dashboard bằng nút **Làm mới**. Tên trên thiết bị có thể khác tên trong dữ liệu mention. Nếu không xác minh được người nhận, hãy hủy nháp.

1. **Trợ giúp và tra cứu.** Gửi `@Bot trợ giúp`, `@Bot có việc nào của tôi không?`, `@Bot có việc nào tồn cần chờ anh duyệt không vậy?`. Đối chiếu việc mình nhận và việc mình giao đang chờ duyệt. Khi không có việc, bot trả lời rõ danh sách trống.
2. **Hai người nhận.** Gửi `@Bot nhờ @An và @Bình kiểm kê kho, trong 10 phút gửi số lượng từng kho`. Kiểm tra hạn tính từ lúc gửi. Thả 👍 trên nháp hoặc dùng mã xác nhận. Kiểm tra chỉ có một việc, hai người nhận. An gửi `@Bot xong #001 Kho A 12 hộp` với mã thực tế. Người giao thử duyệt sớm, phải bị từ chối. Chờ đúng hạn, chỉ Bình được tag. Bình nộp phần mình. Kiểm tra người giao duyệt được sau khi đủ 2/2 phần.
3. **Giờ nói và bổ sung.** Trước 15:00, gửi `@Bot giao cho @An làm báo cáo doanh thu nha, chiều nay trước 3 giờ nộp lại`. Sau 15:00, thay “chiều nay” bằng “chiều mai”. Nháp cần có người, công việc, hạn 15:00 và kết quả là báo cáo doanh thu. Gửi `@Bot hủy nháp đi`. Thử tiếp `@Bot nhờ @An soát quỹ chiều mai, gửi biên bản`. Bot phải hỏi giờ, giữ người và biên bản. Gửi `@Bot chiều mai lúc ba giờ rưỡi`, kiểm tra nháp 15:30 rồi hủy.

- [ ] Lệnh được ghi nhận trên Tổng quan. Nháp chưa xác nhận không tăng số việc. Đối chiếu trạng thái AI và dự phòng với trang AI công việc.
- [ ] Ghi lại từng trường hợp đạt hoặc sai trên thiết bị thật. Không đưa tên, UID hay ảnh nhóm thật vào Git.

## Z01 · Nhận lệnh và giới hạn nhóm

- [ ] Gửi chữ bình thường, chữ tự gõ giống @Bot và tin riêng. Bot phải im lặng. Thử nhóm thứ hai chỉ khi nhóm đó cũng đồng ý thử, giữ nhóm này ngoài danh sách. Kiểm tra không có lịch sử thụ động.
- [ ] Chọn bot thật trong danh sách gợi ý Zalo, gửi `@Bot trợ giúp`. Đối chiếu đúng nhóm trong dashboard.
- [ ] Đặt hạn đầy đủ theo giờ Việt Nam ở tương lai. Gửi `@Bot giao @An @Bình | Rà soát hợp đồng mẫu | 30/12/2027 17:00 | PDF`. Đối chiếu một mã việc và hai UID trên dashboard. Thay mã trong các lệnh sau bằng mã thực tế.
- [ ] Trả lời một tin có nội dung mẫu bằng `@Bot theo dõi @An | 30/12/2027 18:00 | Bản ký`. Kiểm tra việc được tạo ngay. Chỉ người giao được sửa trong nhóm. Giữ cả hai dịch vụ AI tắt khi thử quy tắc tại máy.
- [ ] Gửi `@Bot nhờ @An làm báo cáo doanh thu`. Khi được hỏi lại, gửi trọn lệnh `@Bot nhờ @An làm báo cáo doanh thu trước 5 giờ chiều mai, gửi file Excel`. Đối chiếu đúng một việc.
- [ ] An trả lời tin giao bằng `@Bot việc này tôi làm được 70% rồi`. Kiểm tra mã việc và phần trăm trên nháp. Thử cập nhật khác trước khi dùng mã xác nhận cũ, bot phải yêu cầu xem lại. Thử trả lời cả tin gốc và phản hồi có mã việc. Ghi lại nếu cần nhập mã vì Zalo không trả ID chính xác.

## Z02 · Nộp và nhắc

- [ ] An gửi `@Bot tiến độ #001 70%` và `@Bot xong #001 báo cáo A`. Bình gửi `@Bot vướng #001 thiếu số liệu`. Kiểm tra việc vẫn mở với 1/2 phần đã nộp.
- [ ] Chọn mốc đến hạn đủ gần để giám sát. Kiểm tra chỉ Bình được tag thật trên điện thoại. Muốn thử mốc 2 giờ hoặc 24 giờ, tạo việc từ trước mốc đó và theo dõi qua đúng thời gian thực. Không thay đổi đồng hồ máy đang chạy bot.
- [ ] Bình nộp riêng. Xác nhận đủ lịch sử, tự hoàn thành và không nhắc sau đóng.
- [ ] Dùng việc khác để thử sửa hạn, đối chiếu mốc cũ bị hủy trước khi đến giờ. Hủy một việc chưa đóng và kiểm tra không còn nhắc.

## Z03 · Báo cáo và kết nối lại

- [ ] Trước 08:00 chuẩn bị một việc mở quá hạn, một việc mở còn hạn và một việc đóng. Kiểm tra bản tin chỉ đếm hai việc chưa đóng, trong đó một việc quá hạn. So sánh với `@Bot quá hạn`, `@Bot việc của tôi`, `@Bot báo cáo tuần` và dashboard. Tính theo tuần Việt Nam.
- [ ] Kiểm tra Accounts hiển thị đúng “Đã lưu phiên QR” và “Đã kết nối Zalo”. Nếu đã duyệt Telegram, kiểm tra đúng nơi nhận. Phân biệt tắt chủ động với lỗi mạng. Quan sát một lần cảnh báo gián đoạn, một lần phục hồi sau khi ổn định. Giữ đường Telegram hoạt động nếu mô phỏng gián đoạn riêng Zalo.
- [ ] Thử ngắt kết nối có giám sát rồi nối lại. Kiểm tra không tạo trùng, không nhắc lặp và không gửi bù hàng loạt. Đối soát mọi trạng thái không rõ. Kết thúc bằng cách tắt hồ sơ thử, kiểm tra listener đã dừng và gỡ nhóm khỏi phạm vi khi không còn dùng.
- [ ] Ghi kết quả từng bước, mốc giờ, SHA, số tin thực nhận, lỗi và người xác nhận vào biên bản nội bộ. Chỉ ghi kết quả đã ẩn thông tin vào checklist.

## Thử nhà cung cấp AI khi đã duyệt

- [ ] Thống nhất khóa riêng, chính sách xử lý và trần USD. Đối chiếu model và giá với dịch vụ. Dùng **Thử kết nối → Gửi thử** từng bên trước khi cho phép dự phòng. Ghi kết quả và chi phí, không chụp khóa.
- [ ] Chạy câu mẫu hư cấu, ưu tiên câu chưa nằm trong bộ quy tắc. Đối chiếu số lượt thực trên **AI công việc** để tách câu do máy xử lý. Ghi số câu đúng, hỏi lại, sai ý định, sai trường và thời gian phản hồi cho từng model. Đánh giá riêng phần trích dẫn.
- [ ] Kiểm tra yêu cầu thiếu thông tin không kích hoạt dự phòng. Không cố làm cạn số dư hoặc gây quá tải để thử lỗi. Dùng A14 giả lập cho lỗi API. Tắt thử nghiệm và đối chiếu phí với nhà cung cấp.

**Dừng ngay** nếu sai nhóm, sai người, gửi trùng, lộ dữ liệu hoặc Zalo cảnh báo. Tắt tài khoản trên dashboard. Nếu không truy cập được, dùng `docker compose -f compose.dev.yaml stop bot`. Giữ volume và bằng chứng. Chỉ tiếp tục sau khi xác định nguyên nhân và kiểm thử lại.
