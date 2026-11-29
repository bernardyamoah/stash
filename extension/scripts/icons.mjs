// Toolbar icons from the Stagger logo (brief 2, Logo): a #2B3FFF tile with corner 3 at 16px and
// two white 4x7 cards (corner 1.25) at (3,3) and (9,6) on a 16-unit grid. Rendered with 8x8
// supersampling into RGBA PNGs, so there is no image dependency.
import { deflateSync } from 'node:zlib';

const TILE = [0x2b, 0x3f, 0xff];
const SHAPES = [
  { x: 0, y: 0, w: 16, h: 16, r: 3, rgb: TILE },
  { x: 3, y: 3, w: 4, h: 7, r: 1.25, rgb: [255, 255, 255] },
  { x: 9, y: 6, w: 4, h: 7, r: 1.25, rgb: [255, 255, 255] },
];

const inside = (px, py, s) => {
  const dx = Math.max(s.x + s.r - px, 0, px - (s.x + s.w - s.r));
  const dy = Math.max(s.y + s.r - py, 0, py - (s.y + s.h - s.r));
  return px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h && dx * dx + dy * dy <= s.r * s.r;
};

/** RGBA pixels for a size, with `pad` px of transparent margin (the store's 128 icon wants 16). */
export function render(size, pad = 0) {
  const px = new Uint8Array(size * size * 4);
  const art = size - pad * 2;
  const n = 8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const ux = ((x - pad + (sx + 0.5) / n) / art) * 16;
          const uy = ((y - pad + (sy + 0.5) / n) / art) * 16;
          let hit = null;
          for (const s of SHAPES) if (inside(ux, uy, s)) hit = s; // last shape on top
          if (!hit) continue;
          r += hit.rgb[0]; g += hit.rgb[1]; b += hit.rgb[2]; a += 1;
        }
      }
      const i = (y * size + x) * 4;
      if (a) {
        px[i] = Math.round(r / a);
        px[i + 1] = Math.round(g / a);
        px[i + 2] = Math.round(b / a);
        px[i + 3] = Math.round((a / (n * n)) * 255);
      }
    }
  }
  return px;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};

export function png(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** size -> PNG bytes. 16/32/48 run full bleed; 128 keeps the Web Store's 16px margin (96px art). */
export const icons = () => Object.fromEntries([16, 32, 48, 128].map((s) => [s, png(s, render(s, s === 128 ? 16 : 0))]));
