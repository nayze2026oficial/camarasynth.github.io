import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  FlipHorizontal2,
  HelpCircle,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildChord,
  getScaleDiatonicPreview,
  type BaseOctave,
  type ChordDegree,
  type InversionIndex,
  type RootNote,
  type ScaleId,
  type VoicingType,
} from './music/scales';
import {
  DEFAULT_SYNTH_PARAMS,
  FILTER_MAX_HZ,
  FILTER_MIN_HZ,
  PolySynthEngine,
} from './audio/synthEngine';
import {
  Arpeggiator,
  DEFAULT_ARP_CONFIG,
  resolveArpActive,
  type ArpConfig,
} from './audio/arpeggiator';
import {
  FILTER_Q_MAX,
  FILTER_Q_MIN,
  HandTrackerService,
  type HandSide,
  type TrackerFrameState,
} from './vision/handTracker';
import { MidiOutService, type MidiPortInfo } from './midi/midiOut';
import { CameraStage } from './components/CameraStage';
import {
  TheoryControls,
  type InversionControlMode,
} from './components/TheoryControls';
import { SynthRack } from './components/SynthRack';
import { ChordHud } from './components/ChordHud';
import { TutorialModal } from './components/TutorialModal';

const TUTORIAL_STORAGE_KEY = 'xoxo-synth-tutorial-seen';

export function App() {
  const synthRef = useRef<PolySynthEngine | null>(null);
  if (!synthRef.current) {
    synthRef.current = new PolySynthEngine();
  }
  const synth = synthRef.current;

  const arpRef = useRef<Arpeggiator | null>(null);
  if (!arpRef.current) {
    arpRef.current = new Arpeggiator(synth);
  }
  const arp = arpRef.current;

  const trackerRef = useRef<HandTrackerService | null>(null);
  if (!trackerRef.current) {
    trackerRef.current = new HandTrackerService();
  }
  const tracker = trackerRef.current;

  const midiRef = useRef<MidiOutService | null>(null);
  if (!midiRef.current) {
    midiRef.current = new MidiOutService();
  }
  const midi = midiRef.current;

  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Audio & Synth state
  const [audioStarted, setAudioStarted] = useState(false);
  const [localAudioEnabled, setLocalAudioEnabled] = useState(true);
  const [effectsEnabled, setEffectsEnabled] = useState(
    DEFAULT_SYNTH_PARAMS.effectsEnabled
  );
  const [effectsMix, setEffectsMix] = useState(DEFAULT_SYNTH_PARAMS.effectsMix);
  const [masterVolume, setMasterVolume] = useState(
    DEFAULT_SYNTH_PARAMS.masterVolume
  );
  const [manualFilterHz, setManualFilterHz] = useState<number | null>(null);
  const [manualFilterQ, setManualFilterQ] = useState<number | null>(null);

  // Web MIDI Out state
  const [midiSupported] = useState(() => midi.isSupported);
  const [midiEnabled, setMidiEnabled] = useState(false);
  const [midiPorts, setMidiPorts] = useState<MidiPortInfo[]>([]);
  const [midiPortId, setMidiPortId] = useState<string>('');
  const [midiChannel, setMidiChannel] = useState<number>(1);
  const [midiError, setMidiError] = useState<string | null>(null);

  // Arpeggiator state
  const [arpConfig, setArpConfig] = useState<ArpConfig>(DEFAULT_ARP_CONFIG);
  const [activeArpMidi, setActiveArpMidi] = useState<number | null>(null);

  // Music theory state
  const [root, setRoot] = useState<RootNote>('C');
  const [scaleId, setScaleId] = useState<ScaleId>('ionian');
  const [voicing, setVoicing] = useState<VoicingType>('seventh');
  const [octave, setOctave] = useState<BaseOctave>(4);
  const [inversionMode, setInversionMode] = useState<InversionControlMode>(0);

  // UI & Tutorial state
  const [showPanels, setShowPanels] = useState(true);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(() => {
    try {
      return !window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    } catch {
      return false;
    }
  });

  // Hand tracking & camera state
  const [primaryHandSide, setPrimaryHandSide] = useState<HandSide>('Right');
  const [mirrorVideo, setMirrorVideo] = useState(true);
  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [trackerState, setTrackerState] = useState<TrackerFrameState | null>(null);
  const [manualDegree, setManualDegree] = useState<ChordDegree | null>(null);

  const trackerOptionsRef = useRef({ primaryHandSide, mirrorVideo });
  trackerOptionsRef.current = { primaryHandSide, mirrorVideo };

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleStartAudio = useCallback(async () => {
    const state = await synth.start();
    setAudioStarted(state === 'running');
  }, [synth]);

  const handleToggleLocalAudio = useCallback(() => {
    setLocalAudioEnabled((prev) => {
      const next = !prev;
      if (!next) {
        synth.releaseAll();
      } else if (!synth.isStarted) {
        void synth.start().then((state) => setAudioStarted(state === 'running'));
      }
      return next;
    });
  }, [synth]);

  const handleToggleMidi = useCallback(async () => {
    if (!midiSupported) {
      setMidiError('Web MIDI API no disponible en este navegador.');
      return;
    }
    if (midiEnabled) {
      midi.setEnabled(false);
      setMidiEnabled(false);
      return;
    }
    try {
      const ports = await midi.connect();
      setMidiPorts(ports);
      setMidiPortId(midi.getSelectedPortId() ?? '');
      midi.setEnabled(true);
      setMidiEnabled(true);
      setMidiError(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Permiso MIDI denegado o no disponible.';
      setMidiError(msg);
      setMidiEnabled(false);
    }
  }, [midi, midiEnabled, midiSupported]);

  const handleChangeMidiPort = useCallback(
    (portId: string) => {
      midi.setPortId(portId || null);
      setMidiPortId(portId);
    },
    [midi]
  );

  const handleChangeMidiChannel = useCallback(
    (ch: number) => {
      midi.setChannel(ch);
      setMidiChannel(ch);
    },
    [midi]
  );

  const handleManualDegreePress = useCallback(
    (degree: ChordDegree | null) => {
      if (degree !== null && localAudioEnabled && !synth.isStarted) {
        void synth.start().then((state) => setAudioStarted(state === 'running'));
      }
      setManualDegree(degree);
    },
    [localAudioEnabled, synth]
  );

  const handleUpdateArp = useCallback((next: Partial<ArpConfig>) => {
    setArpConfig((prev) => ({ ...prev, ...next }));
  }, []);

  // Wire MIDI hot-plug port updates
  useEffect(() => {
    midi.onPortsChange((ports) => {
      setMidiPorts(ports);
      setMidiPortId(midi.getSelectedPortId() ?? '');
    });
    return () => {
      midi.onPortsChange(null);
    };
  }, [midi]);

  // Wire arpeggiator step highlight & MIDI Note On/Off callback
  useEffect(() => {
    arp.setOnStep((noteMidi, _stepIdx, stepDurationMs) => {
      setActiveArpMidi(noteMidi);
      if (midi.isEnabled) {
        midi.triggerArpNote(noteMidi, stepDurationMs);
      }
    });
    return () => {
      arp.setOnStep(null);
    };
  }, [arp, midi]);

  // Keyboard shortcuts 1..7 to audition chords cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 7) {
        handleManualDegreePress(n as ChordDegree);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 7) {
        setManualDegree((curr) => (curr === n ? null : curr));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleManualDegreePress]);

  // Camera + MediaPipe setup
  const startCameraAndModel = useCallback(async () => {
    setCameraStatus('loading');
    setCameraError(null);

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
          audio: false,
        }),
        tracker.init().then(() => setModelReady(true)),
      ]);

      const videoEl = videoRef.current;
      if (!videoEl) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      videoEl.srcObject = stream;
      await videoEl.play();
      setCameraStatus('ready');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo acceder a la cámara o inicializar MediaPipe.';
      setCameraError(message);
      setCameraStatus('error');
    }
  }, [tracker]);

  useEffect(() => {
    void startCameraAndModel();

    return () => {
      const videoEl = videoRef.current;
      const stream = videoEl?.srcObject as MediaStream | null;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      arp.dispose();
      tracker.dispose();
      synth.dispose();
      midi.dispose();
    };
  }, [startCameraAndModel, arp, tracker, synth, midi]);

  // Real-time MediaPipe animation loop
  useEffect(() => {
    if (cameraStatus !== 'ready' || !modelReady) return;
    let rafId = 0;

    const tick = () => {
      const videoEl = videoRef.current;
      if (videoEl) {
        const result = tracker.processVideoFrame(
          videoEl,
          performance.now(),
          trackerOptionsRef.current
        );
        if (result) {
          setTrackerState(result);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [cameraStatus, modelReady, tracker]);

  // Reset stabilizer when switching primary hand side
  useEffect(() => {
    tracker.resetStabilizer();
  }, [primaryHandSide, tracker]);

  // Compute active degree, inversion, filter cutoff & resonance (Secondary Hand exclusively)
  const activeDegree: ChordDegree | null =
    manualDegree ?? trackerState?.activeDegree ?? null;

  const activeInversion: InversionIndex = inversionMode;

  const effectiveFilterHz =
    manualFilterHz ??
    (trackerState?.secondaryHand
      ? trackerState.filterHz
      : DEFAULT_SYNTH_PARAMS.filterFrequency);

  const effectiveFilterQ =
    manualFilterQ ??
    (trackerState?.secondaryHand
      ? trackerState.filterQ
      : DEFAULT_SYNTH_PARAMS.filterQ);

  const activeChord = useMemo(() => {
    if (!activeDegree) return null;
    return buildChord({
      root,
      scaleId,
      degree: activeDegree,
      voicing,
      octave,
      inversion: activeInversion,
    });
  }, [activeDegree, root, scaleId, voicing, octave, activeInversion]);

  const diatonicPreview = useMemo(
    () => getScaleDiatonicPreview({ root, scaleId, voicing, octave }),
    [root, scaleId, voicing, octave]
  );

  const isFingerPlaying = trackerState?.isFingerPlaying ?? false;
  const fingerActivity = trackerState?.fingerActivity ?? 0;
  const isArpPlaying =
    Boolean(activeChord) && resolveArpActive(arpConfig.mode, isFingerPlaying);

  const canPlayLocal = audioStarted && localAudioEnabled;
  const canPlayAny = canPlayLocal || midiEnabled;
  const wasArpRef = useRef(false);

  // Sync arpeggiator config & local audio routing flag
  useEffect(() => {
    arp.updateConfig(arpConfig);
  }, [arpConfig, arp]);

  useEffect(() => {
    arp.setLocalAudioEnabled(canPlayLocal);
  }, [canPlayLocal, arp]);

  // Route chord notes to either poly pad or arpeggiator across Local Synth + MIDI Out
  const chordMidiKey = activeChord ? activeChord.midiNotes.join(',') : '';
  useEffect(() => {
    if (!canPlayAny) {
      arp.setPlayback(false, []);
      setActiveArpMidi(null);
      synth.releaseAll();
      midi.releaseAllNotes();
      wasArpRef.current = false;
      return;
    }

    if (isArpPlaying && activeChord) {
      synth.releaseAll();
      if (!wasArpRef.current && midiEnabled) {
        midi.setChordNotes([]);
      }
      wasArpRef.current = true;
      arp.setPlayback(true, activeChord.midiNotes);
    } else {
      wasArpRef.current = false;
      arp.setPlayback(false, []);
      setActiveArpMidi(null);
      if (activeChord) {
        if (canPlayLocal) {
          synth.setChord(activeChord.midiNotes);
        } else {
          synth.releaseAll();
        }
        if (midiEnabled) {
          midi.setChordNotes(activeChord.midiNotes);
        } else {
          midi.releaseAllNotes();
        }
      } else {
        synth.releaseAll();
        midi.releaseAllNotes();
      }
    }
  }, [
    canPlayAny,
    canPlayLocal,
    midiEnabled,
    isArpPlaying,
    chordMidiKey,
    activeChord,
    synth,
    arp,
    midi,
  ]);

  // Sync synth & MIDI CC filter cutoff (CC 74), resonance Q (CC 71) & FX parameters
  useEffect(() => {
    synth.setFilterFrequency(effectiveFilterHz);
    if (midiEnabled) {
      midi.sendCutoffCC(effectiveFilterHz);
    }
  }, [effectiveFilterHz, midiEnabled, midiPortId, midiChannel, synth, midi]);

  useEffect(() => {
    synth.setFilterQ(effectiveFilterQ);
    if (midiEnabled) {
      midi.sendResonanceCC(effectiveFilterQ);
    }
  }, [effectiveFilterQ, midiEnabled, midiPortId, midiChannel, synth, midi]);

  useEffect(() => {
    synth.setEffects(effectsEnabled, effectsMix);
  }, [effectsEnabled, effectsMix, synth]);

  useEffect(() => {
    synth.setMasterVolume(masterVolume);
  }, [masterVolume, synth]);

  const stableOrientation = trackerState?.stableOrientation ?? null;
  const orientationLabel =
    stableOrientation === 'palm'
      ? 'Palma · 1–5'
      : stableOrientation === 'back'
        ? 'Dorso · 6–7'
        : 'Sin mano';

  const filterLogPct = Math.round(
    (Math.log(effectiveFilterHz / FILTER_MIN_HZ) /
      Math.log(FILTER_MAX_HZ / FILTER_MIN_HZ)) *
      100
  );
  const resonancePct = Math.round(
    ((effectiveFilterQ - FILTER_Q_MIN) / (FILTER_Q_MAX - FILTER_Q_MIN)) * 100
  );

  return (
    <main className="fullscreen-stage">
      {/* Fullscreen Camera + Landmarks */}
      <CameraStage
        videoRef={videoRef}
        cameraStatus={cameraStatus}
        cameraError={cameraError}
        modelReady={modelReady}
        onRetryCamera={() => void startCameraAndModel()}
        trackerState={trackerState}
        primaryHandSide={primaryHandSide}
        mirrorVideo={mirrorVideo}
        effectiveFilterHz={effectiveFilterHz}
        effectiveFilterQ={effectiveFilterQ}
      />

      {/* Translucent Floating HUD */}
      <div className="hud-layer">
        {/* TOP ROW */}
        <div className="hud-row-top">
          <div className="hud-cluster">
            <div className="hud-pill hud-glass">
              <span className="brand-dot" />
              <span>XOXO // SYNTH</span>
            </div>

            <div className="hud-pill hud-glass">
              <span
                className={`hud-dot ${
                  stableOrientation === 'palm'
                    ? 'palm'
                    : stableOrientation === 'back'
                      ? 'back'
                      : ''
                }`}
              />
              <span>{orientationLabel}</span>
              {trackerState?.isOrientationDebouncing && (
                <span style={{ color: 'var(--primary-hand)' }}>· Rotando…</span>
              )}
            </div>

            <div className="pill-toggle" role="group" aria-label="Selector de mano principal">
              <span className="pill-toggle-label">Mano:</span>
              <button
                type="button"
                className={`pill-btn ${primaryHandSide === 'Right' ? 'active-coral' : ''}`}
                onClick={() => setPrimaryHandSide('Right')}
              >
                DER
              </button>
              <button
                type="button"
                className={`pill-btn ${primaryHandSide === 'Left' ? 'active-coral' : ''}`}
                onClick={() => setPrimaryHandSide('Left')}
              >
                IZQ
              </button>
            </div>

            <button
              type="button"
              className="btn-hud"
              onClick={() => setMirrorVideo((m) => !m)}
              title="Alternar modo espejo"
            >
              <FlipHorizontal2 size={14} />
              Espejo {mirrorVideo ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              className="btn-hud accent"
              onClick={() => setTutorialOpen(true)}
            >
              <HelpCircle size={15} />
              ? Tutorial
            </button>

            <button
              type="button"
              className="btn-hud"
              onClick={() => setShowPanels((s) => !s)}
              title="Mostrar u ocultar paneles laterales"
            >
              <SlidersHorizontal size={14} />
              {showPanels ? 'Ocultar HUD' : 'Controles'}
            </button>
          </div>

          <div className="hud-cluster" style={{ alignItems: 'flex-start' }}>
            <div className="hud-filter-box hud-glass">
              <div className="hud-meter-row">
                <div className="hud-filter-header">
                  <span>CUTOFF {manualFilterHz === null ? '(MANO 2)' : '(MAN)'}</span>
                  <span>{effectiveFilterHz} Hz</span>
                </div>
                <div className="filter-track">
                  <div
                    className="filter-fill"
                    style={{ width: `${Math.max(4, Math.min(100, filterLogPct))}%` }}
                  />
                </div>
              </div>

              <div className="hud-meter-row">
                <div className="hud-filter-header">
                  <span>RESONANCIA {manualFilterQ === null ? '(MANO 2)' : '(MAN)'}</span>
                  <span>Q {effectiveFilterQ.toFixed(1)}</span>
                </div>
                <div className="filter-track">
                  <div
                    className="resonance-fill"
                    style={{ width: `${Math.max(4, Math.min(100, resonancePct))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="hud-midi-box hud-glass" role="group" aria-label="Salida MIDI hacia DAW">
              <button
                type="button"
                className={`btn-hud ${midiEnabled ? 'active-lime' : ''}`}
                style={{ boxShadow: 'none', padding: '5px 10px' }}
                onClick={() => void handleToggleMidi()}
                title={
                  midiSupported
                    ? 'Activar o desactivar salida MIDI (Web MIDI API)'
                    : 'Web MIDI API no soportada en este navegador'
                }
              >
                <Cable size={14} />
                MIDI OUT {midiEnabled ? 'ON' : 'OFF'}
              </button>

              {midiEnabled && (
                <>
                  <select
                    className="hud-select"
                    value={midiPortId}
                    onChange={(e) => handleChangeMidiPort(e.target.value)}
                    aria-label="Puerto MIDI de destino"
                    disabled={midiPorts.length === 0}
                  >
                    {midiPorts.length === 0 ? (
                      <option value="">Sin puertos (IAC / loopMIDI)</option>
                    ) : (
                      midiPorts.map((port) => (
                        <option key={port.id} value={port.id}>
                          {port.name}
                        </option>
                      ))
                    )}
                  </select>

                  <select
                    className="hud-select"
                    value={midiChannel}
                    onChange={(e) => handleChangeMidiChannel(Number(e.target.value))}
                    aria-label="Canal MIDI"
                    style={{ maxWidth: 78 }}
                  >
                    {Array.from({ length: 16 }, (_, idx) => idx + 1).map((ch) => (
                      <option key={ch} value={ch}>
                        Ch {ch}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <button
                type="button"
                className={`btn-hud ${localAudioEnabled ? 'active-dark' : 'muted-pill'}`}
                style={{ boxShadow: 'none', padding: '5px 10px' }}
                onClick={handleToggleLocalAudio}
                title="Silenciar el sinte del navegador para escuchar solo tu DAW"
              >
                {localAudioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                Local Synth {localAudioEnabled ? 'ON' : 'OFF'}
              </button>

              {midiError && (
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    color: 'var(--primary-hand)',
                    paddingRight: 4,
                  }}
                >
                  {midiError}
                </span>
              )}
            </div>

            {localAudioEnabled && !audioStarted && (
              <button
                type="button"
                className="btn-audio"
                onClick={() => void handleStartAudio()}
              >
                <Volume2 size={16} /> Iniciar Audio
              </button>
            )}
          </div>
        </div>

        {/* BOTTOM ROW */}
        <div className="hud-row-bottom">
          {showPanels ? (
            <TheoryControls
              root={root}
              onChangeRoot={setRoot}
              scaleId={scaleId}
              onChangeScale={setScaleId}
              voicing={voicing}
              onChangeVoicing={(next) => {
                setVoicing(next);
                if (next === 'triad' && inversionMode === 3) {
                  setInversionMode(2);
                }
              }}
              octave={octave}
              onChangeOctave={setOctave}
              inversionMode={inversionMode}
              onChangeInversionMode={setInversionMode}
              effectiveInversion={activeInversion}
            />
          ) : (
            <div />
          )}

          <ChordHud
            activeChord={activeChord}
            activeDegree={activeDegree}
            activeInversion={activeInversion}
            arpMode={arpConfig.mode}
            isArpPlaying={isArpPlaying}
            isFingerPlaying={isFingerPlaying}
            activeArpMidi={activeArpMidi}
            diatonicPreview={diatonicPreview}
            manualDegree={manualDegree}
            onManualDegreePress={handleManualDegreePress}
            synth={synth}
            audioStarted={audioStarted}
          />

          {showPanels ? (
            <SynthRack
              arpConfig={arpConfig}
              isArpPlaying={isArpPlaying}
              isFingerPlaying={isFingerPlaying}
              fingerActivity={fingerActivity}
              onChangeArp={handleUpdateArp}
              effectsEnabled={effectsEnabled}
              onToggleEffects={setEffectsEnabled}
              effectsMix={effectsMix}
              onChangeEffectsMix={setEffectsMix}
              masterVolume={masterVolume}
              onChangeMasterVolume={setMasterVolume}
              manualFilterHz={manualFilterHz}
              effectiveFilterHz={effectiveFilterHz}
              onChangeManualFilterHz={setManualFilterHz}
              manualFilterQ={manualFilterQ}
              effectiveFilterQ={effectiveFilterQ}
              onChangeManualFilterQ={setManualFilterQ}
            />
          ) : (
            <div />
          )}
        </div>
      </div>

      {/* Interactive Tutorial Modal */}
      <TutorialModal
        isOpen={tutorialOpen}
        onClose={handleCloseTutorial}
        primaryHandSide={primaryHandSide}
        root={root}
        scaleId={scaleId}
        voicing={voicing}
        diatonicPreview={diatonicPreview}
        activeDegree={activeDegree}
      />
    </main>
  );
}

export default App;
