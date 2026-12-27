import * as THREE from 'three';

export interface SpurGearOptions {
  teeth: number;
  pitchRadius: number;
  toothDepth?: number;
  thickness?: number;
  rimWidth?: number;
  hubRadius?: number;
  spokeCount?: number;
  spokeWidth?: number;
  bevel?: number;
  rimRivets?: number;
  hasBluedCenterScrew?: boolean;
  hasSteelHub?: boolean;
  radialHubScrews?: number;
  material: THREE.Material;
  accentMaterial?: THREE.Material;
  screwMaterial?: THREE.Material;
}

/**
 * Generates an extruded 2D gear outline with involute-tapered teeth, rounded spoke cutouts,
 * raised bevels, hub boss, optional rim rivets, and watchmaker blued screws.
 */
export function createSpurGear(opts: SpurGearOptions): THREE.Group {
  const group = new THREE.Group();
  const {
    teeth,
    pitchRadius,
    toothDepth = Math.min(0.11, (Math.PI * pitchRadius) / teeth * 0.9),
    thickness = 0.12,
    rimWidth = Math.max(0.13, pitchRadius * 0.18),
    hubRadius = Math.max(0.14, pitchRadius * 0.24),
    spokeCount = 5,
    spokeWidth = Math.max(0.06, pitchRadius * 0.12),
    bevel = 0.012,
    rimRivets = 0,
    hasBluedCenterScrew = true,
    hasSteelHub = false,
    radialHubScrews = 0,
    material,
    accentMaterial,
    screwMaterial,
  } = opts;

  const rOuter = pitchRadius + toothDepth * 0.52;
  const rRoot = pitchRadius - toothDepth * 0.48;
  const shape = new THREE.Shape();

  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const aRoot1 = a0 + step * 0.12;
    const aTip1 = a0 + step * 0.27;
    const aTip2 = a0 + step * 0.53;
    const aRoot2 = a0 + step * 0.68;

    const p0x = Math.cos(a0) * rRoot;
    const p0y = Math.sin(a0) * rRoot;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);

    shape.lineTo(Math.cos(aRoot1) * rRoot, Math.sin(aRoot1) * rRoot);
    shape.lineTo(Math.cos(aTip1) * rOuter, Math.sin(aTip1) * rOuter);
    shape.lineTo(Math.cos(aTip2) * rOuter, Math.sin(aTip2) * rOuter);
    shape.lineTo(Math.cos(aRoot2) * rRoot, Math.sin(aRoot2) * rRoot);
  }
  shape.closePath();

  const innerRimR = rRoot - rimWidth;
  if (spokeCount > 0 && innerRimR > hubRadius + 0.07) {
    // Cut rounded sector holes between slim uniform/tapered horological spokes
    const spokeStep = (Math.PI * 2) / spokeCount;
    for (let s = 0; s < spokeCount; s++) {
      const sectorStart = s * spokeStep;
      const sectorEnd = (s + 1) * spokeStep;
      const rIn = hubRadius + 0.025;
      const rOut = innerRimR;
      const halfAngleIn = Math.asin(Math.min(0.42, (spokeWidth * 0.56) / rIn));
      const halfAngleOut = Math.asin(Math.min(0.42, (spokeWidth * 0.44) / rOut));

      if (sectorEnd - sectorStart <= (halfAngleIn + halfAngleOut) * 1.15) continue;

      const hole = new THREE.Path();
      const segs = 14;
      const aOutStart = sectorStart + halfAngleOut;
      const aOutEnd = sectorEnd - halfAngleOut;
      const aInStart = sectorStart + halfAngleIn;
      const aInEnd = sectorEnd - halfAngleIn;

      hole.moveTo(Math.cos(aInStart) * rIn, Math.sin(aInStart) * rIn);
      // Radial arc along outer inner-rim
      for (let k = 0; k <= segs; k++) {
        const a = aOutStart + ((aOutEnd - aOutStart) * k) / segs;
        hole.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      }
      // Return along inner hub arc
      for (let k = segs; k >= 0; k--) {
        const a = aInStart + ((aInEnd - aInStart) * k) / segs;
        hole.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      hole.closePath();
      shape.holes.push(hole);
    }
  } else {
    // Solid center bore hole
    const bore = new THREE.Path();
    bore.absarc(0, 0, Math.min(0.06, pitchRadius * 0.2), 0, Math.PI * 2, true);
    shape.holes.push(bore);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -thickness / 2);

  const gearMesh = new THREE.Mesh(geo, material);
  gearMesh.castShadow = true;
  gearMesh.receiveShadow = true;
  group.add(gearMesh);

  // Raised hub boss
  const bossGeo = new THREE.CylinderGeometry(
    hubRadius * 0.72,
    hubRadius * 0.78,
    thickness + 0.055,
    28
  );
  bossGeo.rotateX(Math.PI / 2);
  const bossMat = hasSteelHub && accentMaterial ? accentMaterial : material;
  const boss = new THREE.Mesh(bossGeo, bossMat);
  boss.castShadow = true;
  boss.receiveShadow = true;
  group.add(boss);

  // Optional decorative rim rivets (like the hero outer brass ring in the photo!)
  if (rimRivets > 0) {
    const rivetR = (rRoot + innerRimR) * 0.5;
    const rivetGeo = new THREE.CylinderGeometry(0.018, 0.022, thickness + 0.032, 10);
    rivetGeo.rotateX(Math.PI / 2);
    const inst = new THREE.InstancedMesh(rivetGeo, accentMaterial ?? material, rimRivets);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rimRivets; i++) {
      const a = (i / rimRivets) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * rivetR, Math.sin(a) * rivetR, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.castShadow = true;
    group.add(inst);
  }

  // Optional radial blued screws around hub
  if (radialHubScrews > 0 && screwMaterial) {
    const rScrew = hubRadius * 0.5;
    for (let i = 0; i < radialHubScrews; i++) {
      const a = (i / radialHubScrews) * Math.PI * 2 + 0.35;
      const sc = createBluedScrew(0.028, 0.024, screwMaterial);
      sc.position.set(Math.cos(a) * rScrew, Math.sin(a) * rScrew, thickness / 2 + 0.025);
      group.add(sc);
    }
  }

  // Center watchmaker blued screw
  if (hasBluedCenterScrew && screwMaterial) {
    const centerScrew = createBluedScrew(
      Math.max(0.032, Math.min(0.075, hubRadius * 0.38)),
      0.032,
      screwMaterial
    );
    centerScrew.position.set(0, 0, thickness / 2 + 0.028);
    group.add(centerScrew);
  }

  return group;
}

/**
 * Creates a multi-ring slotted concentric cam wheel (like the intricate silver-steel
 * inner wheels nested inside the main brass ring in the reference photograph).
 */
export function createConcentricCamWheel(opts: {
  outerRadius: number;
  teeth?: number;
  thickness?: number;
  material: THREE.Material;
  screwMaterial?: THREE.Material;
}): THREE.Group {
  const { outerRadius, teeth = 72, thickness = 0.075, material, screwMaterial } = opts;
  const group = new THREE.Group();

  // Outer toothed steel ring
  const outerRing = createSpurGear({
    teeth,
    pitchRadius: outerRadius,
    toothDepth: 0.055,
    thickness,
    rimWidth: outerRadius * 0.14,
    hubRadius: outerRadius * 0.64,
    spokeCount: 8,
    spokeWidth: 0.075,
    bevel: 0.008,
    hasBluedCenterScrew: false,
    material,
  });
  group.add(outerRing);

  // Inner concentric cam spider ring
  const innerRing = createSpurGear({
    teeth: Math.floor(teeth * 0.65),
    pitchRadius: outerRadius * 0.64,
    toothDepth: 0.032,
    thickness: thickness * 1.12,
    rimWidth: outerRadius * 0.11,
    hubRadius: outerRadius * 0.24,
    spokeCount: 5,
    spokeWidth: 0.068,
    bevel: 0.008,
    hasBluedCenterScrew: true,
    radialHubScrews: 3,
    material,
    screwMaterial,
  });
  innerRing.rotation.z = 0.28;
  group.add(innerRing);

  return group;
}

/**
 * Creates a slotted watchmaker blued-steel dome screw oriented along +Z.
 */
export function createBluedScrew(
  radius: number,
  height: number,
  material: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const capGeo = new THREE.CylinderGeometry(radius * 0.92, radius, height, 18);
  capGeo.rotateX(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, material);
  cap.castShadow = true;
  g.add(cap);

  const domeGeo = new THREE.SphereGeometry(radius * 0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45);
  domeGeo.rotateX(Math.PI / 2);
  domeGeo.scale(1, 1, 0.35);
  const dome = new THREE.Mesh(domeGeo, material);
  dome.position.z = height * 0.45;
  g.add(dome);

  // Subtle dark screw slot
  const slotGeo = new THREE.BoxGeometry(radius * 1.55, radius * 0.22, height * 0.35);
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x060b18, roughness: 0.8 });
  const slot = new THREE.Mesh(slotGeo, slotMat);
  slot.position.z = height * 0.62;
  slot.rotation.z = Math.random() * Math.PI;
  g.add(slot);

  return g;
}

/**
 * Creates a coiled 3D helical steel spring along the Y axis from y=0 to y=height.
 */
export function createHelicalSpring(
  coilRadius: number,
  height: number,
  turns: number,
  wireRadius: number,
  material: THREE.Material
): THREE.Mesh {
  const points: THREE.Vector3[] = [];
  const totalSamples = turns * 22;
  for (let i = 0; i <= totalSamples; i++) {
    const t = i / totalSamples;
    const angle = t * turns * Math.PI * 2;
    const y = t * height;
    points.push(new THREE.Vector3(Math.cos(angle) * coilRadius, y, Math.sin(angle) * coilRadius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, totalSamples, wireRadius, 8, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates a turned flanged brass stanchion pillar with optional acorn finial on top
 * and blued mounting screws on its square base flange.
 */
export function createFlangedPillar(opts: {
  height: number;
  width?: number;
  hasFinial?: boolean;
  brassMat: THREE.Material;
  screwMat: THREE.Material;
}): THREE.Group {
  const { height, width = 0.17, hasFinial = true, brassMat, screwMat } = opts;
  const g = new THREE.Group();

  // Wide square mounting foot
  const footGeo = new THREE.BoxGeometry(width * 2.15, 0.08, width * 2.15);
  const foot = new THREE.Mesh(footGeo, brassMat);
  foot.position.y = 0.04;
  foot.castShadow = true;
  foot.receiveShadow = true;
  g.add(foot);

  // Stepped collar above foot
  const stepGeo = new THREE.BoxGeometry(width * 1.45, 0.09, width * 1.45);
  const step = new THREE.Mesh(stepGeo, brassMat);
  step.position.y = 0.12;
  step.castShadow = true;
  g.add(step);

  // Main column shaft
  const shaftGeo = new THREE.BoxGeometry(width, height - 0.16, width);
  const shaft = new THREE.Mesh(shaftGeo, brassMat);
  shaft.position.y = 0.16 + (height - 0.16) / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  // Top collar cap
  const capGeo = new THREE.BoxGeometry(width * 1.35, 0.07, width * 1.35);
  const cap = new THREE.Mesh(capGeo, brassMat);
  cap.position.y = height;
  cap.castShadow = true;
  g.add(cap);

  // Corner mounting screws on foot
  const off = width * 0.78;
  for (const sx of [-off, off]) {
    for (const sz of [-off, off]) {
      const bolt = createBluedScrew(0.024, 0.025, screwMat);
      bolt.rotation.x = -Math.PI / 2;
      bolt.position.set(sx, 0.09, sz);
      g.add(bolt);
    }
  }

  // Turned brass acorn finial
  if (hasFinial) {
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(width * 0.25, width * 0.42, 0.09, 16),
      brassMat
    );
    neck.position.y = height + 0.075;
    g.add(neck);

    const ball = new THREE.Mesh(new THREE.SphereGeometry(width * 0.36, 16, 14), brassMat);
    ball.position.y = height + 0.15;
    ball.castShadow = true;
    g.add(ball);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(width * 0.16, 0.09, 12), brassMat);
    spire.position.y = height + 0.22;
    g.add(spire);
  }

  return g;
}

/**
 * Creates a toothed brass linear rack bar along the X axis.
 */
export function createLinearRack(
  length: number,
  teeth: number,
  thickness: number,
  height: number,
  material: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  const halfL = length / 2;
  const toothPitch = length / teeth;
  const toothH = 0.055;

  shape.moveTo(-halfL, 0);
  shape.lineTo(halfL, 0);
  shape.lineTo(halfL, height - toothH);

  for (let i = teeth - 1; i >= 0; i--) {
    const xRight = -halfL + (i + 1) * toothPitch;
    const xLeft = -halfL + i * toothPitch;
    const mid1 = xLeft + toothPitch * 0.28;
    const mid2 = xLeft + toothPitch * 0.72;
    shape.lineTo(xRight, height - toothH);
    shape.lineTo(mid2, height);
    shape.lineTo(mid1, height);
    shape.lineTo(xLeft, height - toothH);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -thickness / 2);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates a rounded-end articulated mechanical linkage rod between (0,0) and (length, 0) in XY.
 */
export function createLinkageArm(
  length: number,
  width: number,
  thickness: number,
  material: THREE.Material,
  screwMaterial?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const r = width / 2;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  shape.absarc(length, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness / 2);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  if (screwMaterial) {
    const s1 = createBluedScrew(r * 0.55, 0.024, screwMaterial);
    s1.position.set(0, 0, thickness / 2 + 0.012);
    g.add(s1);

    const s2 = createBluedScrew(r * 0.55, 0.024, screwMaterial);
    s2.position.set(length, 0, thickness / 2 + 0.012);
    g.add(s2);
  }

  return g;
}

/**
 * Creates a brass skeletonized clockwork arch/frame plate with circular cutouts.
 */
export function createArchFramePlate(
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number,
  thickness: number,
  material: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  const segs = 48;

  for (let i = 0; i <= segs; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / segs;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startAngle + ((endAngle - startAngle) * i) / segs;
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness / 2);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
