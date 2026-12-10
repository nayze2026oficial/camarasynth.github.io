import { describe, expect, it } from 'vitest';
import {
  Arpeggiator,
  buildArpSequence,
  getStepDurationSec,
  resolveArpActive,
} from './arpeggiator';
import { PolySynthEngine } from './synthEngine';

describe('audio/arpeggiator', () => {
  it('preserves inversion note ordering for up, down, and up-down patterns', () => {
    const firstInv = [64, 67, 71, 72];
    expect(buildArpSequence(firstInv, 'up')).toEqual([64, 67, 71, 72]);
    expect(buildArpSequence(firstInv, 'down')).toEqual([72, 71, 67, 64]);
    expect(buildArpSequence(firstInv, 'up-down')).toEqual([64, 67, 71, 72, 71, 67]);
  });

  it('computes accurate step durations for 8th and 16th subdivisions', () => {
    expect(getStepDurationSec(120, '8n')).toBeCloseTo(0.25, 5);
    expect(getStepDurationSec(120, '16n')).toBeCloseTo(0.125, 5);
  });

  it('resolves Auto (Finger Play), Always On, and Off modes accurately', () => {
    expect(resolveArpActive('off', true)).toBe(false);
    expect(resolveArpActive('always', false)).toBe(true);
    expect(resolveArpActive('auto', false)).toBe(false);
    expect(resolveArpActive('auto', true)).toBe(true);
  });

  it('runs step callbacks in MIDI-only mode without AudioContext started', async () => {
    const synth = new PolySynthEngine();
    const arp = new Arpeggiator(synth);
    const steps: number[] = [];
    arp.setLocalAudioEnabled(false);
    arp.updateConfig({ bpm: 160, subdivision: '16n', pattern: 'up' });
    arp.setOnStep((midi) => steps.push(midi));

    arp.setPlayback(true, [60, 64, 67]);
    await new Promise((resolve) => setTimeout(resolve, 60));
    arp.setPlayback(false, []);
    arp.dispose();

    expect(steps.length).toBeGreaterThanOrEqual(1);
    expect(steps[0]).toBe(60);
  });
});
