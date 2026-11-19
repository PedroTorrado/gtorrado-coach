// Writes simple PNG app icons (solid background + a white running-track "C") without image libraries.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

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
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x / size, y / size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const bg = [234, 88, 12], fg = [255, 255, 255];
const draw = (pad) => (u, v) => {
  const x = (u - 0.5) / (1 - 2 * pad), y = (v - 0.5) / (1 - 2 * pad);
  const r = Math.hypot(x, y), ang = Math.atan2(y, x);
  const ring = r > 0.22 && r < 0.34 && !(ang > -0.6 && ang < 0.6); // a "C"
  const dot = Math.hypot(x - 0.3, y) < 0.07; // the runner at the opening
  return ring || dot ? fg : bg;
};
mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192, draw(0)));
writeFileSync("public/icons/icon-512.png", png(512, draw(0)));
writeFileSync("public/icons/maskable-512.png", png(512, draw(0.1)));
writeFileSync("public/icons/apple-touch-icon.png", png(180, draw(0)));
console.log("icons written");
