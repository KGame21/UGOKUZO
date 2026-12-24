'use strict';
/* 見本の絵（このツールのために描いたもの）と、レイヤー名からの自動設定 */
function newLayer(c, name, x, y, k = 1) {
  const w = c.width * k, h = c.height * k;
  return { id: newId(), name, path: name, c, x, y, k, vis: true, op: 1, blend: 'normal', clip: false, parent: '', show: 'always', edge: false, regions: [], m: newMotion(x + w / 2, y + h / 2) };
}
const COLORS = ['#ff4f79', '#2f7bff', '#ffb300', '#00b8a0', '#a15cff', '#ff7a1a', '#38c6f4', '#8bc34a', '#8d8d99'];
function newRegion(l, name, i, mask) {
  const k = 480 / Math.max(l.c.width, l.c.height), mw = Math.max(2, Math.round(l.c.width * k)), mh = Math.max(2, Math.round(l.c.height * k));
  return { id: newId(), name, color: COLORS[i % 8], mask: mask || new Uint8Array(mw * mh), mw, mh, feather: 25, vis: true, m: newMotion(l.x + lw(l) / 2, l.y + lh(l) / 2) };
}
/* 透明な余白を切り落とす */
function trim(c, pad = 2) {
  const w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1, solid = true;
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const a = d[i]; if (a < 250) solid = false; if (a > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) return null;
  if (solid) return { c, x: 0, y: 0, solid };
  x0 -= pad; y0 -= pad; x1 += pad + 1; y1 += pad + 1;
  const o = mkCanvas(x1 - x0, y1 - y0); o.getContext('2d').drawImage(c, -x0, -y0); return { c: o, x: x0, y: y0, solid };
}
/* プリセットを当てる。支点は動かしていなければ範囲に合わせる */
function anchor(m, b, at) {
  m.px = at === 'l' ? mix(b.x0, b.x1, .02) : at === 'r' ? mix(b.x0, b.x1, .98) : (b.x0 + b.x1) / 2; m.py = at === 't' ? mix(b.y0, b.y1, .04) : at === 'b' ? mix(b.y0, b.y1, .97) : at === 'l' || at === 'r' ? (b.y0 + b.y1) / 2 : at === 'e' ? mix(b.y0, b.y1, .86) : (b.y0 + b.y1) / 2;
}
function applyPreset(m, name, b, T, q = m) { // q は重ねる動きの枠。支点は m と共有する
  const p = PRESETS.find(q => q[1] === name); if (!p) return;
  q.preset = name; q.type = p[2]; q.amp = p[3]; q.cyc = Math.max(1, Math.round(p[4] * T)); q.dir = p[5]; q.root = p[6]; q.ease = p[8] || 'smooth';
  if (q !== m) { q.pv = 1; anchor(q, b, p[7]); } else if (m.pv) anchor(m, b, p[7]);
}
const RULES = [
  [/アホ毛|ahoge/i, 'ahoge'], [/後ろ髪|後髪|うしろ髪|back.?hair|hair.?back/i, 'hairB'], [/前髪|bang|front.?hair|hair.?front/i, 'hairF'], [/髪|かみ|hair|おさげ|ツインテ|ポニ/i, 'hair'],
  [/眉|まゆ|brow/i, 'brow'], [/閉じ目|目閉じ|目_?閉|closed?.?eye|eye.?closed?/i, 'eyeC'], [/瞳|黒目|iris|pupil/i, 'iris'], [/まつ|睫|lash/i, 'lash'], [/白目|目|eye|sclera/i, 'eye'],
  [/口.*(開|あ)|開.*口|mouth.?open|open.?mouth/i, 'mouthO'], [/口|くち|mouth|lip/i, 'mouth'], [/耳|\bears?\b/i, 'ear'], [/鼻|nose|頬|チーク|blush|cheek/i, 'onface'], [/顔|輪郭|face|頭|head/i, 'face'],
  [/しっぽ|尻尾|尾|tail/i, 'tail'], [/リボン|紐|ひも|ネクタイ|ribbon|\btie\b/i, 'ribbon'], [/スカート|マント|裾|布|旗|skirt|cape|cloak|cloth|flag/i, 'cloth'], [/炎|火|fire|flame/i, 'fire'], [/水|海|川|water|sea/i, 'water'],
  [/背景|空|\bbg\b|background|sky/i, 'bg'], [/腕|手|\barms?\b|hand/i, 'arm'], [/体|胴|からだ|服|body|torso/i, 'body'],
];
const roleOf = l => { for (const s of [l.name, l.path || '']) for (const [re, r] of RULES) if (re.test(s)) return r; return ''; };
function autoRig(D) {
  const T = D.scene.T, by = {}; let n = 0;
  for (const l of D.layers) { const r = roleOf(l); l.role = r; if (r) { n++; (by[r] = by[r] || []).push(l); } }
  const body = (by.body || [])[0], face = (by.face || [])[0];
  const set = (l, preset, o = {}, b) => { l.m = newMotion(l.x + lw(l) / 2, l.y + lh(l) / 2); applyPreset(l.m, preset, b || layerBox(l), T); Object.assign(l.m, o); };
  const eyes = [...(by.eye || []), ...(by.lash || []), ...(by.iris || [])];
  const eb = eyes.map(layerBox).reduce((a, b) => a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : b, null);
  const mouthPair = by.mouthO && by.mouth;
  for (const l of D.layers) {
    const r = l.role, inFace = face && l !== face; delete l.role; if (!r) continue;
    if (r !== 'bg' && r !== 'body') l.parent = ['tail', 'arm', 'ribbon', 'cloth', 'face'].includes(r) ? (body && body !== l ? body.id : '') : ['fire', 'water'].includes(r) ? '' : inFace ? face.id : body ? body.id : '';
    switch (r) {
      case 'body': set(l, '呼吸', { amp: 6 }); break;
      case 'face': set(l, '首かしげ', { amp: 1.5, follow: 16 }); break;
      case 'hairF': set(l, 'そよ風', { amp: 5, follow: 7, phys: 35 }); break;
      case 'hairB': set(l, 'そよ風', { amp: 9, follow: -9, phys: 40 }); break;
      case 'hair': set(l, 'なびく（髪）', { amp: 10, follow: 4, phys: 55 }); break;
      case 'ahoge': set(l, 'しっぽ', { amp: 9, phys: 60 }); break;
      case 'eye': case 'iris': case 'lash': set(l, 'まばたき', { follow: r === 'iris' ? 12 : 5, amp: r === 'lash' ? 86 : 100 }, eb); if (by.eyeC) l.show = 'open'; break;
      case 'eyeC': l.show = 'closed'; l.m.follow = 5; break;
      case 'brow': l.m.follow = 6; break;
      case 'onface': l.m.follow = 7; break;
      case 'mouth': set(l, mouthPair ? '動きなし' : '口パク', { follow: 5 }); if (mouthPair) l.show = 'mclosed'; break;
      case 'mouthO': l.m.follow = 5; if (mouthPair) l.show = 'mopen'; break;
      case 'ear': set(l, '耳ぴくっ', { amp: 8, cyc: Math.max(1, Math.round(T / 4)), phase: n * 13 % 60, follow: 2 }); break;
      case 'tail': set(l, 'しっぽ', { cyc: Math.max(1, Math.round(T * .25)) }); break;
      case 'ribbon': set(l, 'そよ風', { amp: 5, phys: 60 }); break;
      case 'cloth': set(l, 'はためく（布）', { amp: 10 }); break;
      case 'arm': set(l, '振り子', { amp: 3, cyc: Math.max(1, Math.round(T * .25)) }); break;
      case 'fire': set(l, '炎'); break;
      case 'water': set(l, '水面'); break;
    }
  }
  if (by.mouth || by.mouthO) D.scene.talk = false;
  return n;
}

const SCENE = { T: 4, cam: 'none', camAmt: 30, fx: 'none', fxAmt: 40, aspect: 'free', fit: 'cover', bg: '#ffffff', bgOn: false, blink: 1, talk: false, look: true, power: 100 };
const locked = l => l.lock ?? l.edge;
const newDoc = (w, h) => ({ w, h, layers: [], sel: null, scene: { ...SCENE }, name: '無題' });

function drawSample() {
  const W = 1000, H = 1200, INK = '#3d1f2b', HAIR = '#f3a05b', HAIR2 = '#d9763f', SKIN = '#ffe3d0', D = newDoc(W, H), mir = [-1, 0, 0, 1, 1000, 0];
  const add = (name, fn, clip) => { const c = mkCanvas(W, H), x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round'; fn(x); const t = trim(c), l = newLayer(t.c, name, t.x, t.y); l.edge = t.solid; l.clip = !!clip; D.layers.push(l); return l; };
  const P = (x, d, fill, line = 7, flip) => { const p = new Path2D(); p.addPath(new Path2D(d), flip ? new DOMMatrix(mir) : undefined); if (fill) { x.fillStyle = fill; x.fill(p); } if (line) { x.strokeStyle = INK; x.lineWidth = line; x.stroke(p); } return p; };
  const inside = (x, p, fn) => { x.save(); x.clip(p); fn(); x.restore(); };
  const both = (x, d, fill, line) => { P(x, d, fill, line); P(x, d, fill, line, 1); };
  const lin = (x, a, b, ...c) => { const g = x.createLinearGradient(0, a, 0, b); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); return g; };
  add('背景', x => {
    x.fillStyle = lin(x, 0, H, '#1c5f7d', '#4fa3a5', '#ffd9a0'); x.fillRect(0, 0, W, H);
    x.fillStyle = '#fff3cf'; x.beginPath(); x.arc(690, 330, 270, 0, TAU); x.fill();
    x.fillStyle = '#f6e2ae'; for (const [a, b, r] of [[830, 250, 34], [600, 170, 22], [860, 400, 18], [770, 500, 28]]) { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }
    x.fillStyle = '#ffffff'; for (let i = 0; i < 26; i++) { const a = i * 617 % W, b = i * i * 71 % 520; if (Math.hypot(a - 690, b - 330) > 300) { x.globalAlpha = .4 + i % 5 * .12; x.beginPath(); x.arc(a, b, 2 + i % 3, 0, TAU); x.fill(); } } x.globalAlpha = 1;
    P(x, 'M0 860 C140 780 260 850 400 800 C560 740 700 850 1000 770 L1000 1200 L0 1200Z', '#3b8a8f', 0);
    P(x, 'M0 980 C200 900 330 990 520 940 C700 890 840 960 1000 910 L1000 1200 L0 1200Z', '#24677a', 0);
  });
  add('しっぽ', x => {
    const d = 'M660 1170 C800 1180 890 1100 880 990 C872 900 800 860 830 780 C842 750 868 738 892 742';
    const p = new Path2D(d); x.lineWidth = 92; x.strokeStyle = INK; x.stroke(p); x.lineWidth = 78; x.strokeStyle = HAIR; x.stroke(p);
    x.save(); x.beginPath(); x.rect(700, 600, 300, 232); x.clip(); x.strokeStyle = '#fff6ea'; x.stroke(p); x.restore();
    P(x, 'M842 930 L922 906 M850 1010 L926 1016', null, 0); x.strokeStyle = HAIR2; x.lineWidth = 16; x.stroke(new Path2D('M846 922 Q874 934 896 912 M862 1020 Q890 1018 912 1028'));
  });
  add('後ろ髪', x => {
    const p = P(x, 'M500 214C330 214 286 340 288 470C290 640 226 760 244 920C268 934 290 926 306 912C314 950 338 978 372 984C420 960 580 960 628 984C662 978 686 950 694 912C710 926 732 934 756 920C774 760 710 640 712 470C714 340 670 214 500 214Z', HAIR2);
    inside(x, p, () => { x.fillStyle = lin(x, 560, 980, 'rgba(120,40,40,.35)', 'rgba(120,40,40,0)'); x.fillRect(0, 0, W, H); x.strokeStyle = '#b4552f'; x.lineWidth = 6; for (const s of ['M306 912C300 840 330 780 336 700', 'M694 912C700 840 670 780 664 700', 'M372 984C366 900 392 860 392 780', 'M628 984C634 900 608 860 608 780']) x.stroke(new Path2D(s)); });
  });
  add('体', x => {
    const p = P(x, 'M500 716C392 732 306 776 268 884C240 980 226 1090 222 1210L778 1210C774 1090 760 980 732 884C694 776 608 732 500 716Z', '#27476e');
    inside(x, p, () => { P(x, 'M640 700C700 860 690 1020 660 1210L800 1210L800 820Z', '#1b3454', 0); x.strokeStyle = '#ffd34d'; x.lineWidth = 9; x.stroke(new Path2D('M226 1150Q500 1190 774 1150')); });
    const n = P(x, 'M446 610L446 742Q500 800 554 742L554 610Z', SKIN); inside(x, n, () => P(x, 'M440 600L560 600L560 690Q500 726 440 668Z', '#f0b9a4', 0));
    both(x, 'M446 728C404 744 372 764 352 792C396 838 448 850 500 836C486 800 462 764 446 728Z', '#fff8ee');
  });
  add('リボン', x => {
    both(x, 'M500 846C484 900 462 950 428 986C462 990 482 984 500 966Z', '#e8455f'); both(x, 'M500 836C462 790 420 780 396 796C380 830 392 880 412 894C448 890 480 868 500 846Z', '#ff6076');
    P(x, 'M478 820Q500 808 522 820Q532 842 522 862Q500 874 478 862Q468 842 478 820Z', '#ff8494');
  });
  for (const f of [0, 1]) add(f ? '耳 右' : '耳 左', x => { P(x, 'M330 372C296 280 284 184 304 118C372 140 442 200 474 272Z', HAIR, 7, f); P(x, 'M346 322C326 262 318 210 326 166C366 184 404 222 424 262Z', '#ffb7a8', 0, f); });
  add('顔', x => {
    const p = P(x, 'M338 430C336 560 392 640 500 676C608 640 664 560 662 430C660 300 340 300 338 430Z', SKIN);
    inside(x, p, () => { P(x, 'M330 300L670 300L670 420C600 500 560 470 500 506C440 470 400 500 330 420Z', '#f7c3ab', 0); x.fillStyle = 'rgba(255,110,110,.32)'; for (const a of [392, 608]) { x.beginPath(); x.ellipse(a, 578, 36, 20, 0, 0, TAU); x.fill(); } });
    x.strokeStyle = '#d98d78'; x.lineWidth = 5; x.stroke(new Path2D('M496 566Q500 571 505 567'));
  });
  add('白目', x => both(x, 'M378 514C382 462 466 456 474 514C472 566 384 568 378 514Z', '#ffffff', 0));
  add('瞳', x => {
    for (const a of [430, 570]) {
      x.fillStyle = lin(x, 466, 562, '#0f4a5e', '#19a5a0', '#8ff0c8'); x.beginPath(); x.ellipse(a, 513, 33, 44, 0, 0, TAU); x.fill();
      x.fillStyle = '#0b2f40'; x.beginPath(); x.ellipse(a, 510, 13, 21, 0, 0, TAU); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(a - 12, 492, 10, 13, .3, 0, TAU); x.fill(); x.beginPath(); x.arc(a + 14, 536, 5, 0, TAU); x.fill();
    }
  }, true);
  add('まつげ', x => { both(x, 'M362 500C374 446 466 432 482 512C462 474 396 472 380 518C376 512 368 510 362 500Z', INK, 2); x.strokeStyle = INK; x.lineWidth = 5; both(x, 'M396 554Q428 566 458 552', null, 5); });
  add('眉', x => both(x, 'M384 440Q420 416 464 432', null, 8));
  add('口', x => { const p = P(x, 'M470 608Q485 616 500 608Q515 616 530 608Q526 644 500 644Q474 644 470 608Z', '#a5303f', 6); inside(x, p, () => { x.fillStyle = '#ff8a8a'; x.beginPath(); x.ellipse(500, 646, 22, 15, 0, 0, TAU); x.fill(); }); });
  for (const f of [0, 1]) add(f ? '横髪 右' : '横髪 左', x => P(x, 'M340 372C296 470 284 610 306 700C312 736 324 760 342 782C348 730 382 690 384 610C386 540 362 470 372 392Z', HAIR, 7, f));
  add('前髪', x => {
    const p = P(x, 'M306 500C276 310 360 206 500 206C640 206 724 310 694 500C672 466 660 430 652 396C646 440 628 470 598 494C606 452 598 414 584 384C570 436 540 474 496 500C508 456 506 418 494 384C472 436 440 474 398 492C406 454 402 420 390 392C374 436 344 474 306 500Z', HAIR);
    inside(x, p, () => { x.strokeStyle = '#ffd09a'; x.lineWidth = 24; x.stroke(new Path2D('M352 340Q500 270 648 340')); x.strokeStyle = HAIR; x.lineWidth = 9; x.stroke(new Path2D('M430 270L424 340M520 262L526 330M590 280L602 350')); x.strokeStyle = HAIR2; x.lineWidth = 6; x.stroke(new Path2D('M494 384C492 340 480 300 470 270M584 384C584 340 570 306 556 280M390 392C388 350 400 310 414 286M652 396C650 360 640 330 626 306')); });
  });
  add('アホ毛', x => P(x, 'M486 214C470 160 496 110 556 104C532 126 520 160 520 214Z', HAIR));
  return D;
}
function sampleLayers() {
  const D = drawSample(); D.name = '見本のねこ'; autoRig(D);
  for (const l of D.layers) if (l.name === '耳 右') l.m.phase = 45;
  D.scene.fx = 'light'; D.scene.fxAmt = 24; D.sel = D.layers.find(l => l.name === '前髪').id; return D;
}
/* 同じ絵を1枚に統合し、範囲を塗った状態の見本 */
function sampleSingle() {
  const S = drawSample(), D = newDoc(S.w, S.h), cv = mkCanvas(S.w, S.h), x = cv.getContext('2d'); D.name = '見本の1枚絵';
  const bang = S.layers.find(l => l.name === '前髪'), short = mkCanvas(bang.c.width, bang.c.height); short.getContext('2d').drawImage(bang.c, 0, 0, bang.c.width, bang.c.height * .8); bang.c = short; S.layers.find(l => l.name === '眉').y -= 30; // 目に髪がかからない絵にする
  x.drawImage(GL.render(S, S.w, S.h, { s: 1, tx: 0, ty: 0 }, null, null), 0, 0, S.w, S.h, 0, 0, S.w, S.h);
  const L = newLayer(cv, '1枚の絵', 0, 0); L.edge = true; D.layers.push(L);
  const reg = (name, src, preset, o, f = 25, cut) => {
    const r = newRegion(L, name, L.regions.length), c = mkCanvas(r.mw, r.mh), g = c.getContext('2d'), k = r.mw / S.w; g.scale(k, k);
    for (const n of src) { const l = S.layers.find(q => q.name === n); g.drawImage(l.c, l.x, l.y); } if (cut) g.clearRect(...cut);
    const d = g.getImageData(0, 0, r.mw, r.mh).data; r.mask = Uint8Array.from({ length: r.mw * r.mh }, (_, i) => d[i * 4 + 3] > 128 ? 255 : 0);
    r.feather = f; applyPreset(r.m, preset, regionBox(L, r), D.scene.T); Object.assign(r.m, o); L.regions.push(r); return r;
  };
  reg('頭', ['顔', '前髪', '横髪 左', '横髪 右', '耳 左', '耳 右', 'アホ毛'], '首かしげ', { amp: 1.2, follow: 14 }, 45);
  reg('横髪', ['横髪 左', '横髪 右'], 'なびく（髪）', { amp: 9, phys: 40 }, 22, [300, 200, 400, 340]);
  reg('しっぽ', ['しっぽ'], 'しっぽ', { amp: 6, cyc: 1 }, 40, [0, 1050, 780, 200]);
  const e = reg('目', ['白目'], 'まばたき', { amp: 88 }, 7), kx = e.mw / S.w;
  e.mask = e.mask.map((v, i) => { const X = (i % e.mw + .5) / kx, Y = ((i / e.mw | 0) + .5) / kx; return [425, 575].some(c => Math.hypot((X - c) / 72, (Y - 505) / 62) < 1) ? 255 : 0; }); e.m.py = 556; e.m.pv = 0;
  reg('胸のリボン', ['リボン'], 'ぷるん', { amp: 12 }, 25);
  D.sel = L.regions[1].id; return D;
}
