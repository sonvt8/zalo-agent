import { ThreadType } from "zca-js";
import { z } from "zod";
import type { AccountConfig } from "../config/account-store.js";
import type { ParsedMessage } from "../zalo/zalo-message-parser.js";

// ID Zalo có thể vượt Number.MAX_SAFE_INTEGER. Không ép số hoặc tự sửa ID sai.
export const groupId = z.string().regex(/^[1-9]\d{0,31}$/);
export const groupIds = z.array(groupId).max(1000).transform(ids => [...new Set(ids)]);

/** Chỉ SQL NULL mới giữ chế độ cũ. Danh sách rỗng hoặc hỏng đóng mọi nhóm. */
export function readWorkGroups(json: string | null): string[] | null {
  if (json === null) return null;
  try {
    const parsed = groupIds.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function allowsDestination(account: AccountConfig, threadId: string, threadType: number): boolean {
  if (account.workGroupIds == null) return true;
  return account.enabled && account.loai === "ca_nhan" && account.respondToGroups &&
    threadType === ThreadType.Group && account.workGroupIds.includes(threadId);
}

export function allowsIncoming(account: AccountConfig, msg: ParsedMessage, threadEnabled: boolean): boolean {
  if (account.workGroupIds == null) return true;
  return allowsDestination(account, msg.threadId, msg.threadType) && threadEnabled &&
    msg.accountId === account.id && msg.isGroup && !msg.isSelf && !msg.thongBaoHeThong &&
    msg.mentionsMe && groupId.safeParse(msg.senderId).success && !!msg.msgId && msg.msgId !== "0" &&
    (account.allowlist.mode === "all" || account.allowlist.userIds.includes(msg.senderId));
}
