import { useCallback, useEffect, useRef, useState } from 'react';

/** D-030: the chime the user confirmed (DS-006 mock): two falling tones, mi then do, about a second. */
const TONES = [
  { hz: 659.25, atSec: 0 },
  { hz: 523.25, atSec: 0.3 },
];
const TONE_SEC = 0.8;
const ATTACK_SEC = 0.02;
const VOLUME = 0.5;
/** An exponential fade cannot reach 0; this is too quiet to hear. */
const SILENT = 0.001;

function playChime(audio: AudioContext) {
  for (const { hz, atSec } of TONES) {
    const start = audio.currentTime + atSec;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = hz;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(VOLUME, start + ATTACK_SEC);
    volume.gain.exponentialRampToValueAtTime(SILENT, start + TONE_SEC);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + TONE_SEC);
  }
}

/**
 * D-030: chimes when `lastCallAt` moves on: a call or a recall. The first value (undefined while
 * loading) is silent. `blocked` says the browser waits for a tap; `turnOn`, called from that tap,
 * allows the sound and chimes once, so the staff hear that it works.
 */
export function useCallChime(lastCallAt: string | null | undefined): { blocked: boolean; turnOn: () => void } {
  const audio = useRef<AudioContext | null>(null);
  const heard = useRef<string | null | undefined>(undefined);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (typeof AudioContext === 'undefined') return;
    const context = new AudioContext();
    const update = () => setBlocked(context.state !== 'running');
    audio.current = context;
    context.addEventListener('statechange', update);
    update();
    return () => {
      context.removeEventListener('statechange', update);
      audio.current = null;
      void context.close();
    };
  }, []);

  useEffect(() => {
    if (lastCallAt === undefined) return;
    const before = heard.current;
    // Two reloads can answer out of order; ISO times compare as text, and an older one is not news.
    const isNew = lastCallAt !== null && (!before || lastCallAt > before);
    if (before === undefined || isNew) heard.current = lastCallAt;
    // While blocked nothing is scheduled: the browser would play it late, after the tap.
    if (before !== undefined && isNew && audio.current?.state === 'running') playChime(audio.current);
  }, [lastCallAt]);

  const turnOn = useCallback(() => {
    const context = audio.current;
    // A refused resume leaves the button on the screen, to be tapped again.
    context?.resume().then(
      () => playChime(context),
      () => undefined,
    );
  }, []);

  return { blocked, turnOn };
}
