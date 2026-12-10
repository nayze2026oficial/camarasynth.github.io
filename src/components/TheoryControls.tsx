import {
  ROOT_NOTES,
  SCALES,
  getScaleById,
  type BaseOctave,
  type InversionIndex,
  type RootNote,
  type ScaleId,
  type VoicingType,
} from '../music/scales';

export type InversionControlMode = InversionIndex;

interface TheoryControlsProps {
  root: RootNote;
  onChangeRoot: (root: RootNote) => void;
  scaleId: ScaleId;
  onChangeScale: (scaleId: ScaleId) => void;
  voicing: VoicingType;
  onChangeVoicing: (voicing: VoicingType) => void;
  octave: BaseOctave;
  onChangeOctave: (octave: BaseOctave) => void;
  inversionMode: InversionControlMode;
  onChangeInversionMode: (mode: InversionControlMode) => void;
  effectiveInversion: InversionIndex;
}

export function TheoryControls({
  root,
  onChangeRoot,
  scaleId,
  onChangeScale,
  voicing,
  onChangeVoicing,
  octave,
  onChangeOctave,
  inversionMode,
  onChangeInversionMode,
  effectiveInversion,
}: TheoryControlsProps) {
  const activeScale = getScaleById(scaleId);
  const greekModes = SCALES.filter((s) => s.category === 'Modos Griegos');
  const minorScales = SCALES.filter((s) => s.category === 'Escalas Menores');

  const invOptions: Array<{ mode: InversionControlMode; label: string }> = [
    { mode: 0, label: 'Root' },
    { mode: 1, label: '1st' },
    { mode: 2, label: '2nd' },
    { mode: 3, label: '3rd' },
  ];

  return (
    <section className="hud-side-panel hud-glass" aria-label="Controles de teoría musical">
      <div className="hud-panel-head">
        <span>Escala & Armonía</span>
        <span style={{ color: 'var(--ink-muted)' }}>{activeScale.formulaLabel}</span>
      </div>

      <div className="root-grid" role="group" aria-label="Tónica">
        {ROOT_NOTES.map((note) => (
          <button
            key={note}
            type="button"
            className={`chip-btn ${root === note ? 'active' : ''}`}
            onClick={() => onChangeRoot(note)}
          >
            {note}
          </button>
        ))}
      </div>

      <select
        className="scale-select"
        value={scaleId}
        onChange={(e) => onChangeScale(e.target.value as ScaleId)}
        aria-label="Selector de escala o modo"
      >
        <optgroup label="7 Modos Griegos">
          {greekModes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </optgroup>
        <optgroup label="Escalas Menores">
          {minorScales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </optgroup>
      </select>

      <div className="dual-row">
        <div className="pill-toggle" style={{ justifyContent: 'space-between', width: '100%' }}>
          <button
            type="button"
            className={`pill-btn ${voicing === 'triad' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onChangeVoicing('triad')}
          >
            Triada
          </button>
          <button
            type="button"
            className={`pill-btn ${voicing === 'seventh' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onChangeVoicing('seventh')}
          >
            7ª
          </button>
        </div>

        <div className="pill-toggle" style={{ justifyContent: 'space-between', width: '100%' }}>
          <button
            type="button"
            className={`pill-btn ${octave === 3 ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onChangeOctave(3)}
          >
            C3
          </button>
          <button
            type="button"
            className={`pill-btn ${octave === 4 ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => onChangeOctave(4)}
          >
            C4
          </button>
        </div>
      </div>

      <div>
        <div className="control-label-row" style={{ marginBottom: 4 }}>
          <span>Inversión</span>
          <strong>
            {effectiveInversion === 0 ? 'Root Position' : `${effectiveInversion}ª Inv`}
          </strong>
        </div>
        <div className="inv-row">
          {invOptions.map((opt) => {
            const isSelected = inversionMode === opt.mode;
            const disabled = opt.mode === 3 && voicing === 'triad';
            return (
              <button
                key={String(opt.mode)}
                type="button"
                disabled={disabled}
                className={`chip-btn ${isSelected ? 'active-blue' : ''}`}
                style={disabled ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
                onClick={() => onChangeInversionMode(opt.mode)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
