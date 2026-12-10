import { FILTER_MAX_HZ, FILTER_MIN_HZ } from '../audio/synthEngine';
import { FILTER_Q_MAX, FILTER_Q_MIN } from '../vision/handTracker';

export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export const MIDI_CC_CUTOFF = 74;
export const MIDI_CC_RESONANCE = 71;

export function mapCutoffToMidiCC(hz: number): number {
  const clamped = Math.max(FILTER_MIN_HZ, Math.min(FILTER_MAX_HZ, hz));
  const norm =
    Math.log(clamped / FILTER_MIN_HZ) / Math.log(FILTER_MAX_HZ / FILTER_MIN_HZ);
  return Math.max(0, Math.min(127, Math.round(norm * 127)));
}

export function mapResonanceToMidiCC(q: number): number {
  const clamped = Math.max(FILTER_Q_MIN, Math.min(FILTER_Q_MAX, q));
  const norm = (clamped - FILTER_Q_MIN) / (FILTER_Q_MAX - FILTER_Q_MIN);
  return Math.max(0, Math.min(127, Math.round(norm * 127)));
}

export function clampMidiByte(value: number): number {
  return Math.max(0, Math.min(127, Math.round(value)));
}

/**
 * Web MIDI API output engine for sending chords, arpeggiator notes, and
 * smoothed filter CCs (CC 74 Cutoff, CC 71 Resonance) to any external DAW.
 */
export class MidiOutService {
  private access: MIDIAccess | null = null;
  private enabled = false;
  private selectedPortId: string | null = null;
  private channel = 1; // 1..16

  private activeNotes = new Set<number>();
  private noteOffTimers = new Map<number, number>();
  private lastCcSentValue = new Map<number, number>();
  private lastCcSentAt = new Map<number, number>();
  private portsListener: ((ports: MidiPortInfo[]) => void) | null = null;

  private readonly ccThrottleMs = 28;

  get isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.requestMIDIAccess === 'function'
    );
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  getSelectedPortId(): string | null {
    return this.selectedPortId;
  }

  getChannel(): number {
    return this.channel;
  }

  onPortsChange(cb: ((ports: MidiPortInfo[]) => void) | null): void {
    this.portsListener = cb;
  }

  async connect(): Promise<MidiPortInfo[]> {
    if (!this.isSupported) {
      throw new Error('Web MIDI API no es compatible con este navegador.');
    }

    if (!this.access) {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        const ports = this.getOutputPorts();
        if (this.selectedPortId && !ports.some((p) => p.id === this.selectedPortId)) {
          this.releaseAllNotes();
          this.selectedPortId = ports[0]?.id ?? null;
        } else if (!this.selectedPortId && ports.length > 0) {
          this.selectedPortId = ports[0].id;
        }
        this.portsListener?.(ports);
      };
    }

    const ports = this.getOutputPorts();
    if (!this.selectedPortId && ports.length > 0) {
      this.selectedPortId = ports[0].id;
    }
    return ports;
  }

  getOutputPorts(): MidiPortInfo[] {
    if (!this.access) return [];
    const list: MidiPortInfo[] = [];
    this.access.outputs.forEach((output) => {
      list.push({
        id: output.id,
        name: output.name || `MIDI Output ${output.id}`,
        manufacturer: output.manufacturer || '',
      });
    });
    return list;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled && !enabled) {
      this.releaseAllNotes();
    }
    this.enabled = enabled;
    if (enabled) {
      this.lastCcSentValue.clear();
      this.lastCcSentAt.clear();
    }
  }

  setPortId(portId: string | null): void {
    if (portId === this.selectedPortId) return;
    if (this.activeNotes.size > 0) {
      this.releaseAllNotes();
    }
    this.selectedPortId = portId;
    this.lastCcSentValue.clear();
  }

  setChannel(channel: number): void {
    const next = Math.max(1, Math.min(16, Math.round(channel)));
    if (next === this.channel) return;
    if (this.activeNotes.size > 0) {
      this.releaseAllNotes();
    }
    this.channel = next;
    this.lastCcSentValue.clear();
  }

  private getActiveOutput(): MIDIOutput | null {
    if (!this.enabled || !this.access || !this.selectedPortId) return null;
    return this.access.outputs.get(this.selectedPortId) ?? null;
  }

  private sendRaw(bytes: number[]): void {
    const output = this.getActiveOutput();
    if (!output) return;
    try {
      output.send(bytes);
    } catch {
      // Ignore transient disconnected port errors
    }
  }

  private sendNoteOn(midi: number, velocity = 100): void {
    const note = clampMidiByte(midi);
    const vel = clampMidiByte(velocity);
    const ch = this.channel - 1;
    this.sendRaw([0x90 | ch, note, vel]);
    this.activeNotes.add(note);
  }

  private sendNoteOff(midi: number): void {
    const note = clampMidiByte(midi);
    const ch = this.channel - 1;
    this.sendRaw([0x80 | ch, note, 0]);
    this.activeNotes.delete(note);
  }

  /**
   * Synchronizes sustained chord voices cleanly: sends Note Off for notes leaving
   * the chord and Note On for newly introduced notes.
   */
  setChordNotes(midiNotes: number[], velocity = 98): void {
    if (!this.enabled) return;
    const desired = new Set(midiNotes.map(clampMidiByte));

    for (const active of Array.from(this.activeNotes)) {
      if (!desired.has(active)) {
        this.clearNoteTimer(active);
        this.sendNoteOff(active);
      }
    }

    for (const note of desired) {
      if (!this.activeNotes.has(note)) {
        this.sendNoteOn(note, velocity);
      }
    }
  }

  /**
   * Triggers a single arpeggiated MIDI note with automatic scheduled Note Off.
   */
  triggerArpNote(midi: number, durationMs: number, velocity = 106): void {
    if (!this.enabled) return;
    const note = clampMidiByte(midi);

    // Ensure clean re-trigger if same note repeats
    if (this.activeNotes.has(note)) {
      this.clearNoteTimer(note);
      this.sendNoteOff(note);
    }

    this.sendNoteOn(note, velocity);

    const gateMs = Math.max(30, Math.round(durationMs * 0.78));
    const timer = globalThis.setTimeout(() => {
      this.noteOffTimers.delete(note);
      if (this.activeNotes.has(note)) {
        this.sendNoteOff(note);
      }
    }, gateMs);
    this.noteOffTimers.set(note, timer);
  }

  releaseAllNotes(): void {
    for (const timer of this.noteOffTimers.values()) {
      globalThis.clearTimeout(timer);
    }
    this.noteOffTimers.clear();

    const output = this.access && this.selectedPortId
      ? this.access.outputs.get(this.selectedPortId) ?? null
      : null;

    if (output) {
      const ch = this.channel - 1;
      for (const note of Array.from(this.activeNotes)) {
        try {
          output.send([0x80 | ch, note, 0]);
        } catch {
          // ignore
        }
      }
      // Also send All Notes Off CC 123 as DAW safety guard
      try {
        output.send([0xb0 | ch, 123, 0]);
      } catch {
        // ignore
      }
    }
    this.activeNotes.clear();
  }

  sendCutoffCC(hz: number, nowMs = performance.now()): void {
    this.sendCCThrottled(MIDI_CC_CUTOFF, mapCutoffToMidiCC(hz), nowMs);
  }

  sendResonanceCC(q: number, nowMs = performance.now()): void {
    this.sendCCThrottled(MIDI_CC_RESONANCE, mapResonanceToMidiCC(q), nowMs);
  }

  private sendCCThrottled(cc: number, value: number, nowMs: number): void {
    if (!this.enabled) return;
    const val = clampMidiByte(value);
    const prevVal = this.lastCcSentValue.get(cc);
    if (prevVal === val) return;

    const lastTime = this.lastCcSentAt.get(cc) ?? -Infinity;
    if (nowMs - lastTime < this.ccThrottleMs) return;

    const ch = this.channel - 1;
    this.sendRaw([0xb0 | ch, cc, val]);
    this.lastCcSentValue.set(cc, val);
    this.lastCcSentAt.set(cc, nowMs);
  }

  private clearNoteTimer(note: number): void {
    const existing = this.noteOffTimers.get(note);
    if (existing !== undefined) {
      globalThis.clearTimeout(existing);
      this.noteOffTimers.delete(note);
    }
  }

  dispose(): void {
    this.releaseAllNotes();
    if (this.access) {
      this.access.onstatechange = null;
      this.access = null;
    }
  }
}
