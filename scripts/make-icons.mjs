import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.join(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function starPolygon(cx, cy, outer, inner, points = 5, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function inPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const hit = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function render(size) {
  const SS = 3;
  const buf = Buffer.alloc(size * size * 4);
  const star = starPolygon(0.5, 0.5, 0.34, 0.147);
  const dots = [
    [0.78, 0.22, 0.035],
    [0.82, 0.3, 0.018],
    [0.72, 0.16, 0.014],
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size;
          const v = (y + (sy + 0.5) / SS) / size;

          let cr = lerp(0xff, 0xff, v);
          let cg = lerp(0x9f, 0x64, v);
          let cb = lerp(0x43, 0x60, v);

          const halo = Math.max(0, 1 - Math.hypot(u - 0.32, v - 0.24) / 0.7);
          cr = lerp(cr, 255, halo * 0.16);
          cg = lerp(cg, 226, halo * 0.16);
          cb = lerp(cb, 170, halo * 0.16);

          let isWhite = inPolygon(u, v, star);
          for (const [dx, dy, dr] of dots) {
            if (Math.hypot(u - dx, v - dy) < dr) isWhite = true;
          }
          if (isWhite) {
            cr = 255;
            cg = 255;
            cb = 255;
          }

          r += cr;
          g += cg;
          b += cb;
        }
      }
      const total = SS * SS;
      const i = (y * size + x) * 4;
      buf[i] = Math.round(r / total);
      buf[i + 1] = Math.round(g / total);
      buf[i + 2] = Math.round(b / total);
      buf[i + 3] = 255;
    }
  }
  return encodePng(size, size, buf);
}

const targets = [
  ['icon-512.png', 512],
  ['icon-192.png', 192],
  ['apple-touch-icon.png', 180],
];

for (const [name, size] of targets) {
  fs.writeFileSync(path.join(outDir, name), render(size));
  console.log('wrote', name, size);
}
