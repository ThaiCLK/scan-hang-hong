import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure-Node PNG + multi-size Windows ICO generator (zero external dependencies)
// Design: Industrial carbon rounded-square badge with crisp white barcode bars
// and dual ANS Cobalt (#2563EB) + HAL Terracotta (#EA580C) scan-beam accents.

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const pad = size * 0.04;
  const radius = size * 0.22;

  const setPx = (x, y, r, g, b, a) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    const srcA = a / 255;
    const dstA = buf[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
    buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
    buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
    buf[idx + 3] = Math.round(outA * 255);
  };

  // Signed distance to rounded rect
  const sdRoundedRect = (px, py, x0, y0, x1, y1, r) => {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hw = (x1 - x0) / 2 - r;
    const hh = (y1 - y0) / 2 - r;
    const dx = Math.abs(px - cx) - hw;
    const dy = Math.abs(py - cy) - hh;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  };

  // 1. Background carbon rounded square with subtle warm highlight
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = sdRoundedRect(x + 0.5, y + 0.5, pad, pad, size - pad, size - pad, radius);
      const alpha = Math.max(0, Math.min(1, 0.5 - d));
      if (alpha > 0) {
        const t = y / size;
        const r = Math.round(28 - t * 10);
        const g = Math.round(33 - t * 11);
        const b = Math.round(40 - t * 12);
        setPx(x, y, r, g, b, Math.round(alpha * 255));
      }
    }
  }

  // 2. Top dual-carrier accent bars (ANS Cobalt left + HAL Terracotta right)
  const barY0 = Math.round(size * 0.16);
  const barY1 = Math.round(size * 0.235);
  const midGap = Math.max(2, Math.round(size * 0.03));
  const leftX0 = Math.round(size * 0.18);
  const midX = Math.round(size * 0.5);
  const rightX1 = Math.round(size * 0.82);

  for (let y = barY0; y < barY1; y++) {
    for (let x = leftX0; x < midX - midGap; x++) {
      setPx(x, y, 59, 130, 246, 255); // ANS Cobalt
    }
    for (let x = midX + midGap; x < rightX1; x++) {
      setPx(x, y, 249, 115, 22, 255); // HAL Terracotta
    }
  }

  // 3. Crisp white barcode bars in the middle
  const bars = [
    [0.18, 0.25],
    [0.29, 0.33],
    [0.37, 0.45],
    [0.49, 0.53],
    [0.57, 0.62],
    [0.66, 0.74],
    [0.78, 0.82],
  ];
  const codeY0 = Math.round(size * 0.31);
  const codeY1 = Math.round(size * 0.74);

  for (const [bx0, bx1] of bars) {
    const x0 = Math.round(size * bx0);
    const x1 = Math.max(x0 + 1, Math.round(size * bx1));
    for (let y = codeY0; y < codeY1; y++) {
      for (let x = x0; x < x1; x++) {
        setPx(x, y, 248, 250, 252, 255);
      }
    }
  }

  // 4. Crisp emerald laser scan line cutting across the barcode
  const laserY0 = Math.round(size * 0.51);
  const laserY1 = Math.max(laserY0 + 2, Math.round(size * 0.555));
  for (let y = laserY0; y < laserY1; y++) {
    for (let x = Math.round(size * 0.12); x < Math.round(size * 0.88); x++) {
      setPx(x, y, 16, 185, 129, 255);
    }
  }

  // 5. Bottom subtle label line
  const footY0 = Math.round(size * 0.80);
  const footY1 = Math.max(footY0 + 1, Math.round(size * 0.84));
  for (let y = footY0; y < footY1; y++) {
    for (let x = Math.round(size * 0.28); x < Math.round(size * 0.72); x++) {
      setPx(x, y, 148, 163, 184, 210);
    }
  }

  return buf;
}

function buildIco(pngBuffers) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // color palette
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers.map((b) => b.png)]);
}

const outDir = path.resolve('assets');
fs.mkdirSync(outDir, { recursive: true });

const sizes = [16, 32, 48, 64, 128, 256];
const pngBuffers = sizes.map((size) => ({
  size,
  png: encodePng(size, size, renderIconRgba(size)),
}));

const icoBuf = buildIco(pngBuffers);
fs.writeFileSync(path.join(outDir, 'app-icon.ico'), icoBuf);
fs.writeFileSync(path.join(outDir, 'app-icon.png'), pngBuffers[pngBuffers.length - 1].png);
console.log('Generated assets/app-icon.ico and assets/app-icon.png');
