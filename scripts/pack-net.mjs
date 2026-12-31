// Packs a KataGo network (version 8, six blocks of 96) into src/net.bin: node scripts/pack-net.mjs g170-b6c96-s175395328-d26788732.bin.gz
// The filters, which are nearly all of it, take one byte a number instead of four.
import fs from 'fs';
import zlib from 'zlib';
function load(file) {
  const d = zlib.gunzipSync(fs.readFileSync(file));
  let i = 0;
  const word = () => {
    while (d[i] <= 32) i++;
    const s = i;
    while (d[i] > 32) i++;
    return d.toString('latin1', s, i);
  };
  const int = () => {
    const v = +word();
    if (Number.isNaN(v)) throw Error('not a number at ' + i);
    return v;
  };
  const floats = n => {
    while (d[i] <= 32) i++;
    if (d.toString('latin1', i, i + 5) !== '@BIN@') throw Error('no floats at ' + i);
    i += 5;
    const f = new Float32Array(d.buffer.slice(d.byteOffset + i, d.byteOffset + i + 4 * n));
    i += 4 * n;
    return f;
  };
  const conv = () => {
    const name = word();
    const k = int();
    const kx = int();
    const inn = int();
    const out = int();
    int();
    int();
    return { name, k, inn, out, w: floats(k * kx * inn * out) };
  };
  const bn = () => {
    const name = word();
    const n = int();
    const eps = int();
    const hasS = int();
    const hasB = int();
    const mean = floats(n);
    const vari = floats(n);
    const sc = hasS ? floats(n) : null;
    const bi = hasB ? floats(n) : null;
    const mul = new Float32Array(n);
    const add = new Float32Array(n);
    for (let c = 0; c < n; c++) {
      mul[c] = (sc ? sc[c] : 1) / Math.sqrt(vari[c] + eps);
      add[c] = (bi ? bi[c] : 0) - mean[c] * mul[c];
    }
    return { name, n, mul, add };
  };
  const act = () => word();
  const mat = () => {
    const name = word();
    const inn = int();
    const out = int();
    return { name, inn, out, w: floats(inn * out) };
  };
  const bias = () => {
    const name = word();
    const n = int();
    return { name, w: floats(n) };
  };
  const m = { name: word(), version: int(), spatial: int(), global: int() };
  m.trunkName = word();
  const blocks = int();
  m.C = int();
  int();
  int();
  int();
  int();
  m.conv0 = conv();
  m.glob0 = mat();
  m.blocks = [];
  for (let b = 0; b < blocks; b++) {
    const kind = word();
    if (kind === 'ordinary_block') {
      const B = { kind, name: word(), bn1: bn() };
      act();
      B.conv1 = conv();
      B.bn2 = bn();
      act();
      B.conv2 = conv();
      m.blocks.push(B);
    } else if (kind === 'gpool_block') {
      const B = { kind, name: word(), bn1: bn() };
      act();
      B.conv1 = conv();
      B.gconv = conv();
      B.gbn = bn();
      act();
      B.gmul = mat();
      B.bn2 = bn();
      act();
      B.conv2 = conv();
      m.blocks.push(B);
    } else throw Error('block ' + kind);
  }
  m.tip = bn();
  act();
  m.pol = { name: word(), p1: conv(), g1: conv(), g1bn: bn() };
  act();
  m.pol.toBias = mat();
  m.pol.p1bn = bn();
  act();
  m.pol.p2 = conv();
  m.pol.toPass = mat();
  m.val = { name: word(), v1: conv(), bn: bn() };
  act();
  m.val.m2 = mat();
  m.val.b2 = bias();
  act();
  m.val.m3 = mat();
  m.val.b3 = bias();
  m.val.ms = mat();
  m.val.bs = bias();
  m.val.own = conv();
  m.left = d.length - i;
  return m;
}

function flat(m) {
  const all = [];
  const put = (a, kind = 'f') => all.push({ a: Float32Array.from(a), kind });
  const conv = c => {
    const { k, inn, out, w } = c;
    if (out < 8) {
      put(w, 'c1');
      return;
    }
    const f = new Float32Array(w.length);
    let i = 0;
    for (let o = 0; o < out; o += 8)
      for (let q = 0; q < k * k; q++) for (let a = 0; a < inn; a++) for (let b = 0; b < 8; b++) f[i++] = w[(q * inn + a) * out + o + b];
    all.push({ a: f, kind: 'c', out, per: k * k * inn * 8 });
  };
  const bn = b => put([...b.mul, ...b.add]);
  conv(m.conv0);
  put(m.glob0.w);
  for (const b of m.blocks) {
    bn(b.bn1);
    conv(b.conv1);
    if (b.gconv) {
      conv(b.gconv);
      bn(b.gbn);
      put(b.gmul.w);
    }
    bn(b.bn2);
    conv(b.conv2);
  }
  bn(m.tip);
  conv(m.pol.p1);
  conv(m.pol.g1);
  bn(m.pol.g1bn);
  put(m.pol.toBias.w);
  bn(m.pol.p1bn);
  conv(m.pol.p2);
  put(m.pol.toPass.w);
  conv(m.val.v1);
  bn(m.val.bn);
  put(m.val.m2.w);
  put(m.val.b2.w);
  put(m.val.m3.w);
  put(m.val.b3.w);
  put(m.val.ms.w);
  put(m.val.bs.w);
  conv(m.val.own);
  return all;
}

const parts = [];
const int = n => {
  const b = Buffer.alloc(4);
  b.writeInt32LE(n);
  parts.push(b);
};

const floats = a => parts.push(Buffer.from(Float32Array.from(a).buffer));
for (const { a, kind, per } of flat(load(process.argv[2]))) {
  if (kind !== 'c') {
    int(a.length);
    floats(a);
    continue;
  }
  for (let i = 0; i < a.length; i += per) {
    const some = a.subarray(i, i + per);
    const scales = Array.from({ length: 8 }, (_, k) => some.reduce((m, v, j) => (j % 8 === k ? Math.max(m, Math.abs(v)) : m), 1e-9) / 127);
    int(-per);
    floats(scales);
    parts.push(Buffer.from(Int8Array.from(some, (v, j) => Math.round(v / scales[j % 8])).buffer));
  }
}

fs.writeFileSync(new URL('../src/net.bin', import.meta.url), Buffer.concat(parts));
