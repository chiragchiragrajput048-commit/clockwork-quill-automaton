import * as THREE from 'three';

export interface CinemaCameraState {
  shotNumber: number;
  totalShots: number;
  shotLabel: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
}

interface ShotCurve {
  shotNumber: number;
  label: string;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
}

const ASSEMBLY_SHOTS: ShotCurve[] = [
  {
    shotNumber: 1,
    label: 'Low Crane Plinth Assembly',
    startPos: new THREE.Vector3(-10.4, 3.2, 11.8),
    endPos: new THREE.Vector3(-6.8, 5.1, 10.6),
    startTarget: new THREE.Vector3(0.0, 2.0, 0.3),
    endTarget: new THREE.Vector3(0.1, 2.8, 0.0),
  },
  {
    shotNumber: 2,
    label: 'Clockwork Tower Orbit',
    startPos: new THREE.Vector3(5.2, 5.4, 8.2),
    endPos: new THREE.Vector3(1.1, 5.0, 6.8),
    startTarget: new THREE.Vector3(0.2, 3.8, -0.5),
    endTarget: new THREE.Vector3(0.1, 4.0, -0.6),
  },
];

const WRITING_SHOTS: ShotCurve[] = [
  {
    shotNumber: 3,
    label: 'Winding Crank & Escapement',
    startPos: new THREE.Vector3(4.9, 6.2, 4.3),
    endPos: new THREE.Vector3(4.1, 5.7, 5.1),
    startTarget: new THREE.Vector3(2.0, 5.2, -0.85),
    endTarget: new THREE.Vector3(1.6, 4.9, -0.75),
  },
  {
    shotNumber: 4,
    label: 'Quill & Parchment Tracking',
    startPos: new THREE.Vector3(-2.7, 3.45, 5.1),
    endPos: new THREE.Vector3(1.85, 3.35, 4.85),
    startTarget: new THREE.Vector3(-0.35, 1.62, 1.48),
    endTarget: new THREE.Vector3(0.05, 1.62, 1.48),
  },
  {
    shotNumber: 5,
    label: 'Grand Hero Reveal',
    startPos: new THREE.Vector3(2.2, 4.3, 8.0),
    endPos: new THREE.Vector3(-9.15, 6.05, 13.75),
    startTarget: new THREE.Vector3(0.1, 2.5, 0.2),
    endTarget: new THREE.Vector3(0.12, 2.82, -0.05),
  },
];

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * THREE.MathUtils.clamp(t, 0, 1)) - 1) / 2;
}

/**
 * Evaluates the automated multi-angle camera pose across assembly & writing phases.
 */
export function evaluateCinemaShot(
  phase: 'dispersing' | 'assembling' | 'writing' | 'finale',
  phaseProgress: number
): CinemaCameraState {
  const p = THREE.MathUtils.clamp(phaseProgress, 0, 1);

  if (phase === 'dispersing') {
    return {
      shotNumber: 1,
      totalShots: 5,
      shotLabel: 'Preparing Exploded Stage',
      position: new THREE.Vector3(-9.6, 4.2, 12.6),
      target: new THREE.Vector3(0.1, 2.6, 0.0),
    };
  }

  if (phase === 'assembling') {
    if (p < 0.48) {
      const s = ASSEMBLY_SHOTS[0];
      const u = easeInOutSine(p / 0.48);
      return {
        shotNumber: s.shotNumber,
        totalShots: 5,
        shotLabel: s.label,
        position: s.startPos.clone().lerp(s.endPos, u),
        target: s.startTarget.clone().lerp(s.endTarget, u),
      };
    }
    const s = ASSEMBLY_SHOTS[1];
    const u = easeInOutSine((p - 0.48) / 0.52);
    return {
      shotNumber: s.shotNumber,
      totalShots: 5,
      shotLabel: s.label,
      position: s.startPos.clone().lerp(s.endPos, u),
      target: s.startTarget.clone().lerp(s.endTarget, u),
    };
  }

  if (phase === 'writing') {
    if (p < 0.24) {
      const s = WRITING_SHOTS[0];
      const u = easeInOutSine(p / 0.24);
      return {
        shotNumber: s.shotNumber,
        totalShots: 5,
        shotLabel: s.label,
        position: s.startPos.clone().lerp(s.endPos, u),
        target: s.startTarget.clone().lerp(s.endTarget, u),
      };
    }
    if (p < 0.78) {
      const s = WRITING_SHOTS[1];
      const u = easeInOutSine((p - 0.24) / 0.54);
      return {
        shotNumber: s.shotNumber,
        totalShots: 5,
        shotLabel: s.label,
        position: s.startPos.clone().lerp(s.endPos, u),
        target: s.startTarget.clone().lerp(s.endTarget, u),
      };
    }
    const s = WRITING_SHOTS[2];
    const u = easeInOutSine((p - 0.78) / 0.22);
    return {
      shotNumber: s.shotNumber,
      totalShots: 5,
      shotLabel: s.label,
      position: s.startPos.clone().lerp(s.endPos, u),
      target: s.startTarget.clone().lerp(s.endTarget, u),
    };
  }

  // Finale hold at Hero Reference
  const last = WRITING_SHOTS[2];
  return {
    shotNumber: 5,
    totalShots: 5,
    shotLabel: 'Museum Showcase Finale',
    position: last.endPos.clone(),
    target: last.endTarget.clone(),
  };
}
