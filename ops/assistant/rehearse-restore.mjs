// Diễn tập A12 với hai volume tạm. Không nhận đường dẫn, volume thật hay thông tin đăng nhập.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const [previous, candidate = "zalo-assistant-dev:local"] = process.argv.slice(2);
if (![previous, candidate].every(i => i && /^[a-zA-Z0-9][a-zA-Z0-9./:@_-]*$/.test(i))) {
  throw new Error("Dùng node ops/assistant/rehearse-restore.mjs <image-cũ> [image-mới]");
}
const run = (args, input) => execFileSync("docker", args, {
  encoding: "utf8", input, stdio: ["pipe", "pipe", "inherit"],
}).trim();
const images = [previous, candidate].map(i => run(["image", "inspect", i, "--format", "{{.Id}}"]));
const volumes = [];
const tag = "assistant-check-" + randomUUID();
function makeVolume(suffix) {
  const name = tag + "-" + suffix;
  run(["volume", "create", "--label", "assistant.rehearsal=" + tag, name]);
  volumes.push(name);
  return name;
}

const db = `
import assert from "node:assert/strict";
import { db, closeDatabase } from "./dist/src/conversation/database.js";
import { createAccount, getAccount, updateAccount } from "./dist/src/config/account-store.js";
const count = table => db.prepare("SELECT count(*) n FROM " + table).get().n;
const verify = () => {
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(getAccount("test").enabled, false);
  assert.deepEqual(getAccount("test").workGroupIds, ["101"]);
};
`;
function check(image, target, script, snapshot) {
  const mounts = ["--mount", "type=volume,src=" + target + ",dst=/data"];
  if (snapshot) mounts.push("--mount", "type=volume,src=" + snapshot + ",dst=/snapshot,readonly");
  run(["run", "--rm", "--network", "none", "--read-only", "--tmpfs", "/tmp",
    "-i", "-e", "CREDENTIALS_ENCRYPTION_KEY=" + "0".repeat(64), "-e", "LOG_FILE_ENABLED=false",
    ...mounts, image, "node", "--input-type=module", "-"], script);
}

const verifyWork = `
verify();
assert.equal(count("work_items"), 1);
assert.equal(count("work_assignees"), 2);
assert.equal(count("work_events"), 1);
assert.equal(count("work_commands"), 1);
assert.equal(count("work_deliveries"), 6);
assert.equal(db.prepare("SELECT count(*) n FROM work_deliveries WHERE status='unknown'").get().n, 1);
closeDatabase();`;
const started = Date.now();
try {
  const source = makeVolume("source");
  const restored = makeVolume("restored");
  check(images[0], source, db + `
    createAccount({ id:"test",label:"Sample" });
    updateAccount("test",{enabled:false,workGroupIds:["101"]});
    verify();
    closeDatabase();`);
  check(images[1], source, db + `
    verify();
    const { execute } = await import("./dist/src/work-items/store.js");
    const req = {accountId:"test",groupId:"101",actor:"20",messageId:"test"};
    const command = {type:"assign",title:"Sample",expected:"PDF",due:"2031-12-31T10:00:00.000Z",
      people:[{uid:"21",name:"A"},{uid:"22",name:"B"}]};
    const now = new Date("2031-12-28T10:00:00Z");
    assert.match(execute(req,command,now), /#CV-001/);
    assert.equal(execute(req,command,now),null);
    db.exec("UPDATE work_deliveries SET status='unknown' WHERE id=(SELECT min(id) FROM work_deliveries)");
  ` + verifyWork);
  const startCopy = Date.now();
  check(images[1], restored, `
    import { readdirSync, cpSync } from "node:fs";
    for (const f of readdirSync("/snapshot")) cpSync("/snapshot/" + f, "/data/" + f, {recursive:true});
  `, source);
  check(images[1], restored, db + verifyWork);
  const restoreMs = Date.now() - startCopy;
  check(images[0], restored, db + verifyWork);
  check(images[1], restored, db + verifyWork);
  console.log(JSON.stringify({ result: "A12 OK", images, restoreMs, totalMs: Date.now() - started }));
} finally {
  for (const volume of volumes) {
    const label = run(["volume", "inspect", volume, "--format", '{{index .Labels "assistant.rehearsal"}}']);
    if (label === tag) run(["volume", "rm", volume]);
  }
}
