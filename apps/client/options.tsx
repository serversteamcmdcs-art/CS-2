import React, { useState } from "react";
import { api, get, set, toast, use, defaults, type Settings } from "./state";
import { tiers, preset } from "./quality";
import { save, touchMode } from "./platform";
import { Maximize } from "lucide-react";
const sliders: Partial<
  Record<keyof Settings, [string, number, number, number]>
> = {
  motion: ["Движение камеры", 0, 1, 0.1],
  target: ["Цель адаптации, FPS", 30, 144, 1],
  scale: ["Масштаб рендера", 0.5, 1.25, 0.05],
  far: ["Дальность", 45, 160, 5],
  fps: ["Лимит FPS", 30, 240, 5],
  touchSens: ["Чувствительность касания", 0.3, 2.5, 0.1],
  sens: ["Чувствительность", 0.1, 4, 0.1],
  fov: ["Угол обзора", 60, 105, 1],
  size: ["Размер прицела", 2, 14, 1],
  offset: ["Смещение оружия", -0.1, 0.1, 0.01],
  volume: ["Общая громкость", 0, 1, 0.05],
  effects: ["Эффекты", 0, 1, 0.05],
  steps: ["Шаги", 0, 1, 0.05],
  voice: ["Голос команды", 0, 1, 0.05],
};
const keys: Partial<Record<keyof Settings, string>> = {
  forward: "Вперёд",
  back: "Назад",
  left: "Влево",
  right: "Вправо",
  reload: "Перезарядка",
  buy: "Магазин",
  jump: "Прыжок",
  crouch: "Приседание",
  walk: "Шаг",
  use: "Действие",
  quick: "Смена оружия",
  inspect: "Осмотр",
  drop: "Выбросить",
  mic: "Микрофон",
};
export function Options() {
  const mode = use((v) => v.inputMode),
    soft = use((v) => v.software),
    touch = use((v) => v.touch);
  const renderInfo = use((v) => v.renderInfo);
  const cfg = use((v) => v.cfg),
    [binds, tab] = useState(false),
    [wait, key] = useState("");
  function update(patch: Partial<Settings>) {
    const manual = Object.keys(patch).some((k) =>
      ["fps", "far", "scale", "post", "target", "aa", "shadows"].includes(k),
    );
    const cfg = {
      ...get().cfg,
      ...(manual ? { autoQuality: false } : {}),
      ...patch,
    };
    save("settings", JSON.stringify(cfg));
    set({ cfg });
  }
  return (
    <>
      <h2>Настройки</h2>
      <div className="row">
        <button onClick={() => tab(false)} className={!binds ? "on" : ""}>
          Игра
        </button>
        <button onClick={() => tab(true)} className={binds ? "on" : ""}>
          Управление
        </button>
        <button
          disabled={!document.fullscreenEnabled}
          title="Полный экран"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : document.documentElement.requestFullscreen()
          }
        >
          <Maximize />
        </button>
      </div>
      <label>
        Устройство
        <select
          aria-label="Устройство"
          value={mode}
          onChange={(e) => {
            const inputMode = e.target.value;
            save("frontier.input", inputMode);
            set({ inputMode, touch: touchMode(inputMode) });
          }}
        >
          <option value="auto">Авто · {touch ? "Сенсор" : "Мышь"}</option>
          <option value="touch">Сенсор</option>
          <option value="mouse">Мышь</option>
        </select>
      </label>
      {soft && (
        <p>Упрощённая графика Canvas. WebGL 2 недоступен или отключён.</p>
      )}
      {binds ? (
        <>
          {touch ? (
            <p>
              Левый джойстик отвечает за движение. Проведите справа, чтобы
              осмотреться. Удерживайте огонь и двигайте палец для стрельбы с
              наведением. Прицел и приседание переключаются касанием.
              Удерживайте ладонь для взаимодействия.
            </p>
          ) : (
            <>
              <label>
                Полный экран и захват клавиш в матче
                <input
                  type="checkbox"
                  checked={cfg.captureKeys}
                  onChange={(e) => update({ captureKeys: e.target.checked })}
                />
              </label>
              <p>
                Esc возвращает управление браузеру. Если браузер не даёт
                захватить Ctrl+W, переназначьте приседание на C.
              </p>
              {Object.entries(keys).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <button
                    onClick={() => key(k)}
                    onKeyDown={(e) => {
                      if (wait === k) {
                        e.stopPropagation();
                        e.preventDefault();
                        update({ [k]: e.code });
                        key("");
                      }
                    }}
                  >
                    {wait === k
                      ? "Нажмите клавишу"
                      : String(cfg[k as keyof Settings])}
                  </button>
                </label>
              ))}
              <p>
                ЛКМ — огонь · ПКМ — прицел · 1–5 — слоты · Tab — счёт · Enter —
                чат · Esc — меню
              </p>
            </>
          )}
        </>
      ) : (
        <>
          <label>
            Графика
            <select
              disabled={soft}
              value={cfg.autoQuality ? -1 : cfg.quality}
              onChange={(e) => {
                const n = +e.target.value;
                update(
                  n === -1
                    ? { autoQuality: true, adaptive: true }
                    : { autoQuality: false, ...preset(n) },
                );
              }}
            >
              <option value="-1">
                Авто · {tiers[cfg.quality].name.split(" · ")[0]}
              </option>
              {tiers.map(({ name: a }, i) => (
                <option key={i} value={i}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          {renderInfo && <p>{renderInfo}</p>}
          <label>
            Автоподбор разрешения
            <input
              type="checkbox"
              checked={cfg.adaptive}
              onChange={(e) => update({ adaptive: e.target.checked })}
            />
          </label>
          <label>
            {cfg.quality < 2
              ? "Тени зданий · статические"
              : "Динамические тени"}
            <input
              disabled={cfg.quality < 2}
              type="checkbox"
              checked={cfg.quality < 2 || cfg.shadows}
              onChange={(e) => update({ shadows: e.target.checked })}
            />
          </label>
          <label>
            Сглаживание краёв
            <input
              type="checkbox"
              checked={cfg.aa}
              onChange={(e) => update({ aa: e.target.checked })}
            />
          </label>
          <label>
            Мягкий свет и цветокоррекция
            <input
              type="checkbox"
              checked={cfg.post}
              onChange={(e) => update({ post: e.target.checked })}
            />
          </label>
          <label>
            Цвет прицела
            <input
              type="color"
              value={cfg.color}
              onChange={(e) => update({ color: e.target.value })}
            />
          </label>
          {Object.entries(sliders).map(([k, [label, min, max, step]]) => (
            <label key={k}>
              {label}
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={Number(cfg[k as keyof Settings])}
                onChange={(e) => update({ [k]: +e.target.value })}
              />
              <b>{String(cfg[k as keyof Settings])}</b>
            </label>
          ))}
        </>
      )}
      <div className="row">
        <button onClick={() => update(defaults)}>Сбросить</button>
        <button
          className="primary"
          onClick={async () => {
            if (get().me.id > 0) await api("settings", cfg);
            toast("Настройки сохранены");
          }}
        >
          Сохранить
        </button>
      </div>
    </>
  );
}
