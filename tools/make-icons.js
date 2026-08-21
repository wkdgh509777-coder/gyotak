// 홈 화면 아이콘(PNG) 생성기. 의존성 없이 zlib만 써서 PNG를 직접 인코딩한다.
//   node tools/make-icons.js
// 잉크 그린 바탕 + 필압이 실린 흰 획 하나 — 앱의 획 렌더링과 같은 모양이다.
const zlib = require("zlib");
const fs = require("fs");
const path = require("path");

const BG = [0x0e, 0x6e, 0x5e];
const INK = [0xf6, 0xfb, 0xf9];
const SS = 4; // 수퍼샘플링 배율 (계단 제거용)

/* ---------- 도형 ---------- */
function roundRectCovers(x, y, w, h, r) {
  if (x < r && y < r) return Math.hypot(x - r, y - r) <= r;
  if (x > w - r && y < r) return Math.hypot(x - (w - r), y - r) <= r;
  if (x < r && y > h - r) return Math.hypot(x - r, y - (h - r)) <= r;
  if (x > w - r && y > h - r) return Math.hypot(x - (w - r), y - (h - r)) <= r;
  return true;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t };
}

/* ---------- 렌더 ---------- */
// 손글씨처럼 보이도록 물결 한 줄을 굵기가 변하는 폴리라인으로 만든다.
function strokeSamples(S) {
  const pts = [];
  const N = 96;
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    pts.push({
      x: (0.20 + 0.60 * t) * S,
      y: (0.455 + 0.175 * Math.sin(2 * Math.PI * 1.5 * t - Math.PI / 2)) * S,
      w: (0.060 - 0.034 * t) * S, // 눌러 시작해서 들어 올리며 끝난다
    });
  }
  return pts;
}
function render(size) {
  const S = size * SS;
  const acc = new Float64Array(S * S * 4);
  const radius = S * 0.235;
  const pts = strokeSamples(S);
  // 밑줄 (공책 괘선)
  const ux = S * 0.24, uy = S * 0.80, vx = S * 0.76, uw = S * 0.017;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      if (!roundRectCovers(x, y, S, S, radius)) continue;
      acc[i] = BG[0]; acc[i + 1] = BG[1]; acc[i + 2] = BG[2]; acc[i + 3] = 255;

      const px = x + 0.5, py = y + 0.5;
      let a = 0;
      for (let k = 1; k < pts.length && a < 1; k++) {
        const p = pts[k - 1], q = pts[k];
        const w = (p.w + q.w) / 2;
        if (px < Math.min(p.x, q.x) - w || px > Math.max(p.x, q.x) + w) continue;
        if (py < Math.min(p.y, q.y) - w || py > Math.max(p.y, q.y) + w) continue;
        if (segDist(px, py, p.x, p.y, q.x, q.y).d <= w) a = 1;
      }
      if (a < 1 && Math.abs(py - uy) <= uw && px >= ux && px <= vx) a = 0.5;
      if (a > 0) {
        acc[i] = BG[0] + (INK[0] - BG[0]) * a;
        acc[i + 1] = BG[1] + (INK[1] - BG[1]) * a;
        acc[i + 2] = BG[2] + (INK[2] - BG[2]) * a;
      }
    }
  }

  // 다운샘플
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * S + (x * SS + dx)) * 4;
          r += acc[i]; g += acc[i + 1]; b += acc[i + 2]; a += acc[i + 3];
        }
      }
      const n = SS * SS, o = (y * size + x) * 4;
      out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n); out[o + 3] = Math.round(a / n);
    }
  }
  return out;
}

/* ---------- PNG 인코딩 ---------- */
const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(rgba, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const root = path.join(__dirname, "..");
for (const size of [180, 192, 512]) {
  const name = `icon-${size}.png`;
  fs.writeFileSync(path.join(root, name), png(render(size), size));
  console.log(name, fs.statSync(path.join(root, name)).size, "bytes");
}
