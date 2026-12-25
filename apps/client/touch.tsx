import React, { useEffect, useRef, useState } from "react";
import {
  Menu,
  ShoppingCart,
  MessageSquare,
  Mic,
  Crosshair,
  Scan,
  ChevronUp,
  ChevronsDown,
  Hand,
  RotateCw,
  ChartNoAxesColumn,
  Eye,
  ArrowDownToLine,
} from "lucide-react";
import {
  lookPad,
  movePad,
  holdPad,
  panel,
  openChat,
  inspectWeapon,
} from "./game";
import { send, get, set } from "./state";
import { stick } from "./stick";
import { guns } from "../../packages/game-config/weapons";
import type { Player } from "../../packages/shared";
type Action = "move" | "look" | "fire" | "jump" | "use" | "mic";
type Point = {
  action: Action;
  x: number;
  y: number;
  r: number;
  element: HTMLElement;
};
type Event = React.PointerEvent<HTMLElement>;
export function Touch({ p }: { p: Player }) {
  const active = useRef(new Map<number, Point>()).current;
  const knob = useRef<HTMLSpanElement>(null);
  const [duck, D] = useState(false),
    [ads, A] = useState(false);
  function end(id: number) {
    const a = active.get(id);
    if (!a) return;
    active.delete(id);
    a.element.classList.remove("pressed");
    if (a.action === "move") {
      movePad(0, 0);
      if (knob.current) knob.current.style.transform = "";
    } else if (a.action !== "look") holdPad(a.action, false);
  }
  function reset() {
    for (const id of active.keys()) end(id);
    D(false);
    A(false);
    holdPad("aim", false);
    holdPad("duck", false);
  }
  useEffect(() => {
    const abort = () => reset();
    window.addEventListener("orientationchange", abort);
    return () => {
      window.removeEventListener("orientationchange", abort);
      reset();
    };
  }, []);
  function move(e: Event) {
    const a = active.get(e.pointerId);
    if (!a) return;
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y;
    if (a.action === "move") {
      const v = stick(dx, dy, a.r);
      movePad(v.f, v.r);
      if (knob.current)
        knob.current.style.transform = "translate(" + v.x + "px," + v.y + "px)";
    } else if (a.action === "look" || a.action === "fire") {
      lookPad(dx, dy);
      a.x = e.clientX;
      a.y = e.clientY;
    }
  }
  function bind(action: Action) {
    const done = (e: Event) => end(e.pointerId);
    return {
      onPointerDown: (e: Event) => {
        if (
          e.button !== 0 ||
          [...active.values()].some((p) => p.action === action)
        )
          return;
        e.preventDefault();
        const el = e.currentTarget,
          rect = el.getBoundingClientRect();
        try {
          el.setPointerCapture(e.pointerId);
        } catch {}
        const j = action === "move";
        active.set(e.pointerId, {
          element: el,
          action,
          x: j ? rect.left + rect.width / 2 : e.clientX,
          y: j ? rect.top + rect.height / 2 : e.clientY,
          r: rect.width * 0.36,
        });
        el.classList.add("pressed");
        if (j) move(e);
        else if (action !== "look") holdPad(action, true);
      },
      onPointerMove: move,
      onPointerUp: done,
      onPointerCancel: done,
      onLostPointerCapture: done,
    };
  }
  return (
    <div className="touchpad" onContextMenu={(e) => e.preventDefault()}>
      <div className="sight-zone" aria-label="Обзор" {...bind("look")} />
      <div className="touch-tools">
        <button aria-label="Меню матча" onClick={() => panel("pause")}>
          <Menu />
        </button>
        <button aria-label="Закупка" onClick={() => panel("buy")}>
          <ShoppingCart />
        </button>
        <button aria-label="Чат" onClick={openChat}>
          <MessageSquare />
        </button>
        <button aria-label="Микрофон" {...bind("mic")}>
          <Mic />
        </button>
        <button aria-label="Таблица счёта" onClick={() => set({ tab: true })}>
          <ChartNoAxesColumn />
        </button>
      </div>
      <div
        className="stick"
        role="group"
        aria-label="Движение"
        {...bind("move")}
      >
        <span ref={knob} />
      </div>
      <button className="fire-pad" aria-label="Огонь" {...bind("fire")}>
        <Crosshair />
      </button>
      <button
        className="zoom-pad"
        aria-label="Прицел"
        aria-pressed={ads}
        onClick={() => {
          holdPad("aim", !ads);
          A(!ads);
        }}
      >
        <Scan />
      </button>
      <button className="jump-pad" aria-label="Прыжок" {...bind("jump")}>
        <ChevronUp />
      </button>
      <button
        className="duck-pad"
        aria-label="Присесть"
        aria-pressed={duck}
        onClick={() => {
          holdPad("duck", !duck);
          D(!duck);
        }}
      >
        <ChevronsDown />
      </button>
      <button
        className="reload-pad"
        aria-label="Перезарядить"
        onClick={() => send({ t: "reload" })}
      >
        <RotateCw />
      </button>
      <button className="use-pad" aria-label="Действие" {...bind("use")}>
        <Hand />
      </button>
      <div className="slots">
        {Object.entries(p.bag).map(([k, item]) => (
          <button
            key={k}
            className={+k === p.slot ? "selected" : ""}
            onClick={() => {
              A(false);
              holdPad("aim", false);
              send({ t: "slot", n: +k });
            }}
          >
            {guns[item.id].title}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Tools({ close }: { close: () => void }) {
  return (
    <div className="row">
      <button
        onClick={() => {
          close();
          inspectWeapon();
        }}
      >
        <Eye />
        Осмотреть
      </button>
      <button
        onClick={() => {
          send({ t: "drop" });
          close();
        }}
      >
        <ArrowDownToLine />
        Выбросить
      </button>
    </div>
  );
}
