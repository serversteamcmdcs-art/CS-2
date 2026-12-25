import { chromium, webkit, firefox } from "playwright-core";
import assert from "node:assert/strict";
import { unpack } from "msgpackr";
const name = process.argv[2] || "cr";
assert(["cr", "ff", "wk"].includes(name));
const browser = await (name === "cr"
  ? chromium.launch({
      executablePath: process.env.CHROME_PATH,
      channel: process.env.CHROME_PATH ? undefined : "chrome",
    })
  : name === "wk"
    ? webkit.launch({ executablePath: webkit.executablePath() })
    : firefox.launch());
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: name !== "ff",
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(50000);
  const errors = [],
    paths = [],
    inputs = [];
  let start = false;
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("error", e.message);
  });
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.type(), m.text().slice(0, 200));
  });
  page.on("websocket", (s) =>
    s.on("framesent", ({ payload: b }) => {
      try {
        const m = unpack(b);
        if (m.t === "input") inputs.push(m);
      } catch {}
    }),
  );
  page.on("request", (req) => {
    if (/\.(glb|gltf|bin|hdr|jpg)(\?|$)/i.test(req.url()))
      paths.push([start, req.url()]);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  const image = async (n) => {
    await page.waitForTimeout(380);
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path: "mob-" + name + "-" + n + ".jpg",
        quality: 90,
      });
  };
  if (name === "ff")
    await page.addInitScript(
      () => (localStorage.settings = JSON.stringify({ captureKeys: false })),
    );
  const retry = process.env.TEST_RETRY === "1";
  if (retry)
    await page.route("**/characters/swat.glb", (route) => route.abort(), {
      times: 1,
    });
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 3000) + "/");
  const launch = page.locator(".launch");
  if (retry) {
    await page.getByText("Повторить загрузку").waitFor();
    assert(await launch.isDisabled());
    await page.getByText("Повторить загрузку").tap();
  }
  await page.waitForFunction(() => !!document.querySelector(".launch:enabled"));
  console.log(
    "ready",
    paths.length,
    await page.locator(".match-hint").innerText(),
  );
  const soft = await page
    .locator("html")
    .evaluate((el) => el.classList.contains("basic"));
  if (!soft)
    assert(
      paths.some((x) => x[1].endsWith("swat.glb")) &&
        paths.some((x) => x[1].endsWith("hands.glb")),
    );
  await image("menu");
  await page.setViewportSize({ width: 844, height: 390 });
  await image("land");
  await page.locator(".modes button").last().tap();
  await page.getByLabel("Число ботов").selectOption("0");
  start = true;
  await launch.tap();
  await page.locator(".stick").waitFor();
  await page.waitForTimeout(900);
  await image("fight");
  const point = async (selector) => {
    let b = await page.locator(selector).boundingBox();
    return {
      x: Math.round(b.x + b.width / 2),
      y: Math.round(b.y + b.height / 2),
    };
  };
  if (name === "cr") {
    const c = await page.context().newCDPSession(page);
    const a = await point(".stick"),
      b = await point(".fire-pad");
    const touch = (type, pts) =>
      c.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: pts.map((v, id) => ({ ...v, id })),
      });
    await touch("touchStart", [a]);
    await touch("touchStart", [a, b]);
    await touch("touchMove", [
      { ...a, y: a.y - 40 },
      { ...b, x: b.x + 32 },
    ]);
    await page.waitForTimeout(600);
    await touch("touchEnd", []);
  } else {
    const tap = async (sel, type, x = 0, y = 0, id = 1) =>
      page
        .locator(sel)
        .dispatchEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerType: "touch",
          pointerId: id,
          button: 0,
          clientX: x,
          clientY: y,
        });
    const a = await point(".stick");
    await tap(".stick", "pointerdown", a.x, a.y - 40);
    await tap(".fire-pad", "pointerdown", 400, 200, 2);
    await tap(".fire-pad", "pointermove", 433, 201, 2);
    await page.waitForTimeout(400);
    await tap(".stick", "pointerup");
    await tap(".fire-pad", "pointerup", 0, 0, 2);
  }
  await page.waitForTimeout(350);
  console.log(
    "input",
    inputs.length,
    inputs.some((x) => x.fire && x.f > 0.5),
    inputs.at(-1),
  );
  {
    assert(inputs.some((x) => x.fire && x.f > 0.5));
    assert(!inputs.at(-1).fire && inputs.at(-1).f === 0);
  }
  await page.locator(".zoom-pad").tap();
  await page.locator(".duck-pad").tap();
  await page.locator('[aria-label="Закупка"]').tap();
  await image("buy");
  await page.locator(".shop button").filter({ hasText: "Броня" }).tap();
  await page.getByText("Закрыть", { exact: true }).tap();
  await page.locator('[aria-label="Чат"]').tap();
  await page.locator(".message input").fill("С телефона");
  await page.locator('[aria-label="Отправить"]').tap();
  await page
    .locator(".chat")
    .getByText("С телефона", { exact: false })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await image("portrait");
  await page.locator('[aria-label="Меню матча"]').tap();
  await page.getByText("Покинуть матч").tap();
  await launch.waitFor();
  console.log(
    "late",
    paths.filter((x) => x[0]),
    "errors",
    errors,
  );
  assert.deepEqual(
    paths.filter((x) => x[0]),
    [],
  );
  assert.equal(errors.length, 0);
  console.log("PASS", name);
} finally {
  await browser.close();
}
