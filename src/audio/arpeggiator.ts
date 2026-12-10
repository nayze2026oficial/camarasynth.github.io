import type { PolySynthEngine } from './synthEngine';

export type ArpMode = 'auto' | 'always' | 'off';
export type ArpPattern = 'up' | 'down' | 'up-down' | 'random';
export type ArpSubdivision = '8n' | '16n';

export interface ArpConfig {
  mode: ArpMode;
  pattern: ArpPattern;
  bpm: number;
  subdivision: ArpSubdivision;
}

export const DEFAULT_ARP_CONFIG: ArpConfig = {
  mode: 'auto',
  pattern: 'up',
  bpm: 120,
  subdivision: '16n',
};

export function resolveArpActive(mode: ArpMode, isFingerPlaying: boolean): boolean {
  if (mode === 'off') return false;
  if (mode === 'always') return true;
  return isFingerPlaying;
}

/**
 * Builds the ordered MIDI note sequence for a given pattern while preserving
 * the exact pitch ordering of the active chord inversion.
 */
export function buildArpSequence(midiNotes: number[], pattern: ArpPattern): number[] {
  if (midiNotes.length === 0) return [];
  if (midiNotes.length === 1) return [...midiNotes];

  switch (pattern) {
    case 'up':
      return [...midiNotes];
    case 'down':
      return [...midiNotes].reverse();
    case 'up-down': {
      if (midiNotes.length === 2) {
        return [midiNotes[0], midiNotes[1]];
      }
      const downInner = midiNotes.slice(1, -1).reverse();
      return [...midiNotes, ...downInner];
    }
    case 'random':
      return [...midiNotes];
  }
}

export function getStepDurationSec(bpm: number, subdivision: ArpSubdivision): number {
  const safeBpm = Math.max(40, Math.min(240, bpm));
  const beatSec = 60 / safeBpm;
  return subdivision === '8n' ? beatSec / 2 : beatSec / 4;
}

/**
 * Lookahead Web Audio arpeggiator synchronized to AudioContext.currentTime.
 * Supports Auto (Finger Play), Always On, and Off modes while preserving clock
 * continuity across chord and inversion changes.
 */
export class Arpeggiator {
  private synth: PolySynthEngine;
  private config: ArpConfig = { ...DEFAULT_ARP_CONFIG };
  private activeNotes: number[] = [];
  private shouldPlay = false;
  private timerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private lastRandomNote: number | null = null;
  private onStepCallback: ((midiNote: number, stepIndex: number, stepDurationMs: number) => void) | null = null;
  private stepTimers = new Set<number>();
  private localAudioEnabled = true;

  private readonly lookaheadMs = 25;
  private readonly scheduleAheadSec = 0.09;

  constructor(synth: PolySynthEngine) {
    this.synth = synth;
  }

  setOnStep(
    cb: ((midiNote: number, stepIndex: number, stepDurationMs: number) => void) | null
  ): void {
    this.onStepCallback = cb;
  }

  setLocalAudioEnabled(enabled: boolean): void {
    this.localAudioEnabled = enabled;
  }

  private getClockTime(): { now: number; hasAudioCtx: boolean } {
    const audioNow = this.synth.getCurrentTime();
    if (audioNow !== null) {
      return { now: audioNow, hasAudioCtx: true };
    }
    return { now: performance.now() / 1000, hasAudioCtx: false };
  }

  updateConfig(next: Partial<ArpConfig>): void {
    this.config = { ...this.config, ...next };
  }

  /**
   * Updates active state and chord notes in real time without resetting the rhythmic
   * clock when smoothly changing degrees or inversions.
   */
  setPlayback(shouldPlay: boolean, midiNotes: number[]): void {
    const wasPlaying = this.shouldPlay && this.activeNotes.length > 0;
    this.shouldPlay = shouldPlay;
    this.activeNotes = [...midiNotes];

    if (!this.shouldPlay || this.activeNotes.length === 0) {
      this.stopLoop();
      if (this.activeNotes.length === 0) {
        this.stepIndex = 0;
        this.lastRandomNote = null;
      }
      return;
    }

    if (!wasPlaying || this.timerId === null) {
      this.stepIndex = 0;
      this.startLoop();
    }
  }

  private startLoop(): void {
    if (this.timerId !== null) return;
    const { now } = this.getClockTime();

    this.nextStepTime = now + 0.01;
    this.schedulerTick();
    this.timerId = globalThis.setInterval(() => this.schedulerTick(), this.lookaheadMs);
  }

  private stopLoop(): void {
    if (this.timerId !== null) {
      globalThis.clearInterval(this.timerId);
      this.timerId = null;
    }
    for (const t of this.stepTimers) {
      globalThis.clearTimeout(t);
    }
    this.stepTimers.clear();
  }

  private schedulerTick(): void {
    if (!this.shouldPlay || this.activeNotes.length === 0) return;
    const { now, hasAudioCtx } = this.getClockTime();

    if (this.nextStepTime < now - 0.1 || this.nextStepTime > now + 1.0) {
      this.nextStepTime = now + 0.01;
    }

    const stepSec = getStepDurationSec(this.config.bpm, this.config.subdivision);
    const stepMs = stepSec * 1000;

    while (this.nextStepTime < now + this.scheduleAheadSec) {
      const note = this.pickNextNote();
      if (note !== null) {
        if (this.localAudioEnabled && hasAudioCtx) {
          this.synth.triggerTimedNote(note, this.nextStepTime, stepSec);
        }
        if (this.onStepCallback) {
          const delayMs = Math.max(0, (this.nextStepTime - now) * 1000);
          const currentIdx = this.stepIndex;
          const timer = globalThis.setTimeout(() => {
            this.stepTimers.delete(timer);
            if (this.shouldPlay) {
              this.onStepCallback?.(note, currentIdx, stepMs);
            }
          }, delayMs);
          this.stepTimers.add(timer);
        }
      }
      this.stepIndex++;
      this.nextStepTime += stepSec;
    }
  }

  private pickNextNote(): number | null {
    const seq = buildArpSequence(this.activeNotes, this.config.pattern);
    if (seq.length === 0) return null;

    if (this.config.pattern === 'random') {
      if (seq.length === 1) return seq[0];
      const candidates = seq.filter((n) => n !== this.lastRandomNote);
      const pool = candidates.length > 0 ? candidates : seq;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      this.lastRandomNote = chosen;
      return chosen;
    }

    return seq[this.stepIndex % seq.length];
  }

  dispose(): void {
    this.stopLoop();
  }
}
