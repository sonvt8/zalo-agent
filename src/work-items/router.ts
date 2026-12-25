import { Reactions, ThreadType, type API, type Reaction } from "zca-js";
import { getAccount } from "../config/account-store.js";
import { isBotEnabled } from "../conversation/thread-store.js";
import { enqueueSend } from "../middleware/rate-limiter.js";
import { createLogger } from "../shared/logger.js";
import { duongGuiZcaJs, sendReplyInParts } from "../zalo/send-reply-in-parts.js";
import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { allowsDestination, allowsIncoming, groupId } from "./group-scope.js";
import { botTag, parseCommand, quotedText } from "./commands.js";
import type { Interpreter } from "./interpret.js";
import { naturalCommand } from "./natural.js";
import { draftForReaction, exactId, linkDraft, linkResponse, referenced } from "./drafts.js";
import { alreadyProcessed, execute, type Request } from "./store.js";

const log = createLogger("work-items");

const pending = new Set<string>();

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
  const key = JSON.stringify([accountId, threadId, msgId]);
  if (pending.has(key)) return;
  let text: string | null;
  try {
    const now = new Date();
    let command = parseCommand(msg, selfId, now);
    if (alreadyProcessed(req)) return;
    if ((command.type === "error" || command.type === "help") && !msg.text.includes("|")) {
      const sent = new Date(msg.sentAt);
      const reference = sent.getTime() <= now.getTime() ? sent : now;
      const suggestion = naturalCommand(msg, selfId, req, reference, allowed, interpret, now);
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
  if (text) await reply(api, selfId, req, text, allowed);
}

// Chỉ nhận một cảm xúc trên một nháp giao việc của chính người thả.
// Bỏ qua tin thường, tin riêng, cảm xúc đã gỡ, sự kiện lấy bù và các nháp thay đổi trạng thái.
export async function routeWorkReaction(accountId: string, api: API, selfId: string, event: Reaction) {
  if (!event?.isGroup || event.isSelf || !selfId) return;
  const { data, threadId } = event;
  const actor = data?.uidFrom;
  const content = data?.content;
  if (!groupId.safeParse(actor).success || actor === selfId || data.idTo !== threadId ||
      !Array.isArray(content?.rMsg) || content.rMsg.length !== 1) return;
  const id = exactId(content.rMsg[0]?.gMsgID);
  if (!id) return;
  const approve = content.rIcon === Reactions.LIKE && content.rType === 3;
  const cancel = content.rIcon === Reactions.CRY && content.rType === 2;
  if (!approve && !cancel) return;
  const req = { accountId, groupId: threadId, actor, messageId: "draft:" + selfId + ":" + id, outgoing: {} };
  const now = new Date();
  const token = draftForReaction(req, selfId, id, now.toISOString());
  if (!token) return;
  function allowed() {
    const account = getAccount(accountId);
    return account?.workGroupIds != null && allowsDestination(account, threadId, ThreadType.Group) &&
      isBotEnabled(accountId, threadId) &&
      (account.allowlist.mode === "all" || account.allowlist.userIds.includes(actor));
  }
  if (!allowed()) return;
  // Cùng giao dịch lấy nháp một lần và kiểm tra lại quyền như lệnh dùng mã.
  const text = execute(req, { type: approve ? "confirm" : "discard", token }, now);
  if (text) await reply(api, selfId, req, text, allowed);
}

async function reply(api: API, selfId: string, req: Request, text: string, allowed: () => boolean) {
  const { accountId, groupId: threadId } = req;
  const threadType = ThreadType.Group;
  const threadKey = accountId + ":" + threadId;
  const { notices, draftToken } = req.outgoing ?? {};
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
    let lastId: string | undefined;
    const result = await sendReplyInParts({
      threadKey, threadId, threadType,
      guiMotDoan: async part => {
        if (!allowed()) throw new Error("Phạm vi công việc đã thay đổi.");
        const sent = await duongGuiZcaJs(api, threadId, threadType)(part);
        lastId = remember(sent);
        return sent;
      },
    }, text);
    if (result.error) log.warn("Gửi phản hồi công việc chưa hoàn tất.");
    else if (draftToken) {
      // Chỉ phần cuối chứa hướng dẫn tương tác. Nếu ID không chính xác, giữ lệnh bằng mã.
      try {
        if (!lastId || !linkDraft(req, selfId, draftToken, lastId)) {
          log.warn("Không có ID tin nháp duy nhất và chính xác. Cần dùng mã.");
        }
      } catch { log.warn("Không liên kết được cảm xúc của nháp. Cần dùng mã."); }
    }
  } catch {
    log.warn("Không gửi được phản hồi công việc.");
  }
}
