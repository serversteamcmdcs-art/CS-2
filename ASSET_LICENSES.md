# FRONTIER · сведения о ресурсах

Файлы игровых моделей распространяются как GLB или glTF 2.0 с зависимостями рядом. Для перечисленных ниже игровых ресурсов авторы или поставщики указывают [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Сохранены исходные сведения о происхождении в каталоге `licenses`. Здесь перечислены фактически используемые наборы.

## Персонажи и руки

- `characters/swat.glb` — [SWAT, Quaternius](https://poly.pizza/m/Btfn3G5Xv4). [Файл автора на Poly Pizza](https://static.poly.pizza/713f6535-f4f3-4367-a4c6-ced126ae0936.glb). На странице указаны Public Domain и CC0 1.0. Включает скелет и анимации. Две командные расцветки и поза в меню создаются клиентом.
- `arms/hands.glb` — [FPS Arms (rigged only), para / MakeHuman](https://opengameart.org/content/fps-arms-rigged-only). Конверсия в GLB из [набора FPS Mode](https://github.com/michel-adelino/fps-mode-godot/tree/main/content/models/realism). В игре применяется собственная поза для каждого типа оружия. Сведения о конверсии приведены в `licenses/anatomical-arms.txt`.

## Оружие

- `weapons/ar_a4`, `ar_k47`, `sg_p12`, `smg_mp9`, `lmg_l56`, `grenade_frag`, `grenade_smoke` и сопутствующие текстуры — [3DModelsCC0, Free CC0 Guns & Explosives Pack](https://3dmodelscc0.itch.io/free-cc0-guns-explosives-pack). Варианты гранат используют два корпуса.
- `weapons/pistol_p9`, `sniper_s90` — Mateusz Sadek, Poly Haven, [Service Pistol](https://polyhaven.com/a/service_pistol) и [Bolt Action Rifle](https://polyhaven.com/a/bolt_action_rifle_7_62).
- Подготовленные [версии glTF](https://github.com/michel-adelino/fps-mode-godot/tree/main/content/models/weapons) и [манифест](https://github.com/michel-adelino/fps-mode-godot/blob/main/content/manifest/weapons.json) взяты из FPS Mode. Подмножество манифеста с объявлениями CC0, авторами и ориентирами хвата хранится в `licenses/weapon-sources.json`. Изображения уменьшены до 1024 px по длинной стороне. Названия и характеристики в игре вымышлены.
- `weapons/cookingKnife.glb` — [Kenney Food Kit](https://kenney.nl/assets/food-kit), [копия](https://github.com/ETdoFresh/kenney.nl/tree/master/foodKit_v1.2), CC0. См. `licenses/kenney-food.txt`.

## Окружение

[Poly Haven, лицензия ресурсов CC0](https://polyhaven.com/license). Подготовленные экземпляры и текстуры получены из [каталога моделей](https://github.com/michel-adelino/fps-mode-godot/tree/main/content/models/props), [библиотеки материалов](https://github.com/michel-adelino/fps-mode-godot/tree/main/content/materials) и [зеркала HDRI и текстур](https://github.com/wangjialiang678/three-military-tps/tree/main/public/assets). Персонажи из этих зеркал не использованы.

- [Wooden Crate](https://polyhaven.com/a/wooden_crate_01) и [Portable Generator](https://polyhaven.com/a/portable_generator) — James Ray Cock.
- [Barrel](https://polyhaven.com/a/Barrel_01) — Jorge Camacho. [Industrial Plastic Container](https://polyhaven.com/a/industrial_pastic_container) — Galo Benivegna.
- [Roller Shutter Door](https://polyhaven.com/a/rollershutter_door) — MP. [Wooden Ladder](https://polyhaven.com/a/wooden_ladder) — Miroslav Turura.
- [Security Light](https://polyhaven.com/a/security_light) — Maximilian Schuster. [Street Lamp](https://polyhaven.com/a/street_lamp_01) — Josh Dean.
- [Factory Brick](https://polyhaven.com/a/factory_brick), [Asphalt](https://polyhaven.com/a/asphalt_02), [Cobblestone Floor](https://polyhaven.com/a/cobblestone_floor_001) — Rob Tuytel. [Painted Plaster](https://polyhaven.com/a/painted_plaster_wall) — Amal Kumar. [White Sandstone Blocks](https://polyhaven.com/a/white_sandstone_blocks_02), [Concrete Block Wall](https://polyhaven.com/a/concrete_block_wall), [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) и [Kloofendal Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) — Poly Haven.
- Планировки, модульные фасады, разметка и три превью в `assets/maps` созданы для FRONTIER. Превью отрендерены из игровых сцен. Игра загружает геометрию в реальном времени.

## Звук и интерфейс

- [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds), [зеркало](https://github.com/ETdoFresh/kenney.nl/tree/master/kenney_impactsounds), CC0. Шаги, механика, удары и слои выстрелов. См. `licenses/kenney-impact.txt`. Шумовой слой выстрелов и взрывов синтезируется Web Audio.
- Oswald и Manrope из Fontsource под SIL Open Font License. Lucide React и Three.js распространяются со своими лицензиями. Тексты включены в `licenses`. Программные зависимости устанавливаются из npm по lock-файлу.

## Оптимизированные варианты 0.2.0

В `assets/lite` находятся производные от перечисленных выше моделей оружия, реквизита и текстур. Для них уменьшены изображения и число треугольников, убраны дополнительные карты материалов. При подготовке использованы glTF Transform, Meshoptimizer и Sharp. Небо в `assets/textures/sky.jpg` получено из указанной панорамы Kloofendal. Скрипты клиента создают затенение поверхности, окна, флажки и эффекты частиц во время работы игры.

В версии 0.2.2 из индексов некоторых двусторонних моделей оружия, генератора и светильника исключены повторяющиеся треугольники. Исходные авторы и лицензии ресурсов сохранены.

В версии 0.3.0 добавлены WAV-копии тех же семи звуков Kenney для браузеров без декодера OGG. Значки для главного экрана используют эмблему FRONTIER.
