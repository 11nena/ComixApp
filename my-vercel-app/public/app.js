'use strict';
/* Comix Maker – all client side. Units inside the editor are millimetres (origin = top-left of the TRIM box). */
const SIZES = { 'A4': [210, 297], 'A5': [148, 210], 'A6': [105, 148], 'B5': [176, 250], 'US Comic': [168, 258], 'US Letter': [215.9, 279.4], 'A4 landscape': [297, 210], 'Square 200': [200, 200] };
const PT = 25.4 / 72; // mm per pt
const FONTS = ['Bangers', 'Anton', 'Oswald', 'Comic Neue', 'Patrick Hand', 'Fredoka'];
const SWATCHES = ['#ffffff', '#fff3b0', '#9fe3d3', '#ffb8a8', '#9ad0f5', '#f9a8c9', '#ffe14d', '#111111'];
const LAYOUTS = { // rows: [heightWeight, [cellWidthWeights]]
  'Full page': [[1, [1]]],
  '2 rows': [[1, [1]], [1, [1]]],
  '3 rows': [[1, [1]], [1, [1]], [1, [1]]],
  '2 × 2': [[1, [1, 1]], [1, [1, 1]]],
  '2 × 3': [[1, [1, 1]], [1, [1, 1]], [1, [1, 1]]],
  '3 × 3': [[1, [1, 1, 1]], [1, [1, 1, 1]], [1, [1, 1, 1]]],
  'Hero + 3': [[2, [1]], [1, [1, 1, 1]]],
  'Wide + 2': [[1.3, [1]], [1, [1, 1]]],
  'Mosaic': [[1, [1, 2]], [1, [2, 1]], [1, [1, 1, 1]]],
  'Photo wall': [[1.2, [1, 1, 1]], [1.4, [1, 2, 1]], [1.2, [1, 1, 1]]],
  'Strip + 4': [[1, [1]], [1.2, [1, 1]], [1.2, [1, 1]]],
  'Big middle': [[1, [1, 1]], [1.6, [1]], [1, [1, 1]]],
};
const STYLES = {
  speech:  { label: 'Speech',  w: 60, h: 32, fill: '#ffffff', font: 'Oswald', bold: true, size: 13, inset: [0.14, 0.17], text: 'Hello!' },
  thought: { label: 'Thought', w: 58, h: 34, fill: '#ffffff', font: 'Comic Neue', bold: true, size: 12, inset: [0.16, 0.2], text: 'Hmm…' },
  shout:   { label: 'Shout',   w: 60, h: 44, fill: '#ffe14d', font: 'Bangers', size: 22, inset: [0.2, 0.24], text: 'WOW!' },
  burst:   { label: 'Price / badge', w: 38, h: 30, fill: '#111111', color: '#ffffff', stroke: '#ffe14d', font: 'Anton', size: 20, inset: [0.17, 0.2], text: '3.49' },
  cloud:   { label: 'Cloud',   w: 34, h: 24, fill: '#ffe14d', font: 'Bangers', size: 22, inset: [0.15, 0.2], text: '#1' },
  star:    { label: 'Star',    w: 24, h: 24, fill: '#ffe14d', font: 'Bangers', size: 12, inset: [0.28, 0.3], text: '' },
  flower:  { label: 'Flower',  w: 30, h: 30, fill: '#ec008c', stroke: '#ffe14d', font: 'Bangers', size: 12, inset: [0.26, 0.26], text: '' },
  round:   { label: 'Rounded', w: 56, h: 22, fill: '#ffffff', font: 'Patrick Hand', size: 12, inset: [0.05, 0.08], text: 'Text' },
  rect:    { label: 'Box',     w: 56, h: 20, fill: '#ffffff', font: 'Comic Neue', bold: true, size: 10, inset: [0.04, 0.08], text: 'Text' },
  caption: { label: 'Caption', w: 70, h: 12, fill: '#fff3b0', font: 'Oswald', bold: true, size: 8, align: 'left', upper: false, inset: [0.03, 0.1], text: 'Caption text' },
  plain:   { label: 'Big title text', w: 150, h: 40, fill: '#ffffff', color: '#ffd60a', font: 'Bangers', size: 60, tsw: 0.9, inset: [0, 0], text: 'TITLE' },
};

const state = { size: 'A4', bleed: 3, title: 'my_comic', margin: 8, gutter: 3, layout: 'Mosaic', images: {}, pages: [], cur: 0, sel: null, zoom: 1 };
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const sz = () => { const [w, h] = SIZES[state.size]; return { w, h }; };
const page = () => state.pages[state.cur];
const selItem = () => page()?.items.find(i => i.id === state.sel) || null;
function toast(msg, ms = 2400) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------------- history ---------------- */
const hist = { stack: [], idx: -1 };
function snapshot() { return JSON.stringify({ pages: state.pages, cur: state.cur }); }
function commit() {
  const s = snapshot();
  if (hist.stack[hist.idx] === s) return;
  hist.stack = hist.stack.slice(0, hist.idx + 1); hist.stack.push(s);
  if (hist.stack.length > 60) hist.stack.shift();
  hist.idx = hist.stack.length - 1;
}
let ct; function schedCommit() { clearTimeout(ct); ct = setTimeout(commit, 400); }
function undo() {
  clearTimeout(ct); commit();
  if (hist.idx <= 0) return;
  hist.idx--; const o = JSON.parse(hist.stack[hist.idx]);
  state.pages = o.pages; state.cur = Math.min(o.cur, o.pages.length - 1); state.sel = null; refreshAll();
}

/* ---------------- items ---------------- */
function newPhoto(x, y, w, h, imgId = null) {
  return { id: uid(), type: 'photo', x, y, w, h, imgId, zoom: 1, ox: 0, oy: 0, border: 0.8, borderColor: '#111111', filter: 'none', fill: '#e6e6ea', angL: 0, angR: 0, angT: 0, angB: 0 };
}
function newBubble(style, x, y, extra = {}) {
  const d = STYLES[style];
  const it = {
    id: uid(), type: 'bubble', style, x, y, w: d.w, h: d.h, text: d.text, fill: d.fill, stroke: d.stroke || '#111111', lw: 0.8,
    color: d.color || '#111111', font: d.font, bold: !!d.bold, size: d.size, align: d.align || 'center', upper: d.upper ?? true,
    tstroke: '#111111', tsw: d.tsw || 0,
  };
  Object.assign(it, extra);
  if (style === 'speech' || style === 'thought') { it.tx = it.tx ?? it.x + it.w * 0.3; it.ty = it.ty ?? it.y + it.h + 12; }
  return it;
}
function newPage(bg = '#ffffff') { return { id: uid(), bg, items: [] }; }

/* Linked frames: page.grid = {rows:[{h, cells:[{w, id}]}], m, g, full}. Weights -> geometry via reflow(). */
function applyLayout(pg, name) {
  const rows = LAYOUTS[name], old = pg.items.filter(i => i.type === 'photo'), rest = pg.items.filter(i => i.type !== 'photo');
  const photos = [], grid = { rows: [], m: +state.margin, g: +state.gutter, full: name === 'Full page' };
  let k = 0;
  for (const [rh, cells] of rows) {
    const row = { h: rh, cells: [] };
    for (const cw of cells) {
      const o = old[k++], p = newPhoto(0, 0, 10, 10, o?.imgId || null);
      if (o) Object.assign(p, { zoom: o.zoom, filter: o.filter, border: o.border, borderColor: o.borderColor, fill: o.fill, ox: o.ox, oy: o.oy });
      if (grid.full) p.border = 0;
      photos.push(p); row.cells.push({ w: cw, id: p.id });
    }
    grid.rows.push(row);
  }
  pg.items = photos.concat(rest); pg.grid = grid; reflow(pg);
}
const cellOf = (pg, id) => { if (!pg.grid) return null; for (let r = 0; r < pg.grid.rows.length; r++) { const c = pg.grid.rows[r].cells.findIndex(x => x.id === id); if (c >= 0) return { r, c }; } return null; };
const isLinked = (pg, it) => !!cellOf(pg, it.id);
function reflow(pg) {
  const g = pg.grid; if (!g) return;
  g.rows.forEach(r => { r.cells = r.cells.filter(c => pg.items.some(i => i.id === c.id)); }); g.rows = g.rows.filter(r => r.cells.length);
  if (!g.rows.length) { pg.grid = null; return; }
  const { w, h } = sz(), b = state.bleed, m = g.full ? -b : g.m, gap = g.full ? 0 : g.g;
  const availH = h - 2 * m - gap * (g.rows.length - 1), sumH = g.rows.reduce((a, r) => a + r.h, 0); let y = m;
  for (const r of g.rows) {
    const rh = availH * r.h / sumH, availW = w - 2 * m - gap * (r.cells.length - 1), sumW = r.cells.reduce((a, c) => a + c.w, 0); let x = m;
    for (const c of r.cells) { const it = pg.items.find(i => i.id === c.id), cw = availW * c.w / sumW; Object.assign(it, { x, y, w: cw, h: rh }); x += cw + gap; }
    y += rh + gap;
  }
}
function unlinkItem(pg, it) { const p = cellOf(pg, it.id); if (!p) return; const snap = { x: it.x, y: it.y, w: it.w, h: it.h }; pg.grid.rows[p.r].cells.splice(p.c, 1); reflow(pg); Object.assign(it, snap); }
function linkItem(pg, it) {
  if (cellOf(pg, it.id)) return;
  if (!pg.grid) pg.grid = { rows: [], m: +state.margin, g: +state.gutter, full: false };
  const g = pg.grid; g.full = false;
  if (!g.rows.length) g.rows.push({ h: 1, cells: [{ w: 1, id: it.id }] });
  else {
    let best = 0, bd = 1e9;
    g.rows.forEach((r, i) => { const o = pg.items.find(x => x.id === r.cells[0]?.id); if (!o) return; const d = Math.abs(o.y + o.h / 2 - (it.y + it.h / 2)); if (d < bd) { bd = d; best = i; } });
    const r = g.rows[best], avg = r.cells.reduce((a, c) => a + c.w, 0) / r.cells.length;
    let idx = r.cells.findIndex(c => { const o = pg.items.find(x => x.id === c.id); return o && o.x + o.w / 2 > it.x + it.w / 2; }); if (idx < 0) idx = r.cells.length;
    r.cells.splice(idx, 0, { w: avg, id: it.id });
  }
  reflow(pg);
}
function removeItem(pg, it) { pg.items.splice(pg.items.indexOf(it), 1); reflow(pg); }
function resizeLinked(pg, it, corner, dx, dy, g0) {
  const g = JSON.parse(JSON.stringify(g0)), pos = cellOf({ grid: g }, it.id); if (!pos) return;
  const { w, h } = sz(), b = state.bleed, m = g.full ? -b : g.m, gap = g.full ? 0 : g.g, row = g.rows[pos.r], cell = row.cells[pos.c];
  const kx = (w - 2 * m - gap * (row.cells.length - 1)) / row.cells.reduce((a, c) => a + c.w, 0), ky = (h - 2 * m - gap * (g.rows.length - 1)) / g.rows.reduce((a, r) => a + r.h, 0);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), min = 6;
  if (corner.includes('e') && pos.c < row.cells.length - 1) { const nx = row.cells[pos.c + 1], d = clamp(dx / kx, -(cell.w - min / kx), nx.w - min / kx); cell.w += d; nx.w -= d; }
  if (corner.includes('w') && pos.c > 0) { const pv = row.cells[pos.c - 1], d = clamp(dx / kx, -(pv.w - min / kx), cell.w - min / kx); cell.w -= d; pv.w += d; }
  if (corner.includes('s') && pos.r < g.rows.length - 1) { const nx = g.rows[pos.r + 1], d = clamp(dy / ky, -(row.h - min / ky), nx.h - min / ky); row.h += d; nx.h -= d; }
  if (corner.includes('n') && pos.r > 0) { const pv = g.rows[pos.r - 1], d = clamp(dy / ky, -(pv.h - min / ky), row.h - min / ky); row.h -= d; pv.h += d; }
  pg.grid = g; reflow(pg);
}
/* angled frames: each edge may lean; positive = "/" lean for sides, right end lower for top/bottom. Shared edges are kept parallel. */
function photoPoly(it) {
  const a = it.angL || 0, b = it.angR || 0, t = it.angT || 0, bo = it.angB || 0, { x, y, w, h } = it;
  return [[x + a / 2, y - t / 2], [x + w + b / 2, y + t / 2], [x + w - b / 2, y + h + bo / 2], [x - a / 2, y + h - bo / 2]];
}
function inPoly(px, py, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > py) !== (P[j][1] > py) && px < (P[j][0] - P[i][0]) * (py - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
function syncAngles(pg, it, k) {
  const p = cellOf(pg, it.id); if (!p) return; const g = pg.grid, row = g.rows[p.r], at = (r, c) => pg.items.find(i => i.id === g.rows[r]?.cells[c]?.id);
  const over = r => { const rr = g.rows[r]; if (!rr) return null; let best = null, bo = 0; rr.cells.forEach(c => { const o = pg.items.find(i => i.id === c.id), ov = Math.min(o.x + o.w, it.x + it.w) - Math.max(o.x, it.x); if (ov > bo) { bo = ov; best = o; } }); return best; };
  if (k === 'angL' && p.c > 0) at(p.r, p.c - 1).angR = it.angL;
  if (k === 'angR' && p.c < row.cells.length - 1) at(p.r, p.c + 1).angL = it.angR;
  if (k === 'angT') { const o = over(p.r - 1); if (o) o.angB = it.angT; }
  if (k === 'angB') { const o = over(p.r + 1); if (o) o.angT = it.angB; }
}
function clonePage(src) {
  const c = JSON.parse(JSON.stringify(src)), map = {}; c.id = uid(); c.items.forEach(x => { const n = uid(); map[x.id] = n; x.id = n; });
  if (c.grid) c.grid.rows.forEach(r => r.cells.forEach(k => k.id = map[k.id])); return c;
}

function usedIds() { const s = new Set(); state.pages.forEach(p => p.items.forEach(i => i.imgId && s.add(i.imgId))); return s; }
function unusedImages() { const u = usedIds(); return Object.keys(state.images).filter(id => !u.has(id)); }

function makeCover(imgId) {
  const { w, h } = sz(), b = state.bleed, pg = newPage('#111111');
  const ph = newPhoto(-b, -b, w + 2 * b, h + 2 * b, imgId); ph.border = 0; pg.items.push(ph);
  pg.items.push(newBubble('plain', 8, 8, { w: w - 16, h: h * 0.16, text: state.title.replace(/_/g, ' ') || 'My Comic', size: Math.round(h * 0.2), color: '#ffd60a', tstroke: '#111111', tsw: 1.4 }));
  pg.items.push(newBubble('cloud', w - 40, 12, { w: 30, h: 22, text: '#1' }));
  pg.items.push(newBubble('burst', w - 52, h - 50, { w: 42, h: 32, text: '3.49' }));
  pg.items.push(newBubble('caption', -b, h - 14, { w: w + 2 * b, h: 14 + b, text: 'special edition', fill: '#ffe66d', color: '#e0338a', size: 17, upper: false, lw: 0.4, stroke: '#ffe66d' }));
  return pg;
}
function makeBack(imgId) {
  const { w, h } = sz(), b = state.bleed, pg = newPage('#f4c542');
  const ph = newPhoto(-b, -b, w + 2 * b, h + 2 * b, imgId); ph.border = 0; ph.filter = imgId ? 'halftone' : 'none'; pg.items.push(ph);
  pg.items.push(newBubble('speech', 14, 20, { w: 70, h: 38, text: 'To be continued…', tx: 50, ty: 78 }));
  pg.items.push(newBubble('star', 28, h * 0.5, { w: 30, h: 30 }));
  pg.items.push(newBubble('flower', 10, h - 50, { w: 34, h: 34 }));
  return pg;
}
function makeComicPage(imgs = []) {
  const pg = newPage(); const n = LAYOUTS[state.layout].reduce((a, r) => a + r[1].length, 0);
  pg.items = Array.from({ length: n }, () => newPhoto(0, 0, 10, 10));
  applyLayout(pg, state.layout);
  pg.items.filter(i => i.type === 'photo').forEach((p, i) => { if (imgs[i]) p.imgId = imgs[i]; });
  return pg;
}
function addPage(kind) {
  const free = unusedImages();
  let pg;
  if (kind === 'cover') pg = makeCover(free[0]);
  else if (kind === 'back') pg = makeBack(free[0]);
  else { const n = LAYOUTS[state.layout].reduce((a, r) => a + r[1].length, 0); pg = makeComicPage(free.slice(0, n)); }
  pg.kind = kind;
  const at = kind === 'cover' ? 0 : kind === 'back' ? state.pages.length : state.cur + 1;
  state.pages.splice(state.pages.length ? at : 0, 0, pg);
  state.cur = state.pages.indexOf(pg); state.sel = null; commit(); refreshAll();
}
function autoBuild() {
  const free = unusedImages();
  if (!free.length) { toast('No unused photos – upload some first'); return; }
  const doCovers = $('#abCovers')?.checked;
  const n = LAYOUTS[state.layout].reduce((a, r) => a + r[1].length, 0);
  const filter = $('#abFilter')?.value || 'none';
  const list = free.slice(); const made = [];
  if (doCovers && !state.pages.some(p => p.kind === 'cover')) { const c = makeCover(list.shift()); c.kind = 'cover'; made.push(c); }
  const backImg = doCovers && list.length > 1 ? list.pop() : null;
  while (list.length) { const pg = makeComicPage(list.splice(0, n)); pg.items.forEach(i => { if (i.type === 'photo') i.filter = filter; }); made.push(pg); }
  if (doCovers && !state.pages.some(p => p.kind === 'back')) { const b = makeBack(backImg); b.kind = 'back'; made.push(b); }
  const hadCover = made[0]?.kind === 'cover';
  if (hadCover) state.pages.unshift(made.shift());
  const backP = made[made.length - 1]?.kind === 'back' ? made.pop() : null;
  state.pages.push(...made); if (backP) state.pages.push(backP);
  state.cur = hadCover ? 0 : Math.max(0, state.pages.length - made.length); state.sel = null; commit(); refreshAll();
  toast('Comic built – now add speech bubbles!');
}

/* ---------------- images ---------------- */
function addFiles(files, thenAssign) {
  const list = [...files].filter(f => /^image\/(jpeg|png|webp|gif)$/.test(f.type));
  if (!list.length) { toast('Only JPEG / PNG images are supported'); return Promise.resolve([]); }
  return Promise.all(list.map(f => new Promise(res => {
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      const m = Math.min(1, 2800 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * m); c.height = Math.round(img.naturalHeight * m);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const id = uid(); state.images[id] = { id, name: f.name, canvas: c, type: f.type === 'image/png' ? 'png' : 'jpeg' }; res(id);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Could not read ' + f.name); res(null); };
    img.src = url;
  }))).then(ids => { ids = ids.filter(Boolean); renderLib(); if (thenAssign) thenAssign(ids); return ids; });
}
function thumbURL(im) {
  if (im.thumb) return im.thumb;
  const c = document.createElement('canvas'), m = 160 / Math.max(im.canvas.width, im.canvas.height); c.width = im.canvas.width * m; c.height = im.canvas.height * m;
  c.getContext('2d').drawImage(im.canvas, 0, 0, c.width, c.height); return im.thumb = c.toDataURL('image/jpeg', .7);
}
function renderLib() {
  const lib = $('#lib'), ids = Object.keys(state.images), used = {};
  state.pages.forEach(p => p.items.forEach(i => i.imgId && (used[i.imgId] = (used[i.imgId] || 0) + 1)));
  if (!ids.length) { lib.innerHTML = '<p class="muted">Upload photos or drop them here. Click a photo to put it into the selected frame, or drag it onto a frame.</p>'; return; }
  lib.innerHTML = ids.map(id => `<div class="thumb" draggable="true" data-id="${id}" title="${esc(state.images[id].name)}"><img src="${thumbURL(state.images[id])}" draggable="false">${used[id] ? `<span class="used">${used[id]}×</span>` : ''}<button class="x" data-del="${id}" title="Remove from library">×</button></div>`).join('');
}
function assignImage(imgId, it) {
  it = it || selItem();
  if (!it || it.type !== 'photo') it = page()?.items.find(i => i.type === 'photo' && !i.imgId) || page()?.items.find(i => i.type === 'photo');
  if (!it) { toast('Add a page with photo frames first'); return; }
  it.imgId = imgId; it.zoom = 1; it.ox = 0; it.oy = 0; state.sel = it.id; commit(); refreshAll();
}

/* ---------------- photo filters ---------------- */
const fcache = new Map();
function getFiltered(im, f) {
  if (!f || f === 'none') return im.canvas;
  const key = im.id + f; if (fcache.has(key)) return fcache.get(key);
  const m = Math.min(1, 1800 / Math.max(im.canvas.width, im.canvas.height)), w = Math.round(im.canvas.width * m), h = Math.round(im.canvas.height * m);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im.canvas, 0, 0, w, h); const d = g.getImageData(0, 0, w, h), p = d.data, n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) lum[i] = .299 * p[i * 4] + .587 * p[i * 4 + 1] + .114 * p[i * 4 + 2];
  if (f === 'bw') {
    for (let i = 0; i < n; i++) { let v = (lum[i] - 128) * 1.25 + 128; v = Math.max(0, Math.min(255, v)); p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; }
    g.putImageData(d, 0, 0);
  } else { // comic / halftone: saturate, posterize, ink outlines
    const L = 5;
    for (let i = 0; i < n; i++) {
      const l = lum[i];
      for (let k = 0; k < 3; k++) {
        let v = l + (p[i * 4 + k] - l) * 1.45; v = Math.max(0, Math.min(255, (v - 128) * 1.1 + 128));
        p[i * 4 + k] = Math.round(v / 255 * (L - 1)) / (L - 1) * 255;
      }
    }
    const thr = 70 * 70;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = -lum[i - w - 1] - 2 * lum[i - 1] - lum[i + w - 1] + lum[i - w + 1] + 2 * lum[i + 1] + lum[i + w + 1];
      const gy = -lum[i - w - 1] - 2 * lum[i - w] - lum[i - w + 1] + lum[i + w - 1] + 2 * lum[i + w] + lum[i + w + 1];
      if (gx * gx + gy * gy > thr) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 20; }
    }
    g.putImageData(d, 0, 0);
    if (f === 'halftone') {
      const cell = Math.max(5, Math.round(Math.max(w, h) / 170));
      g.fillStyle = 'rgba(25,10,40,.5)';
      for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
        const l = lum[Math.min(h - 1, y + (cell >> 1)) * w + Math.min(w - 1, x + (cell >> 1))] / 255;
        const r = cell * 0.62 * Math.pow(1 - l, 0.9);
        if (r > 0.4) { g.beginPath(); g.arc(x + cell / 2, y + cell / 2, r, 0, 7); g.fill(); }
      }
    }
  }
  fcache.set(key, c); return c;
}

/* ---------------- rendering ---------------- */
function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function rng(seed) { return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296; }
function spikes(it, n, inner, jitter) {
  const cx = it.x + it.w / 2, cy = it.y + it.h / 2, rx = it.w / 2, ry = it.h / 2, r = rng(hash(it.id)), pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = i * Math.PI / n - Math.PI / 2, f = i % 2 ? inner : 1 - (jitter ? r() * jitter : 0);
    pts.push([cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]);
  }
  return pts;
}
function shapeParts(it) {
  const { x, y, w, h } = it, cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2, P = [];
  const poly = pts => c => { c.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(q => c.lineTo(q[0], q[1])); c.closePath(); };
  switch (it.style) {
    case 'speech': {
      P.push(c => c.ellipse(cx, cy, rx, ry, 0, 0, 7));
      if (it.tx != null) {
        const th = Math.atan2((it.ty - cy) / ry, (it.tx - cx) / rx), d = 0.3, k = 0.93;
        const B = a => [cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)];
        P.push(poly([B(th - d), [it.tx, it.ty], B(th + d)]));
      }
      break;
    }
    case 'thought': case 'cloud': {
      const N = 11, r = Math.min(w, h) * 0.2;
      P.push(c => c.ellipse(cx, cy, rx * 0.86, ry * 0.86, 0, 0, 7));
      for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; P.push(c => c.arc(cx + rx * 0.84 * Math.cos(a), cy + ry * 0.84 * Math.sin(a), r, 0, 7)); }
      if (it.style === 'thought' && it.tx != null) {
        const th = Math.atan2((it.ty - cy) / ry, (it.tx - cx) / rx), sx = cx + rx * Math.cos(th), sy = cy + ry * Math.sin(th);
        [[0.3, 0.1], [0.6, 0.075], [0.88, 0.05]].forEach(([t, s]) => { const px = sx + (it.tx - sx) * t, py = sy + (it.ty - sy) * t, rr = Math.min(w, h) * s; P.push(c => c.arc(px, py, rr, 0, 7)); });
      }
      break;
    }
    case 'shout': P.push(poly(spikes(it, 12, 0.66, 0.22))); break;
    case 'burst': P.push(poly(spikes(it, 18, 0.8, 0))); break;
    case 'star': P.push(poly(spikes(it, 5, 0.45, 0))); break;
    case 'flower': {
      const m = Math.min(w, h), N = 7, r = m * 0.22;
      for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2 - Math.PI / 2; P.push(c => c.arc(cx + Math.cos(a) * m * 0.28, cy + Math.sin(a) * m * 0.28, r, 0, 7)); }
      P.push(c => c.arc(cx, cy, m * 0.3, 0, 7)); break;
    }
    case 'round': P.push(c => rrect(c, x, y, w, h, Math.min(w, h) * 0.35)); break;
    default: P.push(c => c.rect(x, y, w, h));
  }
  return P;
}
function drawShape(ctx, it) {
  if (it.style === 'plain') return;
  const parts = shapeParts(it);
  ctx.lineJoin = 'round';
  if (it.lw > 0) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.lw * 2; parts.forEach(p => { ctx.beginPath(); p(ctx); ctx.stroke(); }); }
  ctx.fillStyle = it.fill; parts.forEach(p => { ctx.beginPath(); p(ctx); ctx.fill(); });
}
function wrapText(ctx, txt, maxW) {
  const lines = [];
  for (const para of txt.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + word : word;
      if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = word; } else line = t;
    }
    lines.push(line);
  }
  return lines;
}
function drawBubbleText(ctx, it) {
  if (!it.text) return;
  const [fx, fy] = STYLES[it.style].inset, pad = it.style === 'caption' || it.style === 'rect' ? 1.5 : 0;
  const r = { x: it.x + it.w * fx + pad, y: it.y + it.h * fy, w: it.w * (1 - 2 * fx) - 2 * pad, h: it.h * (1 - 2 * fy) };
  const txt = it.upper ? it.text.toUpperCase() : it.text, bw = r.w / PT, bh = r.h / PT;
  ctx.save(); ctx.translate(r.x, r.y); ctx.scale(PT, PT);
  let size = it.size, lines, lh;
  for (; ;) {
    ctx.font = `${it.bold ? 'bold ' : ''}${size}px "${it.font}", sans-serif`; lines = wrapText(ctx, txt, bw); lh = size * 1.12;
    if (lines.length * lh <= bh || size <= 4) break; size -= 0.5;
  }
  ctx.textBaseline = 'middle'; ctx.textAlign = it.align; ctx.lineJoin = 'round';
  const tx = it.align === 'left' ? 0 : it.align === 'right' ? bw : bw / 2, y0 = bh / 2 - lines.length * lh / 2;
  lines.forEach((l, i) => {
    const ty = y0 + lh * (i + 0.5);
    if (it.tsw > 0) { ctx.strokeStyle = it.tstroke; ctx.lineWidth = it.tsw / PT * 2; ctx.strokeText(l, tx, ty); }
    ctx.fillStyle = it.color; ctx.fillText(l, tx, ty);
  });
  ctx.restore();
}
function drawPhoto(ctx, it, o) {
  const P = photoPoly(it), path = () => { ctx.beginPath(); P.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); };
  const ex = Math.max(Math.abs(it.angL || 0), Math.abs(it.angR || 0)) / 2, ey = Math.max(Math.abs(it.angT || 0), Math.abs(it.angB || 0)) / 2;
  const bx = it.x - ex, by = it.y - ey, bw = it.w + 2 * ex, bh = it.h + 2 * ey; // box that covers the whole (possibly slanted) polygon
  ctx.save(); path(); ctx.clip();
  const im = it.imgId && state.images[it.imgId];
  if (im) {
    const src = getFiltered(im, it.filter), sc = Math.max(bw / src.width, bh / src.height) * it.zoom, dw = src.width * sc, dh = src.height * sc;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, bx + (bw - dw) / 2 - it.ox * (dw - bw) / 2, by + (bh - dh) / 2 - it.oy * (dh - bh) / 2, dw, dh);
  } else {
    ctx.fillStyle = it.fill; ctx.fillRect(bx, by, bw, bh);
    if (!o.exporting) { ctx.fillStyle = '#9a9aa6'; ctx.font = '4px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('drop photo', it.x + it.w / 2, it.y + it.h / 2); }
  }
  ctx.restore();
  if (it.border > 0) { ctx.strokeStyle = it.borderColor; ctx.lineWidth = it.border; ctx.lineJoin = 'miter'; path(); ctx.stroke(); }
}
function renderPage(pg, ctx, S, o = {}) {
  const { w, h } = sz(), b = o.trimOnly ? 0 : state.bleed;
  ctx.save(); ctx.setTransform(S, 0, 0, S, b * S, b * S);
  ctx.fillStyle = pg.bg; ctx.fillRect(-b, -b, w + 2 * b, h + 2 * b);
  for (const it of pg.items) { if (it.type === 'photo') drawPhoto(ctx, it, o); else { drawShape(ctx, it); drawBubbleText(ctx, it); } }
  ctx.restore();
}
function pageCanvas(pg, S, o = {}) {
  const { w, h } = sz(), b = o.trimOnly ? 0 : state.bleed, c = document.createElement('canvas');
  c.width = Math.round((w + 2 * b) * S); c.height = Math.round((h + 2 * b) * S); renderPage(pg, c.getContext('2d'), S, o); return c;
}

/* ---------------- editor canvas ---------------- */
const ES = 5; // editor px per mm
const cv = $('#cv'), ov = $('#ov');
function layoutCanvas() {
  const { w, h } = sz(), b = state.bleed, pw = w + 2 * b, ph = h + 2 * b;
  cv.width = ov.width = Math.round(pw * ES); cv.height = ov.height = Math.round(ph * ES);
  const st = $('#stage'), fit = Math.min((st.clientWidth - 50) / pw, (st.clientHeight - 50) / ph);
  const cpm = Math.max(0.5, fit) * state.zoom; state.cpm = cpm;
  const wrap = $('#canvasWrap'); wrap.style.width = pw * cpm + 'px'; wrap.style.height = ph * cpm + 'px';
  $('#zoomLbl').textContent = Math.round(state.zoom * 100) + '%';
}
let rq = 0;
function render() { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => { if (!page()) return; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); renderPage(page(), g, ES); drawOverlay(); }); }
function handles(it) { return [[it.x, it.y, 'nw'], [it.x + it.w, it.y, 'ne'], [it.x, it.y + it.h, 'sw'], [it.x + it.w, it.y + it.h, 'se']]; }
function drawOverlay() {
  const g = ov.getContext('2d'), { w, h } = sz(), b = state.bleed; g.clearRect(0, 0, ov.width, ov.height);
  g.save(); g.setTransform(ES, 0, 0, ES, b * ES, b * ES); const px = 1 / ES;
  if (b > 0) { g.fillStyle = 'rgba(230,57,70,.14)'; g.beginPath(); g.rect(-b, -b, w + 2 * b, h + 2 * b); g.rect(0, 0, w, h); g.fill('evenodd'); }
  g.setLineDash([3 * px * 2, 2 * px * 2]); g.lineWidth = 1.5 * px; g.strokeStyle = '#e63946'; g.strokeRect(0, 0, w, h);
  g.strokeStyle = 'rgba(40,160,255,.7)'; const m = 6; g.strokeRect(m, m, w - 2 * m, h - 2 * m); g.setLineDash([]);
  const it = selItem();
  if (it) {
    g.strokeStyle = '#2b7fff'; g.lineWidth = 2 * px;
    if (it.type === 'photo') { const P = photoPoly(it); g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.stroke(); g.setLineDash([2 * px * 2, 2 * px * 2]); g.globalAlpha = .6; }
    g.strokeRect(it.x, it.y, it.w, it.h); g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = '#fff'; handles(it).forEach(([x, y]) => { const s = 7 * px; g.fillRect(x - s / 2, y - s / 2, s, s); g.strokeRect(x - s / 2, y - s / 2, s, s); });
    if (it.tx != null) { g.beginPath(); g.arc(it.tx, it.ty, 4.5 * px, 0, 7); g.fillStyle = '#ffd60a'; g.fill(); g.stroke(); }
  }
  g.restore();
}
function toMM(e) { const r = ov.getBoundingClientRect(), b = state.bleed, { w, h } = sz(); return [(e.clientX - r.left) / r.width * (w + 2 * b) - b, (e.clientY - r.top) / r.height * (h + 2 * b) - b]; }
function hitItem(x, y) { const items = page().items; for (let i = items.length - 1; i >= 0; i--) { const t = items[i]; if (t.type === 'photo' ? inPoly(x, y, photoPoly(t)) : (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h)) return t; } return null; }
function snapTargets(except) {
  const { w, h } = sz(), b = state.bleed, X = [-b, 0, state.margin, w - state.margin, w, w + b, w / 2], Y = [-b, 0, state.margin, h - state.margin, h, h + b, h / 2];
  page().items.forEach(i => { if (i !== except) { X.push(i.x, i.x + i.w); Y.push(i.y, i.y + i.h); } });
  return { X, Y };
}
function snap(v, arr) { const th = 1.6; let best = null; for (const a of arr) if (Math.abs(a - v) < th && (best === null || Math.abs(a - v) < Math.abs(best - v))) best = a; return best; }

let drag = null;
ov.addEventListener('pointerdown', e => {
  if (!page()) return; ov.setPointerCapture(e.pointerId);
  const [x, y] = toMM(e), hr = 9 / state.cpm, sel = selItem(); let mode = null, it = null, corner = null;
  if (sel) {
    if (sel.tx != null && Math.hypot(x - sel.tx, y - sel.ty) < hr) { mode = 'tail'; it = sel; }
    else { const hh = handles(sel).find(([hx, hy]) => Math.abs(x - hx) < hr && Math.abs(y - hy) < hr); if (hh) { mode = 'resize'; it = sel; corner = hh[2]; } }
  }
  if (!mode) {
    it = hitItem(x, y);
    if (it) mode = (it.type === 'photo' && e.shiftKey && it.imgId) ? 'pan' : 'move';
  }
  state.sel = it?.id || null;
  if (it) drag = { mode, it, corner, x0: x, y0: y, o: { ...it }, targets: snapTargets(it), linked: it.type === 'photo' && isLinked(page(), it), g0: page().grid ? JSON.parse(JSON.stringify(page().grid)) : null };
  buildProps(); drawOverlay();
});
ov.addEventListener('pointermove', e => {
  const [x, y] = toMM(e);
  if (!drag) { const s = selItem(), hr = 9 / state.cpm; let cur = 'default';
    if (s && s.tx != null && Math.hypot(x - s.tx, y - s.ty) < hr) cur = 'crosshair';
    else if (s && handles(s).some(([hx, hy]) => Math.abs(x - hx) < hr && Math.abs(y - hy) < hr)) cur = 'nwse-resize';
    else if (hitItem(x, y)) cur = 'move'; ov.style.cursor = cur; return; }
  const { it, o } = drag, dx = x - drag.x0, dy = y - drag.y0;
  if (drag.mode === 'move') {
    let nx = o.x + dx, ny = o.y + dy;
    if (!e.altKey) { const a = snap(nx, drag.targets.X), b2 = snap(nx + o.w, drag.targets.X); if (a !== null) nx = a; else if (b2 !== null) nx = b2 - o.w;
      const c = snap(ny, drag.targets.Y), d = snap(ny + o.h, drag.targets.Y); if (c !== null) ny = c; else if (d !== null) ny = d - o.h; }
    const mx = nx - o.x, my = ny - o.y; it.x = nx; it.y = ny; if (o.tx != null) { it.tx = o.tx + mx; it.ty = o.ty + my; }
  } else if (drag.mode === 'tail') { it.tx = o.tx + dx; it.ty = o.ty + dy; }
  else if (drag.mode === 'pan') {
    const im = state.images[it.imgId], src = getFiltered(im, it.filter), sc = Math.max(it.w / src.width, it.h / src.height) * it.zoom, rw = (src.width * sc - it.w) / 2, rh = (src.height * sc - it.h) / 2;
    if (rw > 0.01) it.ox = Math.max(-1, Math.min(1, o.ox - dx / rw)); if (rh > 0.01) it.oy = Math.max(-1, Math.min(1, o.oy - dy / rh));
  } else if (drag.mode === 'resize' && drag.linked) {
    resizeLinked(page(), it, drag.corner, dx, dy, drag.g0);
  } else if (drag.mode === 'resize') {
    let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h; const c = drag.corner;
    if (c.includes('w')) { x1 += dx; const s = snap(x1, drag.targets.X); if (s !== null && !e.altKey) x1 = s; }
    if (c.includes('e')) { x2 += dx; const s = snap(x2, drag.targets.X); if (s !== null && !e.altKey) x2 = s; }
    if (c.includes('n')) { y1 += dy; const s = snap(y1, drag.targets.Y); if (s !== null && !e.altKey) y1 = s; }
    if (c.includes('s')) { y2 += dy; const s = snap(y2, drag.targets.Y); if (s !== null && !e.altKey) y2 = s; }
    if (x2 - x1 < 6) { if (c.includes('w')) x1 = x2 - 6; else x2 = x1 + 6; } if (y2 - y1 < 6) { if (c.includes('n')) y1 = y2 - 6; else y2 = y1 + 6; }
    it.x = x1; it.y = y1; it.w = x2 - x1; it.h = y2 - y1;
  }
  render();
});
const endDrag = () => {
  if (!drag) return;
  const d = drag, pg = page(); drag = null;
  if (d.linked && d.mode === 'move') { // dropping a linked frame onto another swaps them; otherwise it snaps back into the layout
    const cx = d.it.x + d.it.w / 2, cy = d.it.y + d.it.h / 2, other = pg.items.find(o => o !== d.it && o.type === 'photo' && isLinked(pg, o) && cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h);
    if (other) { const a = cellOf(pg, d.it.id), b = cellOf(pg, other.id), ca = pg.grid.rows[a.r].cells[a.c], cb = pg.grid.rows[b.r].cells[b.c]; [ca.id, cb.id] = [cb.id, ca.id]; }
    reflow(pg); render();
  }
  commit(); buildProps(); renderStrip();
};
ov.addEventListener('pointerup', endDrag); ov.addEventListener('pointercancel', endDrag);
ov.addEventListener('wheel', e => {
  const it = selItem(); if (!it || it.type !== 'photo' || !it.imgId) return; e.preventDefault();
  it.zoom = Math.max(1, Math.min(5, it.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); render(); buildProps(); schedCommit();
}, { passive: false });
ov.addEventListener('dblclick', e => { const it = selItem(); if (it?.type === 'bubble') { const t = $('#props textarea'); if (t) { t.focus(); t.select(); } } });

/* drag & drop onto stage */
const stage = $('#stage');
stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('dropping'); });
stage.addEventListener('dragleave', () => stage.classList.remove('dropping'));
stage.addEventListener('drop', e => {
  e.preventDefault(); stage.classList.remove('dropping');
  const [x, y] = toMM(e), target = hitItem(x, y), id = e.dataTransfer.getData('text/imgid');
  if (id && state.images[id]) { assignImage(id, target?.type === 'photo' ? target : null); return; }
  if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, ids => { if (ids[0] && target?.type === 'photo') assignImage(ids[0], target); });
});
document.body.addEventListener('dragover', e => e.preventDefault()); document.body.addEventListener('drop', e => { if (!stage.contains(e.target) && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

/* ---------------- left panel ---------------- */
$('#uploadBtn').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
$('#lib').addEventListener('click', e => {
  const del = e.target.closest('[data-del]');
  if (del) { const id = del.dataset.del; delete state.images[id]; state.pages.forEach(p => p.items.forEach(i => { if (i.imgId === id) i.imgId = null; })); commit(); refreshAll(); return; }
  const t = e.target.closest('.thumb'); if (t) assignImage(t.dataset.id);
});
$('#lib').addEventListener('dragstart', e => { const t = e.target.closest('.thumb'); if (t) e.dataTransfer.setData('text/imgid', t.dataset.id); });
function buildGallery() {
  const g = $('#bubbleGallery'); g.innerHTML = '';
  Object.keys(STYLES).forEach(k => {
    const b = document.createElement('button'), c = document.createElement('canvas'); c.width = 120; c.height = 90; b.title = STYLES[k].label; b.append(c); g.append(b);
    const d = STYLES[k], it = newBubble(k, 0, 0, { x: 14, y: 8, w: 92, h: k === 'caption' ? 30 : k === 'plain' ? 40 : 54, text: k === 'plain' ? 'Title' : (d.text || ''), size: Math.min(d.size, 26), tx: 40, ty: 80, tsw: k === 'plain' ? 2 : 0, lw: 2.2 });
    if (k === 'plain') it.y = 25; if (k === 'caption') it.y = 25; if (k === 'speech') it.ty = 86;
    const draw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, 120, 90); drawShape(x, it); drawBubbleText(x, it); };
    draw(); document.fonts.ready.then(draw);
    b.onclick = () => {
      if (!page()) { toast('Add a page first'); return; }
      const { w, h } = sz(), n = newBubble(k, 0, 0); n.x = (w - n.w) / 2; n.y = (h - n.h) / 2; if (n.tx != null) { n.tx = n.x + n.w * 0.3; n.ty = n.y + n.h + 12; }
      if (k === 'caption') { n.x = state.margin; n.y = h - state.margin - n.h; }
      page().items.push(n); state.sel = n.id; commit(); refreshAll();
    };
  });
}

/* ---------------- right panel ---------------- */
function layoutSVG(name) {
  const rows = LAYOUTS[name], sum = rows.reduce((a, r) => a + r[0], 0); let y = 2, s = '';
  for (const [rh, cells] of rows) { const hh = 56 * rh / sum - 3, cs = cells.reduce((a, b) => a + b, 0); let x = 2; for (const cw of cells) { const ww = (40 - 2 * (cells.length - 1)) * cw / cs; s += `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="#c9c9d6"/>`; x += ww + 2; } y += hh + 3; }
  return `<svg viewBox="-6 0 52 60" preserveAspectRatio="xMidYMid meet"><rect x="0" y="0" width="44" height="60" fill="#fff"/>${s}</svg>`;
}
function F(it, key, label, type = 'text', attrs = '') {
  const v = it[key];
  if (type === 'checkbox') return `<label class="row chk"><input type="checkbox" data-k="${key}" ${v ? 'checked' : ''}> ${label}</label>`;
  return `<label class="row"><span>${label}</span><input type="${type}" data-k="${key}" value="${esc(v)}" ${attrs}></label>`;
}
function sw(key) { return `<div class="swatches">${SWATCHES.map(c => `<i style="background:${c}" data-sw="${key}" data-c="${c}"></i>`).join('')}</div>`; }
function buildProps() {
  const el = $('#props'), pg = page(), it = selItem();
  if (!pg) { el.innerHTML = `<h3>Welcome</h3><p class="muted">1. Upload photos on the left.<br>2. Add a cover and comic pages (toolbar above the page) – or press <b>Build comic</b> below to do it all at once.<br>3. Add speech bubbles, drag them into place and type the text.<br>4. Export PDF with print marks.</p>${autoBuildHTML()}`; return; }
  let h = '';
  if (!it) {
    h += `<h3>Page ${state.cur + 1} of ${state.pages.length}</h3>${`<label class="row"><span>Background</span><input type="color" data-pk="bg" value="${pg.bg}"></label>`}`;
    h += `<h3>Frame layout</h3><div class="layouts">${Object.keys(LAYOUTS).map(n => `<button data-layout="${n}" title="${n}" class="${state.layout === n ? 'on' : ''}">${layoutSVG(n)}</button>`).join('')}</div>`;
    const gm = pg.grid && !pg.grid.full ? pg.grid : null;
    h += `<div class="row"><span>Margin (mm)</span><input type="number" data-g="margin" min="0" max="30" step="0.5" value="${gm ? gm.m : state.margin}"></div><div class="row"><span>Gap (mm)</span><input type="number" data-g="gutter" min="0" max="15" step="0.5" value="${gm ? gm.g : state.gutter}"></div>`;
    h += `<div class="btnrow"><button data-act="applylayout" class="primary">Apply layout to this page</button><button data-act="autofill">Auto-fill photos</button><button data-act="addframe">+ Photo frame</button></div>`;
    h += `<p class="muted">Frames that are linked share the page: drag a frame's edge or corner and its neighbours adjust (margin and gap are kept). Drop a frame onto another to swap them. Untick “Auto-adjust” on a frame to place it freely. Yellow dot = bubble tail. Shift+drag pans a photo inside its frame; mouse wheel zooms. Alt disables snapping.</p><hr>${autoBuildHTML()}`;
  } else if (it.type === 'photo') {
    h += `<h3>Photo frame</h3><label class="row chk"><input type="checkbox" data-link="1" ${isLinked(pg, it) ? 'checked' : ''}> Auto-adjust with other frames</label>`;
    h += `<h3>Angled edges (mm)</h3>` + F(it, 'angL', 'Left edge', 'range', 'min="-40" max="40" step="0.5"') + F(it, 'angR', 'Right edge', 'range', 'min="-40" max="40" step="0.5"') + F(it, 'angT', 'Top edge', 'range', 'min="-40" max="40" step="0.5"') + F(it, 'angB', 'Bottom edge', 'range', 'min="-40" max="40" step="0.5"') + `<div class="btnrow"><button data-act="straight">Make straight</button><button data-act="slantpair">Slant left + right</button></div><h3>Photo</h3>`;
    h += `<label class="row"><span>Style filter</span><select data-k="filter">${[['none', 'Original'], ['comic', 'Comic (ink + posterize)'], ['halftone', 'Comic + halftone dots'], ['bw', 'Black & white']].map(([v, l]) => `<option value="${v}" ${it.filter === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
    h += F(it, 'zoom', 'Zoom', 'range', 'min="1" max="5" step="0.01"') + F(it, 'ox', 'Pan ←→', 'range', 'min="-1" max="1" step="0.01"') + F(it, 'oy', 'Pan ↑↓', 'range', 'min="-1" max="1" step="0.01"');
    h += F(it, 'border', 'Border (mm)', 'number', 'min="0" max="5" step="0.1"') + F(it, 'borderColor', 'Border colour', 'color') + F(it, 'fill', 'Empty colour', 'color');
    h += `<div class="btnrow"><button data-act="bleedfill">Fill whole page (bleed)</button><button data-act="clearimg">Remove photo</button></div>`;
    h += `<p class="muted">Pick a photo in the library to put it into this frame.</p>`;
  } else {
    h += `<h3>Bubble / text</h3><textarea data-k="text" placeholder="Type text…">${esc(it.text)}</textarea>`;
    h += `<label class="row"><span>Shape</span><select data-k="style">${Object.keys(STYLES).map(k => `<option value="${k}" ${it.style === k ? 'selected' : ''}>${STYLES[k].label}</option>`).join('')}</select></label>`;
    h += `<label class="row"><span>Font</span><select data-k="font">${FONTS.map(f => `<option ${it.font === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>`;
    h += F(it, 'size', 'Max size (pt)', 'number', 'min="4" max="300" step="1"');
    h += `<label class="row"><span>Align</span><select data-k="align">${['left', 'center', 'right'].map(a => `<option ${it.align === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`;
    h += F(it, 'bold', 'Bold', 'checkbox') + F(it, 'upper', 'UPPERCASE', 'checkbox');
    h += F(it, 'fill', 'Fill', 'color') + sw('fill') + F(it, 'stroke', 'Outline', 'color') + F(it, 'lw', 'Outline (mm)', 'number', 'min="0" max="4" step="0.1"');
    h += F(it, 'color', 'Text colour', 'color') + F(it, 'tstroke', 'Text outline', 'color') + F(it, 'tsw', 'Text outline mm', 'number', 'min="0" max="4" step="0.1"');
    if (it.tx != null) h += `<p class="muted">Drag the yellow dot to aim the tail.</p>`;
  }
  if (it) h += `<hr><div class="btnrow"><button data-act="fwd">Bring forward</button><button data-act="back">Send back</button><button data-act="dup">Duplicate</button><button data-act="del" class="danger">Delete</button></div>`;
  el.innerHTML = h;
}
function autoBuildHTML() {
  return `<h3>Build comic automatically</h3><p class="muted">Uses all photos not yet placed on a page and the frame layout selected above (<b>${state.layout}</b>).</p>
  <label class="row"><span>Photo style</span><select id="abFilter"><option value="none">Original</option><option value="comic">Comic</option><option value="halftone">Comic + halftone</option><option value="bw">Black &amp; white</option></select></label>
  <label class="row chk"><input type="checkbox" id="abCovers" checked> Also create cover &amp; back cover</label>
  <button data-act="autobuild" class="primary wide">Build comic (${unusedImages().length} unused photos)</button>`;
}
const props = $('#props');
function onField(e) {
  const t = e.target, it = selItem(), pg = page();
  if (t.dataset.pk) { pg[t.dataset.pk] = t.value; render(); schedCommit(); renderStrip(); return; }
  if (t.dataset.g) {
    const v = Math.max(0, parseFloat(t.value) || 0); state[t.dataset.g] = v;
    if (pg.grid && !pg.grid.full) { pg.grid[t.dataset.g === 'margin' ? 'm' : 'g'] = v; reflow(pg); render(); schedCommit(); renderStrip(); }
    return;
  }
  if (t.dataset.link && it) { if (t.checked) linkItem(pg, it); else unlinkItem(pg, it); commit(); refreshAll(); return; }
  if (!t.dataset.k || !it) return;
  const k = t.dataset.k; let v = t.type === 'checkbox' ? t.checked : (t.type === 'number' || t.type === 'range') ? parseFloat(t.value) : t.value;
  if (typeof v === 'number' && isNaN(v)) return;
  it[k] = v;
  if (/^ang[LRTB]$/.test(k)) syncAngles(pg, it, k);
  if (k === 'style') { if ((v === 'speech' || v === 'thought') && it.tx == null) { it.tx = it.x + it.w * 0.3; it.ty = it.y + it.h + 12; } if (v !== 'speech' && v !== 'thought') { delete it.tx; delete it.ty; } }
  if (k === 'font') document.fonts.load(`20px "${v}"`).then(render);
  if (k === 'filter') { render(); setTimeout(render, 50); }
  render(); schedCommit(); if (e.type === 'change') { if (k === 'style') buildProps(); renderStrip(); }
}
props.addEventListener('input', onField); props.addEventListener('change', onField);
props.addEventListener('click', e => {
  const sc = e.target.closest('[data-sw]'), lb = e.target.closest('[data-layout]'), a = e.target.closest('[data-act]'), it = selItem();
  if (sc && it) { it[sc.dataset.sw] = sc.dataset.c; commit(); refreshAll(); return; }
  if (lb) { state.layout = lb.dataset.layout; if (page()) { applyLayout(page(), state.layout); state.sel = null; commit(); } refreshAll(); return; }
  if (!a) return; const act = a.dataset.act, pg = page();
  if (act === 'autobuild') return autoBuild();
  if (act === 'applylayout') { applyLayout(pg, state.layout); state.sel = null; commit(); refreshAll(); }
  if (act === 'addframe') { const { w, h } = sz(), p = newPhoto(w / 2 - 20, h - 40, 40, 30); pg.items.unshift(p); linkItem(pg, p); state.sel = p.id; commit(); refreshAll(); return; }
  if (act === 'autofill') { const free = unusedImages(); pg.items.filter(i => i.type === 'photo' && !i.imgId).forEach(p => { p.imgId = free.shift() || null; }); commit(); refreshAll(); }
  if (!it) return;
  const arr = pg.items, i = arr.indexOf(it);
  if (act === 'del') { removeItem(pg, it); state.sel = null; }
  if (act === 'straight') { Object.assign(it, { angL: 0, angR: 0, angT: 0, angB: 0 }); ['angL', 'angR', 'angT', 'angB'].forEach(k => syncAngles(pg, it, k)); }
  if (act === 'slantpair') { it.angL = it.angR = 12; syncAngles(pg, it, 'angL'); syncAngles(pg, it, 'angR'); }
  if (act === 'dup') { const c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.x += 5; c.y += 5; if (c.tx != null) { c.tx += 5; c.ty += 5; } arr.push(c); state.sel = c.id; }
  if (act === 'fwd' && i < arr.length - 1) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
  if (act === 'back' && i > 0) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
  if (act === 'clearimg') { it.imgId = null; }
  if (act === 'bleedfill') { unlinkItem(pg, it); const { w, h } = sz(), b = state.bleed; Object.assign(it, { x: -b, y: -b, w: w + 2 * b, h: h + 2 * b, border: 0 }); }
  commit(); refreshAll();
});

/* ---------------- page strip ---------------- */
function renderStrip() {
  const el = $('#strip'); el.innerHTML = '';
  state.pages.forEach((pg, i) => {
    const d = document.createElement('div'); d.className = 'pg' + (i === state.cur ? ' cur' : '');
    const c = pageCanvas(pg, 0.7, { trimOnly: true }); d.append(c);
    const s = document.createElement('small'); s.textContent = `${i + 1}. ${pg.kind === 'cover' ? 'Cover' : pg.kind === 'back' ? 'Back cover' : 'Page'}`; d.append(s);
    d.onclick = () => { state.cur = i; state.sel = null; refreshAll(); };
    el.append(d);
  });
  if (state.pages.length) {
    const b = document.createElement('div'); b.className = 'pgbtns';
    b.innerHTML = '<button data-pa="left">◀ Move</button><button data-pa="right">Move ▶</button><button data-pa="dup">Duplicate</button><button data-pa="del" class="danger">Delete page</button>'; el.append(b);
  } else el.innerHTML = '<p class="muted" style="margin:auto">No pages yet – use “+ Cover” or “+ Comic page”, or build a comic automatically from the right-hand panel.</p>';
}
$('#strip').addEventListener('click', e => {
  const b = e.target.closest('[data-pa]'); if (!b) return; const a = b.dataset.pa, P = state.pages, i = state.cur;
  if (a === 'left' && i > 0) { [P[i], P[i - 1]] = [P[i - 1], P[i]]; state.cur--; }
  if (a === 'right' && i < P.length - 1) { [P[i], P[i + 1]] = [P[i + 1], P[i]]; state.cur++; }
  if (a === 'dup') { P.splice(i + 1, 0, clonePage(P[i])); state.cur++; }
  if (a === 'del') { if (!confirm('Delete this page?')) return; P.splice(i, 1); state.cur = Math.max(0, i - 1); }
  state.sel = null; commit(); refreshAll();
});
document.querySelectorAll('[data-newpage]').forEach(b => b.onclick = () => addPage(b.dataset.newpage));

function refreshAll() { layoutCanvas(); render(); buildProps(); renderStrip(); renderLib(); }
$('#sizeSel').innerHTML = Object.keys(SIZES).map(s => `<option>${s}</option>`).join('');
$('#sizeSel').onchange = e => { state.size = e.target.value; refreshAll(); };
$('#bleedIn').onchange = e => { state.bleed = Math.max(0, Math.min(8, parseFloat(e.target.value) || 0)); refreshAll(); };
$('#projTitle').oninput = e => state.title = e.target.value.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'comic';
$('#undoBtn').onclick = undo;
$('#zoomIn').onclick = () => { state.zoom = Math.min(4, state.zoom * 1.25); layoutCanvas(); render(); };
$('#zoomOut').onclick = () => { state.zoom = Math.max(0.3, state.zoom / 1.25); layoutCanvas(); render(); };
$('#zoomFit').onclick = () => { state.zoom = 1; layoutCanvas(); render(); };
window.addEventListener('resize', () => { layoutCanvas(); render(); });
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); return; }
  if (typing) return; const it = selItem(); if (!it) return;
  const st = e.shiftKey ? 5 : 1;
  if (e.key === 'Delete' || e.key === 'Backspace') { removeItem(page(), it); state.sel = null; commit(); refreshAll(); e.preventDefault(); }
  else if (e.key.startsWith('Arrow')) { const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0; it.x += dx; it.y += dy; if (it.tx != null) { it.tx += dx; it.ty += dy; } render(); schedCommit(); e.preventDefault(); }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'd') { e.preventDefault(); const c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.x += 5; c.y += 5; if (c.tx != null) { c.tx += 5; c.ty += 5; } page().items.push(c); state.sel = c.id; commit(); refreshAll(); }
});

/* ---------------- save / load ---------------- */
$('#saveBtn').onclick = () => {
  const images = {}; for (const [id, im] of Object.entries(state.images)) images[id] = { name: im.name, type: im.type, data: im.canvas.toDataURL(im.type === 'png' ? 'image/png' : 'image/jpeg', 0.92) };
  const o = { v: 1, size: state.size, bleed: state.bleed, title: state.title, margin: state.margin, gutter: state.gutter, layout: state.layout, pages: state.pages, images };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o)], { type: 'application/json' })); a.download = state.title + '.comix.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
$('#loadBtn').onclick = () => $('#loadFile').click();
$('#loadFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const o = JSON.parse(await f.text()); state.images = {}; fcache.clear();
    await Promise.all(Object.entries(o.images || {}).map(([id, d]) => new Promise(res => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); state.images[id] = { id, name: d.name, type: d.type, canvas: c }; res(); }; img.onerror = res; img.src = d.data; })));
    Object.assign(state, { size: SIZES[o.size] ? o.size : 'A4', bleed: o.bleed ?? 3, title: o.title || 'comic', margin: o.margin ?? 8, gutter: o.gutter ?? 3, layout: LAYOUTS[o.layout] ? o.layout : 'Mosaic', pages: o.pages || [], cur: 0, sel: null });
    $('#sizeSel').value = state.size; $('#bleedIn').value = state.bleed; $('#projTitle').value = state.title; hist.stack = []; hist.idx = -1; commit(); refreshAll(); toast('Project loaded');
  } catch (err) { console.error(err); toast('Could not open that project file'); }
};

/* ---------------- PDF export ---------------- */
const exDlg = $('#exportDlg');
$('#exportBtn').onclick = () => { if (!state.pages.length) { toast('Add at least one page first'); return; } exDlg.showModal(); };
$('#exMode').onchange = () => $('#exAloneRow').style.display = $('#exMode').value === 'spread' ? '' : 'none'; $('#exAloneRow').style.display = 'none';
exDlg.addEventListener('close', () => { if (exDlg.returnValue === 'go') exportPDF(); });
const tick = () => new Promise(r => setTimeout(r, 20));
const ascii = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '');

function drawMarks(doc, o) { // o: pad, W, H (trim of the whole sheet), bleed, opts, label, spineX
  const { pad, W, H, bleed, opts } = o; doc.setDrawColor(0); doc.setLineWidth(0.15);
  if (opts.crop) {
    const off = bleed + 1, len = 5;
    for (const cx of [pad, pad + W]) for (const cy of [pad, pad + H]) {
      const sx = cx === pad ? -1 : 1, sy = cy === pad ? -1 : 1;
      doc.line(cx + sx * off, cy, cx + sx * (off + len), cy); doc.line(cx, cy + sy * off, cx, cy + sy * (off + len));
    }
    if (o.spineX != null) for (const [y, s] of [[pad, -1], [pad + H, 1]]) doc.line(o.spineX, y + s * off, o.spineX, y + s * (off + len));
  }
  if (opts.reg) {
    const reg = (x, y) => { doc.circle(x, y, 1.6, 'S'); doc.line(x - 3, y, x + 3, y); doc.line(x, y - 3, x, y + 3); };
    reg(pad + W / 2, pad - 7.5); reg(pad + W / 2, pad + H + 7.5); reg(pad - 7.5, pad + H / 2); reg(pad + W + 7.5, pad + H / 2);
  }
  if (opts.bars) {
    const y = pad + H + bleed + 2.2, bh = 3, pw = Math.min(4, (W / 2 - 14) / 12);
    for (let i = 0; i < 10; i++) { const g = Math.round(255 * (1 - i / 9)); doc.setFillColor(g, g, g); doc.rect(pad + 10 + i * pw, y, pw, bh, 'F'); }
    const cols = [[0, 174, 239], [236, 0, 140], [255, 242, 0], [0, 0, 0], [237, 28, 36], [0, 166, 81], [46, 49, 146], [255, 255, 255], [248, 150, 140], [250, 200, 120], [160, 220, 235], [150, 150, 150]];
    cols.forEach((c, i) => { doc.setFillColor(...c); doc.rect(pad + W / 2 + 6 + i * pw, y, pw, bh, 'F'); });
    doc.setLineWidth(0.1); doc.setDrawColor(120); doc.rect(pad + 10, y, pw * 10, bh, 'S'); doc.setDrawColor(0);
  }
  if (opts.info) { doc.setFontSize(6); doc.setTextColor(0); doc.text(ascii(o.label), pad - 2, 5); doc.text(new Date().toLocaleString('en-GB'), pad + W + 2, 5, { align: 'right' }); }
}
async function exportPDF() {
  const { jsPDF } = window.jspdf, dpi = +$('#exDpi').value, S = dpi / 25.4, mode = $('#exMode').value, alone = $('#exAlone').checked;
  const opts = { crop: $('#exCrop').checked, reg: $('#exReg').checked, bars: $('#exBars').checked, info: $('#exInfo').checked };
  const anyMarks = Object.values(opts).some(Boolean), { w, h } = sz(), b = state.bleed, pad = anyMarks ? Math.max(14, b + 10) : b;
  let sheets;
  if (mode === 'spread') { const list = state.pages.slice(); if (alone) list.unshift(null); sheets = []; for (let i = 0; i < list.length; i += 2) sheets.push([list[i], list[i + 1] || null]); }
  else sheets = state.pages.map(p => [p]);
  const W = w * (mode === 'spread' ? 2 : 1), H = h, SW = W + 2 * pad, SH = H + 2 * pad;
  const doc = new jsPDF({ unit: 'mm', format: [SW, SH], orientation: SW > SH ? 'l' : 'p', compress: true });
  doc.setProperties({ title: state.title });
  for (let si = 0; si < sheets.length; si++) {
    toast(`Rendering sheet ${si + 1} of ${sheets.length}…`, 60000); await tick();
    const art = document.createElement('canvas'); art.width = Math.round((W + 2 * b) * S); art.height = Math.round((H + 2 * b) * S);
    const g = art.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, art.width, art.height);
    const [L, R] = mode === 'spread' ? sheets[si] : [sheets[si][0], null];
    if (mode === 'single') g.drawImage(pageCanvas(L, S, { exporting: true }), 0, 0);
    else {
      if (L) g.drawImage(pageCanvas(L, S, { exporting: true }), 0, 0);
      if (R) { const rc = pageCanvas(R, S, { exporting: true }), bx = Math.round(b * S); g.drawImage(rc, bx, 0, rc.width - bx, rc.height, Math.round((b + w) * S), 0, rc.width - bx, rc.height); }
    }
    if (si > 0) doc.addPage([SW, SH], SW > SH ? 'l' : 'p');
    doc.addImage(art.toDataURL('image/jpeg', 0.92), 'JPEG', pad - b, pad - b, W + 2 * b, H + 2 * b, undefined, 'FAST');
    const names = sheets[si].filter(Boolean).map(p => state.pages.indexOf(p) + 1).join('-');
    drawMarks(doc, { pad, W, H, bleed: b, opts, label: `${state.title}  p${names}`, spineX: mode === 'spread' ? pad + w : null });
    await tick();
  }
  doc.save(`${state.title}.pdf`); toast('PDF exported ✔');
}

/* ---------------- init ---------------- */
buildGallery(); commit(); refreshAll();
document.fonts.ready.then(render);
FONTS.forEach(f => document.fonts.load(`20px "${f}"`).then(render).catch(() => { }));
