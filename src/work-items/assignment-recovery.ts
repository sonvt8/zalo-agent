import type { Command, Fields } from "./commands.js";
import { permittedPeople, suggestFields, type Interpreter } from "./interpret.js";

type Attempt = {
  accountId: string; command: string; quote?: string; now: Date;
  model?: Interpreter; allowed: () => boolean;
  fields: Fields; fallback: Command;
};

// Một lần diễn giải cho cả nội dung, đầu ra và thời hạn. Không nối tiếp bằng
// lượt phân loại khác. Backend luôn sở hữu người nhận, nguồn và quyền ghi.
export async function recoverAssignment(input: Attempt): Promise<Command> {
  const { accountId, command, quote, fields, fallback, now } = input;
  const people = fields.people ?? [];
  const allowed = () => input.allowed() && permittedPeople(accountId, people);
  if (!people.length || !allowed()) return fallback;
  const proposal = await suggestFields({ command, ...(quote && { quote }) }, input.model, allowed,
    { now, due: fields.due });
  if (!allowed()) return { type: "error", message: "Quyền nhận việc đã thay đổi. Hãy kiểm tra lại người nhận." };
  if (!proposal) return fallback;
  if (!proposal.title && !proposal.expected && !proposal.due) return fallback;
  // Với yêu cầu chưa rõ ý định, không thể dùng mỗi một ngày giờ để suy ra lệnh giao.
  if (fallback.type === "error" && !proposal.title) return fallback;
  const next = { ...fields };
  if (proposal.title && !(quote && fields.title === quote)) next.title = proposal.title;
  if (proposal.expected) next.expected = proposal.expected;
  if (proposal.due && !fields.due) next.due = proposal.due;
  return { type: "collect", fields: next,
    hint: !next.due && fallback.type === "collect" ? fallback.hint : undefined };
}
