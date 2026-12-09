import { AspectRatioMode, ColorGrade, ShotClip, SubtitleCue } from '../types/cinema';

export interface ResolvedClipWindow {
  clip: ShotClip;
  startSec: number;
  endSec: number;
  index: number;
}

export function buildClipTimeline(clips: ShotClip[]): {
  windows: ResolvedClipWindow[];
  totalDuration: number;
} {
  let cursor = 0;
  const windows: ResolvedClipWindow[] = [];
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const startSec = cursor;
    const endSec = cursor + Math.max(0.5, clip.durationSec);
    windows.push({ clip, startSec, endSec, index: i });
    cursor = endSec;
  }
  return { windows, totalDuration: cursor };
}

export function buildCanvasFilter(grade: ColorGrade): string {
  const brightness = 100 + grade.exposure * 1.4;
  const contrast = grade.contrast;
  const saturate = grade.saturation;
  const sepia = grade.temperature > 0 ? Math.min(35, grade.temperature * 0.9) : 0;
  const hue = grade.temperature < 0 ? grade.temperature * 0.6 : 0;

  return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) sepia(${sepia}%) hue-rotate(${hue}deg)`;
}

function drawMediaWithMotion(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  width: number,
  height: number,
  clip: ShotClip,
  localTime: number,
  alpha: number = 1,
  offsetX: number = 0
) {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth || 1280 : source.naturalWidth || 1280;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight || 720 : source.naturalHeight || 720;
  if (srcW === 0 || srcH === 0) return;

  const progress = Math.min(1, Math.max(0, localTime / Math.max(0.1, clip.durationSec)));
  const intensity = (clip.motionIntensity ?? 50) / 100;

  let scale = 1.04;
  let panX = 0;
  let panY = 0;

  switch (clip.cameraMove) {
    case 'dolly_in':
      scale = 1 + 0.14 * intensity * progress;
      break;
    case 'dolly_out':
      scale = 1 + 0.14 * intensity * (1 - progress);
      break;
    case 'pan_left':
      scale = 1 + 0.12 * intensity;
      panX = (0.5 - progress) * width * 0.08 * intensity;
      break;
    case 'pan_right':
      scale = 1 + 0.12 * intensity;
      panX = (progress - 0.5) * width * 0.08 * intensity;
      break;
    case 'handheld':
      scale = 1 + 0.08 * intensity;
      panX = Math.sin(localTime * 3.1) * width * 0.009 * intensity;
      panY = Math.cos(localTime * 2.4) * height * 0.009 * intensity;
      break;
    case 'static':
    default:
      scale = 1;
      break;
  }

  const targetAspect = width / height;
  const srcAspect = srcW / srcH;

  let drawW = width;
  let drawH = height;
  if (srcAspect > targetAspect) {
    drawH = height;
    drawW = height * srcAspect;
  } else {
    drawW = width;
    drawH = width / srcAspect;
  }

  drawW *= scale;
  drawH *= scale;

  const dx = (width - drawW) / 2 + panX + offsetX;
  const dy = (height - drawH) / 2 + panY;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.filter = buildCanvasFilter(clip.grade);
  if (clip.flipH) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, dx, dy, drawW, drawH);
  ctx.restore();
}

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  currentTime: number;
  windows: ResolvedClipWindow[];
  subtitles: SubtitleCue[];
  aspectRatio: AspectRatioMode;
  showGuides?: boolean;
  getMediaElement: (clip: ShotClip) => HTMLImageElement | HTMLVideoElement | null;
}

export function renderTimelineFrame(opts: RenderFrameOptions) {
  const { ctx, width, height, currentTime, windows, subtitles, aspectRatio, showGuides, getMediaElement } = opts;

  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, width, height);

  if (windows.length === 0) return;

  const activeIndex = windows.findIndex((w) => currentTime >= w.startSec && currentTime < w.endSec);
  const currentWin = activeIndex >= 0 ? windows[activeIndex] : windows[windows.length - 1];
  const prevWin = activeIndex > 0 ? windows[activeIndex - 1] : null;

  const localTime = Math.max(0, currentTime - currentWin.startSec);
  const transDur = Math.min(currentWin.clip.transitionDurationSec || 0.6, currentWin.clip.durationSec * 0.45);
  const inTransition = currentWin.clip.transitionIn !== 'cut' && localTime < transDur;
  const tNorm = inTransition ? localTime / Math.max(0.05, transDur) : 1;

  const activeMedia = getMediaElement(currentWin.clip);

  const fadeOutDur = Math.min(currentWin.clip.fadeOutSec ?? 0, currentWin.clip.durationSec * 0.45);
  const timeRemaining = Math.max(0, currentWin.endSec - currentTime);
  const fadeOutAlpha = fadeOutDur > 0 && timeRemaining < fadeOutDur ? timeRemaining / fadeOutDur : 1;

  if (inTransition && currentWin.clip.transitionIn === 'crossfade' && prevWin) {
    const prevMedia = getMediaElement(prevWin.clip);
    if (prevMedia) {
      drawMediaWithMotion(
        ctx,
        prevMedia,
        width,
        height,
        prevWin.clip,
        prevWin.clip.durationSec,
        (1 - tNorm) * fadeOutAlpha
      );
    }
    if (activeMedia) {
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, tNorm * fadeOutAlpha);
    }
  } else if (inTransition && currentWin.clip.transitionIn === 'wipe_left' && prevWin) {
    const prevMedia = getMediaElement(prevWin.clip);
    if (prevMedia) {
      drawMediaWithMotion(ctx, prevMedia, width, height, prevWin.clip, prevWin.clip.durationSec, fadeOutAlpha);
    }
    if (activeMedia) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width * tNorm, height);
      ctx.clip();
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, fadeOutAlpha);
      ctx.restore();
    }
  } else if (inTransition && currentWin.clip.transitionIn === 'dip_black') {
    if (activeMedia) {
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, tNorm * fadeOutAlpha);
    }
  } else {
    if (activeMedia) {
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, fadeOutAlpha);
    }
  }

  // Temperature subtle color overlay
  if (currentWin.clip.grade.temperature !== 0) {
    ctx.save();
    if (currentWin.clip.grade.temperature > 0) {
      ctx.fillStyle = `rgba(229, 169, 60, ${Math.min(0.16, currentWin.clip.grade.temperature * 0.004)})`;
    } else {
      ctx.fillStyle = `rgba(56, 132, 210, ${Math.min(0.18, Math.abs(currentWin.clip.grade.temperature) * 0.0045)})`;
    }
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Optical Film Halation / Warm Anamorphic Bloom
  const halation = currentWin.clip.grade.halation ?? 0;
  if (halation > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const hGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.05,
      width * 0.5,
      height * 0.45,
      Math.max(width, height) * 0.6
    );
    hGrad.addColorStop(0, `rgba(255, 138, 61, ${Math.min(0.24, (halation / 100) * 0.35)})`);
    hGrad.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Vignette
  const vig = currentWin.clip.grade.vignette;
  if (vig > 0) {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.82, (vig / 100) * 0.85)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle deterministic film grain pattern
  const grain = currentWin.clip.grade.grain;
  if (grain > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${(grain / 100) * 0.045})`;
    const seed = Math.floor(currentTime * 24);
    for (let i = 0; i < 65; i++) {
      const gx = ((seed * 9301 + i * 49297) % 233280) / 233280;
      const gy = ((seed * 49297 + i * 9301) % 233280) / 233280;
      ctx.fillRect(gx * width, gy * height, 2, 2);
    }
    ctx.restore();
  }

  // Letterbox for 2.39:1 Anamorphic on 16:9 canvas
  let barHeight = 0;
  if (aspectRatio === '2.39:1' && width > height) {
    const targetH = width / 2.39;
    barHeight = Math.max(0, (height - targetH) / 2);
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, width, barHeight);
    ctx.fillRect(0, height - barHeight, width, barHeight);
  }

  // Title Overlay (Track V2)
  if (currentWin.clip.titleOverlay && currentWin.clip.titlePosition !== 'none') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 16;
    const style = currentWin.clip.titleStyle ?? 'display';
    const fontFamily =
      style === 'mono'
        ? '"JetBrains Mono", "Noto Sans Khmer", monospace'
        : style === 'editorial'
        ? 'Georgia, "Noto Sans Khmer", serif'
        : '"Outfit", "Noto Sans Khmer", sans-serif';

    if (currentWin.clip.titlePosition === 'center') {
      ctx.font = `600 ${Math.round(height * 0.056)}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
      ctx.fillText(currentWin.clip.titleOverlay, width / 2, height * 0.5);
    } else if (currentWin.clip.titlePosition === 'lower_third') {
      ctx.textAlign = 'left';
      const padX = Math.round(width * 0.055);
      const posY = height - barHeight - Math.round(height * 0.14);
      ctx.fillStyle = 'rgba(229, 169, 60, 0.95)';
      ctx.fillRect(padX, posY - Math.round(height * 0.032), 3, Math.round(height * 0.04));
      ctx.font = `600 ${Math.round(height * 0.032)}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.fillText(currentWin.clip.titleOverlay, padX + 14, posY);
    }
    ctx.restore();
  }

  // Active Subtitle (Track S1)
  const activeSub = subtitles.find((s) => currentTime >= s.startTimeSec && currentTime <= s.endTimeSec);
  if (activeSub && activeSub.text.trim()) {
    ctx.save();
    const fontSize = Math.max(15, Math.round(height * 0.033));
    ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif`;
    ctx.textAlign = 'center';
    const textWidth = ctx.measureText(activeSub.text).width;
    const subY = height - barHeight - Math.round(height * 0.065);
    const boxPadX = 18;
    const boxH = fontSize * 1.65;
    ctx.fillStyle = 'rgba(8, 10, 14, 0.76)';
    ctx.fillRect(width / 2 - textWidth / 2 - boxPadX, subY - fontSize * 1.12, textWidth + boxPadX * 2, boxH);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(activeSub.text, width / 2, subY);
    ctx.restore();
  }

  // Director's Safe Guides (Rule of Thirds + Center Crosshair)
  if (showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.28)';
    ctx.lineWidth = 1;
    const innerTop = barHeight;
    const innerBottom = height - barHeight;
    const innerH = innerBottom - innerTop;

    [1 / 3, 2 / 3].forEach((r) => {
      ctx.beginPath();
      ctx.moveTo(width * r, innerTop);
      ctx.lineTo(width * r, innerBottom);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, innerTop + innerH * r);
      ctx.lineTo(width, innerTop + innerH * r);
      ctx.stroke();
    });

    // Center crosshair
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(width / 2 - 10, height / 2);
    ctx.lineTo(width / 2 + 10, height / 2);
    ctx.moveTo(width / 2, height / 2 - 10);
    ctx.lineTo(width / 2, height / 2 + 10);
    ctx.stroke();
    ctx.restore();
  }
}
