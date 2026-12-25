import type { API } from "zca-js";
import { getAccount } from "../config/account-store.js";
import { isBotEnabled } from "../conversation/thread-store.js";
import { createLogger } from "../shared/logger.js";
import { duongGuiZcaJs, sendReplyInParts } from "../zalo/send-reply-in-parts.js";
import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { allowsIncoming } from "./group-scope.js";
import { parseCommand } from "./commands.js";
import { execute } from "./store.js";

const log = createLogger("work-items");

/** Một lệnh một giao dịch trước mọi await. Bỏ qua bộ gộp tin và lịch sử của agent đa dụng. */
export async function routeWorkMessage(api: API, selfId: string, msg: ParsedMessage) {
  const { accountId, threadId, threadType, senderId, msgId } = msg;
  function allowed() {
    const account = getAccount(accountId);
    return msg.workCommand && account?.workGroupIds != null && allowsIncoming(account, msg, isBotEnabled(accountId, threadId));
  }
  if (!allowed()) return;
  const now = new Date();
  let text: string | null;
  try {
    const command = parseCommand(msg, selfId, now);
    text = execute({ accountId, groupId: threadId, actor: senderId, messageId: msgId }, command, now);
  } catch {
    log.error("Không thể ghi lệnh công việc.");
    text = "Không xử lý được lệnh. Hãy kiểm tra danh sách việc trước khi gửi lại.";
  }
  if (!text) return;
  try {
    const result = await sendReplyInParts({
      threadKey: accountId + ":" + threadId, threadId, threadType,
      guiMotDoan: part => {
        if (!allowed()) throw new Error("Phạm vi công việc đã thay đổi.");
        return duongGuiZcaJs(api, threadId, threadType)(part);
      },
    }, text);
    if (result.error) log.warn("Gửi phản hồi công việc chưa hoàn tất.");
  } catch {
    log.warn("Không gửi được phản hồi công việc.");
  }
}
