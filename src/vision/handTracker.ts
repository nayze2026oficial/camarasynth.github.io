import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import type { ChordDegree } from '../music/scales';
import { FILTER_MAX_HZ, FILTER_MIN_HZ } from '../audio/synthEngine';

export type HandSide = 'Right' | 'Left';
export type HandOrientation = 'palm' | 'back';

export interface FingerStates {
  thumb: boolean;
  index: boolean;
  middle: boolean;
  ring: boolean;
  pinky: boolean;
}

export interface AnalyzedHand {
  physicalSide: HandSide;
  rawMediaPipeLabel: HandSide;
  orientation: HandOrientation;
  orientationConfidence: number;
  extendedCount: number;
  fingers: FingerStates;
  palmSize: number;
  handOpenness: number;
  handHeightNorm: number;
  landmarks: NormalizedLandmark[];
}

export interface TrackerFrameState {
  primaryHand: AnalyzedHand | null;
  secondaryHand: AnalyzedHand | null;
  activeDegree: ChordDegree | null;
  stableOrientation: HandOrientation | null;
  isOrientationDebouncing: boolean;
  filterHz: number;
  filterNormalized: number;
  filterQ: number;
  resonanceNormalized: number;
  handOpenness: number;
  fingerActivity: number;
  isFingerPlaying: boolean;
  allHands: AnalyzedHand[];
}

export interface HandTrackerOptions {
  primaryHandSide: HandSide;
  mirrorVideo?: boolean;
}

export const FILTER_Q_MIN = 0.7;
export const FILTER_Q_MAX = 15.0;

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [0, 13], [13, 14], [14, 15], [15, 16],// Ring
  [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [5, 9], [9, 13], [13, 17],            // Palm arch
];

export const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function vectorAngleCos(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  c: NormalizedLandmark
): number {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0;
  return (v1x * v2x + v1y * v2y) / (mag1 * mag2);
}

/**
 * Counts extended fingers using rotation-invariant radial distance & joint alignment.
 * Works reliably for both palm-facing and back-facing hand orientations.
 */
export function detectExtendedFingers(landmarks: NormalizedLandmark[]): {
  count: number;
  fingers: FingerStates;
} {
  if (landmarks.length < 21) {
    return {
      count: 0,
      fingers: { thumb: false, index: false, middle: false, ring: false, pinky: false },
    };
  }

  const wrist = landmarks[0];
  const thumbCmc = landmarks[1];
  const thumbMcp = landmarks[2];
  const thumbIp = landmarks[3];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];

  const palmWidth = Math.max(1e-4, dist2D(indexMcp, pinkyMcp));

  const isFingerExtended = (mcpIdx: number, pipIdx: number, tipIdx: number): boolean => {
    const mcp = landmarks[mcpIdx];
    const pip = landmarks[pipIdx];
    const tip = landmarks[tipIdx];
    const dWristTip = dist2D(wrist, tip);
    const dWristPip = dist2D(wrist, pip);
    const dWristMcp = dist2D(wrist, mcp);
    const straightness = vectorAngleCos(mcp, pip, tip);
    return dWristTip > dWristPip * 1.05 && dWristTip > dWristMcp * 1.25 && straightness > 0.2;
  };

  const index = isFingerExtended(5, 6, 8);
  const middle = isFingerExtended(9, 10, 12);
  const ring = isFingerExtended(13, 14, 16);
  const pinky = isFingerExtended(17, 18, 20);

  const thumbStraight = vectorAngleCos(thumbMcp, thumbIp, thumbTip) > 0.4;
  const thumbClearOfPalm = dist2D(pinkyMcp, thumbTip) > palmWidth * 1.22;
  const thumbSpreadFromIndex = dist2D(indexMcp, thumbTip) > dist2D(thumbCmc, thumbMcp) * 0.95;
  const thumb = thumbStraight && thumbClearOfPalm && thumbSpreadFromIndex;

  const count = [thumb, index, middle, ring, pinky].filter(Boolean).length;
  return {
    count,
    fingers: { thumb, index, middle, ring, pinky },
  };
}

/**
 * Determines whether the hand is showing its palm or back (dorso) to the camera
 * using the 2D cross product of (Wrist->IndexMCP) x (Wrist->PinkyMCP) and handedness.
 */
export function detectHandOrientation(
  landmarks: NormalizedLandmark[],
  rawMediaPipeLabel: HandSide,
  isRawUnmirroredFrame = true
): {
  physicalSide: HandSide;
  orientation: HandOrientation;
  confidence: number;
} {
  const physicalSide: HandSide = isRawUnmirroredFrame
    ? rawMediaPipeLabel === 'Left'
      ? 'Right'
      : 'Left'
    : rawMediaPipeLabel;

  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];

  const v1x = indexMcp.x - wrist.x;
  const v1y = indexMcp.y - wrist.y;
  const v2x = pinkyMcp.x - wrist.x;
  const v2y = pinkyMcp.y - wrist.y;

  const crossZ = v1x * v2y - v1y * v2x;
  const norm = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) + 1e-6;
  const normalizedCross = crossZ / norm;

  const isPalm = isRawUnmirroredFrame
    ? physicalSide === 'Right'
      ? normalizedCross < 0
      : normalizedCross > 0
    : physicalSide === 'Right'
      ? normalizedCross > 0
      : normalizedCross < 0;

  return {
    physicalSide,
    orientation: isPalm ? 'palm' : 'back',
    confidence: Math.min(1, Math.abs(normalizedCross) / 0.35),
  };
}

/**
 * Computes normalized Euclidean palm size (Wrist 0 -> Middle MCP 9).
 */
export function computePalmSize(landmarks: NormalizedLandmark[]): number {
  if (landmarks.length < 10) return 0.16;
  return dist2D(landmarks[0], landmarks[9]);
}

/**
 * Computes normalized hand openness (0 = closed fist, 1 = completely open hand)
 * independent of camera Z distance. Used on the Secondary Hand to sweep Cutoff.
 */
export function computeHandOpenness(landmarks: NormalizedLandmark[]): number {
  if (landmarks.length < 21) return 0.25;

  const palmScale = Math.max(1e-4, dist2D(landmarks[0], landmarks[9]));
  const palmCenter: NormalizedLandmark = {
    x: (landmarks[0].x + landmarks[9].x) * 0.5,
    y: (landmarks[0].y + landmarks[9].y) * 0.5,
    z: (landmarks[0].z + landmarks[9].z) * 0.5,
    visibility: 1,
  };

  let radialSum = 0;
  for (const idx of FINGERTIP_INDICES) {
    radialSum += dist2D(palmCenter, landmarks[idx]) / palmScale;
  }
  const avgRadial = radialSum / FINGERTIP_INDICES.length;

  let spreadSum = 0;
  for (let i = 0; i < FINGERTIP_INDICES.length - 1; i++) {
    spreadSum +=
      dist2D(landmarks[FINGERTIP_INDICES[i]], landmarks[FINGERTIP_INDICES[i + 1]]) /
      palmScale;
  }
  const thumbPinkySpan = dist2D(landmarks[4], landmarks[20]) / palmScale;
  const avgSpread =
    (spreadSum / (FINGERTIP_INDICES.length - 1) + thumbPinkySpan * 0.45) / 1.45;

  const radialNorm = Math.max(0, Math.min(1, (avgRadial - 0.55) / (1.3 - 0.55)));
  const spreadNorm = Math.max(0, Math.min(1, (avgSpread - 0.26) / (0.82 - 0.26)));
  return Math.max(0, Math.min(1, radialNorm * 0.5 + spreadNorm * 0.5));
}

/**
 * Computes normalized vertical position in frame (0 = bottom of frame, 1 = top of frame).
 * Used on the Secondary Hand to control Filter Resonance Q.
 */
export function computeHandHeightNorm(landmarks: NormalizedLandmark[]): number {
  if (landmarks.length < 10) return 0.3;
  const centerY = (landmarks[0].y + landmarks[9].y) * 0.5;
  // Screen Y=0 is top (high resonance), Y=1 is bottom (low resonance)
  return Math.max(0, Math.min(1, (0.84 - centerY) / (0.84 - 0.16)));
}

/**
 * Maps secondary hand openness (0..1) to logarithmic lowpass filter cutoff (100 Hz .. 14,000 Hz).
 */
export function mapOpennessToFilterHz(openness: number): {
  hz: number;
  normalized: number;
} {
  const normalized = Math.max(0, Math.min(1, openness));
  const hz = FILTER_MIN_HZ * Math.pow(FILTER_MAX_HZ / FILTER_MIN_HZ, normalized);
  return {
    hz: Math.round(hz),
    normalized,
  };
}

/**
 * Maps secondary hand vertical screen height (0 = bottom .. 1 = top) to resonance Q (0.7 .. 15.0).
 */
export function mapHeightToFilterQ(heightNorm: number): number {
  const clamped = Math.max(0, Math.min(1, heightNorm));
  const q = FILTER_Q_MIN + Math.pow(clamped, 1.2) * (FILTER_Q_MAX - FILTER_Q_MIN);
  return Math.round(q * 10) / 10;
}

/**
 * Returns palm-relative normalized Y positions for each of the 5 fingertips [thumb..pinky].
 * Subtracting Wrist Y and dividing by palmSize isolates vertical up-down finger tapping
 * regardless of arm movement or camera Z distance.
 */
export function computeRelativeFingertipYs(landmarks: NormalizedLandmark[]): number[] {
  if (landmarks.length < 21) return [];
  const wrist = landmarks[0];
  const palmScale = Math.max(1e-4, dist2D(wrist, landmarks[9]));
  return FINGERTIP_INDICES.map((idx) => (landmarks[idx].y - wrist.y) / palmScale);
}

export function getActiveFingerMask(fingers: FingerStates): [boolean, boolean, boolean, boolean, boolean] {
  return [fingers.thumb, fingers.index, fingers.middle, fingers.ring, fingers.pinky];
}

/**
 * Computes normalized vertical oscillation speed (palm-widths / sec) exclusively across
 * the fingertips that are currently raised to form the active chord degree.
 */
export function computeActiveFingersVerticalSpeed(
  prevYs: number[],
  currYs: number[],
  activeMask: readonly [boolean, boolean, boolean, boolean, boolean],
  dtMs: number
): number {
  if (prevYs.length !== 5 || currYs.length !== 5 || dtMs <= 0) return 0;
  const dtSec = Math.max(0.008, Math.min(0.15, dtMs / 1000));

  const activeSpeeds: number[] = [];
  for (let i = 0; i < 5; i++) {
    if (!activeMask[i]) continue;
    const dy = Math.abs(currYs[i] - prevYs[i]);
    const effective = Math.max(0, dy - 0.011);
    activeSpeeds.push(effective / dtSec);
  }

  if (activeSpeeds.length === 0) return 0;
  const maxSpeed = Math.max(...activeSpeeds);
  const meanSpeed = activeSpeeds.reduce((acc, s) => acc + s, 0) / activeSpeeds.length;
  return maxSpeed * 0.65 + meanSpeed * 0.35;
}

/**
 * Maps orientation + extended finger count to musical degree (1..7) or null when resting (0 fingers).
 */
export function mapGestureToDegree(
  orientation: HandOrientation,
  extendedCount: number
): ChordDegree | null {
  if (orientation === 'palm') {
    if (extendedCount >= 1 && extendedCount <= 5) {
      return extendedCount as ChordDegree;
    }
    return null;
  }
  if (extendedCount === 1) return 6;
  if (extendedCount === 2) return 7;
  return null;
}

/**
 * Stateful stabilizer managing:
 * - Primary Hand: 90ms palm/back orientation & finger count debounce + 400ms vertical finger-play hold.
 * - Secondary Hand: smooth exponential tracking of Openness -> Cutoff and Height -> Resonance Q.
 */
export class GestureStabilizer {
  private orientationDebounceMs: number;
  private fingerDebounceMs: number;
  private fingerHoldMs: number;

  private committedOrientation: HandOrientation | null = null;
  private pendingOrientation: HandOrientation | null = null;
  private pendingOrientationSince = 0;

  private committedFingerCount = 0;
  private pendingFingerCount = 0;
  private pendingFingerSince = 0;
  private lastStableDegree: ChordDegree | null = null;

  private prevTipYs: number[] | null = null;
  private prevMaskKey = '';
  private prevMotionTimeMs = 0;
  private fingerActivity = 0;
  private lastActiveFingerMs = -Infinity;

  private smoothedOpenness = 0.55;
  private smoothedHeight = 0.25;

  constructor(
    orientationDebounceMs = 90,
    fingerDebounceMs = 90,
    fingerHoldMs = 400
  ) {
    this.orientationDebounceMs = orientationDebounceMs;
    this.fingerDebounceMs = fingerDebounceMs;
    this.fingerHoldMs = fingerHoldMs;
  }

  resetPrimary(): void {
    this.committedOrientation = null;
    this.pendingOrientation = null;
    this.pendingOrientationSince = 0;
    this.committedFingerCount = 0;
    this.pendingFingerCount = 0;
    this.pendingFingerSince = 0;
    this.lastStableDegree = null;
    this.prevTipYs = null;
    this.prevMaskKey = '';
    this.prevMotionTimeMs = 0;
    this.fingerActivity = 0;
    this.lastActiveFingerMs = -Infinity;
  }

  reset(): void {
    this.resetPrimary();
  }

  updatePrimary(
    hand: AnalyzedHand | null,
    nowMs: number
  ): {
    degree: ChordDegree | null;
    orientation: HandOrientation | null;
    isDebouncingOrientation: boolean;
    fingerActivity: number;
    isFingerPlaying: boolean;
  } {
    if (!hand) {
      this.resetPrimary();
      return {
        degree: null,
        orientation: null,
        isDebouncingOrientation: false,
        fingerActivity: 0,
        isFingerPlaying: false,
      };
    }

    const candidateOrientation: HandOrientation =
      hand.orientationConfidence < 0.25 && this.committedOrientation
        ? this.committedOrientation
        : hand.orientation;

    const isFirstFrame = this.committedOrientation === null;
    let isDebouncingOrientation = false;

    if (isFirstFrame) {
      this.committedOrientation = candidateOrientation;
      this.pendingOrientation = candidateOrientation;
      this.pendingOrientationSince = nowMs;
      this.committedFingerCount = hand.extendedCount;
      this.pendingFingerCount = hand.extendedCount;
      this.pendingFingerSince = nowMs;
    } else if (candidateOrientation !== this.committedOrientation) {
      isDebouncingOrientation = true;
      if (this.pendingOrientation !== candidateOrientation) {
        this.pendingOrientation = candidateOrientation;
        this.pendingOrientationSince = nowMs;
      } else if (nowMs - this.pendingOrientationSince >= this.orientationDebounceMs) {
        this.committedOrientation = candidateOrientation;
        isDebouncingOrientation = false;
      }
    } else {
      this.pendingOrientation = candidateOrientation;
      this.pendingOrientationSince = nowMs;
    }

    if (!isFirstFrame) {
      if (hand.extendedCount !== this.committedFingerCount) {
        if (this.fingerDebounceMs === 0) {
          this.committedFingerCount = hand.extendedCount;
          this.pendingFingerCount = hand.extendedCount;
          this.pendingFingerSince = nowMs;
        } else if (this.pendingFingerCount !== hand.extendedCount) {
          this.pendingFingerCount = hand.extendedCount;
          this.pendingFingerSince = nowMs;
        } else if (nowMs - this.pendingFingerSince >= this.fingerDebounceMs) {
          this.committedFingerCount = hand.extendedCount;
        }
      } else {
        this.pendingFingerCount = hand.extendedCount;
        this.pendingFingerSince = nowMs;
      }
    }

    const effectiveOrientation: HandOrientation =
      this.committedOrientation ?? candidateOrientation;
    const degree = isDebouncingOrientation
      ? this.lastStableDegree
      : mapGestureToDegree(effectiveOrientation, this.committedFingerCount);

    if (!isDebouncingOrientation) {
      this.lastStableDegree = degree;
    }

    // Measure vertical Y motion exclusively across the active raised fingers
    const currTipYs = computeRelativeFingertipYs(hand.landmarks);
    const activeMask = getActiveFingerMask(hand.fingers);
    const maskKey = activeMask.map((b) => (b ? '1' : '0')).join('');

    if (
      degree !== null &&
      this.prevTipYs &&
      this.prevMotionTimeMs > 0 &&
      currTipYs.length === 5 &&
      maskKey === this.prevMaskKey
    ) {
      const dtMs = Math.max(1, nowMs - this.prevMotionTimeMs);
      const vSpeed = computeActiveFingersVerticalSpeed(
        this.prevTipYs,
        currTipYs,
        activeMask,
        dtMs
      );
      const instantActivity = Math.max(0, Math.min(1, (vSpeed - 0.38) / 2.0));

      if (instantActivity > 0.16) {
        this.fingerActivity = Math.max(
          instantActivity,
          this.fingerActivity * 0.65 + instantActivity * 0.35
        );
        this.lastActiveFingerMs = nowMs;
      } else {
        this.fingerActivity *= Math.exp(-dtMs / 210);
      }
    } else if (maskKey !== this.prevMaskKey && this.prevMotionTimeMs > 0) {
      // Avoid triggering a false arp spike during the exact frame fingers change for a new degree
      const dtMs = Math.max(1, nowMs - this.prevMotionTimeMs);
      this.fingerActivity *= Math.exp(-dtMs / 210);
    }

    this.prevTipYs = currTipYs;
    this.prevMaskKey = maskKey;
    this.prevMotionTimeMs = nowMs;

    if (degree === null) {
      this.lastActiveFingerMs = -Infinity;
    }

    const withinHoldWindow =
      this.lastActiveFingerMs > -Infinity &&
      nowMs - this.lastActiveFingerMs <= this.fingerHoldMs;
    const isFingerPlaying = degree !== null && withinHoldWindow;

    return {
      degree,
      orientation: effectiveOrientation,
      isDebouncingOrientation,
      fingerActivity: this.fingerActivity,
      isFingerPlaying,
    };
  }

  updateSecondary(hand: AnalyzedHand | null): {
    filterHz: number;
    filterNormalized: number;
    filterQ: number;
    resonanceNormalized: number;
    handOpenness: number;
  } {
    if (hand) {
      this.smoothedOpenness =
        this.smoothedOpenness * 0.72 + hand.handOpenness * 0.28;
      this.smoothedHeight =
        this.smoothedHeight * 0.72 + hand.handHeightNorm * 0.28;
    }

    const { hz: filterHz, normalized: filterNormalized } = mapOpennessToFilterHz(
      this.smoothedOpenness
    );
    const filterQ = mapHeightToFilterQ(this.smoothedHeight);

    return {
      filterHz,
      filterNormalized,
      filterQ,
      resonanceNormalized: this.smoothedHeight,
      handOpenness: this.smoothedOpenness,
    };
  }
}

export function analyzeLandmarkerResult(
  result: HandLandmarkerResult,
  options: HandTrackerOptions,
  stabilizer: GestureStabilizer,
  nowMs: number
): TrackerFrameState {
  const isRawUnmirrored = options.mirrorVideo ?? true;
  const allHands: AnalyzedHand[] = [];

  for (let i = 0; i < result.landmarks.length; i++) {
    const landmarks = result.landmarks[i];
    const rawCat = result.handedness[i]?.[0]?.categoryName;
    const rawLabel: HandSide = rawCat === 'Left' ? 'Left' : 'Right';

    const { physicalSide, orientation, confidence } = detectHandOrientation(
      landmarks,
      rawLabel,
      isRawUnmirrored
    );
    const { count, fingers } = detectExtendedFingers(landmarks);
    const palmSize = computePalmSize(landmarks);
    const handOpenness = computeHandOpenness(landmarks);
    const handHeightNorm = computeHandHeightNorm(landmarks);

    allHands.push({
      physicalSide,
      rawMediaPipeLabel: rawLabel,
      orientation,
      orientationConfidence: confidence,
      extendedCount: count,
      fingers,
      palmSize,
      handOpenness,
      handHeightNorm,
      landmarks,
    });
  }

  const primaryHand =
    allHands.find((h) => h.physicalSide === options.primaryHandSide) ?? null;
  const secondarySide: HandSide =
    options.primaryHandSide === 'Right' ? 'Left' : 'Right';
  const secondaryHand =
    allHands.find((h) => h.physicalSide === secondarySide) ?? null;

  const primaryState = stabilizer.updatePrimary(primaryHand, nowMs);
  const secondaryState = stabilizer.updateSecondary(secondaryHand);

  return {
    primaryHand,
    secondaryHand,
    activeDegree: primaryState.degree,
    stableOrientation: primaryState.orientation,
    isOrientationDebouncing: primaryState.isDebouncingOrientation,
    filterHz: secondaryState.filterHz,
    filterNormalized: secondaryState.filterNormalized,
    filterQ: secondaryState.filterQ,
    resonanceNormalized: secondaryState.resonanceNormalized,
    handOpenness: secondaryState.handOpenness,
    fingerActivity: primaryState.fingerActivity,
    isFingerPlaying: primaryState.isFingerPlaying,
    allHands,
  };
}

export class HandTrackerService {
  private landmarker: HandLandmarker | null = null;
  private stabilizer = new GestureStabilizer(90, 90, 400);
  private lastVideoTime = -1;

  async init(): Promise<void> {
    if (this.landmarker) return;

    const vision = await FilesetResolver.forVisionTasks(
      `${import.meta.env.BASE_URL}mediapipe/wasm`
    );
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: `${import.meta.env.BASE_URL}models/hand_landmarker.task`,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
  }

  processVideoFrame(
    video: HTMLVideoElement,
    nowMs: number,
    options: HandTrackerOptions
  ): TrackerFrameState | null {
    if (!this.landmarker || video.readyState < 2) {
      return null;
    }

    if (video.currentTime === this.lastVideoTime) {
      return null;
    }
    this.lastVideoTime = video.currentTime;

    const result = this.landmarker.detectForVideo(video, nowMs);
    return analyzeLandmarkerResult(result, options, this.stabilizer, nowMs);
  }

  resetStabilizer(): void {
    this.stabilizer.reset();
  }

  dispose(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
