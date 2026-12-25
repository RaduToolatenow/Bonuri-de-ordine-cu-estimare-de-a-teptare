import { vi } from 'vitest';

/** The two tones of one chime (D-030). */
const TONES_PER_CHIME = 2;

/**
 * jsdom has no Web Audio: a fake AudioContext that starts allowed ('running') or blocked
 * ('suspended') by the browser, and counts the chimes whose tones were started.
 */
export function fakeAudio(initial: 'running' | 'suspended') {
  let started = 0;
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });

  class FakeAudioContext extends EventTarget {
    state: AudioContextState = initial;
    currentTime = 0;
    destination = {};
    createOscillator = () => ({ frequency: param(), connect: (node: unknown) => node, start: () => void started++, stop: vi.fn() });
    createGain = () => ({ gain: param(), connect: (node: unknown) => node });
    resume = async () => this.become('running');
    close = async () => this.become('closed');

    private become(state: AudioContextState) {
      this.state = state;
      this.dispatchEvent(new Event('statechange'));
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return { chimes: () => started / TONES_PER_CHIME };
}
