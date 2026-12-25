import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as T from "three";
import { Shield, Plus, Mic, Clock, ChevronRight } from "lucide-react";
import { weapon, disposeOwned } from "./models";
import { connect, use, get, set, send, toast } from "./state";
import { panel, lock, spectator, leaveMatch, startMatch } from "./game";
import { Lobby, Friends } from "./lobby";
import { Options } from "./options";
import { audio } from "./audio";
import { arenas } from "../../packages/game-config/maps";
import { guns, prices } from "../../packages/game-config/weapons";
import { dist, type Player, type Snap } from "../../packages/shared";
import "./ui.css";
import "./mobile.css";
import { Touch, Tools } from "./touch";
import { X, Send } from "lucide-react";
function Buy({ s, p }: { s: Snap; p: Player }) {
  const ref = useRef<HTMLCanvasElement>(null),
    [id, select] = useState("rifle");
  const free = s.mode !== "rank",
    w = guns[id];
  const stage = useRef<T.Scene | null>(null);
  useEffect(() => {
    if (get().software || get().touch) return;
    const context = ref.current?.getContext("webgl2", {
      alpha: true,
      antialias: get().cfg.quality >= 2,
    });
    if (!context) return;
    const r = new T.WebGLRenderer({
      context,
      canvas: ref.current!,
      antialias: get().cfg.quality >= 2,
      alpha: true,
    });
    const scene = (stage.current = new T.Scene()),
      camera = new T.PerspectiveCamera(36, 2, 0.01, 8);
    r.setSize(520, 260, false);
    camera.position.z = 2;
    const light = new T.DirectionalLight(0xffefd7, 4);
    light.position.set(1, 3, 2);
    scene.add(light, new T.HemisphereLight(0xffffff, 0x8992a2, 2));
    let last = 0;
    r.setAnimationLoop((t) => {
      if (t - last < 41 || document.hidden) return;
      last = t;
      const model = scene.children[2];
      if (model) model.rotation.y = -1.38 + Math.sin(t * 0.001) * 0.32;
      r.render(scene, camera);
    });
    return () => {
      r.setAnimationLoop(null);
      r.dispose();
      stage.current = null;
    };
  }, []);
  useEffect(() => {
    if (!stage.current) return;
    const model = weapon(id, p.skin);
    model.scale.setScalar(w.slot === 2 ? 3 : w.slot === 4 ? 3.5 : 1.55);
    stage.current?.add(model);
    return () => disposeOwned(model);
  }, [id, p.skin]);
  return (
    <div className="dialog buy">
      <div className="row">
        <h2>Закупка</h2>
        <h3>{free ? "Бесплатно" : "$ " + p.cash}</h3>
        <button onClick={lock}>
          {get().touch ? "Закрыть" : "Закрыть · B"}
        </button>
      </div>
      <div className="shop">
        <div>
          {Object.keys(prices)
            .filter((k) => k !== "knife")
            .map((k) => (
              <button
                key={k}
                className={id === k ? "on" : ""}
                onMouseEnter={() => guns[k] && select(k)}
                onClick={() => {
                  if (guns[k]) select(k);
                  send({ t: "buy", key: k });
                }}
              >
                {guns[k]?.title || (k === "armor" ? "Броня" : "Шлем")}{" "}
                <small>{guns[k]?.kind}</small>
                <b>{free ? "＋" : "$ " + prices[k]}</b>
              </button>
            ))}
        </div>
        <section>
          <canvas ref={ref} />
          <h2>{w.title}</h2>
          <p>
            {w.kind} · {w.mag} в магазине
          </p>
          {w.slot !== 4 && (
            <>
              <label>
                Урон <b>{w.damage * w.pellets}</b>
              </label>
              <label>
                Темп <b>{Math.round(60 / w.period)} / мин</b>
              </label>
              <label>
                Перезарядка <b>{w.reload} с</b>
              </label>
            </>
          )}
          {!free && (
            <button onClick={() => send({ t: "sell" })}>
              Продать выбранное в руках
            </button>
          )}
          <p>
            {free
              ? "Нажмите на оружие для выдачи."
              : s.phase === "buy"
                ? "Нажмите на оружие для покупки."
                : "Закупка завершена."}
          </p>
        </section>
      </div>
    </div>
  );
}
function Radar({ s, p }: { s: Snap; p: Player }) {
  const a = arenas[s.map];
  return (
    <div className="radar">
      <svg viewBox="-25 -25 50 50">
        {a.blocks.map((b, j) => (
          <rect
            key={j}
            x={b.x - b.w / 2}
            y={b.z - b.d / 2}
            width={b.w}
            height={b.d}
            fill={b.h > 3 ? "#65717c" : "#47545d"}
          />
        ))}
        {a.sites.map((v, j) => (
          <text key={j} x={v.x - 1.6} y={v.z + 1} fontSize={4.5} fill="#ffb747">
            {j ? "B" : "A"}
          </text>
        ))}
        {s.players
          .filter((v) => v.team === p.team && v.hp)
          .map((v) => (
            <circle key={v.id} cx={v.x} cy={v.z} r={1.15} fill="#73ccff" />
          ))}
        <path
          d="M0 -3 2 2 0 1 -2 2Z"
          fill="white"
          transform={
            "translate(" + p.x + " " + p.z + ") rotate(" + p.yaw * 57.2958 + ")"
          }
        />
        {s.device && (
          <circle cx={s.device.x} cy={s.device.z} r="1.6" fill="red" />
        )}
      </svg>
      <b>{a.name}</b>
    </div>
  );
}
function Hud({ s }: { s: Snap }) {
  const {
      cfg,
      id,
      panel: open,
      tab,
      chat,
      messages,
      feed,
      hit,
      hurt,
      touch,
      speaking,
      fps,
    } = use(),
    me = s.players.find((v) => v.id === id)!,
    p = spectator(s, me),
    held = p.bag[p.slot],
    time = Math.max(0, Math.ceil(s.time)),
    a = arenas[s.map];
  const [value, edit] = useState("");
  const info =
    me.id === s.carrier
      ? a.sites.some((v) => dist(v, p) < 3)
        ? "Удерживайте {key} для установки"
        : "Устройство у вас · идите на A или B"
      : s.device
        ? me.team !== s.attack && dist(p, s.device) < 2
          ? "Удерживайте {key} для отключения"
          : "Устройство активно"
        : s.mode === "rank"
          ? s.attack === p.team
            ? "Атака"
            : "Защита"
          : "";
  return (
    <>
      <div className="hud">
        <Radar s={s} p={p} />
        <div className="score">
          <strong>{s.score[0]}</strong>
          <b>
            {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
          </b>
          <strong>{s.score[1]}</strong>
        </div>
        <div className="mission">
          {s.phase === "buy"
            ? (touch ? "ЗАКУПКА · РАУНД " : "ЗАКУПКА · B  /  РАУНД ") + s.round
            : s.result ||
              info.replace(
                "{key}",
                touch ? "ладонь" : cfg.use.replace("Key", ""),
              )}
        </div>
        <div className="feed">
          {feed.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
        <div className="meta">
          {s.code}　{me.ping} мс　{fps} FPS
        </div>
        <div className="health">
          <Plus />
          {p.hp} <Shield />
          {p.armor}
          <small>{p.helmet ? " + ШЛЕМ" : ""}</small>
        </div>
        <div className="money">
          {s.mode === "rank" ? "$ " + me.cash : ""}
          {touch ? "" : "　 B · Закупка"}
        </div>
        <div className="belt">
          {Object.entries(p.bag).map(([k, v]) => (
            <div key={k} className={+k === p.slot ? "selected" : ""}>
              {guns[v.id].title}　{k}
            </div>
          ))}
        </div>
        <div className="ammo">
          {held && guns[held.id].slot < 3 && (
            <>
              {s.mode === "practice" ? "∞" : held.ammo}
              <small> / {held.reserve}</small>
            </>
          )}
        </div>
        <div
          className="aim"
          style={{ color: cfg.color, fontSize: cfg.size * 4 }}
        >
          +
        </div>
        {performance.now() - hit < 190 && <div className="aim hit">×</div>}
        {performance.now() - hurt < 260 && <div className="hurt" />}
        <div className="prompt">
          {!me.hp
            ? me.id !== p.id
              ? "Наблюдение · " +
                p.name +
                (touch ? " · Огонь — сменить" : "　ЛКМ — сменить")
              : "Вы выбыли"
            : p.load
              ? "Перезарядка"
              : s.drops.some((d) => dist(p, d) < 2)
                ? touch
                  ? "Ладонь · Подобрать"
                  : "E · Подобрать"
                : p.action > 0
                  ? Math.round(p.action * 100) + "%"
                  : ""}
        </div>
        <div className="chat">
          {messages.map((m, i) => (
            <div key={i}>{m}</div>
          ))}
          {speaking && <Mic />}
        </div>
        {tab && (
          <div className="dialog table">
            <h2>Матч · {s.code}</h2>
            {touch && (
              <button
                className="exit-score"
                onClick={() => set({ tab: false })}
              >
                Закрыть
              </button>
            )}
            <table>
              <thead>
                <tr>
                  <th>Игрок</th>
                  <th>Команда</th>
                  <th>Устр.</th>
                  <th>Смерти</th>
                  <th>Пинг</th>
                </tr>
              </thead>
              <tbody>
                {[...s.players]
                  .sort((a, b) => a.team - b.team || b.k - a.k)
                  .map((v) => (
                    <tr
                      key={v.id}
                      style={{ color: v.team ? "#ff9b67" : "#84d1ff" }}
                    >
                      <td>
                        {v.name} {v.bot ? "· БОТ" : ""} {!v.hp ? "†" : ""}
                      </td>
                      <td>{v.team ? "Юг" : "Север"}</td>
                      <td>{v.k}</td>
                      <td>{v.d}</td>
                      <td>{v.ping}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        {me.flash > s.now && (
          <div
            className="flash"
            style={{ opacity: Math.min(1, me.flash - s.now) }}
          />
        )}
      </div>
      {touch && !open && !chat && !tab && <Touch p={p} />}
      {chat && (
        <form
          className="message"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) send({ t: "chat", text: value });
            edit("");
            lock();
          }}
        >
          <input
            autoFocus
            placeholder={touch ? "Сообщение" : "Сообщение · Enter"}
            value={value}
            maxLength={180}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.code === "Escape") lock();
            }}
          />
          {touch && (
            <>
              <button aria-label="Отправить" type="submit">
                <Send />
              </button>
              <button aria-label="Закрыть чат" type="button" onClick={lock}>
                <X />
              </button>
            </>
          )}
        </form>
      )}
      {open && (
        <div className="overlay">
          {open === "buy" ? (
            <Buy s={s} p={me} />
          ) : (
            <div className="dialog">
              {open === "options" ? (
                <Options />
              ) : open === "friends" ? (
                <>
                  <h2>Пригласить</h2>
                  <Friends invite />
                </>
              ) : (
                <>
                  <h2>Матч · {s.code}</h2>
                  <p>
                    Матч продолжается. Передайте друзьям код комнаты и пароль,
                    если он задан.
                  </p>
                  <button onClick={() => panel("friends")}>
                    Пригласить друзей
                  </button>
                  <button onClick={() => panel("options")}>Настройки</button>
                  {touch && <Tools close={lock} />}
                  <button onClick={leaveMatch}>Покинуть матч</button>
                </>
              )}
              <button className="primary" onClick={startMatch}>
                Вернуться в игру <ChevronRight />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
function App() {
  const s = use((v) => v.s),
    tip = use((v) => v.tip);
  return (
    <>
      {s ? <Hud s={s} /> : <Lobby />}
      {tip && <div className="toast">{tip}</div>}
    </>
  );
}
addEventListener("unhandledrejection", (e) =>
  toast(e.reason?.message || "Ошибка соединения"),
);
document.addEventListener("click", (e) => {
  if ((e.target as Element).closest("button")) {
    audio.start();
    audio.play("click", get().cfg.volume * 0.35);
  }
});
use.subscribe((v, p) => {
  if (v.touch !== p.touch)
    document.documentElement.classList.toggle("touch", v.touch);
});
document.documentElement.classList.toggle("touch", get().touch);
document.documentElement.classList.toggle("basic", get().software);
createRoot(document.getElementById("root")!).render(<App />);
void connect();
