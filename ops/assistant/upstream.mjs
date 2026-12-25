// Mặc định chỉ tải refs và liệt kê phần chưa tích hợp. Không có lệnh push hoặc deploy.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
const author = "https://github.com/vuhai0912/zalo-agent.git";
const mode = process.argv[2] ?? "--check";

function git(...args) {
  return execFileSync("git", args, {
    cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
}

function requireState(condition, message) {
  if (!condition) throw new Error(message);
}

function run() {
  requireState(process.argv.length <= 3 && ["--init", "--check", "--prepare"].includes(mode),
    "Dùng node ops/assistant/upstream.mjs [--init|--check|--prepare]");
  const remotes = git("remote").split("\n");
  requireState(remotes.includes("origin"), "Thiếu origin của fork.");
  const origin = git("remote", "get-url", "--push", "--all", "origin");
  requireState(/^(https:\/\/github\.com\/|git@github\.com:)sonvt8\/zalo-agent(\.git)?$/i.test(origin),
    "Kiểm tra lại đích push của origin. Mong đợi sonvt8/zalo-agent.");
  if (mode === "--init" && !remotes.includes("upstream")) git("remote", "add", "upstream", author);
  requireState(git("remote", "get-url", "upstream") === author, "Địa chỉ upstream khác dự kiến. Kiểm tra trước khi tiếp tục.");
  if (mode === "--init") {
    git("config", "--local", "--replace-all", "remote.upstream.pushurl", "DISABLED");
    git("config", "--local", "remote.pushDefault", "origin");
    git("config", "--local", "push.default", "simple");
    git("config", "--local", "pull.ff", "only");
  }
  if (mode === "--prepare") {
    requireState(git("branch", "--show-current") === "develop", "Hãy chuyển sang develop trước khi tích hợp.");
    requireState(!git("status", "--porcelain"), "Còn thay đổi chưa commit. Hãy hoàn tất công việc hiện tại trước.");
    requireState(git("remote", "get-url", "--push", "--all", "upstream") === "DISABLED",
      "Chạy --init để chặn push nhầm về tác giả.");
    git("fetch", "--no-tags", "origin", "develop:refs/remotes/origin/develop");
    requireState(git("rev-parse", "HEAD") === git("rev-parse", "origin/develop"),
      "develop và origin/develop khác nhau. Đối chiếu git status -sb trước khi tích hợp.");
  }
  git("fetch", "--no-tags", "upstream", "main:refs/remotes/upstream/main");
  const tip = git("rev-parse", "upstream/main");
  const base = git("merge-base", "HEAD", tip);
  const range = "HEAD.." + tip;
  const count = Number(git("rev-list", "--count", range));
  console.log("HEAD", git("rev-parse", "--short", "HEAD"), "| upstream/main", tip, "| commit chưa tích hợp", count);
  if (!count) return;
  console.log(git("log", "-15", "--oneline", range));
  console.log(git("diff", "--shortstat", base, tip));
  if (mode !== "--prepare") return;
  const branch = "sync/upstream-" + tip.slice(0, 10);
  git("switch", "-c", branch);
  console.log("Đang ở", branch, "— rà soát bằng git status và git diff --cached. Có thể hủy bằng git merge --abort khi đang merge.");
  git("merge", "--no-ff", "--no-commit", tip);
  console.log("Chưa commit. Kiểm tra xung đột, thay đổi và kiểm thử theo docs/assistant/UPSTREAM.md.");
}

try {
  run();
} catch (error) {
  // Tránh in đối số hoặc stdout của lệnh Git có thể chứa URL xác thực.
  console.error(error.status == null ? error.message : "Git dừng với mã " + error.status + ". Xem thông báo Git và git status.");
  process.exitCode = 1;
}
