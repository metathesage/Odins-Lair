import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

export interface LairTextureLibrary {
  flagstoneWet: PbrTextureSet;
  flagstoneDry: PbrTextureSet;
  ashlarWall: PbrTextureSet;
  basaltRock: PbrTextureSet;
  dragonBone: PbrTextureSet;
  goldHoard: PbrTextureSet;
  crucibleSeal: PbrTextureSet;
  runeGlyphs: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = x * 374761393 + y * 668265263 + seed * 1442695041;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2D(ix, iy, freq, seed);
  const n10 = hash2D(ix + 1, iy, freq, seed);
  const n01 = hash2D(ix, iy + 1, freq, seed);
  const n11 = hash2D(ix + 1, iy + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileableValueNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Tileable Voronoi cellular distance returning [edgeDistance, cellId, radialCenterDist].
 */
function tileableVoronoi(
  u: number,
  v: number,
  cols: number,
  rows: number,
  jitter: number,
  seed: number,
): [number, number, number] {
  const gx = u * cols;
  const gy = v * rows;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);

  let d1 = 999;
  let d2 = 999;
  let bestCell = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const wx = ((cx % cols) + cols) % cols;
      const wy = ((cy % rows) + rows) % rows;
      const rx = hash2D(wx, wy, cols, seed + 13);
      const ry = hash2D(wx, wy, rows, seed + 79);
      const px = cx + 0.5 + (rx - 0.5) * jitter;
      const py = cy + 0.5 + (ry - 0.5) * jitter;
      const dist = Math.hypot(gx - px, gy - py);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        bestCell = hash2D(wx, wy, cols + rows, seed + 193);
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }

  return [d2 - d1, bestCell, d1];
}

function configureColorTexture(tex: THREE.CanvasTexture, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  tex: THREE.CanvasTexture | THREE.DataTexture,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): void {
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
}

function buildNormalMapFromHeight(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const idx = (x: number, y: number) => (((y + size) % size) * size + ((x + size) % size));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = heights[idx(x - 1, y)];
      const hR = heights[idx(x + 1, y)];
      const hD = heights[idx(x, y - 1)];
      const hU = heights[idx(x, y + 1)];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const p = (y * size + x) * 4;
      data[p] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      data[p + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      data[p + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      data[p + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  configureDataTexture(tex, maxAniso, repeatX, repeatY);
  return tex;
}

function createCanvasTriple(size: number) {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;

  return {
    albedoCanvas,
    albedoCtx,
    albedoImg: albedoCtx.createImageData(size, size),
    roughCanvas,
    roughCtx,
    roughImg: roughCtx.createImageData(size, size),
    aoCanvas,
    aoCtx,
    aoImg: aoCtx.createImageData(size, size),
  };
}

function finalizePbrTriple(
  triple: ReturnType<typeof createCanvasTriple>,
  heights: Float32Array,
  size: number,
  normalStrength: number,
  maxAniso: number,
  repeatX: number,
  repeatY: number,
): PbrTextureSet {
  triple.albedoCtx.putImageData(triple.albedoImg, 0, 0);
  triple.roughCtx.putImageData(triple.roughImg, 0, 0);
  triple.aoCtx.putImageData(triple.aoImg, 0, 0);

  const map = configureColorTexture(new THREE.CanvasTexture(triple.albedoCanvas), maxAniso, repeatX, repeatY);
  const roughnessMap = new THREE.CanvasTexture(triple.roughCanvas);
  configureDataTexture(roughnessMap, maxAniso, repeatX, repeatY);
  const aoMap = new THREE.CanvasTexture(triple.aoCanvas);
  configureDataTexture(aoMap, maxAniso, repeatX, repeatY);
  const normalMap = buildNormalMapFromHeight(heights, size, normalStrength, maxAniso, repeatX, repeatY);

  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Irregular fractured polygonal stone flagstones with chipped edges,
 * stone-to-stone slate/basalt tinting, AO crevices, and reflective rainwater puddles.
 */
function createFlagstoneSet(
  size: number,
  wetPuddles: boolean,
  maxAniso: number,
  repeatX: number,
  repeatY: number,
): PbrTextureSet {
  const triple = createCanvasTriple(size);
  const heights = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;

      // Organic irregular polygonal stone slabs (high jitter eliminates grid look)
      const edgeWarp = (tileableFbm(u, v, 12, 3, 27) - 0.5) * 0.14;
      const [rawEdge, slabId] = tileableVoronoi(u, v, 4, 5, 0.84, wetPuddles ? 101 : 209);
      const edge = rawEdge + edgeWarp;

      const stoneMask = Math.max(0, Math.min(1, (edge - 0.032) / 0.09));
      const fineGrain = tileableFbm(u, v, 22, 3, 41);
      const macroWear = tileableFbm(u, v, 4, 3, 77);
      const microCrack = Math.abs(tileableFbm(u, v, 13, 2, 173) - 0.5) < 0.016 ? 0.52 : 1.0;

      // Organic puddle pools inside depressed slabs & center corridor channel
      const puddleNoise = tileableFbm(u + 0.18, v + 0.31, 3, 3, 307);
      const isPuddle = wetPuddles ? Math.max(0, Math.min(1, (0.52 - puddleNoise) / 0.11)) : 0;

      const slabTilt = 0.7 + slabId * 0.3;
      const heightVal = stoneMask * slabTilt * (0.55 + fineGrain * 0.45) * microCrack * (1 - isPuddle * 0.45);
      heights[py * size + px] = heightVal;

      // Weathered dark slate-basalt palette (cool shadowed charcoal, never flat grey or reddish mud)
      const coolShift = (slabId - 0.5) * 12;
      let r = (34 + slabId * 20 + fineGrain * 22 + macroWear * 10 + coolShift * 0.6) * (0.26 + 0.74 * stoneMask) * microCrack;
      let g = (36 + slabId * 21 + fineGrain * 22 + macroWear * 10 + coolShift * 0.8) * (0.26 + 0.74 * stoneMask) * microCrack;
      let b = (40 + slabId * 22 + fineGrain * 24 + macroWear * 11 + coolShift * 1.1) * (0.26 + 0.74 * stoneMask) * microCrack;

      if (stoneMask < 0.45) {
        r *= 0.58;
        g *= 0.62;
        b *= 0.58;
      }

      if (isPuddle > 0.05) {
        const wetDark = 1 - isPuddle * 0.58;
        r *= wetDark;
        g *= wetDark;
        b *= wetDark * 1.02;
      }

      const p = (py * size + px) * 4;
      triple.albedoImg.data[p] = Math.min(255, Math.max(0, Math.round(r)));
      triple.albedoImg.data[p + 1] = Math.min(255, Math.max(0, Math.round(g)));
      triple.albedoImg.data[p + 2] = Math.min(255, Math.max(0, Math.round(b)));
      triple.albedoImg.data[p + 3] = 255;

      const baseRough = wetPuddles ? 0.52 + fineGrain * 0.28 : 0.74 + fineGrain * 0.22;
      const rough = baseRough * (1 - isPuddle) + 0.04 * isPuddle;
      const rByte = Math.round(Math.min(255, Math.max(0, rough * 255)));
      triple.roughImg.data[p] = rByte;
      triple.roughImg.data[p + 1] = rByte;
      triple.roughImg.data[p + 2] = rByte;
      triple.roughImg.data[p + 3] = 255;

      const aoVal = Math.max(0.18, Math.min(1, 0.24 + 0.76 * stoneMask * microCrack));
      const aoByte = Math.round(aoVal * 255);
      triple.aoImg.data[p] = aoByte;
      triple.aoImg.data[p + 1] = aoByte;
      triple.aoImg.data[p + 2] = aoByte;
      triple.aoImg.data[p + 3] = 255;
    }
  }

  return finalizePbrTriple(triple, heights, size, 4.8, maxAniso, repeatX, repeatY);
}

/**
 * Irregular hand-hewn dungeon ashlar blocks with varied block lengths,
 * chiseled bevel edges, damp water-streak staining, and deep mortar AO.
 */
function createAshlarWallSet(size: number, maxAniso: number, repeatX: number, repeatY: number): PbrTextureSet {
  const triple = createCanvasTriple(size);
  const heights = new Float32Array(size * size);

  const rows = 4;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    const rowF = v * rows;
    const rowIdx = Math.floor(rowF);
    const rowFrac = rowF - rowIdx;

    // Variable uneven block counts per course (2, 3, or 4 blocks)
    const colsInRow = 2 + (Math.floor(hash2D(rowIdx, 7, 16, 401) * 3) % 3);
    const rowOffset = hash2D(rowIdx, 3, 16, 509);

    for (let px = 0; px < size; px++) {
      const u = px / size;
      const colF = u * colsInRow + rowOffset * 1.9;
      const colIdx = Math.floor(colF);
      const colFrac = colF - colIdx;

      const chipWarp = (tileableFbm(u, v, 10, 3, 613) - 0.5) * 0.14;
      const edgeX = Math.min(colFrac, 1 - colFrac) + chipWarp;
      const edgeY = Math.min(rowFrac, 1 - rowFrac) + chipWarp * 0.75;
      const minEdge = Math.min(edgeX, edgeY);

      const bevel = Math.max(0, Math.min(1, (minEdge - 0.025) / 0.075));
      const chisel = tileableFbm(u, v, 18, 4, 211);
      const strata = tileableFbm(u * 1.8, v * 0.9, 6, 3, 389);
      const dripStreak = tileableFbm(u * 3.5, v * 0.4, 5, 3, 511);

      const blockTint = hash2D(colIdx, rowIdx, 32, 83);
      const h = bevel * (0.48 + blockTint * 0.2 + chisel * 0.32);
      heights[py * size + px] = h;

      const dampness = Math.max(0, Math.min(1, (dripStreak - 0.42) * 2.2));
      const soot = Math.max(0, Math.min(1, (strata - 0.35) * 0.85));
      const moss = Math.max(0, Math.min(1, (tileableFbm(u, v, 8, 3, 941) - 0.58) * 3.0));
      const base =
        (36 + blockTint * 18 + chisel * 24) *
        (0.32 + 0.68 * bevel) *
        (1 - dampness * 0.42) *
        (1 - soot * 0.28);

      const p = (py * size + px) * 4;
      // Cold weathered damp dungeon granite (desaturated cool charcoal/slate + faint moss)
      triple.albedoImg.data[p] = Math.min(255, Math.round(base * (0.9 + blockTint * 0.05) * (1 - moss * 0.2)));
      triple.albedoImg.data[p + 1] = Math.min(255, Math.round(base * (0.94 + moss * 0.14)));
      triple.albedoImg.data[p + 2] = Math.min(255, Math.round(base * (1.0 - moss * 0.15)));
      triple.albedoImg.data[p + 3] = 255;

      const rough = (0.86 - dampness * 0.52) * (0.8 + 0.2 * chisel);
      const rByte = Math.round(Math.min(255, Math.max(0, rough * 255)));
      triple.roughImg.data[p] = rByte;
      triple.roughImg.data[p + 1] = rByte;
      triple.roughImg.data[p + 2] = rByte;
      triple.roughImg.data[p + 3] = 255;

      const aoByte = Math.round((0.24 + 0.76 * bevel) * 255);
      triple.aoImg.data[p] = aoByte;
      triple.aoImg.data[p + 1] = aoByte;
      triple.aoImg.data[p + 2] = aoByte;
      triple.aoImg.data[p + 3] = 255;
    }
  }

  return finalizePbrTriple(triple, heights, size, 4.4, maxAniso, repeatX, repeatY);
}

/**
 * Stratified volcanic basalt cavern rock with organic ridged fissures and soot weathering
 * (eliminates repetitive polygonal Voronoi outlines on large cave walls).
 */
function createBasaltRockSet(size: number, maxAniso: number, repeatX: number, repeatY: number): PbrTextureSet {
  const triple = createCanvasTriple(size);
  const heights = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const warpU = u + (tileableFbm(u, v, 4, 3, 211) - 0.5) * 0.18;
      const warpV = v + (tileableFbm(u + 0.3, v + 0.7, 4, 3, 331) - 0.5) * 0.18;

      const strata = 1.0 - Math.abs(tileableFbm(warpU * 0.85, warpV * 2.2, 5, 4, 131) * 2.0 - 1.0);
      const crags = 1.0 - Math.abs(tileableFbm(warpU * 1.9, warpV * 1.4, 7, 3, 419) * 2.0 - 1.0);
      const detail = tileableFbm(u, v, 22, 3, 709);
      const h = strata * 0.48 + crags * 0.34 + detail * 0.18;
      heights[py * size + px] = h;

      const shade = 16 + h * 46;
      const p = (py * size + px) * 4;
      triple.albedoImg.data[p] = Math.round(shade * 1.02);
      triple.albedoImg.data[p + 1] = Math.round(shade * 0.96);
      triple.albedoImg.data[p + 2] = Math.round(shade * 0.95);
      triple.albedoImg.data[p + 3] = 255;

      const rByte = Math.round((0.72 + (1 - h) * 0.24) * 255);
      triple.roughImg.data[p] = rByte;
      triple.roughImg.data[p + 1] = rByte;
      triple.roughImg.data[p + 2] = rByte;
      triple.roughImg.data[p + 3] = 255;

      const aoByte = Math.round((0.22 + 0.78 * (0.35 + 0.65 * strata * crags)) * 255);
      triple.aoImg.data[p] = aoByte;
      triple.aoImg.data[p + 1] = aoByte;
      triple.aoImg.data[p + 2] = aoByte;
      triple.aoImg.data[p + 3] = 255;
    }
  }

  return finalizePbrTriple(triple, heights, size, 5.8, maxAniso, repeatX, repeatY);
}

/**
 * Weathered charred fossilized dragon bone with longitudinal striations, pore pitting, and soot fissures.
 */
function createDragonBoneSet(size: number, maxAniso: number): PbrTextureSet {
  const triple = createCanvasTriple(size);
  const heights = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const grain = tileableFbm(u * 4.5, v * 0.45, 9, 3, 401);
      const pit = tileableFbm(u, v, 16, 3, 881);
      const sootPatch = tileableFbm(u, v, 4, 3, 619);
      const crackNoise = Math.abs(tileableFbm(u, v, 7, 2, 919) - 0.5);
      const crack = crackNoise < 0.032 ? 0.3 : 1.0;

      const h = (grain * 0.56 + pit * 0.44) * crack;
      heights[py * size + px] = h;

      const ashTone = (122 + h * 92) * (crack < 1 ? 0.42 : 1.0) * (0.72 + sootPatch * 0.34);
      const p = (py * size + px) * 4;
      triple.albedoImg.data[p] = Math.min(255, Math.round(ashTone * 1.05));
      triple.albedoImg.data[p + 1] = Math.min(255, Math.round(ashTone * 0.96));
      triple.albedoImg.data[p + 2] = Math.min(255, Math.round(ashTone * 0.82));
      triple.albedoImg.data[p + 3] = 255;

      const rByte = Math.round((0.48 + (1 - h) * 0.38) * 255);
      triple.roughImg.data[p] = rByte;
      triple.roughImg.data[p + 1] = rByte;
      triple.roughImg.data[p + 2] = rByte;
      triple.roughImg.data[p + 3] = 255;

      const aoByte = Math.round((0.32 + 0.68 * h) * 255);
      triple.aoImg.data[p] = aoByte;
      triple.aoImg.data[p + 1] = aoByte;
      triple.aoImg.data[p + 2] = aoByte;
      triple.aoImg.data[p + 3] = 255;
    }
  }

  return finalizePbrTriple(triple, heights, size, 4.4, maxAniso, 2, 2);
}

function createGoldHoardSet(size: number, maxAniso: number): PbrTextureSet {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aCtx = aoCanvas.getContext('2d')!;

  ctx.fillStyle = '#855f12';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#555555';
  rCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#888888';
  aCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(4242);
  const coinCount = 2600;

  for (let i = 0; i < coinCount; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const radius = 4 + rand() * 6.5;
    const tilt = 0.65 + rand() * 0.35;
    const angle = rand() * Math.PI;
    const shade = 0.72 + rand() * 0.45;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const x = cx + ox;
        const y = cy + oy;
        if (x < -radius || x > size + radius || y < -radius || y > size + radius) continue;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(1, tilt);

        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgb(${Math.round(115 * shade)}, ${Math.round(82 * shade)}, ${Math.round(18 * shade)})`;
        ctx.fill();

        const grad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 0.5, 0, 0, radius * 0.85);
        grad.addColorStop(0, `rgb(${Math.min(255, Math.round(255 * shade))}, ${Math.min(255, Math.round(220 * shade))}, ${Math.round(92 * shade)})`);
        grad.addColorStop(1, `rgb(${Math.round(185 * shade)}, ${Math.round(135 * shade)}, ${Math.round(32 * shade)})`);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        rCtx.save();
        rCtx.translate(x, y);
        rCtx.rotate(angle);
        rCtx.scale(1, tilt);
        rCtx.beginPath();
        rCtx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
        const rv = Math.round(30 + rand() * 52);
        rCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
        rCtx.fill();
        rCtx.restore();

        aCtx.save();
        aCtx.translate(x, y);
        aCtx.rotate(angle);
        aCtx.scale(1, tilt);
        aCtx.beginPath();
        aCtx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
        aCtx.fillStyle = '#e8e8e8';
        aCtx.fill();
        aCtx.restore();
      }
    }
  }

  const imgData = ctx.getImageData(0, 0, size, size).data;
  const heights = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    heights[i] = imgData[i * 4] / 255;
  }

  const map = configureColorTexture(new THREE.CanvasTexture(albedoCanvas), maxAniso, 3, 3);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  configureDataTexture(roughnessMap, maxAniso, 3, 3);
  const aoMap = new THREE.CanvasTexture(aoCanvas);
  configureDataTexture(aoMap, maxAniso, 3, 3);
  const normalMap = buildNormalMapFromHeight(heights, size, 4.8, maxAniso, 3, 3);

  return { map, normalMap, roughnessMap, aoMap };
}

function createCrucibleSealSet(size: number, maxAniso: number): PbrTextureSet {
  const triple = createCanvasTriple(size);
  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.49;
  const heights = new Float32Array(size * size);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px - cx;
      const dy = py - cy;
      const r = Math.hypot(dx, dy) / maxR;
      const theta = Math.atan2(dy, dx);
      const u = px / size;
      const v = py / size;

      const grain = tileableFbm(u, v, 14, 3, 555);
      const ringCoord = r * 7.0;
      const ringIdx = Math.floor(ringCoord);
      const ringFrac = ringCoord - ringIdx;
      const radialSeam = Math.min(ringFrac, 1 - ringFrac);

      const sectors = Math.max(8, (ringIdx + 1) * 6);
      const angCoord = ((theta + Math.PI) / (Math.PI * 2)) * sectors;
      const angFrac = angCoord - Math.floor(angCoord);
      const angSeam = Math.min(angFrac, 1 - angFrac) * 0.45;

      const seamMask = Math.max(0, Math.min(1, (Math.min(radialSeam, angSeam) - 0.025) / 0.055));
      const h = seamMask * (0.62 + grain * 0.38);
      heights[py * size + px] = h;

      const shade = (46 + grain * 28) * (0.32 + 0.68 * seamMask);
      const p = (py * size + px) * 4;
      triple.albedoImg.data[p] = Math.round(shade * 1.07);
      triple.albedoImg.data[p + 1] = Math.round(shade * 0.98);
      triple.albedoImg.data[p + 2] = Math.round(shade * 0.91);
      triple.albedoImg.data[p + 3] = 255;

      const roughByte = Math.round((0.72 + (1 - h) * 0.22) * 255);
      triple.roughImg.data[p] = roughByte;
      triple.roughImg.data[p + 1] = roughByte;
      triple.roughImg.data[p + 2] = roughByte;
      triple.roughImg.data[p + 3] = 255;

      const aoByte = Math.round((0.35 + 0.65 * seamMask) * 255);
      triple.aoImg.data[p] = aoByte;
      triple.aoImg.data[p + 1] = aoByte;
      triple.aoImg.data[p + 2] = aoByte;
      triple.aoImg.data[p + 3] = 255;
    }
  }
  triple.albedoCtx.putImageData(triple.albedoImg, 0, 0);
  triple.roughCtx.putImageData(triple.roughImg, 0, 0);
  triple.aoCtx.putImageData(triple.aoImg, 0, 0);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  eCtx.strokeStyle = '#ff7b24';
  eCtx.lineWidth = size * 0.0055;
  eCtx.shadowColor = '#ff5500';
  eCtx.shadowBlur = size * 0.012;

  for (const frac of [0.22, 0.38, 0.64, 0.82]) {
    eCtx.beginPath();
    eCtx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
    eCtx.stroke();
  }

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rx = cx + Math.cos(a) * maxR * 0.73;
    const ry = cy + Math.sin(a) * maxR * 0.73;
    eCtx.save();
    eCtx.translate(rx, ry);
    eCtx.rotate(a + Math.PI / 2);
    eCtx.lineWidth = size * 0.004;
    eCtx.beginPath();
    eCtx.arc(0, 0, size * 0.022, 0, Math.PI * 2);
    eCtx.moveTo(-size * 0.014, 0);
    eCtx.lineTo(size * 0.014, 0);
    eCtx.moveTo(0, -size * 0.028);
    eCtx.lineTo(0, size * 0.028);
    eCtx.stroke();
    eCtx.restore();
  }

  // Jagged molten fissures cracking across the dais (matching Image 3)
  const rand = mulberry32(9001);
  const crackAngles = [0.4, 2.2, 4.1, 5.4];
  for (const startAngle of crackAngles) {
    let r = maxR * (0.24 + rand() * 0.14);
    let ang = startAngle;
    eCtx.beginPath();
    eCtx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);

    triple.albedoCtx.strokeStyle = '#180c08';
    triple.albedoCtx.lineWidth = size * 0.02;
    triple.albedoCtx.beginPath();
    triple.albedoCtx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);

    while (r < maxR * 0.99) {
      r += maxR * (0.04 + rand() * 0.05);
      ang += (rand() - 0.5) * 0.24;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      eCtx.lineTo(px, py);
      triple.albedoCtx.lineTo(px, py);
    }
    triple.albedoCtx.stroke();

    eCtx.shadowBlur = size * 0.022;
    eCtx.strokeStyle = '#ff5a14';
    eCtx.lineWidth = size * 0.014;
    eCtx.stroke();

    eCtx.shadowBlur = 0;
    eCtx.strokeStyle = '#ffe082';
    eCtx.lineWidth = size * 0.005;
    eCtx.stroke();
  }

  const map = configureColorTexture(new THREE.CanvasTexture(triple.albedoCanvas), maxAniso, 1, 1);
  const roughnessMap = new THREE.CanvasTexture(triple.roughCanvas);
  configureDataTexture(roughnessMap, maxAniso, 1, 1);
  const aoMap = new THREE.CanvasTexture(triple.aoCanvas);
  configureDataTexture(aoMap, maxAniso, 1, 1);
  const emissiveMap = configureColorTexture(new THREE.CanvasTexture(emissiveCanvas), maxAniso, 1, 1);
  const normalMap = buildNormalMapFromHeight(heights, size, 4.2, maxAniso, 1, 1);

  return { map, normalMap, roughnessMap, aoMap, emissiveMap };
}

function createRuneGlyphTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#ff8a24';
  ctx.lineWidth = size * 0.045;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#ff5500';
  ctx.shadowBlur = size * 0.08;

  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.12);
  ctx.lineTo(size * 0.25, size * 0.42);
  ctx.lineTo(size * 0.68, size * 0.58);
  ctx.lineTo(size * 0.42, size * 0.88);
  ctx.moveTo(size * 0.5, size * 0.12);
  ctx.lineTo(size * 0.74, size * 0.34);
  ctx.moveTo(size * 0.32, size * 0.66);
  ctx.lineTo(size * 0.52, size * 0.78);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createSoftGlowTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 240, 200, 1)');
  grad.addColorStop(0.25, 'rgba(255, 160, 60, 0.7)');
  grad.addColorStop(0.6, 'rgba(220, 70, 15, 0.2)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

export async function createLairTextureLibraryAsync(
  renderer: THREE.WebGLRenderer,
  onProgress?: (percent: number, stage: string) => void,
  isCancelled?: () => boolean,
): Promise<LairTextureLibrary> {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const report = (pct: number, stage: string) => {
    if (!isCancelled?.()) {
      onProgress?.(pct, stage);
    }
  };

  report(8, 'Fracturing damp cavern flagstones');
  await yieldToBrowser();
  const flagstoneWet = createFlagstoneSet(384, true, maxAniso, 3, 6);

  report(24, 'Sculpting crucible stone slabs');
  await yieldToBrowser();
  const flagstoneDry = createFlagstoneSet(384, false, maxAniso, 4, 4);

  report(40, 'Chiseling irregular ashlar masonry');
  await yieldToBrowser();
  const ashlarWall = createAshlarWallSet(384, maxAniso, 3, 2);

  report(55, 'Stratifying volcanic basalt cliffs');
  await yieldToBrowser();
  const basaltRock = createBasaltRockSet(384, maxAniso, 4, 4);

  report(68, 'Fossilizing weathered wyrm bone');
  await yieldToBrowser();
  const dragonBone = createDragonBoneSet(256, maxAniso);

  report(80, 'Stamping golden hoard coinage');
  await yieldToBrowser();
  const goldHoard = createGoldHoardSet(512, maxAniso);

  report(92, 'Engraving arcane crucible seal');
  await yieldToBrowser();
  const crucibleSeal = createCrucibleSealSet(512, maxAniso);
  const runeGlyphs = createRuneGlyphTexture(256, maxAniso);
  const softGlow = createSoftGlowTexture(128);

  const disposeSet = (set: PbrTextureSet) => {
    set.map.dispose();
    set.normalMap.dispose();
    set.roughnessMap.dispose();
    set.aoMap.dispose();
    set.emissiveMap?.dispose();
  };

  const library: LairTextureLibrary = {
    flagstoneWet,
    flagstoneDry,
    ashlarWall,
    basaltRock,
    dragonBone,
    goldHoard,
    crucibleSeal,
    runeGlyphs,
    softGlow,
    dispose: () => {
      disposeSet(flagstoneWet);
      disposeSet(flagstoneDry);
      disposeSet(ashlarWall);
      disposeSet(basaltRock);
      disposeSet(dragonBone);
      disposeSet(goldHoard);
      disposeSet(crucibleSeal);
      runeGlyphs.dispose();
      softGlow.dispose();
    },
  };

  if (isCancelled?.()) {
    library.dispose();
  }
  return library;
}
