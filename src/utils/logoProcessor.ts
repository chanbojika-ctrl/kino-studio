import { AspectRatioMode } from '../types/cinema';

export type LogoBgRemovalMode = 'flood_auto' | 'dark_key' | 'light_key' | 'none';
export type LogoCornerPosition = 'top_right' | 'top_left' | 'bottom_right' | 'bottom_left';

export interface LogoProcessOptions {
  bgMode: LogoBgRemovalMode;
  threshold: number; // 10 to 110
  enable3D: boolean;
  depth3D: number; // 0 to 12 px extrusion
  autoCrop: boolean;
}

export function getMonitorCanvasDimensions(ratio: AspectRatioMode): { w: number; h: number } {
  switch (ratio) {
    case '9:16':
      return { w: 540, h: 960 };
    case '4:5':
      return { w: 640, h: 800 };
    case '1:1':
      return { w: 720, h: 720 };
    case '4:3':
      return { w: 960, h: 720 };
    case '21:9':
      return { w: 1280, h: 548 };
    case '2.39:1':
    case '16:9':
    default:
      return { w: 1280, h: 720 };
  }
}

export function getExportResolutionDimensions(
  ratio: AspectRatioMode,
  tier: '720p' | '1080p'
): { w: number; h: number } {
  const hd = tier === '1080p';
  switch (ratio) {
    case '9:16':
      return hd ? { w: 1080, h: 1920 } : { w: 720, h: 1280 };
    case '4:5':
      return hd ? { w: 1080, h: 1350 } : { w: 720, h: 900 };
    case '1:1':
      return hd ? { w: 1080, h: 1080 } : { w: 720, h: 720 };
    case '4:3':
      return hd ? { w: 1440, h: 1080 } : { w: 960, h: 720 };
    case '21:9':
      return hd ? { w: 1920, h: 822 } : { w: 1280, h: 548 };
    case '2.39:1':
    case '16:9':
    default:
      return hd ? { w: 1920, h: 1080 } : { w: 1280, h: 720 };
  }
}

export function processLogoToCanvas(
  sourceImg: HTMLImageElement,
  options: LogoProcessOptions
): HTMLCanvasElement {
  const srcW = Math.max(1, sourceImg.naturalWidth || sourceImg.width);
  const srcH = Math.max(1, sourceImg.naturalHeight || sourceImg.height);

  // Limit processing canvas to max 960px wide for instant smooth interaction
  const scale = srcW > 960 ? 960 / srcW : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return work;

  wCtx.drawImage(sourceImg, 0, 0, w, h);

  if (options.bgMode !== 'none') {
    const imgData = wCtx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const tol = Math.max(8, Math.min(120, options.threshold));

    if (options.bgMode === 'flood_auto') {
      // Sample 4 outer corners to detect solid backdrop color
      const corners = [
        0,
        (w - 1) * 4,
        (h - 1) * w * 4,
        ((h - 1) * w + (w - 1)) * 4,
      ];
      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      corners.forEach((idx) => {
        bgR += data[idx];
        bgG += data[idx + 1];
        bgB += data[idx + 2];
      });
      bgR /= 4;
      bgG /= 4;
      bgB /= 4;

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const colorDist = (pIdx: number) => {
        const i4 = pIdx * 4;
        const dr = data[i4] - bgR;
        const dg = data[i4 + 1] - bgG;
        const db = data[i4 + 2] - bgB;
        return Math.sqrt(dr * dr + dg * dg + db * db);
      };

      const pushIfMatch = (px: number, py: number) => {
        if (px < 0 || px >= w || py < 0 || py >= h) return;
        const pIdx = py * w + px;
        if (visited[pIdx]) return;
        const dist = colorDist(pIdx);
        if (dist <= tol) {
          visited[pIdx] = 1;
          queue[tail++] = pIdx;
        }
      };

      for (let x = 0; x < w; x++) {
        pushIfMatch(x, 0);
        pushIfMatch(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        pushIfMatch(0, y);
        pushIfMatch(w - 1, y);
      }

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % w;
        const cy = (curr - cx) / w;
        data[curr * 4 + 3] = 0;

        if (cx + 1 < w) pushIfMatch(cx + 1, cy);
        if (cx - 1 >= 0) pushIfMatch(cx - 1, cy);
        if (cy + 1 < h) pushIfMatch(cx, cy + 1);
        if (cy - 1 >= 0) pushIfMatch(cx, cy - 1);
      }

      // Soft anti-alias feather on pixels bordering removed background
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const pIdx = y * w + x;
          if (visited[pIdx]) continue;
          const hasClearedNeighbor =
            visited[pIdx - 1] ||
            visited[pIdx + 1] ||
            visited[pIdx - w] ||
            visited[pIdx + w];
          if (hasClearedNeighbor) {
            const d = colorDist(pIdx);
            if (d < tol * 1.65) {
              const alphaRatio = Math.min(1, Math.max(0.15, (d - tol * 0.7) / Math.max(1, tol)));
              data[pIdx * 4 + 3] = Math.round(data[pIdx * 4 + 3] * alphaRatio);
            }
          }
        }
      }
    } else if (options.bgMode === 'dark_key') {
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.max(data[i], data[i + 1], data[i + 2]);
        if (lum < tol) {
          data[i + 3] = 0;
        } else if (lum < tol * 1.6) {
          const ratio = (lum - tol) / Math.max(1, tol * 0.6);
          data[i + 3] = Math.round(data[i + 3] * ratio);
        }
      }
    } else if (options.bgMode === 'light_key') {
      const floor = 255 - tol;
      for (let i = 0; i < data.length; i += 4) {
        const minC = Math.min(data[i], data[i + 1], data[i + 2]);
        if (minC > floor) {
          data[i + 3] = 0;
        } else if (minC > floor - tol * 0.5) {
          const ratio = (floor - minC) / Math.max(1, tol * 0.5);
          data[i + 3] = Math.round(data[i + 3] * ratio);
        }
      }
    }

    wCtx.putImageData(imgData, 0, 0);
  }

  // Tightly crop transparent padding
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  if (options.autoCrop) {
    const croppedData = wCtx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (croppedData[(y * w + x) * 4 + 3] > 18) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const depth = options.enable3D ? Math.max(2, Math.min(14, options.depth3D)) : 0;
  const pad = depth + 10;

  const out = document.createElement('canvas');
  out.width = cropW + pad * 2;
  out.height = cropH + pad * 2;
  const oCtx = out.getContext('2d');
  if (!oCtx) return work;

  if (options.enable3D && depth > 0) {
    // 3D Extruded Depth Layers
    oCtx.save();
    for (let step = depth; step >= 1; step--) {
      oCtx.globalAlpha = 0.24;
      oCtx.filter = 'brightness(0.45)';
      oCtx.drawImage(
        work,
        minX,
        minY,
        cropW,
        cropH,
        pad + step * 0.75,
        pad + step * 0.9,
        cropW,
        cropH
      );
    }
    oCtx.restore();
  }

  // Main Crisp Foreground Logo with Soft 3D Studio Cast Shadow + Contrast Pop
  oCtx.save();
  if (options.enable3D) {
    oCtx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    oCtx.shadowBlur = 14;
    oCtx.shadowOffsetX = 3;
    oCtx.shadowOffsetY = 6;
    oCtx.filter = 'contrast(108%) saturate(112%)';
  }
  oCtx.drawImage(work, minX, minY, cropW, cropH, pad, pad, cropW, cropH);
  oCtx.restore();

  return out;
}
