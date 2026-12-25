import React, { useEffect, useState } from "react";
import {
  Crosshair,
  Users,
  Settings,
  Shield,
  ChevronRight,
  ChevronLeft,
  LockKeyhole,
  Target,
  Swords,
  Trophy,
  LogIn,
  Mouse,
  MapPin,
  Play,
  Plus,
  UserRound,
  X,
  Check,
  Radio,
  ChevronsRight,
  Boxes,
} from "lucide-react";
import { api, get, set, use, toast, login, send } from "./state";
import { Options } from "./options";
import { Admin } from "../admin";
import { guns, skins } from "../../packages/game-config/weapons";
import { arenas } from "../../packages/game-config/maps";
import { startMatch, preview } from "./game";
import { preload } from "./preload";
import { audio } from "./audio";
const modes = ["dm", "rank", "practice", "private"];
const descriptions = [
  "Две команды, свободная закупка и возрождение. Побеждает команда с наибольшим числом устранений за 5 минут.",
  "Две команды по пять бойцов. Установите устройство на точке A или B либо защитите обе площадки.",
  "Отработайте прицеливание и контроль отдачи с бесконечным боезапасом.",
  "Создайте свою комнату или введите код друга. Код новой комнаты появится во время матча.",
];
const labels = ["Командный бой", "Соревнование", "Тренировка", "Своя комната"];
const icons = [Swords, Shield, Target, LockKeyhole];
const nav = ["Играть", "Арсенал", "Рейтинг", "Друзья"];
const badges = ["◈", "✦", "▰", "✚"];
export function Friends({ invite = false }) {
  const me = use((v) => v.me),
    [name, edit] = useState("");
  async function change(name: string, remove = false) {
    try {
      set({ me: await api("friend", { name, remove }) });
      edit("");
    } catch (e: any) {
      toast(e.message);
    }
  }
  if (me.id < 0)
    return (
      <p>
        Войдите в аккаунт, чтобы добавить друзей. Гости могут присоединиться по
        коду комнаты.
      </p>
    );
  return (
    <>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          change(name);
        }}
      >
        <input
          placeholder="Ник друга"
          required
          value={name}
          onChange={(e) => edit(e.target.value)}
        />
        <button>
          <Plus />
        </button>
      </form>
      {me.friends.map((u: any) => (
        <label key={u.id}>
          <span>
            {u.name} · {me.online?.includes(u.id) ? "в сети" : "офлайн"}
          </span>
          {invite && (
            <button
              onClick={() => {
                send({ t: "invite", id: u.id });
                toast("Код отправлен игроку, если он в сети");
              }}
            >
              Пригласить
            </button>
          )}
          <button title="Убрать" onClick={() => change(u.name, true)}>
            <X />
          </button>
        </label>
      ))}
    </>
  );
}
function Account() {
  const me = use((v) => v.me),
    [name, N] = useState(""),
    [pass, P] = useState(""),
    [reg, R] = useState(false);
  const [stats, S] = useState(false);
  return (
    <>
      <h2>{me.name}</h2>
      <div className="row">
        <button onClick={() => S(false)} className={!stats ? "on" : ""}>
          Профиль
        </button>
        <button onClick={() => S(true)} className={stats ? "on" : ""}>
          Статистика
        </button>
      </div>
      {stats ? (
        <>
          <h3>
            Уровень {1 + Math.floor(me.k / 30)} · {me.rating} очков
          </h3>
          <p>
            {me.k} устранений · {me.d} смертей · K/D{" "}
            {(me.k / Math.max(1, me.d)).toFixed(2)} · {me.wins} побед
          </p>
          <p>{me.medals.join(" · ")}</p>
          <h3>История матчей</h3>
          {!me.history.length && (
            <p>Здесь появятся завершённые матчи аккаунта.</p>
          )}
          {me.history.map((v: any) => (
            <label key={v.id}>
              {arenas[v.arena].name} · {v.mode} <b>{v.score}</b> {v.k} / {v.d}
            </label>
          ))}
        </>
      ) : me.id < 0 ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await login(reg ? "register" : "login", name, pass);
              toast("Вы вошли в игру");
            } catch (e: any) {
              toast(e.message);
            }
          }}
        >
          <p>Для сохранения прогресса нужен аккаунт.</p>
          <input
            value={name}
            required
            minLength={3}
            maxLength={18}
            onChange={(e) => N(e.target.value)}
            placeholder="Ник · от 3 символов"
          />
          <input
            value={pass}
            type="password"
            autoComplete={reg ? "new-password" : "current-password"}
            required
            minLength={8}
            onChange={(e) => P(e.target.value)}
            placeholder="Пароль · от 8 символов"
          />
          <div className="row">
            <button className="primary">
              {reg ? "Создать аккаунт" : "Войти"}
            </button>
            <button type="button" onClick={() => R(!reg)}>
              {reg ? "Уже есть аккаунт" : "Регистрация"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3>Аватар</h3>
          <div className="row">
            {badges.map((b, j) => (
              <button
                key={b}
                className={+me.avatar === j + 1 ? "on" : ""}
                onClick={async () =>
                  set({ me: await api("avatar", { avatar: "0" + (j + 1) }) })
                }
              >
                {b}
              </button>
            ))}
          </div>
          <button onClick={() => login()}>Выйти из аккаунта</button>
        </>
      )}
    </>
  );
}
function Armory() {
  const ready = use((v) => v.loadProgress === 100);
  const me = use((v) => v.me),
    [id, I] = useState("rifle"),
    [skin, C] = useState(me.skin);
  useEffect(() => {
    if (!ready) return;
    preview(id, skin);
    return () => preview();
  }, [id, skin, ready]);
  return (
    <>
      <h2>Арсенал</h2>
      <select value={id} onChange={(e) => I(e.target.value)}>
        {Object.entries(guns)
          .filter(([k, v]) => v.slot < 3)
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v.kind} · {v.title}
            </option>
          ))}
      </select>
      <h3>Покрытие оружия</h3>
      {Object.keys(skins).map((k, j) => (
        <button
          key={k}
          className={"skin " + (k === skin ? "on" : "")}
          onClick={() => C(k)}
        >
          <i style={{ background: skins[k] }} />
          {k}
          <small>{["Базовое", "Обычное", "Редкое", "Эпическое"][j]}</small>
          {k === me.skin && <Check />}
        </button>
      ))}
      <p>
        {me.skins.includes(skin)
          ? "Покрытие применяется ко всему огнестрельному оружию."
          : skin === "Янтарь"
            ? "Завершите бой с одним устранением."
            : skin === "Неон"
              ? "Выиграйте один матч."
              : "Зарегистрируйтесь, чтобы открыть это покрытие."}
      </p>
      <button
        className="primary"
        disabled={!me.skins.includes(skin) || skin === me.skin}
        onClick={async () => set({ me: await api("skin", { skin }) })}
      >
        {skin === me.skin ? "Экипировано" : "Применить"}
      </button>
    </>
  );
}
export function Lobby() {
  const {
      me,
      connected,
      loading,
      invite,
      touch,
      loadProgress,
      assetError,
      software,
    } = use(),
    [page, go] = useState(0),
    [mode, choose] = useState(0),
    [map, M] = useState(0),
    [bots, B] = useState(4),
    [level, L] = useState(1),
    [pass, P] = useState(""),
    [code, C] = useState(""),
    [mins, D] = useState(5),
    [rank, R] = useState(false),
    [leaders, H] = useState<any[]>([]);
  useEffect(() => {
    if (page === 2) api("leaders").then(H);
    if (page === 3) api("me").then((me) => set({ me }));
  }, [page]);
  function join() {
    set({ loading: true, invite: "" });
    startMatch();
    send({
      t: "join",
      private: mode === 3,
      map,
      bots,
      level,
      code: mode === 3 ? code.trim().toUpperCase() : "",
      pass: mode === 3 ? pass : "",
      mins,
      mode: mode === 3 ? (rank ? "rank" : "dm") : modes[mode],
    });
  }
  const priv = mode === 3,
    room = priv && !!code.trim();
  return (
    <>
      <div
        className="scenery"
        style={{ backgroundImage: "url(/maps/" + map + ".jpg)" }}
      />
      <div className="shade" />
      <div className="stripes">
        <i />
        <i />
        <i />
      </div>
      <header>
        <div className="brand">
          <svg width="48" height="42" viewBox="0 0 52 42">
            <path
              fill="currentColor"
              d="M1 39 20 3h31l-5 9H26L12 39zm16 0 12-22h15l-5 9h-5l-7 13z"
            />
          </svg>
          FRONTIER
        </div>
        <nav>
          {nav.map((v, i) => {
            const Icon = [Crosshair, Boxes, Trophy, Users][i];
            return (
              <button
                key={i}
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {v}
              </button>
            );
          })}
        </nav>
        <div className="right">
          {me?.admin === 1 && (
            <button title="Сервер" onClick={() => go(6)}>
              <Shield />
            </button>
          )}
          <button title="Настройки" onClick={() => go(4)}>
            <Settings />
          </button>
          <button className="user" onClick={() => go(5)}>
            <strong>{badges[+me?.avatar - 1] || <UserRound />}</strong>
            <span>
              {me?.name || "Подключение"}
              <small>
                {me?.id > 0
                  ? "Уровень " + (1 + Math.floor(me.k / 30))
                  : "Войти в аккаунт"}
              </small>
            </span>
            <LogIn />
          </button>
        </div>
      </header>
      <main className={page ? "sub" : ""}>
        {page === 0 ? (
          <>
            <div className="kicker">
              <i />{" "}
              {priv
                ? "Приватный сервер"
                : mode === 2
                  ? "Полигон"
                  : "Подбор матча"}
            </div>
            <h1>{labels[mode]}</h1>
            <p className="description">{descriptions[mode]}</p>
            <div className="modes">
              {labels.map((v, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={v}
                    title={v}
                    className={mode === i ? "chosen" : ""}
                    onClick={() => choose(i)}
                  >
                    <Icon />
                    {["Бой", "5 × 5", "Тренировка", "Комната"][i]}
                  </button>
                );
              })}
            </div>
            {priv && (
              <div className="row">
                <input
                  placeholder="Код для входа"
                  maxLength={8}
                  value={code}
                  onChange={(e) => C(e.target.value)}
                />
                <input
                  placeholder="Пароль комнаты"
                  maxLength={48}
                  type="password"
                  value={pass}
                  onChange={(e) => P(e.target.value)}
                />
              </div>
            )}
            {!room && (
              <>
                <div
                  className="map"
                  style={{
                    backgroundImage:
                      "linear-gradient(90deg, #0b1118e8, #0b11180b),url(/maps/" +
                      map +
                      ".jpg)",
                  }}
                >
                  <button
                    aria-label="Предыдущая карта"
                    onClick={() => M((map + 2) % 3)}
                  >
                    <ChevronLeft />
                  </button>
                  <div>
                    <small>
                      <MapPin />
                      {arenas[map].region}
                    </small>
                    <b>{arenas[map].name}</b>
                  </div>
                  <em>0{map + 1} / 03</em>
                  <button
                    aria-label="Следующая карта"
                    onClick={() => M((map + 1) % 3)}
                  >
                    <ChevronRight />
                  </button>
                </div>
                {mode >= 2 && (
                  <div className="row">
                    <select
                      aria-label="Число ботов"
                      value={bots}
                      onChange={(e) => B(+e.target.value)}
                    >
                      {Array.from({ length: 10 }, (_, i) => (
                        <option key={i} value={i}>
                          Боты · {i}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Сложность"
                      value={level}
                      onChange={(e) => L(+e.target.value)}
                    >
                      {["Новичок", "Боец", "Ветеран"].map((l, i) => (
                        <option key={i} value={i}>
                          {l}
                        </option>
                      ))}
                    </select>
                    {priv && (
                      <select
                        value={+rank}
                        aria-label="Режим"
                        onChange={(e) => R(!!+e.target.value)}
                      >
                        <option value="0">Бой</option>
                        <option value="1">MR12</option>
                      </select>
                    )}
                    {(!priv || !rank) && (
                      <select
                        aria-label="Время"
                        value={mins}
                        onChange={(e) => D(+e.target.value)}
                      >
                        {[1, 3, 5, 10, 20, 30].map((i) => (
                          <option key={i} value={i}>
                            {i} мин
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </>
            )}
            <button
              className="primary launch"
              disabled={!connected || loading || loadProgress !== 100}
              onClick={join}
            >
              <Play fill="currentColor" />
              {loadProgress < 100
                ? assetError
                  ? "Загрузка прервана"
                  : "Загрузка моделей · " + loadProgress + "%"
                : loading
                  ? "Загрузка…"
                  : room
                    ? "Подключиться"
                    : priv
                      ? "Создать комнату"
                      : mode === 2
                        ? "Начать тренировку"
                        : "Начать игру"}
              <ChevronsRight />
            </button>
            {assetError && (
              <div className="row">
                <button onClick={() => void preload()}>
                  Повторить загрузку
                </button>
                <button onClick={() => (location.search = "graphics=basic")}>
                  Упрощённая графика
                </button>
              </div>
            )}
            {loadProgress < 100 && !assetError && (
              <progress
                aria-label="Загрузка моделей"
                max="100"
                value={loadProgress}
              />
            )}
            <div className="match-hint">
              {software
                ? "Упрощённая графика · Canvas"
                : touch
                  ? "Движение слева · Обзор справа"
                  : get().cfg.captureKeys
                    ? "Полный экран и захват клавиш · Esc — меню"
                    : "Esc — меню"}
            </div>
            {invite && (
              <button
                onClick={() => {
                  choose(3);
                  C(invite);
                }}
              >
                Приглашение · {invite}
              </button>
            )}
          </>
        ) : page === 1 ? (
          me ? (
            <Armory />
          ) : (
            <p>Подключение…</p>
          )
        ) : page === 2 ? (
          <>
            <h2>Рейтинг</h2>
            {!leaders.length && (
              <p>Здесь появятся зарегистрированные игроки.</p>
            )}
            {leaders.map((v, i) => (
              <label key={v.name}>
                {i + 1} · {v.name} <b>{v.rating} очков</b>
                {v.wins} побед
              </label>
            ))}
          </>
        ) : page === 3 ? (
          <>
            <h2>Друзья</h2>
            <Friends />
          </>
        ) : page === 4 ? (
          <Options />
        ) : page === 5 && me ? (
          <Account />
        ) : page === 6 ? (
          <Admin />
        ) : null}
      </main>
      <div className="rotate">
        <Mouse /> Перетащите для вращения
      </div>
      <footer>
        <span>
          <Radio />
          {connected ? "Сервер доступен" : "Подключение…"}
        </span>
        <span>FRONTIER &nbsp; / &nbsp; 0.3.0</span>
        <button onClick={() => go(4)}>
          Управление и настройки <ChevronRight />
        </button>
      </footer>
    </>
  );
}
