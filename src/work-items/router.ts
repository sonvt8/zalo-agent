import type { API } from "zca-js";
import { getAccount } from "../config/account-store.js";
import { isBotEnabled } from "../conversation/thread-store.js";
import { createLogger } from "../shared/logger.js";
import { duongGuiZcaJs, sendReplyInParts } from "../zalo/send-reply-in-parts.js";
import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { allowsIncoming } from "./group-scope.js";
import { parseCommand } from "./commands.js";
import { suggestAssignment, type Interpreter } from "./interpret.js";
import { alreadyProcessed, execute } from "./store.js";

const log = createLogger("work-items");

const pending = new Set<string>();

/** Lệnh chuẩn ghi đồng bộ. Chỉ lệnh mơ hồ mới chờ diễn giải rồi kiểm tra lại quyền. */
export async function routeWorkMessage(api: API, selfId: string, msg: ParsedMessage, interpret?: Interpreter) {
  const { accountId, threadId, threadType, senderId, msgId } = msg;
  function allowed() {
    const account = getAccount(accountId);
    return msg.workCommand && account?.workGroupIds != null && allowsIncoming(account, msg, isBotEnabled(accountId, threadId));
  }
  if (!allowed()) return;
  const req = { accountId, groupId: threadId, actor: senderId, messageId: msgId };
  const key = JSON.stringify([accountId, threadId, msgId]);
  if (pending.has(key)) return;
  let text: string | null;
  try {
    const now = new Date();
    let command = parseCommand(msg, selfId, now);
    if (command.type === "error" && !msg.text.includes("|") && !alreadyProcessed(req)) {
      pending.add(key);
      try {
        const suggestion = suggestAssignment(msg, selfId, now, interpret);
        if (suggestion) command = (await suggestion) ?? command;
      } finally { pending.delete(key); }
      if (!allowed()) return;
    }
    text = execute(req, command, new Date());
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
