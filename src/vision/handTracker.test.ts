import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  computeActiveFingersVerticalSpeed,
  computeHandHeightNorm,
  computeHandOpenness,
  computePalmSize,
  computeRelativeFingertipYs,
  detectExtendedFingers,
  detectHandOrientation,
  GestureStabilizer,
  mapGestureToDegree,
  mapHeightToFilterQ,
  mapOpennessToFilterHz,
} from './handTracker';

function makeHandLandmarks(opts: {
  palmForRightRaw?: boolean;
  extended?: { thumb?: boolean; index?: boolean; middle?: boolean; ring?: boolean; pinky?: boolean };
  scale?: number;
  wristY?: number;
}): NormalizedLandmark[] {
  const { palmForRightRaw = true, extended = {}, scale = 1, wristY = 0.75 } = opts;
  const lm: NormalizedLandmark[] = Array.from({ length: 21 }, () => ({
    x: 0.5,
    y: wristY,
    z: 0,
    visibility: 1,
  }));

  const dir = palmForRightRaw ? 1 : -1;
  const s = scale;

  lm[0] = { x: 0.5, y: wristY, z: 0, visibility: 1 };

  // Thumb
  lm[1] = { x: 0.5 + dir * 0.05 * s, y: wristY - 0.07 * s, z: 0, visibility: 1 };
  lm[2] = { x: 0.5 + dir * 0.08 * s, y: wristY - 0.14 * s, z: 0, visibility: 1 };
  lm[3] = extended.thumb
    ? { x: 0.5 + dir * 0.13 * s, y: wristY - 0.19 * s, z: 0, visibility: 1 }
    : { x: 0.5 + dir * 0.02 * s, y: wristY - 0.17 * s, z: 0, visibility: 1 };
  lm[4] = extended.thumb
    ? { x: 0.5 + dir * 0.17 * s, y: wristY - 0.24 * s, z: 0, visibility: 1 }
    : { x: 0.5 - dir * 0.02 * s, y: wristY - 0.19 * s, z: 0, visibility: 1 };

  const buildFinger = (
    mcpIdx: number,
    xOffset: number,
    isUp: boolean
  ): void => {
    const mcpX = 0.5 + dir * xOffset * s;
    const mcpY = wristY - 0.23 * s;
    lm[mcpIdx] = { x: mcpX, y: mcpY, z: 0, visibility: 1 };
    if (isUp) {
      lm[mcpIdx + 1] = { x: mcpX, y: mcpY - 0.08 * s, z: 0, visibility: 1 };
      lm[mcpIdx + 2] = { x: mcpX, y: mcpY - 0.14 * s, z: 0, visibility: 1 };
      lm[mcpIdx + 3] = { x: mcpX, y: mcpY - 0.2 * s, z: 0, visibility: 1 };
    } else {
      lm[mcpIdx + 1] = { x: mcpX, y: mcpY - 0.04 * s, z: 0, visibility: 1 };
      lm[mcpIdx + 2] = { x: mcpX, y: mcpY + 0.03 * s, z: 0, visibility: 1 };
      lm[mcpIdx + 3] = { x: mcpX, y: mcpY + 0.07 * s, z: 0, visibility: 1 };
    }
  };

  buildFinger(5, 0.05, Boolean(extended.index));
  buildFinger(9, 0.01, Boolean(extended.middle));
  buildFinger(13, -0.03, Boolean(extended.ring));
  buildFinger(17, -0.07, Boolean(extended.pinky));

  return lm;
}

describe('vision/handTracker', () => {
  it('detects palm vs back orientation accurately for physical Right and Left hands', () => {
    const rightPalmRaw = makeHandLandmarks({ palmForRightRaw: true });
    const rightPalm = detectHandOrientation(rightPalmRaw, 'Left', true);
    expect(rightPalm.physicalSide).toBe('Right');
    expect(rightPalm.orientation).toBe('palm');

    const rightBackRaw = makeHandLandmarks({ palmForRightRaw: false });
    const rightBack = detectHandOrientation(rightBackRaw, 'Left', true);
    expect(rightBack.physicalSide).toBe('Right');
    expect(rightBack.orientation).toBe('back');

    const leftPalm = detectHandOrientation(rightBackRaw, 'Right', true);
    expect(leftPalm.physicalSide).toBe('Left');
    expect(leftPalm.orientation).toBe('palm');
  });

  it('counts extended fingers 0..5 across palm and back poses', () => {
    expect(detectExtendedFingers(makeHandLandmarks({ extended: {} })).count).toBe(0);
    expect(
      detectExtendedFingers(makeHandLandmarks({ extended: { index: true, middle: true } })).count
    ).toBe(2);
    expect(
      detectExtendedFingers(
        makeHandLandmarks({ extended: { index: true, middle: true, ring: true, pinky: true } })
      ).count
    ).toBe(4);
    expect(
      detectExtendedFingers(
        makeHandLandmarks({
          extended: { thumb: true, index: true, middle: true, ring: true, pinky: true },
        })
      ).count
    ).toBe(5);
  });

  it('maps palm (1-5) and back (1-2 -> VI, VII)', () => {
    expect(mapGestureToDegree('palm', 1)).toBe(1);
    expect(mapGestureToDegree('palm', 5)).toBe(5);
    expect(mapGestureToDegree('back', 1)).toBe(6);
    expect(mapGestureToDegree('back', 2)).toBe(7);
    expect(mapGestureToDegree('back', 3)).toBeNull();
  });

  it('maps secondary hand openness to Cutoff (100-14000 Hz) and screen height to Resonance Q (0.7-15)', () => {
    const fist = makeHandLandmarks({ extended: {} });
    const open = makeHandLandmarks({
      extended: { thumb: true, index: true, middle: true, ring: true, pinky: true },
    });

    expect(computeHandOpenness(open)).toBeGreaterThan(computeHandOpenness(fist));
    expect(mapOpennessToFilterHz(0).hz).toBe(100);
    expect(mapOpennessToFilterHz(1).hz).toBe(14000);

    const lowHand = makeHandLandmarks({ wristY: 0.95 });
    const highHand = makeHandLandmarks({ wristY: 0.25 });
    expect(computeHandHeightNorm(highHand)).toBeGreaterThan(computeHandHeightNorm(lowHand));
    expect(mapHeightToFilterQ(0)).toBe(0.7);
    expect(mapHeightToFilterQ(1)).toBe(15);
  });

  it('debounces palm-to-back flip for ~90ms to avoid firing spurious chords', () => {
    const stabilizer = new GestureStabilizer(90, 0, 400);
    const lmPalm = makeHandLandmarks({ palmForRightRaw: true, extended: { index: true } });
    const mkAnalyzed = (orientation: 'palm' | 'back') => ({
      physicalSide: 'Right' as const,
      rawMediaPipeLabel: 'Left' as const,
      orientation,
      orientationConfidence: 0.9,
      extendedCount: 1,
      fingers: { thumb: false, index: true, middle: false, ring: false, pinky: false },
      palmSize: 0.23,
      handOpenness: 0.4,
      handHeightNorm: 0.5,
      landmarks: lmPalm,
    });

    const t0 = stabilizer.updatePrimary(mkAnalyzed('palm'), 1000);
    expect(t0.orientation).toBe('palm');
    expect(t0.degree).toBe(1);

    const t40 = stabilizer.updatePrimary(mkAnalyzed('back'), 1040);
    expect(t40.orientation).toBe('palm');
    expect(t40.isDebouncingOrientation).toBe(true);

    const t135 = stabilizer.updatePrimary(mkAnalyzed('back'), 1135);
    expect(t135.orientation).toBe('back');
    expect(t135.isDebouncingOrientation).toBe(false);
    expect(t135.degree).toBe(6);
  });

  it('detects vertical Y motion ONLY of active raised fingers with 400ms hold window', () => {
    // Degree 2: Index (idx 8) + Middle (idx 12) raised
    const baseLm = makeHandLandmarks({
      palmForRightRaw: true,
      extended: { index: true, middle: true },
    });

    // Moving an inactive finger (ring 16) does NOT trigger active-finger vertical speed
    const moveInactiveOnly = baseLm.map((p, idx) =>
      idx === 16 ? { ...p, y: p.y + 0.08 } : p
    );
    const mask = [false, true, true, false, false] as const;
    expect(
      computeActiveFingersVerticalSpeed(
        computeRelativeFingertipYs(baseLm),
        computeRelativeFingertipYs(moveInactiveOnly),
        mask,
        33
      )
    ).toBe(0);

    // Scale invariance: same palm-normalized vertical displacement yields equal speed regardless of camera Z distance
    const smallHand = makeHandLandmarks({ palmForRightRaw: true, extended: { index: true }, scale: 0.6 });
    const smallMoved = smallHand.map((p, idx) =>
      idx === 8 ? { ...p, y: p.y + 0.05 * 0.6 } : p
    );
    const largeHand = makeHandLandmarks({ palmForRightRaw: true, extended: { index: true }, scale: 1.4 });
    const largeMoved = largeHand.map((p, idx) =>
      idx === 8 ? { ...p, y: p.y + 0.05 * 1.4 } : p
    );
    expect(computePalmSize(largeHand)).toBeGreaterThan(computePalmSize(smallHand));
    const idxMask = [false, true, false, false, false] as const;
    const speedSmall = computeActiveFingersVerticalSpeed(
      computeRelativeFingertipYs(smallHand),
      computeRelativeFingertipYs(smallMoved),
      idxMask,
      33
    );
    const speedLarge = computeActiveFingersVerticalSpeed(
      computeRelativeFingertipYs(largeHand),
      computeRelativeFingertipYs(largeMoved),
      idxMask,
      33
    );
    expect(speedSmall).toBeCloseTo(speedLarge, 3);

    // Moving active fingers vertically (up/down tapping) triggers ARP and holds for 400ms
    const tappedLm = baseLm.map((p, idx) =>
      idx === 8 || idx === 12 ? { ...p, y: p.y + 0.07 } : p
    );

    const stabilizer = new GestureStabilizer(90, 90, 400);
    const mkHand = (lm: NormalizedLandmark[]) => ({
      physicalSide: 'Right' as const,
      rawMediaPipeLabel: 'Left' as const,
      orientation: 'palm' as const,
      orientationConfidence: 0.9,
      extendedCount: 2,
      fingers: { thumb: false, index: true, middle: true, ring: false, pinky: false },
      palmSize: 0.23,
      handOpenness: 0.5,
      handHeightNorm: 0.5,
      landmarks: lm,
    });

    const f0 = stabilizer.updatePrimary(mkHand(baseLm), 1000);
    expect(f0.isFingerPlaying).toBe(false);

    const f1 = stabilizer.updatePrimary(mkHand(tappedLm), 1040);
    expect(f1.isFingerPlaying).toBe(true);

    // Within 400ms hold window -> still ARP ACTIVE
    const fHold = stabilizer.updatePrimary(mkHand(tappedLm), 1300);
    expect(fHold.isFingerPlaying).toBe(true);

    // Past 400ms hold window -> cleanly returns to CHORD HOLD
    const fExpired = stabilizer.updatePrimary(mkHand(tappedLm), 1500);
    expect(fExpired.isFingerPlaying).toBe(false);
  });
});
