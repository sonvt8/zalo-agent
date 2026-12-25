# Phát triển riêng và tiếp nhận thay đổi của tác giả

[Điểm bắt đầu](../../AGENTS.md) · [Checklist](CHECKLIST.md) · [Kiểm thử và triển khai](OPERATIONS.md)

## Bố trí Git

| Tên | Vai trò |
|---|---|
| `origin` | Fork công khai tại `https://github.com/sonvt8/zalo-agent.git`. Đích push mặc định |
| `upstream` | Nguồn đọc `https://github.com/vuhai0912/zalo-agent.git`. Địa chỉ trước đây dùng tên vuhai2002 |
| `upstream/main` | Lịch sử của tác giả. Có thể so sánh trực tiếp, không cần chép lại source |
| `main` | Mốc nền ban đầu và các lần phát hành đã duyệt của fork. Chỉ tag đã duyệt mới dùng cho VPS |
| `develop` | Nhánh tích hợp để phát triển. Tách nhánh chức năng từ đây |
| `feature/*`, `fix/*`, `sync/upstream-*` | Thay đổi có phạm vi nhỏ, kiểm thử trước khi nhập về develop |

GitHub giữ fork công khai cùng độ hiển thị với nguồn. Mọi nhánh đẩy lên fork đều công khai. Nếu cần giữ kín nghiệp vụ, tạo kho riêng tư độc lập có lịch sử đầy đủ trước khi đẩy mã đó. Đổi đích push, điều chỉnh kiểm tra tên kho trong công cụ đồng bộ và giữ `upstream` như cũ. Đổi tên nhánh hoặc xóa tệp sau khi push không bảo vệ được thông tin đã công bố.

## Lần đầu trên máy mới

```sh
git clone https://github.com/sonvt8/zalo-agent.git
cd zalo-agent
git switch develop
node ops/assistant/upstream.mjs --init
git branch -vv
git remote -v
```

Cần Git, Node.js 24 và Docker Compose v2. Lệnh `--init` thêm upstream nếu thiếu, đặt URL push upstream thành `DISABLED`, chọn origin làm đích push và đặt `pull.ff=only` riêng trong bản clone. Các thiết lập Git cục bộ này không tự đi theo khi clone. Nếu GitHub đổi chủ hoặc tên kho, kiểm tra lịch sử chung và địa chỉ mới rồi cập nhật script và tài liệu cùng nhau.

## Phát triển thường ngày

```sh
git status -sb
git switch develop
git pull --ff-only origin develop
git switch -c feature/w01-group-scope
```

Thực hiện một mã việc, viết test tương ứng và cập nhật checklist. Kiểm tra `git diff`, stage từng tệp, chạy `git diff --cached --check` và `git diff --cached`. Sau khi xác nhận nội dung được phép công khai, commit và dùng `git push -u origin HEAD`. Nếu mở pull request, chọn **base repository sonvt8/zalo-agent, base develop**. GitHub có thể mặc định chọn kho tác giả. Trước phát hành, xem lại diff từ main, kiểm định ứng viên và ghi SHA được duyệt.

## Kiểm tra tính năng mới

```sh
git switch develop
git pull --ff-only origin develop
node ops/assistant/upstream.mjs
git log --oneline HEAD..upstream/main
git diff --stat HEAD...upstream/main
```

Script chỉ fetch nhánh main của tác giả, in SHA, số commit chưa nhập và tóm tắt. Số 0 nghĩa là HEAD hiện tại đã chứa toàn bộ lịch sử đó. So sánh ba chấm hiển thị thay đổi của tác giả kể từ tổ tiên chung. Không dùng nút Sync fork trực tiếp trên nhánh sản phẩm vì sẽ bỏ qua lượt tích hợp và kiểm thử riêng.

## Nhập toàn bộ bản mới có kiểm soát

1. Đọc thay đổi ở Dockerfile, lockfile, migration SQLite, cấu hình, phân quyền, luồng tin và scheduler. Sao lưu dữ liệu phát triển nếu sẽ chạy bản mới trên volume đang dùng. Kiểm tra `git status` sạch.
2. Tại develop đồng nhất với origin/develop, chạy `node ops/assistant/upstream.mjs --prepare`. Nếu có cập nhật, tool tạo nhánh `sync/upstream-<10 ký tự SHA>`, ghép đúng SHA đã tải bằng `git merge --no-ff --no-commit`. Không tự push, chạy migration hoặc deploy.
3. Xem `git status`, `git diff --name-only --diff-filter=U`, `git diff --cached --stat`. Đọc từng xung đột, xử lý theo hành vi mong muốn và `git add` đúng tệp. Không chọn cả cây theo một bên. Nếu hủy khi đang merge, dùng `git merge --abort` rồi `git switch develop`. Nếu nhánh sync đã tồn tại, kiểm tra và tiếp tục nhánh đó hoặc đổi tên nhánh cũ sau khi xác minh.
4. Chạy [kiểm thử Docker](OPERATIONS.md) và các [ca nghiệm thu](ACCEPTANCE.md) bị ảnh hưởng. Khi thử migration, dùng volume thử có bản sao dữ liệu đã ẩn danh. Kiểm tra việc thay đổi schema có cho phép quay lại bản trước hay cần phục hồi DB.
5. Sau khi đã duyệt, dùng `git commit` để giữ quan hệ hai cha của lần merge. Cập nhật mốc upstream, kết quả và quyết định trong checklist. Push nhánh sync lên origin khi phù hợp, nhập về develop bằng merge commit hoặc fast-forward giữ lịch sử. **Không squash bản nhập upstream** vì sẽ mất quan hệ tổ tiên dùng để phát hiện commit mới.
6. Chạy lại script trên develop sau khi tích hợp. Kiểm tra `git merge-base --is-ancestor <sha-da-nhap> HEAD` trả mã 0. Chỉ tạo tag phiên bản riêng dạng `assistant-vX.Y.Z` khi đủ điều kiện phát hành.

## Chỉ lấy một bản sửa lỗi

Nếu chưa muốn nhập cả đợt, từ develop sạch tạo nhánh fix, xem `git show <sha>`, kiểm tra các commit phụ thuộc rồi chạy `git cherry-pick -x <sha>`. Nếu cần hủy lúc xung đột dùng `git cherry-pick --abort`. Ghi SHA gốc vào checklist để đối chiếu lần nhập sau. Cherry-pick tạo commit mới nên script vẫn có thể liệt kê SHA gốc.

## Nếu cần quay lại

Với thay đổi đã chia sẻ, tạo nhánh sửa và dùng `git revert` sau khi xem lịch sử. Với merge commit, xác minh cha thứ nhất là nhánh sản phẩm trước khi dùng `git revert -m 1 <sha-merge>`. Việc revert giữ lịch sử merge, nên muốn lấy lại thay đổi đã hoàn tác cần đánh giá revert ngược. Không force-push nhánh chung. Quay lại mã chưa đủ để phục hồi dữ liệu đã di trú, xem [quy trình VPS](OPERATIONS.md).
