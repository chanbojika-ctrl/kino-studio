import { FilmGrainConfig } from '../types/cinema';

interface GrainTileBank {
  mono16: HTMLCanvasElement[];
  color16: HTMLCanvasElement[];
  mono35: HTMLCanvasElement[];
  color35: HTMLCanvasElement[];
}

const TILE_SIZE = 256;
const FRAME_COUNT = 8;

let cachedBank: GrainTileBank | null = null;

/** Fast deterministic PRNG (Mulberry32) so export renders reproduce identically */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Approximate Gaussian distribution centered at 0 with variance ~1 */
function gaussianApprox(rng: () => number): number {
  return (rng() + rng() + rng() - 1.5) * 2.0;
}

/**
 * Generates an organic photographic silver-halide noise tile.
 * - 16mm uses a slightly lower base resolution upscaled cleanly with soft clumps for authentic emulsion clusters.
 * - 35mm uses tighter full-resolution crystal distribution for fine theatrical texture.
 */
function buildTile(
  seed: number,
  stock: '16mm' | '35mm',
  colorNoise: boolean
): HTMLCanvasElement {
  const rng = createRng(seed);
  const srcRes = stock === '16mm' ? 160 : TILE_SIZE;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcRes;
  srcCanvas.height = srcRes;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) return srcCanvas;

  const imgData = sctx.createImageData(srcRes, srcRes);
  const d = imgData.data;

  // Emulsion contrast: 16mm clumps stronger than 35mm
  const strength = stock === '16mm' ? 42 : 30;
  const chromaSpread = colorNoise ? (stock === '16mm' ? 12 : 8) : 0;

  for (let i = 0; i < d.length; i += 4) {
    const base = 128 + gaussianApprox(rng) * strength;
    if (colorNoise) {
      d[i] = Math.max(0, Math.min(255, base + gaussianApprox(rng) * chromaSpread));
      d[i + 1] = Math.max(0, Math.min(255, base + gaussianApprox(rng) * (chromaSpread * 0.75)));
      d[i + 2] = Math.max(0, Math.min(255, base + gaussianApprox(rng) * (chromaSpread * 1.15)));
    } else {
      const lum = Math.max(0, Math.min(255, base));
      d[i] = lum;
      d[i + 1] = lum;
      d[i + 2] = lum;
    }
    d[i + 3] = 255;
  }

  sctx.putImageData(imgData, 0, 0);

  if (stock === '35mm') {
    return srcCanvas;
  }

  // Softly upscale 16mm tile to TILE_SIZE so clumps have genuine rounded photographic edges
  const out = document.createElement('canvas');
  out.width = TILE_SIZE;
  out.height = TILE_SIZE;
  const octx = out.getContext('2d');
  if (!octx) return srcCanvas;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(srcCanvas, 0, 0, TILE_SIZE, TILE_SIZE);

  // Subtle fine crystal layer blended over clumps for true multi-layer emulsion feel
  const fine = buildFineOverlay(seed + 777, srcRes === 160 ? 18 : 10, colorNoise);
  octx.globalAlpha = 0.28;
  octx.globalCompositeOperation = 'overlay';
  octx.drawImage(fine, 0, 0, TILE_SIZE, TILE_SIZE);
  return out;
}

function buildFineOverlay(seed: number, strength: number, colorNoise: boolean): HTMLCanvasElement {
  const rng = createRng(seed);
  const c = document.createElement('canvas');
  c.width = TILE_SIZE;
  c.height = TILE_SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(TILE_SIZE, TILE_SIZE);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 128 + gaussianApprox(rng) * strength;
    if (colorNoise) {
      d[i] = Math.max(0, Math.min(255, lum + (rng() - 0.5) * 14));
      d[i + 1] = Math.max(0, Math.min(255, lum + (rng() - 0.5) * 10));
      d[i + 2] = Math.max(0, Math.min(255, lum + (rng() - 0.5) * 16));
    } else {
      const v = Math.max(0, Math.min(255, lum));
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function getGrainBank(): GrainTileBank {
  if (cachedBank) return cachedBank;

  const mono16: HTMLCanvasElement[] = [];
  const color16: HTMLCanvasElement[] = [];
  const mono35: HTMLCanvasElement[] = [];
  const color35: HTMLCanvasElement[] = [];

  for (let i = 0; i < FRAME_COUNT; i++) {
    mono16.push(buildTile(1601 + i * 97, '16mm', false));
    color16.push(buildTile(2609 + i * 131, '16mm', true));
    mono35.push(buildTile(3511 + i * 109, '35mm', false));
    color35.push(buildTile(4519 + i * 149, '35mm', true));
  }

  cachedBank = { mono16, color16, mono35, color35 };
  return cachedBank;
}

export const DEFAULT_FILM_GRAIN: FilmGrainConfig = {
  stock: 'off',
  intensity: 35,
  size: 1.0,
  animate: true,
  colorNoise: false,
  dustAndHair: false,
};

/**
 * Draws an authentic 16mm or 35mm cinema film grain overlay onto the active picture frame.
 * Safe for both 60fps monitor preview and deterministic 1080p MediaRecorder export.
 */
export function drawFilmGrainOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  fps: number,
  config: FilmGrainConfig | undefined,
  barHeight: number = 0
): void {
  if (!config || config.stock === 'off') return;
  const intensity = Math.max(0, Math.min(100, config.intensity ?? 0));
  if (intensity <= 0) return;

  const bank = getGrainBank();
  const is16 = config.stock === '16mm';
  const tiles = is16
    ? config.colorNoise
      ? bank.color16
      : bank.mono16
    : config.colorNoise
    ? bank.color35
    : bank.mono35;

  const shouldAnimate = config.animate !== false;
  // 16mm has slightly livelier emulsion turnover (18-24fps feel), 35mm locked at timeline fps
  const effFps = is16 ? Math.min(24, Math.max(18, fps)) : Math.max(24, fps);
  const frameIdx = shouldAnimate ? Math.floor(Math.max(0, currentTime) * effFps) : 0;
  const tile = tiles[frameIdx % tiles.length];

  const sizeMult = Math.max(0.6, Math.min(1.8, config.size ?? 1.0));
  // Normalize physical grain scale relative to output resolution (1080p vs 720p monitor)
  const resScale = Math.max(0.65, Math.min(1.85, Math.max(width, height) / 1080));
  const stockScale = is16 ? 1.32 : 0.88;
  const tileScale = stockScale * sizeMult * resScale;

  const jitterX = shouldAnimate ? (frameIdx * 73) % TILE_SIZE : 0;
  const jitterY = shouldAnimate ? (frameIdx * 139) % TILE_SIZE : 0;

  // Authentic perceptual opacity curve: 16mm slightly punchier than 35mm
  const alphaMax = is16 ? 0.58 : 0.44;
  const alpha = (intensity / 100) * alphaMax;

  const innerTop = Math.max(0, barHeight);
  const innerH = Math.max(1, height - innerTop * 2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, innerTop, width, innerH);
  ctx.clip();

  // Optional subtle gate exposure breath for living celluloid feel
  if (shouldAnimate && config.dustAndHair) {
    const flicker = Math.sin(frameIdx * 2.13) * Math.cos(frameIdx * 0.77);
    if (flicker > 0.25) {
      ctx.fillStyle = `rgba(255, 245, 228, ${Math.min(0.032, flicker * (intensity / 100) * 0.025)})`;
      ctx.fillRect(0, innerTop, width, innerH);
    } else if (flicker < -0.3) {
      ctx.fillStyle = `rgba(10, 8, 6, ${Math.min(0.035, Math.abs(flicker) * (intensity / 100) * 0.028)})`;
      ctx.fillRect(0, innerTop, width, innerH);
    }
  }

  // Primary silver-halide overlay pass
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    if (typeof DOMMatrix !== 'undefined' && pattern.setTransform) {
      const m = new DOMMatrix();
      m.translateSelf(jitterX, jitterY);
      m.scaleSelf(tileScale, tileScale);
      pattern.setTransform(m);
    }
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, innerTop, width, innerH);

    // Secondary subtle soft-light shadow bite on higher intensity 16mm for dense blacks
    if (is16 && intensity > 35) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = ((intensity - 35) / 65) * 0.16;
      ctx.fillRect(0, innerTop, width, innerH);
    }
  }

  // Optional authentic cinema dust specks & hairline micro-scratches
  if (config.dustAndHair) {
    ctx.globalCompositeOperation = 'source-over';
    const speckRng = createRng(frameIdx * 997 + (is16 ? 16 : 35));
    const speckCount = is16
      ? Math.floor(2 + (intensity / 100) * 6)
      : Math.floor(1 + (intensity / 100) * 3);

    for (let s = 0; s < speckCount; s++) {
      if (speckRng() > 0.62) continue;
      const sx = speckRng() * width;
      const sy = innerTop + speckRng() * innerH;
      const isLightSpeck = speckRng() > 0.58;
      const r = (is16 ? 1.0 : 0.75) * resScale * (0.6 + speckRng() * 1.15);
      ctx.globalAlpha = Math.min(0.45, (0.14 + speckRng() * 0.25) * (intensity / 100 + 0.25));
      ctx.fillStyle = isLightSpeck ? '#EAE3D2' : '#0E0D0C';
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * (0.7 + speckRng() * 0.8), speckRng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rare vertical celluloid hairline scratch
    if (speckRng() > (is16 ? 0.72 : 0.88)) {
      const lx = speckRng() * width;
      const ly = innerTop + speckRng() * innerH * 0.4;
      const lh = innerH * (0.18 + speckRng() * 0.52);
      ctx.globalAlpha = Math.min(0.18, (intensity / 100) * 0.16);
      ctx.strokeStyle = speckRng() > 0.5 ? '#EAE3D2' : '#141210';
      ctx.lineWidth = Math.max(0.7, 0.9 * resScale);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + (speckRng() - 0.5) * 3, ly + lh);
      ctx.stroke();
    }
  }

  ctx.restore();
}
