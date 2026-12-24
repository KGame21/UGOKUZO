'use strict';
{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let clipNew = false, aim = null, smart = false, allow = null, byPointer = false;
let D, sim = newSim(), tool = 'play', playing = !matchMedia('(prefers-reduced-motion:reduce)').matches, clock = 0, tab = 'parts';
let brush = 60, sub = false, tol = 28, viewE = { z: 1, x: 0, y: 0 }, viewP = { z: 1, x: 0, y: 0 }, cursor = null, lasso = null, slot = 0, cat = '', pointerLook = null, busy = false;
let pref = { keys: {}, sec: {}, side: true, pip: { on: true, w: null, x: null, y: null } };
try { const o = JSON.parse(localStorage.getItem('ugoku-e-pref') || '{}'); pref = { ...pref, ...o, pip: { ...pref.pip, ...o.pip } }; } catch (e) { }
const keep = () => { try { localStorage.setItem('ugoku-e-pref', JSON.stringify(pref)); } catch (e) { } };
const ICON = { open: 'M3 7V5h6l2 2h10v12H3zM12 10v6M9 13h6', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3', help: 'M12 3a9 9 0 100 18 9 9 0 000-18M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.1', save: 'M12 4v11M7 11l5 5 5-5M4 20h16', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', center: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 10v4M10 12h4', pip: 'M3 5h18v14H3zM12 12h7v5h-7z', side: 'M3 5h18v14H3zM15 5v14' };
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
const out = { fmt: 'mp4', side: 1080, fps: 30, rep: 2 };

/* ---- 選択・履歴 ---- */
const layerOf = id => D.layers.find(l => l.id === id || l.regions.some(r => r.id === id));
function cur() { const l = layerOf(D.sel); if (!l) return {}; const r = l.regions.find(q => q.id === D.sel); return { l, r, t: r || l, m: (r || l).m, box: () => r ? regionBox(l, r) : layerBox(l) }; }
const snap = () => ({ ...D, scene: { ...D.scene }, layers: D.layers.map(l => ({ ...l, m: copyMotion(l.m), regions: l.regions.map(r => ({ ...r, m: copyMotion(r.m) })) })) });
const solo = () => sim.solo;
let past = [], future = [], lastKey = '', lastAt = 0, saveT;
function mark(key = '') { const n = Date.now(); if (key && key === lastKey && n - lastAt < 900) { lastAt = n; return; } lastKey = key; lastAt = n; past.push(snap()); if (past.length > 50) past.shift(); future = []; hist(); dirty(); }
const hist = () => { $('undo').disabled = !past.length; $('redo').disabled = !future.length; };
function travel(a, b) { if (!a.length || busy) return; b.push(snap()); D = a.pop(); lastKey = ''; slot = 0; cat = ''; act = null; const so = sim.solo; sim.s.clear(); sim.solo = so && layerOf(so) ? so : null; hist(); ui(); dirty(); }
function dirty() { clearTimeout(saveT); saveT = setTimeout(() => idb(s => s.put(pack(D), 'doc')).catch(() => { }), 1500); }
function setDoc(n, first) { if (!first) mark(); const note = n.note; delete n.note; D = n; if (!layerOf(D.sel)) D.sel = D.layers[D.layers.length - 1].id; sim = newSim(); viewE = { z: 1, x: 0, y: 0 }; viewP = { z: 1, x: 0, y: 0 }; slot = 0; cat = ''; lastKey = ''; $('res').textContent = ''; ui(); if (!first) dirty(); if (note) toast(note, 7000); }
let toastT; function toast(s, ms = 4200) { const e = $('toast'); e.textContent = s; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, ms); }

/* ---- ファイル ---- */
async function open(files) {
  files = [...files]; if (!files.length || busy) return; toast('読み込んでいます', 60000);
  try {
    const psd = files.find(f => /\.psd$/i.test(f.name)), js = files.find(f => /\.json$/i.test(f.name));
    let n; if (psd) n = await docFromPsd(psd); else if (js) { let j; try { j = JSON.parse(await js.text()); } catch (e) { throw Error('作業データとして読めませんでした。'); } n = await unpack(j); }
    else { n = await docFromImages(files.sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }))); n.note = n.layers.length > 1 ? `${n.layers.length}枚を重ねました。上下の順は一覧で変えられます。` : '呼吸の動きを付けました。「塗る」で髪や服をなぞると、そこだけ揺れます。'; }
    $('toast').hidden = true; setDoc(n);
  } catch (e) { toast(e.message, 8000); }
}
$('open').onclick = () => $('file').click(); $('addL').onclick = () => $('addf').click();
$('file').onchange = e => { open(e.target.files); e.target.value = ''; };
$('addf').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return;
  try {
    const ls = []; for (const f of fs) { const c = await fileCanvas(f), k = Math.min(1, D.w / c.width, D.h / c.height), W = c.width, H = c.height, l = layerFrom(c, base(f.name)); if (!l) continue; const ox = l.x, oy = l.y; l.k = k; l.x = ox * k + (D.w - W * k) / 2; l.y = oy * k + (D.h - H * k) / 2; l.edge = false; l.m = newMotion(l.x + lw(l) / 2, l.y + lh(l) / 2); ls.push(l); }
    if (!ls.length) throw Error('すべて透明な画像でした。'); mark(); for (const l of ls) { D.layers.push(l); D.sel = l.id; } slot = 0; cat = ''; if (live()) setTool('move'); else ui(); toast('重ねました。ドラッグで位置を変えられます。');
  } catch (x) { toast(x.message, 8000); }
};
let depth = 0;
addEventListener('dragenter', e => { e.preventDefault(); depth++; $('drop').hidden = false; }); addEventListener('dragover', e => e.preventDefault());
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('drop').hidden = true; } });
addEventListener('drop', e => { e.preventDefault(); depth = 0; $('drop').hidden = true; open(e.dataTransfer.files); });
addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length && !clipNew) open(f); }); addEventListener('blur', () => clipNew = false); // 動きをコピーした直後は、残っている画像を開かない
$('smp1').onclick = () => { $('smp').open = false; setDoc(sampleLayers()); }; $('smp2').onclick = () => { $('smp').open = false; setDoc(sampleSingle()); };
addEventListener('pointerdown', e => { if (!e.target.closest('#smp')) $('smp').open = false; });
$('dname').oninput = e => { mark('dname'); D.name = e.target.value; }; $('go').onclick = () => { showSide(true); tab = 'out'; ui(); };
$('undo').onclick = () => travel(past, future); $('redo').onclick = () => travel(future, past);
let dl = null; if (window.claude?.use) window.claude.use('downloads').then(d => dl = d).catch(() => { });
const fname = (x, e) => (x || 'ugoku-e').replace(/[\\/:*?"<>|]/g, '_') + '.' + e;
async function saveFile(name, blob) {
  if (dl) { try { await dl.save({ filename: name, data: blob }); toast('保存しました'); } catch (e) { if (e.code !== 'declined') toast(e.code === 'rate_limited' ? '少し待ってから、もう一度押してください。' : 'ここでは保存できませんでした。パソコンのブラウザで開いてお試しください。', 8000); } return; }
  if (window.claude?.use) { toast('この表示では保存できません。画面を読み込み直してお試しください。', 7000); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$('save').onclick = () => saveFile(fname(D.name, 'json'), new Blob([JSON.stringify(pack(D))], { type: 'application/json' }));

/* ---- 道具 ---- */
const TOOLS = [['play', '見る', 'M7 4l13 8-13 8z', '動きを見る・つまんで揺らす'], ['move', '選ぶ', 'M5 3l14 8-6 2-2 6z', '部品を選ぶ・動かす'], ['brush', '塗る', 'M14 4l6 6-9 9H5v-6zM12 6l6 6', 'ブラシで範囲を塗る'], ['lasso', '囲む', 'M12 4c5 0 9 2 9 6s-4 6-9 6-9-2-9-6 4-6 9-6zM8 16c-1 2 1 4-2 5', '囲んだ中を塗る'], ['fill', '似た色', 'M4 12l8-8 8 8-8 8zM4 12h16M21 17v3', '似た色をまとめて塗る'], ['pivot', '支点', 'M12 3v18M3 12h18M12 8a4 4 0 100 8 4 4 0 000-8', '動きの付け根を決める'], ['hand', '移動', 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', '表示の位置をずらす']];
const PAINT = ['brush', 'lasso', 'fill']; let shown = 'play'; // shown: 手のひらに替える前の画面
const live = () => (tool === 'hand' ? shown : tool) === 'play';
$('tools').onclick = e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.k); };
function setTool(k) {
  if (k !== 'hand') shown = k; tool = k; sim.grab = null; lasso = null; act = null;
  aim = null; if (PAINT.includes(k) && !cur().r) { const l = cur().l; if (l && l.regions.length) { D.sel = l.regions[0].id; slot = 0; cat = ''; } } if (byPointer && document.activeElement) document.activeElement.blur();
  $('stage').style.cursor = k === 'play' || k === 'hand' ? 'grab' : k === 'move' ? 'default' : 'crosshair'; ui();
}
function opts() {
  const paint = PAINT.includes(tool), tip = { play: 'マウスを動かすと目で追い、つまんで放すと揺れます', move: '押して選び、ドラッグで位置を変えます', pivot: '動きの付け根になる点を押します', hand: 'ドラッグで表示をずらします' }[tool];
  $('opt').innerHTML = !paint ? `<span class="float tip">${tip}</span>` : `<span class="float seg"><button data-s="0" aria-pressed="${!sub}">足す</button><button data-s="1" aria-pressed="${sub}">消す</button></span>` + (tool === 'brush' ? `<label class="float">太さ<input type="range" id="bsize" min="4" max="300" value="${brush}"></label><label class="float"><input type="checkbox" id="smart" style="width:18px;height:18px"${smart ? ' checked' : ''}>境目で止める</label>` : tool === 'fill' ? `<label class="float">色の幅<input type="range" id="btol" min="2" max="100" value="${tol}"></label>` : '') + (cur().r ? '' : '<span class="float tip">塗ると新しい範囲ができます</span>');
}
$('opt').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { sub = b.dataset.s === '1'; opts(); } };
$('opt').oninput = e => { if (e.target.id === 'smart') { smart = e.target.checked; e.target.blur(); } else if (e.target.id === 'bsize') brush = +e.target.value; else tol = +e.target.value; };
function toggle() { playing = !playing; bar(); } $('play').onclick = toggle;
$('time').oninput = e => { playing = false; clock = e.target.value / 1000 * D.scene.T; sim.s.clear(); bar(); }; $('time').onchange = e => e.target.blur();
function showSide(v) { pref.side = v; $('side').parentNode.classList.toggle('wide', !v); $('fold').setAttribute('aria-expanded', v); keep(); } $('fold').onclick = () => showSide(!pref.side);

/* ---- 小窓 ---- */
function pipBox() {
  const f = frameOf(D), p = pref.pip, cap = innerWidth > 660 ? .62 : .4, maxW = Math.max(90, Math.min(VW * cap, (VH - 70) * cap * 1.15 * f.w / f.h)), w = Math.round(clamp((p.w || clamp(VW * .25, 96, 210)) * (f.w > f.h ? 1.3 : 1), 90, maxW)), h = Math.round(w * f.h / f.w);
  const x = p.x === null ? VW - w - 14 : p.x * VW, y = p.y === null ? VH - h - 32 - 70 : p.y * VH; return { w, h, x: clamp(x, 4, Math.max(4, VW - w - 6)), y: clamp(y, 4, Math.max(4, VH - h - 38 - 64)) };
}
function pipLay() { const on = pref.pip.on && !live(); $('pip').hidden = !on; if (!on) return; const b = pipBox(), c = $('pipc'), W = Math.round(b.w * dpr), H = Math.round(b.h * dpr); Object.assign($('pip').style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 2 + 'px' }); c.style.width = b.w + 'px'; c.style.height = b.h + 'px'; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }
const pipSize = k => { const b = pipBox(), f = frameOf(D); pref.pip.w = clamp(b.w / (f.w > f.h ? 1.3 : 1) * k, 90, 1200); pipLay(); pref.pip.w = pipBox().w / (f.w > f.h ? 1.3 : 1); keep(); };
$('pipm').onclick = () => pipSize(1 / 1.3); $('pipp').onclick = () => pipSize(1.3); $('pipx').onclick = () => { pref.pip.on = false; keep(); bar(); };
$('piph').ondblclick = e => { if (e.target.tagName !== 'BUTTON') { pref.pip = { on: true, w: null, x: null, y: null }; keep(); pipLay(); } }; $('piph').title = 'ドラッグで移動、ダブルクリックで元の大きさと位置に戻す';
const pipOn = () => { pref.pip.on = !pref.pip.on; keep(); bar(); if (pref.pip.on && live()) toast('プレビューの小窓は、塗るときや選ぶときに出ます'); }; $('pipb').onclick = pipOn;
$('pip').addEventListener('wheel', e => { e.preventDefault(); pipSize(Math.exp(-e.deltaY * .0015)); }, { passive: false });
for (const [id, size] of [['piph', 0], ['pipc', 0], ['pipg', 1]]) $(id).addEventListener('pointerdown', e => {
  if (e.target.tagName === 'BUTTON') return; e.preventDefault(); const el = $(id), b = pipBox(), x0 = e.clientX, y0 = e.clientY, f = frameOf(D); el.setPointerCapture(e.pointerId); pref.pip.x = b.x / VW; pref.pip.y = b.y / VH;
  el.onpointermove = q => { if (size) pref.pip.w = clamp((b.w + q.clientX - x0) / (f.w > f.h ? 1.3 : 1), 90, 1200); else { pref.pip.x = clamp(b.x + q.clientX - x0, 4, VW - b.w - 6) / VW; pref.pip.y = clamp(b.y + q.clientY - y0, 4, VH - b.h - 102) / VH; } pipLay(); };
  el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; keep(); };
});

/* ---- 座標 ---- */
const st = $('stage'), sx = st.getContext('2d'); let dpr = 1, VW = 1, VH = 1;
// 大きさが変わっても、見ていた場所を保つ
const ro = new ResizeObserver(() => { const old = D && VW > 1 ? [0, 1].map(k => { const d = k ? frameOf(D) : D, f = fit(d.w, d.h), v = k ? viewP : viewE; return v.z === 1 && !v.x && !v.y ? null : { v, s: f.s * v.z, X: (VW / 2 - f.x - v.x) / (f.s * v.z), Y: (VH / 2 - f.y - v.y) / (f.s * v.z) }; }) : [];
  dpr = Math.min(2, devicePixelRatio || 1); VW = st.clientWidth; VH = st.clientHeight; st.width = Math.max(1, VW * dpr); st.height = Math.max(1, VH * dpr); if (D) { old.forEach((o, k) => { if (!o) return; const d = k ? frameOf(D) : D, f = fit(d.w, d.h), s = f.s * o.v.z; setView({ z: o.v.z, x: VW / 2 - f.x - o.X * s, y: VH / 2 - f.y - o.Y * s }, k); }); pipLay(); draw(); } }); ro.observe(st);
const area = () => innerWidth > 660 ? { x: 88, y: 62, w: VW - 104, h: VH - 132 } : { x: 10, y: 104, w: VW - 20, h: Math.max(60, VH - 168) };
function fit(w, h) { const a = area(), s = Math.max(.02, Math.min(a.w / w, a.h / h)); return { s, x: a.x + (a.w - w * s) / 2, y: a.y + (a.h - h * s) / 2 }; }
const vw = () => live() ? viewP : viewE, dims = () => live() ? frameOf(D) : D;
function setView(v, k = live()) { // 絵が画面の外へ消えないところで止める
  const d = k ? frameOf(D) : D, f = fit(d.w, d.h), z = clamp(v.z, .2, 16), w = d.w * f.s * z, h = d.h * f.s * z, m = Math.min(180, w * .5, h * .5);
  v = { z, x: clamp(v.x, m - w - f.x, VW - m - f.x), y: clamp(v.y, m - h - f.y, VH - m - f.y) }; if (k) viewP = v; else viewE = v; bar();
}
function zoomAt(k, p) { const d = dims(), f = fit(d.w, d.h), v = vw(), z = clamp(v.z * k, .2, 16), q = z / v.z; p = p || { x: f.x + d.w * f.s / 2 , y: f.y + d.h * f.s / 2 }; setView({ z, x: p.x - f.x - (p.x - f.x - v.x) * q, y: p.y - f.y - (p.y - f.y - v.y) * q }); }
const center = () => setView({ z: 1, x: 0, y: 0 });
$('zi').onclick = () => zoomAt(1.25); $('zo').onclick = () => zoomAt(1 / 1.25); $('zv').onclick = $('zc').onclick = center;
function place() { const d = dims(), f = fit(d.w, d.h), v = vw(); return { s: f.s * v.z, tx: f.x + v.x, ty: f.y + v.y }; }
const editView = place;
function toDoc(p) { const v = place(), x = (p.x - v.tx) / v.s, y = (p.y - v.ty) / v.s; if (!live()) return { x, y }; const f = frameOf(D); return { x: x - f.w / 2 + D.w / 2, y: y - f.h / 2 + D.h / 2 }; }
const alphaCtx = new WeakMap();
function alphaAt(l, p) {
  const x = Math.floor((p.x - l.x) / l.k), y = Math.floor((p.y - l.y) / l.k); if (x < 0 || y < 0 || x >= l.c.width || y >= l.c.height) return 0;
  let a = alphaCtx.get(l.c); if (!a) { const d = pixels(l.c); a = new Uint8Array(l.c.width * l.c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; alphaCtx.set(l.c, a); } return a[y * l.c.width + x];
}
function pixels(c) { const t = mkCanvas(c.width, c.height), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }
function maskAt(l, r, p) { const x = Math.floor((p.x - l.x) / lw(l) * r.mw), y = Math.floor((p.y - l.y) / lh(l) * r.mh); return x < 0 || y < 0 || x >= r.mw || y >= r.mh ? 0 : r.mask[y * r.mw + x]; }
function pick(p, grab) {
  for (let i = D.layers.length - 1; i >= 0; i--) {
    const l = D.layers[i]; if (!l.vis || alphaAt(l, p) < 40) continue;
    const rs = l.regions.filter(r => r.m.type !== 'pin' && maskAt(l, r, p) > 128); if (rs.length) return rs.sort((a, b) => area2(l, a) - area2(l, b))[0];
    if (grab && l.edge) return null; return l;
  }
  return null;
}
const area2 = (l, r) => { const b = regionBox(l, r); return (b.x1 - b.x0) * (b.y1 - b.y0); };

/* ---- 塗り ---- */
function addRegion() { const { l } = cur(); if (!l) return; mark(); slot = 0; cat = ''; const r = newRegion(l, '範囲 ' + (l.regions.length + 1), l.regions.length); applyPreset(r.m, 'なびく（髪）', layerBox(l), D.scene.T); l.regions.push(r); D.sel = r.id; }
$('addR').onclick = () => { addRegion(); setTool('brush'); toast('動かしたいところを塗ってください'); };
function stamp(a, b) {
  const { l, r } = cur(), k = r.mw / lw(l), ax = (a.x - l.x) * k, ay = (a.y - l.y) * k, bx = (b.x - l.x) * k, by = (b.y - l.y) * k, R = Math.max(.7, brush / 2 * k), v = sub ? 0 : 255;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R)), x1 = Math.min(r.mw - 1, Math.ceil(Math.max(ax, bx) + R)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - R)), y1 = Math.min(r.mh - 1, Math.ceil(Math.max(ay, by) + R)), dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy || 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = clamp(((x + .5 - ax) * dx + (y + .5 - ay) * dy) / q, 0, 1), ex = x + .5 - ax - dx * t, ey = y + .5 - ay - dy * t; if (ex * ex + ey * ey <= R * R && (!allow || allow[y * r.mw + x])) r.mask[y * r.mw + x] = v; }
  r.mask = r.mask.slice(0); // 配列を差し替えてキャッシュを更新
}
function painted() { const { l, r, m } = cur(); if (r && maskBox(r.mask, r.mw, r.mh)) for (const q of parts(m)) if (q.pv) { const p = PRESETS.find(k => k[1] === q.preset); anchor(q, regionBox(l, r), p ? p[7] : 'c'); } list(); props(); dirty(); }
function fillPoly(pts) {
  const { l, r } = cur(), c = mkCanvas(r.mw, r.mh), x = c.getContext('2d'), k = r.mw / lw(l); x.beginPath(); pts.forEach(p => x.lineTo((p.x - l.x) * k, (p.y - l.y) * k)); x.fill();
  const d = x.getImageData(0, 0, r.mw, r.mh).data; r.mask = r.mask.map((v, i) => d[i * 4 + 3] > 127 ? (sub ? 0 : 255) : v);
}
function similar(p) { // 押した場所とつながる似た色の範囲
  const { l, r } = cur(), w = r.mw, h = r.mh, c = mkCanvas(w, h), g = c.getContext('2d'); g.drawImage(l.c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  const sX = Math.floor((p.x - l.x) / lw(l) * w), sY = Math.floor((p.y - l.y) / lh(l) * h); if (sX < 0 || sY < 0 || sX >= w || sY >= h) return null;
  const o = (sY * w + sX) * 4, seen = new Uint8Array(w * h), q = [sY * w + sX], T = tol * 1.6; seen[q[0]] = 1;
  const ok = i => { i *= 4; return Math.abs(d[i + 3] - d[o + 3]) < 90 && Math.hypot(d[i] - d[o], d[i + 1] - d[o + 1], d[i + 2] - d[o + 2]) <= T; };
  while (q.length) { const i = q.pop(), x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && ok(j)) { seen[j] = 1; q.push(j); } }
  const near = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (seen[y * w + x]) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; }
  return near;
}

function flood(p) { const { r } = cur(), a = similar(p); if (a) r.mask = r.mask.map((v, i) => a[i] ? (sub ? 0 : 255) : v); }

/* ---- ポインタ ---- */
const ptr = new Map(); let act = null, pinch = null;
const at = e => { const b = st.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
st.addEventListener('pointerdown', e => {
  if (busy) return; st.setPointerCapture(e.pointerId); const p = at(e); ptr.set(e.pointerId, p); cursor = p;
  if (ptr.size === 2) { if (act && act.undo) { travel(past, future); future.pop(); hist(); } const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, v: { ...vw() } }; act = lasso = sim.grab = null; return; }
  const q = toDoc(p); if (e.button === 1 || space || tool === 'hand') { act = { k: 'pan', p, v: { ...vw() } }; st.style.cursor = 'grabbing'; return; } if (e.button) return;
  if (aim) { const { m } = cur(); mark(); act = { k: 'aim', q, m: parts(m)[slot] || m }; aim = { a: q, b: q }; return; }
  if (tool === 'play') { const t = pick(q, true); if (t) { sim.grab = { id: t.id, x: 0, y: 0 }; act = { k: 'grab', q }; } else act = { k: 'pan', p, v: { ...vw() } }; st.style.cursor = 'grabbing'; return; }
  let { l, r, m } = cur();
  if (tool === 'move') { const t = pick(q); if (t) { if (D.sel !== t.id) { D.sel = t.id; slot = 0; cat = ''; } ui(); const L = layerOf(t.id); act = t !== L ? null : locked(L) ? { k: 'pan', p, v: { ...vw() } } : { k: 'move', q, l: L, moved: 0 }; } else act = { k: 'pan', p, v: { ...vw() } }; return; }
  if (tool === 'pivot') { if (!m) return; mark(); const o = parts(m)[slot] || m; o.px = q.x; o.py = q.y; o.pv = 0; act = { k: 'pivot', o, undo: 1 }; return; }
  if (!r) { if (sub) return; addRegion(); ({ l, r, m } = cur()); } else mark();
  if (tool === 'brush') { r.mask = r.mask.slice(0); allow = smart ? similar(q) : null; stamp(q, q); act = { k: 'brush', q, undo: 1 }; } else if (tool === 'lasso') { lasso = [q]; act = { k: 'lasso', undo: 1 }; } else { flood(q); act = { k: 'fill', undo: 1 }; }
});
st.addEventListener('pointermove', e => {
  const p = at(e); cursor = p; if (ptr.has(e.pointerId)) ptr.set(e.pointerId, p);
  if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], d = dims(), f = fit(d.w, d.h), z = clamp(pinch.v.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .2, 16), c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, k = z / pinch.v.z; setView({ z, x: c.x - f.x - (pinch.c.x - f.x - pinch.v.x) * k, y: c.y - f.y - (pinch.c.y - f.y - pinch.v.y) * k }); return; }
  const q = toDoc(p);
  if (tool === 'play') { const a = area(); pointerLook = [clamp((p.x - a.x - a.w / 2) / (a.w / 2), -1, 1), clamp((p.y - a.y - a.h / 2) / (a.h / 2), -1, 1)]; }
  if (!act) return;
  if (act.k === 'pan') setView({ ...act.v, x: act.v.x + p.x - act.p.x, y: act.v.y + p.y - act.p.y });
  else if (act.k === 'grab') { const lim = Math.max(D.w, D.h) * .2, dx = q.x - act.q.x, dy = q.y - act.q.y, n = Math.hypot(dx, dy) || 1, k = lim * Math.tanh(n / lim) / n; sim.grab.x = dx * k; sim.grab.y = dy * k; }
  else if (act.k === 'move') { const dx = q.x - act.q.x, dy = q.y - act.q.y, v = editView(); if (!act.moved && Math.hypot(dx, dy) * v.s < 5) return; if (!act.moved) { mark(); act.moved = 1; } shift(act.l, dx, dy); act.q = q; }
  else if (act.k === 'pivot') { act.o.px = q.x; act.o.py = q.y; }
  else if (act.k === 'aim') { aim.b = q; const dx = q.x - act.q.x, dy = q.y - act.q.y, n = Math.hypot(dx, dy); if (n > 4) { act.m.dir = (Math.round(Math.atan2(dy, dx) * 36 / Math.PI) * 5 + 360) % 180; act.m.amp = clamp(Math.round(n / Math.max(D.w, D.h) * 1000), 1, 100); } }
  else if (act.k === 'brush') { stamp(act.q, q); act.q = q; } else if (act.k === 'lasso') lasso.push(q);
});
const family = l => { const s = new Set([l.id]); for (let n = -1; n !== s.size;) { n = s.size; for (const q of D.layers) if (s.has(q.parent)) s.add(q.id); } return D.layers.filter(q => s.has(q.id)); };
const pivots = l => [l.m, ...l.regions.map(r => r.m)].flatMap(parts).filter(q => q.px !== undefined);
function shift(l, dx, dy) { for (const q of family(l)) { q.x += dx; q.y += dy; for (const m of pivots(q)) { m.px += dx; m.py += dy; } } } // 子も一緒に動かす
function end(e) {
  ptr.delete(e.pointerId); if (ptr.size < 2) pinch = null; const a = act; act = null; sim.grab = null; if (tool === 'play' || tool === 'hand') st.style.cursor = 'grab'; else if (a && a.k === 'pan') st.style.cursor = tool === 'move' ? 'default' : 'crosshair'; if (!a) return;
  if (a.k === 'lasso' && lasso) { if (lasso.length > 2) fillPoly(lasso); lasso = null; painted(); } if (a.k === 'brush' || a.k === 'fill') painted(); allow = null; if (a.k === 'aim') { aim = null; props(); dirty(); toast(`向き${a.m.dir}°、大きさ${a.m.amp}にしました`); } if (a.moved) dirty(); if (a.k === 'pivot') dirty();
}
st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end); st.addEventListener('pointerleave', () => { pointerLook = null; if (!act) cursor = null; });
st.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .01 : .0015)), at(e)); }, { passive: false });
let space = false;

addEventListener('pointerdown', () => byPointer = true, true); addEventListener('keydown', () => byPointer = false, true);
addEventListener('change', e => { if (e.target.tagName === 'SELECT' && byPointer) e.target.blur(); }); // 選んだあと、すぐショートカットを使えるように

/* ---- ショートカット ---- */
const step = n => { const a = [...D.layers].reverse().flatMap(l => [l, ...l.regions]), i = a.findIndex(q => q.id === D.sel); choose(a[clamp(i + n, 0, a.length - 1)].id); };
const press = a => { const b = $('props').querySelector(`[data-a=${a}]`); if (b) b.click(); };
const goTab = k => () => { showSide(true); tab = k; ui(); };
const KEYS = [
  ['道具', [...TOOLS.map(([k, n, , d]) => [k, `${n}：${d}`, { play: 'V', move: 'S', brush: 'B', lasso: 'L', fill: 'G', pivot: 'P', hand: 'H' }[k], () => setTool(k)]), ['sub', '塗る：足す／消すを切り替え', 'E', () => { sub = !sub; opts(); }], ['thin', 'ブラシを細く', '[', () => { brush = clamp(brush / 1.2, 4, 300); opts(); }], ['thick', 'ブラシを太く', ']', () => { brush = clamp(brush * 1.2, 4, 300); opts(); }]]],
  ['再生と表示', [['toggle', '動かす／止める', 'K', toggle], ['zin', '拡大', '+', () => zoomAt(1.25)], ['zout', '縮小', '-', () => zoomAt(1 / 1.25)], ['center', '中心に戻す', '0', center], ['pip', 'プレビューの小窓を出す／しまう', 'I', () => pipOn()], ['side', '右の設定を出す／しまう', '\\', () => showSide(!pref.side)]]],
  ['部品', [['up', '上の部品を選ぶ', 'ArrowUp', () => step(-1)], ['down', '下の部品を選ぶ', 'ArrowDown', () => step(1)], ['newr', '塗る範囲を追加', 'N', () => $('addR').click()], ['vis', '表示／非表示', 'Q', () => visible(D.sel)], ['dup', '複製', 'Ctrl+D', () => press('dup')], ['del', '削除', 'Delete', () => press('del')], ['copy', '動きをコピー', 'Ctrl+C', () => copyM()], ['paste', '動きを貼り付け', 'Ctrl+V', () => pasteM()], ['solo', 'この部品だけ動かす', 'O', () => toSolo()]]],
  ['全体', [['undo', '戻す', 'Ctrl+Z', () => travel(past, future)], ['redo', 'やり直す', 'Ctrl+Shift+Z', () => travel(future, past)], ['open', '絵を開く', 'Ctrl+O', () => $('file').click()], ['save', '作業を保存', 'Ctrl+S', () => $('save').click()], ['t1', '「動き」を開く', '1', goTab('parts')], ['t2', '「画面」を開く', '2', goTab('scene')], ['t3', '「書き出し」を開く', '3', goTab('out')], ['help', '使い方とショートカット', '?', () => help('keys')]]],
];
const ALL = KEYS.flatMap(g => g[1]), keyOf = id => id in pref.keys ? pref.keys[id] : ALL.find(a => a[0] === id)[2];
const MAC = /Mac|iP/.test(navigator.platform || ''), NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Delete: 'Delete', Backspace: 'Backspace' };
const pretty = k => k ? k.split(/\+(?=.)/).map(x => x === 'Ctrl' && MAC ? '⌘' : NAMES[x] || x).join(' + ') : 'なし';
function combo(e) {
  let k = e.key; if (k === 'Process' || k === 'Unidentified') { const m = /^(?:Key|Digit)(.)$/.exec(e.code); k = m ? m[1] : ''; } // 日本語入力中でも効かせる
  if (!k || ['Control', 'Shift', 'Alt', 'Meta', 'Tab', 'Escape', ' ', 'Dead', 'CapsLock', 'Enter'].includes(k)) return '';
  const letter = k.length > 1 || /[a-z]/i.test(k); if (k.length === 1) k = k.toUpperCase(); return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && letter ? 'Shift+' : '') + k;
}
let rec = null;
addEventListener('keydown', e => {
  if (rec) {
    e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { rec = null; help('keys'); return; } if (e.key === 'Backspace') { pref.keys[rec] = ''; rec = null; keep(); help('keys'); ui(); hint('割り当てを外しました'); return; } if (e.key === ' ' || e.key === 'Enter' || e.key === 'Tab') { hint('スペース・Enter・Tabは割り当てられません'); return; }
    const c = combo(e); if (!c) return; if (/^Ctrl\+(Shift\+)?[WTN]$/.test(c)) { hint(`${pretty(c)} はブラウザが使うため割り当てられません`); return; }
    const o = ALL.find(a => a[0] !== rec && keyOf(a[0]) === c); if (o) pref.keys[o[0]] = ''; pref.keys[rec] = c; keep(); rec = null; help('keys'); ui(); hint(o ? `「${o[1]}」から外して割り当てました` : `${pretty(c)} に割り当てました`); return;
  }
  if ($('dlg').open || busy) return; const t = e.target, typing = /^(INPUT|TEXTAREA)$/.test(t.tagName) && !['range', 'checkbox', 'color'].includes(t.type) || t.tagName === 'SELECT';
  if (e.key === ' ' && !typing && !/^(BUTTON|SUMMARY)$/.test(t.tagName) && t.type !== 'checkbox') { e.preventDefault(); space = true; if (!act) st.style.cursor = 'grab'; return; }
  const c = combo(e); if (!c || typing && !/^Ctrl\+[SO]$/.test(c) || t.type === 'range' && /^Arrow/.test(c)) return;
  const a = ALL.find(q => keyOf(q[0]) === c) || (c === 'Ctrl+Y' && ALL.find(q => q[0] === 'redo')) || (c === 'Backspace' && ALL.find(q => q[0] === 'del')); if (!a || act) return; if (a[0] === 'copy' && String(getSelection())) return;
  if (a[0] !== 'paste') e.preventDefault(); if (e.repeat && !['thin', 'thick', 'zin', 'zout', 'up', 'down', 'undo', 'redo'].includes(a[0])) return; a[3]();
}, true);
addEventListener('keyup', e => { if (e.key === ' ' && space) { space = false; if (!act) st.style.cursor = tool === 'play' || tool === 'hand' ? 'grab' : tool === 'move' ? 'default' : 'crosshair'; } }); addEventListener('blur', () => space = false);
const hint = s => { const h = $('khint'); if (h) h.textContent = s; };
function help(k) {
  rec = null; const d = $('dlg'); $('h-how').setAttribute('aria-selected', k === 'how'); $('h-keys').setAttribute('aria-selected', k === 'keys'); const K = id => `<b>${esc(pretty(keyOf(id)))}</b>`;
  $('hbody').innerHTML = k === 'keys' ? `<p id="khint" role="status">キーの部分を押してから、使いたいキーを押すと変えられます。Escでやめ、Backspaceで割り当てを外します。</p>` + KEYS.map(([g, as]) => `<h3>${g}</h3>` + as.map(a => `<div class="key"><span>${esc(a[1])}</span><button data-key="${a[0]}">${esc(pretty(keyOf(a[0])))}</button></div>`).join('')).join('') + '<h3>マウス</h3><ul><li>ホイール：押している場所を中心に拡大・縮小</li><li>スペースを押しながらドラッグ、または中ボタンでドラッグ：表示をずらす</li><li>指2本：拡大・縮小と移動</li></ul><div class="row"><button id="kreset">すべて初期設定に戻す</button></div>'
    : `<h3>1枚の絵を動かす</h3><ol><li>「絵を開く」か、絵をこの画面に落とします。</li><li>${K('brush')} の「塗る」で、髪など動かしたいところをなぞります。はみ出しは ${K('sub')} で消せます。</li><li>右の「動き」から選びます。小窓に結果がすぐ出ます。</li><li>${K('pivot')} の「支点」で、動かない付け根を押します。髪なら生えぎわです。</li><li>別の場所は「塗る範囲を追加」で増やします。</li></ol>
<h3>レイヤー分けした絵を動かす</h3><ol><li>PSD、または同じ大きさの透過PNGをまとめて開きます。</li><li>「前髪」「目」「顔」「体」「しっぽ」のような名前なら、動きが自動で付きます。</li><li>「レイヤー」の「一緒に動く親」を選ぶと、親の動きについていきます。目の親は顔、顔の親は体が基本です。</li></ol>
<h3>もっと自然に見せるコツ</h3><ul><li>「動きを重ねる」で、上下の揺れと傾きのように3つまで組み合わせられます。</li><li>隣り合う髪は「タイミング」を少しずらすと、そろいすぎません。</li><li>「遅れて揺れる」を上げると、頭の動きに髪が遅れてついてきます。</li><li>「この部品だけ動かす」で、ほかを止めて1つの動きだけを確かめられます。</li><li>気に入った組み合わせは「登録」すると、別の絵でも使えます。</li><li>動かしたくないところは、範囲を塗って「ここは動かさない」にします。</li></ul>
<h3>表示が見えなくなったら</h3><p>下の「中心に戻す」か ${K('center')} で、絵全体が見える位置に戻ります。</p>`;
  if (!d.open) d.showModal(); else if (k === 'how') $('hbody').scrollTop = 0;
}
$('h-how').onclick = () => help('how'); $('h-keys').onclick = () => help('keys'); $('h-x').onclick = () => $('dlg').close(); $('help').onclick = () => help('how'); $('dlg').addEventListener('close', () => rec = null); $('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); };
$('hbody').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'kreset') { pref.keys = {}; keep(); help('keys'); ui(); hint('初期設定に戻しました'); return; } if (b.dataset.key) { help('keys'); rec = b.dataset.key; const n = $('hbody').querySelector(`[data-key=${rec}]`); n.classList.add('rec'); n.textContent = 'キーを押す'; n.focus(); } };

/* ---- 描画 ---- */
const checker = (() => { const c = mkCanvas(24, 24), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 24, 24); x.fillStyle = '#dcd9e2'; x.fillRect(0, 0, 12, 12); x.fillRect(12, 12, 12, 12); return c; })();
const tint = new WeakMap();
function tintOf(r) {
  let t = tint.get(r.mask); if (t && t.col === r.color) return t.c; const c = mkCanvas(r.mw, r.mh), x = c.getContext('2d'), d = x.createImageData(r.mw, r.mh), n = parseInt(r.color.slice(1), 16);
  for (let i = 0; i < r.mask.length; i++) if (r.mask[i]) { d.data[i * 4] = n >> 16; d.data[i * 4 + 1] = n >> 8 & 255; d.data[i * 4 + 2] = n & 255; d.data[i * 4 + 3] = r.mask[i]; } x.putImageData(d, 0, 0); tint.set(r.mask, { c, col: r.color }); return c;
}
const bgFill = (g, X, Y, W, H) => { g.fillStyle = D.scene.bgOn ? D.scene.bg : g.createPattern(checker, 'repeat'); g.fillRect(X, Y, W, H); };
function draw() {
  if (!D || busy) return; const k = dpr; sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, st.width, st.height); const f = frameOf(D);
  if (live()) { const v = place(), X = Math.round(v.tx * k), Y = Math.round(v.ty * k), W = Math.round(f.w * v.s * k), H = Math.round(f.h * v.s * k); bgFill(sx, X, Y, W, H); drawFrame(sx, X, Y, W, H, D, clock, sim); return; }
  const v = editView(), s = v.s * k, tx = v.tx * k, ty = v.ty * k; bgFill(sx, tx, ty, D.w * s, D.h * s);
  sx.drawImage(GL.render(D, st.width, st.height, { s, tx, ty }, null, null), 0, 0, st.width, st.height, 0, 0, st.width, st.height);
  const { l, r, m, box } = cur(), paint = PAINT.includes(tool); sx.setTransform(s, 0, 0, s, tx, ty);
  if (l) {
    for (const q of l.regions) { sx.globalAlpha = r && q !== r ? .16 : .5; sx.drawImage(tintOf(q), l.x, l.y, lw(l), lh(l)); } sx.globalAlpha = 1;
    const b = box(), line = (c, w, d) => { sx.strokeStyle = c; sx.lineWidth = w * k / s; sx.setLineDash(d.map(n => n * k / s)); };
    if (!paint) { sx.beginPath(); sx.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); line('#2b5cff', 3, []); sx.stroke(); line('#ffffff', 1.5, [6, 5]); sx.stroke(); }
    if (lasso) { sx.beginPath(); lasso.forEach(p => sx.lineTo(p.x, p.y)); line('#2b5cff', 4, []); sx.stroke(); line('#ffffff', 2, []); sx.stroke(); }
    if (m.type !== 'pin') { const u = k / s, c = parts(m)[slot] || m, m0 = m, px = c.px ?? m0.px, py = c.py ?? m0.py; sx.beginPath(); sx.moveTo(px - 13 * u, py); sx.lineTo(px + 13 * u, py); sx.moveTo(px, py - 13 * u); sx.lineTo(px, py + 13 * u); sx.moveTo(px + 7 * u, py); sx.arc(px, py, 7 * u, 0, TAU); line('#2b5cff', 5, []); sx.stroke(); line('#ffffff', 2, []); sx.stroke(); }
    if (aim) { const { a, b } = aim, dx = b.x - a.x, dy = b.y - a.y; sx.beginPath(); sx.moveTo(a.x - dx, a.y - dy); sx.lineTo(b.x, b.y); line('#2b5cff', 7, []); sx.stroke(); line('#ffffff', 3, []); sx.stroke(); }
  }
  sx.setTransform(k, 0, 0, k, 0, 0); sx.setLineDash([]);
  if (tool === 'brush' && cursor) { sx.beginPath(); sx.arc(cursor.x, cursor.y, brush / 2 * v.s, 0, TAU); sx.lineWidth = 3; sx.strokeStyle = '#22202a'; sx.stroke(); sx.lineWidth = 1.5; sx.strokeStyle = sub ? '#ff8494' : '#fff'; sx.stroke(); }
  if (pref.pip.on && !$('pip').hidden) { const c = $('pipc'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); bgFill(g, 0, 0, c.width, c.height); drawFrame(g, 0, 0, c.width, c.height, D, clock, sim); }
}
let last = 0, acc = 0;
function loop(n) {
  requestAnimationFrame(loop); if (!D || busy) { last = n; return; } let dt = Math.min(.08, (n - last) / 1000); last = n;
  if (playing) { acc += dt; let c = 0; while (acc >= 1 / 60 && c++ < 5) { acc -= 1 / 60; clock += 1 / 60; const g = pointerLook || lookAt(clock, D.scene), e = .12; sim.fx = mix(sim.fx, g[0], e); sim.fy = mix(sim.fy, g[1], e); stepSim(D, sim, clock, 1 / 60); } }
  else if (sim.grab || [...sim.s.values()].some(q => Math.abs(q.gx) + Math.abs(q.gy) > .2)) stepSim(D, sim, clock, 1 / 60); // 止めていてもつまめる
  draw(); if (n - tileAt > 40) { tileAt = n; tiles(); if (playing && document.activeElement !== $('time')) $('time').value = (clock % D.scene.T) / D.scene.T * 1000; }
}
let tileAt = 0;

/* ---- 右側の設定 ---- */
const EYE = o => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${o ? 'M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 100 6 3 3 0 000-6' : 'M3 10c5 6 13 6 18 0M6 14l-2 3M12 15v4M18 14l2 3'}"/></svg>`;
const names = m => parts(m).filter(q => q.type !== 'none').map(q => esc(q.preset)).join('＋');
function list() {
  $('lcount').textContent = `${D.layers.length}枚`;
  $('list').innerHTML = [...D.layers].reverse().map(l => `<li class="${D.sel === l.id ? 'on' : ''} ${l.vis ? '' : 'off'}"><button class="eye" data-v="${esc(l.id)}" aria-label="${esc(l.name)}を${l.vis ? '隠す' : '表示する'}">${EYE(l.vis)}</button><button class="n" data-id="${esc(l.id)}">${sim.solo === l.id ? '◉ ' : ''}${l.clip ? '↳ ' : ''}${esc(l.name)}</button><small>${names(l.m)}</small></li>`
    + l.regions.map(r => `<li class="r ${D.sel === r.id ? 'on' : ''} ${r.vis === false ? 'off' : ''}"><button class="eye" data-v="${esc(r.id)}" aria-label="${esc(r.name)}の動きを切り替える">${EYE(r.vis !== false)}</button><button class="n" data-id="${esc(r.id)}"><i style="background:${r.color}"></i>${sim.solo === r.id ? '◉ ' : ''}${esc(r.name)}</button><small>${names(r.m)}</small></li>`).join('')).join('');
}
function choose(id) { if (D.sel !== id) { slot = 0; cat = ''; } D.sel = id; if (!cur().r && PAINT.includes(tool)) { tool = shown = 'move'; } ui(); }
function visible(id) { mark(); const l = layerOf(id), r = l.regions.find(q => q.id === id); if (r) r.vis = r.vis === false; else l.vis = !l.vis; list(); }
$('list').onclick = e => { const b = e.target.closest('button'); if (b) b.dataset.v ? visible(b.dataset.v) : choose(b.dataset.id); };
/* 開いたり閉じたりできる項目。開き方は次に開いたときも覚えている */
const OPEN = { list: 1, motion: 1, tune: 1, item: 0, about: 0, time: 1, face: 1, cam: 0, air: 0, shape: 0, fmt: 1, size: 1 };
const isOpen = k => k in pref.sec ? pref.sec[k] : !!OPEN[k];
const sec = (k, t, h, note = '') => `<details class="sec" data-sec="${k}"${isOpen(k) ? ' open' : ''}><summary>${t}<em>${note}</em></summary><div>${h}</div></details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.sec; if (k && pref.sec[k] !== e.target.open) { pref.sec[k] = e.target.open; keep(); } }, true);
for (const d of document.querySelectorAll('details.sec')) d.open = isOpen(d.dataset.sec);
$('side').addEventListener('click', e => { const b = e.target.closest('[data-all]'); if (b) for (const d of b.closest('.pane').querySelectorAll('details.sec')) d.open = b.dataset.all === '1'; });
const ALLS = '<div class="alls"><button data-all="1">すべて開く</button><button data-all="0">すべて閉じる</button></div>';
const slider = (id, label, v, a, b, unit = '', step = 1) => (v = +v || 0, `<label class="sl" for="${id}"><span>${label}</span><input type="range" id="${id}" min="${a}" max="${b}" step="${step}" value="${v}" data-u="${unit}"><output>${Math.round(v * 10) / 10}${unit}</output></label>`);
const pickr = (id, label, v, os) => `<label class="sl" for="${id}"><span>${label}</span><select id="${id}">${os.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
const check = (id, label, v) => `<label class="ck"><input type="checkbox" id="${id}"${v ? ' checked' : ''}>${label}</label>`;
const CATS = [...new Set(PRESETS.map(p => p[0]))]; pref.mine = pref.mine || []; pref.recent = pref.recent || [];
function toSolo(id = D.sel) { sim.solo = sim.solo === id ? null : id; sim.s.clear(); list(); props(); toast(sim.solo ? `「${cur().t.name}」だけ動かしています` : 'すべての部品を動かします'); }
const IC = { up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', dup: 'M9 9h11v11H9zM5 15H4V4h11v1', del: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13' };
const icb = (a, t) => `<button data-a="${a}" class="ib" aria-label="${t}" title="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[a]}"/></svg></button>`;
/* 動きの見本。小さな四角を実際の計算で動かす */
const TB = { x0: 21, y0: 14, x1: 43, y1: 40 }, tileM = new Map(), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const EDGE = (() => { const a = []; const n = 8; for (let i = 0; i < n; i++) a.push([mix(TB.x0, TB.x1, i / n), TB.y0]); for (let i = 0; i < n; i++) a.push([TB.x1, mix(TB.y0, TB.y1, i / n)]); for (let i = 0; i < n; i++) a.push([mix(TB.x1, TB.x0, i / n), TB.y1]); for (let i = 0; i < n; i++) a.push([TB.x0, mix(TB.y1, TB.y0, i / n)]); return a; })();
function tiles(force) {
  if ($('p-parts').hidden || !pref.side || still && !force) return; const t = still ? .7 : performance.now() / 1000, sc = { T: 4, blink: 2, talk: true }, g = { t, T: 4, S: 230, eye: eyeAt(t, sc), mouth: mouthAt(t, sc), talk: true, fx: 0, fy: 0, pw: 1, tile: 1 };
  for (const c of $('props').querySelectorAll('.tiles canvas')) {
    if (!c.offsetParent) continue; const n = c.dataset.n; let m = tileM.get(n); if (!m) { m = newMotion(32, 27); const own = n.startsWith('*') && pref.mine[+n.slice(1)]; if (own) { Object.assign(m, copyMotion(own.m)); for (const q of parts(m)) { q.pv = 1; anchor(q, TB, (PRESETS.find(p => p[1] === q.preset) || [])[7] || 'c'); } m.follow = m.phys = 0; } else applyPreset(m, n, TB, 4); tileM.set(n, m); }
    const x = c.getContext('2d'), f = prep(m, reach(m, TB), g), of = slideOf(m, g), col = getComputedStyle(c).color; x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 64, 52); x.globalAlpha = .22; x.strokeStyle = x.fillStyle = col; x.lineWidth = 1; x.strokeRect(TB.x0, TB.y0, 22, 26); x.globalAlpha = lightOf(m, g);
    const P = (a, b) => { if (f) { f(a, b); a += ox; b += oy; } return [a, b]; };
    for (const dx of of[0] || of[1] ? [0, 34] : [0]) { x.save(); x.translate(-of[0] * 34 + (of[0] < 0 ? -dx : dx) , 0); x.lineWidth = 2; x.lineJoin = 'round'; x.beginPath(); for (const [a, b] of EDGE) x.lineTo(...P(a, b)); x.closePath(); x.stroke(); for (const a of [28, 36]) { x.beginPath(); x.arc(...P(a, 23), 1.8, 0, TAU); x.fill(); } x.beginPath(); for (const a of [28, 30, 32, 34, 36]) x.lineTo(...P(a, 31 + (a === 32 ? 1.6 : a === 28 || a === 36 ? 0 : 1.2))); x.stroke(); x.restore(); }
    if (m.type !== 'none' && m.type !== 'pin') { x.globalAlpha = .5; x.beginPath(); x.arc(m.px, m.py, 1.6, 0, TAU); x.fill(); } x.globalAlpha = 1;
  }
}
function props() {
  const { l, r, t, m } = cur(), P = $('props'); if (!t) { P.innerHTML = ''; return; } const ps = parts(m); if (slot >= ps.length) slot = 0; const q = ps[slot];
  if (!cat) cat = (PRESETS.find(p => p[1] === q.preset) || ['揺れる'])[0]; if (cat === '止める' && q.type === 'none') cat = '揺れる'; const ok = p => r ? !LAYER_ONLY.has(p[2]) : p[2] !== 'pin';
  let h = `<div class="who"><input type="text" id="q-name" value="${esc(t.name)}" aria-label="部品の名前">${icb('up', '上へ')}${icb('down', '下へ')}${icb('dup', '複製')}${icb('del', '削除')}</div>`;
  if (r && !maskBox(r.mask, r.mw, r.mh)) h += '<p>まだ塗られていません。左の「塗る」で、動かしたいところをなぞってください。</p>';
  let a = ''; if (ps.length > 1 || q.type !== 'none' && q.type !== 'pin') a += `<div class="chips">${ps.map((e, i) => `<button data-slot="${i}" aria-pressed="${i === slot}">${i + 1}：${esc(e.preset)}</button>`).join('')}${ps.length < 3 && m.type !== 'pin' ? '<button data-a="more">＋ 動きを重ねる</button>' : ''}${slot ? '<button data-a="less">この動きを外す</button>' : ''}</div>`;
  const cats = [...(pref.recent.length > 1 ? ['最近'] : []), ...CATS.filter(c => PRESETS.some(p => p[0] === c && ok(p))), '登録'], shownP = cat === '最近' ? pref.recent.map(n => PRESETS.find(p => p[1] === n)).filter(Boolean) : PRESETS.filter(p => p[0] === cat), tile = (d, on, n, t) => `<button ${d} aria-pressed="${on}"><canvas width="128" height="104" data-n="${esc(n)}" aria-hidden="true"></canvas>${esc(t)}</button>`;
  a += `<div class="chips cats" role="group" aria-label="動きの分類">${cats.map(c => `<button data-cat="${c}" aria-pressed="${c === cat}">${c}</button>`).join('')}</div><div class="tiles">${cat === '登録' ? pref.mine.map((o, i) => tile(`data-mine="${i}"`, false, '*' + i, o.name)).join('') : shownP.filter(p => ok(p) && !(slot && p[2] === 'pin')).map(p => tile(`data-p="${p[1]}"`, q.preset === p[1], p[1], p[1])).join('')}</div>`;
  if (cat === '登録') a += (pref.mine.length ? `<div class="chips" style="margin-top:8px">${pref.mine.map((o, i) => `<button data-drop="${i}">${esc(o.name)} を消す</button>`).join('')}</div>` : '<p>重ねた動きや調整した値をまとめて残せます。</p>');
  if (cat === '光る・消える' && r) a += '<p>透明度の動きはレイヤーで使えます。</p>'; if (q.type === 'scroll') a += '<p>左右や上下の端がつながる絵に向いています。小さな部品では切れ目が見えます。</p>';
  a += `<div class="row"><button data-a="copy">コピー</button><button data-a="paste">貼り付け</button><button data-a="keep">登録</button><button data-a="solo" aria-pressed="${sim.solo === t.id}">${sim.solo === t.id ? 'すべて動かす' : 'この部品だけ動かす'}</button></div>`;
  h += sec('motion', '動きを選ぶ', a, names(m) || 'なし');
  if (m.type !== 'pin') {
    a = ''; const y = q.type, ev = y === 'blink' || y === 'mouth';
    if (y !== 'none') {
      if (!NOAMP.has(y)) a += slider('x-amp', '大きさ', q.amp, 0, DEG.has(y) ? 60 : 100, DEG.has(y) ? '°' : '', DEG.has(y) ? .5 : 1); if (!ev) a += slider('x-cyc', '1周の回数', q.cyc, 1, 24, '回') + slider('x-phase', 'タイミング', q.phase, 0, 99, '%') + pickr('x-ease', '緩急', q.ease || 'smooth', Object.entries(EASES));
      if (DIR_TYPES.has(y)) a += slider('x-dir', y === 'spin' ? '向き（180で逆）' : '向き', q.dir, 0, y === 'scroll' ? 270 : 180, '°', y === 'scroll' ? 90 : 5) + (y === 'spin' ? '' : `<div class="chips">${(y === 'scroll' ? [[0, '右へ'], [90, '下へ'], [180, '左へ'], [270, '上へ']] : [[0, '左右'], [90, '上下'], [135, '斜め ／'], [45, '斜め ＼']]).map(([d, n]) => `<button data-dir="${d}" aria-pressed="${q.dir === d}">${n}</button>`).join('')}</div>${y === 'scroll' ? '' : '<div class="row"><button data-a="aim">絵の上に線を引いて決める</button></div>'}`);
      if (ROOT_TYPES.has(y)) a += check('x-root', '付け根（支点）は動かさない', q.root);
    }
    if (y === 'blink') a += '<p>回数は「画面」の「表情」で変えます。支点は下まぶたに置いてください。1枚の絵では、眉や前髪を避けて目だけを塗るときれいに閉じます。</p>'; if (y === 'mouth') a += '<p>「画面」の「しゃべる」を入れると動きます。</p>';
    a += slider('m-follow', '視線・顔向き', m.follow, -40, 40) + slider('m-phys', '遅れて揺れる', m.phys, 0, 100) + '<div class="row"><button data-a="pivot">支点を置く</button><button data-a="auto">支点を自動に戻す</button><button data-a="stagger">同じ動きのタイミングをばらす</button></div>'; h += sec('tune', '調整', a, ps.length > 1 ? esc(q.preset) : '');
  }
  if (r) h += sec('item', '塗った範囲', slider('r-feather', '境目のぼかし', r.feather, 0, 100) + '<div class="row"><button data-a="all">全部塗る</button><button data-a="inv">反転</button><button data-a="clear">塗りを消す</button></div>');
  else {
    const kids = new Set([l.id]); for (let i = 0; i < 20; i++) for (const k of D.layers) if (kids.has(k.parent)) kids.add(k.id); const pa = D.layers.find(k => k.id === l.parent);
    h += sec('item', 'レイヤー', pickr('l-parent', '一緒に動く親', l.parent, [['', 'なし'], ...D.layers.filter(k => !kids.has(k.id)).reverse().map(k => [k.id, k.name])]) + pickr('l-show', '表示するとき', l.show, [['always', 'いつも'], ['open', '目が開いている間'], ['closed', '目が閉じた間'], ['mopen', '口が開いた間'], ['mclosed', '口が閉じた間']])
      + pickr('l-blend', '合成', l.blend, [['normal', '通常'], ['multiply', '乗算'], ['screen', 'スクリーン'], ['add', '加算']]) + slider('l-op', '不透明度', l.op * 100, 0, 100, '%') + slider('l-k', '拡大率', l.k * 100, 10, 300, '%') + check('l-clip', '下のレイヤーの中だけに表示', l.clip) + check('l-lock', '位置を固定（ドラッグで動かさない）', locked(l)) + check('l-edge', '絵の四辺を動かさない', l.edge) + (l.edge && !pinned(l) ? '<p>回転や開閉など形が大きく変わる動きでは、四辺も動きます。</p>' : ''), pa ? '親：' + esc(pa.name) : '');
  }
  P.innerHTML = h + ALLS; tiles(true);
}
let clip = null; const copyM = () => { clip = copyMotion(cur().m); clipNew = true; toast('動きをコピーしました。別の部品を選んで貼り付けられます。'); };
function pasteM() { const { r, m, box } = cur(); if (!clip) { toast('先に動きをコピーしてください'); return; } const ok = q => r ? !LAYER_ONLY.has(q.type) : q.type !== 'pin', ps = parts(clip).filter(ok); if (!ps.length) { toast('この部品には使えない動きです'); return; } mark(); const { px, py, pv, extra, ...c } = copyMotion(clip); Object.assign(m, c, { ...ps[0], px: m.px, py: m.py, pv: m.pv }); m.extra = ps.slice(1).map(({ preset, type, amp, cyc, dir, phase, root, ease }) => ({ preset, type, amp, cyc, dir, phase, root, ease })); for (const q of parts(m)) if (q !== m || m.pv) { q.pv = 1; anchor(q, box(), (PRESETS.find(p => p[1] === q.preset) || [])[7] || 'c'); } if (uses(m, 'mouth')) D.scene.talk = true; slot = 0; cat = ''; ui(); }
$('props').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const { l, r, t, m, box } = cur(), q = parts(m)[slot] || m, d0 = b.dataset;
  if (d0.cat) { const x = b.parentNode.scrollLeft; cat = d0.cat; props(); $('props').querySelector('.cats').scrollLeft = x; return; } if (d0.slot) { slot = +d0.slot; cat = ''; props(); return; } if (d0.dir) { mark(); q.dir = +d0.dir; props(); return; }
  if (d0.p) { mark(); applyPreset(m, d0.p, box(), D.scene.T, q); if (m.type === 'pin') { m.extra = []; slot = 0; } pref.recent = [d0.p, ...pref.recent.filter(k => k !== d0.p)].slice(0, 9); keep(); if (q.type === 'mouth') D.scene.talk = true; if (q.type === 'blink' && !D.scene.blink) D.scene.blink = 1; list(); scene(); props(); const f = $('props').querySelector(`[data-p="${d0.p}"]`); if (f) f.focus({ preventScroll: true }); return; }
  if (d0.mine) { const old = clip; clip = pref.mine[+d0.mine].m; pasteM(); clip = old; cat = '登録'; props(); return; } if (d0.drop) { pref.mine.splice(+d0.drop, 1); tileM.clear(); keep(); props(); return; }
  const a = d0.a, arr = r ? l.regions : D.layers, i = arr.indexOf(t); if (!a) return;
  if (a === 'copy') { copyM(); return; } if (a === 'paste') { pasteM(); return; } if (a === 'pivot') { setTool('pivot'); return; } if (a === 'solo') { toSolo(); return; }
  if (a === 'keep') { if (m.type === 'none' || m.type === 'pin') { toast('先に動きを選んでください'); return; } const n = [...parts(m)].map(k => k.preset).join('＋'); let nm = n, c = 2; while (pref.mine.some(k => k.name === nm)) nm = n + ' ' + c++; pref.mine.push({ name: nm, m: copyMotion(m) }); tileM.clear(); keep(); cat = '登録'; props(); toast('登録しました。別の絵でも使えます。'); return; }
  if (a === 'aim') { const s0 = slot; if (live() || PAINT.includes(tool) || tool === 'pivot') setTool('move'); slot = s0; aim = { a: { x: q.px ?? m.px, y: q.py ?? m.py }, b: { x: q.px ?? m.px, y: q.py ?? m.py } }; st.style.cursor = 'crosshair'; toast('揺らしたい向きと長さに、絵の上でドラッグしてください'); return; }
  if (a === 'stagger') { const all = D.layers.flatMap(k => [k.m, ...k.regions.map(x => x.m)]).filter(k => k.type === m.type && k.type !== 'none'); if (all.length < 2) { toast('同じ動きの部品がほかにありません'); return; } mark(); const o = Math.random(); all.forEach((k, i) => k.phase = Math.round(((i * .382 + o) % 1) * 45)); props(); toast(`${all.length}か所のタイミングをばらしました`); return; }
  if (a === 'del' && !r && D.layers.length === 1) { toast('最後の1枚は消せません'); return; }
  const d = r ? (a === 'up' ? -1 : 1) : (a === 'up' ? 1 : -1); if ((a === 'up' || a === 'down') && !arr[i + d]) return;
  mark();
  if (a === 'more') { const n = { preset: '', type: 'none', amp: 0, cyc: 1, dir: 0, phase: 0, root: 0, ease: 'smooth' }; m.extra = [...(m.extra || []), n]; slot = m.extra.length; applyPreset(m, '上下', box(), D.scene.T, n); n.amp = 8; cat = 'まっすぐ'; }
  if (a === 'less') { m.extra.splice(slot - 1, 1); slot = 0; cat = ''; }
  if (a === 'up' || a === 'down') { arr.splice(i, 1); arr.splice(i + d, 0, t); D.layers[0].clip = false; }
  if (a === 'del') { arr.splice(i, 1); if (!r) for (const k of D.layers) if (k.parent === t.id) k.parent = t.parent; D.sel = r ? l.id : (D.layers[i] || D.layers[i - 1]).id; D.layers[0].clip = false; slot = 0; cat = ''; if (r && PAINT.includes(tool)) tool = shown = 'move'; }
  if (a === 'dup') { const c = { ...t, id: newId(), name: t.name + ' 2', m: copyMotion(t.m) }; if (r) c.color = COLORS[l.regions.length % 8]; else { const k = mkCanvas(t.c.width, t.c.height); k.getContext('2d').drawImage(t.c, 0, 0); c.c = k; c.regions = t.regions.map(k => ({ ...k, id: newId(), m: copyMotion(k.m) })); } arr.splice(i + 1, 0, c); D.sel = c.id; }
  if (a === 'auto') { q.pv = 1; const p = PRESETS.find(k => k[1] === q.preset); anchor(q, box(), p ? p[7] : 'c'); }
  if (a === 'all' || a === 'clear') { r.mask = new Uint8Array(r.mask.length).fill(a === 'all' ? 255 : 0); painted(); } if (a === 'inv') { r.mask = r.mask.map(v => 255 - v); painted(); }
  ui();
};
const show = e => { const o = e.parentNode.querySelector('output'); if (o) o.textContent = e.value + (e.dataset.u || ''); };
$('props').oninput = e => {
  const q = e.target, [g, k] = q.id.split('-'), { l, r, t, m } = cur(); mark(D.sel + q.id); const v = q.type === 'checkbox' ? q.checked : q.type === 'range' ? +q.value : q.value; show(q);
  if (g === 'q') { t.name = v; list(); } else if (g === 'm') m[k] = v; else if (g === 'x') { (parts(m)[slot] || m)[k] = k === 'root' ? +v : v; if (k === 'dir') for (const b of $('props').querySelectorAll('[data-dir]')) b.setAttribute('aria-pressed', +b.dataset.dir === v); } else if (g === 'r') r[k] = v; else if (k === 'op') l.op = v / 100;
  else if (k === 'k') { const cx = l.x + lw(l) / 2, cy = l.y + lh(l) / 2, s = v / 100 / l.k; l.k = v / 100; l.x = cx - lw(l) / 2; l.y = cy - lh(l) / 2; for (const o of pivots(l)) { o.px = cx + (o.px - cx) * s; o.py = cy + (o.py - cy) * s; } }
  else if (k === 'clip') { if (D.layers[0] === l) { q.checked = false; toast('一番下のレイヤーには使えません'); } else l.clip = v; list(); } else l[k] = v;
};
$('rig').onclick = () => { mark(); const n = autoRig(D); ui(); toast(n ? `${n}枚の動きを付け直しました。「戻す」で元に戻せます。` : '「前髪」「目」「顔」「体」「しっぽ」のような名前を付けてから押してください。', 6000); };

const CAMS = { none: '固定', zoom: '寄って戻る', zoomin: 'ゆっくり寄る（戻らない）', pan: '左右に流す', tilt: '上下に流す', drift: 'ただよう', shake: '手ぶれ' };
function scene() {
  const s = D.scene, o = x => Object.entries(x);
  $('p-scene').innerHTML = sec('time', '時間と強さ', slider('s-power', '動き全体の強さ', s.power ?? 100, 0, 200, '%', 5) + slider('s-T', '1周の長さ', s.T, 1, 12, '秒', .5) + '<p>どの動きも、この長さでぴったり元に戻ります。</p>') + sec('face', '表情', slider('s-blink', 'まばたき', s.blink, 0, 6, '回') + check('s-talk', 'しゃべる（口パク）', s.talk) + check('s-look', '自動で見回す（書き出しにも入ります）', s.look))
    + sec('cam', 'カメラ', pickr('s-cam', '動かし方', s.cam, o(CAMS)) + slider('s-camAmt', '強さ', s.camAmt, 0, 100), CAMS[s.cam]) + sec('air', '空気の効果', pickr('s-fx', '種類', s.fx, o(FX)) + slider('s-fxAmt', '量', s.fxAmt, 0, 200), FX[s.fx])
    + sec('shape', '画面の形と背景', pickr('s-aspect', '縦横比', s.aspect, [['free', '絵のまま'], ['16:9', '16:9（横動画）'], ['9:16', '9:16（縦動画）'], ['1:1', '1:1（正方形）'], ['4:5', '4:5']]) + pickr('s-fit', '入れ方', s.fit, [['cover', '画面いっぱい'], ['contain', '全体を見せる']]) + check('s-bgOn', '背景に色を敷く', s.bgOn) + `<label class="ck"><input type="color" id="s-bg" value="${/^#[0-9a-f]{6}$/i.test(s.bg) ? s.bg : '#ffffff'}">背景の色</label>`, s.aspect === 'free' ? '絵のまま' : esc(s.aspect)) + ALLS;
}
$('p-scene').oninput = e => { const q = e.target, k = q.id.slice(2); mark(q.id); D.scene[k] = q.type === 'checkbox' ? q.checked : q.type === 'range' ? +q.value : q.value; show(q); if (k === 'bg' && !D.scene.bgOn) { D.scene.bgOn = true; $('s-bgOn').checked = true; } if (k === 'aspect' || k === 'fit') { viewP = { z: 1, x: 0, y: 0 }; pipLay(); bar(); } const em = q.closest('details').querySelector('em'); if (k === 'cam') em.textContent = CAMS[D.scene.cam]; if (k === 'fx') em.textContent = FX[D.scene.fx]; outForm(); };
function outForm() {
  const [W, H] = exportSize(D, out.side), n = Math.round(D.scene.T * out.fps), v = out.fmt === 'mp4';
  $('outf').innerHTML = sec('fmt', '形式', '<div class="chips">' + [['mp4', 'MP4動画'], ['gif', 'GIF'], ['apng', 'APNG（透過）'], ['zip', '連番PNG'], ['sheet', 'スプライトシート']].map(([k, t]) => `<button data-f="${k}" aria-pressed="${out.fmt === k}">${t}</button>`).join('') + '</div>') + sec('size', '大きさと長さ', pickr('o-side', '長い辺', String(out.side), [['0', 'もとの大きさ'], ['1920', '1920'], ['1080', '1080'], ['720', '720'], ['480', '480'], ['256', '256']]) + pickr('o-fps', '1秒のコマ数', String(out.fps), ['8', '12', '15', '24', '30', ...(out.fmt === 'gif' ? [] : ['60'])].map(k => [k, k])) + (v ? slider('o-rep', '繰り返し', out.rep, 1, 30, '周') : '')
    + `<p id="o-note">${W}×${H}、${v ? D.scene.T * out.rep : D.scene.T}秒、${v ? n * out.rep : n}コマ${!D.scene.bgOn && v ? '。透明なところは白になります。' : ''}</p>`, `${W}×${H}`);
}
$('outf').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; out.fmt = b.dataset.f; const d = { mp4: [1080, 30], gif: [480, 15], apng: [720, 24], zip: [1080, 24], sheet: [256, 8] }[out.fmt]; [out.side, out.fps] = d; outForm(); };
$('outf').onchange = e => { const k = e.target.id.slice(2); if (k && k !== 'rep') { out[k] = +e.target.value; outForm(); if (!byPointer) $('o-' + k).focus(); } }; $('outf').oninput = e => { show(e.target); if (e.target.id === 'o-rep') { out.rep = +e.target.value; $('o-note').textContent = $('o-note').textContent.replace(/、[\d.]+秒、\d+コマ/, `、${D.scene.T * out.rep}秒、${Math.max(1, Math.round(D.scene.T * out.fps)) * out.rep}コマ`); } };
let halt = false, url;
$('stop').onclick = () => halt = true;
$('run').onclick = async () => {
  if (busy) return; busy = true; halt = false; $('run').disabled = true; $('prog').hidden = false; $('err').textContent = ''; $('res').textContent = ''; $('bar2').value = 0; $('ptext').textContent = '準備しています'; await tick();
  try {
    const r = await exportDoc(snap(), { ...out }, p => { $('bar2').value = p; $('ptext').textContent = `作っています ${Math.round(p * 100)}%`; }, () => halt);
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(r.blob); const name = fname(D.name, r.ext), box = $('res');
    if (out.fmt !== 'zip') { const v = document.createElement(out.fmt === 'mp4' ? 'video' : 'img'); v.src = url; if (out.fmt === 'mp4') Object.assign(v, { controls: true, loop: true, muted: true, autoplay: true, playsInline: true }); else v.alt = '書き出した結果'; box.append(v); }
    const p = document.createElement('p'); p.textContent = `できました。${r.W}×${r.H}、${r.blob.size > 1e6 ? (r.blob.size / 1e6).toFixed(1) + 'MB' : Math.ceil(r.blob.size / 1e3) + 'KB'}${r.note ? '。' + r.note : ''}`;
    const b = document.createElement('button'); b.className = 'big'; b.id = 'keep'; b.textContent = 'ファイルに保存'; b.onclick = () => saveFile(name, r.blob); box.append(p, b); b.scrollIntoView({ block: 'nearest' });
  } catch (e) { $('err').textContent = e.message; }
  busy = false; $('run').disabled = false; $('prog').hidden = true;
};
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.id.slice(2); ui(); } };
function bar() { // 下の操作列
  $('play').innerHTML = svg(playing ? 'pause' : 'play') + `<span class="t">${playing ? '止める' : '動かす'}</span>`; $('play').title = `動かす／止める（${pretty(keyOf('toggle'))}）`; $('play').setAttribute('aria-label', playing ? '止める' : '動かす'); $('zv').textContent = Math.round(vw().z * 100) + '%';
  $('zc').innerHTML = svg('center') + '<span class="t">中心に戻す</span>'; $('zc').title = `中心に戻す（${pretty(keyOf('center'))}）`; $('zc').setAttribute('aria-label', '中心に戻す'); $('pipb').innerHTML = svg('pip') + '<span class="t">小窓</span>'; $('pipb').title = `プレビューの小窓（${pretty(keyOf('pip'))}）`; $('pipb').setAttribute('aria-label', 'プレビューの小窓'); $('pipb').setAttribute('aria-pressed', pref.pip.on); $('pipb').style.color = pref.pip.on ? 'var(--acc)' : ''; pipLay();
}
let chromeKey = '';
function chrome() { // 作り直すとキーボードの位置が消えるので、キーを変えたときだけ作る
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.k === tool); const ck = JSON.stringify(pref.keys); if (ck === chromeKey) return; chromeKey = ck;
  $('tools').innerHTML = TOOLS.map(([k, n, d, tip]) => `<button data-k="${k}" id="tool-${k}" aria-pressed="${k === tool}" data-tip="${tip}（${esc(pretty(keyOf(k)))}）"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${n}</button>`).join('');
  for (const [id, ic, t, txt] of [['open', 'open', '絵を開く', 1], ['save', 'save', '保存', 1], ['undo', 'undo', '戻す'], ['redo', 'redo', 'やり直す'], ['help', 'help', '使い方とショートカット'], ['fold', 'side', '右の設定を出す／しまう']]) { const k = { fold: 'side' }[id] || id; $(id).innerHTML = svg(ic) + (txt ? `<span class="t">${t}</span>` : ''); $(id).title = `${t}（${pretty(keyOf(k))}）`; $(id).setAttribute('aria-label', t); }
}
function ui() {
  for (const k of ['parts', 'scene', 'out']) { $('t-' + k).setAttribute('aria-selected', tab === k); $('p-' + k).hidden = tab !== k; }
  chrome(); if (document.activeElement !== $('dname')) $('dname').value = D.name; bar(); opts(); list(); const on = $('list').querySelector('.on'); if (on) { const y = on.offsetTop - $('list').offsetTop, h = $('list').clientHeight; if (y < $('list').scrollTop || y > $('list').scrollTop + h - 40) $('list').scrollTop = y - h / 2; } props(); const ct = $('props').querySelector('.cats [aria-pressed=true]'); if (ct) ct.parentNode.scrollLeft = ct.offsetLeft - ct.parentNode.offsetLeft - 60; scene(); outForm(); hist();
}
/* ---- 起動 ---- */
(async () => {
  if (!GL) { toast('このブラウザではWebGL2が使えないため動きません。最新のChrome・Edge・Safari・Firefoxでお試しください。', 1e9); return; }
  let n; try { const s = await idb(q => q.get('doc')); if (s) { n = await unpack(s); n.note = '前回の続きを開きました'; } } catch (e) { }
  showSide(pref.side); setDoc(n || sampleLayers(), true); requestAnimationFrame(loop);
})();
window.__app = { get D() { return D; }, get sim() { return sim; }, set clock(v) { clock = v; playing = false; }, setDoc, exportDoc };
}
