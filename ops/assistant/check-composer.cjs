// Chạy riêng với Playwright có sẵn. Xem docs/assistant/ACCEPTANCE.md, mục A29.
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { chromium } = require("playwright");

const file = path.resolve(__dirname, "../../docs/assistant/SOAN-TIN.html");
const url = pathToFileURL(file).href;

async function check(browser) {
  const context = await browser.newContext({ offline: true, timezoneId: "America/New_York" });
  const errors = [];
  context.on("request", request => {
    if (request.url() !== url) errors.push(request.url());
  });
  await context.addInitScript(() => {
    window.copies = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text) {
          if (window.rejectCopy) throw new Error("Bị từ chối");
          window.copies.push(text);
        }
      }
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  const field = id => page.locator("#" + id);
  const click = id => field(id).click();
  const mode = name => page.locator('[data-mode="' + name + '"]').click();
  const message = () => field("message").textContent();
  const copies = () => page.evaluate(() => window.copies);
  const blocked = async () => assert(await field("copy").isDisabled());
  async function approve() {
    await click("approve");
    assert.equal(await field("status").textContent(), "Đã duyệt");
    assert(await field("copy").isEnabled());
  }
  async function copy() {
    const expected = (await copies()).concat(await message());
    await click("copy");
    assert.deepEqual(await copies(), expected);
  }

  // Tại Việt Nam đã là 00:15 ngày 01/01/2027, bất kể múi giờ trình duyệt.
  await page.clock.setFixedTime(new Date("2026-12-31T17:15:00Z"));
  await page.goto(url);
  await blocked();
  assert(await field("approve").isDisabled());
  await click("sample");
  assert.match(await message(), /16:00 ngày 02\/01\/2027/);
  await blocked();
  await approve();
  assert.deepEqual(await copies(), []);
  await copy();
  await field("names").fill("@An, Bình, Chi");
  assert.match(await message(), /An, Bình và Chi/);
  await blocked();

  for (const [id, bad] of [["names"," @,;"], ["title"," "], ["day",""], ["time",""], ["output"," "], ["code","ABC-1"]]) {
    const previous = await field(id).inputValue();
    await field(id).fill(bad);
    await click("approve");
    await blocked();
    assert(await field(id).evaluate(input => !input.validity.valid), id);
    await field(id).fill(previous);
  }
  await field("day").fill("2027-01-01");
  await field("time").fill("00:15");
  await click("approve");
  await blocked();
  await field("time").fill("00:16");
  await approve();
  await page.clock.setFixedTime(new Date("2026-12-31T17:16:00Z"));
  await click("copy");
  await blocked();
  assert.equal((await copies()).length, 1);

  await mode("remind");
  await click("sample");
  await approve();
  assert.match(await message(), /Nhắc hạn/);
  await copy();
  await field("day").fill("2026-12-30");
  await blocked();
  assert.match(await message(), /Đã đến hạn/);
  await approve();
  await copy();
  await mode("assign");
  assert.equal(await field("names").inputValue(), "@An, Bình, Chi");
  await mode("remind");
  await blocked();
  assert.equal(await field("day").inputValue(), "2026-12-30");

  await mode("report");
  assert(await field("deadline").isHidden());
  await click("sample");
  await field("code").fill("");
  await field("output").fill("test@example.org <img src='https://example.org/'>");
  assert(await field("warning").isVisible());
  assert.equal(await page.locator("img").count(), 0);
  assert.match(await message(), /<img/);
  await field("output").fill("Đủ 12 thùng");
  assert(await field("warning").isHidden());
  await approve();
  await copy();
  await page.evaluate(() => { window.rejectCopy = true; });
  await click("copy");
  assert.match(await field("feedback").textContent(), /Ctrl\+C/);
  assert.equal(await page.evaluate(() => getSelection().toString()), await message());
  await click("resetBtn");
  await click("back");
  assert.equal(await field("output").inputValue(), "Đủ 12 thùng");
  await click("resetBtn");
  await click("confirm");
  await blocked();
  assert.equal(await field("output").inputValue(), "");

  await mode("assign");
  await field("title").fill("A".repeat(450));
  await field("output").fill("X".repeat(600));
  for (const width of [1360, 1024, 921, 768, 540, 390, 375, 320]) {
    await page.setViewportSize({width, height: 800});
    assert(await page.evaluate(() => {
      const preview = document.querySelector(".preview");
      return document.documentElement.scrollWidth === innerWidth && preview.scrollWidth <= preview.clientWidth;
    }), "Tràn ngang ở " + width);
  }
  await page.reload();
  for (const name of ["assign", "report", "remind"]) {
    await mode(name);
    await blocked();
    assert.equal(await field("names").inputValue(), "");
    assert.equal(await field("title").inputValue(), "");
  }
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  assert.deepEqual(errors, []);
}

async function main() {
  const browser = await chromium.launch({channel: process.argv[2] || "chrome", headless: true});
  try {
    await check(browser);
    console.log("A29 OK", browser.version());
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
