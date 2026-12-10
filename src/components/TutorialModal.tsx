import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  getScaleById,
  type ChordDegree,
  type ChordInfo,
  type RootNote,
  type ScaleId,
  type VoicingType,
} from '../music/scales';
import type { HandSide } from '../vision/handTracker';

interface TutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  primaryHandSide: HandSide;
  root: RootNote;
  scaleId: ScaleId;
  voicing: VoicingType;
  diatonicPreview: ChordInfo[];
  activeDegree: ChordDegree | null;
}

function PrimaryHandIllustration() {
  return (
    <svg
      viewBox="0 0 360 196"
      className="tutorial-svg"
      role="img"
      aria-label="Diagrama de mano principal: palma 1-5, dorso 6-7 y tecleo vertical para arpegiador"
    >
      {/* Left panel: PALM (1-5) & BACK (6-7) */}
      <rect
        x="8"
        y="8"
        width="166"
        height="180"
        rx="12"
        fill="#FFF5F2"
        stroke="#161614"
        strokeWidth="1.5"
      />
      <text x="18" y="28" fontSize="10.5" fontWeight="700" fill="#FF4D2E" fontFamily="IBM Plex Mono, monospace">
        GRADOS (1–7)
      </text>
      <text x="18" y="42" fontSize="9.5" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Palma: 1–5 = I–V · Dorso: 1–2 = VI–VII
      </text>

      {/* Stylized palm (left mini hand) */}
      <g transform="translate(18, 54)" stroke="#161614" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="12" y="38" width="30" height="32" rx="9" fill="#FF4D2E" fillOpacity="0.22" />
        <rect x="12" y="10" width="6" height="29" rx="3" fill="#FFFFFF" />
        <rect x="20" y="5" width="6" height="34" rx="3" fill="#FFFFFF" />
        <rect x="28" y="8" width="6" height="31" rx="3" fill="#FFFFFF" />
        <rect x="36" y="16" width="6" height="23" rx="3" fill="#FFFFFF" />
        <path d="M12 52 L1 40 C-1 37 3 32 7 35 L14 44" fill="#FFFFFF" />
      </g>
      <text x="41" y="142" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        PALMA (I–V)
      </text>

      {/* Stylized back-of-hand (right mini hand) */}
      <g transform="translate(96, 54)" stroke="#161614" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="12" y="38" width="30" height="32" rx="9" fill="#161614" fillOpacity="0.12" />
        <rect x="13" y="8" width="7" height="31" rx="3.5" fill="#FFFFFF" />
        <rect x="23" y="5" width="7" height="34" rx="3.5" fill="#FFFFFF" />
        <rect x="32" y="31" width="5" height="10" rx="2.5" fill="#EAE8E0" />
        <rect x="38" y="33" width="5" height="9" rx="2.5" fill="#EAE8E0" />
        <path d="M15 43 Q27 39 39 43" fill="none" stroke="#161614" strokeWidth="1.4" strokeDasharray="3 2" />
      </g>
      <text x="123" y="142" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        DORSO (VI–VII)
      </text>

      <text x="18" y="165" fontSize="9" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Giro palma↔dorso con
      </text>
      <text x="18" y="177" fontSize="9" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        estabilización (~90ms)
      </text>

      {/* Right panel: CHORD HOLD vs ARP ACTIVE */}
      <rect
        x="184"
        y="8"
        width="168"
        height="180"
        rx="12"
        fill="#F6FAEE"
        stroke="#161614"
        strokeWidth="1.5"
      />
      <text x="195" y="28" fontSize="10.5" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        HOLD vs ARPEGIADOR
      </text>
      <text x="195" y="42" fontSize="9.5" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Movimiento ↕ de dedos activos
      </text>

      {/* Stylized tapping finger motion */}
      <g transform="translate(226, 54)" stroke="#161614" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="18" y="44" width="34" height="34" rx="10" fill="#B8F53B" fillOpacity="0.45" />
        {/* Active raised fingers */}
        <rect x="19" y="12" width="7" height="33" rx="3.5" fill="#B8F53B" />
        <rect x="29" y="8" width="7" height="37" rx="3.5" fill="#B8F53B" />
        {/* Inactive curled fingers */}
        <rect x="39" y="36" width="6" height="10" rx="3" fill="#EAE8E0" />
        <rect x="46" y="38" width="6" height="9" rx="3" fill="#EAE8E0" />
        {/* Vertical oscillation arrows on active tips */}
        <path d="M9 10 L9 32" stroke="#FF4D2E" strokeWidth="2" />
        <path d="M5 14 L9 9 L13 14" fill="none" stroke="#FF4D2E" strokeWidth="1.8" />
        <path d="M5 28 L9 33 L13 28" fill="none" stroke="#FF4D2E" strokeWidth="1.8" />
        <path d="M62 10 L62 32" stroke="#FF4D2E" strokeWidth="2" />
        <path d="M58 14 L62 9 L66 14" fill="none" stroke="#FF4D2E" strokeWidth="1.8" />
        <path d="M58 28 L62 33 L66 28" fill="none" stroke="#FF4D2E" strokeWidth="1.8" />
      </g>

      <text x="195" y="156" fontSize="9.2" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        • Quieto = CHORD HOLD
      </text>
      <text x="195" y="170" fontSize="9.2" fontWeight="700" fill="#FF4D2E" fontFamily="IBM Plex Mono, monospace">
        • Tecleo ↕ = ARP ACTIVE
      </text>
      <text x="195" y="182" fontSize="8.5" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        (hold fluido ~400 ms)
      </text>
    </svg>
  );
}

function SecondaryHandIllustration() {
  return (
    <svg
      viewBox="0 0 360 196"
      className="tutorial-svg"
      role="img"
      aria-label="Diagrama de mano secundaria: apertura controla Cutoff y altura controla Resonancia Q"
    >
      {/* Left panel: Openness -> Cutoff */}
      <rect
        x="8"
        y="8"
        width="168"
        height="180"
        rx="12"
        fill="#F1F4FF"
        stroke="#161614"
        strokeWidth="1.5"
      />
      <text x="18" y="28" fontSize="10.5" fontWeight="700" fill="#2255FF" fontFamily="IBM Plex Mono, monospace">
        APERTURA → CUTOFF
      </text>
      <text x="18" y="42" fontSize="9.5" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        100 Hz (puño) ↔ 14 kHz (abierta)
      </text>

      {/* Closed Fist */}
      <g transform="translate(22, 66)" stroke="#161614" strokeWidth="1.6" strokeLinecap="round">
        <rect x="6" y="18" width="32" height="32" rx="11" fill="#2255FF" fillOpacity="0.24" />
        <rect x="8" y="13" width="6" height="10" rx="3" fill="#DCE4FF" />
        <rect x="15" y="12" width="6" height="11" rx="3" fill="#DCE4FF" />
        <rect x="22" y="13" width="6" height="10" rx="3" fill="#DCE4FF" />
        <rect x="29" y="15" width="6" height="9" rx="3" fill="#DCE4FF" />
        <path d="M5 32 L18 32" stroke="#161614" strokeWidth="2.5" />
      </g>
      <text x="44" y="136" textAnchor="middle" fontSize="9" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        PUÑO 100Hz
      </text>

      {/* Open Arrow */}
      <path d="M74 96 L94 96" stroke="#2255FF" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M89 91 L95 96 L89 101" fill="none" stroke="#2255FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      {/* Open Hand */}
      <g transform="translate(102, 54)" stroke="#161614" strokeWidth="1.6" strokeLinecap="round">
        <rect x="14" y="38" width="28" height="30" rx="9" fill="#2255FF" fillOpacity="0.28" />
        <rect x="12" y="10" width="5.5" height="29" rx="2.7" fill="#FFFFFF" transform="rotate(-8 15 38)" />
        <rect x="20" y="5" width="5.5" height="34" rx="2.7" fill="#FFFFFF" />
        <rect x="28" y="8" width="5.5" height="31" rx="2.7" fill="#FFFFFF" transform="rotate(6 30 38)" />
        <rect x="36" y="15" width="5.5" height="24" rx="2.7" fill="#FFFFFF" transform="rotate(14 38 38)" />
        <path d="M14 52 L2 40 C0 37 4 32 8 35 L16 44" fill="#FFFFFF" />
      </g>
      <text x="132" y="136" textAnchor="middle" fontSize="9" fontWeight="700" fill="#2255FF" fontFamily="IBM Plex Mono, monospace">
        ABIERTA 14kHz
      </text>

      <text x="18" y="162" fontSize="9" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Curva logarítmica natural
      </text>
      <text x="18" y="176" fontSize="9" fontWeight="600" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        MIDI: envía CC 74 (0–127)
      </text>

      {/* Right panel: Height -> Resonance Q */}
      <rect
        x="186"
        y="8"
        width="166"
        height="180"
        rx="12"
        fill="#F1F4FF"
        stroke="#161614"
        strokeWidth="1.5"
      />
      <text x="196" y="28" fontSize="10.5" fontWeight="700" fill="#2255FF" fontFamily="IBM Plex Mono, monospace">
        ALTURA → RESONANCIA
      </text>
      <text x="196" y="42" fontSize="9.5" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Posición vertical en cámara
      </text>

      {/* Vertical frame indicator */}
      <rect x="204" y="54" width="66" height="86" rx="8" fill="#FFFFFF" stroke="#161614" strokeWidth="1.4" strokeDasharray="3 3" />
      <path d="M237 64 L237 130" stroke="#2255FF" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M231 70 L237 62 L243 70" fill="none" stroke="#2255FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M231 124 L237 132 L243 124" fill="none" stroke="#2255FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="237" cy="75" r="7" fill="#B8F53B" stroke="#161614" strokeWidth="1.5" />
      <circle cx="237" cy="119" r="7" fill="#DCE4FF" stroke="#161614" strokeWidth="1.5" />

      <text x="278" y="76" fontSize="9.5" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        ARRIBA
      </text>
      <text x="278" y="89" fontSize="9.5" fontWeight="700" fill="#2255FF" fontFamily="IBM Plex Mono, monospace">
        Q = 15.0
      </text>
      <text x="278" y="118" fontSize="9.5" fontWeight="700" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        ABAJO
      </text>
      <text x="278" y="131" fontSize="9.5" fontWeight="600" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Q = 0.7
      </text>

      <text x="196" y="162" fontSize="9" fill="#64635C" fontFamily="IBM Plex Mono, monospace">
        Suavizado sin saltos (Q)
      </text>
      <text x="196" y="176" fontSize="9" fontWeight="600" fill="#161614" fontFamily="IBM Plex Mono, monospace">
        MIDI: envía CC 71 (0–127)
      </text>
    </svg>
  );
}

export function TutorialModal({
  isOpen,
  onClose,
  primaryHandSide,
  root,
  scaleId,
  voicing,
  diatonicPreview,
  activeDegree,
}: TutorialModalProps) {
  const [activeTab, setActiveTab] = useState<'gestures' | 'chords'>('gestures');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const scale = getScaleById(scaleId);
  const primaryLabel = primaryHandSide === 'Right' ? 'Mano Derecha' : 'Mano Izquierda';
  const secondaryLabel = primaryHandSide === 'Right' ? 'Mano Izquierda' : 'Mano Derecha';

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial interactivo de gestos y acordes"
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Cómo tocar // Guía Interactiva</h2>
            <p className="modal-subtitle">
              {root} {scale.name} · {voicing === 'seventh' ? 'Tétradas (7ª)' : 'Triadas'}
            </p>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Cerrar tutorial"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gestures'}
            className={`modal-tab ${activeTab === 'gestures' ? 'active' : ''}`}
            onClick={() => setActiveTab('gestures')}
          >
            1. Gestos (2 Manos)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chords'}
            className={`modal-tab ${activeTab === 'chords' ? 'active' : ''}`}
            onClick={() => setActiveTab('chords')}
          >
            2. Acordes de {root} {scale.shortName} (1–7)
          </button>
        </div>

        {activeTab === 'gestures' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="modal-body-grid">
              <div className="tutorial-section">
                <div className="tutorial-section-head">
                  <span className="hud-dot palm" />
                  <strong>Mano Principal ({primaryLabel}) — Grados y Arpegiador</strong>
                </div>
                <PrimaryHandIllustration />
                <div style={{ fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--ink-muted)' }}>
                  • <strong>Palma:</strong> 1–5 dedos = Grados I–V. <strong>Dorso:</strong> 1–2 dedos = VI–VII.
                  <br />• <strong>Dedos quietos:</strong> mantiene el acorde fijo (<code>CHORD HOLD</code>).
                  <br />• <strong>Tecleo vertical ↕</strong> de los dedos activos: activa <code>ARP ACTIVE</code> (~400 ms hold).
                </div>
              </div>

              <div className="tutorial-section">
                <div className="tutorial-section-head">
                  <span className="hud-dot back" />
                  <strong>Mano Secundaria ({secondaryLabel}) — Cutoff y Resonancia</strong>
                </div>
                <SecondaryHandIllustration />
                <div style={{ fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--ink-muted)' }}>
                  • <strong>Apertura de mano:</strong> puño cerrado (100 Hz) a mano abierta (14,000 Hz, log).
                  <br />• <strong>Altura en pantalla:</strong> abajo (<code>Q = 0.7</code>) hacia arriba (<code>Q = 15.0</code>).
                  <br />• Control exclusivo de filtro suave en tiempo real.
                </div>
              </div>
            </div>

            <div className="tutorial-section" style={{ background: '#F8F9F4' }}>
              <div className="tutorial-section-head">
                <span className="hud-dot" style={{ background: 'var(--lime)', border: '1px solid var(--border)' }} />
                <strong>Conexión MIDI hacia DAW (Ableton, Logic, Pro Tools, FL Studio)</strong>
              </div>
              <div style={{ fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--ink)' }}>
                1. Activa un bus virtual: <strong>IAC Driver</strong> (macOS en <em>Configuración de Audio MIDI</em>) o <strong>loopMIDI</strong> (Windows).
                <br />
                2. En el HUD superior pulsa <strong>MIDI OUT ON</strong>, elige tu puerto virtual y selecciona el <strong>Canal (1–16)</strong>. Si solo quieres oír el instrumento de tu DAW, apaga <strong>Local Synth OFF</strong>.
                <br />
                3. Usa <em>MIDI Learn</em> en tu DAW para mapear el filtro de la Mano 2:{' '}
                <code>CC 74</code> = <strong>Cutoff</strong> y <code>CC 71</code> = <strong>Resonancia (Q)</strong>.
              </div>
            </div>
          </div>
        ) : (
          <div className="tutorial-chords-wrap">
            <p className="tutorial-chords-hint">
              Tabla actualizada en vivo para <strong>{root} {scale.name}</strong> ({scale.formulaLabel}).
              Puedes mantener los dedos frente a la cámara o usar las teclas <code>1–7</code>.
            </p>
            <div className="tutorial-chords-table">
              {diatonicPreview.map((chord) => {
                const isPlaying = activeDegree === chord.degree;
                const gestureText =
                  chord.degree <= 5
                    ? `Palma · ${chord.degree} ${chord.degree === 1 ? 'dedo' : 'dedos'}`
                    : `Dorso · ${chord.degree - 5} ${chord.degree - 5 === 1 ? 'dedo' : 'dedos'}`;
                return (
                  <div
                    key={chord.degree}
                    className={`tutorial-chord-row ${isPlaying ? 'playing' : ''}`}
                  >
                    <span className="tc-finger">
                      {chord.degree <= 5 ? '✋' : '🤚'} {gestureText}
                    </span>
                    <span className="tc-roman">{chord.roman}</span>
                    <strong className="tc-symbol">{chord.symbol}</strong>
                    <span className="tc-notes">{chord.noteNamesWithOctave.join(' · ')}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="modal-footer">
          <span className="modal-tip">
            Tip: Mueve los dedos activos arriba-abajo para arpegiar (<code>ARP ACTIVE</code>) o déjalos quietos para <code>CHORD HOLD</code>.
          </span>
          <button type="button" className="btn-audio" onClick={onClose}>
            Entendido, a tocar
          </button>
        </div>
      </div>
    </div>
  );
}
