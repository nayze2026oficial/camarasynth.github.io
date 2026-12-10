import { describe, expect, it } from 'vitest';
import { buildChord, getScaleDiatonicPreview, SCALES } from './scales';

describe('music/scales', () => {
  it('defines all 7 Greek modes plus Harmonic and Melodic Minor', () => {
    expect(SCALES).toHaveLength(9);
    const ids = SCALES.map((s) => s.id);
    expect(ids).toEqual([
      'ionian',
      'dorian',
      'phrygian',
      'lydian',
      'mixolydian',
      'aeolian',
      'locrian',
      'harmonic_minor',
      'melodic_minor',
    ]);
  });

  it('builds accurate diatonic 7th chords in C Ionian', () => {
    const preview = getScaleDiatonicPreview({
      root: 'C',
      scaleId: 'ionian',
      voicing: 'seventh',
      octave: 4,
    });
    expect(preview.map((c) => c.symbol)).toEqual([
      'Cmaj7',
      'Dm7',
      'Em7',
      'Fmaj7',
      'G7',
      'Am7',
      'Bm7b5',
    ]);
    expect(preview.map((c) => c.roman)).toEqual([
      'Imaj7',
      'ii7',
      'iii7',
      'IVmaj7',
      'V7',
      'vi7',
      'viiø7',
    ]);
  });

  it('applies inversions cleanly and clamps 3rd inversion on triads', () => {
    const rootPos = buildChord({
      root: 'C',
      scaleId: 'ionian',
      degree: 1,
      voicing: 'seventh',
      octave: 4,
      inversion: 0,
    });
    expect(rootPos.midiNotes).toEqual([60, 64, 67, 71]);

    const firstInv = buildChord({
      root: 'C',
      scaleId: 'ionian',
      degree: 1,
      voicing: 'seventh',
      octave: 4,
      inversion: 1,
    });
    expect(firstInv.midiNotes).toEqual([64, 67, 71, 72]);
    expect(firstInv.inversionLabel).toBe('1st Inv');

    const thirdInv = buildChord({
      root: 'C',
      scaleId: 'ionian',
      degree: 1,
      voicing: 'seventh',
      octave: 4,
      inversion: 3,
    });
    expect(thirdInv.midiNotes).toEqual([71, 72, 76, 79]);
    expect(thirdInv.inversionLabel).toBe('3rd Inv');

    const triadClamped = buildChord({
      root: 'C',
      scaleId: 'ionian',
      degree: 1,
      voicing: 'triad',
      octave: 4,
      inversion: 3,
    });
    expect(triadClamped.inversion).toBe(2);
    expect(triadClamped.midiNotes).toEqual([67, 72, 76]);
  });

  it('supports Harmonic Minor and Melodic Minor special chords', () => {
    const harmonic = getScaleDiatonicPreview({
      root: 'A',
      scaleId: 'harmonic_minor',
      voicing: 'seventh',
      octave: 3,
    });
    expect(harmonic.map((c) => c.symbol)).toEqual([
      'Am(maj7)',
      'Bm7b5',
      'Cmaj7#5',
      'Dm7',
      'E7',
      'Fmaj7',
      'G#dim7',
    ]);

    const melodic = getScaleDiatonicPreview({
      root: 'C',
      scaleId: 'melodic_minor',
      voicing: 'seventh',
      octave: 4,
    });
    expect(melodic.map((c) => c.symbol)).toEqual([
      'Cm(maj7)',
      'Dm7',
      'D#maj7#5',
      'F7',
      'G7',
      'Am7b5',
      'Bm7b5',
    ]);
  });
});
