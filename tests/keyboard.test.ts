import { test } from "node:test";
import assert from "node:assert/strict";
import { KeyboardCapture } from "../apps/client/keyboard";
test("Повторные события не запрашивают захват повторно", async () => {
  const history: string[] = [];
  const cap = new KeyboardCapture(
    {
      lock: async () => {
        history.push("on");
      },
      unlock: () => history.push("off"),
    },
    () => assert.fail(),
  );
  for (const on of [true, true, true, false, false, true, false])
    await cap.sync(on);
  assert.deepEqual(history, ["on", "off", "on", "off"]);
});
test("Поздний ответ после выхода из матча освобождает клавиши", async () => {
  let resolve!: () => void;
  let locked = false;
  const cap = new KeyboardCapture(
    {
      lock: () =>
        new Promise<void>((done) => {
          resolve = () => {
            locked = true;
            done();
          };
        }),
      unlock: () => {
        locked = false;
      },
    },
    () => assert.fail(),
  );
  const request = cap.sync(true);
  await cap.sync(false);
  resolve();
  await request;
  assert.equal(locked, false);
});
test("Отказ браузера обрабатывается один раз за попытку", async () => {
  let warnings = 0;
  const cap = new KeyboardCapture(
    {
      lock: async () => {
        throw Error("denied");
      },
      unlock: () => {},
    },
    () => warnings++,
  );
  await cap.sync(true);
  await cap.sync(true);
  await cap.sync(false);
  assert.equal(warnings, 1);
  const noAPI = new KeyboardCapture(undefined, () => assert.fail());
  await noAPI.sync(true);
  await noAPI.sync(false);
});
