'use strict';
/* 読み込み・保存・書き出し */
const LIB = {
  psd: 'https://cdn.jsdelivr.net/npm/ag-psd@34.2.4/dist/bundle.js',
  mp4: 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.js',
  gif: 'https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js',
};
const loaded = {};
const script = u => loaded[u] || (loaded[u] = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { delete loaded[u]; ng(Error('部品を読み込めませんでした。通信を確認してもう一度お試しください。')); }; document.head.append(s); }));
const tick = () => new Promise(r => setTimeout(r));
const MAXDIM = Math.min(2400, GL ? GL.max : 2400);

async function fileCanvas(file) {
  let b; try { b = await createImageBitmap(file); } catch (e) { throw Error(`「${file.name}」を画像として読めませんでした。PNG・JPEG・WebP・PSDに対応しています。`); }
  const k = Math.min(1, MAXDIM / Math.max(b.width, b.height)), c = mkCanvas(b.width * k, b.height * k), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c;
}
const base = n => n.replace(/\.[^.]+$/, '');
function layerFrom(c, name) { const t = trim(c); if (!t) return null; const l = newLayer(t.c, name, t.x, t.y); l.edge = t.solid; return l; }
async function docFromImages(files) {
  const cs = []; for (const f of files) cs.push([await fileCanvas(f), base(f.name)]);
  const D = newDoc(Math.max(...cs.map(c => c[0].width)), Math.max(...cs.map(c => c[0].height))); D.name = cs[0][1];
  for (const [c, n] of cs) { const l = layerFrom(c, n); if (l) D.layers.push(l); }
  if (!D.layers.length) throw Error('すべて透明な画像でした。');
  if (D.layers.length === 1) { const l = D.layers[0]; applyPreset(l.m, '呼吸', layerBox(l), D.scene.T); l.m.amp = 6; } else autoRig(D);
  return D;
}
async function docFromPsd(file) {
  await script(LIB.psd);
  let psd; try { psd = agPsd.readPsd(await file.arrayBuffer(), { skipThumbnail: true, skipLinkedFilesData: true }); } catch (e) { throw Error('PSDを読めませんでした。8bitのRGBで、互換性を優先して保存し直すと読める場合があります。'); }
  const k = Math.min(1, MAXDIM / Math.max(psd.width, psd.height)), D = newDoc(Math.round(psd.width * k), Math.round(psd.height * k)); D.name = base(file.name);
  let odd = 0; const map = { normal: 'normal', 'pass through': 'normal', multiply: 'multiply', screen: 'screen', 'linear dodge': 'add' };
  const walk = (ls, path, vis, op) => {
    for (const s of ls || []) {
      const v = vis && !s.hidden, o = op * (s.opacity ?? 1), p = path ? path + '/' + s.name : s.name;
      if (s.children) { walk(s.children, p, v, o); continue; }
      if (!s.canvas || !s.canvas.width) continue;
      const c = mkCanvas(s.canvas.width * k, s.canvas.height * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      let src = s.canvas;
      if (s.mask && s.mask.canvas && !s.mask.disabled) { // レイヤーマスクを焼き込む
        const m = mkCanvas(src.width, src.height), g = m.getContext('2d'), dc = s.mask.defaultColor ?? 0; g.fillStyle = `rgb(${dc},${dc},${dc})`; g.fillRect(0, 0, m.width, m.height);
        const ml = s.mask.left || 0, mt = s.mask.top || 0; g.clearRect(ml - s.left, mt - s.top, s.mask.canvas.width, s.mask.canvas.height); g.drawImage(s.mask.canvas, ml - s.left, mt - s.top);
        const a = g.getImageData(0, 0, m.width, m.height).data, sx = src.getContext('2d'), im = sx.getImageData(0, 0, src.width, src.height);
        for (let i = 0; i < a.length; i += 4) im.data[i + 3] = im.data[i + 3] * a[i] / 255; sx.putImageData(im, 0, 0);
      }
      x.drawImage(src, 0, 0, c.width, c.height); const t = trim(c); if (!t) continue;
      const l = newLayer(t.c, s.name || 'レイヤー', (s.left || 0) * k + t.x, (s.top || 0) * k + t.y);
      l.path = p; l.vis = v; l.op = o; l.clip = !!s.clipping && D.layers.length > 0; l.blend = map[s.blendMode || 'normal'] || (odd++, 'normal');
      l.edge = t.solid && l.x <= 1 && l.y <= 1 && lw(l) >= D.w - 2 && lh(l) >= D.h - 2; D.layers.push(l);
    }
  };
  walk(psd.children, '', true, 1);
  if (!D.layers.length) {
    if (!psd.canvas) throw Error('PSDに絵の入ったレイヤーがありませんでした。');
    const c = mkCanvas(D.w, D.h); c.getContext('2d').drawImage(psd.canvas, 0, 0, D.w, D.h); D.layers.push(layerFrom(c, D.name));
  }
  const n = autoRig(D);
  D.note = `${D.layers.length}枚のレイヤーを読み込み、名前から${n}枚に動きを付けました。` + (odd ? `対応していない合成モードの${odd}枚は「通常」で表示しています。` : '');
  return D;
}

/* ---- 作業データ ---- */
const urls = new WeakMap();
function canvasUrl(c) { let u = urls.get(c); if (!u) { u = c.toDataURL('image/png'); urls.set(c, u); } return u; }
function maskUrl(r) {
  let u = urls.get(r.mask); if (u) return u;
  const c = mkCanvas(r.mw, r.mh), x = c.getContext('2d'), d = x.createImageData(r.mw, r.mh);
  r.mask.forEach((v, i) => { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; });
  x.putImageData(d, 0, 0); u = c.toDataURL('image/png'); urls.set(r.mask, u); return u;
}
const pack = D => ({ app: 'ugoku-e', v: 2, name: D.name, w: D.w, h: D.h, sel: D.sel, scene: D.scene, layers: D.layers.map(l => ({ ...l, c: canvasUrl(l.c), regions: l.regions.map(r => ({ ...r, mask: maskUrl(r) })) })) });
/* 外から来たデータなので、数値と種類を必ず確かめる */
function cleanMotion(s, main) {
  const d = newMotion(0, 0), o = main ? d : {}; s = s || {};
  for (const k of ['amp', 'cyc', 'dir', 'phase', 'root', 'px', 'py', 'pv', ...(main ? ['follow', 'phys'] : [])]) { const v = Number(s[k]); if (Number.isFinite(v) && s[k] !== null && s[k] !== undefined) o[k] = v; else if (!main && !/^p[xy]$/.test(k)) o[k] = d[k]; }
  o.type = PRESETS.some(p => p[2] === s.type) ? s.type : 'none'; o.preset = String(s.preset || '動きなし'); o.ease = s.ease in EASES ? s.ease : 'smooth';
  if (main) o.extra = (Array.isArray(s.extra) ? s.extra : []).slice(0, 2).map(e => cleanMotion(e)); return o;
}
async function unpack(j) {
  if (!j || j.app !== 'ugoku-e' || !Array.isArray(j.layers)) throw Error('このツールの作業データではないようです。');
  const img = async u => { if (!/^data:image\/png;base64,/.test(u)) throw Error('作業データが壊れています。'); const i = new Image(); i.src = u; await i.decode(); const c = mkCanvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return c; };
  const D = { name: String(j.name || '無題'), w: +j.w, h: +j.h, sel: j.sel, scene: { ...SCENE }, layers: [] }, N = (v, d) => Number.isFinite(Number(v)) && v !== null ? Number(v) : d;
  if (!(D.w > 0 && D.h > 0 && D.w < 9000 && D.h < 9000)) throw Error('作業データが壊れています。');
  for (const k in SCENE) if (j.scene && k in j.scene) D.scene[k] = typeof SCENE[k] === 'number' ? N(j.scene[k], SCENE[k]) : typeof SCENE[k] === 'boolean' ? !!j.scene[k] : String(j.scene[k]);
  D.scene.T = clamp(D.scene.T, .5, 60);
  for (const s of j.layers) {
    const l = { ...s, id: String(s.id), name: String(s.name), parent: String(s.parent || ''), x: N(s.x, 0), y: N(s.y, 0), k: Math.max(.01, N(s.k, 1)), op: clamp(N(s.op, 1), 0, 1), c: await img(s.c), m: cleanMotion(s.m, 1), regions: [] };
    for (const q of s.regions || []) { const c = await img(q.mask), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; l.regions.push({ ...q, id: String(q.id), name: String(q.name), feather: clamp(N(q.feather, 25), 0, 100), color: COLORS.includes(q.color) ? q.color : COLORS[0], mw: c.width, mh: c.height, m: cleanMotion(q.m, 1), mask: Uint8Array.from({ length: c.width * c.height }, (_, i) => d[i * 4]) }); }
    D.layers.push(l);
  }
  if (!(j.v >= 2)) { // 以前のデータは回転の大きさが長さだったので、角度に直す
    const S = Math.max(D.w, D.h), fix = (m, b) => { for (const q of parts(m)) if (DEG.has(q.type)) q.amp = clamp(Math.round(q.amp / 1000 * S / reach(m, b) * 1800 / Math.PI * (q.type === 'boat' ? .8 : 1)) / 10, 0, 90); };
    for (const l of D.layers) { fix(l.m, layerBox(l)); for (const r of l.regions) fix(r.m, regionBox(l, r)); }
  }
  return D;
}
const idb = f => new Promise((ok, ng) => { const q = indexedDB.open('ugoku-e', 1); q.onupgradeneeded = () => q.result.createObjectStore('d'); q.onerror = () => ng(q.error); q.onsuccess = () => { const t = q.result.transaction('d', 'readwrite'), r = f(t.objectStore('d')); t.oncomplete = () => { ok(r.result); q.result.close(); }; t.onerror = () => ng(t.error); }; });

/* ---- 書き出し ---- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = (...bs) => { let c = -1; for (const b of bs) for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const be = (...v) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((n, i) => d.setUint32(i * 4, n)); return b; };
const toPng = async c => { // toBlobは空き時間待ちで1枚1秒近くかかることがあるため、直接変換する
  const u = c.toDataURL('image/png'); if (u.length < 30) throw Error('画像を作れませんでした。サイズを小さくしてお試しください。');
  const s = atob(u.slice(22)), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b;
};
const chunk = (type, ...data) => { const t = new TextEncoder().encode(type), n = data.reduce((a, b) => a + b.length, 0); return [be(n), t, ...data, be(crc32(t, ...data))]; };
function pngChunks(b) { const d = new DataView(b.buffer, b.byteOffset), out = []; for (let i = 8; i < b.length;) { const n = d.getUint32(i), t = String.fromCharCode(...b.subarray(i + 4, i + 8)); out.push([t, b.subarray(i + 8, i + 8 + n)]); i += 12 + n; } return out; }
function apng(frames, W, H, fps) {
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])]; let seq = 0;
  frames.forEach((f, i) => {
    const cs = pngChunks(f); if (!i) parts.push(...chunk('IHDR', cs[0][1]), ...chunk('acTL', be(frames.length, 0)));
    parts.push(...chunk('fcTL', be(seq++, W, H, 0, 0), new Uint8Array([0, 1, fps >> 8, fps & 255, 0, 0])));
    for (const [t, d] of cs) if (t === 'IDAT') parts.push(...(i ? chunk('fdAT', be(seq++), d) : chunk('IDAT', d)));
  });
  parts.push(...chunk('IEND')); return new Blob(parts, { type: 'image/png' });
}
function zip(files) {
  const le = (n, v) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = v >>> (8 * i); return b; }, parts = [], cen = []; let off = 0, clen = 0;
  for (const [name, d] of files) {
    const n = new TextEncoder().encode(name), h = [le(2, 20), le(2, 0x800), le(2, 0), le(2, 0), le(2, 33), le(4, crc32(d)), le(4, d.length), le(4, d.length), le(2, n.length), le(2, 0)];
    parts.push(be(0x504b0304), ...h, n, d); cen.push(be(0x504b0102), le(2, 20), ...h, le(2, 0), le(2, 0), le(2, 0), le(4, 0), le(4, off), n); off += 30 + n.length + d.length; clen += 46 + n.length;
  }
  return new Blob([...parts, ...cen, be(0x504b0506), le(4, 0), le(2, files.length), le(2, files.length), le(4, clen), le(4, off), le(2, 0)], { type: 'application/zip' });
}
function exportSize(D, side) { const f = frameOf(D), k = side ? side / Math.max(f.w, f.h) : 1; return [Math.max(2, Math.round(f.w * k / 2) * 2), Math.max(2, Math.round(f.h * k / 2) * 2)]; }
/* o: {fmt, side, fps, rep}  prog(0..1)  stop() が true なら中止 */
async function exportDoc(D, o, prog, stop) {
  const [W, H] = exportSize(D, o.side), T = D.scene.T, N = Math.max(1, Math.round(T * o.fps)), video = o.fmt === 'mp4';
  const bg = D.scene.bgOn ? D.scene.bg : video ? '#ffffff' : null;
  const cv = mkCanvas(W, H), x = cv.getContext('2d', { willReadFrequently: !video }), sim = newSim(), sub = Math.max(1, Math.ceil(60 / o.fps)), dt = T / N / sub;
  const step = t => { [sim.fx, sim.fy] = lookAt(t, D.scene); stepSim(D, sim, t, dt); };
  const warm = N * sub * Math.max(1, Math.ceil(5 / T)); for (let i = -warm; i < 0; i++) step(i * dt); // 助走させ、つなぎ目をなくす
  const frame = i => { const t = i * T / N; [sim.fx, sim.fy] = lookAt(t, D.scene); x.clearRect(0, 0, W, H); drawFrame(x, 0, 0, W, H, D, t, sim, bg); for (let k = 0; k < sub; k++) step(t + k * dt); };
  const check = async (i, n) => { prog(i / n); await tick(); if (stop()) throw Error('中止しました'); };
  if (video) {
    if (!window.VideoEncoder) throw Error('このブラウザはMP4の作成に対応していません。GIFかAPNGをお使いください。');
    await script(LIB.mp4);
    const br = clamp(Math.round(W * H * o.fps * .16), 1.5e6, 24e6); let cfg, kind;
    for (const [c, k] of [['avc1.640028', 'avc'], ['avc1.640033', 'avc'], ['avc1.4d0033', 'avc'], ['avc1.420033', 'avc'], ['avc1.42001f', 'avc'], ['vp09.00.51.08', 'vp9']]) {
      const q = { codec: c, width: W, height: H, bitrate: br, framerate: o.fps }; try { if ((await VideoEncoder.isConfigSupported(q)).supported) { cfg = q; kind = k; break; } } catch (e) { }
    }
    if (!cfg) throw Error('この大きさの動画は作れませんでした。サイズを小さくしてお試しください。');
    const mux = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: kind, width: W, height: H, frameRate: o.fps }, fastStart: 'in-memory' }); let err;
    const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => err = e }); enc.configure(cfg);
    try {
      const all = N * o.rep;
      for (let i = 0; i < all; i++) {
        frame(i); const f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / o.fps), duration: Math.round(1e6 / o.fps) }); enc.encode(f, { keyFrame: i % (o.fps * 2) === 0 }); f.close();
        while (enc.encodeQueueSize > 6 && !err) await tick(); if (err) throw Error('動画の変換に失敗しました。サイズを小さくしてお試しください。'); await check(i + 1, all);
      }
      await enc.flush();
    } finally { if (enc.state !== 'closed') enc.close(); }
    mux.finalize(); return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), ext: 'mp4', W, H, note: kind === 'vp9' ? 'このブラウザではH.264が使えないため、VP9のMP4です。' : '' };
  }
  if (o.fmt === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import(LIB.gif), g = GIFEncoder(), px = new Uint8Array(W * H), smp = []; let clear = false;
    const all = []; const keep = N * W * H * 4 < 5e8;
    for (let i = 0; i < N; i++) { frame(i); const d = x.getImageData(0, 0, W, H).data; if (!bg) for (let k = 3; k < d.length; k += 4) if (d[k] < 128) clear = true, d[k] = d[k - 1] = d[k - 2] = d[k - 3] = 0; else d[k] = 255; if (i % Math.ceil(N / 5) === 0) for (let k = 0, st = Math.max(1, Math.round(W * H / 60000)) * 4; k < d.length; k += st) smp.push(d[k], d[k + 1], d[k + 2], d[k + 3]); if (!keep) throw Error('GIFには大きすぎます。サイズかコマ数を下げてください。'); all.push(d); await check(i + 1, N * 2); }
    const fm = clear ? 'rgba4444' : 'rgb565', pal = quantize(Uint8Array.from(smp), 256, { format: fm, oneBitAlpha: clear }), ti = !clear ? -1 : pal.findIndex(c => c[3] === 0), acc = i => Math.round(i * 100 / o.fps);
    for (let i = 0; i < N; i++) { g.writeFrame(applyPalette(all[i], pal, fm), W, H, { palette: i ? undefined : pal, delay: (acc(i + 1) - acc(i)) * 10, transparent: ti >= 0, transparentIndex: Math.max(0, ti), dispose: ti >= 0 ? 2 : -1 }); all[i] = null; await check(N + i + 1, N * 2); }
    g.finish(); return { blob: new Blob([g.bytes()], { type: 'image/gif' }), ext: 'gif', W, H };
  }
  if (o.fmt === 'sheet') {
    const cols = Math.ceil(Math.sqrt(N * H / W)), rows = Math.ceil(N / cols); if (cols * W > 8192 || rows * H > 8192) throw Error(`${cols * W}×${rows * H}になり大きすぎます。サイズかコマ数を下げてください。`);
    const s = mkCanvas(cols * W, rows * H), g = s.getContext('2d'); for (let i = 0; i < N; i++) { frame(i); g.drawImage(cv, i % cols * W, (i / cols | 0) * H); await check(i + 1, N); }
    return { blob: new Blob([await toPng(s)], { type: 'image/png' }), ext: 'png', W: s.width, H: s.height, note: `横${cols}×縦${rows}、全${N}コマ、1コマ${W}×${H}` };
  }
  const fs = []; for (let i = 0; i < N; i++) { frame(i); fs.push(await toPng(cv)); await check(i + 1, N); }
  if (o.fmt === 'zip') return { blob: zip(fs.map((f, i) => [`frame_${String(i).padStart(4, '0')}.png`, f])), ext: 'zip', W, H, note: `PNG ${N}枚` };
  return { blob: apng(fs, W, H, o.fps), ext: 'png', W, H };
}
