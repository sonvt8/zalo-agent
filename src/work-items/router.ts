import { ThreadType, type API } from "zca-js";
import { getAccount } from "../config/account-store.js";
import { isBotEnabled } from "../conversation/thread-store.js";
import { enqueueSend } from "../middleware/rate-limiter.js";
import { createLogger } from "../shared/logger.js";
import { duongGuiZcaJs, sendReplyInParts } from "../zalo/send-reply-in-parts.js";
import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { allowsIncoming } from "./group-scope.js";
import { botTag, parseCommand, quotedText } from "./commands.js";
import type { Interpreter } from "./interpret.js";
import { naturalCommand } from "./natural.js";
import { linkResponse, referenced } from "./drafts.js";
import { alreadyProcessed, execute, type Request } from "./store.js";

const log = createLogger("work-items");

const pending = new Set<string>();
const workKey = (msg: ParsedMessage) => JSON.stringify([msg.accountId, msg.threadId, msg.msgId]);

export function seenWorkMessage(msg: ParsedMessage) {
  return pending.has(workKey(msg)) || alreadyProcessed({
    accountId: msg.accountId, groupId: msg.threadId, actor: msg.senderId, messageId: msg.msgId,
  });
}

/** Lệnh chuẩn ghi đồng bộ. Chỉ lệnh mơ hồ mới chờ diễn giải rồi kiểm tra lại quyền. */
export async function routeWorkMessage(api: API, selfId: string, msg: ParsedMessage, interpret?: Interpreter) {
  const { accountId, threadId, senderId, msgId } = msg;
  function allowed() {
    const account = getAccount(accountId);
    return !!msg.workCommand && account?.workGroupIds != null && allowsIncoming(account, msg, isBotEnabled(accountId, threadId));
  }
  if (!allowed()) return;
  const req: Request = { accountId, groupId: threadId, actor: senderId, messageId: msgId,
    tag: botTag(msg, selfId), outgoing: {} };
  const key = workKey(msg);
  if (pending.has(key)) return;
  let text: string | null;
  try {
    const now = new Date();
    let command = parseCommand(msg, selfId, now);
    if (alreadyProcessed(req)) return;
    if ((command.type === "error" || command.type === "help") && !msg.text.includes("|")) {
      const sent = new Date(msg.sentAt);
      const reference = sent.getTime() <= now.getTime() ? sent : now;
      const suggestion = naturalCommand(msg, selfId, req, reference, allowed, interpret);
      if (suggestion instanceof Promise) {
        pending.add(key);
        try { command = (await suggestion) ?? command; }
        finally { pending.delete(key); }
        if (!allowed()) return;
      } else if (suggestion) command = suggestion;
    }
    if (command.type === "change" && msg.trichDan) {
      const related = referenced(req, msg.trichDan.msgIdGoc);
      if (!quotedText(msg) || (typeof related === "number" && related !== command.no)) {
        command = { type: "error", message: "Tin trả lời và mã việc không khớp. Hãy kiểm tra rồi gửi lại." };
      } else if (command.fromQuote && (related || msg.trichDan.laBot)) {
        command = { type: "error", message: "Hãy ghi kết quả sau lệnh xong. Tin giao việc hoặc lời nhắc không phải kết quả." };
      }
    }
    text = execute(req, command, new Date());
  } catch {
    req.outgoing = undefined;
    log.error("Không thể ghi lệnh công việc.");
    text = "Không xử lý được lệnh. Hãy kiểm tra danh sách việc trước khi gửi lại.";
  }
  if (text) await reply(api, req, text, allowed);
}

async function reply(api: API, req: Request, text: string, allowed: () => boolean) {
  const { accountId, groupId: threadId } = req;
  const threadType = ThreadType.Group;
  const threadKey = accountId + ":" + threadId;
  const { notices, list } = req.outgoing ?? {};
  function remember(sent: unknown) {
    // Một khi Zalo đã nhận, lỗi lưu tham chiếu không được kích hoạt gửi lại.
    try { return linkResponse(req, sent); } catch { log.warn("Không lưu được tham chiếu phản hồi."); }
  }
  try {
    if (notices) {
      // Các phần đã chia theo ranh giới @Tên, không để bộ cắt văn bản tách lại.
      for (const part of notices) await enqueueSend(threadKey, async () => {
        const rule = getAccount(accountId)?.allowlist;
        if (!allowed() || !rule || (rule.mode === "list" && part.mentions.some(m => !rule.userIds.includes(m.uid)))) {
          throw new Error("Phạm vi công việc đã thay đổi.");
        }
        remember(await api.sendMessage(part, threadId, threadType));
      });
      return;
    }
    if (list?.length || req.outgoing?.detail) {
      // Tra cứu đã được giới hạn trong một tin thuần văn bản.
      await enqueueSend(threadKey, async () => {
        if (allowed()) remember(await api.sendMessage({ msg: text }, threadId, threadType));
      });
      return;
    }
    const result = await sendReplyInParts({
      threadKey, threadId, threadType,
      guiMotDoan: async part => {
        if (!allowed()) throw new Error("Phạm vi công việc đã thay đổi.");
        const sent = await duongGuiZcaJs(api, threadId, threadType)(part);
        remember(sent);
        return sent;
      },
    }, text);
    if (result.error) log.warn("Gửi phản hồi công việc chưa hoàn tất.");
  } catch {
    log.warn("Không gửi được phản hồi công việc.");
  }
}
