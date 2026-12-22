/**
 * A tiny cue bus. Components call `playCue("open")`; the sound toggle (the
 * only listener) turns that into audio when sound is on. When it is off there
 * is no listener, so a call costs nothing and no audio context exists.
 */
export type Cue = "open" | "kick" | "whoosh";

type Listener = (cue: Cue) => void;
const listeners = new Set<Listener>();

export function playCue(cue: Cue) {
  listeners.forEach((l) => l(cue));
}

export function onCue(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
