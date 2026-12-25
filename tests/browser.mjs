import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const errors = [],
  browsers = [];
async function open() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : "chrome",
  });
  browsers.push(browser);
  const p = await browser.newPage({ viewport: { width: 950, height: 600 } });
  p.setDefaultTimeout(75000);
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.addInitScript(
    () => (localStorage.settings = JSON.stringify({ scale: 0.55, fps: 30 })),
  );
  await p.goto("http://127.0.0.1:" + (process.env.PORT || 3000) + "/");
  await p.locator(".modes button").last().click();
  await p.getByLabel("Число ботов").selectOption("0");
  return p;
}
try {
  const a = await open();
  await a.locator(".launch").click();
  const code = (await a.locator(".meta").innerText()).slice(0, 8);
  console.log("Room created", code);
  const b = await open();
  await b.getByPlaceholder("Код для входа").fill(code);
  await b.locator(".launch").click();
  assert((await b.locator(".meta").innerText()).includes(code));
  await b.keyboard.down("Tab");
  await b.locator("tbody tr").nth(1).waitFor();
  const players = await b.locator("tbody tr").allInnerTexts();
  console.log("Both clients joined", players);
  assert.equal(players.length, 2);
  await b.keyboard.up("Tab");
  await a.keyboard.press("Enter");
  await a.locator(".message input").fill("Контроль связи");
  await a.locator(".message input").press("Enter");
  await b
    .locator(".chat")
    .getByText("Контроль связи", { exact: false })
    .waitFor();
  console.log("PASS two independent browsers + private lobby + chat", errors);
  assert.equal(errors.length, 0);
} finally {
  for (const b of browsers) await b.close();
}
