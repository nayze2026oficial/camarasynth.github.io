export const ROOT_NOTES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export type RootNote = (typeof ROOT_NOTES)[number];

export type ScaleId =
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian'
  | 'harmonic_minor'
  | 'melodic_minor';

export interface ScaleDefinition {
  id: ScaleId;
  name: string;
  shortName: string;
  category: 'Modos Griegos' | 'Escalas Menores';
  intervals: readonly [number, number, number, number, number, number, number];
  formulaLabel: string;
}

export const SCALES: readonly ScaleDefinition[] = [
  {
    id: 'ionian',
    name: 'Jónico (Mayor)',
    shortName: 'Jónico',
    category: 'Modos Griegos',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    formulaLabel: '1  2  3  4  5  6  7',
  },
  {
    id: 'dorian',
    name: 'Dórico',
    shortName: 'Dórico',
    category: 'Modos Griegos',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    formulaLabel: '1  2  b3  4  5  6  b7',
  },
  {
    id: 'phrygian',
    name: 'Frigio',
    shortName: 'Frigio',
    category: 'Modos Griegos',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    formulaLabel: '1  b2  b3  4  5  b6  b7',
  },
  {
    id: 'lydian',
    name: 'Lidio',
    shortName: 'Lidio',
    category: 'Modos Griegos',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    formulaLabel: '1  2  3  #4  5  6  7',
  },
  {
    id: 'mixolydian',
    name: 'Mixolidio',
    shortName: 'Mixolidio',
    category: 'Modos Griegos',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    formulaLabel: '1  2  3  4  5  6  b7',
  },
  {
    id: 'aeolian',
    name: 'Eólico (Menor Natural)',
    shortName: 'Eólico',
    category: 'Modos Griegos',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    formulaLabel: '1  2  b3  4  5  b6  b7',
  },
  {
    id: 'locrian',
    name: 'Locrio',
    shortName: 'Locrio',
    category: 'Modos Griegos',
    intervals: [0, 1, 3, 5, 6, 8, 10],
    formulaLabel: '1  b2  b3  4  b5  b6  b7',
  },
  {
    id: 'harmonic_minor',
    name: 'Menor Armónica',
    shortName: 'M. Armónica',
    category: 'Escalas Menores',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    formulaLabel: '1  2  b3  4  5  b6  7',
  },
  {
    id: 'melodic_minor',
    name: 'Menor Melódica',
    shortName: 'M. Melódica',
    category: 'Escalas Menores',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    formulaLabel: '1  2  b3  4  5  6  7',
  },
] as const;

export type VoicingType = 'triad' | 'seventh';
export type BaseOctave = 3 | 4;
export type ChordDegree = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type InversionIndex = 0 | 1 | 2 | 3;

export interface ChordInfo {
  degree: ChordDegree;
  symbol: string;
  roman: string;
  qualityName: string;
  inversion: InversionIndex;
  requestedInversion: InversionIndex;
  inversionLabel: string;
  midiNotes: number[];
  frequencies: number[];
  noteNames: string[];
  noteNamesWithOctave: string[];
}

const INVERSION_LABELS: Record<InversionIndex, string> = {
  0: 'Root Position',
  1: '1st Inv',
  2: '2nd Inv',
  3: '3rd Inv',
};

const DEGREE_ACCIDENTAL_ROMAN: readonly string[] = [
  'I',
  'bII',
  'II',
  'bIII',
  'III',
  'IV',
  '#IV',
  'V',
  'bVI',
  'VI',
  'bVII',
  'VII',
];

export function getScaleById(scaleId: ScaleId): ScaleDefinition {
  return SCALES.find((s) => s.id === scaleId) ?? SCALES[0];
}

export function rootNoteToIndex(root: RootNote): number {
  return ROOT_NOTES.indexOf(root);
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number, includeOctave = true): string {
  const noteIndex = ((midi % 12) + 12) % 12;
  const name = ROOT_NOTES[noteIndex];
  if (!includeOctave) return name;
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

interface QualityDescriptor {
  symbolSuffix: string;
  romanSuffix: string;
  lowercaseRoman: boolean;
  qualityName: string;
}

function describeChordQuality(
  intervalsFromChordRoot: number[],
  voicing: VoicingType
): QualityDescriptor {
  const key = intervalsFromChordRoot.join(',');

  if (voicing === 'triad') {
    switch (key) {
      case '0,4,7':
        return {
          symbolSuffix: '',
          romanSuffix: '',
          lowercaseRoman: false,
          qualityName: 'Mayor',
        };
      case '0,3,7':
        return {
          symbolSuffix: 'm',
          romanSuffix: '',
          lowercaseRoman: true,
          qualityName: 'Menor',
        };
      case '0,3,6':
        return {
          symbolSuffix: 'dim',
          romanSuffix: '°',
          lowercaseRoman: true,
          qualityName: 'Disminuido',
        };
      case '0,4,8':
        return {
          symbolSuffix: 'aug',
          romanSuffix: '+',
          lowercaseRoman: false,
          qualityName: 'Aumentado',
        };
    }
  } else {
    switch (key) {
      case '0,4,7,11':
        return {
          symbolSuffix: 'maj7',
          romanSuffix: 'maj7',
          lowercaseRoman: false,
          qualityName: 'Mayor 7ª',
        };
      case '0,3,7,10':
        return {
          symbolSuffix: 'm7',
          romanSuffix: '7',
          lowercaseRoman: true,
          qualityName: 'Menor 7ª',
        };
      case '0,4,7,10':
        return {
          symbolSuffix: '7',
          romanSuffix: '7',
          lowercaseRoman: false,
          qualityName: 'Dominante 7ª',
        };
      case '0,3,6,10':
        return {
          symbolSuffix: 'm7b5',
          romanSuffix: 'ø7',
          lowercaseRoman: true,
          qualityName: 'Semidisminuido',
        };
      case '0,3,6,9':
        return {
          symbolSuffix: 'dim7',
          romanSuffix: '°7',
          lowercaseRoman: true,
          qualityName: 'Disminuido 7ª',
        };
      case '0,3,7,11':
        return {
          symbolSuffix: 'm(maj7)',
          romanSuffix: '(maj7)',
          lowercaseRoman: true,
          qualityName: 'Menor Maj7',
        };
      case '0,4,8,11':
        return {
          symbolSuffix: 'maj7#5',
          romanSuffix: '+maj7',
          lowercaseRoman: false,
          qualityName: 'Aumentado Maj7',
        };
      case '0,4,8,10':
        return {
          symbolSuffix: '7#5',
          romanSuffix: '+7',
          lowercaseRoman: false,
          qualityName: 'Aumentado 7ª',
        };
    }
  }

  return {
    symbolSuffix: '',
    romanSuffix: '',
    lowercaseRoman: false,
    qualityName: 'Acorde',
  };
}

function formatRomanNumeral(semitoneFromTonic: number, quality: QualityDescriptor): string {
  const base = DEGREE_ACCIDENTAL_ROMAN[((semitoneFromTonic % 12) + 12) % 12];
  if (!quality.lowercaseRoman) {
    return `${base}${quality.romanSuffix}`;
  }
  const lowered = base.replace(/[IV]+/g, (match) => match.toLowerCase());
  return `${lowered}${quality.romanSuffix}`;
}

/**
 * Builds a diatonic chord for a given scale, root, degree (1-7), voicing, octave, and inversion.
 */
export function buildChord(params: {
  root: RootNote;
  scaleId: ScaleId;
  degree: ChordDegree;
  voicing: VoicingType;
  octave: BaseOctave;
  inversion: InversionIndex;
}): ChordInfo {
  const { root, scaleId, degree, voicing, octave, inversion } = params;
  const scale = getScaleById(scaleId);
  const rootPitchClass = rootNoteToIndex(root);
  const baseMidiC = (octave + 1) * 12; // C3 = 48, C4 = 60
  const tonicMidi = baseMidiC + rootPitchClass;

  const degreeIdx = degree - 1;
  const steps = voicing === 'seventh' ? [0, 2, 4, 6] : [0, 2, 4];

  const rawMidiNotes: number[] = [];
  const intervalsFromChordRoot: number[] = [];
  const degreeSemitone = scale.intervals[degreeIdx];

  for (const stepOffset of steps) {
    const targetScaleIndex = degreeIdx + stepOffset;
    const octaveWrap = Math.floor(targetScaleIndex / 7);
    const wrappedDegree = targetScaleIndex % 7;
    const scaleInterval = scale.intervals[wrappedDegree] + octaveWrap * 12;

    rawMidiNotes.push(tonicMidi + scaleInterval);
    intervalsFromChordRoot.push(scaleInterval - degreeSemitone);
  }

  const maxInversion = (rawMidiNotes.length - 1) as InversionIndex;
  const effectiveInversion = Math.min(inversion, maxInversion) as InversionIndex;

  // Apply inversion by raising the lowest `effectiveInversion` voices by one octave
  const invertedMidi = [...rawMidiNotes];
  for (let i = 0; i < effectiveInversion; i++) {
    const shifted = invertedMidi.shift();
    if (shifted !== undefined) {
      invertedMidi.push(shifted + 12);
    }
  }

  const chordRootName = ROOT_NOTES[(rootPitchClass + degreeSemitone) % 12];
  const quality = describeChordQuality(intervalsFromChordRoot, voicing);
  const symbol = `${chordRootName}${quality.symbolSuffix}`;
  const roman = formatRomanNumeral(degreeSemitone, quality);

  return {
    degree,
    symbol,
    roman,
    qualityName: quality.qualityName,
    inversion: effectiveInversion,
    requestedInversion: inversion,
    inversionLabel: INVERSION_LABELS[effectiveInversion],
    midiNotes: invertedMidi,
    frequencies: invertedMidi.map(midiToFrequency),
    noteNames: invertedMidi.map((m) => midiToNoteName(m, false)),
    noteNamesWithOctave: invertedMidi.map((m) => midiToNoteName(m, true)),
  };
}

export function getScaleDiatonicPreview(params: {
  root: RootNote;
  scaleId: ScaleId;
  voicing: VoicingType;
  octave: BaseOctave;
}): ChordInfo[] {
  const degrees: ChordDegree[] = [1, 2, 3, 4, 5, 6, 7];
  return degrees.map((degree) =>
    buildChord({
      ...params,
      degree,
      inversion: 0,
    })
  );
}
