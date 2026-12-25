export type Gun = {
  title: string;
  kind: string;
  file: string;
  price: number;
  slot: number;
  damage: number;
  mag: number;
  period: number;
  reload: number;
  spread: number;
  kick: number;
  pellets: number;
  pattern: number[];
};
function gun(
  title: string,
  kind: string,
  file: string,
  price: number,
  slot: number,
  damage: number,
  mag: number,
  period: number,
  reload: number,
  spread: number,
  kick: number,
  pellets = 1,
): Gun {
  return {
    title,
    kind,
    file,
    price,
    slot,
    damage,
    mag,
    period,
    reload,
    spread,
    kick,
    pellets,
    pattern: Array.from(
      { length: 16 },
      (_, i) => Math.sin(i * (0.45 + period)) * kick * 0.4,
    ),
  };
}
export const guns: Record<string, Gun> = {
  device: gun(
    "Устройство",
    "Цель",
    "portable_generator",
    0,
    5,
    0,
    1,
    1,
    0,
    0,
    0,
  ),
  rifle: gun(
    "AR-4",
    "Винтовка",
    "ar_a4",
    2700,
    1,
    32,
    30,
    0.1,
    2.2,
    0.0018,
    0.013,
  ),
  storm: gun(
    "Каскад",
    "Винтовка",
    "ar_k47",
    2900,
    1,
    38,
    28,
    0.125,
    2.45,
    0.002,
    0.018,
  ),
  smg: gun("Вихрь", "ПП", "smg_mp9", 1350, 1, 22, 32, 0.072, 1.9, 0.005, 0.009),
  sniper: gun(
    "Зенит",
    "Снайперская",
    "sniper_s90",
    4600,
    1,
    112,
    5,
    1.35,
    3.2,
    0.0005,
    0.04,
  ),
  shot: gun(
    "Створ",
    "Дробовик",
    "sg_p12",
    1600,
    1,
    15,
    7,
    0.85,
    2.6,
    0.067,
    0.036,
    9,
  ),
  heavy: gun(
    "Рубеж",
    "Пулемёт",
    "lmg_l56",
    4200,
    1,
    30,
    75,
    0.09,
    4,
    0.006,
    0.02,
  ),
  pistol: gun(
    "P-9",
    "Пистолет",
    "pistol_p9",
    300,
    2,
    27,
    15,
    0.19,
    1.4,
    0.003,
    0.012,
  ),
  knife: gun(
    "Клинок",
    "Ближний бой",
    "cookingKnife",
    0,
    3,
    60,
    1,
    0.48,
    0,
    0,
    0,
  ),
  ...Object.fromEntries(
    ["frag", "smoke", "flash", "fire", "decoy"].map((k, i) => [
      k,
      gun(
        ["Осколочная", "Дымовая", "Световая", "Зажигательная", "Ложная"][i],
        "Граната",
        i % 2 ? "grenade_smoke" : "grenade_frag",
        [300, 300, 200, 500, 100][i],
        4,
        0,
        1,
        1,
        0,
        0,
        0,
      ),
    ]),
  ),
};
export const prices: Record<string, number> = {
  ...Object.fromEntries(
    Object.entries(guns)
      .filter(([id]) => id !== "device")
      .map(([id, w]) => [id, w.price]),
  ),
  armor: 650,
  helmet: 350,
};
export const skins: Record<string, string> = {
  Графит: "#ffffff",
  Кобальт: "#72b4ff",
  Янтарь: "#ff8833",
  Неон: "#86ffb5",
};
