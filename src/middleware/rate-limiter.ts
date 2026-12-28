import { getAccount } from "../config/account-store.js";
import { findThreadStatus } from "../conversation/thread-store.js";
import { allowsDestination } from "../work-items/group-scope.js";
import { getTuning } from "../config/runtime-tuning-settings.js";

// Giữ thứ tự theo cuộc trò chuyện. Các nhóm công việc còn chia sẻ giới hạn theo tài khoản.
const queues = new Map<string, Promise<unknown>>();
type WorkQueue = { tail: Promise<unknown>; cancelled: boolean };
const workQueues = new Map<string, WorkQueue>();

// Tin còn đợi thuộc phiên cũ phải bị hủy, kể cả khi tài khoản được bật lại ngay.
export function cancelWorkSends(accountId: string): void {
  const queue = workQueues.get(accountId);
  if (queue) queue.cancelled = true;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function randomSendDelay(): number {
  const range = getTuning("SEND_DELAY_MAX_MS") - getTuning("SEND_DELAY_MIN_MS");
  return getTuning("SEND_DELAY_MIN_MS") + Math.floor(Math.random() * (range + 1));
}

export function enqueueSend<T>(threadKey: string, task: () => Promise<T>): Promise<T> {
  const sep = threadKey.indexOf(":");
  const accountId = sep > 0 ? threadKey.slice(0, sep) : "";
  const previous = queues.get(threadKey) ?? Promise.resolve();
  let work: WorkQueue | undefined;
  if (accountId && getAccount(accountId)?.workGroupIds != null) {
    const current = workQueues.get(accountId);
    work = current && !current.cancelled ? current : { tail: Promise.resolve(), cancelled: false };
    workQueues.set(accountId, work);
  }
  const ready = work ? Promise.all([previous, work.tail]) : previous;
  const run = ready.then(async () => {
    if (work?.cancelled) throw new Error("Đã dừng phiên công việc.");
    const delay = work ? Math.max(getTuning("WORK_SEND_GAP_SECONDS") * 1000, getTuning("SEND_DELAY_MIN_MS"))
      : randomSendDelay();
    await sleep(delay);
    // Kiểm tra ngay trước khi gửi, sau cả thời gian xếp hàng. Bao gồm tag, tệp và lịch.
    if (accountId) {
      const account = getAccount(accountId);
      if (work && (work.cancelled || account?.workGroupIds == null)) throw new Error("Đã dừng phiên công việc.");
      if (account?.workGroupIds != null) {
        const id = threadKey.slice(sep + 1);
        const thread = findThreadStatus(account.id, id);
        if (!thread?.botEnabled || !allowsDestination(account, id, thread.threadType)) {
          throw new Error("Nhóm đã tắt trợ lý công việc.");
        }
      }
    }
    return task();
  });

  // Giữ queue sống kể cả khi task lỗi (lỗi vẫn ném về caller của run). Xóa entry
  // khi thread gửi xong hết: bot thường trú gặp hàng nghìn thread, giữ lại mỗi
  // thread 1 promise đã settled là rò rỉ bộ nhớ chậm.
  let tail: Promise<unknown>;
  const release = (): void => {
    if (queues.get(threadKey) === tail) queues.delete(threadKey);
    if (workQueues.get(accountId)?.tail === tail) workQueues.delete(accountId);
  };
  tail = run.then(release, release);
  queues.set(threadKey, tail);
  if (work) work.tail = tail;

  return run;
}

/** Số thread đang có việc gửi - dùng cho test rò rỉ bộ nhớ */
export function pendingSendThreadCount(): number {
  return queues.size;
}

/**
 * Thread này đang có tin nào đang gửi/chờ gửi không.
 *
 * Dùng để KHÔNG chen một tin phụ vào giữa chuỗi tin của một câu trả lời đang
 * được cắt làm nhiều đoạn. `sendReplyInParts` xếp hàng TỪNG đoạn một (await
 * xong đoạn này mới xếp đoạn kế), nên giữa hai đoạn hàng đợi rỗng và bất kỳ
 * `enqueueSend` nào khác chèn vào được - người nhắn thấy câu trả lời bị cắt đôi
 * bởi một tin không liên quan.
 */
export function dangGuiTren(threadKey: string): boolean {
  return queues.has(threadKey);
}
