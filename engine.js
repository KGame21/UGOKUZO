'use strict';
/* 絵をメッシュに分けて変形し、WebGLで描くエンジン */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
let uid = 1;
const newId = () => 'i' + Date.now().toString(36) + (uid++).toString(36);
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/* 動きの一覧。[分類, 名前, 種類, 大きさ, 1秒の回数, 向き, 付け根を固定, 支点の位置, 緩急] */
const PRESETS = [
  ['揺れる', 'ゆらゆら', 'sway', 14, .5, 0, 1, 'b'],
  ['揺れる', 'なびく（髪）', 'wave', 16, .5, 0, 1, 't'],
  ['揺れる', 'そよ風', 'wave', 7, .25, 0, 1, 't'],
  ['揺れる', 'はためく（布）', 'flag', 14, .75, 0, 1, 't'],
  ['揺れる', 'はためく（旗・横）', 'flag', 14, .75, 90, 1, 'l'],
  ['揺れる', '振り子', 'swing', 12, .5, 0, 0, 't'],
  ['揺れる', 'しっぽ', 'tail', 11, .5, 0, 0, 'b'],
  ['揺れる', 'うねうね', 'snake', 12, .5, 0, 0, 'c'],
  ['揺れる', '左右に傾く', 'lean', 20, .5, 0, 0, 'b'],
  ['揺れる', '船のゆれ', 'boat', 4, .25, 0, 0, 'b'],
  ['まっすぐ', '上下', 'slide', 16, .5, 90, 0, 'c'],
  ['まっすぐ', '左右', 'slide', 16, .5, 0, 0, 'c'],
  ['まっすぐ', '斜め（右上がり）', 'slide', 16, .5, 135, 0, 'c'],
  ['まっすぐ', '斜め（右下がり）', 'slide', 16, .5, 45, 0, 'c'],
  ['まっすぐ', 'ふわふわ浮く', 'float', 14, .25, 90, 0, 'c'],
  ['まっすぐ', '円を描く', 'circle', 14, .25, 0, 0, 'c'],
  ['まっすぐ', '8の字', 'eight', 18, .25, 0, 0, 'c'],
  ['まっすぐ', 'ひらひら', 'leaf', 26, .25, 0, 0, 'c'],
  ['まっすぐ', '行って止まって戻る', 'slide', 24, .25, 0, 0, 'c', 'hold'],
  ['開く・閉じる', '左右に開閉', 'openx', 80, .5, 0, 0, 'c'],
  ['開く・閉じる', '上下に開閉', 'openy', 80, .5, 0, 0, 'c'],
  ['開く・閉じる', '開閉して止まる', 'openx', 90, .25, 0, 0, 'c', 'hold'],
  ['開く・閉じる', 'ドア（左が軸）', 'door', 75, .25, 0, 0, 'l', 'hold'],
  ['開く・閉じる', 'ドア（右が軸）', 'door', 75, .25, 0, 0, 'r', 'hold'],
  ['開く・閉じる', 'ふた（下が軸）', 'lid', 75, .25, 0, 0, 'b', 'hold'],
  ['開く・閉じる', '羽ばたき', 'wings', 50, 1, 0, 0, 'c'],
  ['開く・閉じる', '扇を開く', 'fan', 60, .25, 0, 0, 'b', 'hold'],
  ['開く・閉じる', 'パクパク', 'chomp', 40, 1, 0, 0, 'c'],
  ['弾む', 'ぷるん', 'bounce', 26, .5, 90, 1, 't'],
  ['弾む', 'ぽよん', 'jelly', 30, .75, 0, 0, 'b'],
  ['弾む', 'ぴょんぴょん', 'jump', 40, 1, 0, 0, 'b'],
  ['弾む', 'ボールのように弾む', 'ball', 70, .5, 0, 0, 'b'],
  ['弾む', 'びくっ', 'startle', 45, .25, 0, 0, 'b'],
  ['弾む', 'ぷるぷる震える', 'tremble', 5, 1, 0, 0, 'c'],
  ['形が変わる', '大きく小さく', 'scale', 20, .5, 0, 0, 'c'],
  ['形が変わる', '縦に伸び縮み', 'stretchy', 24, .5, 0, 0, 'b'],
  ['形が変わる', '横に伸び縮み', 'stretchx', 24, .5, 0, 0, 'c'],
  ['形が変わる', 'ふくらむ', 'bulge', 26, .5, 0, 0, 'c'],
  ['形が変わる', 'ねじれる', 'twist', 25, .25, 0, 0, 'c'],
  ['形が変わる', 'ノイズ', 'glitch', 20, .5, 0, 0, 'c'],
  ['生きもの', '呼吸', 'breath', 9, .25, 0, 0, 'b'],
  ['生きもの', 'まばたき', 'blink', 100, 1, 0, 0, 'e'],
  ['生きもの', '口パク', 'mouth', 45, 1, 0, 0, 'c'],
  ['生きもの', '首かしげ', 'swing', 4, .25, 0, 0, 'b'],
  ['生きもの', 'うなずく', 'nod', 14, .5, 0, 0, 'b'],
  ['生きもの', 'いやいや', 'refuse', 12, .25, 0, 0, 'b'],
  ['生きもの', 'きょろきょろ', 'peek', 14, .25, 0, 0, 'c'],
  ['生きもの', '手をふる', 'hand', 18, .25, 0, 0, 'b'],
  ['生きもの', '耳ぴくっ', 'twitch', 14, .5, 0, 0, 'b'],
  ['生きもの', '鼓動', 'heart', 16, 1, 0, 0, 'c'],
  ['自然', '炎', 'flame', 22, 1, 0, 1, 'b'],
  ['自然', '陽炎', 'haze', 4, .5, 0, 0, 'c'],
  ['自然', '水面', 'water', 7, .5, 0, 0, 'c'],
  ['自然', '波紋', 'ripple', 9, .75, 0, 0, 'c'],
  ['自然', '流れ続ける（雲・背景）', 'scroll', 0, .125, 0, 0, 'c'],
  ['回る', '回転', 'spin', 10, .25, 0, 0, 'c'],
  ['回る', 'カチカチ回転', 'spin', 10, .25, 0, 0, 'c', 'steps'],
  ['回る', 'コイン（横回り）', 'coin', 0, .5, 0, 0, 'c'],
  ['回る', '縦にくるっと', 'coiny', 0, .5, 0, 0, 'c'],
  ['光る・消える', 'じわっと明滅', 'glow', 70, .5, 0, 0, 'c'],
  ['光る・消える', '点滅', 'flash', 100, 1, 0, 0, 'c'],
  ['光る・消える', '現れて消える', 'appear', 100, .25, 0, 0, 'c'],
  ['光る・消える', '蛍光灯のちらつき', 'flicker', 60, .5, 0, 0, 'c'],
  ['止める', '動きなし', 'none', 0, .25, 0, 0, 'c'],
  ['止める', 'ここは動かさない', 'pin', 0, .25, 0, 0, 'c'],
];
const DIR_TYPES = new Set(['sway', 'wave', 'flag', 'bounce', 'float', 'peek', 'tremble', 'spin', 'slide', 'eight', 'snake', 'scroll']);
const ROOT_TYPES = new Set(['sway', 'wave', 'flag', 'bounce', 'flame', 'float', 'slide', 'none']);
const NOAMP = new Set(['none', 'pin', 'spin', 'coin', 'coiny', 'scroll']);
const LAYER_ONLY = new Set(['glow', 'flash', 'appear', 'flicker', 'scroll', 'glitch']); // 透明度やずらしで見せる動き
const DEG = new Set(['swing', 'tail', 'boat', 'twist', 'hand', 'twitch']); // 大きさを角度で持つ動き
const FREE = new Set(['spin', 'coin', 'coiny', 'door', 'lid', 'openx', 'openy', 'fan', 'wings', 'scale', 'swing', 'leaf', 'ball', 'jump', 'scroll', 'stretchx', 'stretchy']); // 四辺を止めると崩れる動き
const pinned = l => l.edge && !parts(l.m).some(q => FREE.has(q.type));
const rad = (A, g) => A / g.S * 1000 * Math.PI / 180;
const EASES = { smooth: 'なめらか', hold: '両端で止まる', quick: '両端で素早く', rush: '速く行きゆっくり戻る', steps: 'コマ撮り風' };
// 0とπで両端に来る動きは、緩急の位相を逆にする
const COS = new Set(['openx', 'openy', 'door', 'lid', 'fan', 'chomp', 'breath', 'nod', 'bulge', 'glow', 'coin', 'coiny', 'circle']);
function warp(p, e, type) {
  const k = COS.has(type) ? -1 : 1;
  return e === 'hold' ? p + k * .46 * Math.sin(2 * p) : e === 'quick' ? p - k * .4 * Math.sin(2 * p) : e === 'rush' ? p + .7 * Math.cos(p) - .7 : e === 'steps' ? Math.floor(p / TAU * 8 + 1e-6) / 8 * TAU : p;
}
const newMotion = (x, y) => ({ preset: '動きなし', type: 'none', amp: 0, cyc: 1, dir: 0, phase: 0, root: 1, ease: 'smooth', px: x, py: y, pv: 1, follow: 0, phys: 0, extra: [] });
const copyMotion = m => ({ ...m, extra: (m.extra || []).map(e => ({ ...e })) });
const parts = m => m.extra && m.extra.length ? [m, ...m.extra] : [m];
const uses = (m, t) => parts(m).some(q => q.type === t);

/* 変形量は ox, oy に入れて返す（毎フレーム数万回呼ぶため） */
let ox = 0, oy = 0;
const motionFns = {
  sway: (A, p, d) => (x, y, L, w) => { const s = A * Math.sin(p) * w; ox = d.x * s; oy = d.y * s; },
  wave: (A, p, d) => (x, y, L, w) => { const s = A * w * (Math.sin(p - L * 2.6) + .25 * Math.sin(2 * p - L * 4)); ox = d.x * s; oy = d.y * s; },
  flag: (A, p, d) => (x, y, L, w) => { const s = A * w * (.8 * Math.sin(p - L * 5.5) + .4 * Math.sin(2 * p - L * 9)); ox = d.x * s; oy = d.y * s; },
  float: (A, p, d) => (x, y, L, w) => { const s = A * Math.sin(p) * w, c = A * .3 * Math.sin(2 * p + .8) * w; ox = d.x * s - d.y * c; oy = d.y * s + d.x * c; },
  swing: (A, p, d, R, g) => rot(() => rad(A, g) * Math.sin(p)),
  tail: (A, p, d, R, g) => rot(L => rad(A, g) * L * 1.5 * Math.sin(p - L * 1.8)),
  bounce: (A, p, d) => { const u = (p / TAU % 1 + 1) % 1, k = A * Math.exp(-4 * u) * Math.sin(TAU * 3 * u); return (x, y, L, w) => { ox = d.x * k * w; oy = d.y * k * w; }; },
  jelly: (A, p, d, R) => { const k = A / R * Math.sin(p); return (x, y) => { ox = x * k * .8; oy = -y * k; }; },
  jump: (A, p, d, R) => { const h = Math.abs(Math.sin(p / 2)), k = A / R * .5 * Math.pow(1 - h, 3); return (x, y) => { ox = x * k; oy = -y * k - A * h; }; },
  tremble: (A, p, d) => { const a = A * (Math.sin(7 * p) + .6 * Math.sin(11 * p + 1)), b = A * .5 * Math.sin(9 * p + 2); return () => { ox = d.x * a - d.y * b; oy = d.y * a + d.x * b; }; },
  breath: (A, p, d, R) => { const k = A / R * (.5 - .5 * Math.cos(p)); return (x, y) => { ox = x * k * .35; oy = y * k; }; },
  heart: (A, p, d, R) => { const u = (p / TAU % 1 + 1) % 1, b = (c, s) => Math.exp(-Math.pow((u - c) / s, 2)), k = A / R * (b(.18, .06) + .6 * b(.4, .07)); return (x, y) => { ox = x * k; oy = y * k; }; },
  nod: (A, p, d, R) => { const s = .5 - .5 * Math.cos(p), k = A / R * s; return (x, y) => { ox = 0; oy = -y * k + A * .25 * s; }; },
  peek: (A, p, d) => { const u = (p / TAU % 1 + 1) % 1, s = smooth(u / .1) - 2 * smooth((u - .4) / .12) + smooth((u - .85) / .12); return () => { ox = d.x * A * s; oy = d.y * A * s; }; },
  twitch: (A, p, d, R, g) => { const u = (p / TAU % 1 + 1) % 1, a = u < .3 ? rad(A, g) * Math.sin(u / .3 * TAU * 2) * (1 - u / .3) : 0; return rot(() => a); },
  flame: (A, p) => (x, y, L, w) => { ox = A * w * (.7 * Math.sin(p + L * -6) + .4 * Math.sin(2 * p - L * 11 + 1)); oy = -A * .6 * w * (.5 + .5 * Math.sin(2 * p - L * 4)); },
  haze: (A, p, d, R) => (x, y) => { ox = A * Math.sin(p * 2 + y / R * 22); oy = A * .5 * Math.sin(p + x / R * 14); },
  water: (A, p, d, R) => (x, y) => { ox = A * (Math.sin(p + y / R * 12) + .4 * Math.sin(2 * p - y / R * 21)); oy = A * .5 * Math.sin(p + x / R * 8); },
  ripple: (A, p) => (x, y, L) => { const r = Math.hypot(x, y) || 1, s = A * Math.sin(p - L * 16) * (1 - L * .7); ox = x / r * s; oy = y / r * s; },
  twist: (A, p, d, R, g) => rot(L => rad(A, g) * Math.sin(p) * Math.pow(1 - Math.min(L, 1), 1.2) * 1.6),
  spin: (A, p, d) => rot(() => d.x < 0 ? -p : p),
  slide: (A, p, d) => { const k = A * Math.sin(p); return (x, y, L, w) => { ox = d.x * k * w; oy = d.y * k * w; }; },
  circle: (A, p) => { const a = A * Math.sin(p), b = -A * Math.cos(p); return () => { ox = a; oy = b; }; },
  eight: (A, p, d) => { const a = A * Math.sin(p), b = A * .45 * Math.sin(2 * p); return () => { ox = d.x * a - d.y * b; oy = d.y * a + d.x * b; }; },
  leaf: (A, p, d, R) => { const s = Math.sin(p), a = -s * Math.min(.5, A / R), c = Math.cos(a), n = Math.sin(a); return (x, y) => { ox = x * c - y * n - x + A * s; oy = x * n + y * c - y - A * .5 * s * s; }; },
  snake: (A, p, d, R) => (x, y) => { const s = A * Math.sin(p - (x * -d.y + y * d.x) / R * 5); ox = d.x * s; oy = d.y * s; },
  lean: (A, p, d, R) => { const k = A / R * Math.sin(p); return (x, y) => { ox = -y * k; oy = 0; }; },
  boat: (A, p, d, R, g) => { const a = rad(A, g) * Math.sin(p), c = Math.cos(a), n = Math.sin(a), h = A * 1.6 * Math.sin(2 * p + 1); return (x, y) => { ox = x * c - y * n - x; oy = x * n + y * c - y + h; }; },
  openx: (A, p, d, R, g) => { const k = Math.min(.97, A / g.S * 10) * (.5 - .5 * Math.cos(p)); return x => { ox = -x * k; oy = 0; }; },
  openy: (A, p, d, R, g) => { const k = Math.min(.97, A / g.S * 10) * (.5 - .5 * Math.cos(p)); return (x, y) => { ox = 0; oy = -y * k; }; },
  door: (A, p, d, R, g) => { const a = Math.min(1, A / g.S * 10) * 1.5 * (.5 - .5 * Math.cos(p)), c = Math.cos(a) - 1, n = Math.sin(a) * .3 / R; return (x, y) => { ox = x * c; oy = y * Math.abs(x) * n; }; },
  lid: (A, p, d, R, g) => { const a = Math.min(1, A / g.S * 10) * 1.5 * (.5 - .5 * Math.cos(p)), c = Math.cos(a) - 1, n = Math.sin(a) * .3 / R; return (x, y) => { oy = y * c; ox = x * Math.abs(y) * n; }; },
  wings: (A, p, d, R, g) => { const a = Math.min(1, A / g.S * 10) * 1.1 * Math.sin(p), c = Math.cos(a) - 1, n = Math.sin(a) * .7; return x => { ox = x * c; oy = -Math.abs(x) * n; }; },
  fan: (A, p, d, R, g) => { const k = Math.min(.95, A / g.S * 10) * (.5 - .5 * Math.cos(p)); return (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(x, -y) * (1 - k); ox = Math.sin(a) * r - x; oy = -Math.cos(a) * r - y; }; },
  chomp: (A, p, d, R) => { const k = A * (.5 - .5 * Math.cos(p)); return (x, y) => { ox = 0; oy = Math.tanh(y / R * 7) * k; }; },
  ball: (A, p, d, R, g) => { // つぶれ方は、着地の前後で同じ値にそろえる
    const u = frac(p), i = u < .5 ? 0 : u < .8 ? 1 : 2, v = [u / .5, (u - .5) / .3, (u - .8) / .2][i], b = 4 * v * (1 - v), h = b * [1, .36, .14][i], w = mix([.24, .15, .09][i], [.15, .09, .24][i], v);
    const k = Math.min(1.2, A / g.S * 14) * w * Math.pow(1 - Math.min(1, b), 4); return (x, y) => { ox = x * k; oy = -y * k - A * h; }; },
  startle: (A, p, d, R) => { const u = frac(p), h = u < .35 ? Math.exp(-u * 9) * Math.sin(Math.min(1, u * 12) * Math.PI / 2) * (1 - smooth(u / .35)) : 0, j = h * Math.sin(u * 160) * A * .15; return (x, y) => { ox = j - x * h * A / R * .4; oy = y * h * A / R * .5 - h * A * .6; }; },
  scale: (A, p, d, R) => { const k = A / R * Math.sin(p); return (x, y) => { ox = x * k; oy = y * k; }; },
  stretchx: (A, p, d, R) => { const k = A / R * Math.sin(p); return x => { ox = x * k; oy = 0; }; },
  stretchy: (A, p, d, R) => { const k = A / R * Math.sin(p); return (x, y) => { ox = 0; oy = y * k; }; },
  bulge: (A, p, d, R) => { const k = A / R * 2.4 * (.5 - .5 * Math.cos(p)); return (x, y, L) => { const s = k * Math.pow(Math.max(0, 1 - L * L), 2); ox = x * s; oy = y * s; }; },
  glitch: (A, p, d, R) => { const f = Math.floor(frac(p) * 12), on = [0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0][f]; return (x, y) => { const h = Math.sin(Math.floor(y / R * 9) * 91.7 + f * 37.3) * 43758.5; ox = on ? A * ((h - Math.floor(h)) * 2 - 1) : 0; oy = 0; }; },
  refuse: (A, p) => { const u = frac(p), s = u < .6 ? Math.sin(u / .6 * TAU * 3) * Math.sin(u / .6 * Math.PI) : 0; return (x, y, L) => { ox = A * s * Math.min(1, L * 1.6); oy = 0; }; },
  hand: (A, p, d, R, g) => { const u = frac(p), a = u < .7 ? rad(A, g) * Math.sin(u / .7 * TAU * 3) * Math.sin(u / .7 * Math.PI) : 0; return rot(() => a); },
  coin: (A, p) => { const c = Math.cos(p) - 1; return x => { ox = x * c; oy = 0; }; },
  coiny: (A, p) => { const c = Math.cos(p) - 1; return (x, y) => { ox = 0; oy = y * c; }; },
  blink: (A, p, d, R, g) => { const k = (1 - g.eye) * Math.min(.93, A / g.S * 9.3); return (x, y) => { ox = 0; oy = -y * k; }; },
  mouth: (A, p, d, R, g) => { const k = g.talk ? clamp(A / g.S * 20 * (g.mouth * 1.7 - .8), -.85, 1.5) : 0; return (x, y) => { ox = -x * k * .15; oy = y * k; }; },
};
const frac = p => (p / TAU % 1 + 1) % 1;
function rot(f) { return (x, y, L) => { const a = f(L), c = Math.cos(a), s = Math.sin(a); ox = x * c - y * s - x; oy = x * s + y * c - y; }; }

const SPIN = { x: 0, y: 0, vx: 0, vy: 0, gx: 0, gy: 0, hx: 0, hy: 0, lx: 0, ly: 0 };
const phaseOf = (q, g) => TAU * (q.cyc * g.t / g.T + q.phase / 100);
/* 明滅する動きの不透明度と、流れ続ける動きのずれ */
function lightOf(m, g) {
  let o = 1;
  for (const q of parts(m)) {
    const p = warp(phaseOf(q, g), q.ease, q.type), u = frac(p), k = Math.min(1, q.amp / 100 * (g.pw ?? 1));
    if (q.type === 'glow') o *= 1 - k * (.5 - .5 * Math.cos(p)); else if (q.type === 'flash') o *= u < .5 ? 1 : 1 - k;
    else if (q.type === 'appear') o *= 1 - k * (1 - smooth(u / .25) * (1 - smooth((u - .65) / .25)));
    else if (q.type === 'flicker') o *= 1 - k * [0, 1, 0, 0, .6, 0, 0, 0, 0, 1, .3, 0, 0, 0, 0, 0][Math.floor(u * 16)];
  }
  return o;
}
function slideOf(m, g) { let x = 0, y = 0; for (const q of parts(m)) if (q.type === 'scroll') { const u = frac(phaseOf(q, g)), a = Math.round(q.dir / 90) * 90 * Math.PI / 180; x -= Math.round(Math.cos(a)) * u; y -= Math.round(Math.sin(a)) * u; } return [x, y]; }

/* 動き1つ分の変形関数を作る。何も動かないときは null */
function prep(m, R, g, st) {
  const S = g.S, fs = [];
  for (const q of parts(m)) {
    const mk = motionFns[q.type]; if (!mk || q.type === 'glitch' && !g.tile) continue; const a = q.dir * Math.PI / 180;
    fs.push([mk(q.amp / 1000 * S * (q.type === 'blink' || q.type === 'mouth' ? 1 : g.pw), warp(phaseOf(q, g), q.ease, q.type), { x: Math.cos(a), y: Math.sin(a) }, R, g), q.root, q === m || q.px === undefined ? 0 : m.px - q.px, q === m || q.py === undefined ? 0 : m.py - q.py]);
  }
  const base = fs.length > 0;
  const F = m.follow / 1000 * S, fx = g.fx * F, fy = g.fy * F * .7;
  const s = st || SPIN, k = m.phys / 45, sx = s.lx * k + s.gx, sy = s.ly * k + s.gy;
  if (!base && !fx && !fy && Math.abs(sx) + Math.abs(sy) < .01) return null;
  const { px, py, root } = m;
  return (x, y) => {
    const rx = x - px, ry = y - py, L = Math.sqrt(rx * rx + ry * ry) / R, w = root ? smooth(L) : 1;
    let ax = 0, ay = 0;
    for (let i = 0; i < fs.length; i++) { const f = fs[i], u = rx + f[2], v = ry + f[3], l = f[2] || f[3] ? Math.sqrt(u * u + v * v) / R : L; f[0](u, v, l, f[1] ? smooth(l) : 1); ax += ox; ay += oy; } // 重ねた動きは足し合わせる
    const c = 1 - .3 * Math.min(L * L, 1);
    ox = ax + fx * c + sx * w; oy = ay + fy * c + sy * w;
  };
}

/* ---- マスク ---- */
const maskInfo = new WeakMap();
function maskBox(mask, mw, mh) {
  let q = maskInfo.get(mask);
  if (q && q.box !== undefined) return q.box;
  let x0 = mw, y0 = mh, x1 = -1, y1 = -1;
  for (let y = 0, i = 0; y < mh; y++) for (let x = 0; x < mw; x++, i++) if (mask[i] > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const box = x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  maskInfo.set(mask, { ...(q || {}), box });
  return box;
}
function blurred(mask, mw, mh, feather) {
  const q = maskInfo.get(mask) || {};
  if (q.f === feather && q.blur) return q.blur;
  let a = Float32Array.from(mask, v => v / 255), b = new Float32Array(a.length);
  const r = Math.round(feather / 100 * .1 * Math.max(mw, mh));
  const pass = (s, d, n, m, st, ln) => { // 箱ぼかし1方向
    for (let j = 0; j < m; j++) {
      const o = j * ln; let sum = s[o] * r;
      for (let i = 0; i <= r; i++) sum += s[o + Math.min(i, n - 1) * st];
      for (let i = 0; i < n; i++) { d[o + i * st] = sum / (2 * r + 1); sum += s[o + Math.min(i + r + 1, n - 1) * st] - s[o + Math.max(i - r, 0) * st]; }
    }
  };
  if (r > 0) for (let k = 0; k < 2; k++) { pass(a, b, mw, mh, 1, mw); pass(b, a, mh, mw, mw, 1); }
  maskInfo.set(mask, { ...q, f: feather, blur: a });
  return a;
}
const lw = l => l.c.width * l.k, lh = l => l.c.height * l.k;
function layerBox(l) { return { x0: l.x, y0: l.y, x1: l.x + lw(l), y1: l.y + lh(l) }; }
function regionBox(l, r) {
  const b = maskBox(r.mask, r.mw, r.mh); if (!b) return layerBox(l);
  const sx = lw(l) / r.mw, sy = lh(l) / r.mh;
  return { x0: l.x + b.x0 * sx, y0: l.y + b.y0 * sy, x1: l.x + b.x1 * sx, y1: l.y + b.y1 * sy };
}
const reach = (m, b) => Math.max(8, Math.hypot(Math.max(Math.abs(m.px - b.x0), Math.abs(m.px - b.x1)), Math.max(Math.abs(m.py - b.y0), Math.abs(m.py - b.y1))));

/* ---- メッシュ ---- */
const meshes = new WeakMap();
function meshOf(l, D) {
  const S = Math.max(D.w, D.h), cell = S / (l.regions.length ? 96 : 44), w = lw(l), h = lh(l);
  const nx = clamp(Math.ceil(w / cell), 10, 110), ny = clamp(Math.ceil(h / cell), 10, 110), key = [nx, ny, l.x, l.y, w, h, D.w, D.h].join();
  let q = meshes.get(l.c);
  if (q && q.key === key) return q;
  const n = (nx + 1) * (ny + 1), rest = new Float32Array(n * 2), uv = new Float32Array(n * 2), edge = new Float32Array(n * 2), idx = new Uint16Array(nx * ny * 6);
  for (let j = 0, i = 0; j <= ny; j++) for (let k = 0; k <= nx; k++, i += 2) {
    const u = k / nx, v = j / ny; uv[i] = u; uv[i + 1] = v; rest[i] = l.x + u * w; rest[i + 1] = l.y + v * h;
    edge[i] = smooth(Math.min(u, 1 - u) / .07); edge[i + 1] = smooth(Math.min(v, 1 - v) / .07);
  }
  for (let j = 0, i = 0; j < ny; j++) for (let k = 0; k < nx; k++) { const a = j * (nx + 1) + k, b = a + nx + 1; idx.set([a, a + 1, b, b, a + 1, b + 1], i); i += 6; }
  q = { key, n, rest, uv, edge, idx, out: new Float32Array(n * 2), w: new WeakMap(), ver: (q ? q.ver : 0) + 1 };
  meshes.set(l.c, q); return q;
}
function weights(q, r) {
  const lid = uses(r.m, 'blink') || uses(r.m, 'mouth'), o = q.w.get(r.mask); if (o && o.f === r.feather && o.lid === lid) return o.a;
  const b = blurred(r.mask, r.mw, r.mh, r.feather), a = new Float32Array(q.n);
  for (let i = 0; i < q.n; i++) {
    const x = clamp(q.uv[i * 2] * r.mw - .5, 0, r.mw - 1), y = clamp(q.uv[i * 2 + 1] * r.mh - .5, 0, r.mh - 1), x0 = x | 0, y0 = y | 0, x1 = Math.min(x0 + 1, r.mw - 1), y1 = Math.min(y0 + 1, r.mh - 1), fx = x - x0, fy = y - y0;
    a[i] = mix(mix(b[y0 * r.mw + x0], b[y0 * r.mw + x1], fx), mix(b[y1 * r.mw + x0], b[y1 * r.mw + x1], fx), fy);
  }
  if (lid) for (let i = 0; i < q.n; i++) a[i] = Math.min(1, a[i] * 2.4); // 目と口は輪郭まで一緒に動かし、外側の肌を伸ばす
  q.w.set(r.mask, { f: r.feather, lid, a }); return a;
}

/* ---- 時間・物理 ---- */
function eyeAt(t, sc) {
  const T = sc.T, n = sc.blink; let v = 1;
  for (let i = 0; i < n; i++) {
    let d = ((t % T) + T) % T - T * (i + .55 + (i % 2 ? .13 : 0)) / n; if (d < -T / 2) d += T; if (d > T / 2) d -= T;
    if (d > -.08 && d <= 0) v = Math.min(v, -d / .08); else if (d > 0 && d < .05) v = 0; else if (d >= .05 && d < .2) v = Math.min(v, smooth((d - .05) / .15));
  }
  return v;
}
function mouthAt(t, sc) {
  if (!sc.talk) return 0;
  const u = t / sc.T, k = Math.max(1, Math.round(4.5 * sc.T)), g = Math.max(1, Math.round(sc.T / 2.5));
  return clamp(Math.max(0, .55 + .5 * Math.sin(TAU * k * u) + .25 * Math.sin(TAU * (k + 3) * u)) * smooth(Math.sin(TAU * g * u) * 1.6 + 1.1), 0, 1);
}
function lookAt(t, sc) {
  if (!sc.look) return [0, 0];
  const p = TAU * Math.max(1, Math.round(sc.T / 5)) * t / sc.T;
  return [Math.sin(p) * .85, Math.sin(2 * p + .6) * .5];
}
const newSim = () => ({ s: new Map(), fx: 0, fy: 0, grab: null });
function globals(D, t, sim) { return { t, T: D.scene.T, S: Math.max(D.w, D.h), eye: eyeAt(t, D.scene), mouth: mouthAt(t, D.scene), talk: D.scene.talk, fx: sim.fx, fy: sim.fy, pw: (D.scene.power ?? 100) / 100 }; }
function pose(D, t, sim) {
  const g = globals(D, t, sim), P = new Map();
  for (const l of D.layers) P.set(l.id, { l, g, L: sim.solo && sim.solo !== l.id ? null : prep(l.m, reach(l.m, layerBox(l)), g, sim.s.get(l.id)) });
  P.g = g; return P;
}
function up(P, l, x, y) { // 親の動きを順にかける
  let q = P.get(l.parent), n = 0;
  while (q && n++ < 20) { if (q.L) { q.L(x, y); x += ox; y += oy; } q = P.get(q.l.parent); }
  return [x, y];
}
function stepSim(D, sim, t, dt) {
  const P = pose(D, t, sim), S = P.g.S, lim = S * .16;
  const one = (id, m, l, region) => {
    const grab = sim.grab && sim.grab.id === id;
    let s = sim.s.get(id);
    if (!s) { if (!m.phys && !grab) return; s = { ...SPIN, first: 1 }; sim.s.set(id, s); }
    const F = m.follow / 1000 * S; let x = m.px + sim.fx * F, y = m.py + sim.fy * F * .7;
    if (region) { const q = P.get(l.id); if (q.L) { q.L(x, y); x += ox; y += oy; } }
    [x, y] = up(P, l, x, y); x -= m.px; y -= m.py;
    if (s.first) { s.x = x; s.y = y; s.first = 0; }
    const w = 9.5, c = 2 * .17 * w;
    s.vx += (w * w * (x - s.x) - c * s.vx) * dt; s.vy += (w * w * (y - s.y) - c * s.vy) * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    s.lx = clamp(s.x - x, -lim, lim); s.ly = clamp(s.y - y, -lim, lim);
    if (grab) { s.gx = mix(s.gx, sim.grab.x, .35); s.gy = mix(s.gy, sim.grab.y, .35); s.hx = s.hy = 0; }
    else { const h = 15, e = 2 * .13 * h; s.hx += (-h * h * s.gx - e * s.hx) * dt; s.hy += (-h * h * s.gy - e * s.hy) * dt; s.gx += s.hx * dt; s.gy += s.hy * dt; }
  };
  for (const l of D.layers) { one(l.id, l.m, l, 0); for (const r of l.regions) one(r.id, r.m, l, 1); }
}
function deform(D, l, P, sim) {
  const q = meshOf(l, D), { rest, out, n, edge } = q; if (!P) return rest;
  const me = P.get(l.id), regs = [], pins = [], hold = pinned(l);
  for (const r of l.regions) {
    if (r.vis === false || sim.solo && sim.solo !== r.id && r.m.type !== 'pin') continue;
    if (r.m.type === 'pin') { pins.push(weights(q, r)); continue; }
    const f = prep(r.m, reach(r.m, regionBox(l, r)), P.g, sim.s.get(r.id)); if (f) regs.push([f, weights(q, r)]);
  }
  const chain = []; let p = P.get(l.parent), k = 0;
  while (p && k++ < 20) { if (p.L) chain.push(p.L); p = P.get(p.l.parent); }
  if (!me.L && !regs.length && !chain.length) return rest;
  for (let i = 0; i < n; i++) {
    const x = rest[i * 2], y = rest[i * 2 + 1]; let dx = 0, dy = 0;
    if (me.L) { me.L(x, y); dx = ox; dy = oy; }
    for (const [f, w] of regs) if (w[i] > .002) { f(x, y); dx += ox * w[i]; dy += oy * w[i]; }
    for (const w of pins) { dx *= 1 - w[i]; dy *= 1 - w[i]; }
    let X = x + dx, Y = y + dy;
    for (const f of chain) { f(X, Y); X += ox; Y += oy; }
    if (hold) { X = x + (X - x) * edge[i * 2]; Y = y + (Y - y) * edge[i * 2 + 1]; }
    out[i * 2] = X; out[i * 2 + 1] = Y;
  }
  return out;
}

/* ---- WebGL ---- */
const GL = (() => {
  const cv = mkCanvas(16, 16), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 p; in vec2 uv; uniform vec3 v; uniform vec2 res, off; out vec2 q;
void main(){ vec2 s=(p*v.x+v.yz)/res*2.-1.; gl_Position=vec4(s.x,-s.y,0,1); q=uv+off; }`));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; in vec2 q; uniform sampler2D t,m; uniform float op; uniform bool clip; uniform vec3 nz; out vec4 o;
float h(float a){ return fract(sin(a*91.7+nz.y*37.3)*43758.5)*2.-1.; }
void main(){ vec2 c=q; if(nz.x>0.){ float b=floor(q.y*nz.z); c.x+=nz.x*h(b)*step(.1,h(b+50.)); if(c.x<0.||c.x>1.) discard; } o=texture(t,c)*op; if(clip) o*=texelFetch(m,ivec2(gl_FragCoord.xy),0).a; }`));
  gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'uv'); gl.linkProgram(pr); gl.useProgram(pr);
  const U = {}; for (const n of ['v', 'res', 'off', 't', 'm', 'op', 'clip', 'nz']) U[n] = gl.getUniformLocation(pr, n);
  gl.uniform1i(U.t, 0); gl.uniform1i(U.m, 1);
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
  const pos = gl.createBuffer(), fbo = gl.createFramebuffer(), ftex = gl.createTexture();
  const texs = new WeakMap(), bufs = new WeakMap();
  const param = (...a) => a.forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  const size = (w, h) => {
    if (cv.width >= w && cv.height >= h) return;
    cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ftex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    param([gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ftex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  const tex = c => {
    let t = texs.get(c); gl.activeTexture(gl.TEXTURE0);
    if (t) { gl.bindTexture(gl.TEXTURE_2D, t); return; }
    t = gl.createTexture(); texs.set(c, t); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    param([gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]);
  };
  const buf = (l, q) => {
    let b = bufs.get(q); if (b) return b;
    b = { uv: gl.createBuffer(), ix: gl.createBuffer() }; bufs.set(q, b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.uv); gl.bufferData(gl.ARRAY_BUFFER, q.uv, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.idx, gl.STATIC_DRAW); return b;
  };
  const shown = (l, g) => l.vis && (!g || l.show === 'always' || (l.show === 'open' ? g.eye >= .4 : l.show === 'closed' ? g.eye < .4 : l.show === 'mopen' ? g.mouth >= .35 : g.mouth < .35));
  /* D を view(s,tx,ty) の位置で W×H に描き、cv の左上に置く。P が null なら元の姿勢 */
  function render(D, W, H, view, P, sim) {
    size(W, H); gl.viewport(0, cv.height - H, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cv.height - H, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    gl.uniform3f(U.v, view.s, view.tx, view.ty); gl.uniform2f(U.res, W, H);
    const draw = (l, clip) => {
      const pts = deform(D, l, P, sim), q = meshes.get(l.c), b = buf(l, q); tex(l.c);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.uv); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, pos); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ix); const g = P && P.g, off = g ? slideOf(l.m, g) : [0, 0], wr = off[0] || off[1] ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.activeTexture(gl.TEXTURE0); param([gl.TEXTURE_WRAP_S, wr], [gl.TEXTURE_WRAP_T, wr]); gl.uniform2f(U.off, ...off); const gz = g && parts(l.m).find(k => k.type === 'glitch'), fr = gz ? Math.floor(frac(phaseOf(gz, g)) * 12) : 0; gl.uniform3f(U.nz, gz && [0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0][fr] ? gz.amp / 1000 * g.S * g.pw / lw(l) : 0, fr, 14); gl.uniform1f(U.op, g ? l.op * lightOf(l.m, g) : l.op); gl.uniform1i(U.clip, clip ? 1 : 0);
      gl.drawElements(gl.TRIANGLES, q.idx.length, gl.UNSIGNED_SHORT, 0);
    };
    let base = null;
    D.layers.forEach((l, i) => {
      const vis = shown(l, P && P.g);
      if (!l.clip) base = vis ? l : null;
      if (!vis || (l.clip && !base)) return;
      if (!l.clip && D.layers[i + 1] && D.layers[i + 1].clip) {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); draw(l, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ftex);
      }
      const A = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA];
      if (l.blend === 'multiply') { // 透明な所では元の色のまま残るよう、2回に分けて重ねる
        gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); draw(l, l.clip); gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, ...A);
      }
      else if (l.blend === 'screen') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, ...A);
      else if (l.blend === 'add') gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      else gl.blendFunc(...A);
      draw(l, l.clip);
    });
    return cv;
  }
  return { render, cv, max: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
})();

/* ---- 画面（構図・カメラ・粒） ---- */
const ASPECTS = { free: 0, '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': .8 };
function frameOf(D) {
  const a = ASPECTS[D.scene.aspect]; if (!a) return { w: D.w, h: D.h, s: 1 };
  const wide = a > D.w / D.h, cover = D.scene.fit === 'cover';
  return wide === cover ? { w: D.w, h: D.w / a, s: 1 } : { w: D.h * a, h: D.h, s: 1 };
}
function camAt(D, t) {
  const c = D.scene.cam, a = D.scene.camAmt / 100 * .3, u = t / D.scene.T, p = TAU * u, k = 1 + a;
  if (c === 'zoom') return [1 + a * (.5 - .5 * Math.cos(p)), 0, 0];
  if (c === 'zoomin') return [1 + a * smooth(((u % 1) + 1) % 1), 0, 0];
  if (c === 'pan') return [k, Math.sin(p) * a / 2, 0];
  if (c === 'tilt') return [k, 0, Math.sin(p) * a / 2];
  if (c === 'drift') return [k, Math.sin(p) * a * .4, Math.sin(2 * p + 1) * a * .25];
  if (c === 'shake') return [k, (Math.sin(p * 9) + Math.sin(p * 14 + 1)) * a * .12, (Math.sin(p * 11 + 2) + Math.sin(p * 17)) * a * .12];
  return [1, 0, 0];
}
const FX = { none: 'なし', snow: '雪', petal: '花びら', light: '光の粒', rain: '雨', ember: '火の粉', bubble: '泡' };
function drawFx(ctx, W, H, D, t) {
  const f = D.scene.fx; if (f === 'none') return;
  const n = Math.round(D.scene.fxAmt * ({ rain: 2.4, snow: 1.6 }[f] || .8)), M = Math.max(W, H), T = D.scene.T; let s = 7;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const rate = { snow: .12, petal: .16, light: .06, rain: 1.5, ember: .22, bubble: .12 }[f], rise = f === 'light' || f === 'ember' || f === 'bubble';
  ctx.save();
  for (let i = 0; i < n; i++) {
    const x0 = r(), y0 = r(), z = .4 + r() * .6, q = r(), k = Math.max(1, Math.round(rate * T * (.6 + z))), v = ((y0 + k * t / T) % 1 + 1) % 1;
    const sw = Math.sin(TAU * (Math.max(1, Math.round(T * .3)) * t / T + q)), y = (rise ? 1.08 - v * 1.16 : v * 1.16 - .08) * H, fade = rise ? Math.sin(Math.PI * v) : 1;
    let x = (x0 * 1.1 - .05) * W + sw * M * .018;
    ctx.globalAlpha = fade * (.45 + z * .5);
    if (f === 'rain') { x = ((x0 * 1.3 - v * .12) * W); ctx.strokeStyle = '#dcebf5'; ctx.globalAlpha = .25 + z * .3; ctx.lineWidth = M * .0014 * z + .4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - M * .006, y + M * .05 * z); ctx.stroke(); continue; }
    const R = M * { snow: .006, petal: .011, light: .011, ember: .0035, bubble: .012 }[f] * z;
    if (f === 'petal') { ctx.fillStyle = q > .5 ? '#ffc4d3' : '#ffdfe6'; ctx.beginPath(); ctx.ellipse(x, y, R, R * (.25 + .5 * Math.abs(Math.cos(TAU * (k * t / T + q)))), TAU * q + sw * .8, 0, TAU); ctx.fill(); }
    else if (f === 'light' || f === 'ember') { const c = f === 'light' ? '255,240,190' : '255,140,50', g = ctx.createRadialGradient(x, y, 0, x, y, R * 2.2); g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(.3, `rgba(${c},.55)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - R * 2.2, y - R * 2.2, R * 4.4, R * 4.4); }
    else if (f === 'bubble') { ctx.strokeStyle = '#eefaff'; ctx.lineWidth = Math.max(1, R * .14); ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, R * .65, 3.4, 4.4); ctx.stroke(); }
    else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}
/* 1コマを ctx の (X,Y,W,H) に描く */
function drawFrame(ctx, X, Y, W, H, D, t, sim, bg) {
  X = Math.round(X); Y = Math.round(Y); W = Math.round(W); H = Math.round(H);
  // 拡大して画面からはみ出すときは、見えるところだけ描く
  const x0 = Math.max(0, X), y0 = Math.max(0, Y), vw = Math.min(ctx.canvas.width, X + W) - x0, vh = Math.min(ctx.canvas.height, Y + H) - y0; if (vw < 1 || vh < 1) return;
  const f = frameOf(D), k = Math.max(W / f.w, H / f.h), [z, cx, cy] = camAt(D, t), s = k * z;
  const cv = GL.render(D, vw, vh, { s, tx: W / 2 - D.w / 2 * s + cx * W + X - x0, ty: H / 2 - D.h / 2 * s + cy * H + Y - y0 }, pose(D, t, sim), sim);
  ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip();
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(X, Y, W, H); }
  ctx.drawImage(cv, 0, 0, vw, vh, x0, y0, vw, vh); ctx.translate(X, Y); drawFx(ctx, W, H, D, t); ctx.restore();
}
