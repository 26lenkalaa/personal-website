"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { onCue, type Cue } from "@/lib/sound";
import { posts } from "@/content/posts";
import { usePath } from "@/lib/usePath";

const KEY = "clubhouse-sound";
// storage can be blocked; the choice then lasts for the visit only
let memory = false;
const readChoice = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return memory;
  }
};
const writeChoice = (on: boolean) => {
  memory = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // blocked: memory holds it
  }
};

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const CROWD = 0.05;
const TUNNEL = 0.13;

/** Everything is synthesised here: noise, filters and envelopes. No audio files. */
class Engine {
  ctx: AudioContext;
  master: GainNode;
  crowd: GainNode;
  noise: AudioBuffer;
  constructor(Ctor: typeof AudioContext) {
    this.ctx = new Ctor();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(c.destination);
    // two seconds of brown-ish noise, looped
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    // the crowd: a low murmur plus a soft mid layer that swells slowly
    this.crowd = c.createGain();
    this.crowd.gain.value = 0;
    this.crowd.connect(this.master);
    const layer = (type: BiquadFilterType, freq: number, q: number, gain: number, lfoHz: number, lfoDepth: number) => {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = gain;
      const lfo = c.createOscillator();
      lfo.frequency.value = lfoHz;
      const depth = c.createGain();
      depth.gain.value = lfoDepth;
      lfo.connect(depth).connect(g.gain);
      src.connect(f).connect(g).connect(this.crowd);
      src.start();
      lfo.start();
    };
    layer("lowpass", 420, 0.5, 0.9, 0.07, 0.25);
    layer("bandpass", 700, 0.7, 0.5, 0.11, 0.2);
    layer("bandpass", 1500, 0.6, 0.12, 0.05, 0.08);
  }
  setCrowd(level: number) {
    const t = this.ctx.currentTime;
    this.crowd.gain.cancelScheduledValues(t);
    this.crowd.gain.setTargetAtTime(level, t, 0.9);
  }
  private burst(type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number, sweepTo?: number) {
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 1.5;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + attack + decay + 0.05);
  }
  private thump(from: number, to: number, peak: number, decay: number) {
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay);
    const g = c.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
  cue(cue: Cue) {
    if (cue === "open") {
      // a soft wooden knock
      this.thump(260, 150, 0.18, 0.09);
      this.burst("bandpass", 1300, 4, 0.22, 0.002, 0.06);
    } else if (cue === "kick") {
      // a leather thud
      this.thump(130, 48, 0.55, 0.22);
      this.burst("lowpass", 500, 0.7, 0.25, 0.002, 0.1);
    } else if (!reduced()) {
      // a gentle whoosh
      this.burst("bandpass", 350, 0.8, 0.07, 0.25, 0.45, 1100);
    }
  }
}

/** The sound switch: off until the visitor turns it on. Fixed, bottom-right. */
export function Sound() {
  const pathname = usePath();
  const [on, setOn] = useState(false);
  const engine = useRef<Engine | null>(null);
  const onRef = useRef(false);
  const place = useRef("");

  const level = useCallback(() => (place.current === "/contact" ? TUNNEL : CROWD), []);

  // Creates the audio context; only ever called from a click or key press.
  const start = useCallback(() => {
    if (!engine.current) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      engine.current = new Engine(Ctor);
    }
    void engine.current.ctx.resume();
    engine.current.setCrowd(level());
    return true;
  }, [level]);

  const toggle = () => {
    const next = !on;
    if (next && !start()) return;
    if (!next) {
      engine.current?.setCrowd(0);
      void engine.current?.ctx.suspend();
    }
    onRef.current = next;
    writeChoice(next);
    setOn(next);
  };

  // A remembered "on" shows as on, but the browser won't allow audio until the
  // visitor does something, so it starts with their first click or key press.
  useEffect(() => {
    if (!readChoice()) return;
    onRef.current = true;
    // reading the stored choice has to wait for the browser (server render knows nothing)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(true);
    const go = () => {
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      if (onRef.current) start();
    };
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    return () => {
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
    };
  }, [start]);

  // Louder in the tunnel; a whoosh when the camera heads somewhere new.
  useEffect(() => {
    const first = place.current === "";
    place.current = pathname;
    const e = engine.current;
    if (!e || !onRef.current) return;
    e.setCrowd(level());
    if (!first) e.cue("whoosh");
  }, [pathname, level]);

  // Cues only reach the engine while sound is on.
  useEffect(() => {
    if (!on) return;
    return onCue((cue) => engine.current?.cue(cue));
  }, [on]);

  // Quiet when the tab is hidden.
  useEffect(() => {
    if (!on) return;
    const vis = () => {
      const e = engine.current;
      if (!e) return;
      if (document.hidden) void e.ctx.suspend();
      else if (onRef.current) void e.ctx.resume();
    };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [on]);

  // Not on the simple view, nor under an open post: the post's page covers
  // the corner, so the button sat there dimmed, still reached by Tab with its
  // focus out of sight, and a click on it landed on the dimmed room around
  // the post, which closes the post. Sound carries on; the button is back
  // when the post closes.
  if (pathname.startsWith("/simple") || posts.some((p) => pathname === `/blog/${p.slug}`)) return null;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      // Phones, upright or on their side: a 44px square in the top-right
      // corner, level with the intro or the Back button, the icon alone (the
      // words stay for screen readers); the bottom edge is the dock's.
      className="fixed right-4 top-4 z-30 inline-flex items-center gap-2 rounded-[3px] border border-lily/10 bg-navy-deep px-3 py-2 font-label text-[16px] font-semibold tracking-[0.04em] text-lily/80 transition-colors hover:text-lily active:bg-navy md:bottom-6 md:top-auto phone:bottom-auto phone:right-[var(--safe-r)] phone:top-[var(--safe-t)] phone:h-11 phone:w-11 phone:justify-center phone:p-0"
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 phone:h-5 phone:w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8v4h3l4 3.5v-11L6 8z" fill="currentColor" stroke="none" />
        {on ? <path d="M13 7.5a3.5 3.5 0 010 5M15.5 5a7 7 0 010 10" /> : <path d="M13.5 7.5l4 5M17.5 7.5l-4 5" />}
      </svg>
      <span className="phone:sr-only">{on ? "Sound on" : "Sound off"}</span>
    </button>
  );
}
