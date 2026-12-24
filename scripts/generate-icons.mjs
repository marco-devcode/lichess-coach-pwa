import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure Node PNG encoder for crisp PWA icons (dark #0e1116 bg + emerald #10b981 knight/crown motif)
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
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

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    const alpha = a / 255;
    const inv = 1 - alpha;
    rgba[idx] = Math.round(r * alpha + rgba[idx] * inv);
    rgba[idx + 1] = Math.round(g * alpha + rgba[idx + 1] * inv);
    rgba[idx + 2] = Math.round(b * alpha + rgba[idx + 2] * inv);
    rgba[idx + 3] = 255;
  };

  // Fill background (#0e1116) with subtle rounded gradient
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ny = y / size;
      const r = Math.round(14 + ny * 8);
      const g = Math.round(17 + ny * 10);
      const b = Math.round(22 + ny * 14);
      setPixel(x, y, r, g, b, 255);
    }
  }

  // Draw a subtle 2x2 chessboard accent in the center-bottom or clean emerald circle + crown
  const cx = size / 2;
  const cy = size / 2;
  const rad = size * 0.36;

  // Emerald ring
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d <= rad && d >= rad - size * 0.04) {
        setPixel(x, y, 16, 185, 129, 255); // #10b981
      } else if (d < rad - size * 0.04) {
        setPixel(x, y, 22, 27, 34, 255); // #161b22
      }
    }
  }

  // Draw a crisp stylized chess crown inside the circle
  // Normalized coordinates [-1, 1] relative to rad * 0.65
  const scale = rad * 0.62;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - cx) / scale;
      const ny = (y - cy) / scale;

      let inShape = false;
      // Base bar
      if (ny >= 0.42 && ny <= 0.68 && Math.abs(nx) <= 0.78) {
        inShape = true;
      }
      // Crown body (trapezoid + 3 spikes)
      if (ny >= -0.45 && ny <= 0.36) {
        const halfW = 0.72 + ((ny - -0.45) / 0.81) * 0.04;
        if (Math.abs(nx) <= halfW) {
          // Top profile: 3 peaks at nx = -0.62, 0, +0.62
          const peakLeft = -0.45 + Math.abs(nx + 0.62) * 1.15;
          const peakMid = -0.58 + Math.abs(nx) * 1.25;
          const peakRight = -0.45 + Math.abs(nx - 0.62) * 1.15;
          const topEdge = Math.min(peakLeft, peakMid, peakRight);
          if (ny >= topEdge) {
            inShape = true;
          }
        }
      }
      // Jewels on top of the 3 peaks
      const jewels = [
        { jx: -0.62, jy: -0.52, jr: 0.11 },
        { jx: 0, jy: -0.66, jr: 0.13 },
        { jx: 0.62, jy: -0.52, jr: 0.11 },
      ];
      for (const j of jewels) {
        if (Math.hypot(nx - j.jx, ny - j.jy) <= j.jr) {
          inShape = true;
        }
      }

      if (inShape) {
        // Golden/emerald highlight
        if (ny < -0.35) {
          setPixel(x, y, 52, 211, 153, 255); // #34d399
        } else {
          setPixel(x, y, 16, 185, 129, 255); // #10b981
        }
      }
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180));
console.log('Generated PWA PNG icons in public/.');
