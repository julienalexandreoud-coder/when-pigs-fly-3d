// The browser's MediaRecorder writes fragmented MP4s whose header has no
// length, so players and upload forms read a 17 s video as 4 s. This rewrites
// such a file (one video track, no re-encoding) as a normal MP4.

const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]); };

function boxes(d, from = 0, to = d.length) {
  const out = [];
  for (let at = from; at + 8 <= to;) {
    let size = d.readUInt32BE(at);
    let head = 8;
    if (size === 1) { size = Number(d.readBigUInt64BE(at + 8)); head = 16; }
    if (size === 0) size = to - at;
    if (size < head) throw new Error('broken MP4 box');
    out.push({ type: d.toString('latin1', at + 4, at + 8), at, body: at + head, end: at + size });
    at += size;
  }
  return out;
}
const find = (d, parent, type) => {
  const b = boxes(d, parent.body, parent.end).find((x) => x.type === type);
  if (!b) throw new Error(`MP4 has no ${type}`);
  return b;
};

// Every sample of one fragment: where its bytes are, how long it lasts, keyframe or not.
function samplesOf(d, moof) {
  const traf = find(d, moof, 'traf');
  const tfhd = find(d, traf, 'tfhd');
  const hf = d.readUInt32BE(tfhd.body) & 0xffffff;
  let p = tfhd.body + 8;
  const opt = (flag, size = 4) => { if (!(hf & flag)) return 0; const v = d.readUInt32BE(p + size - 4); p += size; return v; };
  const base = hf & 1 ? opt(1, 8) : moof.at;
  opt(2);
  const def = { dur: opt(8), size: opt(16), flags: opt(32) };
  const list = [];
  for (const trun of boxes(d, traf.body, traf.end).filter((b) => b.type === 'trun')) {
    const f = d.readUInt32BE(trun.body) & 0xffffff;
    const n = d.readUInt32BE(trun.body + 4);
    let q = trun.body + 8;
    const next = () => { q += 4; return d.readUInt32BE(q - 4); };
    let at = base + (f & 1 ? next() | 0 : 0);
    const first = f & 4 ? next() : null;
    for (let i = 0; i < n; i++) {
      const dur = f & 0x100 ? next() : def.dur;
      const size = f & 0x200 ? next() : def.size;
      const flags = f & 0x400 ? next() : i === 0 && first !== null ? first : def.flags;
      const shift = f & 0x800 ? next() | 0 : 0;
      if (shift) throw new Error('reordered frames are not supported');
      list.push({ at, size, dur, key: !(flags & 0x10000) });
      at += size;
    }
  }
  return list;
}

// Runs of equal values as [count, value] pairs.
const runs = (values) => values.reduce((out, v) => {
  const last = out[out.length - 1];
  return last && last[1] === v ? [...out.slice(0, -1), [last[0] + 1, v]] : [...out, [1, v]];
}, []);

// Copy of a header box with its duration field set (version 0 or 1).
function withDuration(d, b, duration, v0, v1) {
  const copy = Buffer.from(d.subarray(b.at, b.end));
  const head = b.body - b.at;
  if (copy[head]) copy.writeBigUInt64BE(BigInt(duration), head + v1);
  else copy.writeUInt32BE(duration, head + v0);
  return copy;
}

export function flatten(d) {
  const top = boxes(d);
  const moofs = top.filter((b) => b.type === 'moof');
  if (!moofs.length) return d; // already a normal MP4
  const moov = top.find((b) => b.type === 'moov');
  const samples = moofs.flatMap((m) => samplesOf(d, m));
  const traks = boxes(d, moov.body, moov.end).filter((b) => b.type === 'trak');
  if (traks.length !== 1) throw new Error('expected exactly one track');
  const [trak] = traks;
  const mdia = find(d, trak, 'mdia');
  const minf = find(d, mdia, 'minf');
  const mdhd = find(d, mdia, 'mdhd');
  const mvhd = find(d, moov, 'mvhd');
  const scaleOf = (b) => d.readUInt32BE(b.body + (d[b.body] ? 20 : 12));
  const total = samples.reduce((n, s) => n + s.dur, 0);
  const movie = Math.round((total / scaleOf(mdhd)) * scaleOf(mvhd));
  const raw = (b) => d.subarray(b.at, b.end);
  const stsd = raw(find(d, find(d, minf, 'stbl'), 'stsd'));
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const times = runs(samples.map((s) => s.dur));

  const header = (offset) => box('moov',
    withDuration(d, mvhd, movie, 16, 24),
    box('trak',
      withDuration(d, find(d, trak, 'tkhd'), movie, 20, 28),
      box('mdia',
        withDuration(d, mdhd, total, 16, 24),
        raw(find(d, mdia, 'hdlr')),
        box('minf',
          raw(find(d, minf, 'vmhd')),
          raw(find(d, minf, 'dinf')),
          box('stbl',
            stsd,
            box('stts', u32(0, times.length, ...times.flat())),
            box('stss', u32(0, keys.length, ...keys)),
            box('stsc', u32(0, 1, 1, samples.length, 1)),
            box('stsz', u32(0, 0, samples.length, ...samples.map((s) => s.size))),
            box('stco', u32(0, 1, offset)))))));
  const ftyp = box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41'));
  const offset = ftyp.length + header(0).length + 8;
  return Buffer.concat([ftyp, header(offset), box('mdat', ...samples.map((s) => d.subarray(s.at, s.at + s.size)))]);
}

export const seconds = (d) => {
  const mvhd = find(d, boxes(d).find((b) => b.type === 'moov'), 'mvhd');
  const v1 = d[mvhd.body];
  const scale = d.readUInt32BE(mvhd.body + (v1 ? 20 : 12));
  return (v1 ? Number(d.readBigUInt64BE(mvhd.body + 24)) : d.readUInt32BE(mvhd.body + 16)) / scale;
};
