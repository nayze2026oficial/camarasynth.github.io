import { describe, expect, it } from 'vitest';
import {
  mapCutoffToMidiCC,
  mapResonanceToMidiCC,
  MidiOutService,
  MIDI_CC_CUTOFF,
  MIDI_CC_RESONANCE,
} from './midiOut';

describe('midi/midiOut', () => {
  it('maps filter Cutoff (100..14000 Hz) and Resonance (0.7..15) to MIDI CC 0..127', () => {
    expect(mapCutoffToMidiCC(100)).toBe(0);
    expect(mapCutoffToMidiCC(14000)).toBe(127);
    expect(mapCutoffToMidiCC(1200)).toBeGreaterThan(45);
    expect(mapCutoffToMidiCC(1200)).toBeLessThan(80);

    expect(mapResonanceToMidiCC(0.7)).toBe(0);
    expect(mapResonanceToMidiCC(15)).toBe(127);
  });

  it('sends clean Note On, Note Off, and throttled CC messages to selected MIDI port', async () => {
    const sent: number[][] = [];
    const fakeOutput = {
      id: 'iac-1',
      name: 'IAC Driver Bus 1',
      manufacturer: 'Apple',
      send: (data: number[]) => sent.push(data),
    };

    const originalNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        requestMIDIAccess: async () => ({
          outputs: new Map([['iac-1', fakeOutput]]),
          onstatechange: null,
        }),
      },
      configurable: true,
    });

    try {
      const midi = new MidiOutService();
      const ports = await midi.connect();
      expect(ports).toHaveLength(1);
      expect(ports[0].name).toBe('IAC Driver Bus 1');

      midi.setEnabled(true);
      midi.setChannel(2);

      // Chord C4-E4-G4 on channel 2 (status 0x91)
      midi.setChordNotes([60, 64, 67]);
      expect(sent).toEqual([
        [0x91, 60, 98],
        [0x91, 64, 98],
        [0x91, 67, 98],
      ]);

      // Change to C4-F4-A4: Note Off E4 & G4, Note On F4 & A4
      sent.length = 0;
      midi.setChordNotes([60, 65, 69]);
      expect(sent).toEqual([
        [0x81, 64, 0],
        [0x81, 67, 0],
        [0x91, 65, 98],
        [0x91, 69, 98],
      ]);

      // CC 74 & CC 71
      sent.length = 0;
      midi.sendCutoffCC(14000, 1000);
      midi.sendResonanceCC(15, 1000);
      expect(sent).toEqual([
        [0xb1, MIDI_CC_CUTOFF, 127],
        [0xb1, MIDI_CC_RESONANCE, 127],
      ]);

      // Release all cleans up remaining notes + CC 123
      sent.length = 0;
      midi.releaseAllNotes();
      expect(sent).toContainEqual([0x81, 60, 0]);
      expect(sent).toContainEqual([0x81, 65, 0]);
      expect(sent).toContainEqual([0x81, 69, 0]);
      expect(sent).toContainEqual([0xb1, 123, 0]);

      // Arp single-note trigger sends Note On and cleanly re-triggers if repeated
      sent.length = 0;
      midi.triggerArpNote(72, 120, 106);
      midi.triggerArpNote(72, 120, 106);
      expect(sent).toEqual([
        [0x91, 72, 106],
        [0x81, 72, 0],
        [0x91, 72, 106],
      ]);
      midi.dispose();
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        value: originalNav,
        configurable: true,
      });
    }
  });
});
