import { useEffect, useRef } from 'react';
import type { ChordDegree, ChordInfo, InversionIndex } from '../music/scales';
import type { ArpMode } from '../audio/arpeggiator';
import type { PolySynthEngine } from '../audio/synthEngine';

interface ChordHudProps {
  activeChord: ChordInfo | null;
  activeDegree: ChordDegree | null;
  activeInversion: InversionIndex;
  arpMode: ArpMode;
  isArpPlaying: boolean;
  isFingerPlaying: boolean;
  activeArpMidi: number | null;
  diatonicPreview: ChordInfo[];
  manualDegree: ChordDegree | null;
  onManualDegreePress: (degree: ChordDegree | null) => void;
  synth: PolySynthEngine;
  audioStarted: boolean;
}

const INV_LABELS: Record<InversionIndex, string> = {
  0: 'Root Position',
  1: '1st Inv',
  2: '2nd Inv',
  3: '3rd Inv',
};

export function ChordHud({
  activeChord,
  activeDegree,
  activeInversion,
  arpMode,
  isArpPlaying,
  isFingerPlaying,
  activeArpMidi,
  diatonicPreview,
  manualDegree,
  onManualDegreePress,
  synth,
  audioStarted,
}: ChordHudProps) {
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const buffer = new Uint8Array(128);

    const drawScope = () => {
      const canvas = scopeCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(245, 244, 239, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const hasAudio = audioStarted && synth.getTimeDomainData(buffer);
          ctx.beginPath();
          ctx.lineWidth = 2;
          ctx.strokeStyle = activeChord ? '#B8F53B' : '#64635C';

          for (let i = 0; i < buffer.length; i++) {
            const x = (i / (buffer.length - 1)) * w;
            const v = hasAudio ? buffer[i] / 128 - 1 : 0;
            const y = h / 2 + v * (h * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(drawScope);
    };

    rafId = requestAnimationFrame(drawScope);
    return () => cancelAnimationFrame(rafId);
  }, [synth, audioStarted, activeChord]);

  const arpBadgeText = isArpPlaying
    ? 'ARP ACTIVE'
    : arpMode === 'off'
      ? 'CHORD HOLD · ARP OFF'
      : isFingerPlaying
        ? 'ARP ACTIVE'
        : 'CHORD HOLD';

  return (
    <div className="hud-center-dock">
      <div className="chord-banner hud-glass">
        <div className="chord-banner-left">
          <div className="chord-symbol">{activeChord ? activeChord.symbol : '—'}</div>
          <div className="chord-meta">
            <div className="chord-tags">
              <span className="tag-roman">
                {activeChord ? activeChord.roman : 'Reposo'}
              </span>
              <span className="tag-inv">
                {activeChord ? activeChord.inversionLabel : INV_LABELS[activeInversion]}
              </span>
              <span
                className="tag-arp"
                style={{
                  background: isArpPlaying
                    ? 'var(--lime)'
                    : activeChord
                      ? '#FFFFFF'
                      : 'rgba(255,255,255,0.6)',
                }}
              >
                {arpBadgeText}
              </span>
              {activeChord && (
                <span className="tag-quality">{activeChord.qualityName}</span>
              )}
            </div>
            <div className="chord-notes">
              {activeChord ? (
                activeChord.midiNotes.map((midi, idx) => {
                  const isStep = isArpPlaying && activeArpMidi === midi;
                  return (
                    <span
                      key={`${midi}-${idx}`}
                      className={`note-chip ${isStep ? 'arp-active' : ''}`}
                    >
                      {activeChord.noteNamesWithOctave[idx]}
                    </span>
                  );
                })
              ) : (
                <span style={{ color: 'var(--ink-muted)' }}>
                  Muestra 1–5 dedos (palma) o 1–2 (dorso)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="scope-box" aria-label="Osciloscopio de salida">
          <canvas ref={scopeCanvasRef} width={112} height={48} />
        </div>
      </div>

      <div className="degree-strip" role="group" aria-label="Grados diatónicos 1 a 7">
        {diatonicPreview.map((chord) => {
          const isActive = activeDegree === chord.degree;
          const isManual = manualDegree === chord.degree;
          const poseHint = chord.degree <= 5 ? `P${chord.degree}` : `D${chord.degree - 5}`;
          return (
            <button
              key={chord.degree}
              type="button"
              className={`degree-pad ${isActive ? 'active' : ''}`}
              onMouseDown={() => onManualDegreePress(chord.degree)}
              onMouseUp={() => onManualDegreePress(null)}
              onMouseLeave={() => {
                if (isManual) onManualDegreePress(null);
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                onManualDegreePress(chord.degree);
              }}
              onTouchEnd={() => onManualDegreePress(null)}
              title={`Mantén presionado o pulsa tecla ${chord.degree}`}
            >
              <div className="degree-pad-top">
                <span>{chord.roman}</span>
                <span>{poseHint}</span>
              </div>
              <span className="degree-pad-chord">{chord.symbol}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
