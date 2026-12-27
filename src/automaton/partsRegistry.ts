import * as THREE from 'three';

export interface AutomatonPart {
  id: string;
  name: string;
  spec: string;
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  phaseName: string;
  orderIndex: number;
  object: THREE.Object3D;
  assembledPos: THREE.Vector3;
  assembledRot: THREE.Euler;
  explodedPos: THREE.Vector3;
  explodedRot: THREE.Euler;
  /** Optional parent kinematic reference so moving carriages carry their parts cleanly when assembled */
  kinematicParent?: THREE.Object3D;
}

export class PartsRegistry {
  public readonly parts: AutomatonPart[] = [];
  private partByMesh = new WeakMap<THREE.Object3D, AutomatonPart>();

  public register(
    opts: Omit<
      AutomatonPart,
      'assembledPos' | 'assembledRot' | 'explodedPos' | 'explodedRot' | 'orderIndex'
    > & {
      explodedOffset: THREE.Vector3;
      explodedRotOffset?: THREE.Euler;
    }
  ): AutomatonPart {
    const assembledPos = opts.object.position.clone();
    const assembledRot = opts.object.rotation.clone();

    const explodedPos = assembledPos.clone().add(opts.explodedOffset);
    const eRot = opts.explodedRotOffset ?? new THREE.Euler(0, 0, 0);
    const explodedRot = new THREE.Euler(
      assembledRot.x + eRot.x,
      assembledRot.y + eRot.y,
      assembledRot.z + eRot.z
    );

    const part: AutomatonPart = {
      id: opts.id,
      name: opts.name,
      spec: opts.spec,
      phase: opts.phase,
      phaseName: opts.phaseName,
      orderIndex: this.parts.length,
      object: opts.object,
      assembledPos,
      assembledRot,
      explodedPos,
      explodedRot,
      kinematicParent: opts.kinematicParent,
    };

    this.parts.push(part);
    opts.object.traverse((child) => {
      this.partByMesh.set(child, part);
    });

    return part;
  }

  public findPartForObject(obj: THREE.Object3D | null): AutomatonPart | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      const found = this.partByMesh.get(cur);
      if (found) return found;
      cur = cur.parent;
    }
    return null;
  }

  /**
   * Interpolates every registered part between its exploded and assembled states.
   * `progress` in [0, 1] can be sequential (during animated build) or uniform (manual slider).
   */
  public applyAssemblyState(globalProgress: number, sequential = true): {
    lockedCount: number;
    activePart: AutomatonPart | null;
  } {
    const total = this.parts.length;
    if (total === 0) return { lockedCount: 0, activePart: null };

    const p = THREE.MathUtils.clamp(globalProgress, 0, 1);
    let lockedCount = 0;
    let activePart: AutomatonPart | null = null;

    // Slight overlap between parts for a crisp kinetic cascade
    const windowWidth = sequential ? 0.14 : 1.0;

    for (let i = 0; i < total; i++) {
      const part = this.parts[i];
      let localT: number;

      if (!sequential) {
        localT = easeOutCubic(p);
      } else {
        const start = (i / total) * (1 - windowWidth);
        const end = start + windowWidth;
        const raw = THREE.MathUtils.clamp((p - start) / (end - start), 0, 1);
        // Subtle mechanical settle ease with tiny click snap at end
        localT = easeOutBackSubtle(raw);
        if (raw > 0 && raw < 1) activePart = part;
      }

      if (localT >= 0.995) lockedCount++;

      part.object.position.lerpVectors(part.explodedPos, part.assembledPos, localT);
      part.object.rotation.x = THREE.MathUtils.lerp(part.explodedRot.x, part.assembledRot.x, localT);
      part.object.rotation.y = THREE.MathUtils.lerp(part.explodedRot.y, part.assembledRot.y, localT);
      part.object.rotation.z = THREE.MathUtils.lerp(part.explodedRot.z, part.assembledRot.z, localT);
    }

    return { lockedCount, activePart };
  }
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBackSubtle(x: number): number {
  const c1 = 0.85;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}
