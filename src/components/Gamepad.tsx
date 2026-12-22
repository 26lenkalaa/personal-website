"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { stationIndex, stations } from "@/content/stations";
import { usePath } from "@/lib/usePath";

/**
 * Play the room with a controller (Xbox, PlayStation or Switch Pro), through
 * the browser's Gamepad API. Buttons use the standard layout, so they map by
 * position rather than by printed letter:
 * - bumpers: previous / next section
 * - d-pad left/right or left stick: on the room, pick a section; inside one,
 *   flip between items (the arrow keys' job)
 * - bottom face button: open the picked section
 * - right face button: back to the room (Escape's job)
 * A strip of hints shows only while a controller is connected.
 */

type Brand = "xbox" | "playstation" | "switch";

// standard-mapping button indices
const SOUTH = 0;
const EAST = 1;
const LB = 4;
const RB = 5;
const LEFT = 14;
const RIGHT = 15;

function brandOf(id: string): Brand {
  // Xbox first: its pads call themselves "Xbox Wireless Controller", and a bare
  // "Wireless Controller" is how a DualSense identifies itself
  if (/xbox|045e|xinput/i.test(id)) return "xbox";
  if (/054c|playstation|dualsense|dualshock|wireless controller/i.test(id)) return "playstation";
  if (/057e|nintendo|pro controller|switch/i.test(id)) return "switch";
  return "xbox";
}

// what the open and back buttons are called on each controller
const LABELS: Record<Brand, { open: string; back: string; bumpers: string }> = {
  xbox: { open: "A", back: "B", bumpers: "LB / RB" },
  playstation: { open: "✕", back: "○", bumpers: "L1 / R1" },
  switch: { open: "B", back: "A", bumpers: "L / R" },
};

function key(k: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
}

export function Gamepad() {
  const router = useRouter();
  const pathname = usePath();
  const [brand, setBrand] = useState<Brand | null>(null);
  const [pick, setPick] = useState(0);
  const state = useRef({ pathname, pick });
  useEffect(() => {
    state.current = { pathname, pick };
  }, [pathname, pick]);

  useEffect(() => {
    const onConnect = (e: GamepadEvent) => setBrand(brandOf(e.gamepad?.id ?? ""));
    const onDisconnect = () => setBrand(navigator.getGamepads().some((g) => g) ? brand : null);
    // a controller already awake when the page loaded doesn't fire the connect
    // event again; checked after mount so the first render matches the server's
    const check = requestAnimationFrame(() => {
      const pad = navigator.getGamepads?.().find((g) => g);
      if (pad) setBrand(brandOf(pad.id));
    });
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    return () => {
      cancelAnimationFrame(check);
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
    };
  }, [brand]);

  useEffect(() => {
    if (!brand) return;
    let frame = 0;
    const held = new Set<number>();
    let stick = 0; // -1, 0 or 1: the stick acts like one press per push
    const press = (i: number, down: boolean) => {
      const was = held.has(i);
      if (down) held.add(i);
      else held.delete(i);
      return down && !was;
    };
    const tick = () => {
      const pad = navigator.getGamepads().find((g) => g && g.mapping === "standard") ?? navigator.getGamepads().find((g) => g);
      if (pad) {
        const { pathname: path, pick: current } = state.current;
        const at = stationIndex(path);
        const b = (i: number) => !!pad.buttons[i]?.pressed;
        const x = pad.axes[0] ?? 0;
        const dir = x > 0.6 ? 1 : x < -0.6 ? -1 : 0;
        const stickPush = dir !== 0 && dir !== stick ? dir : 0;
        stick = dir;
        const left = press(LEFT, b(LEFT)) || stickPush < 0;
        const right = press(RIGHT, b(RIGHT)) || stickPush > 0;
        // from the room, RB goes to the first section and LB to the last
        const step = (n: number) => {
          const from = at >= 0 ? at : n > 0 ? -1 : stations.length;
          router.push(stations[(from + n + stations.length) % stations.length].href);
        };
        // An enlarged diagram or screenshot is open over the page: the back
        // button closes it (a made-up Escape key doesn't close a native
        // dialog), and nothing navigates away underneath it.
        const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
        if (dialog) {
          if (press(EAST, b(EAST))) dialog.close();
          press(LB, b(LB));
          press(RB, b(RB));
          // the bottom button presses what has focus in it (its Close button)
          if (press(SOUTH, b(SOUTH))) (document.activeElement as HTMLElement | null)?.click?.();
          frame = requestAnimationFrame(tick);
          return;
        }
        if (press(LB, b(LB))) step(-1);
        if (press(RB, b(RB))) step(1);
        if (at < 0) {
          // in the room: pick a section, then open it
          if (left) setPick((current + stations.length - 1) % stations.length);
          if (right) setPick((current + 1) % stations.length);
          if (press(SOUTH, b(SOUTH))) router.push(stations[current].href);
        } else {
          if (left) key("ArrowLeft");
          if (right) key("ArrowRight");
          if (press(SOUTH, b(SOUTH))) (document.activeElement as HTMLElement | null)?.click?.();
        }
        if (press(EAST, b(EAST))) {
          // the simple view has no Escape of its own: back to the room
          if (path.startsWith("/simple")) router.push("/");
          else if (path !== "/") key("Escape");
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [brand, router]);

  if (!brand) return null;
  const l = LABELS[brand];
  const inRoom = stationIndex(pathname) < 0 && pathname === "/";
  return (
    <div
      aria-live="polite"
      // In the room, low on the right, where nothing else is. Zoomed in, the
      // card stands on the right with its footer (the previous/next arrows)
      // low down, so the hints go to the top corner, clear of it.
      className={`pointer-events-none fixed z-30 hidden rounded-[3px] border border-lily/15 bg-navy-deep/95 px-3 py-2 font-label text-[15px] tracking-[0.04em] text-lily md:block ${
        inRoom ? "bottom-24 right-4" : "right-4 top-4 md:right-6 md:top-6"
      }`}
    >
      {inRoom ? (
        <span>
          ◀ ▶ <span className="text-gold">{stations[pick].section}</span> · {l.open} open
        </span>
      ) : (
        <span>
          {l.bumpers} sections · ◀ ▶ items · {l.back} back
        </span>
      )}
    </div>
  );
}
