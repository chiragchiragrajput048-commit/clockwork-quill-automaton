import * as THREE from 'three';
import { MaterialSuite } from '../materials/pbrMaterials';
import {
  createArchFramePlate,
  createBluedScrew,
  createConcentricCamWheel,
  createFlangedPillar,
  createHelicalSpring,
  createLinearRack,
  createLinkageArm,
  createSpurGear,
} from '../geometry/gearBuilder';
import { PartsRegistry } from './partsRegistry';

export interface GearDriveNode {
  mesh: THREE.Object3D;
  ratio: number; // relative to main wheel angular speed
}

export interface LinkageSegment {
  arm: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRotZ: number;
  amp: number;
  phase: number;
}

export interface KinematicsUpdateInput {
  dt: number;
  targetPaperU: number;
  targetPaperV: number;
  penDownAmount: number;
  /** Exact main-wheel angle delta in radians for this frame (auto speed * dt, or crankDelta / 2.4) */
  wheelDeltaAngle: number;
  /** Visual oscillation intensity [0..1+] */
  activityLevel: number;
}

export interface AutomatonRig {
  root: THREE.Group;
  registry: PartsRegistry;
  gears: GearDriveNode[];
  crankArm: THREE.Object3D;
  crankHitTarget: THREE.Object3D;
  setCrankHalo: (opacity: number) => void;
  getCrankPivotWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getCrankAngle: () => number;
  frontSpurGear: THREE.Object3D;
  frontPinionGear: THREE.Object3D;
  frontConnectingRod: THREE.Object3D;
  zCarriage: THREE.Group;
  xCarriage: THREE.Group;
  platenGroup: THREE.Group;
  paperMesh: THREE.Mesh;
  /** World-space position helper for the parchment center when carriages are at (0,0) */
  paperLocalOrigin: THREE.Vector3;
  paperWidth: number;
  paperDepth: number;
  /** Articulated quill kinematics */
  quillBridgePivot: THREE.Group;
  quillSlideArm: THREE.Group;
  quillPitchHolder: THREE.Group;
  quillNibTip: THREE.Object3D;
  /** Dynamic rocker linkages & cam followers */
  rockers: LinkageSegment[];
  pushrods: { obj: THREE.Object3D; baseY: number; phase: number; amp: number }[];
  updateKinematics: (
    input: KinematicsUpdateInput
  ) => { nibPaperU: number; nibPaperV: number; nibHeight: number; crankAngle: number };
}

/** Builds a curved tapered 3D feather quill (rachis shaft + cambered barred feather vane + brass ferrule + gold nib) */
function createFeatherQuillAssembly(mats: MaterialSuite): {
  quillWhole: THREE.Group;
  nibTipMarker: THREE.Object3D;
} {
  const quillWhole = new THREE.Group();

  // Origin (0,0,0) of quillWhole is the EXACT tip of the gold split nib!
  // Quill leans upward-back-right at a graceful calligraphic slant matching the reference photo.
  const slantGroup = new THREE.Group();
  slantGroup.rotation.z = -0.43; // leans upper feather gracefully right toward central hub
  slantGroup.rotation.x = -0.34; // leans upper feather backward toward the wheel hub
  quillWhole.add(slantGroup);

  // 1. Gold Split Nib (tip right at 0,0,0)
  const nibCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.036, 0.22, 14, 1, false),
    mats.goldNib
  );
  nibCone.rotation.x = Math.PI; // point downward to (0,0,0)
  nibCone.position.y = 0.11;
  nibCone.castShadow = true;
  slantGroup.add(nibCone);

  const inkDrop = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), mats.inkTip);
  inkDrop.position.y = 0.012;
  slantGroup.add(inkDrop);

  // 2. Stepped Turned Brass Ferrule / Pen Holder Sleeve
  const ferrule1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.038, 0.28, 20),
    mats.polishedBrass
  );
  ferrule1.position.y = 0.34;
  ferrule1.castShadow = true;
  slantGroup.add(ferrule1);

  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.015, 10, 24),
    mats.polishedBrass
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.45;
  slantGroup.add(collarRing);

  const ferruleClamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.058, 0.18, 20),
    mats.satinBrass
  );
  ferruleClamp.position.y = 0.56;
  ferruleClamp.castShadow = true;
  slantGroup.add(ferruleClamp);

  // Blued tension thumbscrew on ferrule
  const thumbScrew = createBluedScrew(0.025, 0.04, mats.bluedSteel);
  thumbScrew.rotation.y = Math.PI / 2;
  thumbScrew.position.set(0.065, 0.56, 0);
  slantGroup.add(thumbScrew);

  // 3. Curved Natural Rachis Shaft (calamus through plume tip)
  const shaftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.52, 0),
    new THREE.Vector3(0.02, 1.15, -0.02),
    new THREE.Vector3(0.07, 1.85, -0.06),
    new THREE.Vector3(0.15, 2.55, -0.14),
    new THREE.Vector3(0.24, 3.12, -0.24),
  ]);
  const shaftGeo = new THREE.TubeGeometry(shaftCurve, 36, 0.022, 10, false);
  // Taper tube vertices smoothly along y
  const sPos = shaftGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const y = sPos.getY(i);
    const t = THREE.MathUtils.clamp((y - 0.52) / 2.6, 0, 1);
    const center = shaftCurve.getPoint(t);
    const scale = 1 - t * 0.72;
    sPos.setXYZ(
      i,
      center.x + (sPos.getX(i) - center.x) * scale,
      center.y + (sPos.getY(i) - center.y) * scale,
      center.z + (sPos.getZ(i) - center.z) * scale
    );
  }
  shaftGeo.computeVertexNormals();
  const shaftMesh = new THREE.Mesh(shaftGeo, mats.featherShaft);
  shaftMesh.castShadow = true;
  slantGroup.add(shaftMesh);

  // 4. Sculpted 3D Cambered Feather Vane Mesh following the rachis curve
  const segU = 14;
  const segV = 42;
  const vaneGeo = new THREE.PlaneGeometry(0.54, 2.48, segU, segV);
  const vPos = vaneGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const localX = vPos.getX(i); // [-0.27, 0.27]
    const localY = vPos.getY(i); // [-1.24, 1.24]
    const vNorm = (localY + 1.24) / 2.48; // 0 (bottom) -> 1 (top)
    const curvePt = shaftCurve.getPoint(THREE.MathUtils.clamp(0.14 + vNorm * 0.86, 0, 1));
    // Natural feather cross-section camber (convex front, concave back)
    const camberZ = -Math.pow(Math.abs(localX) * 2.2, 1.6) * 0.065;
    // Gentle twist along plume
    const twist = vNorm * 0.22;
    const rx = localX * Math.cos(twist);
    const rz = localX * Math.sin(twist) + camberZ;
    vPos.setXYZ(i, curvePt.x + rx, curvePt.y, curvePt.z + rz);
  }
  vaneGeo.computeVertexNormals();
  const vaneMesh = new THREE.Mesh(vaneGeo, mats.featherVane);
  vaneMesh.castShadow = true;
  slantGroup.add(vaneMesh);

  const nibTipMarker = new THREE.Object3D();
  nibTipMarker.position.set(0, 0, 0);
  quillWhole.add(nibTipMarker);

  return { quillWhole, nibTipMarker };
}

/** Creates a stepped rounded-corner wooden plinth slab */
function createBeveledPlinthSlab(
  width: number,
  depth: number,
  height: number,
  cornerRadius: number,
  bevel: number,
  material: THREE.Material
): THREE.Mesh {
  const hw = width / 2 - bevel;
  const hd = depth / 2 - bevel;
  const r = Math.min(cornerRadius, hw * 0.4, hd * 0.4);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  // Normalize UVs nicely for horizontal wood grain wrap
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + width / 2) / width, (pos.getZ(i) + depth / 2) / depth + pos.getY(i) * 0.4);
  }
  uv.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildAutomaton(mats: MaterialSuite): AutomatonRig {
  const root = new THREE.Group();
  const registry = new PartsRegistry();
  const gears: GearDriveNode[] = [];
  const rockers: LinkageSegment[] = [];
  const pushrods: { obj: THREE.Object3D; baseY: number; phase: number; amp: number }[] = [];

  // =========================================================================
  // PHASE 1: WALNUT PLINTH, BRASS FEET, BEADED INLAY & ENGRAVED NAMEPLATE
  // =========================================================================
  const footCoords: [number, number, string][] = [
    [-4.6, 2.95, 'Front-Left Brass Foot'],
    [4.6, 2.95, 'Front-Right Brass Foot'],
    [-4.6, -2.95, 'Rear-Left Brass Foot'],
    [4.6, -2.95, 'Rear-Right Brass Foot'],
  ];
  footCoords.forEach(([fx, fz, label], idx) => {
    const foot = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.09, 20), mats.polishedBrass);
    pad.position.y = 0.045;
    pad.castShadow = true;
    foot.add(pad);
    foot.position.set(fx, 0, fz);
    root.add(foot);
    registry.register({
      id: `foot-${idx}`,
      name: label,
      spec: 'Turned brass isolation plinth foot',
      phase: 1,
      phaseName: 'Walnut Plinth & Inlay',
      object: foot,
      explodedOffset: new THREE.Vector3(Math.sign(fx) * 0.8, -0.7, Math.sign(fz) * 0.8),
    });
  });

  // Lower Walnut Tier
  const lowerWood = createBeveledPlinthSlab(10.1, 6.7, 0.34, 0.2, 0.045, mats.walnutWood);
  lowerWood.position.set(0, 0.12, 0);
  root.add(lowerWood);
  registry.register({
    id: 'plinth-lower',
    name: 'Lower Walnut Plinth Skirt',
    spec: 'Hand-rubbed solid walnut stepped molding',
    phase: 1,
    phaseName: 'Walnut Plinth & Inlay',
    object: lowerWood,
    explodedOffset: new THREE.Vector3(0, -0.5, 0),
  });

  // Beaded Brass Waist Inlay Strip (matching the golden dotted trim in the reference!)
  const inlayGroup = new THREE.Group();
  const inlayFrame = createBeveledPlinthSlab(9.88, 6.48, 0.06, 0.18, 0.012, mats.polishedBrass);
  inlayGroup.add(inlayFrame);
  // Decorative perimeter brass beading dots
  const beadGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const beadsCountX = 48;
  const beadsCountZ = 32;
  const totalBeads = beadsCountX * 2 + beadsCountZ * 2;
  const beadInst = new THREE.InstancedMesh(beadGeo, mats.polishedBrass, totalBeads);
  const dummy = new THREE.Object3D();
  let bIdx = 0;
  for (let i = 0; i < beadsCountX; i++) {
    const x = -4.78 + (i / (beadsCountX - 1)) * 9.56;
    for (const z of [-3.23, 3.23]) {
      dummy.position.set(x, 0.03, z);
      dummy.updateMatrix();
      beadInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  for (let i = 0; i < beadsCountZ; i++) {
    const z = -3.1 + (i / (beadsCountZ - 1)) * 6.2;
    for (const x of [-4.93, 4.93]) {
      dummy.position.set(x, 0.03, z);
      dummy.updateMatrix();
      beadInst.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  inlayGroup.add(beadInst);
  inlayGroup.position.set(0, 0.43, 0);
  root.add(inlayGroup);
  registry.register({
    id: 'brass-inlay',
    name: 'Beaded Brass Waist Inlay',
    spec: 'Hand-pearled solid brass mitered trim',
    phase: 1,
    phaseName: 'Walnut Plinth & Inlay',
    object: inlayGroup,
    explodedOffset: new THREE.Vector3(0, 0.35, 0.9),
  });

  // Upper Walnut Deck
  const upperWood = createBeveledPlinthSlab(9.72, 6.32, 0.39, 0.16, 0.04, mats.walnutWood);
  upperWood.position.set(0, 0.48, 0);
  root.add(upperWood);
  registry.register({
    id: 'plinth-upper',
    name: 'Upper Walnut Instrument Deck',
    spec: 'Varnished walnut precision mounting bed (y = 0.85)',
    phase: 1,
    phaseName: 'Walnut Plinth & Inlay',
    object: upperWood,
    explodedOffset: new THREE.Vector3(0, 0.65, 0),
  });

  // Engraved Front Brass Nameplate
  const plaqueGroup = new THREE.Group();
  const plaqueBacking = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 0.46, 0.04),
    mats.satinBrass
  );
  plaqueGroup.add(plaqueBacking);
  const plaqueFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.34, 0.42),
    mats.nameplate.material
  );
  plaqueFace.position.z = 0.022;
  plaqueGroup.add(plaqueFace);
  for (const rx of [-1.04, 1.04]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), mats.polishedBrass);
    rivet.position.set(rx, 0, 0.022);
    plaqueGroup.add(rivet);
  }
  plaqueGroup.position.set(0, 0.62, 3.16);
  root.add(plaqueGroup);
  registry.register({
    id: 'front-nameplate',
    name: 'Engraved Brass Nameplate',
    spec: 'Live chemically etched brass signature plaque',
    phase: 1,
    phaseName: 'Walnut Plinth & Inlay',
    object: plaqueGroup,
    explodedOffset: new THREE.Vector3(0, 0.1, 1.9),
  });

  // =========================================================================
  // PHASE 2: X-Y STAGE, CORNER STANCHIONS, SPRINGS, RAILS & WRITING PLATEN
  // =========================================================================
  const deckY = 0.84;

  // 4 Outer Corner Finial Stanchions
  const outerCorners: [number, number, string][] = [
    [-3.95, 2.42, 'Front-Left Corner Finial Post'],
    [3.95, 2.42, 'Front-Right Corner Finial Post'],
    [-3.95, 0.35, 'Rear-Left Corner Finial Post'],
    [3.95, 0.35, 'Rear-Right Corner Finial Post'],
  ];
  outerCorners.forEach(([cx, cz, label], idx) => {
    const post = createFlangedPillar({
      height: 0.72,
      width: 0.16,
      hasFinial: true,
      brassMat: mats.polishedBrass,
      screwMat: mats.bluedSteel,
    });
    post.position.set(cx, deckY, cz);
    root.add(post);
    registry.register({
      id: `outer-post-${idx}`,
      name: label,
      spec: 'Flanged brass stanchion with turned acorn finial & blued bolts',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: post,
      explodedOffset: new THREE.Vector3(Math.sign(cx) * 1.1, 1.25, cz > 1.2 ? 0.9 : -0.4),
    });
  });

  // 4 Inner Bridge Pillars + Cross Tie-Bars + Floor Suspension Springs
  const innerPillars: [number, number, string][] = [
    [-2.95, 2.18, 'Front-Left Inner Rail Bridge'],
    [2.95, 2.18, 'Front-Right Inner Rail Bridge'],
    [-2.95, 0.55, 'Rear-Left Inner Rail Bridge'],
    [2.95, 0.55, 'Rear-Right Inner Rail Bridge'],
  ];
  innerPillars.forEach(([px, pz, label], idx) => {
    const pillar = createFlangedPillar({
      height: 0.86,
      width: 0.17,
      hasFinial: false,
      brassMat: mats.satinBrass,
      screwMat: mats.bluedSteel,
    });
    pillar.position.set(px, deckY, pz);
    root.add(pillar);
    registry.register({
      id: `inner-pillar-${idx}`,
      name: label,
      spec: 'Load-bearing inner rail bridge stanchion',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: pillar,
      explodedOffset: new THREE.Vector3(Math.sign(px) * 0.7, 1.45, pz > 1.2 ? 0.6 : -0.3),
    });
  });

  // Front-Left & Front-Right Crossbars + Helical Suspension Springs into Brass Floor Cups
  for (const side of [-1, 1] as const) {
    const sideLabel = side < 0 ? 'Left' : 'Right';
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.055, 20),
      mats.polishedBrass
    );
    cup.position.set(side * 3.95, deckY + 0.02, 1.72);
    cup.castShadow = true;
    root.add(cup);
    registry.register({
      id: `floor-cup-${sideLabel}`,
      name: `${sideLabel} Spring Floor Grommet`,
      spec: 'Recessed brass deck anchor cup',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: cup,
      explodedOffset: new THREE.Vector3(side * 1.1, 0.75, 0.7),
    });

    const spring = createHelicalSpring(0.068, 0.62, 8, 0.014, mats.machinedSteel);
    spring.position.set(side * 3.95, deckY + 0.04, 1.72);
    root.add(spring);
    registry.register({
      id: `spring-${sideLabel}`,
      name: `${sideLabel} Tension Coil Spring`,
      spec: 'Tempered steel vertical rail damper spring',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: spring,
      explodedOffset: new THREE.Vector3(side * 1.35, 1.65, 0.85),
    });

    // Crossbar connecting outer corner post to inner rail bridge
    const tieBar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 0.11), mats.polishedBrass);
    tieBar.position.set(side * 3.45, deckY + 0.68, 2.3);
    tieBar.rotation.y = side * 0.23;
    tieBar.castShadow = true;
    root.add(tieBar);
    registry.register({
      id: `tiebar-${sideLabel}`,
      name: `${sideLabel} Corner Tie Strut`,
      spec: 'Machined brass lateral bracing bar',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: tieBar,
      explodedOffset: new THREE.Vector3(side * 1.2, 1.9, 1.0),
    });
  }

  // Left & Right Z-Axis Steel Guide Rails + Brass Linear Racks
  for (const side of [-1, 1] as const) {
    const sideLabel = side < 0 ? 'Left' : 'Right';
    const zRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 2.35, 18),
      mats.polishedSteelShaft
    );
    zRail.rotation.x = Math.PI / 2;
    zRail.position.set(side * 3.95, deckY + 0.64, 1.38);
    zRail.castShadow = true;
    root.add(zRail);
    registry.register({
      id: `z-rail-${sideLabel}`,
      name: `${sideLabel} Y-Axis Steel Guide Rod`,
      spec: 'Hardened ground steel cylindrical linear way',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: zRail,
      explodedOffset: new THREE.Vector3(side * 1.65, 1.75, 0.4),
    });

    const rack = createLinearRack(2.15, 28, 0.09, 0.14, mats.polishedBrass);
    rack.rotation.y = Math.PI / 2;
    rack.position.set(side * 2.95, deckY + 0.56, 1.38);
    root.add(rack);
    registry.register({
      id: `rack-${sideLabel}`,
      name: `${sideLabel} Brass Linear Rack`,
      spec: '28-tooth precision linear stage gear rack',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: rack,
      explodedOffset: new THREE.Vector3(side * 1.3, 2.05, 0.25),
    });
  }

  // Front Center Vertical Spur Gear Drive Pedestal (prominent foreground detail!)
  const frontPedestal = new THREE.Group();
  const pedBase = createFlangedPillar({
    height: 0.46,
    width: 0.13,
    hasFinial: false,
    brassMat: mats.polishedBrass,
    screwMat: mats.bluedSteel,
  });
  frontPedestal.add(pedBase);
  frontPedestal.position.set(-0.22, deckY, 2.58);
  root.add(frontPedestal);
  registry.register({
    id: 'front-gear-pedestal',
    name: 'Foreground Gear Pedestal',
    spec: 'Flanged brass front drive bearing mount',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: frontPedestal,
    explodedOffset: new THREE.Vector3(-0.3, 1.0, 1.9),
  });

  const frontSpurGear = createSpurGear({
    teeth: 28,
    pitchRadius: 0.43,
    thickness: 0.085,
    spokeCount: 6,
    rimWidth: 0.095,
    hubRadius: 0.13,
    hasSteelHub: true,
    material: mats.polishedBrass,
    accentMaterial: mats.machinedSteel,
    screwMaterial: mats.bluedSteel,
  });
  frontSpurGear.position.set(-0.22, deckY + 0.48, 2.66);
  root.add(frontSpurGear);
  registry.register({
    id: 'front-spur-gear',
    name: 'Foreground Stage Drive Wheel (28T)',
    spec: '6-spoke brass spur wheel driving platen crank',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: frontSpurGear,
    explodedOffset: new THREE.Vector3(-0.3, 1.4, 2.45),
  });

  const frontPinionGear = createSpurGear({
    teeth: 16,
    pitchRadius: 0.22,
    thickness: 0.075,
    spokeCount: 4,
    rimWidth: 0.06,
    hubRadius: 0.08,
    material: mats.machinedSteel,
    screwMaterial: mats.bluedSteel,
  });
  frontPinionGear.position.set(-0.22, deckY + 0.48, 2.46);
  root.add(frontPinionGear);
  registry.register({
    id: 'front-pinion',
    name: 'Foreground Steel Pinion (16T)',
    spec: 'Machined steel counter-meshing stage pinion',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: frontPinionGear,
    explodedOffset: new THREE.Vector3(-0.3, 1.35, 2.15),
  });

  // Diagonal Front Crank Connecting Rod linking frontSpurGear up to platen carriage
  const frontConnectingRod = createLinkageArm(
    1.12,
    0.085,
    0.042,
    mats.satinBrass,
    mats.bluedSteel
  );
  frontConnectingRod.position.set(-0.22, deckY + 0.48, 2.55);
  frontConnectingRod.rotation.z = 2.48;
  root.add(frontConnectingRod);
  registry.register({
    id: 'front-crank-rod',
    name: 'Platen Drive Connecting Rod',
    spec: 'Articulated steel crank link with blued pivot pins',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: frontConnectingRod,
    explodedOffset: new THREE.Vector3(-0.7, 1.85, 2.65),
  });

  // Moving Y/Z Carriage Cross-Bridge (`zCarriage`) carrying the twin X shafts & paper platen!
  const zCarriageBaseZ = 1.48;
  const zCarriage = new THREE.Group();
  zCarriage.position.set(0, 0, zCarriageBaseZ);
  root.add(zCarriage);

  // Twin X-Axis Polished Steel Shafts spanning across the stage
  const xShaftFront = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 7.9, 20),
    mats.polishedSteelShaft
  );
  xShaftFront.rotation.z = Math.PI / 2;
  xShaftFront.position.set(0, deckY + 0.64, 0.62);
  xShaftFront.castShadow = true;
  zCarriage.add(xShaftFront);
  registry.register({
    id: 'x-shaft-front',
    name: 'Front X-Axis Polished Guide Shaft',
    spec: 'Precision ground chrome-steel linear rod',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: xShaftFront,
    explodedOffset: new THREE.Vector3(0, 2.15, 1.15),
  });

  const xShaftRear = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 7.9, 20),
    mats.polishedSteelShaft
  );
  xShaftRear.rotation.z = Math.PI / 2;
  xShaftRear.position.set(0, deckY + 0.64, -0.36);
  xShaftRear.castShadow = true;
  zCarriage.add(xShaftRear);
  registry.register({
    id: 'x-shaft-rear',
    name: 'Rear X-Axis Polished Guide Shaft',
    spec: 'Parallel ground steel linear cross shaft',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: xShaftRear,
    explodedOffset: new THREE.Vector3(0, 2.4, 0.4),
  });

  // Left & Right Sliding Brass Bearing End-Trucks on zCarriage
  for (const side of [-1, 1] as const) {
    const truck = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 1.25), mats.polishedBrass);
    body.castShadow = true;
    truck.add(body);
    for (const bz of [-0.36, 0.62]) {
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.28, 16),
        mats.satinBrass
      );
      collar.rotation.z = Math.PI / 2;
      collar.position.z = bz;
      truck.add(collar);
    }
    truck.position.set(side * 3.95, deckY + 0.64, 0.13);
    zCarriage.add(truck);
    registry.register({
      id: `bearing-truck-${side < 0 ? 'left' : 'right'}`,
      name: `${side < 0 ? 'Left' : 'Right'} Carriage Bearing Truck`,
      spec: 'Dual-bushing brass linear carriage slide',
      phase: 2,
      phaseName: 'X-Y Stage & Linear Rails',
      object: truck,
      explodedOffset: new THREE.Vector3(side * 1.4, 2.25, 0.7),
    });
  }

  // X-Carriage Platen & Parchment Writing Sheet (nested inside zCarriage!)
  const paperWidth = 3.12;
  const paperDepth = 1.92;
  const xCarriageBaseX = -0.32;
  const xCarriage = new THREE.Group();
  xCarriage.position.set(xCarriageBaseX, deckY + 0.74, 0.12);
  zCarriage.add(xCarriage);

  const platenGroup = new THREE.Group();
  // Brass platen bed
  const platenBase = new THREE.Mesh(
    new THREE.BoxGeometry(paperWidth + 0.24, 0.055, paperDepth + 0.22),
    mats.polishedBrass
  );
  platenBase.castShadow = true;
  platenBase.receiveShadow = true;
  platenGroup.add(platenBase);

  // Decorative beaded perimeter trim on paper bed (matches golden rim around paper in photo!)
  const pBeadGeo = new THREE.SphereGeometry(0.019, 8, 8);
  const pCountX = 28;
  const pCountZ = 18;
  const pInst = new THREE.InstancedMesh(pBeadGeo, mats.polishedBrass, pCountX * 2 + pCountZ * 2);
  let pi = 0;
  for (let i = 0; i < pCountX; i++) {
    const x = -(paperWidth + 0.16) / 2 + (i / (pCountX - 1)) * (paperWidth + 0.16);
    for (const z of [-(paperDepth + 0.14) / 2, (paperDepth + 0.14) / 2]) {
      dummy.position.set(x, 0.032, z);
      dummy.updateMatrix();
      pInst.setMatrixAt(pi++, dummy.matrix);
    }
  }
  for (let i = 0; i < pCountZ; i++) {
    const z = -(paperDepth + 0.14) / 2 + (i / (pCountZ - 1)) * (paperDepth + 0.14);
    for (const x of [-(paperWidth + 0.16) / 2, (paperWidth + 0.16) / 2]) {
      dummy.position.set(x, 0.032, z);
      dummy.updateMatrix();
      pInst.setMatrixAt(pi++, dummy.matrix);
    }
  }
  platenGroup.add(pInst);

  // Linear brass slider sleeves underneath platen
  for (const sx of [-1.05, 1.05]) {
    for (const sz of [-0.48, 0.5]) {
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.34, 16),
        mats.satinBrass
      );
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.set(sx, -0.095, sz);
      platenGroup.add(sleeve);
    }
  }
  xCarriage.add(platenGroup);
  registry.register({
    id: 'brass-platen',
    name: 'Beaded Brass Writing Platen',
    spec: 'Precision XY sliding brass drawing carriage',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: platenGroup,
    explodedOffset: new THREE.Vector3(-0.3, 2.55, 1.2),
  });

  // Cotton Parchment Sheet seated directly on platen
  const paperGeo = new THREE.BoxGeometry(paperWidth, 0.018, paperDepth);
  const paperMesh = new THREE.Mesh(paperGeo, mats.parchment.material);
  paperMesh.position.set(0, 0.037, 0);
  paperMesh.receiveShadow = true;
  xCarriage.add(paperMesh);

  // Corner hold-down clips on paper
  const cornerHolderGroup = new THREE.Group();
  for (const cx of [-paperWidth / 2 + 0.08, paperWidth / 2 - 0.08]) {
    for (const cz of [-paperDepth / 2 + 0.08, paperDepth / 2 - 0.08]) {
      const pin = createBluedScrew(0.025, 0.02, mats.bluedSteel);
      pin.rotation.x = -Math.PI / 2;
      pin.position.set(cx, 0.052, cz);
      cornerHolderGroup.add(pin);
    }
  }
  xCarriage.add(cornerHolderGroup);

  registry.register({
    id: 'parchment-sheet',
    name: 'Cotton Archival Parchment',
    spec: 'Live ink-absorptive handmade paper leaf',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: paperMesh,
    explodedOffset: new THREE.Vector3(-0.3, 3.15, 1.45),
  });
  registry.register({
    id: 'parchment-pins',
    name: 'Blued Corner Hold-Down Pins',
    spec: 'Quad blued-steel paper clamping pins',
    phase: 2,
    phaseName: 'X-Y Stage & Linear Rails',
    object: cornerHolderGroup,
    explodedOffset: new THREE.Vector3(-0.3, 3.55, 1.55),
  });

  // =========================================================================
  // PHASE 3: REAR STRUCTURAL CLOCKWORK TOWER FRAME & SKELETON ARCHES
  // =========================================================================
  const towerCenterY = 4.18;

  // Twin Front-Main Vertical Brass Stanchions supporting clockwork ring
  for (const [vx, vz, h, name] of [
    [-1.42, -1.05, 3.6, 'Left Main Tower Stanchion'],
    [1.68, -1.05, 3.85, 'Right Main Tower Stanchion'],
    [0.12, -1.65, 3.95, 'Central Rear Spine Pillar'],
    [2.32, -1.72, 4.35, 'Rear Escapement Support Column'],
  ] as [number, number, number, string][]) {
    const col = createFlangedPillar({
      height: h,
      width: 0.22,
      hasFinial: false,
      brassMat: mats.agedBrass,
      screwMat: mats.bluedSteel,
    });
    col.position.set(vx, deckY, vz);
    root.add(col);
    registry.register({
      id: `tower-col-${name.replace(/\s+/g, '-').toLowerCase()}`,
      name,
      spec: 'Heavy cast brass clockwork structural upright',
      phase: 3,
      phaseName: 'Rear Clockwork Frame',
      object: col,
      explodedOffset: new THREE.Vector3(vx * 0.45, 1.1, vz * 0.9 - 0.8),
    });
  }

  // Sweeping Circular Skeleton Arch Frame Plate behind the Hero Wheel (distinctive C-arch in photo!)
  const mainArchPlate = new THREE.Group();
  const cArch = createArchFramePlate(2.68, 2.22, -0.78, Math.PI * 1.38, 0.14, mats.satinBrass);
  mainArchPlate.add(cArch);

  // Add circular mounting ears on the arch for planetary gears
  const earAngles = [
    (118 * Math.PI) / 180,
    (166 * Math.PI) / 180,
    (216 * Math.PI) / 180,
    (24 * Math.PI) / 180,
    (-32 * Math.PI) / 180,
  ];
  for (const ang of earAngles) {
    const rEar = 2.75;
    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.16, 20),
      mats.satinBrass
    );
    boss.rotation.x = Math.PI / 2;
    boss.position.set(Math.cos(ang) * rEar, Math.sin(ang) * rEar, 0);
    mainArchPlate.add(boss);
  }
  mainArchPlate.position.set(0, towerCenterY, -0.88);
  root.add(mainArchPlate);
  registry.register({
    id: 'main-skeleton-arch',
    name: 'Skeletonized Brass Ring Frame',
    spec: 'Sweeping brass planetary carrier arch plate',
    phase: 3,
    phaseName: 'Rear Clockwork Frame',
    object: mainArchPlate,
    explodedOffset: new THREE.Vector3(0, 0.7, -1.65),
  });

  // Upper-Right Escapement Bridge Plate (matching top-right scalloped bracket with twin holes in photo!)
  const upperBridge = new THREE.Group();
  const bShape = new THREE.Shape();
  bShape.moveTo(0.4, 1.55);
  bShape.quadraticCurveTo(0.95, 2.55, 1.38, 2.72);
  bShape.quadraticCurveTo(1.75, 2.78, 1.88, 2.28);
  bShape.lineTo(2.75, 1.98);
  bShape.quadraticCurveTo(3.05, 1.75, 2.72, 1.45);
  bShape.lineTo(1.65, 1.2);
  bShape.lineTo(0.65, 1.22);
  bShape.closePath();

  const h1 = new THREE.Path();
  h1.absarc(1.42, 2.42, 0.1, 0, Math.PI * 2, true);
  bShape.holes.push(h1);
  const h2 = new THREE.Path();
  h2.absarc(1.85, 1.88, 0.22, 0, Math.PI * 2, true);
  bShape.holes.push(h2);

  const bridgeGeo = new THREE.ExtrudeGeometry(bShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  bridgeGeo.translate(0, 0, -0.055);
  const bridgeMesh = new THREE.Mesh(bridgeGeo, mats.satinBrass);
  bridgeMesh.castShadow = true;
  upperBridge.add(bridgeMesh);
  upperBridge.position.set(0, towerCenterY, -1.25);
  root.add(upperBridge);
  registry.register({
    id: 'upper-escapement-bridge',
    name: 'Escapement & Ratchet Bridge Plate',
    spec: 'Pierced brass upper clockwork bearing bracket',
    phase: 3,
    phaseName: 'Rear Clockwork Frame',
    object: upperBridge,
    explodedOffset: new THREE.Vector3(1.1, 1.65, -1.85),
  });

  // =========================================================================
  // PHASE 4: CONCENTRIC HEART & REAR PROGRAM CAM WHEELS
  // =========================================================================
  // Rear Large Lower-Right Silver Steel + Brass Flywheel Cam Stack
  const rearLowerRightSilver = createSpurGear({
    teeth: 64,
    pitchRadius: 1.38,
    thickness: 0.1,
    spokeCount: 6,
    rimWidth: 0.18,
    hubRadius: 0.34,
    material: mats.machinedSteel,
    screwMaterial: mats.bluedSteel,
  });
  rearLowerRightSilver.position.set(1.52, 2.72, -1.58);
  root.add(rearLowerRightSilver);
  gears.push({ mesh: rearLowerRightSilver, ratio: -0.62 });
  registry.register({
    id: 'rear-lr-silver-cam',
    name: 'Lower-Right Program Flywheel (64T)',
    spec: 'Machined steel secondary governor cam disc',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: rearLowerRightSilver,
    explodedOffset: new THREE.Vector3(1.5, -0.25, -2.55),
  });

  const rearLowerRightBrass = createSpurGear({
    teeth: 58,
    pitchRadius: 1.24,
    thickness: 0.11,
    spokeCount: 6,
    rimWidth: 0.19,
    hubRadius: 0.28,
    material: mats.agedBrass,
    screwMaterial: mats.bluedSteel,
  });
  rearLowerRightBrass.position.set(1.38, 2.66, -1.36);
  root.add(rearLowerRightBrass);
  gears.push({ mesh: rearLowerRightBrass, ratio: 0.78 });
  registry.register({
    id: 'rear-lr-brass-wheel',
    name: 'Lower-Right Brass Cam Wheel (58T)',
    spec: 'Counter-rotating 6-spoke brass rear drive wheel',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: rearLowerRightBrass,
    explodedOffset: new THREE.Vector3(1.25, -0.15, -2.1),
  });

  // Rear Upper-Right Large Mainspring Barrel Gear & Steel Wheel
  const rearUpperRightBrass = createSpurGear({
    teeth: 68,
    pitchRadius: 1.28,
    thickness: 0.11,
    spokeCount: 7,
    rimWidth: 0.17,
    hubRadius: 0.28,
    material: mats.polishedBrass,
    screwMaterial: mats.bluedSteel,
  });
  rearUpperRightBrass.position.set(1.68, 4.92, -1.52);
  root.add(rearUpperRightBrass);
  gears.push({ mesh: rearUpperRightBrass, ratio: -1.15 });
  registry.register({
    id: 'rear-ur-mainspring-gear',
    name: 'Mainspring Great Wheel (68T)',
    spec: 'Upper-right brass power barrel transmission gear',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: rearUpperRightBrass,
    explodedOffset: new THREE.Vector3(1.6, 1.3, -2.4),
  });

  // Rear Lower-Left Crescent Cam Counterweight & Gear (distinctive lobe on left side of photo!)
  const crescentGroup = new THREE.Group();
  const cShape = new THREE.Shape();
  cShape.absarc(0, 0, 0.94, 0.55, Math.PI * 1.48, false);
  cShape.absarc(0.32, 0, 0.62, Math.PI * 1.42, 0.62, true);
  cShape.closePath();
  const cGeo = new THREE.ExtrudeGeometry(cShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  cGeo.translate(0, 0, -0.06);
  const cMesh = new THREE.Mesh(cGeo, mats.polishedBrass);
  cMesh.castShadow = true;
  crescentGroup.add(cMesh);
  crescentGroup.position.set(-1.95, 2.74, -1.18);
  root.add(crescentGroup);
  gears.push({ mesh: crescentGroup, ratio: 0.55 });
  registry.register({
    id: 'rear-ll-crescent-cam',
    name: 'Harmonic Crescent Cam Lobe',
    spec: 'Eccentric brass stroke-dwell counterbalance cam',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: crescentGroup,
    explodedOffset: new THREE.Vector3(-1.85, -0.1, -1.9),
  });

  // Concentric Inner Silver-Steel Cam Wheel #2 (deeper layer)
  const innerSteelWheel2 = createConcentricCamWheel({
    outerRadius: 1.56,
    teeth: 64,
    thickness: 0.08,
    material: mats.machinedSteel,
    screwMaterial: mats.bluedSteel,
  });
  innerSteelWheel2.position.set(0, towerCenterY, -0.76);
  root.add(innerSteelWheel2);
  gears.push({ mesh: innerSteelWheel2, ratio: -1.42 });
  registry.register({
    id: 'inner-steel-cam-2',
    name: 'Secondary Concentric Steel Cam (64T)',
    spec: 'Machined stainless dual-ring stroke memory cam',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: innerSteelWheel2,
    explodedOffset: new THREE.Vector3(0, 0.35, -1.05),
  });

  // Concentric Inner Silver-Steel Cam Wheel #1 (directly behind hero wheel)
  const innerSteelWheel1 = createConcentricCamWheel({
    outerRadius: 1.92,
    teeth: 84,
    thickness: 0.085,
    material: mats.machinedSteel,
    screwMaterial: mats.bluedSteel,
  });
  innerSteelWheel1.position.set(0, towerCenterY, -0.6);
  root.add(innerSteelWheel1);
  gears.push({ mesh: innerSteelWheel1, ratio: 1.18 });
  registry.register({
    id: 'inner-steel-cam-1',
    name: 'Primary Concentric Steel Cam (84T)',
    spec: 'Precision slotted silver-steel character cam',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: innerSteelWheel1,
    explodedOffset: new THREE.Vector3(0, 0.35, -0.5),
  });

  // HERO FRONT 6-SPOKE BRASS RING WHEEL WITH RIVETED BEZEL & BLUED SCREWS!
  const heroWheel = createSpurGear({
    teeth: 108,
    pitchRadius: 2.18,
    toothDepth: 0.075,
    thickness: 0.11,
    rimWidth: 0.21,
    hubRadius: 0.32,
    spokeCount: 6,
    spokeWidth: 0.082,
    bevel: 0.012,
    rimRivets: 36,
    hasBluedCenterScrew: true,
    radialHubScrews: 3,
    material: mats.polishedBrass,
    accentMaterial: mats.satinBrass,
    screwMaterial: mats.bluedSteel,
  });
  heroWheel.position.set(0, towerCenterY, -0.42);
  root.add(heroWheel);
  gears.push({ mesh: heroWheel, ratio: 1.0 });
  registry.register({
    id: 'hero-brass-ring',
    name: 'Hero 6-Spoke Brass Ring Wheel (108T)',
    spec: 'Primary horological crown wheel with 36 perimeter rivets',
    phase: 4,
    phaseName: 'Concentric Heart & Cam Stack',
    object: heroWheel,
    explodedOffset: new THREE.Vector3(0, 0.35, 0.85),
  });

  // =========================================================================
  // PHASE 5: PERIMETER PLANETARY GEARS & UPPER-RIGHT IVORY HAND CRANK
  // =========================================================================
  const planetarySpecs: {
    id: string;
    name: string;
    angleDeg: number;
    radius: number;
    teeth: number;
    z: number;
    radialDist: number;
  }[] = [
    {
      id: 'sat-1100',
      name: 'Upper-Left Planetary Gear (28T)',
      angleDeg: 118,
      radius: 0.54,
      teeth: 28,
      z: -0.42,
      radialDist: 2.74,
    },
    {
      id: 'sat-1130-rear',
      name: 'Top Crown Idler Wheel (32T)',
      angleDeg: 95,
      radius: 0.62,
      teeth: 32,
      z: -0.76,
      radialDist: 2.86,
    },
    {
      id: 'sat-0930',
      name: 'Mid-Left Planetary Gear (24T)',
      angleDeg: 166,
      radius: 0.46,
      teeth: 24,
      z: -0.42,
      radialDist: 2.66,
    },
    {
      id: 'sat-0730',
      name: 'Lower-Left Planetary Gear (25T)',
      angleDeg: 216,
      radius: 0.49,
      teeth: 25,
      z: -0.42,
      radialDist: 2.69,
    },
    {
      id: 'sat-0200',
      name: 'Upper-Right Planetary Gear (26T)',
      angleDeg: 24,
      radius: 0.51,
      teeth: 26,
      z: -0.42,
      radialDist: 2.71,
    },
    {
      id: 'sat-0430',
      name: 'Lower-Right Planetary Gear (27T)',
      angleDeg: -32,
      radius: 0.53,
      teeth: 27,
      z: -0.42,
      radialDist: 2.73,
    },
  ];

  planetarySpecs.forEach((sat) => {
    const rad = (sat.angleDeg * Math.PI) / 180;
    const gx = Math.cos(rad) * sat.radialDist;
    const gy = towerCenterY + Math.sin(rad) * sat.radialDist;

    const gear = createSpurGear({
      teeth: sat.teeth,
      pitchRadius: sat.radius,
      thickness: 0.11,
      spokeCount: 5,
      rimWidth: sat.radius * 0.24,
      hubRadius: sat.radius * 0.34,
      hasSteelHub: true,
      material: mats.polishedBrass,
      accentMaterial: mats.machinedSteel,
      screwMaterial: mats.bluedSteel,
    });
    gear.position.set(gx, gy, sat.z);
    root.add(gear);

    // Exact tooth-meshing gear ratio against the 108T hero wheel!
    const exactRatio = -(108 / sat.teeth);
    gears.push({ mesh: gear, ratio: exactRatio });

    registry.register({
      id: sat.id,
      name: sat.name,
      spec: `5-spoke brass planetary gear (ratio ${Math.abs(exactRatio).toFixed(2)}:1)`,
      phase: 5,
      phaseName: 'Planetary Gears & Winding Crank',
      object: gear,
      explodedOffset: new THREE.Vector3(Math.cos(rad) * 1.45, Math.sin(rad) * 1.45, 0.95),
    });
  });

  // Upper-Right Escapement Pinion & Ratchet Gear Train
  const escapementWheel = createSpurGear({
    teeth: 20,
    pitchRadius: 0.38,
    thickness: 0.09,
    spokeCount: 5,
    hasSteelHub: true,
    material: mats.polishedBrass,
    accentMaterial: mats.machinedSteel,
    screwMaterial: mats.bluedSteel,
  });
  escapementWheel.position.set(2.92, 5.75, -0.95);
  root.add(escapementWheel);
  gears.push({ mesh: escapementWheel, ratio: 4.2 });
  registry.register({
    id: 'escapement-wheel',
    name: 'Upper-Right Escapement Wheel (20T)',
    spec: 'High-speed regulator pinion & ratchet wheel',
    phase: 5,
    phaseName: 'Planetary Gears & Winding Crank',
    object: escapementWheel,
    explodedOffset: new THREE.Vector3(1.8, 1.9, -0.4),
  });

  // Signature Winding Crank Arm with Turned Ivory Handle (distinctive top-right detail in photo!)
  const crankArm = new THREE.Group();
  const crankBar = createLinkageArm(0.68, 0.16, 0.075, mats.polishedBrass, mats.bluedSteel);
  crankArm.add(crankBar);

  const ivoryShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.16, 14),
    mats.polishedSteelShaft
  );
  ivoryShaft.rotation.x = Math.PI / 2;
  ivoryShaft.position.set(0.68, 0, 0.1);
  crankArm.add(ivoryShaft);

  const ivoryGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.105, 0.44, 24),
    mats.ivoryHandle
  );
  ivoryGrip.rotation.x = Math.PI / 2;
  ivoryGrip.position.set(0.68, 0, 0.34);
  ivoryGrip.castShadow = true;
  crankArm.add(ivoryGrip);

  const gripCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 16, 12),
    mats.polishedBrass
  );
  gripCap.position.set(0.68, 0, 0.56);
  crankArm.add(gripCap);

  crankArm.position.set(2.55, 5.45, -0.78);
  crankArm.rotation.z = -0.58;
  root.add(crankArm);
  registry.register({
    id: 'ivory-winding-crank',
    name: 'Mainspring Winding Crank & Ivory Handle',
    spec: 'Turned ivory barrel handle — drag clockwise to hand-wind & write!',
    phase: 5,
    phaseName: 'Planetary Gears & Winding Crank',
    object: crankArm,
    explodedOffset: new THREE.Vector3(2.1, 1.85, 1.35),
  });

  // Subtle brass guidance halo & invisible raycast grab cylinder around crank pivot
  const crankHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf4cf76,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const crankHaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.016, 10, 48),
    crankHaloMat
  );
  crankHaloRing.position.set(2.55, 5.45, -0.58);
  root.add(crankHaloRing);

  const crankHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const crankHitTarget = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.95, 20),
    crankHitMat
  );
  crankHitTarget.rotation.x = Math.PI / 2;
  crankHitTarget.position.set(2.55, 5.45, -0.45);
  root.add(crankHitTarget);

  // =========================================================================
  // PHASE 6: PANTOGRAPH LINKAGES, CAM PUSHRODS & FEATHER QUILL PEN
  // =========================================================================
  // Horizontal Rear Crossbar Bridge & Pivot Mount
  const lowerBridge = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.14, 0.16),
    mats.satinBrass
  );
  lowerBridge.position.set(0.15, 2.02, -0.82);
  lowerBridge.castShadow = true;
  root.add(lowerBridge);
  registry.register({
    id: 'lower-linkage-bridge',
    name: 'Pantograph Fulcrum Crossbeam',
    spec: 'Machined brass central rocker pivot beam',
    phase: 6,
    phaseName: 'Pantograph Linkages & Quill',
    object: lowerBridge,
    explodedOffset: new THREE.Vector3(0, 0.9, 0.4),
  });

  // Vertical Cam-Follower Pushrods (visibly oscillate with quill pen-lift & cam track)
  for (const [px, pz, label, ph] of [
    [-0.45, -0.62, 'Left Cam-Follower Pushrod', 0],
    [0.52, -0.62, 'Right Cam-Follower Pushrod', Math.PI * 0.7],
  ] as [number, number, string, number][]) {
    const rodGroup = new THREE.Group();
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 1.85, 14),
      mats.polishedSteelShaft
    );
    rodGroup.add(rod);
    const clevis = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.12), mats.polishedBrass);
    clevis.position.y = -0.9;
    rodGroup.add(clevis);
    rodGroup.position.set(px, 2.95, pz);
    root.add(rodGroup);
    pushrods.push({ obj: rodGroup, baseY: 2.95, phase: ph, amp: 0.08 });
    registry.register({
      id: label.toLowerCase().replace(/\s+/g, '-'),
      name: label,
      spec: 'Vertical steel cam follower translating rotary cams to strokes',
      phase: 6,
      phaseName: 'Pantograph Linkages & Quill',
      object: rodGroup,
      explodedOffset: new THREE.Vector3(px * 1.1, 1.5, 0.65),
    });
  }

  // Right-Side Articulated Bellcrank Linkages (visible between columns & platen in photo!)
  const linkConfigs: {
    id: string;
    name: string;
    pos: [number, number, number];
    len: number;
    rotZ: number;
    rotY: number;
    mat: THREE.Material;
    amp: number;
    phase: number;
  }[] = [
    {
      id: 'rocker-arm-upper',
      name: 'Upper Pantograph Bellcrank',
      pos: [0.35, 2.28, -0.18],
      len: 1.48,
      rotZ: -0.12,
      rotY: 0.25,
      mat: mats.polishedBrass,
      amp: 0.09,
      phase: 0.3,
    },
    {
      id: 'rocker-arm-lower',
      name: 'Lower Steel Linkage Arm',
      pos: [0.72, 1.82, 0.25],
      len: 1.55,
      rotZ: 0.18,
      rotY: -0.18,
      mat: mats.machinedSteel,
      amp: 0.11,
      phase: 1.7,
    },
    {
      id: 'rocker-arm-left',
      name: 'Left Stroke Stabilizer Link',
      pos: [-1.42, 1.98, 0.15],
      len: 1.25,
      rotZ: -0.08,
      rotY: -0.22,
      mat: mats.polishedBrass,
      amp: 0.07,
      phase: 2.4,
    },
  ];

  linkConfigs.forEach((cfg) => {
    const arm = createLinkageArm(cfg.len, 0.1, 0.048, cfg.mat, mats.bluedSteel);
    arm.position.set(...cfg.pos);
    arm.rotation.set(0, cfg.rotY, cfg.rotZ);
    root.add(arm);
    rockers.push({
      arm,
      basePos: new THREE.Vector3(...cfg.pos),
      baseRotZ: cfg.rotZ,
      amp: cfg.amp,
      phase: cfg.phase,
    });
    registry.register({
      id: cfg.id,
      name: cfg.name,
      spec: 'Articulated precision pantograph drive arm',
      phase: 6,
      phaseName: 'Pantograph Linkages & Quill',
      object: arm,
      explodedOffset: new THREE.Vector3(cfg.pos[0] * 0.7, 1.6, 1.5),
    });
  });

  // Articulated Quill Carriage Rig (translates X/Z + lifts Z/Y cleanly to reach any paper coordinate)
  const quillBridgePivot = new THREE.Group();
  quillBridgePivot.position.set(0, 0, 0);
  root.add(quillBridgePivot);

  const quillSlideArm = new THREE.Group();
  quillSlideArm.position.set(0, 2.26, 0.1);
  quillBridgePivot.add(quillSlideArm);

  // Overhead Brass Cantilever Quill Carrier Arm extending from rear bridge over the paper
  const quillCarrierBar = createLinkageArm(1.65, 0.11, 0.055, mats.polishedBrass, mats.bluedSteel);
  quillCarrierBar.rotation.y = -Math.PI / 2;
  quillCarrierBar.position.set(0, 0, 0);
  quillSlideArm.add(quillCarrierBar);

  // Register the carrier bar as an assemblable part
  registry.register({
    id: 'quill-pantograph-arm',
    name: 'Overhead Quill Cantilever Arm',
    spec: 'Counterbalanced brass quill gimbal arm',
    phase: 6,
    phaseName: 'Pantograph Linkages & Quill',
    object: quillCarrierBar,
    explodedOffset: new THREE.Vector3(0, 2.1, 1.9),
  });

  const quillPitchHolder = new THREE.Group();
  // Positioned over the paper writing plane so nib tip sits right on parchment when penDown = 1!
  const paperSurfaceWorldY = deckY + 0.74 + 0.037 + 0.009; // ~1.626
  quillPitchHolder.position.set(-0.32, paperSurfaceWorldY - 2.26, 1.5);
  quillSlideArm.add(quillPitchHolder);

  const { quillWhole, nibTipMarker } = createFeatherQuillAssembly(mats);
  quillPitchHolder.add(quillWhole);
  registry.register({
    id: 'feather-quill-pen',
    name: 'Natural Feather Quill & Gold Nib',
    spec: 'Turned brass ferrule, barred quill plume & split gold nib',
    phase: 6,
    phaseName: 'Pantograph Linkages & Quill',
    object: quillWhole,
    explodedOffset: new THREE.Vector3(0.45, 2.9, 2.35),
    explodedRotOffset: new THREE.Euler(0.15, 0.2, -0.25),
  });

  // =========================================================================
  // KINEMATICS ENGINE: TRUE GEAR RATIOS + XY PLATEN + QUILL INVERSE KINEMATICS
  // =========================================================================
  let crankAngle = 0;
  let mainWheelAngle = 0;
  let smoothedPenDown = 0;

  const paperLocalOrigin = new THREE.Vector3(xCarriageBaseX, paperSurfaceWorldY, zCarriageBaseZ + 0.12);

  const updateKinematics = ({
    dt,
    targetPaperU,
    targetPaperV,
    penDownAmount,
    wheelDeltaAngle,
    activityLevel,
  }: KinematicsUpdateInput) => {
    // 1. Advance synchronized clockwork gear train
    mainWheelAngle += wheelDeltaAngle;
    crankAngle += wheelDeltaAngle * 2.4;

    for (const node of gears) {
      node.mesh.rotation.z = mainWheelAngle * node.ratio;
    }
    crankArm.rotation.z = -0.58 - crankAngle;

    // Foreground spur gear & pinion oscillate/drive in sync with stage motion
    frontSpurGear.rotation.z = mainWheelAngle * 1.8;
    frontPinionGear.rotation.z = -mainWheelAngle * 1.8 * (28 / 16);

    // 2. Smooth pen-lift vertical cam motion
    smoothedPenDown = THREE.MathUtils.lerp(smoothedPenDown, penDownAmount, Math.min(1, dt * 16));
    const liftY = (1 - smoothedPenDown) * 0.065; // lifts 6.5mm clear off paper between strokes!

    // 3. Map normalized parchment UV [0..1] to physical paper offset (px, pz)
    // Keep slight comfortable margin inside paper borders
    const px = (targetPaperU - 0.5) * (paperWidth * 0.84);
    const pz = (targetPaperV - 0.5) * (paperDepth * 0.72);

    // Share horizontal & depth travel smoothly between XY platen carriage & quill gimbal!
    const platenSlideX = THREE.MathUtils.clamp(-px * 0.48, -0.55, 0.55);
    const platenSlideZ = THREE.MathUtils.clamp(-pz * 0.52, -0.32, 0.32);

    xCarriage.position.x = xCarriageBaseX + platenSlideX;
    zCarriage.position.z = zCarriageBaseZ + platenSlideZ;

    // Animate foreground crank connecting rod visually tracking xCarriage
    frontConnectingRod.rotation.z = 2.48 + platenSlideX * 0.42;

    // Exact world coordinates of the target stroke dot on the moving parchment!
    const targetWorldX = xCarriageBaseX + platenSlideX + px;
    const targetWorldZ = zCarriageBaseZ + platenSlideZ + 0.12 + pz;

    // Move quill slide arm & carrier so the gold nib lands with sub-millimeter precision on targetWorld
    quillSlideArm.position.x = THREE.MathUtils.lerp(
      quillSlideArm.position.x,
      targetWorldX * 0.42,
      Math.min(1, dt * 18)
    );
    quillPitchHolder.position.set(
      targetWorldX - quillSlideArm.position.x,
      paperSurfaceWorldY + liftY - quillSlideArm.position.y,
      targetWorldZ - quillSlideArm.position.z
    );

    // Subtle organic wrist-tilt of quill during stroke velocity
    quillPitchHolder.rotation.z = Math.sin(mainWheelAngle * 3.1) * 0.025 * smoothedPenDown;

    // Carrier bar stretches/angles dynamically toward the nib pivot
    const dxBar = quillPitchHolder.position.x;
    const dzBar = quillPitchHolder.position.z;
    quillCarrierBar.rotation.y = -Math.PI / 2 + Math.atan2(dxBar, Math.max(0.4, dzBar)) * 0.55;

    // Animate rear cam follower pushrods & side bellcranks
    for (const p of pushrods) {
      p.obj.position.y =
        p.baseY + Math.sin(mainWheelAngle * 2.5 + p.phase) * p.amp + liftY * 0.55;
    }
    for (const r of rockers) {
      r.arm.rotation.z =
        r.baseRotZ +
        Math.sin(mainWheelAngle * 2.2 + r.phase) * r.amp * (0.4 + 0.6 * Math.min(1.5, activityLevel)) +
        platenSlideX * 0.14;
    }

    return {
      nibPaperU: targetPaperU,
      nibPaperV: targetPaperV,
      nibHeight: liftY,
      crankAngle,
    };
  };

  return {
    root,
    registry,
    gears,
    crankArm,
    crankHitTarget,
    setCrankHalo: (opacity: number) => {
      crankHaloMat.opacity = opacity;
    },
    getCrankPivotWorldPos: (out: THREE.Vector3) => {
      crankArm.updateWorldMatrix(true, false);
      return out.setFromMatrixPosition(crankArm.matrixWorld);
    },
    getCrankAngle: () => crankAngle,
    frontSpurGear,
    frontPinionGear,
    frontConnectingRod,
    zCarriage,
    xCarriage,
    platenGroup,
    paperMesh,
    paperLocalOrigin,
    paperWidth,
    paperDepth,
    quillBridgePivot,
    quillSlideArm,
    quillPitchHolder,
    quillNibTip: nibTipMarker,
    rockers,
    pushrods,
    updateKinematics,
  };
}
