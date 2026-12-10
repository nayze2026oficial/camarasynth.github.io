import { useEffect, useRef } from 'react';
import { Camera, RefreshCw } from 'lucide-react';
import type { ChordDegree } from '../music/scales';
import {
  HAND_CONNECTIONS,
  type AnalyzedHand,
  type HandOrientation,
  type HandSide,
  type TrackerFrameState,
} from '../vision/handTracker';

interface CameraStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStatus: 'idle' | 'loading' | 'ready' | 'error';
  cameraError: string | null;
  modelReady: boolean;
  onRetryCamera: () => void;
  trackerState: TrackerFrameState | null;
  primaryHandSide: HandSide;
  mirrorVideo: boolean;
  effectiveFilterHz: number;
  effectiveFilterQ: number;
}

interface CoverProjection {
  offsetX: number;
  offsetY: number;
  drawWidth: number;
  drawHeight: number;
}

function getObjectCoverProjection(
  canvasW: number,
  canvasH: number,
  videoW: number,
  videoH: number
): CoverProjection {
  if (videoW <= 0 || videoH <= 0) {
    return { offsetX: 0, offsetY: 0, drawWidth: canvasW, drawHeight: canvasH };
  }
  const scale = Math.max(canvasW / videoW, canvasH / videoH);
  const drawWidth = videoW * scale;
  const drawHeight = videoH * scale;
  return {
    offsetX: (canvasW - drawWidth) / 2,
    offsetY: (canvasH - drawHeight) / 2,
    drawWidth,
    drawHeight,
  };
}

function drawHandOverlay(
  ctx: CanvasRenderingContext2D,
  hand: AnalyzedHand,
  isPrimary: boolean,
  proj: CoverProjection,
  canvasW: number,
  canvasH: number,
  mirror: boolean,
  filterNormalized: number,
  resonanceNormalized: number,
  filterHz: number,
  filterQ: number,
  isFingerPlaying: boolean,
  activeDegree: ChordDegree | null,
  orientation: HandOrientation | null
): void {
  const color = isPrimary ? '#FF4D2E' : '#2255FF';
  const softGlow = isPrimary
    ? isFingerPlaying
      ? 'rgba(184, 245, 59, 0.28)'
      : 'rgba(255, 77, 46, 0.20)'
    : 'rgba(34, 85, 255, 0.22)';

  const toPoint = (idx: number) => {
    const lm = hand.landmarks[idx];
    const nx = mirror ? 1 - lm.x : lm.x;
    return {
      x: proj.offsetX + nx * proj.drawWidth,
      y: proj.offsetY + lm.y * proj.drawHeight,
    };
  };

  // Primary hand: ARP ACTIVE pulse ring on palm center
  if (isPrimary && hand.landmarks[9] && activeDegree !== null) {
    const center = toPoint(9);
    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, isFingerPlaying ? 40 : 28, 0, Math.PI * 2);
    ctx.fillStyle = softGlow;
    ctx.fill();
    ctx.lineWidth = isFingerPlaying ? 2.8 : 1.5;
    ctx.strokeStyle = isFingerPlaying ? '#B8F53B' : color;
    if (!isFingerPlaying) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
  }

  // Secondary hand: Openness -> Cutoff radius + Height -> Resonance Q ring on palm center
  if (!isPrimary && hand.landmarks[9]) {
    const center = toPoint(9);
    const radius = 20 + filterNormalized * 58;
    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = softGlow;
    ctx.fill();
    ctx.lineWidth = 1.5 + resonanceNormalized * 4.5;
    ctx.strokeStyle = resonanceNormalized > 0.65 ? '#B8F53B' : color;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.restore();
  }

  // Draw skeleton connections
  ctx.save();
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  for (const [a, b] of HAND_CONNECTIONS) {
    const pA = toPoint(a);
    const pB = toPoint(b);
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
  }

  // Draw joints
  for (let i = 0; i < hand.landmarks.length; i++) {
    const pt = toPoint(i);
    const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isTip ? 6 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#FFFFFF' : color;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#161614';
    ctx.stroke();
  }

  // Draw floating pill tag near wrist
  const wrist = toPoint(0);
  const modeSuffix = isFingerPlaying
    ? ' · ARP ACTIVE'
    : activeDegree
      ? ' · CHORD HOLD'
      : '';
  const label = isPrimary
    ? `${(orientation ?? hand.orientation) === 'palm' ? 'PALMA' : 'DORSO'} · ${hand.extendedCount}D${activeDegree ? ` · G${activeDegree}` : ''}${modeSuffix}`
    : `FILTRO · ${filterHz} Hz · Q ${filterQ.toFixed(1)}`;

  ctx.font = '600 12px "IBM Plex Mono", monospace';
  const metrics = ctx.measureText(label);
  const padX = 10;
  const boxW = metrics.width + padX * 2;
  const boxH = 24;
  const boxX = Math.max(10, Math.min(canvasW - boxW - 10, wrist.x - boxW / 2));
  const boxY = Math.min(canvasH - boxH - 10, wrist.y + 18);

  ctx.fillStyle = 'rgba(245, 244, 239, 0.92)';
  ctx.strokeStyle = '#161614';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.fillText(label, boxX + padX, boxY + 16);
  ctx.restore();
}

export function CameraStage({
  videoRef,
  cameraStatus,
  cameraError,
  modelReady,
  onRetryCamera,
  trackerState,
  primaryHandSide,
  mirrorVideo,
  effectiveFilterHz,
  effectiveFilterQ,
}: CameraStageProps) {
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const rectW = canvas.clientWidth || window.innerWidth;
    const rectH = canvas.clientHeight || window.innerHeight;
    const targetW = Math.round(rectW * dpr);
    const targetH = Math.round(rectH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rectW, rectH);

    if (!trackerState) return;

    const proj = getObjectCoverProjection(
      rectW,
      rectH,
      video?.videoWidth || 1280,
      video?.videoHeight || 720
    );

    for (const hand of trackerState.allHands) {
      const isPrimary = hand.physicalSide === primaryHandSide;
      drawHandOverlay(
        ctx,
        hand,
        isPrimary,
        proj,
        rectW,
        rectH,
        mirrorVideo,
        trackerState.filterNormalized,
        trackerState.resonanceNormalized,
        effectiveFilterHz,
        effectiveFilterQ,
        trackerState.isFingerPlaying,
        trackerState.activeDegree,
        isPrimary ? trackerState.stableOrientation : hand.orientation
      );
    }
  }, [
    trackerState,
    primaryHandSide,
    mirrorVideo,
    effectiveFilterHz,
    effectiveFilterQ,
    videoRef,
  ]);

  return (
    <>
      <video
        ref={videoRef}
        className="stage-video"
        style={{ transform: mirrorVideo ? 'scaleX(-1)' : 'none' }}
        playsInline
        muted
        autoPlay
      />
      <canvas ref={overlayCanvasRef} className="stage-canvas" />

      {cameraStatus !== 'ready' && (
        <div className="stage-placeholder">
          <Camera size={38} strokeWidth={1.75} />
          <h2>
            {cameraStatus === 'loading'
              ? 'Conectando cámara y MediaPipe…'
              : 'Cámara no disponible'}
          </h2>
          <p>
            {cameraError ??
              'Permite el acceso a la webcam para tocar acordes con ambas manos. También puedes usar los pads inferiores o las teclas 1–7.'}
          </p>
          {cameraStatus === 'error' && (
            <button type="button" className="btn-audio" onClick={onRetryCamera}>
              <RefreshCw size={16} /> Reintentar cámara
            </button>
          )}
          {!modelReady && cameraStatus === 'loading' && (
            <span className="hud-pill hud-glass">Cargando HandLandmarker (2 manos)…</span>
          )}
        </div>
      )}
    </>
  );
}
