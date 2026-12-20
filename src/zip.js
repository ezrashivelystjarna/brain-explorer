// Minimal zip writer, "store" method (no compression): enough to hand over two STL files.
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// files: [{ name, data: Uint8Array | ArrayBuffer }] -> ArrayBuffer
export function makeZip(files) {
  const enc = new TextEncoder();
  const items = files.map((f) => {
    const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
    return { name: enc.encode(f.name), data, crc: crc32(data) };
  });
  let size = 22;
  for (const it of items) size += 30 + it.name.length + it.data.length + 46 + it.name.length;
  const out = new Uint8Array(size), dv = new DataView(out.buffer);
  let p = 0;
  const offsets = [];
  for (const it of items) {
    offsets.push(p);
    dv.setUint32(p, 0x04034b50, true); dv.setUint16(p + 4, 20, true); dv.setUint16(p + 6, 0x0800, true);
    dv.setUint32(p + 14, it.crc, true); dv.setUint32(p + 18, it.data.length, true); dv.setUint32(p + 22, it.data.length, true);
    dv.setUint16(p + 26, it.name.length, true);
    out.set(it.name, p + 30); out.set(it.data, p + 30 + it.name.length);
    p += 30 + it.name.length + it.data.length;
  }
  const cd = p;
  items.forEach((it, i) => {
    dv.setUint32(p, 0x02014b50, true); dv.setUint16(p + 4, 20, true); dv.setUint16(p + 6, 20, true); dv.setUint16(p + 8, 0x0800, true);
    dv.setUint32(p + 16, it.crc, true); dv.setUint32(p + 20, it.data.length, true); dv.setUint32(p + 24, it.data.length, true);
    dv.setUint16(p + 28, it.name.length, true); dv.setUint32(p + 42, offsets[i], true);
    out.set(it.name, p + 46);
    p += 46 + it.name.length;
  });
  dv.setUint32(p, 0x06054b50, true); dv.setUint16(p + 8, items.length, true); dv.setUint16(p + 10, items.length, true);
  dv.setUint32(p + 12, p - cd, true); dv.setUint32(p + 16, cd, true);
  return out.buffer;
}
