// Generates the FBS Remix pixel-art icon set. Node only, no dependencies.
// Edit the grids below, then run: node extension/assets/icon/make-icons.mjs
// The PNGs Chrome loads go to extension/public/icons/; the SVG and the preview sheet stay here,
// since the SVG is bundled into content.js and the preview is only for looking at.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHIPPED = join(HERE, '..', '..', 'public', 'icons');

// Palette. '.' is transparent.
const PALETTE = {
  L: '#3a4aae', // light indigo, top highlight of the tile
  B: '#26348c', // brand indigo, the tile
  D: '#1a2466', // dark indigo, floor shade
  S: '#e8ebfa', // soft indigo, door frame
  G: '#4a5bc4', // bright indigo, door leaf
  g: '#232d66', // dark indigo, the leaf's edge
  H: '#7483e0', // pale indigo, top edge of the leaf
  K: '#ffd166', // warm yellow, door handle
  Y: '#ffd166', // warm light through the doorway
  A: '#f2a93b', // amber, jamb shade and light spilled on the floor
  // The orange cat, the same colours as the wait screen (web/src/ui/DoorCat.tsx).
  O: '#f28a24', // fur
  o: '#c4571a', // stripes
  W: '#ffe8bd', // muzzle and chest
  k: '#6b2a0c', // outline
  e: '#2a1208', // eyes
  p: '#ff8fa3', // nose
};

// 32x32 master: a door swung open towards the viewer on a left hinge.
// The cat is painted over it below.
// The leaf grows taller towards its free edge (it is nearer), and warm light
// fills the doorway and spills onto the floor.
const DOOR_32 = [
  '...LLLLLLLLLLLLLLLLLLLLLLLLLL...',
  '..BBBBBBBBBBBBBBBBBBBBBBBBBBBB..',
  '.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB.',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBgHBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBgGHHBBBBSSSSSSSSSSSSSBBBBBB',
  'BBBBBgGGGHHBBSSSSSSSSSSSSSBBBBBB',
  'BBBBBgGGGGGHHSSAAAAAAAAASSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGKGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGKGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGKGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  'BBBBBgGGGGGGGSSAYYYYYYYYSSBBBBBB',
  '.DDDDgGGGGDDDDDAAAAAAAAAADDDDDD.',
  '..DDDgGDDDDDDDDDAAAAAAAAAAADDD..',
  '...DDDDDDDDDDDDDDAAAAAAAAAAAA...',
];

// The orange cat walking out of the doorway, facing right. Its back half is
// still in the room, cut off at the left side of the doorway; its head and
// front paws are past the right-hand jamb.
const CAT_32 = [
  '........k.....k.',
  '.......kOk...kOk',
  '.......kOOkkkOOk',
  '.......kOOOOOOOk',
  '.......kOeOOOeOk',
  '.......kOeOOOeOk',
  'kkkkkkkkOOWpWOOk',
  'OoOOoOOkkOWWWOk.',
  'OoOOoOOOOkkkkk..',
  'OoOOoOOOOWWWk...',
  'OOOOOOOOOWWWk...',
  'OOOOOOOOOOWWk...',
  'kkkkkkOOkkOOk...',
  '.....kOOk.kOOk..',
  '.....kWWk..kWWk.',
  '.....kkkk..kkkk.',
];

// The same cat, simplified for the 16px art.
const CAT_16 = [
  '..kO...O',
  '..kOOOOO',
  '..kOeOeO',
  'kkkOOpOk',
  'OoOkWWk.',
  'OoOOWWk.',
  'OOOOOOk.',
  'kOkkOkOk',
  'kk..kkkk',
];

// Paints a sprite over a grid; '.' leaves the grid as it was.
function stamp(grid, sprite, ox, oy) {
  return grid.map((row, y) => {
    const s = sprite[y - oy];
    if (!s) return row;
    return [...row].map((c, x) => (x >= ox && s[x - ox] && s[x - ox] !== '.' ? s[x - ox] : c)).join('');
  });
}

// 16x16 hand-simplified version for the toolbar.
const DOOR_16 = [
  '..LLLLLLLLLLLL..',
  '.BgBBBBBBBBBBBB.',
  'BBgGGBBSSSSSSSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGKGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  'BBgGGGGSAYYYYSBB',
  '.DgGGDDDAAAAADD.',
  '..DDDDDDDAAAAA..',
];

// Paws on the threshold; the cat starts at the inside edge of the doorway.
const GRID_32 = stamp(DOOR_32, CAT_32, 15, 13);
const GRID_16 = stamp(DOOR_16, CAT_16, 8, 5);

// ---------- raster helpers ----------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function check(grid, n) {
  if (grid.length !== n) throw new Error(`grid has ${grid.length} rows, want ${n}`);
  grid.forEach((row, y) => {
    if (row.length !== n) throw new Error(`row ${y} has ${row.length} cols, want ${n}`);
    for (const c of row) if (c !== '.' && !PALETTE[c]) throw new Error(`unknown colour '${c}' in row ${y}`);
  });
}

function canvas(w, h, bg = null) {
  const px = new Uint8Array(w * h * 4);
  if (bg) { const [r, g, b] = hex(bg); for (let i = 0; i < w * h; i++) px.set([r, g, b, 255], i * 4); }
  return { w, h, px };
}

// Draws a grid scaled by an integer factor at (ox, oy).
function blit(cv, grid, scale, ox = 0, oy = 0) {
  grid.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    const [r, g, b] = hex(PALETTE[c]);
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const X = ox + x * scale + dx, Y = oy + y * scale + dy;
      if (X >= 0 && Y >= 0 && X < cv.w && Y < cv.h) cv.px.set([r, g, b, 255], (Y * cv.w + X) * 4);
    }
  }));
}

function render(grid, scale) {
  const cv = canvas(grid.length * scale, grid.length * scale);
  blit(cv, grid, scale);
  return cv;
}

// ---------- PNG encoder ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
});
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png({ w, h, px }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(px.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- SVG ----------
function svg(grid) {
  const n = grid.length, rects = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < n;) {
      const c = row[x]; let e = x;
      while (e < n && row[e] === c) e++;
      if (c !== '.') rects.push(`  <rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${PALETTE[c]}"/>`);
      x = e;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${n}" height="${n}" shape-rendering="crispEdges">\n  <title>FBS Remix</title>\n${rects.join('\n')}\n</svg>\n`;
}

// ---------- build ----------
check(GRID_32, 32);
check(GRID_16, 16);
const write = (name, data) => {
  const dir = name.endsWith('.png') && name !== 'icon-preview.png' ? SHIPPED : HERE;
  writeFileSync(join(dir, name), data);
  console.log('wrote', join(dir, name));
};

write('icon.svg', svg(GRID_32));
write('icon-16.png', png(render(GRID_16, 1)));
write('icon-32.png', png(render(GRID_32, 1)));
write('icon-48.png', png(render(GRID_16, 3))); // 48 is not a whole multiple of 32, so use the 16 art at 3x
write('icon-128.png', png(render(GRID_32, 4)));

// Preview sheet: on white, then on dark. Sizes left to right:
// 256, 128, 48, 32, 16 as Chrome would show them, then the 16 art blown up 8x.
const items = [[GRID_32, 8], [GRID_32, 4], [GRID_16, 3], [GRID_32, 1], [GRID_16, 1], [GRID_16, 8]];
const W = 800, PANEL = 300;
const sheet = canvas(W, PANEL * 2);
const used = items.reduce((s, [g, k]) => s + g.length * k, 0);
const gap = Math.floor((W - used) / (items.length + 1));
['#ffffff', '#1f1f1f'].forEach((bg, p) => {
  const [r, g, b] = hex(bg);
  for (let y = p * PANEL; y < (p + 1) * PANEL; y++) for (let x = 0; x < W; x++) sheet.px.set([r, g, b, 255], (y * W + x) * 4);
  let x = gap;
  for (const [grid, k] of items) {
    const s = grid.length * k;
    blit(sheet, grid, k, x, p * PANEL + Math.floor((PANEL - s) / 2));
    x += s + gap;
  }
});
write('icon-preview.png', png(sheet));
