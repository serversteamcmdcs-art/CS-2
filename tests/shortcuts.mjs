import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(40000);
  await page.addInitScript((fallback) => {
    if (fallback)
      Object.defineProperty(navigator, "keyboard", { value: undefined });
    window.locks = [];
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.testSocket = this;
      }
    };
    const keyboard = navigator.keyboard;
    if (keyboard?.lock) {
      const request = keyboard.lock.bind(keyboard),
        release = keyboard.unlock.bind(keyboard);
      keyboard.lock = async (...keys) => {
        try {
          await request(...keys);
          window.locks.push("lock");
        } catch (e) {
          window.locks.push(e.name);
          throw e;
        }
      };
      keyboard.unlock = () => {
        window.locks.push("unlock");
        release();
      };
    }
  }, process.env.NO_KEYBOARD_API === "1");
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 3000) + "/");
  const events = async () =>
    page.evaluate(() => {
      const target = document.activeElement || document.body;
      return [
        "KeyW",
        "KeyT",
        "KeyR",
        "KeyS",
        "KeyP",
        "KeyL",
        "F5",
        "ArrowLeft",
        "KeyW",
      ].map((code, i) => {
        const init = {
          code,
          bubbles: true,
          cancelable: true,
          ctrlKey: i < 6 || i === 8,
          altKey: i === 7,
          repeat: i === 8,
        };
        const key = new KeyboardEvent("keydown", init);
        target.dispatchEvent(key);
        target.dispatchEvent(new KeyboardEvent("keyup", init));
        return key.defaultPrevented;
      });
    });
  const info = async () =>
    page.evaluate(() => ({
      full: !!document.fullscreenElement,
      pointer: !!document.pointerLockElement,
      focused: document.hasFocus(),
      locks: window.locks,
      api: !!navigator.keyboard?.lock,
    }));
  const check = async (active) =>
    assert.deepEqual(await events(), new Array(9).fill(active));
  await page.locator(".modes button").last().click();
  await page.getByLabel("Число ботов").selectOption("0");
  await check(false);
  await page.locator(".launch").click();
  await page.locator(".meta").waitFor();
  await page.waitForTimeout(650);
  const first = await info();
  console.log("match", first);
  if (first.api) assert(first.full && first.locks.includes("lock"));
  else assert.equal(first.full, false);
  await check(true);
  await page.keyboard.down("Tab");
  await page.locator("tbody tr").first().waitFor();
  await page.keyboard.up("Tab");
  await page.keyboard.press("Enter");
  await page.locator(".message input").waitFor();
  await check(false);
  await page.locator(".message input").fill("Тест");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await check(true);
  await page.keyboard.press("b");
  await page.getByText("Закупка", { exact: true }).waitFor();
  await check(false);
  await page.keyboard.press("b");
  await page.waitForFunction(() => !!document.pointerLockElement);
  await check(true);
  await page.keyboard.press("Escape");
  await page.getByText("Покинуть матч").waitFor();
  await check(false);
  console.log("pause", await info());
  await page.getByText("Вернуться в игру").click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await check(true);
  await page.evaluate(() => window.testSocket.close());
  await page.waitForFunction(
    () => !document.pointerLockElement && !document.fullscreenElement,
  );
  await page.getByText("Вернуться в игру").waitFor();
  await check(false);
  await page.getByText("Вернуться в игру").click();
  await page.waitForFunction(() => !!document.pointerLockElement);
  await check(true);
  console.log("reconnected", await info());
  await page.keyboard.press("Escape");
  await page.getByText("Покинуть матч").click();
  await page.locator(".launch").waitFor();
  await check(false);
  const end = await info();
  console.log("lobby", end);
  assert(!end.pointer && !end.full);
  assert.deepEqual(errors, []);
  console.log("PASS shortcuts, Tab, chat, shop, resume, reconnect and leave");
} finally {
  await browser.close();
}
