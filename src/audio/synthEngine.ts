import { midiToFrequency } from '../music/scales';

export interface SynthParams {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  filterFrequency: number;
  filterQ: number;
  detuneCents: number;
  masterVolume: number;
  effectsEnabled: boolean;
  effectsMix: number;
}

export const DEFAULT_SYNTH_PARAMS: SynthParams = {
  attack: 0.045,
  decay: 0.25,
  sustain: 0.62,
  release: 0.42,
  filterFrequency: 1800,
  filterQ: 2.2,
  detuneCents: 6,
  masterVolume: 0.72,
  effectsEnabled: true,
  effectsMix: 0.26,
};

export const FILTER_MIN_HZ = 100;
export const FILTER_MAX_HZ = 14000;

interface ActiveVoice {
  midi: number;
  sawOsc: OscillatorNode;
  triOsc: OscillatorNode;
  sawGain: GainNode;
  triGain: GainNode;
  voiceGain: GainNode;
  releasing: boolean;
  stopTimer: number | null;
}

function createImpulseResponse(
  ctx: AudioContext,
  durationSec = 1.6,
  decayRate = 2.8
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decayRate);
      channelData[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

export class PolySynthEngine {
  private ctx: AudioContext | null = null;
  private voiceBus: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayDamping: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private voices = new Map<number, ActiveVoice>();
  private params: SynthParams = { ...DEFAULT_SYNTH_PARAMS };

  get isStarted(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  get state(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  get currentParams(): SynthParams {
    return { ...this.params };
  }

  async start(): Promise<AudioContextState> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }

    if (this.ctx.state !== 'running') {
      await this.ctx.resume();
    }

    return this.ctx.state;
  }

  private setupGraph(ctx: AudioContext): void {
    this.voiceBus = ctx.createGain();
    this.voiceBus.gain.value = 0.28;

    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = this.params.filterFrequency;
    this.filterNode.Q.value = this.params.filterQ;

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = this.params.effectsEnabled ? this.params.effectsMix : 0;

    // Warm damped stereo delay + light algorithmic reverb
    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.27;

    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.28;

    this.delayDamping = ctx.createBiquadFilter();
    this.delayDamping.type = 'lowpass';
    this.delayDamping.frequency.value = 2400;

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = createImpulseResponse(ctx, 1.5, 2.7);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.18;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.params.masterVolume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;

    // Routing: voices -> filter -> dry -> compressor -> master -> analyser -> out
    this.voiceBus.connect(this.filterNode);
    this.filterNode.connect(this.dryGain);
    this.dryGain.connect(this.compressor);

    // Parallel FX send: filter -> delay & reverb -> wetGain -> compressor
    this.filterNode.connect(this.delayNode);
    this.delayNode.connect(this.delayDamping);
    this.delayDamping.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayDamping.connect(this.wetGain);

    this.filterNode.connect(this.convolver);
    this.convolver.connect(this.wetGain);

    this.wetGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);
  }

  /**
   * Smoothly sweeps the lowpass filter using exponential target settling (no zipper noise).
   */
  setFilterFrequency(hz: number): void {
    const clamped = Math.max(FILTER_MIN_HZ, Math.min(FILTER_MAX_HZ, hz));
    this.params.filterFrequency = clamped;
    if (this.ctx && this.filterNode) {
      const now = this.ctx.currentTime;
      this.filterNode.frequency.setTargetAtTime(clamped, now, 0.032);
    }
  }

  setFilterQ(q: number): void {
    const clamped = Math.max(0.7, Math.min(15, q));
    this.params.filterQ = clamped;
    if (this.ctx && this.filterNode) {
      this.filterNode.Q.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
    }
  }

  setMasterVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.params.masterVolume = clamped;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.025);
    }
  }

  setEffects(enabled: boolean, mix?: number): void {
    this.params.effectsEnabled = enabled;
    if (mix !== undefined) {
      this.params.effectsMix = Math.max(0, Math.min(0.85, mix));
    }
    if (this.ctx && this.wetGain) {
      const target = this.params.effectsEnabled ? this.params.effectsMix : 0;
      this.wetGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  /**
   * Re-voices the currently active chord smoothly:
   * - Keeps voices whose MIDI pitch remains in `midiNotes`
   * - Releases voices no longer in `midiNotes`
   * - Attacks newly introduced MIDI notes
   */
  setChord(midiNotes: number[]): void {
    if (!this.ctx || !this.voiceBus || this.ctx.state !== 'running') {
      return;
    }

    const desired = new Set(midiNotes);

    for (const [midi, voice] of this.voices.entries()) {
      if (!desired.has(midi) && !voice.releasing) {
        this.releaseVoice(midi, voice);
      }
    }

    for (const midi of desired) {
      const existing = this.voices.get(midi);
      if (existing && !existing.releasing) {
        continue;
      }
      if (existing && existing.releasing) {
        this.disposeVoiceImmediately(existing);
        this.voices.delete(midi);
      }
      this.triggerVoice(midi);
    }
  }

  releaseAll(): void {
    if (!this.ctx) return;
    for (const [midi, voice] of this.voices.entries()) {
      if (!voice.releasing) {
        this.releaseVoice(midi, voice);
      }
    }
  }

  private triggerVoice(midi: number): void {
    if (!this.ctx || !this.voiceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const { attack, decay, sustain, detuneCents } = this.params;

    const sawOsc = ctx.createOscillator();
    sawOsc.type = 'sawtooth';
    sawOsc.frequency.setValueAtTime(freq, now);
    sawOsc.detune.setValueAtTime(-detuneCents, now);

    const triOsc = ctx.createOscillator();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(freq, now);
    triOsc.detune.setValueAtTime(detuneCents, now);

    const sawGain = ctx.createGain();
    sawGain.gain.value = 0.45;

    const triGain = ctx.createGain();
    triGain.gain.value = 0.65;

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(1.0, now + Math.max(0.008, attack));
    voiceGain.gain.setTargetAtTime(Math.max(0.01, sustain), now + attack, Math.max(0.02, decay / 3));

    sawOsc.connect(sawGain);
    triOsc.connect(triGain);
    sawGain.connect(voiceGain);
    triGain.connect(voiceGain);
    voiceGain.connect(this.voiceBus);

    sawOsc.start(now);
    triOsc.start(now);

    this.voices.set(midi, {
      midi,
      sawOsc,
      triOsc,
      sawGain,
      triGain,
      voiceGain,
      releasing: false,
      stopTimer: null,
    });
  }

  private releaseVoice(midi: number, voice: ActiveVoice): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const releaseSec = Math.max(0.03, this.params.release);

    voice.releasing = true;
    const g = voice.voiceGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.exponentialRampToValueAtTime(0.0001, now + releaseSec);

    const stopAt = now + releaseSec + 0.03;
    try {
      voice.sawOsc.stop(stopAt);
      voice.triOsc.stop(stopAt);
    } catch {
      // Oscillator already stopped
    }

    voice.stopTimer = window.setTimeout(() => {
      this.cleanupVoiceNodes(voice);
      if (this.voices.get(midi) === voice) {
        this.voices.delete(midi);
      }
    }, (releaseSec + 0.08) * 1000);
  }

  private disposeVoiceImmediately(voice: ActiveVoice): void {
    if (voice.stopTimer !== null) {
      window.clearTimeout(voice.stopTimer);
      voice.stopTimer = null;
    }
    try {
      voice.sawOsc.stop();
      voice.triOsc.stop();
    } catch {
      // ignore
    }
    this.cleanupVoiceNodes(voice);
  }

  private cleanupVoiceNodes(voice: ActiveVoice): void {
    try {
      voice.sawOsc.disconnect();
      voice.triOsc.disconnect();
      voice.sawGain.disconnect();
      voice.triGain.disconnect();
      voice.voiceGain.disconnect();
    } catch {
      // ignore
    }
  }

  getCurrentTime(): number | null {
    return this.ctx && this.ctx.state === 'running' ? this.ctx.currentTime : null;
  }

  /**
   * Schedules a single crisp note (used by the arpeggiator) routed through
   * the shared lowpass filter, resonance, and spatial FX chain.
   */
  triggerTimedNote(midi: number, startTime: number, durationSec: number): void {
    if (!this.ctx || !this.voiceBus || this.ctx.state !== 'running') {
      return;
    }

    const ctx = this.ctx;
    const freq = midiToFrequency(midi);
    const { detuneCents } = this.params;
    const attack = 0.012;
    const release = Math.min(0.14, Math.max(0.035, durationSec * 0.45));
    const gateEnd = startTime + Math.max(0.04, durationSec * 0.72);
    const stopAt = gateEnd + release + 0.02;

    const sawOsc = ctx.createOscillator();
    sawOsc.type = 'sawtooth';
    sawOsc.frequency.setValueAtTime(freq, startTime);
    sawOsc.detune.setValueAtTime(-detuneCents, startTime);

    const triOsc = ctx.createOscillator();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(freq, startTime);
    triOsc.detune.setValueAtTime(detuneCents, startTime);

    const sawGain = ctx.createGain();
    sawGain.gain.value = 0.5;

    const triGain = ctx.createGain();
    triGain.gain.value = 0.65;

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.linearRampToValueAtTime(0.95, startTime + attack);
    voiceGain.gain.setTargetAtTime(0.55, startTime + attack, 0.04);
    voiceGain.gain.setValueAtTime(0.55, gateEnd);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, gateEnd + release);

    sawOsc.connect(sawGain);
    triOsc.connect(triGain);
    sawGain.connect(voiceGain);
    triGain.connect(voiceGain);
    voiceGain.connect(this.voiceBus);

    sawOsc.start(startTime);
    triOsc.start(startTime);
    sawOsc.stop(stopAt);
    triOsc.stop(stopAt);

    sawOsc.onended = () => {
      try {
        sawOsc.disconnect();
        triOsc.disconnect();
        sawGain.disconnect();
        triGain.disconnect();
        voiceGain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isStarted) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  dispose(): void {
    for (const voice of this.voices.values()) {
      this.disposeVoiceImmediately(voice);
    }
    this.voices.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
