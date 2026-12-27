import { CALLIGRAPHY_GLYPHS, GlyphDefinition, GlyphPoint } from './glyphPaths';

export interface TrajectorySample {
  u: number; // [0..1] across paper width
  v: number; // [0..1] across paper height
  penDown: boolean;
  pressure: number;
  time: number; // cumulative seconds at 1x speed
}

export interface CalligraphyPlan {
  text: string;
  samples: TrajectorySample[];
  totalDuration: number;
}

/** Smooth Catmull-Rom spline sampler for graceful organic strokes */
function sampleCatmullRom(points: GlyphPoint[], samplesPerSegment: number): GlyphPoint[] {
  if (points.length <= 1) return points.slice();
  if (points.length === 2) {
    const out: GlyphPoint[] = [];
    for (let i = 0; i <= samplesPerSegment; i++) {
      const t = i / samplesPerSegment;
      out.push([
        points[0][0] + (points[1][0] - points[0][0]) * t,
        points[0][1] + (points[1][1] - points[0][1]) * t,
        (points[0][2] ?? 1) + ((points[1][2] ?? 1) - (points[0][2] ?? 1)) * t,
      ]);
    }
    return out;
  }

  const padded: GlyphPoint[] = [points[0], ...points, points[points.length - 1]];
  const result: GlyphPoint[] = [];

  for (let i = 1; i < padded.length - 2; i++) {
    const p0 = padded[i - 1];
    const p1 = padded[i];
    const p2 = padded[i + 1];
    const p3 = padded[i + 2];

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      const pr =
        (p1[2] ?? 1) + ((p2[2] ?? 1) - (p1[2] ?? 1)) * t;
      result.push([x, y, pr]);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * Fallback stroke generator for any Unicode/Devanagari character not in the Latin glyph table:
 * rasterizes the glyph onto a tiny canvas and extracts clean horizontal/contour scan strokes.
 */
function buildFallbackGlyph(ch: string): GlyphDefinition {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 48, 48);
  ctx.fillStyle = '#fff';
  ctx.font = '32px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, 24, 24);
  const img = ctx.getImageData(0, 0, 48, 48).data;

  const strokes: GlyphPoint[][] = [];
  for (let row = 8; row < 40; row += 3) {
    let runStart = -1;
    for (let col = 4; col <= 44; col++) {
      const bright = col < 44 && img[(row * 48 + col) * 4] > 110;
      if (bright && runStart < 0) runStart = col;
      else if (!bright && runStart >= 0) {
        if (col - runStart >= 2) {
          strokes.push([
            [runStart / 48, row / 48, 0.9],
            [(col - 1) / 48, row / 48, 0.9],
          ]);
        }
        runStart = -1;
      }
    }
  }
  return {
    advance: 0.65,
    strokes: strokes.length > 0 ? strokes : [[[0.15, 0.5], [0.5, 0.5]]],
  };
}

/**
 * Compiles any input name into a smooth, centered, time-parameterized calligraphic
 * quill trajectory on normalized parchment UV [0..1] coordinates, including pen-lift
 * hops and a signature concluding flourish underline/tail.
 */
export function compileCalligraphyPlan(rawName: string): CalligraphyPlan {
  const text = (rawName || 'chirag').trim() || 'chirag';
  const glyphs: { ch: string; def: GlyphDefinition }[] = [];

  let totalAdv = 0;
  for (const ch of text) {
    const def = CALLIGRAPHY_GLYPHS[ch] ?? buildFallbackGlyph(ch);
    glyphs.push({ ch, def });
    totalAdv += def.advance;
  }

  // Fit comfortably within the parchment sheet with tasteful margins
  const maxWidthUV = 0.78;
  const maxScale = 0.34; // keeps short names like "chirag" balanced & regal
  const scaleX = Math.min(maxScale, maxWidthUV / Math.max(0.8, totalAdv));
  const scaleY = scaleX * 1.18;

  const totalWidthUV = totalAdv * scaleX;
  const startU = 0.5 - totalWidthUV / 2;
  const topV = 0.5 - scaleY * 0.52;

  interface RawStroke {
    penDown: boolean;
    pts: { u: number; v: number; pressure: number }[];
  }
  const strokeGroups: RawStroke[] = [];

  let cursorAdv = 0;
  for (let gi = 0; gi < glyphs.length; gi++) {
    const { def } = glyphs[gi];
    const prevDef = gi > 0 ? glyphs[gi - 1].def : null;

    for (let si = 0; si < def.strokes.length; si++) {
      const rawPts = def.strokes[si];
      // Trim tiny leading point when seamlessly flowing from connected previous lowercase letter
      const effectivePts =
        si === 0 && prevDef?.connectOut && def.connectIn && rawPts.length > 2
          ? rawPts
          : rawPts;

      const dense = sampleCatmullRom(effectivePts, 8);
      const uvPts = dense.map(([gx, gy, p]) => {
        // Subtle elegant italic slant (-8 degrees)
        const slantOffset = (0.68 - gy) * 0.08;
        return {
          u: startU + (cursorAdv + gx + slantOffset) * scaleX,
          v: topV + gy * scaleY,
          pressure: p ?? 0.95,
        };
      });

      // Check if this stroke connects directly to the end of previous stroke
      const prevStroke = strokeGroups[strokeGroups.length - 1];
      if (si === 0 && prevStroke && prevDef?.connectOut && def.connectIn) {
        const lastPrev = prevStroke.pts[prevStroke.pts.length - 1];
        const firstCur = uvPts[0];
        if (Math.hypot(firstCur.u - lastPrev.u, firstCur.v - lastPrev.v) < 0.06) {
          prevStroke.pts.push(...uvPts);
          continue;
        }
      }

      strokeGroups.push({ penDown: true, pts: uvPts });
    }
    cursorAdv += def.advance;
  }

  // Add an optional graceful finishing calligraphic flourish tail at the end of the name
  if (strokeGroups.length > 0 && totalAdv > 1.2) {
    const endU = startU + totalAdv * scaleX;
    const baseV = topV + 0.65 * scaleY;
    const flourish = sampleCatmullRom(
      [
        [endU - 0.01, baseV - 0.01, 0.7],
        [endU + 0.045, baseV - 0.02, 0.85],
        [endU + 0.02, baseV + 0.03, 0.75],
        [startU + totalWidthUV * 0.25, baseV + 0.055, 0.6],
      ],
      10
    );
    // Lift pen slightly and swoop gracefully underneath if desired (like classic handwritten signature!)
    const lastPt = strokeGroups[strokeGroups.length - 1].pts.at(-1)!;
    if (Math.hypot(lastPt.u - flourish[0][0], lastPt.v - flourish[0][1]) < 0.07) {
      strokeGroups[strokeGroups.length - 1].pts.push(
        ...flourish.map(([u, v, p]) => ({ u, v, pressure: p ?? 0.75 }))
      );
    }
  }

  // Convert stroke groups into timed trajectory samples including smooth travel lifts
  const samples: TrajectorySample[] = [];
  let t = 0;
  const drawSpeed = 0.32; // UV units per second (fluid steady mechanical clockwork pace)
  const travelSpeed = 0.65;

  // Approach starting point with pen lifted
  if (strokeGroups.length > 0 && strokeGroups[0].pts.length > 0) {
    const first = strokeGroups[0].pts[0];
    samples.push({ u: 0.14, v: 0.5, penDown: false, pressure: 0.8, time: 0 });
    t += 0.35;
    samples.push({ u: first.u, v: first.v, penDown: false, pressure: 0.8, time: t });
    t += 0.14; // pen dip pause
  }

  for (let s = 0; s < strokeGroups.length; s++) {
    const grp = strokeGroups[s];
    if (grp.pts.length === 0) continue;

    // If not the first stroke, insert a pen-up travel segment from previous stroke end
    if (s > 0 && samples.length > 0) {
      const prev = samples[samples.length - 1];
      const nextStart = grp.pts[0];
      samples.push({ u: prev.u, v: prev.v, penDown: false, pressure: 0.8, time: t + 0.06 });
      const dist = Math.hypot(nextStart.u - prev.u, nextStart.v - prev.v);
      t += 0.12 + dist / travelSpeed;
      samples.push({
        u: nextStart.u,
        v: nextStart.v,
        penDown: false,
        pressure: 0.8,
        time: t,
      });
      t += 0.09; // settle pen down
    }

    for (let i = 0; i < grp.pts.length; i++) {
      const pt = grp.pts[i];
      if (i > 0) {
        const prev = grp.pts[i - 1];
        const dist = Math.hypot(pt.u - prev.u, pt.v - prev.v);
        t += Math.max(0.008, dist / drawSpeed);
      }
      samples.push({
        u: pt.u,
        v: pt.v,
        penDown: true,
        pressure: pt.pressure,
        time: t,
      });
    }
  }

  // Final pen lift & flourish pose off to side
  if (samples.length > 0) {
    const last = samples[samples.length - 1];
    samples.push({ u: last.u, v: last.v, penDown: false, pressure: 0.8, time: t + 0.12 });
    t += 0.45;
    samples.push({
      u: Math.min(0.88, last.u + 0.06),
      v: Math.max(0.28, last.v - 0.06),
      penDown: false,
      pressure: 0.8,
      time: t,
    });
  }

  return {
    text,
    samples,
    totalDuration: Math.max(0.8, t),
  };
}

export function sampleCalligraphyAtTime(
  plan: CalligraphyPlan,
  time: number
): TrajectorySample {
  const { samples } = plan;
  if (samples.length === 0) {
    return { u: 0.5, v: 0.5, penDown: false, pressure: 1, time: 0 };
  }
  if (time <= samples[0].time) return samples[0];
  if (time >= samples[samples.length - 1].time) return samples[samples.length - 1];

  // Binary search segment
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].time <= time) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.time - a.time);
  const alpha = (time - a.time) / span;

  return {
    u: a.u + (b.u - a.u) * alpha,
    v: a.v + (b.v - a.v) * alpha,
    penDown: a.penDown && b.penDown,
    pressure: a.pressure + (b.pressure - a.pressure) * alpha,
    time,
  };
}
