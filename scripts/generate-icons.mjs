import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ -1) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size * 0.5;
  const cy = size * 0.49;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy) / size;
      const ang = Math.atan2(dy, dx);

      // Deep teal studio radial background
      const bgGlow = Math.max(0, 1 - r * 1.45);
      let cr = 7 + bgGlow * 16;
      let cg = 20 + bgGlow * 42;
      let cb = 22 + bgGlow * 45;

      // Outer toothed brass ring
      const toothWave = Math.sin(ang * 36) > 0.1 ? 0.022 : 0;
      if (r >= 0.27 && r <= 0.345 + toothWave) {
        const shine = 0.78 + 0.22 * Math.cos(ang - 0.8);
        cr = 228 * shine;
        cg = 186 * shine;
        cb = 88 * shine;
      }

      // Inner concentric steel cam ring
      if (r >= 0.19 && r <= 0.225) {
        const shine = 0.82 + 0.18 * Math.sin(ang * 2);
        cr = 195 * shine;
        cg = 205 * shine;
        cb = 214 * shine;
      }

      // 6 brass clockwork spokes
      const spokeDist = Math.abs(Math.sin(ang * 3)) * r;
      if (r >= 0.05 && r <= 0.29 && spokeDist < 0.015) {
        cr = 224;
        cg = 182;
        cb = 84;
      }

      // Hub & blued center screw
      if (r <= 0.068) {
        cr = 232;
        cg = 192;
        cb = 96;
      }
      if (r <= 0.028) {
        cr = 24;
        cg = 68;
        cb = 168;
      }

      // Diagonal feather quill overlay
      const qx = (x / size - 0.42) * 0.78 + (y / size - 0.76) * -0.62;
      const qy = (x / size - 0.42) * 0.62 + (y / size - 0.76) * 0.78;
      if (qy > -0.45 && qy < 0.08) {
        const plumeW = Math.sin(((qy + 0.45) / 0.53) * Math.PI) * 0.055;
        if (Math.abs(qx) < plumeW) {
          cr = 242;
          cg = 235;
          cb = 218;
        }
      }
      // Gold nib tip
      if (qy >= 0.06 && qy <= 0.14 && Math.abs(qx) < (0.14 - qy) * 0.35) {
        cr = 238;
        cg = 196;
        cb = 92;
      }

      const idx = (y * size + x) * 4;
      buf[idx] = Math.min(255, Math.max(0, Math.round(cr)));
      buf[idx + 1] = Math.min(255, Math.max(0, Math.round(cg)));
      buf[idx + 2] = Math.min(255, Math.max(0, Math.round(cb)));
      buf[idx + 3] = 255;
    }
  }
  return encodePng(size, size, buf);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderIcon(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderIcon(512));
console.log('Generated public/icon-192.png and public/icon-512.png');
