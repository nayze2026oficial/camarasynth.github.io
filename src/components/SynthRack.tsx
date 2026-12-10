import { FILTER_MAX_HZ, FILTER_MIN_HZ } from '../audio/synthEngine';
import type {
  ArpConfig,
  ArpMode,
  ArpPattern,
  ArpSubdivision,
} from '../audio/arpeggiator';
import { FILTER_Q_MAX, FILTER_Q_MIN } from '../vision/handTracker';

interface SynthRackProps {
  arpConfig: ArpConfig;
  isArpPlaying: boolean;
  isFingerPlaying: boolean;
  fingerActivity: number;
  onChangeArp: (next: Partial<ArpConfig>) => void;
  effectsEnabled: boolean;
  onToggleEffects: (enabled: boolean) => void;
  effectsMix: number;
  onChangeEffectsMix: (mix: number) => void;
  masterVolume: number;
  onChangeMasterVolume: (vol: number) => void;
  manualFilterHz: number | null;
  effectiveFilterHz: number;
  onChangeManualFilterHz: (hz: number | null) => void;
  manualFilterQ: number | null;
  effectiveFilterQ: number;
  onChangeManualFilterQ: (q: number | null) => void;
}

const ARP_MODES: Array<{ id: ArpMode; label: string }> = [
  { id: 'auto', label: 'Auto (Dedos)' },
  { id: 'always', label: 'Always On' },
  { id: 'off', label: 'Off' },
];

const ARP_PATTERNS: Array<{ id: ArpPattern; label: string }> = [
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'up-down', label: 'Up-Dn' },
  { id: 'random', label: 'Rand' },
];

export function SynthRack({
  arpConfig,
  isArpPlaying,
  isFingerPlaying,
  fingerActivity,
  onChangeArp,
  effectsEnabled,
  onToggleEffects,
  effectsMix,
  onChangeEffectsMix,
  masterVolume,
  onChangeMasterVolume,
  manualFilterHz,
  effectiveFilterHz,
  onChangeManualFilterHz,
  manualFilterQ,
  effectiveFilterQ,
  onChangeManualFilterQ,
}: SynthRackProps) {
  const arpStatusText =
    arpConfig.mode === 'off'
      ? 'CHORD HOLD · OFF'
      : isArpPlaying
        ? 'ARP ACTIVE'
        : isFingerPlaying
          ? 'ARP ACTIVE'
          : 'CHORD HOLD';

  return (
    <section className="hud-side-panel hud-glass" aria-label="Arpegiador y motor de síntesis">
      {/* Arpeggiator */}
      <div className="hud-panel-head">
        <span>Arpegiador</span>
        <span
          className="tag-arp"
          style={{
            background:
              arpConfig.mode === 'off'
                ? 'rgba(22, 22, 20, 0.1)'
                : isArpPlaying
                  ? 'var(--lime)'
                  : 'rgba(255, 255, 255, 0.75)',
            fontSize: '0.62rem',
          }}
        >
          {arpStatusText}
        </span>
      </div>

      {/* 3-Mode Selector */}
      <div className="pill-toggle" style={{ width: '100%', justifyContent: 'space-between' }}>
        {ARP_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`pill-btn ${
              arpConfig.mode === m.id
                ? m.id === 'off'
                  ? 'active'
                  : 'active-coral'
                : ''
            }`}
            style={{ flex: 1, fontSize: '0.69rem', padding: '5px 6px' }}
            onClick={() => onChangeArp({ mode: m.id })}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Live Finger Motion Meter */}
      <div className="hud-meter-row">
        <div className="control-label-row">
          <span>Actividad de tecleo</span>
          <strong>{Math.round(fingerActivity * 100)}%</strong>
        </div>
        <div className="filter-track" style={{ height: 5 }}>
          <div
            className="resonance-fill"
            style={{ width: `${Math.max(3, Math.round(fingerActivity * 100))}%` }}
          />
        </div>
      </div>

      <div className="arp-pattern-row" role="group" aria-label="Patrón de arpegio">
        {ARP_PATTERNS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`chip-btn ${arpConfig.pattern === p.id ? 'active' : ''}`}
            onClick={() => onChangeArp({ pattern: p.id })}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="dual-row" style={{ alignItems: 'center' }}>
        <div>
          <div className="control-label-row">
            <span>BPM</span>
            <strong>{arpConfig.bpm}</strong>
          </div>
          <input
            type="range"
            className="slider-input"
            min={80}
            max={180}
            step={2}
            value={arpConfig.bpm}
            onChange={(e) => onChangeArp({ bpm: Number(e.target.value) })}
            aria-label="Velocidad BPM del arpegiador"
          />
        </div>

        <div className="pill-toggle" style={{ justifyContent: 'space-between', width: '100%' }}>
          {(['8n', '16n'] as ArpSubdivision[]).map((sub) => (
            <button
              key={sub}
              type="button"
              className={`pill-btn ${arpConfig.subdivision === sub ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => onChangeArp({ subdivision: sub })}
            >
              {sub === '8n' ? '1/8' : '1/16'}
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Resonance quick overrides */}
      <div className="dual-row">
        <div>
          <div className="control-label-row">
            <span>Cutoff {manualFilterHz === null ? 'Mano 2' : 'Manual'}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <strong>{effectiveFilterHz}</strong>
              {manualFilterHz !== null && (
                <button
                  type="button"
                  className="chip-btn"
                  style={{ padding: '1px 5px', fontSize: '0.62rem' }}
                  onClick={() => onChangeManualFilterHz(null)}
                >
                  Auto
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            className="slider-input"
            min={FILTER_MIN_HZ}
            max={FILTER_MAX_HZ}
            step={10}
            value={effectiveFilterHz}
            onChange={(e) => onChangeManualFilterHz(Number(e.target.value))}
            aria-label="Corte manual del filtro"
          />
        </div>

        <div>
          <div className="control-label-row">
            <span>Res Q {manualFilterQ === null ? 'Mano 2' : 'Manual'}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <strong>{effectiveFilterQ.toFixed(1)}</strong>
              {manualFilterQ !== null && (
                <button
                  type="button"
                  className="chip-btn"
                  style={{ padding: '1px 5px', fontSize: '0.62rem' }}
                  onClick={() => onChangeManualFilterQ(null)}
                >
                  Auto
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            className="slider-input"
            min={FILTER_Q_MIN}
            max={FILTER_Q_MAX}
            step={0.1}
            value={effectiveFilterQ}
            onChange={(e) => onChangeManualFilterQ(Number(e.target.value))}
            aria-label="Resonancia manual del filtro"
          />
        </div>
      </div>

      {/* FX + Volume */}
      <div className="dual-row" style={{ alignItems: 'center' }}>
        <div>
          <div className="control-label-row">
            <span>Delay/Rev</span>
            <button
              type="button"
              className={`chip-btn ${effectsEnabled ? 'active' : ''}`}
              style={{ padding: '1px 7px', fontSize: '0.66rem' }}
              onClick={() => onToggleEffects(!effectsEnabled)}
            >
              {effectsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <input
            type="range"
            className="slider-input"
            min={0}
            max={0.75}
            step={0.02}
            disabled={!effectsEnabled}
            value={effectsMix}
            onChange={(e) => onChangeEffectsMix(Number(e.target.value))}
            aria-label="Mezcla de delay y reverb"
          />
        </div>

        <div>
          <div className="control-label-row">
            <span>Master</span>
            <strong>{Math.round(masterVolume * 100)}%</strong>
          </div>
          <input
            type="range"
            className="slider-input"
            min={0}
            max={1}
            step={0.02}
            value={masterVolume}
            onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
            aria-label="Volumen maestro"
          />
        </div>
      </div>
    </section>
  );
}
