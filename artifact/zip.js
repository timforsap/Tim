// 最細嘅 zip（唔壓縮：JPEG 本身已經壓咗）。files: [{ name, data: Uint8Array, at }]
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(d) { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function makeZip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), d = new Date((f.at || Date.now()) + 8 * 3600000); // 香港時間
    const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
    const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    const head = (central) => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30));
      const p = central ? 6 : 4;
      v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
      if (central) v.setUint16(4, 20, true);
      v.setUint16(p, 20, true); v.setUint16(p + 2, 0x0800, true); // UTF-8 檔名
      v.setUint16(p + 6, time, true); v.setUint16(p + 8, date, true);
      v.setUint32(p + 10, crc, true); v.setUint32(p + 14, f.data.length, true); v.setUint32(p + 18, f.data.length, true);
      v.setUint16(p + 22, name.length, true);
      if (central) v.setUint32(42, off, true);
      return new Uint8Array(v.buffer);
    };
    parts.push(head(false), name, f.data);
    dir.push(head(true), name);
    off += 30 + name.length + f.data.length;
  }
  const size = dir.reduce((n, x) => n + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
