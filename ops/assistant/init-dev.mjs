// Chỉ dùng cho máy phát triển. Không in bí mật và không tạo lại khóa nếu tệp đã có.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../../.env.dev", import.meta.url));
try {
  writeFileSync(path, [
    "# Cấu hình riêng của máy phát triển. Giữ khóa cùng với bản sao lưu an toàn.",
    "CREDENTIALS_ENCRYPTION_KEY=" + randomBytes(32).toString("hex"),
    "DASHBOARD_PASSWORD=" + randomBytes(24).toString("base64url"),
    "",
  ].join("\n"), { flag: "wx", mode: 0o600 });
  console.log("Đã tạo .env.dev. Xem DASHBOARD_PASSWORD trong tệp này để đăng nhập lần đầu.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Đã có .env.dev, giữ nguyên cấu hình hiện tại.");
}
