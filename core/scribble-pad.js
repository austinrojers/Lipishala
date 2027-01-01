/* Lipishala — reusable scribble pad (shared by every language)
 *
 * A classic-script module exposed on window.ScriptStudio. It is split into three internal layers:
 *   1. Pure helpers — guide fitting/metrics, chamfer scoring, mask/distance helpers and
 *      aspect-correct eraser geometry. No DOM or canvas mutation.
 *   2. Surface/render layer — DPR sizing, guide rendering, template/mask caches, heat-map overlay,
 *      stroke rendering and stylus cursor rendering.
 *   3. Input/history layer — pointer capture, palm rejection, stylus-only/pressure handling,
 *      guarded coalesced events, eraser-end undo, area eraser, stroke storage, undo and replay.
 *
 * The app owns navigation, metadata, toasts and saving. Create one pad per drawing surface with
 * window.ScriptStudio.createScribblePad(canvas, options); call destroy() before unmounting it.
 */
(function (root) {
'use strict';

const ScriptStudio = root.ScriptStudio = root.ScriptStudio || {};

// --- 1. PURE HELPERS -----------------------------------------------------------------------------
// These functions touch only the values passed to them (typed arrays, stroke objects, numbers),
// so they can be reused by tests and by future writing modes without a DOM or canvas.
const DIST_GRID = 180;
const GRID_LEN = DIST_GRID * DIST_GRID;

// Fits a guide word to a stage using metrics measured at a reference font size (default 100px).
function fitWordGuideMetrics(metrics, w, h, ref = 100) {
  const m = metrics || {};
  const asc = m.actualBoundingBoxAscent || ref * 0.72;
  const desc = m.actualBoundingBoxDescent || ref * 0.24;
  const widthRatio = m.width || ref;
  const heightRatio = Math.max(ref * 0.5, asc + desc);
  const fs = Math.min((w * 0.86) / widthRatio * ref, (h * 0.58) / heightRatio * ref);
  return { fs: Math.max(8, fs), ascRatio: asc / ref, descRatio: desc / ref };
}

// Convenience form: measureText(text, ref) returns TextMetrics-like values without mutating state.
function wordGuideMetrics(measureText, text, w, h, ref = 100) {
  return fitWordGuideMetrics(measureText(text, ref), w, h, ref);
}

// Fallback font size for a letter guide when the pack has no glyph path/metrics entry.
function fallbackGlyphFontSize(ch, dim) {
  return String(ch || '').length >= 2 ? dim * 0.50 : dim * 0.60;
}

// Slot indicator rectangle for glyphs.js entries that declare slotX.
function glyphSlotRect(g, size) {
  const sw = size * 0.08;
  const sh = size * 0.24;
  return {
    sx: g.slotX * size - sw * 0.5,
    sy: size * 0.50 - sh * 0.5,
    sw,
    sh,
  };
}

// Pressure-sensitive stroke width multiplier (shared by live drawing and evaluation buffers).
function pressureWidth(pressure, baseWidth, forEval = false) {
  const p = typeof pressure === 'number' && Number.isFinite(pressure)
    ? Math.max(0, Math.min(1, pressure))
    : 0.5;
  const mult = forEval ? (0.65 + p * 0.60) : (0.55 + p * 0.80);
  return baseWidth * mult;
}

// Two-pass chamfer distance transform (1 / 1.414) over a square mask.
function computeChamferDist(mask, out, grid = DIST_GRID) {
  const n = grid;
  const len = n * n;
  const INF = 1e6;
  const diag = 1.41421356;
  for (let i = 0; i < len; i++) out[i] = mask[i] ? 0 : INF;
  for (let y = 0; y < n; y++) {
    const row = y * n;
    for (let x = 0; x < n; x++) {
      const idx = row + x;
      let v = out[idx];
      if (x > 0 && out[idx - 1] + 1 < v) v = out[idx - 1] + 1;
      if (y > 0) {
        const up = idx - n;
        if (out[up] + 1 < v) v = out[up] + 1;
        if (x > 0 && out[up - 1] + diag < v) v = out[up - 1] + diag;
        if (x < n - 1 && out[up + 1] + diag < v) v = out[up + 1] + diag;
      }
      out[idx] = v;
    }
  }
  for (let y = n - 1; y >= 0; y--) {
    const row = y * n;
    for (let x = n - 1; x >= 0; x--) {
      const idx = row + x;
      let v = out[idx];
      if (x < n - 1 && out[idx + 1] + 1 < v) v = out[idx + 1] + 1;
      if (y < n - 1) {
        const dn = idx + n;
        if (out[dn] + 1 < v) v = out[dn] + 1;
        if (x < n - 1 && out[dn + 1] + diag < v) v = out[dn + 1] + diag;
        if (x > 0 && out[dn - 1] + diag < v) v = out[dn - 1] + diag;
      }
      out[idx] = v;
    }
  }
}

// Reads RGBA alpha data into a 0/1 mask; returns the number of set pixels.
function captureMaskFromAlpha(alphaData, outMask, grid = DIST_GRID, threshold = 60) {
  const len = grid * grid;
  let count = 0;
  for (let i = 0; i < len; i++) {
    const on = alphaData[i * 4 + 3] > threshold ? 1 : 0;
    outMask[i] = on;
    count += on;
  }
  return count;
}

// Builds the heat-map RGBA data and returns rounded score percentages. Mutates the supplied work
// buffers (userMask, userDist, heatData) but performs no DOM or canvas operations.
function scoreTraceMasks(opts) {
  const o = opts || {};
  const n = o.grid || DIST_GRID;
  const len = n * n;
  const tplMask = o.templateMask;
  const tplDist = o.templateDist;
  const tplCount = o.templateCount || 0;
  const uData = o.userAlphaData;
  const userMask = o.userMask;
  const userDist = o.userDist;
  const hd = o.heatData;
  const innerR = typeof o.innerRadius === 'number' ? o.innerRadius : 4.5;
  const outerR = typeof o.outerRadius === 'number' ? o.outerRadius : 11.5;
  const coverDist = typeof o.coverDistance === 'number' ? o.coverDistance : 7.0;
  hd.fill(0);
  let uCount = 0, onPath = 0, nearPath = 0;
  for (let i = 0; i < len; i++) {
    if (uData[i * 4 + 3] > 60) {
      userMask[i] = 1;
      uCount++;
      const dist = tplDist[i];
      const p = i * 4;
      if (dist <= innerR) {
        onPath++;
        hd[p] = 22; hd[p + 1] = 163; hd[p + 2] = 74; hd[p + 3] = 215;
      } else if (dist <= outerR) {
        nearPath++;
        hd[p] = 245; hd[p + 1] = 158; hd[p + 2] = 11; hd[p + 3] = 205;
      } else {
        hd[p] = 239; hd[p + 1] = 68; hd[p + 2] = 68; hd[p + 3] = 205;
      }
    } else {
      userMask[i] = 0;
    }
  }
  computeChamferDist(userMask, userDist, n);
  let covered = 0;
  for (let i = 0; i < len; i++) {
    if (tplMask[i]) {
      if (userDist[i] <= coverDist) covered++;
      else if (!userMask[i]) {
        const p = i * 4;
        hd[p] = 14; hd[p + 1] = 165; hd[p + 2] = 164; hd[p + 3] = 145;
      }
    }
  }
  const coverage = tplCount ? Math.round((covered / tplCount) * 100) : 0;
  const precision = uCount ? Math.round(((onPath + nearPath * 0.45) / uCount) * 100) : 0;
  const overall = (coverage + precision) > 0
    ? Math.round((2 * coverage * precision) / (coverage + precision))
    : 0;
  return { overall, coverage, precision, uCount, covered };
}

// --- Aspect-correct eraser geometry (normalized stroke coords, stage-pixel circles) --------------
function copyStrokeMeta(from, to) {
  if (from.pen) to.pen = true;
  if (from.hasPressure) to.hasPressure = true;
  return to;
}

function strokePointDistSq(pt, x, y, stageW, stageH) {
  const dx = pt.x * stageW - x, dy = pt.y * stageH - y;
  return dx * dx + dy * dy;
}

// Returns the [0, 1] parameter range where segment a→b lies inside the eraser circle, if any.
function segmentCircleRange(a, b, x, y, r2, stageW, stageH) {
  const ax = a.x * stageW, ay = a.y * stageH;
  const bx = b.x * stageW, by = b.y * stageH;
  const dx = bx - ax, dy = by - ay;
  const fx = ax - x, fy = ay - y;
  const aa = dx * dx + dy * dy;
  if (aa === 0) return null;
  const bb = 2 * (fx * dx + fy * dy);
  const cc = fx * fx + fy * fy - r2;
  const disc = bb * bb - 4 * aa * cc;
  if (disc <= 0) return null;
  const root = Math.sqrt(disc);
  const lo = Math.max(0, (-bb - root) / (2 * aa));
  const hi = Math.min(1, (-bb + root) / (2 * aa));
  return lo < hi ? [lo, hi] : null;
}

function strokeTouchesEraser(stroke, x, y, r2, stageW, stageH) {
  if (!stroke.length) return false;
  if (strokePointDistSq(stroke[0], x, y, stageW, stageH) < r2) return true;
  for (let i = 1; i < stroke.length; i++) {
    if (strokePointDistSq(stroke[i], x, y, stageW, stageH) < r2) return true;
    if (segmentCircleRange(stroke[i - 1], stroke[i], x, y, r2, stageW, stageH)) return true;
  }
  return false;
}

function interpolateStrokePoint(a, b, t) {
  const pt = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  if (a.p !== undefined || b.p !== undefined) {
    const pa = typeof a.p === 'number' ? a.p : 0.5;
    const pb = typeof b.p === 'number' ? b.p : 0.5;
    pt.p = pa + (pb - pa) * t;
  }
  return pt;
}

function clipStrokeOutsideCircle(stroke, x, y, r2, stageW, stageH) {
  const pieces = [];
  let piece = null;
  const addPoint = (pt) => {
    if (!piece) {
      piece = copyStrokeMeta(stroke, []);
      pieces.push(piece);
    }
    piece.push(pt);
  };
  const endPiece = () => { piece = null; };
  const first = stroke[0];
  if (strokePointDistSq(first, x, y, stageW, stageH) >= r2) addPoint(first);
  for (let i = 1; i < stroke.length; i++) {
    const a = stroke[i - 1], b = stroke[i];
    const range = segmentCircleRange(a, b, x, y, r2, stageW, stageH);
    if (!range) {
      if (strokePointDistSq(b, x, y, stageW, stageH) < r2) {
        endPiece();
      } else {
        if (!piece) addPoint(a); // segment starts on the circle boundary
        addPoint(b);
      }
      continue;
    }
    const lo = range[0], hi = range[1];
    if (lo > 1e-6) addPoint(interpolateStrokePoint(a, b, lo));
    endPiece();
    if (hi < 1 - 1e-6) {
      addPoint(interpolateStrokePoint(a, b, hi));
      addPoint(b);
    }
  }
  return pieces;
}

// Removes all portions inside the eraser circle; returns a new strokes array when changed.
function eraseStrokesAt(strokes, x, y, r2, stageW, stageH) {
  if (!strokes.length) return { strokes, changed: false };
  let next = null;
  let changed = false;
  for (let i = 0; i < strokes.length; i++) {
    const stroke = strokes[i];
    if (!strokeTouchesEraser(stroke, x, y, r2, stageW, stageH)) {
      if (next) next.push(stroke);
      continue;
    }
    if (!next) next = strokes.slice(0, i);
    changed = true;
    const pieces = clipStrokeOutsideCircle(stroke, x, y, r2, stageW, stageH);
    for (let j = 0; j < pieces.length; j++) next.push(pieces[j]);
  }
  return changed ? { strokes: next, changed: true } : { strokes, changed: false };
}

// Sweeps the eraser circle along a straight line between two normalized points.
function eraseStrokesAlong(strokes, x0, y0, x1, y1, diameter, stageW, stageH) {
  const r = diameter / 2;
  const r2 = r * r;
  const X0 = x0 * stageW, Y0 = y0 * stageH;
  const X1 = x1 * stageW, Y1 = y1 * stageH;
  const dist = Math.hypot(X1 - X0, Y1 - Y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(r * 0.6, 1)));
  let current = strokes;
  let changed = false;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const res = eraseStrokesAt(
      current,
      X0 + (X1 - X0) * t,
      Y0 + (Y1 - Y0) * t,
      r2,
      stageW,
      stageH
    );
    if (res.changed) {
      current = res.strokes;
      changed = true;
    }
  }
  return { strokes: current, changed };
}

// --- 2. SURFACE / RENDER LAYER -------------------------------------------------------------------
const ERASER_DIAMETER_REF = 32; // px on the 340px reference stage
const ERASER_CURSOR_SIZE = 26; // px, matches the white eraser CSS cursor
const HOVER_HIDE_MS = 350;

function createSurface(drawCanvas, options) {
  const opts = options || {};
  const stage = opts.stage || drawCanvas.parentElement || drawCanvas;
  const tplCanvas = opts.templateCanvas;
  const heatCanvas = opts.heatCanvas;
  if (!tplCanvas || !heatCanvas) {
    throw new Error('createScribblePad requires templateCanvas and heatCanvas options');
  }
  const tplCtx = tplCanvas.getContext('2d');
  const heatCtx = heatCanvas.getContext('2d');
  const drawCtx = (() => {
    try {
      return drawCanvas.getContext('2d', { desynchronized: true }) || drawCanvas.getContext('2d');
    } catch (_) {
      return drawCanvas.getContext('2d');
    }
  })();
  if (!tplCtx || !heatCtx || !drawCtx) throw new Error('createScribblePad could not create 2D contexts');
  const stylusCursorEl = opts.stylusCursor || null;
  const glyphs = opts.glyphs || null;
  const displayGlyph = typeof opts.displayGlyph === 'function' ? opts.displayGlyph : (ch) => ch;
  const onScore = typeof opts.onScore === 'function' ? opts.onScore : null;
  const onScoreCleared = typeof opts.onScoreCleared === 'function' ? opts.onScoreCleared : null;
  const getStrokes = typeof opts.getStrokes === 'function' ? opts.getStrokes : () => [];

  const theme = {
    name: (opts.theme && opts.theme.name) || 'light',
    gridCol: (opts.theme && opts.theme.gridCol) || 'rgba(19,32,30,0.085)',
    guideCol: (opts.theme && opts.theme.guideCol) || '#0e6f64',
    inkCol: (opts.theme && opts.theme.inkCol) || '#13201e',
    fontTarget: (opts.theme && opts.theme.fontTarget) || 'system-ui,sans-serif',
  };
  let guide = opts.guide ? Object.assign({}, opts.guide) : null;
  let mode = opts.mode === 'memory' ? 'memory' : 'trace';
  let guideRevealed = !!opts.guideRevealed;
  const initialOpacity = Number(opts.guideOpacity);
  let guideOpacity = opts.guideOpacity !== undefined && Number.isFinite(initialOpacity) ? initialOpacity : 22;
  const initialBrush = Number(opts.brushSize);
  let brushSize = opts.brushSize !== undefined && Number.isFinite(initialBrush) ? initialBrush : 14;
  let gridVisible = opts.gridVisible !== false;
  let pressureEnabled = opts.pressureEnabled !== false;
  let cursorEraser = opts.tool === 'erase';

  // Reusable offscreen buffers (allocated once per pad, zero GC churn on glyph switch or analyze)
  const evalCanvas = document.createElement('canvas');
  evalCanvas.width = DIST_GRID;
  evalCanvas.height = DIST_GRID;
  const evalCtx = evalCanvas.getContext('2d', { willReadFrequently: true });
  const tplCacheCanvas = document.createElement('canvas');
  const tplCacheCtx = tplCacheCanvas.getContext('2d');
  const tplMask = new Uint8Array(GRID_LEN);
  const tplDist = new Float32Array(GRID_LEN);
  const userMask = new Uint8Array(GRID_LEN);
  const userDist = new Float32Array(GRID_LEN);
  const heatImg = evalCtx.createImageData(DIST_GRID, DIST_GRID);
  const glyphPathCache = Object.create(null);

  let stageW = 340;
  let stageH = 340;
  let stageSize = 340;
  let stageDpr = 1;
  let tplCount = 0;
  let tplCacheKey = '';
  let tplShownKey = '';
  let cachedMaskKey = '';
  let heatActive = false;
  let hoverHideTimer = 0;
  let hoverRect = null;
  let drawRaf = 0;
  let liveStroke = null;
  let drawHead = 0;
  let drawLastMidX = 0, drawLastMidY = 0;

  function setTheme(next) {
    const t = next || {};
    if (t.name) theme.name = t.name;
    if (t.gridCol) theme.gridCol = t.gridCol;
    if (t.guideCol) theme.guideCol = t.guideCol;
    if (t.inkCol) theme.inkCol = t.inkCol;
    if (t.fontTarget) theme.fontTarget = t.fontTarget;
    tplShownKey = '';
  }

  function setGuide(next) {
    guide = next ? Object.assign({}, next) : null;
    cachedMaskKey = '';
    tplCacheKey = '';
    tplShownKey = '';
  }

  function setMode(next) {
    mode = next === 'memory' ? 'memory' : 'trace';
  }

  function setGuideRevealed(on) {
    guideRevealed = !!on;
  }

  function setGuideOpacity(v) {
    const n = Number(v);
    if (Number.isFinite(n)) guideOpacity = n;
  }

  function setGridVisible(on) {
    gridVisible = !!on;
  }

  function setBrushSize(v) {
    const n = Number(v);
    if (Number.isFinite(n)) brushSize = n;
  }

  function setPressureEnabled(on) {
    pressureEnabled = !!on;
  }

  function setCursorTool(tool) {
    cursorEraser = tool === 'erase';
  }

  function guideId() {
    if (!guide) return '';
    if (guide.id !== undefined) return guide.id;
    return guide.kind === 'word' ? (guide.text || '') : (guide.ch || '');
  }

  function currentMaskKey() {
    if (!guide) return '';
    const id = guideId();
    if (guide.kind === 'word') return `w:${id}:${stageW}x${stageH}`;
    return `l:${id}`;
  }

  function effectiveGuideOpacity() {
    if (mode === 'memory') return guideRevealed ? Math.max(guideOpacity, 30) : 0;
    return guideOpacity;
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w < 40 || h < 40) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    const changed = w !== stageW || h !== stageH || dpr !== stageDpr
      || tplCanvas.width !== targetW || tplCanvas.height !== targetH;
    stageW = w;
    stageH = h;
    stageSize = Math.min(w, h);
    stageDpr = dpr;
    if (changed) {
      [tplCanvas, heatCanvas, drawCanvas].forEach((c) => {
        c.width = targetW;
        c.height = targetH;
      });
      tplCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      heatCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      tplShownKey = '';
      if (heatActive) {
        evalCtx.putImageData(heatImg, 0, 0);
        heatCtx.clearRect(0, 0, w, h);
        heatCtx.drawImage(evalCanvas, 0, 0, w, h);
      }
    }
    return changed;
  }

  // --- Guide drawing / masks / caches ------------------------------------------------------------
  function getGlyphEntry(ch) {
    return glyphs ? glyphs[ch] || null : null;
  }

  function getGlyphPath(ch, g) {
    if (!g || !g.d || typeof Path2D !== 'function') return null;
    let p = glyphPathCache[ch];
    if (!p) {
      p = new Path2D(g.d);
      glyphPathCache[ch] = p;
    }
    return p;
  }

  function drawTemplateGlyph(ctx, ch, dim, color) {
    const g = getGlyphEntry(ch);
    ctx.fillStyle = color;
    if (g && g.d) {
      const p = getGlyphPath(ch, g);
      if (p) {
        ctx.save();
        ctx.scale(dim / 100, dim / 100);
        ctx.fill(p, 'evenodd');
        ctx.restore();
        return g;
      }
    }
    if (g && typeof g.em === 'number' && typeof g.ox === 'number' && typeof g.oy === 'number') {
      ctx.font = `400 ${g.em * dim}px ${theme.fontTarget}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(ch, g.ox * dim, g.oy * dim);
      return g;
    }
    const fontSize = fallbackGlyphFontSize(ch, dim);
    ctx.font = `600 ${fontSize}px ${theme.fontTarget}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayGlyph(ch), dim * 0.5, dim * 0.52);
    return null;
  }

  function wordGuideMetrics(ctx, text, w, h) {
    const ref = 100;
    ctx.save();
    ctx.font = `600 ${ref}px ${theme.fontTarget}`;
    const m = ctx.measureText(text);
    ctx.restore();
    return fitWordGuideMetrics(m, w, h, ref);
  }

  function drawWordGuide(ctx, text, w, h, color) {
    if (!text) return;
    const metrics = wordGuideMetrics(ctx, text, w, h);
    const fs = metrics.fs;
    const asc = fs * metrics.ascRatio;
    const desc = fs * metrics.descRatio;
    const y = h * 0.5 + (asc - desc) / 2;
    ctx.save();
    ctx.font = `600 ${fs}px ${theme.fontTarget}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, w * 0.5, y);
    ctx.restore();
  }

  function drawWordGrid(ctx, w, h, color) {
    const insetX = w * 0.04;
    const insetY = h * 0.12;
    const boxW = w - insetX * 2;
    const boxH = h - insetY * 2;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, insetY);
    ctx.lineTo(w * 0.5, h - insetY);
    ctx.moveTo(insetX, h * 0.30);
    ctx.lineTo(w - insetX, h * 0.30);
    ctx.moveTo(insetX, h * 0.70);
    ctx.lineTo(w - insetX, h * 0.70);
    ctx.stroke();
    ctx.setLineDash([]);
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(insetX, insetY, boxW, boxH, Math.min(w, h) * 0.07);
      ctx.stroke();
    } else {
      ctx.strokeRect(insetX, insetY, boxW, boxH);
    }
    ctx.restore();
  }

  function captureMaskFromEval() {
    const n = DIST_GRID;
    const img = evalCtx.getImageData(0, 0, n, n).data;
    tplCount = captureMaskFromAlpha(img, tplMask, n);
    computeChamferDist(tplMask, tplDist, n);
  }

  function buildMaskForGlyph() {
    const n = DIST_GRID;
    const ch = guide ? guide.ch : '';
    evalCtx.setTransform(1, 0, 0, 1, 0, 0);
    evalCtx.clearRect(0, 0, n, n);
    drawTemplateGlyph(evalCtx, ch, n, '#000');
    captureMaskFromEval();
  }

  function buildMaskForWord() {
    const n = DIST_GRID;
    const word = guide ? guide.text : '';
    evalCtx.setTransform(1, 0, 0, 1, 0, 0);
    evalCtx.clearRect(0, 0, n, n);
    if (word) {
      evalCtx.save();
      evalCtx.scale(n / Math.max(1, stageW), n / Math.max(1, stageH));
      drawWordGuide(evalCtx, word, stageW, stageH, '#000');
      evalCtx.restore();
    }
    captureMaskFromEval();
  }

  function buildMaskForCurrentPad() {
    if (guide && guide.kind === 'word') buildMaskForWord();
    else buildMaskForGlyph();
    cachedMaskKey = currentMaskKey();
  }

  function renderGuide(force = false) {
    if (!guide) return;
    const w = stageW;
    const h = stageH;
    const dpr = stageDpr;
    const grid = gridVisible;
    const op = effectiveGuideOpacity();
    const id = guideId();
    const kindKey = guide.kind === 'word' ? `w${id}` : `l${id}`;
    const key = `${kindKey}|${w}x${h}|${dpr}|${theme.name}|${grid}|${op}`;

    if (cachedMaskKey !== currentMaskKey()) buildMaskForCurrentPad();
    if (!force && tplShownKey === key) return;

    if (tplCacheKey !== key || tplCacheCanvas.width !== tplCanvas.width || tplCacheCanvas.height !== tplCanvas.height) {
      tplCacheCanvas.width = tplCanvas.width;
      tplCacheCanvas.height = tplCanvas.height;
      tplCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      tplCacheCtx.clearRect(0, 0, w, h);

      if (grid) {
        if (guide.kind === 'word') {
          drawWordGrid(tplCacheCtx, w, h, theme.gridCol);
        } else {
          const size = stageSize;
          tplCacheCtx.strokeStyle = theme.gridCol;
          tplCacheCtx.lineWidth = 1;
          tplCacheCtx.setLineDash([5, 6]);
          tplCacheCtx.beginPath();
          tplCacheCtx.moveTo(size * 0.5, 0); tplCacheCtx.lineTo(size * 0.5, size);
          tplCacheCtx.moveTo(0, size * 0.5); tplCacheCtx.lineTo(size, size * 0.5);
          tplCacheCtx.moveTo(size * 0.18, size * 0.24); tplCacheCtx.lineTo(size * 0.82, size * 0.24);
          tplCacheCtx.moveTo(size * 0.18, size * 0.76); tplCacheCtx.lineTo(size * 0.82, size * 0.76);
          tplCacheCtx.stroke();
          tplCacheCtx.setLineDash([]);
          tplCacheCtx.strokeRect(size * 0.12, size * 0.12, size * 0.76, size * 0.76);
        }
      }
      if (op > 0) {
        if (guide.kind === 'word') {
          tplCacheCtx.save();
          tplCacheCtx.globalAlpha = op / 100;
          drawWordGuide(tplCacheCtx, guide.text, w, h, theme.guideCol);
          tplCacheCtx.restore();
        } else {
          const size = stageSize;
          const ch = guide.ch;
          tplCacheCtx.save();
          tplCacheCtx.globalAlpha = op / 100;
          const g = drawTemplateGlyph(tplCacheCtx, ch, size, theme.guideCol);
          if (g && typeof g.slotX === 'number') {
            const r = glyphSlotRect(g, size);
            tplCacheCtx.globalAlpha = (op / 100) * 0.45;
            tplCacheCtx.strokeStyle = theme.guideCol;
            tplCacheCtx.lineWidth = Math.max(1, size * 0.004);
            tplCacheCtx.setLineDash([4, 4]);
            if (typeof tplCacheCtx.roundRect === 'function') {
              tplCacheCtx.beginPath();
              tplCacheCtx.roundRect(r.sx, r.sy, r.sw, r.sh, size * 0.02);
              tplCacheCtx.stroke();
            } else {
              tplCacheCtx.strokeRect(r.sx, r.sy, r.sw, r.sh);
            }
          }
          tplCacheCtx.restore();
        }
      }
      tplCacheKey = key;
    }
    tplCtx.clearRect(0, 0, w, h);
    tplCtx.drawImage(tplCacheCanvas, 0, 0, w, h);
    tplShownKey = key;
  }

  // --- Brush / stroke drawing --------------------------------------------------------------------
  function baseBrushWidth(scale = stageSize) {
    return (brushSize / 340) * scale;
  }

  function eraserDiameter(scale = stageSize) {
    return Math.max(14, (ERASER_DIAMETER_REF / 340) * scale);
  }

  function strokeUsesPressure(s) {
    return !!(s && s.pen && pressureEnabled && s.hasPressure);
  }

  function setDrawStyle(width) {
    drawCtx.strokeStyle = theme.inkCol;
    drawCtx.lineWidth = typeof width === 'number' ? width : baseBrushWidth();
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
  }

  function drawSmoothStroke(ctx, s, scaleX, scaleY, limit, forEval = false, stopAtMid = false) {
    const len = s.length;
    if (!len) return 0;
    const brushScale = Math.min(scaleX, scaleY);
    const baseW = forEval ? Math.max(4, baseBrushWidth(brushScale)) : baseBrushWidth(brushScale);
    const usePressure = strokeUsesPressure(s);
    const end = limit !== null ? Math.min(len, limit) : len;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (!usePressure) {
      ctx.lineWidth = baseW;
      ctx.beginPath();
      const x0 = s[0].x * scaleX, y0 = s[0].y * scaleY;
      ctx.moveTo(x0, y0);
      if (end === 1) {
        ctx.lineTo(x0 + 0.1, y0 + 0.1);
        ctx.stroke();
        return 1;
      }
      for (let i = 1; i < end; i++) {
        const p = s[i - 1], c = s[i];
        ctx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, (p.x + c.x) * 0.5 * scaleX, (p.y + c.y) * 0.5 * scaleY);
      }
      if (end === len && !stopAtMid) {
        const last = s[len - 1];
        ctx.lineTo(last.x * scaleX, last.y * scaleY);
      }
      ctx.stroke();
      return end;
    }
    // Pressure-sensitive pen stroke: draw smooth rounded midpoint segments with variable width
    let lx = s[0].x * scaleX, ly = s[0].y * scaleY;
    if (end === 1) {
      ctx.lineWidth = Math.max(forEval ? 4 : 1, pressureWidth(s[0].p, baseW, forEval));
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 0.1, ly + 0.1);
      ctx.stroke();
      return 1;
    }
    for (let i = 1; i < end; i++) {
      const p = s[i - 1], c = s[i];
      const mx = (p.x + c.x) * 0.5 * scaleX;
      const my = (p.y + c.y) * 0.5 * scaleY;
      const avgP = ((p.p ?? 0.5) + (c.p ?? 0.5)) * 0.5;
      ctx.lineWidth = Math.max(forEval ? 4 : 1, pressureWidth(avgP, baseW, forEval));
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, mx, my);
      ctx.stroke();
      lx = mx;
      ly = my;
    }
    if (end === len && !stopAtMid) {
      const last = s[len - 1];
      ctx.lineWidth = Math.max(forEval ? 4 : 1, pressureWidth(last.p, baseW, forEval));
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(last.x * scaleX, last.y * scaleY);
      ctx.stroke();
    }
    return end;
  }

  function redrawStrokes(strokes, currentStroke, limitPoints = null, stopCurrentAtMid = false) {
    drawCtx.clearRect(0, 0, stageW, stageH);
    setDrawStyle();
    let drawn = 0;
    const list = strokes || [];
    for (let k = 0; k < list.length; k++) {
      const rem = limitPoints !== null ? limitPoints - drawn : null;
      if (rem !== null && rem <= 0) return;
      drawn += drawSmoothStroke(drawCtx, list[k], stageW, stageH, rem, false);
    }
    if (currentStroke && (limitPoints === null || drawn < limitPoints)) {
      drawSmoothStroke(
        drawCtx,
        currentStroke,
        stageW,
        stageH,
        limitPoints !== null ? limitPoints - drawn : null,
        false,
        stopCurrentAtMid
      );
    }
  }

  function flushLiveStroke() {
    drawRaf = 0;
    if (!liveStroke || drawHead >= liveStroke.length) return;
    const s = liveStroke;
    const scaleX = stageW, scaleY = stageH;
    const baseW = baseBrushWidth(stageSize);
    const usePressure = strokeUsesPressure(s);
    // If real pressure arrived after the initial uniform dot, redraw once up to the latest midpoint
    if (usePressure && !s.renderedWithPressure) {
      s.renderedWithPressure = true;
      const stored = getStrokes() || [];
      redrawStrokes(stored, s, null, true);
      const last = s[s.length - 1];
      drawLastMidX = s.length > 1 ? (s[s.length - 2].x + last.x) * 0.5 * scaleX : last.x * scaleX;
      drawLastMidY = s.length > 1 ? (s[s.length - 2].y + last.y) * 0.5 * scaleY : last.y * scaleY;
      drawHead = s.length;
      return;
    }
    if (!usePressure) {
      setDrawStyle(baseW);
      drawCtx.beginPath();
      drawCtx.moveTo(drawLastMidX, drawLastMidY);
      for (let i = drawHead; i < s.length; i++) {
        const p = s[i - 1], c = s[i];
        const mx = (p.x + c.x) * 0.5 * scaleX;
        const my = (p.y + c.y) * 0.5 * scaleY;
        drawCtx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, mx, my);
        drawLastMidX = mx;
        drawLastMidY = my;
      }
      drawCtx.stroke();
    } else {
      drawCtx.strokeStyle = theme.inkCol;
      drawCtx.lineCap = 'round';
      drawCtx.lineJoin = 'round';
      for (let i = drawHead; i < s.length; i++) {
        const p = s[i - 1], c = s[i];
        const mx = (p.x + c.x) * 0.5 * scaleX;
        const my = (p.y + c.y) * 0.5 * scaleY;
        const avgP = ((p.p ?? 0.5) + (c.p ?? 0.5)) * 0.5;
        drawCtx.lineWidth = Math.max(1, pressureWidth(avgP, baseW, false));
        drawCtx.beginPath();
        drawCtx.moveTo(drawLastMidX, drawLastMidY);
        drawCtx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, mx, my);
        drawCtx.stroke();
        drawLastMidX = mx;
        drawLastMidY = my;
      }
    }
    drawHead = s.length;
  }

  function beginLiveStroke(stroke) {
    liveStroke = stroke;
    const p = stroke[0];
    stroke.renderedWithPressure = strokeUsesPressure(stroke);
    drawLastMidX = p.x * stageW;
    drawLastMidY = p.y * stageH;
    drawHead = 1;
    const w0 = strokeUsesPressure(stroke)
      ? Math.max(1, pressureWidth(p.p, baseBrushWidth(), false))
      : baseBrushWidth();
    setDrawStyle(w0);
    drawCtx.beginPath();
    drawCtx.moveTo(drawLastMidX, drawLastMidY);
    drawCtx.lineTo(drawLastMidX + 0.1, drawLastMidY + 0.1);
    drawCtx.stroke();
  }

  function queueLiveRender() {
    if (!drawRaf) drawRaf = requestAnimationFrame(flushLiveStroke);
  }

  function finishLiveStroke(stroke) {
    if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
    if (stroke && stroke.length) {
      liveStroke = stroke;
      flushLiveStroke();
      if (stroke.length > 1) {
        const last = stroke[stroke.length - 1];
        const w = strokeUsesPressure(stroke)
          ? Math.max(1, pressureWidth(last.p, baseBrushWidth(), false))
          : baseBrushWidth();
        setDrawStyle(w);
        drawCtx.beginPath();
        drawCtx.moveTo(drawLastMidX, drawLastMidY);
        drawCtx.lineTo(last.x * stageW, last.y * stageH);
        drawCtx.stroke();
      }
    }
    liveStroke = null;
    drawHead = 0;
  }

  function cancelLiveRender() {
    if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
    liveStroke = null;
    drawHead = 0;
  }

  // --- Heat-map overlay / scoring ----------------------------------------------------------------
  function clearHeatOverlay() {
    if (!heatActive) return;
    heatCtx.clearRect(0, 0, stageW, stageH);
    heatActive = false;
  }

  function clearScores() {
    if (onScoreCleared) onScoreCleared();
  }

  function clearHeat() {
    clearHeatOverlay();
    clearScores();
  }

  function analyzeStrokes(strokes) {
    const list = strokes || [];
    if (!list.length) return null;
    if (cachedMaskKey !== currentMaskKey()) buildMaskForCurrentPad();
    const n = DIST_GRID;
    evalCtx.setTransform(1, 0, 0, 1, 0, 0);
    evalCtx.clearRect(0, 0, n, n);
    evalCtx.lineWidth = Math.max(4, baseBrushWidth(n));
    evalCtx.lineCap = 'round';
    evalCtx.lineJoin = 'round';
    evalCtx.strokeStyle = '#000';
    for (let k = 0; k < list.length; k++) {
      drawSmoothStroke(evalCtx, list[k], n, n, null, true);
    }
    const score = scoreTraceMasks({
      grid: n,
      templateMask: tplMask,
      templateDist: tplDist,
      templateCount: tplCount,
      userAlphaData: evalCtx.getImageData(0, 0, n, n).data,
      userMask,
      userDist,
      heatData: heatImg.data,
    });
    evalCtx.putImageData(heatImg, 0, 0);
    heatCtx.clearRect(0, 0, stageW, stageH);
    heatCtx.drawImage(evalCanvas, 0, 0, stageW, stageH);
    drawCtx.clearRect(0, 0, stageW, stageH);
    heatActive = true;
    const result = {
      overall: score.overall,
      coverage: score.coverage,
      precision: score.precision,
    };
    if (onScore) onScore(result);
    return result;
  }

  function isHeatActive() {
    return heatActive;
  }

  function eraseAlong(strokes, x0, y0, x1, y1) {
    return eraseStrokesAlong(
      strokes,
      x0, y0, x1, y1,
      eraserDiameter(),
      stageW,
      stageH
    );
  }

  // --- Cursor rendering --------------------------------------------------------------------------
  function hideCursor() {
    if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = 0; }
    hoverRect = null;
    if (stylusCursorEl) stylusCursorEl.classList.remove('visible', 'eraser', 'eraser-press');
  }

  // Some tablets stop sending pen hover events when the stylus lifts away instead of firing pointerleave.
  function scheduleHoverHide() {
    if (hoverHideTimer) clearTimeout(hoverHideTimer);
    hoverHideTimer = setTimeout(() => {
      hoverHideTimer = 0;
      hideCursor();
    }, HOVER_HIDE_MS);
  }

  function showHoverCursor(x, y) {
    if (!stylusCursorEl) return;
    // Draw and erase hover rings share the same brush-sized diameter.
    const d = Math.max(6, Math.round(baseBrushWidth()));
    stylusCursorEl.style.width = `${d}px`;
    stylusCursorEl.style.height = `${d}px`;
    stylusCursorEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    stylusCursorEl.classList.remove('eraser-press');
    stylusCursorEl.classList.toggle('eraser', cursorEraser);
    stylusCursorEl.classList.add('visible');
    scheduleHoverHide();
  }

  // Native CSS cursors disappear while a pen/touch is in contact, so draw the white eraser symbol in
  // the DOM during an active erase stroke.
  function showEraserPressCursor(x, y) {
    if (!stylusCursorEl) return;
    if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = 0; }
    stylusCursorEl.style.width = `${ERASER_CURSOR_SIZE}px`;
    stylusCursorEl.style.height = `${ERASER_CURSOR_SIZE}px`;
    stylusCursorEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    stylusCursorEl.classList.remove('eraser');
    stylusCursorEl.classList.add('eraser-press', 'visible');
  }

  function setHoverRect(rect) {
    hoverRect = rect;
  }

  function getHoverRect() {
    return hoverRect;
  }

  function remeasure() {
    cachedMaskKey = '';
    tplCacheKey = '';
    tplShownKey = '';
  }

  function destroy() {
    if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = 0; }
    if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
    liveStroke = null;
    drawHead = 0;
    hoverRect = null;
    if (stylusCursorEl) {
      stylusCursorEl.classList.remove('visible', 'eraser', 'eraser-press');
      stylusCursorEl.style.width = '';
      stylusCursorEl.style.height = '';
      stylusCursorEl.style.transform = '';
    }
    tplCtx.clearRect(0, 0, stageW, stageH);
    heatCtx.clearRect(0, 0, stageW, stageH);
    drawCtx.clearRect(0, 0, stageW, stageH);
    heatActive = false;
    cachedMaskKey = '';
    tplCacheKey = '';
    tplShownKey = '';
    tplCount = 0;
    tplCacheCanvas.width = 0;
    tplCacheCanvas.height = 0;
    evalCanvas.width = 0;
    evalCanvas.height = 0;
    for (const ch in glyphPathCache) delete glyphPathCache[ch];
  }

  return {
    setTheme,
    setGuide,
    setMode,
    setGuideRevealed,
    setGuideOpacity,
    setGridVisible,
    setBrushSize,
    setPressureEnabled,
    setCursorTool,
    resize,
    renderGuide,
    remeasure,
    redrawStrokes,
    beginLiveStroke,
    queueLiveRender,
    finishLiveStroke,
    cancelLiveRender,
    analyzeStrokes,
    clearHeat,
    clearScores,
    isHeatActive,
    eraseAlong,
    hideCursor,
    showHoverCursor,
    showEraserPressCursor,
    setHoverRect,
    getHoverRect,
    destroy,
  };
}

// --- 3. INPUT / HISTORY LAYER --------------------------------------------------------------------
function createScribblePad(canvas, options) {
  const opts = options || {};
  if (!canvas) throw new Error('createScribblePad(canvas, options) requires a drawing canvas');

  const cb = {
    onScore: typeof opts.onScore === 'function' ? opts.onScore : null,
    onScoreCleared: typeof opts.onScoreCleared === 'function' ? opts.onScoreCleared : null,
    onStrokesChange: typeof opts.onStrokesChange === 'function' ? opts.onStrokesChange : null,
    onPenDetected: typeof opts.onPenDetected === 'function' ? opts.onPenDetected : null,
    onEraserUndo: typeof opts.onEraserUndo === 'function' ? opts.onEraserUndo : null,
  };

  let strokes = [];
  let currentStroke = null;
  let drawing = false;
  let tool = opts.tool === 'erase' ? 'erase' : 'draw';
  let erasing = false;
  let eraserLastX = 0, eraserLastY = 0;
  let stylusOnly = !!opts.stylusOnly;
  let penDetected = false;
  let lastPenTime = -1e9;
  let activePointerType = null;
  let activePointerId = null;
  let strokeStartTime = 0;
  let stageRect = null;
  let replayRaf = 0;
  let destroyed = false;

  const surface = createSurface(canvas, {
    stage: opts.stage,
    templateCanvas: opts.templateCanvas,
    heatCanvas: opts.heatCanvas,
    stylusCursor: opts.stylusCursor,
    glyphs: opts.glyphs,
    displayGlyph: opts.displayGlyph,
    theme: opts.theme,
    guide: opts.guide,
    mode: opts.mode,
    guideRevealed: opts.guideRevealed,
    guideOpacity: opts.guideOpacity,
    gridVisible: opts.gridVisible,
    brushSize: opts.brushSize,
    pressureEnabled: opts.pressureEnabled,
    tool,
    getStrokes: () => strokes,
    onScore: cb.onScore,
    onScoreCleared: cb.onScoreCleared,
  });
  surface.setCursorTool(tool);
  canvas.classList.toggle('eraser', tool === 'erase');

  const listeners = [];
  function addListener(target, type, handler, listenerOpts) {
    target.addEventListener(type, handler, listenerOpts);
    const capture = typeof listenerOpts === 'object' && listenerOpts ? !!listenerOpts.capture : !!listenerOpts;
    listeners.push({ target, type, handler, capture });
  }
  function removeListeners() {
    for (let i = 0; i < listeners.length; i++) {
      const l = listeners[i];
      l.target.removeEventListener(l.type, l.handler, l.capture);
    }
    listeners.length = 0;
  }

  function emitStrokesChange() {
    if (cb.onStrokesChange) cb.onStrokesChange(strokes.slice());
  }

  function stopReplay() {
    if (replayRaf) { cancelAnimationFrame(replayRaf); replayRaf = 0; }
  }

  function hideCursor() {
    surface.hideCursor();
  }

  function markPenDetected() {
    lastPenTime = performance.now();
    if (!penDetected) {
      penDetected = true;
      if (cb.onPenDetected) cb.onPenDetected();
    }
  }

  function resetActiveStroke() {
    if (activePointerId !== null) {
      try { canvas.releasePointerCapture(activePointerId); } catch (_) {}
    }
    canvas.classList.remove('erasing');
    drawing = false;
    erasing = false;
    activePointerType = null;
    activePointerId = null;
    surface.cancelLiveRender();
    currentStroke = null;
    stageRect = null;
  }

  function undoLastStroke(fromEraser = false) {
    if (!strokes.length && !surface.isHeatActive()) return;
    stopReplay();
    if (surface.isHeatActive()) {
      surface.clearHeat();
      surface.redrawStrokes(strokes, currentStroke);
      return;
    }
    strokes.pop();
    surface.clearScores();
    surface.redrawStrokes(strokes, currentStroke);
    emitStrokesChange();
    if (fromEraser && cb.onEraserUndo) cb.onEraserUndo();
  }

  function eraseAlong(x0, y0, x1, y1) {
    const res = surface.eraseAlong(strokes, x0, y0, x1, y1);
    if (!res.changed) return false;
    strokes = res.strokes;
    emitStrokesChange();
    return true;
  }

  function getNormPt(e, isPen) {
    const r = stageRect || canvas.getBoundingClientRect();
    const rawP = isPen && typeof e.pressure === 'number' && e.pressure > 0 ? e.pressure : 0.5;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      p: rawP,
    };
  }

  function cancelActiveStroke() {
    resetActiveStroke();
    surface.redrawStrokes(strokes, currentStroke);
  }

  // Guard against iOS long-press callout, selection loupe, and Scribble hijacking the canvas
  addListener(canvas, 'touchstart', (e) => { e.preventDefault(); }, { passive: false });
  addListener(canvas, 'contextmenu', (e) => { e.preventDefault(); });
  addListener(canvas, 'pointerenter', (e) => {
    if (e.pointerType === 'pen') surface.setHoverRect(canvas.getBoundingClientRect());
  });
  addListener(window, 'scroll', hideCursor, { passive: true });
  addListener(window, 'resize', hideCursor);
  addListener(window, 'blur', hideCursor);
  addListener(document, 'visibilitychange', () => {
    if (document.hidden) hideCursor();
  });
  addListener(window, 'pointermove', (e) => {
    if (e.pointerType !== 'pen' && !erasing) hideCursor();
  }, { passive: true });
  addListener(window, 'pointerdown', (e) => {
    if (e.pointerType !== 'pen' && !erasing) hideCursor();
  }, { capture: true, passive: true });

  addListener(canvas, 'pointerdown', (e) => {
    const isPen = e.pointerType === 'pen';
    const isTouch = e.pointerType === 'touch';
    const isMouse = e.pointerType === 'mouse';
    if (isPen) {
      markPenDetected();
      // Eraser end on S Pen / Surface Pen / Wacom (button 5 or buttons bit 32)
      if (e.button === 5 || (e.buttons & 32) !== 0) {
        e.preventDefault();
        hideCursor();
        undoLastStroke(true);
        return;
      }
      if (e.button !== 0 && e.button !== -1) return;
      // Palm-lands-before-nib race: if a touch stroke just started, cancel it and let the pen draw
      if (drawing && activePointerType === 'touch' && performance.now() - strokeStartTime < 180) {
        cancelActiveStroke();
      }
    } else if (isMouse) {
      if (e.button !== 0) return;
    } else if (isTouch) {
      // Palm rejection: ignore touch in stylus-only mode or right after a pen event
      if (stylusOnly || (performance.now() - lastPenTime < 700)) {
        e.preventDefault();
        return;
      }
    }
    if ((!e.isPrimary && !isPen) || drawing || erasing) return;
    e.preventDefault();
    hideCursor();
    if (tool === 'erase') {
      const wasReplay = replayRaf !== 0;
      stopReplay();
      const wasHeat = surface.isHeatActive();
      if (wasHeat) surface.clearHeat();
      stageRect = canvas.getBoundingClientRect();
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      erasing = true;
      canvas.classList.add('erasing');
      activePointerType = e.pointerType;
      activePointerId = e.pointerId;
      surface.showEraserPressCursor(e.clientX - stageRect.left, e.clientY - stageRect.top);
      const ep = getNormPt(e, isPen);
      eraserLastX = ep.x;
      eraserLastY = ep.y;
      const changed = eraseAlong(ep.x, ep.y, ep.x, ep.y);
      if (changed || wasHeat || wasReplay) surface.redrawStrokes(strokes, currentStroke);
      return;
    }
    if (surface.isHeatActive()) {
      surface.clearHeat();
      surface.redrawStrokes(strokes, currentStroke);
    }
    stopReplay();
    stageRect = canvas.getBoundingClientRect();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    drawing = true;
    activePointerType = e.pointerType;
    activePointerId = e.pointerId;
    strokeStartTime = performance.now();
    const p = getNormPt(e, isPen);
    currentStroke = [p];
    currentStroke.pen = isPen;
    currentStroke.hasPressure = isPen && typeof e.pressure === 'number'
      && e.pressure > 0 && Math.abs(e.pressure - 0.5) > 0.01;
    surface.beginLiveStroke(currentStroke);
  });

  addListener(canvas, 'pointermove', (e) => {
    const isPen = e.pointerType === 'pen';
    if (isPen) markPenDetected();
    if (erasing) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      e.preventDefault();
      if (stageRect) surface.showEraserPressCursor(e.clientX - stageRect.left, e.clientY - stageRect.top);
      const pt = getNormPt(e, isPen);
      if (eraseAlong(eraserLastX, eraserLastY, pt.x, pt.y)) {
        surface.redrawStrokes(strokes, currentStroke);
      }
      eraserLastX = pt.x;
      eraserLastY = pt.y;
      return;
    }
    // Stylus hover preview (Apple Pencil Pro/M2+, S Pen)
    if (isPen && !drawing && e.buttons === 0) {
      let hoverRect = surface.getHoverRect();
      if (!hoverRect) {
        hoverRect = canvas.getBoundingClientRect();
        surface.setHoverRect(hoverRect);
      }
      const x = e.clientX - hoverRect.left;
      const y = e.clientY - hoverRect.top;
      if (x < 0 || y < 0 || x > hoverRect.width || y > hoverRect.height) {
        hideCursor();
        return;
      }
      surface.showHoverCursor(x, y);
      return;
    }
    if (!drawing || !currentStroke) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    if (!e.isPrimary && activePointerType !== e.pointerType) return;
    if (e.pointerType === 'touch' && stylusOnly) {
      cancelActiveStroke();
      return;
    }
    e.preventDefault();
    let events = null;
    if (typeof e.getCoalescedEvents === 'function') {
      try { events = e.getCoalescedEvents(); } catch (_) { events = null; }
    }
    const batch = events && events.length ? events : [e];
    const minDistSq = isPen ? 0.000009 : 0.000016;
    let added = false;
    for (let i = 0; i < batch.length; i++) {
      const ev = batch[i];
      const p = getNormPt(ev, isPen);
      if (isPen && typeof ev.pressure === 'number' && ev.pressure > 0 && Math.abs(ev.pressure - 0.5) > 0.01) {
        currentStroke.hasPressure = true;
      }
      const last = currentStroke[currentStroke.length - 1];
      const dx = p.x - last.x, dy = p.y - last.y;
      if (dx * dx + dy * dy >= minDistSq) {
        currentStroke.push(p);
        added = true;
      }
    }
    if (added) surface.queueLiveRender();
  });

  function endDraw(e) {
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
    if (!drawing) return;
    drawing = false;
    activePointerType = null;
    activePointerId = null;
    surface.finishLiveStroke(currentStroke);
    if (currentStroke && currentStroke.length) {
      strokes.push(currentStroke);
      emitStrokesChange();
    }
    currentStroke = null;
    stageRect = null;
  }

  function endErase(e) {
    if (!erasing) return;
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
    resetActiveStroke();
  }

  addListener(canvas, 'pointerup', (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    if (erasing) endErase(e);
    else endDraw(e);
    hideCursor();
  });
  addListener(canvas, 'pointercancel', (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    if (erasing) endErase(e);
    else endDraw(e);
    hideCursor();
  });
  addListener(canvas, 'pointerleave', () => {
    if (!erasing) hideCursor();
  });
  addListener(canvas, 'pointerout', (e) => {
    if (e.pointerType === 'pen' && !erasing) hideCursor();
  });

  // --- Public API --------------------------------------------------------------------------------
  function setTheme(next) {
    surface.setTheme(next);
  }
  function setGuide(next) {
    surface.setGuide(next);
  }
  function setMode(next) {
    surface.setMode(next);
  }
  function setGuideRevealed(on) {
    surface.setGuideRevealed(on);
  }
  function setTool(next) {
    const t = next === 'erase' ? 'erase' : 'draw';
    if (t === tool) return;
    tool = t;
    surface.setCursorTool(tool);
    canvas.classList.toggle('eraser', tool === 'erase');
    stopReplay();
    resetActiveStroke();
    if (!surface.isHeatActive()) surface.redrawStrokes(strokes, currentStroke);
    hideCursor();
  }
  function setBrushSize(v) {
    const n = Number(v);
    if (Number.isFinite(n)) surface.setBrushSize(n);
  }
  function setGuideOpacity(v) {
    const n = Number(v);
    if (Number.isFinite(n)) surface.setGuideOpacity(n);
  }
  function setGridVisible(on) {
    surface.setGridVisible(on);
  }
  function setStylusOnly(on) {
    stylusOnly = !!on;
  }
  function setPressureEnabled(on) {
    surface.setPressureEnabled(on);
  }
  function getTool() {
    return tool;
  }
  function resize() {
    const changed = surface.resize();
    if (changed) stageRect = null;
    return changed;
  }
  function remeasure() {
    surface.remeasure();
  }
  function renderGuide(force = false) {
    surface.renderGuide(force);
  }
  function redrawStrokes(limitPoints = null, stopCurrentAtMid = false) {
    surface.redrawStrokes(strokes, currentStroke, limitPoints, stopCurrentAtMid);
  }
  function clearHeat() {
    surface.clearHeat();
  }
  function undo() {
    undoLastStroke(false);
  }
  function clear() {
    stopReplay();
    resetActiveStroke();
    hideCursor();
    strokes = [];
    surface.clearHeat();
    surface.redrawStrokes(strokes, currentStroke);
    emitStrokesChange();
  }
  function replay() {
    if (!strokes.length) return false;
    surface.clearHeat();
    stopReplay();
    let totalPts = 0;
    for (let i = 0; i < strokes.length; i++) totalPts += strokes[i].length;
    const dur = Math.min(1100, Math.max(400, totalPts * 12));
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      if (p >= 1) {
        surface.redrawStrokes(strokes, currentStroke);
        replayRaf = 0;
        return;
      }
      surface.redrawStrokes(strokes, currentStroke, Math.max(1, Math.ceil(totalPts * p)));
      replayRaf = requestAnimationFrame(step);
    };
    replayRaf = requestAnimationFrame(step);
    return true;
  }
  function analyze() {
    if (!strokes.length) return null;
    stopReplay();
    return surface.analyzeStrokes(strokes);
  }
  function hasStrokes() {
    return strokes.length > 0;
  }
  function isDrawing() {
    return drawing || !!currentStroke;
  }
  function isHeatActive() {
    return surface.isHeatActive();
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    removeListeners();
    stopReplay();
    resetActiveStroke();
    hideCursor();
    strokes = [];
    currentStroke = null;
    stageRect = null;
    canvas.classList.remove('erasing', 'eraser');
    surface.destroy();
  }

  return {
    setTheme,
    setGuide,
    setMode,
    setGuideRevealed,
    setTool,
    setBrushSize,
    setGuideOpacity,
    setGridVisible,
    setStylusOnly,
    setPressureEnabled,
    resize,
    remeasure,
    renderGuide,
    redrawStrokes,
    undo,
    clear,
    clearHeat,
    replay,
    analyze,
    stopReplay,
    hideCursor,
    destroy,
    getTool,
    hasStrokes,
    isDrawing,
    isHeatActive,
  };
}

ScriptStudio.createScribblePad = createScribblePad;

const helpers = {
  DIST_GRID,
  GRID_LEN,
  fitWordGuideMetrics,
  wordGuideMetrics,
  fallbackGlyphFontSize,
  glyphSlotRect,
  pressureWidth,
  computeChamferDist,
  captureMaskFromAlpha,
  scoreTraceMasks,
  copyStrokeMeta,
  strokePointDistSq,
  segmentCircleRange,
  strokeTouchesEraser,
  interpolateStrokePoint,
  clipStrokeOutsideCircle,
  eraseStrokesAt,
  eraseStrokesAlong,
};
ScriptStudio.ScribblePad = helpers;
for (const key of Object.keys(helpers)) {
  if (!(key in ScriptStudio)) ScriptStudio[key] = helpers[key];
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Object.assign({ createScribblePad, ScribblePad: helpers }, helpers);
}

})(typeof window !== 'undefined' ? window : globalThis);
