import * as THREE from 'three';

export type InkStyle = 'noir' | 'sepia' | 'prussian' | 'crimson';

const INK_PALETTES: Record<InkStyle, { main: string; halo: string; dry: string }> = {
  noir: { main: '#030303', halo: 'rgba(10, 8, 7, 0.45)', dry: '#0a0908' },
  sepia: { main: '#1e0e05', halo: 'rgba(40, 20, 8, 0.42)', dry: '#2b1508' },
  prussian: { main: '#061224', halo: 'rgba(10, 28, 56, 0.42)', dry: '#0a1c38' },
  crimson: { main: '#33050a', halo: 'rgba(68, 10, 16, 0.42)', dry: '#44080f' },
};

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Creates radial concentric lathe-brushed roughness & bump maps for horological brass & steel */
function createRadialMetalMaps(seed: number): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRandom(seed);
  const cx = size / 2;
  const cy = size / 2;

  // Fine concentric lathe turning lines
  for (let i = 0; i < 420; i++) {
    const r = 4 + (i / 420) * (size * 0.68);
    const vR = Math.floor(110 + rand() * 85);
    const vB = Math.floor(105 + rand() * 48);
    rCtx.strokeStyle = `rgba(${vR},${vR},${vR},0.28)`;
    rCtx.lineWidth = 0.7 + rand() * 1.4;
    rCtx.beginPath();
    rCtx.arc(cx, cy, r, 0, Math.PI * 2);
    rCtx.stroke();

    bCtx.strokeStyle = `rgba(${vB},${vB},${vB},0.25)`;
    bCtx.lineWidth = 0.7 + rand() * 1.2;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bCtx.stroke();
  }

  // Subtle anisotropic radial gleam streaks
  for (let i = 0; i < 160; i++) {
    const ang = rand() * Math.PI * 2;
    const v = Math.floor(90 + rand() * 110);
    rCtx.strokeStyle = `rgba(${v},${v},${v},0.06)`;
    rCtx.lineWidth = 2 + rand() * 5;
    rCtx.beginPath();
    rCtx.moveTo(cx, cy);
    rCtx.lineTo(cx + Math.cos(ang) * size, cy + Math.sin(ang) * size);
    rCtx.stroke();
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { roughnessMap, bumpMap };
}

/** Creates rich walnut wood albedo, bump, and roughness textures */
function createWalnutMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const cMap = document.createElement('canvas');
  cMap.width = w;
  cMap.height = h;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const bCtx = cBump.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  // Base warm rich dark walnut tone matching photo
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#462a1b');
  baseGrad.addColorStop(0.5, '#523221');
  baseGrad.addColorStop(1, '#3d2417');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#787878';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRandom(4812);

  // Flowing horizontal walnut grain ribbons
  for (let i = 0; i < 320; i++) {
    const yBase = rand() * h;
    const amp = 4 + rand() * 14;
    const freq = 0.004 + rand() * 0.009;
    const phase = rand() * Math.PI * 2;
    const isDark = rand() > 0.42;

    ctx.strokeStyle = isDark
      ? `rgba(${34 + Math.floor(rand() * 20)}, ${18 + Math.floor(rand() * 12)}, ${10 + Math.floor(rand() * 8)}, ${0.14 + rand() * 0.24})`
      : `rgba(${132 + Math.floor(rand() * 28)}, ${85 + Math.floor(rand() * 20)}, ${56 + Math.floor(rand() * 16)}, ${0.08 + rand() * 0.14})`;
    ctx.lineWidth = 0.8 + rand() * 3.4;

    bCtx.strokeStyle = isDark ? 'rgba(65,65,65,0.22)' : 'rgba(175,175,175,0.16)';
    bCtx.lineWidth = ctx.lineWidth;

    rCtx.strokeStyle = isDark ? 'rgba(155,155,155,0.22)' : 'rgba(95,95,95,0.18)';
    rCtx.lineWidth = ctx.lineWidth;

    ctx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const y = yBase + Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 2.1) * (amp * 0.3);
      if (x === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
        rCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
        rCtx.lineTo(x, y);
      }
    }
    ctx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // Fine wood pore dashes
  for (let i = 0; i < 3500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 4 + rand() * 18;
    ctx.fillStyle = 'rgba(28, 14, 8, 0.22)';
    ctx.fillRect(x, y, len, 1);
    bCtx.fillStyle = 'rgba(40, 40, 40, 0.35)';
    bCtx.fillRect(x, y, len, 1);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

/** Creates an intricate high-res natural feather vane texture (albedo + alpha + bump) */
function createFeatherTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bCtx = b.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  bCtx.fillStyle = '#000000';
  bCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRandom(9921);
  const cx = w * 0.5;

  // Draw 540 barbs per side from bottom (calamus end) to top (tip)
  for (let i = 0; i < 620; i++) {
    const t = i / 620; // 0 = base near ferrule, 1 = feather tip
    const y = h * (0.96 - t * 0.91);

    // Natural feather silhouette envelope (sleek narrow tapered quill matching photo)
    const widthCurve =
      Math.pow(Math.sin(Math.min(1, t * 1.03) * Math.PI), 0.72) * (1 - 0.16 * t);
    const leftSpan = (w * 0.27) * widthCurve * (0.93 + rand() * 0.12);
    const rightSpan = (w * 0.32) * widthCurve * (0.93 + rand() * 0.12);

    // Subtle natural notches/splits in feather vane
    const notchL = (t > 0.28 && t < 0.30) || (t > 0.65 && t < 0.67) ? 0.52 : 1;
    const notchR = (t > 0.45 && t < 0.47) || (t > 0.76 && t < 0.78) ? 0.56 : 1;

    // High-contrast natural barred grey-taupe & ivory barbs (matches reference quill!)
    const barWave = 0.5 + 0.5 * Math.sin(t * 58 + rand() * 0.4);
    const darkStripe = i % 3 === 0 ? 32 : 0;
    const baseShade = Math.floor(118 + barWave * 52 - t * 18 - darkStripe);
    const rCol = Math.max(58, Math.min(210, baseShade + 10));
    const gCol = Math.max(54, Math.min(202, baseShade + 4));
    const bCol = Math.max(48, Math.min(188, baseShade - 6));

    const drawSide = (dir: -1 | 1, span: number) => {
      if (span < 2) return;
      const tipY = y - span * (0.72 + (1 - t) * 0.2);
      const endX = cx + dir * span;
      const grad = ctx.createLinearGradient(cx, y, endX, tipY);
      grad.addColorStop(0, `rgba(218, 208, 188, 0.98)`);
      grad.addColorStop(0.35, `rgba(${rCol + 18}, ${gCol + 16}, ${bCol + 12}, 0.95)`);
      grad.addColorStop(0.8, `rgba(${rCol - 28}, ${gCol - 28}, ${bCol - 26}, 0.9)`);
      grad.addColorStop(1, `rgba(${rCol - 48}, ${gCol - 48}, ${bCol - 44}, 0.68)`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.25 + rand() * 0.75;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(
        cx + dir * span * 0.52,
        y - span * 0.28,
        endX,
        tipY
      );
      ctx.stroke();

      // Bump rib
      const bVal = Math.floor(155 + (i % 3) * 28);
      bCtx.strokeStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.85)`;
      bCtx.lineWidth = 1.3;
      bCtx.beginPath();
      bCtx.moveTo(cx, y);
      bCtx.quadraticCurveTo(cx + dir * span * 0.52, y - span * 0.28, endX, tipY);
      bCtx.stroke();
    };

    drawSide(-1, leftSpan * notchL);
    drawSide(1, rightSpan * notchR);
  }

  // Central quill shaft (rachis)
  const shaftGrad = ctx.createLinearGradient(cx - 5, 0, cx + 5, 0);
  shaftGrad.addColorStop(0, '#c8bea9');
  shaftGrad.addColorStop(0.5, '#f6f0e2');
  shaftGrad.addColorStop(1, '#afa48f');
  ctx.fillStyle = shaftGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 5.2, h * 0.98);
  ctx.lineTo(cx - 1.1, h * 0.05);
  ctx.lineTo(cx + 1.1, h * 0.05);
  ctx.lineTo(cx + 5.2, h * 0.98);
  ctx.closePath();
  ctx.fill();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  return { map, bumpMap };
}

export class ParchmentSurface {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly texture: THREE.CanvasTexture;
  public readonly bumpMap: THREE.CanvasTexture;
  public readonly material: THREE.MeshStandardMaterial;
  private baseImage: ImageData;
  private inkStyle: InkStyle = 'noir';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1400;
    this.canvas.height = 860;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;

    const bCanvas = document.createElement('canvas');
    bCanvas.width = 512;
    bCanvas.height = 320;
    const bCtx = bCanvas.getContext('2d')!;

    // Paint authentic archival cotton parchment base (warm matte cream so ink pops crisply)
    const w = this.canvas.width;
    const h = this.canvas.height;
    const bg = this.ctx.createRadialGradient(w * 0.5, h * 0.5, 80, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#ebe3cc');
    bg.addColorStop(0.75, '#e2d7bc');
    bg.addColorStop(1, '#d3c5a6');
    this.ctx.fillStyle = bg;
    this.ctx.fillRect(0, 0, w, h);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 320);

    const rand = makeSeededRandom(7331);
    for (let i = 0; i < 6000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const alpha = 0.03 + rand() * 0.04;
      this.ctx.fillStyle = rand() > 0.5 ? `rgba(145,126,95,${alpha})` : `rgba(255,252,244,${alpha})`;
      this.ctx.fillRect(x, y, 2 + rand() * 8, 1);
    }

    for (let i = 0; i < 3500; i++) {
      const x = rand() * 512;
      const y = rand() * 320;
      const v = Math.floor(110 + rand() * 40);
      bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
      bCtx.fillRect(x, y, 2 + rand() * 5, 1);
    }

    // Very faint fine gilt border rule on paper
    this.ctx.strokeStyle = 'rgba(155, 128, 82, 0.22)';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(38, 34, w - 76, h - 68);

    this.baseImage = this.ctx.getImageData(0, 0, w, h);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;

    this.bumpMap = new THREE.CanvasTexture(bCanvas);

    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      bumpMap: this.bumpMap,
      bumpScale: 0.005,
      roughness: 0.94,
      metalness: 0.01,
    });
  }

  public setInkStyle(style: InkStyle): void {
    this.inkStyle = style;
  }

  public clear(): void {
    this.ctx.putImageData(this.baseImage, 0, 0);
    this.texture.needsUpdate = true;
  }

  /**
   * Draws a high-resolution calligraphic chisel-nib stroke segment in UV [0..1] paper coordinates.
   */
  public drawSegment(
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    pressure = 1.0
  ): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const x0 = u0 * w;
    const y0 = v0 * h;
    const x1 = u1 * w;
    const y1 = v1 * h;

    const palette = INK_PALETTES[this.inkStyle];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / 1.5));

    // Nib angle (~38 deg typical Copperplate/italic chisel slit angle)
    const dx = x1 - x0;
    const dy = y1 - y0;
    const moveAngle = Math.atan2(dy, dx);
    const nibAngle = -0.66; // ~ -38 degrees
    // Calligraphic width varies naturally with stroke angle relative to nib slit
    const angleFactor = 0.52 + 0.85 * Math.abs(Math.sin(moveAngle - nibAngle));
    const baseRadius = (6.8 + 5.4 * angleFactor) * Math.max(0.68, Math.min(1.5, pressure));

    this.ctx.save();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + dx * t;
      const y = y0 + dy * t;

      // Soft ink bleed halo
      this.ctx.fillStyle = palette.halo;
      this.ctx.beginPath();
      this.ctx.ellipse(x, y, baseRadius * 1.18, baseRadius * 0.68, nibAngle, 0, Math.PI * 2);
      this.ctx.fill();

      // Core rich pigment
      this.ctx.fillStyle = palette.main;
      this.ctx.beginPath();
      this.ctx.ellipse(x, y, baseRadius, baseRadius * 0.52, nibAngle, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
    this.texture.needsUpdate = true;
  }
}

export class NameplateSurface {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  public readonly bCanvas: HTMLCanvasElement;
  public readonly bCtx: CanvasRenderingContext2D;
  public readonly texture: THREE.CanvasTexture;
  public readonly bumpMap: THREE.CanvasTexture;
  public readonly material: THREE.MeshPhysicalMaterial;

  constructor(initialName = 'chirag') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 160;
    this.ctx = this.canvas.getContext('2d')!;

    this.bCanvas = document.createElement('canvas');
    this.bCanvas.width = 640;
    this.bCanvas.height = 160;
    this.bCtx = this.bCanvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;

    this.bumpMap = new THREE.CanvasTexture(this.bCanvas);

    this.material = new THREE.MeshPhysicalMaterial({
      map: this.texture,
      bumpMap: this.bumpMap,
      bumpScale: 0.014,
      metalness: 0.92,
      roughness: 0.28,
      clearcoat: 0.25,
    });

    this.setName(initialName);
  }

  public setName(rawName: string): void {
    const label = rawName.trim() || 'Automaton';
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Brushed gold brass plaque background
    const grad = this.ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c89f48');
    grad.addColorStop(0.5, '#e6c675');
    grad.addColorStop(1, '#b68c37');
    this.ctx.fillStyle = grad;
    this.ctx.fillRect(0, 0, w, h);

    // Fine horizontal brushed grain
    for (let y = 0; y < h; y += 2) {
      this.ctx.fillStyle = y % 4 === 0 ? 'rgba(255,248,220,0.06)' : 'rgba(60,40,10,0.06)';
      this.ctx.fillRect(0, y, w, 1);
    }

    // Subtle engraved inner border frame
    this.ctx.strokeStyle = 'rgba(72, 48, 14, 0.55)';
    this.ctx.lineWidth = 3;
    this.ctx.strokeRect(14, 14, w - 28, h - 28);

    this.bCtx.fillStyle = '#909090';
    this.bCtx.fillRect(0, 0, w, h);
    this.bCtx.strokeStyle = '#303030';
    this.bCtx.lineWidth = 3;
    this.bCtx.strokeRect(14, 14, w - 28, h - 28);

    // Auto-fit engraved script size
    let fontSize = 68;
    this.ctx.font = `italic 600 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
    while (this.ctx.measureText(label).width > w - 110 && fontSize > 26) {
      fontSize -= 3;
      this.ctx.font = `italic 600 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
    }

    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    // Highlight bevel edge slightly offset
    this.ctx.fillStyle = 'rgba(255, 240, 195, 0.45)';
    this.ctx.fillText(label, w / 2 + 1.5, h / 2 + 2);
    // Dark recessed chemical-etched engraving
    this.ctx.fillStyle = '#3b280b';
    this.ctx.fillText(label, w / 2, h / 2);

    this.bCtx.font = this.ctx.font;
    this.bCtx.textAlign = 'center';
    this.bCtx.textBaseline = 'middle';
    this.bCtx.fillStyle = '#181818';
    this.bCtx.fillText(label, w / 2, h / 2);

    this.texture.needsUpdate = true;
    this.bumpMap.needsUpdate = true;
  }
}

export interface MaterialSuite {
  polishedBrass: THREE.MeshPhysicalMaterial;
  satinBrass: THREE.MeshPhysicalMaterial;
  agedBrass: THREE.MeshPhysicalMaterial;
  machinedSteel: THREE.MeshPhysicalMaterial;
  polishedSteelShaft: THREE.MeshPhysicalMaterial;
  bluedSteel: THREE.MeshPhysicalMaterial;
  walnutWood: THREE.MeshPhysicalMaterial;
  ivoryHandle: THREE.MeshPhysicalMaterial;
  featherVane: THREE.MeshStandardMaterial;
  featherShaft: THREE.MeshStandardMaterial;
  goldNib: THREE.MeshPhysicalMaterial;
  inkTip: THREE.MeshStandardMaterial;
  parchment: ParchmentSurface;
  nameplate: NameplateSurface;
}

export function createMaterialSuite(initialName = 'chirag'): MaterialSuite {
  const brassMaps = createRadialMetalMaps(101);
  const steelMaps = createRadialMetalMaps(202);
  const walnutMaps = createWalnutMaps();
  const featherMaps = createFeatherTextures();

  const polishedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xdab25b,
    metalness: 0.94,
    roughness: 0.24,
    roughnessMap: brassMaps.roughnessMap,
    bumpMap: brassMaps.bumpMap,
    bumpScale: 0.0028,
    clearcoat: 0.14,
    clearcoatRoughness: 0.2,
    anisotropy: 0.45,
  });

  const satinBrass = new THREE.MeshPhysicalMaterial({
    color: 0xc9a04a,
    metalness: 0.91,
    roughness: 0.31,
    roughnessMap: brassMaps.roughnessMap,
    bumpMap: brassMaps.bumpMap,
    bumpScale: 0.0035,
    anisotropy: 0.35,
  });

  const agedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xb08939,
    metalness: 0.89,
    roughness: 0.38,
    roughnessMap: brassMaps.roughnessMap,
    bumpMap: brassMaps.bumpMap,
    bumpScale: 0.004,
  });

  const machinedSteel = new THREE.MeshPhysicalMaterial({
    color: 0xc6cdd4,
    metalness: 0.96,
    roughness: 0.24,
    roughnessMap: steelMaps.roughnessMap,
    bumpMap: steelMaps.bumpMap,
    bumpScale: 0.003,
    anisotropy: 0.5,
  });

  const polishedSteelShaft = new THREE.MeshPhysicalMaterial({
    color: 0xdbe2e8,
    metalness: 0.98,
    roughness: 0.11,
    clearcoat: 0.25,
  });

  // Authentic horological heat-blued watchmaker steel screws & pins
  const bluedSteel = new THREE.MeshPhysicalMaterial({
    color: 0x163d94,
    metalness: 0.92,
    roughness: 0.17,
    clearcoat: 0.65,
    clearcoatRoughness: 0.1,
    iridescence: 0.35,
    iridescenceIOR: 1.5,
  });

  const walnutWood = new THREE.MeshPhysicalMaterial({
    map: walnutMaps.map,
    bumpMap: walnutMaps.bumpMap,
    bumpScale: 0.012,
    roughnessMap: walnutMaps.roughnessMap,
    roughness: 0.6,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
  });

  const ivoryHandle = new THREE.MeshPhysicalMaterial({
    color: 0xefe8d7,
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.35,
    sheen: 0.2,
  });

  const featherVane = new THREE.MeshStandardMaterial({
    map: featherMaps.map,
    bumpMap: featherMaps.bumpMap,
    bumpScale: 0.014,
    alphaTest: 0.16,
    transparent: true,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.02,
  });

  const featherShaft = new THREE.MeshStandardMaterial({
    color: 0xe6decb,
    roughness: 0.45,
    metalness: 0.04,
  });

  const goldNib = new THREE.MeshPhysicalMaterial({
    color: 0xedc665,
    metalness: 0.97,
    roughness: 0.14,
    clearcoat: 0.2,
  });

  const inkTip = new THREE.MeshStandardMaterial({
    color: 0x141215,
    roughness: 0.25,
    metalness: 0.1,
  });

  return {
    polishedBrass,
    satinBrass,
    agedBrass,
    machinedSteel,
    polishedSteelShaft,
    bluedSteel,
    walnutWood,
    ivoryHandle,
    featherVane,
    featherShaft,
    goldNib,
    inkTip,
    parchment: new ParchmentSurface(),
    nameplate: new NameplateSurface(initialName),
  };
}
