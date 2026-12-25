import type { Action } from "./commands.js";

export type Actor = { uid: string; owner: string; assignees: readonly string[] };

// Cấp quyền theo từng việc đã tra trong đúng tài khoản và nhóm. Không dựa vào tên hiển thị.
export function mayChange(actor: Actor, action: Action): boolean {
  if (!actor.uid) return false;
  switch (action) {
    case "chi tiết": return actor.uid === actor.owner || actor.assignees.includes(actor.uid);
    case "nhận": case "tiến độ": case "vướng": case "xong": case "gia hạn":
      return actor.assignees.includes(actor.uid);
    case "duyệt": case "trả lại": case "hủy": case "duyệt hạn": case "từ chối hạn":
      return actor.uid === actor.owner;
    default: return false;
  }
}
