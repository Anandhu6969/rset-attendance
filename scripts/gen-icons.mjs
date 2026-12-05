// Generates the PWA icons (PNG) and favicon (SVG) with no dependencies. Run: npm run icons
//
// Design: the app's red → orange gradient, with a white calendar page on it: a solid header,
// two binder rings, and a week of days below. Five days are attended (solid dots), one was
// missed (an empty ring), and the latest day carries a check mark.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

// ─── Colour: the same OKLCH stops as the app's .hero gradient (light theme) ───
function oklchToRgb(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(x, 0), 1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255);
  });
}
const G1 = oklchToRgb(0.34, 0.135, 27);
const G2 = oklchToRgb(0.5, 0.19, 31);
const G3 = oklchToRgb(0.73, 0.165, 52);
const hex = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');

/** Gradient along the top-left → bottom-right diagonal, t in 0..1. */
function gradient(t) {
  const lerp = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
  return t < 0.5 ? lerp(G1, G2, t / 0.5) : lerp(G2, G3, (t - 0.5) / 0.5);
}

// ─── Geometry, in a 0..1 box ───
const W = 0.05; // stroke width
const PAGE = { x0: 0.22, y0: 0.27, x1: 0.78, y1: 0.79, r: 0.085 };
const HEADER_Y = 0.395;
const RINGS = [[0.385, 0.2], [0.615, 0.2]]; // top of each ring; they run down into the header
const RING_END = 0.31;
// Three columns × two rows of days.
const COLS = [0.355, 0.5, 0.645];
const ROWS = [0.515, 0.665];
const DOT = 0.034;
const MISSED = [1, 0]; // [col, row] drawn as an empty ring
const CHECKED = [2, 1]; // drawn as a check mark
const CHECK = [[-0.042, 0.0], [-0.012, 0.03], [0.045, -0.03]];

function sdRoundRect(x, y, { x0, y0, x1, y1, r }) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function distToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Is a point of the mark white? (u, v in the mark's own 0..1 box) */
function mark(u, v) {
  const d = sdRoundRect(u, v, PAGE);
  if (Math.abs(d) <= W / 2) return true; // page outline
  if (d <= 0 && v <= HEADER_Y) return true; // solid header
  for (const [x, top] of RINGS) if (distToSegment(u, v, [x, top], [x, RING_END]) <= W / 2) return true;
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 2; r++) {
      const cx = COLS[c], cy = ROWS[r];
      if (c === CHECKED[0] && r === CHECKED[1]) {
        const p = CHECK.map(([x, y]) => [cx + x, cy + y]);
        if (Math.min(distToSegment(u, v, p[0], p[1]), distToSegment(u, v, p[1], p[2])) <= W * 0.42) return true;
      } else if (c === MISSED[0] && r === MISSED[1]) {
        if (Math.abs(Math.hypot(u - cx, v - cy) - (DOT - 0.0075)) <= 0.0075) return true;
      } else if (Math.hypot(u - cx, v - cy) <= DOT) return true;
    }
  }
  return false;
}

function insideRoundedSquare(x, y, r) {
  if (r === 0) return true;
  const cx = Math.min(Math.max(x, r), 1 - r), cy = Math.min(Math.max(y, r), 1 - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

function render(size, { radius, scale }) {
  const SS = 4; // supersampling
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cover = 0, white = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size, v = (y + (sy + 0.5) / SS) / size;
          if (!insideRoundedSquare(u, v, radius)) continue;
          cover++;
          // Scale the mark around the centre (maskable icons keep it inside the safe zone).
          if (mark(0.5 + (u - 0.5) / scale, 0.5 + (v - 0.5) / scale)) white++;
        }
      }
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const bg = gradient(Math.min(1, Math.max(0, (u * 0.35 + v * 0.95) / 1.3)));
      const n = SS * SS, i = (y * size + x) * 4;
      const f = cover ? white / cover : 0;
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(bg[c] * (1 - f) + 255 * f);
      px[i + 3] = Math.round((cover / n) * 255);
    }
  }
  return png(size, px);
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The same drawing as SVG (favicon). Coordinates ×100. */
function svg() {
  const k = (n) => +(n * 100).toFixed(2);
  const p = PAGE;
  const dots = [];
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 2; r++) {
      const cx = k(COLS[c]), cy = k(ROWS[r]);
      if (c === CHECKED[0] && r === CHECKED[1]) {
        const pts = CHECK.map(([x, y]) => `${k(COLS[c] + x)} ${k(ROWS[r] + y)}`).join(' ');
        dots.push(`<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${k(W * 0.84)}" stroke-linecap="round" stroke-linejoin="round"/>`);
      } else if (c === MISSED[0] && r === MISSED[1]) {
        dots.push(`<circle cx="${cx}" cy="${cy}" r="${k(DOT - 0.0075)}" fill="none" stroke="#fff" stroke-width="1.5"/>`);
      } else dots.push(`<circle cx="${cx}" cy="${cy}" r="${k(DOT)}" fill="#fff"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${hex(G1)}"/><stop offset="0.5" stop-color="${hex(G2)}"/><stop offset="1" stop-color="${hex(G3)}"/></linearGradient>
<clipPath id="page"><rect x="${k(p.x0)}" y="${k(p.y0)}" width="${k(p.x1 - p.x0)}" height="${k(p.y1 - p.y0)}" rx="${k(p.r)}"/></clipPath>
</defs>
<rect width="100" height="100" rx="22" fill="url(#g)"/>
<rect x="${k(p.x0)}" y="${k(p.y0)}" width="${k(p.x1 - p.x0)}" height="${k(HEADER_Y - p.y0)}" fill="#fff" clip-path="url(#page)"/>
<rect x="${k(p.x0)}" y="${k(p.y0)}" width="${k(p.x1 - p.x0)}" height="${k(p.y1 - p.y0)}" rx="${k(p.r)}" fill="none" stroke="#fff" stroke-width="${k(W)}"/>
${RINGS.map(([x, top]) => `<line x1="${k(x)}" y1="${k(top)}" x2="${k(x)}" y2="${k(RING_END)}" stroke="#fff" stroke-width="${k(W)}" stroke-linecap="round"/>`).join('\n')}
${dots.join('\n')}
</svg>
`;
}

writeFileSync('public/pwa-192.png', render(192, { radius: 0.22, scale: 1 }));
writeFileSync('public/pwa-512.png', render(512, { radius: 0.22, scale: 1 }));
// Maskable: full-bleed background, mark kept inside the 80% safe zone.
writeFileSync('public/pwa-maskable-512.png', render(512, { radius: 0, scale: 0.8 }));
// iOS adds its own rounded mask.
writeFileSync('public/apple-touch-icon.png', render(180, { radius: 0, scale: 0.92 }));
writeFileSync('public/favicon.svg', svg());
console.log('Icons written to public/');
