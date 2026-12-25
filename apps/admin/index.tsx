import React, { useState, useEffect } from "react";
import { api } from "../client/state";
import { guns, skins } from "../../packages/game-config/weapons";
import { arenas } from "../../packages/game-config/maps";
export function Admin() {
  const [info, setInfo] = useState<any>();
  const refresh = (action = {}) => api("admin", action).then(setInfo);
  useEffect(() => {
    refresh();
  }, []);
  if (!info?.rooms) return <p>Проверка прав…</p>;
  return (
    <>
      <h2>Сервер</h2>
      <button onClick={() => refresh()}>Обновить</button>
      <p>
        Онлайн {info.online} · Память {info.mb} МБ · Время работы {info.uptime}{" "}
        с
      </p>
      {info.rooms.map((r: any) => (
        <label key={r.code}>
          {r.code} · {r.mode} · {arenas[r.map].name} · {r.n}
          <button onClick={() => refresh({ stop: r.code })}>Закрыть</button>
        </label>
      ))}
      <h3>Игроки</h3>
      {info.users.map((u: any) => (
        <label key={u.id}>
          {u.name}
          {u.admin ? (
            "Админ"
          ) : (
            <button onClick={() => refresh({ ban: u.id })}>
              {u.banned ? "Разблокировать" : "Заблокировать"}
            </button>
          )}
        </label>
      ))}
      <h3>Доступность</h3>
      <div className="row wrap">
        {[
          "map0",
          "map1",
          "map2",
          "rank",
          "dm",
          "practice",
          ...Object.keys(guns).filter((k) => k !== "knife" && k !== "device"),
          ...Object.keys(skins),
        ].map((k) => (
          <button
            key={k}
            className={info.disabled.includes(k) ? "danger" : "on"}
            onClick={() => refresh({ flag: k })}
          >
            {guns[k]?.title ||
              (arenas[+k.slice(3)]?.name &&
                k.startsWith("map") &&
                arenas[+k.slice(3)].name) ||
              k}
          </button>
        ))}
      </div>
      <h3>Журнал</h3>
      {info.log.map((l: string, i: number) => (
        <p key={i}>{l}</p>
      ))}
    </>
  );
}
