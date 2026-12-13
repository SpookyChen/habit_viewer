import type { Stamp } from '../domain/types';

export function compareStamp(a: Stamp, b: Stamp): number {
  if (a.t !== b.t) return a.t - b.t;
  if (a.c !== b.c) return a.c - b.c;
  return a.device < b.device ? -1 : a.device > b.device ? 1 : 0;
}

export type ClockState = { t: number; c: number };

/** 混合邏輯時鐘：新時戳必定大於本裝置看過的所有時戳，即使牆上時鐘倒退或落後。 */
export class Clock {
  readonly device: string;
  private last: ClockState;
  private readonly nowFn: () => number;
  constructor(device: string, state?: ClockState, nowFn: () => number = Date.now) {
    this.device = device;
    this.last = state ? { ...state } : { t: 0, c: 0 };
    this.nowFn = nowFn;
  }

  now(): Stamp {
    const t = Math.max(this.nowFn(), this.last.t);
    const c = t === this.last.t ? this.last.c + 1 : 0;
    this.last = { t, c };
    return { t, c, device: this.device };
  }

  receive(s: Stamp): void {
    const l = this.last;
    const t = Math.max(this.nowFn(), l.t, s.t);
    let c: number;
    if (t === l.t && t === s.t) c = Math.max(l.c, s.c) + 1;
    else if (t === l.t) c = l.c + 1;
    else if (t === s.t) c = s.c + 1;
    else c = 0;
    this.last = { t, c };
  }

  get state(): ClockState {
    return { ...this.last };
  }
}
