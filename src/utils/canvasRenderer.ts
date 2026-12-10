import { AspectRatioMode, CaptionStyle, CaptionStyleConfig, ColorGrade, ShotClip, SubtitleCue } from '../types/cinema';
import { evaluateClipTransform } from './keyframes';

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
  const blur = grade.blur && grade.blur > 0 ? ` blur(${grade.blur.toFixed(1)}px)` : '';

  return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) sepia(${sepia}%) hue-rotate(${hue}deg)${blur}`;
}

function drawMediaWithMotion(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  width: number,
  height: number,
  clip: ShotClip,
  localTime: number,
  alpha: number = 1,
  offsetX: number = 0,
  bypassGrade: boolean = false
) {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth || 1280 : source.naturalWidth || 1280;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight || 720 : source.naturalHeight || 720;
  if (srcW === 0 || srcH === 0) return;

  const progress = Math.min(1, Math.max(0, localTime / Math.max(0.1, clip.durationSec)));
  const intensity = (clip.motionIntensity ?? 50) / 100;

  let motionScale = 1;
  let motionPanX = 0;
  let motionPanY = 0;

  switch (clip.cameraMove) {
    case 'dolly_in':
      motionScale = 1 + 0.14 * intensity * progress;
      break;
    case 'dolly_out':
      motionScale = 1 + 0.14 * intensity * (1 - progress);
      break;
    case 'pan_left':
      motionScale = 1 + 0.12 * intensity;
      motionPanX = (0.5 - progress) * width * 0.08 * intensity;
      break;
    case 'pan_right':
      motionScale = 1 + 0.12 * intensity;
      motionPanX = (progress - 0.5) * width * 0.08 * intensity;
      break;
    case 'handheld':
      motionScale = 1 + 0.08 * intensity;
      motionPanX = Math.sin(localTime * 3.1) * width * 0.009 * intensity;
      motionPanY = Math.cos(localTime * 2.4) * height * 0.009 * intensity;
      break;
    case 'static':
    default:
      motionScale = 1;
      break;
  }

  const { opacity: kfOpacity, scale: kfScale } = evaluateClipTransform(clip, localTime);
  const effectiveAlpha = Math.max(0, Math.min(1, alpha * kfOpacity));

  const targetAspect = width / height;
  const srcAspect = srcW / srcH;
  const fitMode = clip.fitMode ?? 'cover';

  // Blurred background fill plate for 'contain_blur'
  if (fitMode === 'contain_blur') {
    let bgW = width;
    let bgH = height;
    if (srcAspect > targetAspect) {
      bgH = height;
      bgW = height * srcAspect;
    } else {
      bgW = width;
      bgH = width / srcAspect;
    }
    ctx.save();
    ctx.globalAlpha = effectiveAlpha;
    ctx.filter = 'blur(24px) brightness(50%) saturate(115%)';
    ctx.translate(width / 2 + offsetX, height / 2);
    if (clip.flipH) ctx.scale(-1, 1);
    ctx.drawImage(source, -bgW * 0.55, -bgH * 0.55, bgW * 1.1, bgH * 1.1);
    ctx.restore();
  }

  let baseW = width;
  let baseH = height;
  if (fitMode === 'cover') {
    if (srcAspect > targetAspect) {
      baseH = height;
      baseW = height * srcAspect;
    } else {
      baseW = width;
      baseH = width / srcAspect;
    }
  } else {
    // contain_blur or contain_black
    if (srcAspect > targetAspect) {
      baseW = width;
      baseH = width / srcAspect;
    } else {
      baseH = height;
      baseW = height * srcAspect;
    }
  }

  const userZoom = kfScale;
  const totalScale = motionScale * userZoom;
  const drawW = baseW * totalScale;
  const drawH = baseH * totalScale;

  const userShiftX = ((clip.panX ?? 0) / 100) * width;
  const userShiftY = ((clip.panY ?? 0) / 100) * height;
  const rotRad = ((clip.rotationDeg ?? 0) * Math.PI) / 180;

  ctx.save();
  ctx.globalAlpha = effectiveAlpha;
  ctx.filter = bypassGrade ? 'none' : buildCanvasFilter(clip.grade);
  ctx.translate(width / 2 + userShiftX + offsetX, height / 2 + userShiftY);
  if (rotRad !== 0) {
    ctx.rotate(rotRad);
  }
  if (clip.flipH) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, -drawW / 2 + motionPanX, -drawH / 2 + motionPanY, drawW, drawH);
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
  captionStyle?: CaptionStyle;
  captionConfig?: CaptionStyleConfig;
  showGuides?: boolean;
  compareSplit?: boolean;
  compareSplitPos?: number;
  hideTitles?: boolean;
  hideSubs?: boolean;
  brandLogoCanvas?: HTMLCanvasElement | null;
  brandLogoOptions?: {
    position: 'top_right' | 'top_left' | 'bottom_right' | 'bottom_left';
    sizePct: number;
    opacity: number;
  };
  getMediaElement: (clip: ShotClip) => HTMLImageElement | HTMLVideoElement | null;
}

const kmWordSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('km', { granularity: 'word' })
    : null;

interface WordSegment {
  text: string;
  isWord: boolean;
}

function segmentTextWords(text: string): WordSegment[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (kmWordSegmenter) {
    const segs: WordSegment[] = [];
    for (const s of kmWordSegmenter.segment(trimmed)) {
      segs.push({ text: s.segment, isWord: Boolean(s.isWordLike) });
    }
    return segs;
  }
  return trimmed.split(/(\s+)/).map((part) => ({
    text: part,
    isWord: /\S/.test(part),
  }));
}

function wrapCaptionLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): WordSegment[][] {
  const segs = segmentTextWords(text);
  if (segs.length === 0) return [];

  const lines: WordSegment[][] = [];
  let currentLine: WordSegment[] = [];
  let currentText = '';

  for (const seg of segs) {
    if (currentLine.length === 0 && !seg.isWord && /^\s+$/.test(seg.text)) {
      continue;
    }
    const candidate = currentText + seg.text;
    if (ctx.measureText(candidate).width > maxWidth && currentLine.length > 0 && seg.isWord) {
      while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
        currentLine.pop();
      }
      lines.push(currentLine);
      currentLine = [seg];
      currentText = seg.text;
    } else {
      currentLine.push(seg);
      currentText = candidate;
    }
  }

  if (currentLine.length > 0) {
    while (currentLine.length > 0 && /^\s+$/.test(currentLine[currentLine.length - 1].text)) {
      currentLine.pop();
    }
    if (currentLine.length > 0) lines.push(currentLine);
  }

  return lines.slice(0, 3);
}

export function renderTimelineFrame(opts: RenderFrameOptions) {
  const {
    ctx,
    width,
    height,
    currentTime,
    windows,
    subtitles,
    aspectRatio,
    captionStyle = 'cinema_box',
    captionConfig,
    showGuides,
    compareSplit,
    compareSplitPos = 0.5,
    hideTitles,
    hideSubs,
    brandLogoCanvas,
    brandLogoOptions,
    getMediaElement,
  } = opts;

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

  const fadeInDur = Math.min(currentWin.clip.fadeInSec ?? 0, currentWin.clip.durationSec * 0.45);
  const fadeInAlpha = fadeInDur > 0 && localTime < fadeInDur ? localTime / fadeInDur : 1;

  const fadeOutDur = Math.min(currentWin.clip.fadeOutSec ?? 0, currentWin.clip.durationSec * 0.45);
  const timeRemaining = Math.max(0, currentWin.endSec - currentTime);
  const fadeOutAlpha = fadeOutDur > 0 && timeRemaining < fadeOutDur ? timeRemaining / fadeOutDur : 1;
  const envelopeAlpha = fadeInAlpha * fadeOutAlpha;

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
        (1 - tNorm) * envelopeAlpha
      );
    }
    if (activeMedia) {
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, tNorm * envelopeAlpha);
    }
  } else if (inTransition && currentWin.clip.transitionIn === 'wipe_left' && prevWin) {
    const prevMedia = getMediaElement(prevWin.clip);
    if (prevMedia) {
      drawMediaWithMotion(ctx, prevMedia, width, height, prevWin.clip, prevWin.clip.durationSec, envelopeAlpha);
    }
    if (activeMedia) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width * tNorm, height);
      ctx.clip();
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, envelopeAlpha);
      ctx.restore();
    }
  } else if (inTransition && currentWin.clip.transitionIn === 'slide_left' && prevWin) {
    const ease = 1 - Math.pow(1 - tNorm, 3);
    const prevMedia = getMediaElement(prevWin.clip);
    if (prevMedia) {
      drawMediaWithMotion(
        ctx,
        prevMedia,
        width,
        height,
        prevWin.clip,
        prevWin.clip.durationSec,
        envelopeAlpha,
        -width * ease
      );
    }
    if (activeMedia) {
      drawMediaWithMotion(
        ctx,
        activeMedia,
        width,
        height,
        currentWin.clip,
        localTime,
        envelopeAlpha,
        width * (1 - ease)
      );
    }
  } else if (inTransition && currentWin.clip.transitionIn === 'dip_black') {
    if (prevWin && tNorm < 0.5) {
      const prevMedia = getMediaElement(prevWin.clip);
      if (prevMedia) {
        const dipOut = Math.max(0, 1 - tNorm * 2);
        drawMediaWithMotion(ctx, prevMedia, width, height, prevWin.clip, prevWin.clip.durationSec, dipOut * envelopeAlpha);
      }
    } else if (activeMedia) {
      const dipIn = prevWin ? Math.max(0, (tNorm - 0.5) * 2) : tNorm;
      drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, dipIn * envelopeAlpha);
    }
  } else if (activeMedia) {
    drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, envelopeAlpha);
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

  // Batched deterministic film grain pattern (single path fill for fast rendering)
  const grain = currentWin.clip.grade.grain;
  if (grain > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${(grain / 100) * 0.045})`;
    const seed = Math.floor(currentTime * 24);
    ctx.beginPath();
    for (let i = 0; i < 65; i++) {
      const gx = ((seed * 9301 + i * 49297) % 233280) / 233280;
      const gy = ((seed * 49297 + i * 9301) % 233280) / 233280;
      ctx.rect(gx * width, gy * height, 2, 2);
    }
    ctx.fill();
    ctx.restore();
  }

  // Interactive A/B Raw vs Graded Split Screen Compare (Left = Un-graded Raw, Right = Graded)
  if (compareSplit && activeMedia) {
    const clampedPos = Math.max(0.1, Math.min(0.9, compareSplitPos));
    const splitX = Math.round(width * clampedPos);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, height);
    ctx.clip();
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, splitX, height);
    drawMediaWithMotion(ctx, activeMedia, width, height, currentWin.clip, localTime, envelopeAlpha, 0, true);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, height);
    ctx.stroke();

    // Drag knob
    ctx.fillStyle = '#E5A93C';
    ctx.beginPath();
    ctx.arc(splitX, height / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0B0C0E';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('‹›', splitX, height / 2 + 3.5);

    ctx.textAlign = 'left';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(8, 10, 14, 0.78)';
    ctx.fillRect(splitX - 58, 16, 48, 20);
    ctx.fillRect(splitX + 10, 16, 62, 20);
    ctx.fillStyle = '#E4E4E7';
    ctx.fillText('RAW', splitX - 45, 30);
    ctx.fillStyle = '#FCD34D';
    ctx.fillText('GRADED', splitX + 18, 30);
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
  if (!hideTitles && currentWin.clip.titleOverlay && currentWin.clip.titlePosition !== 'none') {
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
    const titleFill = currentWin.clip.titleColor || 'rgba(248, 250, 252, 0.95)';

    if (currentWin.clip.titlePosition === 'center') {
      ctx.font = `600 ${Math.round(height * 0.056)}px ${fontFamily}`;
      ctx.fillStyle = titleFill;
      ctx.fillText(currentWin.clip.titleOverlay, width / 2, height * 0.5);
    } else if (currentWin.clip.titlePosition === 'lower_third') {
      ctx.textAlign = 'left';
      const padX = Math.round(width * 0.055);
      const posY = height - barHeight - Math.round(height * 0.14);
      ctx.fillStyle = 'rgba(229, 169, 60, 0.95)';
      ctx.fillRect(padX, posY - Math.round(height * 0.032), 3, Math.round(height * 0.04));
      ctx.font = `600 ${Math.round(height * 0.032)}px ${fontFamily}`;
      ctx.fillStyle = titleFill;
      ctx.fillText(currentWin.clip.titleOverlay, padX + 14, posY);
    }
    ctx.restore();
  }

  // Active Subtitle (Track S1) with Khmer Word-Aware Wrapping & 10 Animated Caption Effects
  const activeSub = !hideSubs
    ? subtitles.find((s) => currentTime >= s.startTimeSec && currentTime <= s.endTimeSec)
    : undefined;
  if (activeSub && activeSub.text.trim()) {
    ctx.save();
    const sizeScale = Math.max(0.7, Math.min(1.5, captionConfig?.sizeScale ?? 1));
    const yOffsetPct = Math.max(3, Math.min(50, captionConfig?.yOffsetPct ?? 6));
    const accentColor = captionConfig?.accentColor || '#FCD34D';

    const innerH = Math.max(120, height - barHeight * 2);
    const isLargeBold =
      captionStyle === 'kinetic_word' ||
      captionStyle === 'tiktok_pop' ||
      captionStyle === 'pill_highlight' ||
      captionStyle === 'neon_glow' ||
      captionStyle === 'karaoke_fill';
    const isSerif = captionStyle === 'khmer_gold_serif';
    const baseRatio = isLargeBold ? 0.04 : isSerif ? 0.036 : 0.033;
    const fontSize = Math.max(14, Math.round(height * baseRatio * sizeScale));
    const fontWeight = isLargeBold ? 700 : isSerif ? 600 : 500;
    const fontFamily = isSerif
      ? 'Georgia, "Noto Sans Khmer", serif'
      : '"Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;

    const maxLineW = width * 0.84;
    const lines = wrapCaptionLines(ctx, activeSub.text, maxLineW);
    const lineHeight = fontSize * 1.44;
    const baseSubY =
      height -
      barHeight -
      Math.round(innerH * (yOffsetPct / 100)) -
      (lines.length - 1) * lineHeight;

    const subDur = Math.max(0.2, activeSub.endTimeSec - activeSub.startTimeSec);
    const progress = Math.min(0.9999, Math.max(0, (currentTime - activeSub.startTimeSec) / subDur));
    const totalWords = lines.reduce((acc, ln) => acc + ln.filter((s) => s.isWord).length, 0);
    const exactWordPos = progress * Math.max(1, totalWords);
    const activeWordIdx = Math.floor(exactWordPos);
    const wordSubFrac = exactWordPos - activeWordIdx;

    if (captionStyle === 'kinetic_word') {
      let runningWordIdx = 0;
      lines.forEach((lineSegs, lIdx) => {
        const lineText = lineSegs.map((s) => s.text).join('');
        const totalLineW = ctx.measureText(lineText).width;
        const segWidths = lineSegs.map((s) => ctx.measureText(s.text).width);
        const y = baseSubY + lIdx * lineHeight;
        ctx.fillStyle = 'rgba(8, 10, 14, 0.74)';
        ctx.beginPath();
        ctx.roundRect(width / 2 - totalLineW / 2 - 14, y - fontSize * 1.05, totalLineW + 28, fontSize * 1.44, 6);
        ctx.fill();

        let cursorX = width / 2 - totalLineW / 2;
        ctx.textAlign = 'left';
        lineSegs.forEach((seg, sIdx) => {
          if (seg.isWord) {
            const isActive = runningWordIdx === activeWordIdx;
            const isSpoken = runningWordIdx < activeWordIdx;
            ctx.fillStyle = isActive ? accentColor : isSpoken ? '#FFFFFF' : 'rgba(228, 228, 231, 0.58)';
            runningWordIdx++;
          } else {
            ctx.fillStyle = '#E4E4E7';
          }
          ctx.fillText(seg.text, cursorX, y);
          cursorX += segWidths[sIdx];
        });
      });
    } else if (captionStyle === 'tiktok_pop') {
      let runningWordIdx = 0;
      ctx.lineJoin = 'round';
      lines.forEach((lineSegs, lIdx) => {
        const lineText = lineSegs.map((s) => s.text).join('');
        const totalLineW = ctx.measureText(lineText).width;
        const segWidths = lineSegs.map((s) => ctx.measureText(s.text).width);
        const y = baseSubY + lIdx * lineHeight;

        let cursorX = width / 2 - totalLineW / 2;
        ctx.textAlign = 'left';
        lineSegs.forEach((seg, sIdx) => {
          const wWidth = segWidths[sIdx];
          if (seg.isWord) {
            const isActive = runningWordIdx === activeWordIdx;
            const isSpoken = runningWordIdx < activeWordIdx;
            const popScale = isActive ? 1 + 0.18 * Math.sin(Math.min(1, wordSubFrac * 1.4) * Math.PI) : 1;
            ctx.save();
            const cx = cursorX + wWidth / 2;
            const cy = y - fontSize * 0.32;
            ctx.translate(cx, cy);
            ctx.scale(popScale, popScale);
            ctx.translate(-cx, -cy);
            ctx.strokeStyle = 'rgba(4, 5, 8, 0.96)';
            ctx.lineWidth = Math.max(4.5, Math.round(fontSize * 0.24));
            ctx.shadowColor = isActive ? accentColor : 'rgba(0,0,0,0.85)';
            ctx.shadowBlur = isActive ? 14 : 8;
            ctx.strokeText(seg.text, cursorX, y);
            ctx.fillStyle = isActive ? accentColor : isSpoken ? '#FFFFFF' : 'rgba(244, 244, 245, 0.72)';
            ctx.fillText(seg.text, cursorX, y);
            ctx.restore();
            runningWordIdx++;
          } else {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(seg.text, cursorX, y);
          }
          cursorX += wWidth;
        });
      });
    } else if (captionStyle === 'pill_highlight') {
      let runningWordIdx = 0;
      lines.forEach((lineSegs, lIdx) => {
        const lineText = lineSegs.map((s) => s.text).join('');
        const totalLineW = ctx.measureText(lineText).width;
        const segWidths = lineSegs.map((s) => ctx.measureText(s.text).width);
        const y = baseSubY + lIdx * lineHeight;

        let cursorX = width / 2 - totalLineW / 2;
        ctx.textAlign = 'left';
        lineSegs.forEach((seg, sIdx) => {
          const wWidth = segWidths[sIdx];
          if (seg.isWord) {
            const isActive = runningWordIdx === activeWordIdx;
            if (isActive) {
              ctx.save();
              ctx.fillStyle = accentColor;
              ctx.shadowColor = 'rgba(0,0,0,0.45)';
              ctx.shadowBlur = 10;
              ctx.beginPath();
              ctx.roundRect(cursorX - 6, y - fontSize * 0.98, wWidth + 12, fontSize * 1.32, 7);
              ctx.fill();
              ctx.restore();
            }
            ctx.save();
            ctx.lineJoin = 'round';
            if (!isActive) {
              ctx.strokeStyle = 'rgba(6, 8, 12, 0.92)';
              ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.16));
              ctx.strokeText(seg.text, cursorX, y);
            }
            const useDarkInk =
              isActive && accentColor.toLowerCase() !== '#c084fc' && accentColor.toLowerCase() !== '#fb7185';
            ctx.fillStyle = isActive ? (useDarkInk ? '#09090B' : '#FFFFFF') : '#F8FAFC';
            ctx.fillText(seg.text, cursorX, y);
            ctx.restore();
            runningWordIdx++;
          } else {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(seg.text, cursorX, y);
          }
          cursorX += wWidth;
        });
      });
    } else if (captionStyle === 'neon_glow') {
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      const pulse = 0.85 + 0.15 * Math.sin(currentTime * 6);
      lines.forEach((lineSegs, lIdx) => {
        const lineStr = lineSegs.map((s) => s.text).join('');
        const y = baseSubY + lIdx * lineHeight;
        // Outer luminous neon halo
        ctx.save();
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = Math.round(22 * pulse);
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = Math.max(2.5, Math.round(fontSize * 0.14));
        ctx.strokeText(lineStr, width / 2, y);
        ctx.restore();
        // Crisp bright core
        ctx.save();
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(lineStr, width / 2, y);
        ctx.restore();
      });
    } else if (captionStyle === 'khmer_gold_serif') {
      ctx.textAlign = 'center';
      const lineStrings = lines.map((lineSegs) => lineSegs.map((s) => s.text).join(''));
      const maxMeasured = Math.max(...lineStrings.map((l) => ctx.measureText(l).width));
      const boxPadX = 24;
      const topY = baseSubY - fontSize * 1.1;
      const boxH = lineStrings.length * lineHeight + fontSize * 0.4;
      ctx.fillStyle = 'rgba(10, 8, 6, 0.72)';
      ctx.beginPath();
      ctx.roundRect(width / 2 - maxMeasured / 2 - boxPadX, topY, maxMeasured + boxPadX * 2, boxH, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 196, 81, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      lineStrings.forEach((lineStr, lIdx) => {
        const y = baseSubY + lIdx * lineHeight;
        const grad = ctx.createLinearGradient(0, y - fontSize, 0, y + 6);
        grad.addColorStop(0, '#FEF08A');
        grad.addColorStop(0.5, accentColor);
        grad.addColorStop(1, '#B45309');
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = grad;
        ctx.fillText(lineStr, width / 2, y);
      });
    } else if (captionStyle === 'karaoke_fill') {
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      const totalChars = Math.max(1, lines.reduce((acc, ln) => acc + ln.map((s) => s.text).join('').length, 0));
      let charCursor = 0;
      lines.forEach((lineSegs, lIdx) => {
        const lineStr = lineSegs.map((s) => s.text).join('');
        const y = baseSubY + lIdx * lineHeight;
        const lineStartFrac = charCursor / totalChars;
        const lineEndFrac = (charCursor + lineStr.length) / totalChars;
        charCursor += lineStr.length;

        const sweep =
          progress <= lineStartFrac
            ? 0
            : progress >= lineEndFrac
            ? 1
            : (progress - lineStartFrac) / Math.max(0.01, lineEndFrac - lineStartFrac);

        const lw = ctx.measureText(lineStr).width;
        const leftX = width / 2 - lw / 2;

        ctx.strokeStyle = 'rgba(4, 6, 10, 0.94)';
        ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.22));
        ctx.strokeText(lineStr, width / 2, y);

        const grad = ctx.createLinearGradient(leftX, 0, leftX + Math.max(1, lw), 0);
        const edge = Math.max(0.001, Math.min(0.999, sweep));
        grad.addColorStop(0, accentColor);
        grad.addColorStop(edge, accentColor);
        grad.addColorStop(Math.min(1, edge + 0.02), '#F8FAFC');
        grad.addColorStop(1, '#F8FAFC');
        ctx.fillStyle = grad;
        ctx.fillText(lineStr, width / 2, y);
      });
    } else if (captionStyle === 'typewriter_fade') {
      let runningWordIdx = 0;
      const revealedWords = Math.max(1, Math.ceil(progress * Math.max(1, totalWords)));
      lines.forEach((lineSegs, lIdx) => {
        const lineText = lineSegs.map((s) => s.text).join('');
        const totalLineW = ctx.measureText(lineText).width;
        const segWidths = lineSegs.map((s) => ctx.measureText(s.text).width);
        const y = baseSubY + lIdx * lineHeight;

        ctx.fillStyle = 'rgba(8, 10, 14, 0.68)';
        ctx.beginPath();
        ctx.roundRect(width / 2 - totalLineW / 2 - 14, y - fontSize * 1.04, totalLineW + 28, fontSize * 1.4, 5);
        ctx.fill();

        let cursorX = width / 2 - totalLineW / 2;
        ctx.textAlign = 'left';
        lineSegs.forEach((seg, sIdx) => {
          if (seg.isWord) {
            const visible = runningWordIdx < revealedWords;
            const isLead = runningWordIdx === revealedWords - 1;
            if (visible) {
              ctx.fillStyle = isLead ? accentColor : '#F8FAFC';
              ctx.fillText(seg.text, cursorX, y);
              if (isLead && Math.floor(currentTime * 4) % 2 === 0) {
                ctx.fillStyle = accentColor;
                ctx.fillRect(cursorX + segWidths[sIdx] + 2, y - fontSize * 0.85, 2.5, fontSize * 0.98);
              }
            }
            runningWordIdx++;
          } else if (runningWordIdx <= revealedWords) {
            ctx.fillStyle = '#E4E4E7';
            ctx.fillText(seg.text, cursorX, y);
          }
          cursorX += segWidths[sIdx];
        });
      });
    } else if (captionStyle === 'broadcast_lower') {
      const lineStrings = lines.map((lineSegs) => lineSegs.map((s) => s.text).join(''));
      const maxMeasured = Math.max(...lineStrings.map((l) => ctx.measureText(l).width));
      const padX = 22;
      const barW = 5;
      const topY = baseSubY - fontSize * 1.08;
      const boxH = lineStrings.length * lineHeight + fontSize * 0.36;
      const boxX = width / 2 - maxMeasured / 2 - padX;
      ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
      ctx.fillRect(boxX, topY, maxMeasured + padX * 2, boxH);
      ctx.fillStyle = accentColor;
      ctx.fillRect(boxX, topY, barW, boxH);
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      lineStrings.forEach((lineStr, lIdx) => {
        ctx.fillText(lineStr, width / 2 + 2, baseSubY + lIdx * lineHeight);
      });
    } else if (captionStyle === 'outline_clean') {
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(5, 6, 8, 0.94)';
      ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.22));
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 10;
      lines.forEach((lineSegs, lIdx) => {
        const lineStr = lineSegs.map((s) => s.text).join('');
        const y = baseSubY + lIdx * lineHeight;
        ctx.strokeText(lineStr, width / 2, y);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(lineStr, width / 2, y);
      });
    } else {
      // 'cinema_box' default
      ctx.textAlign = 'center';
      const lineStrings = lines.map((lineSegs) => lineSegs.map((s) => s.text).join(''));
      const maxMeasured = Math.max(...lineStrings.map((l) => ctx.measureText(l).width));
      const boxPadX = 18;
      const topY = baseSubY - fontSize * 1.08;
      const boxH = lineStrings.length * lineHeight + fontSize * 0.35;
      ctx.fillStyle = 'rgba(8, 10, 14, 0.78)';
      ctx.beginPath();
      ctx.roundRect(width / 2 - maxMeasured / 2 - boxPadX, topY, maxMeasured + boxPadX * 2, boxH, 6);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      lineStrings.forEach((lineStr, lIdx) => {
        ctx.fillText(lineStr, width / 2, baseSubY + lIdx * lineHeight);
      });
    }
    ctx.restore();
  }

  // Director's Safe Guides (Rule of Thirds + 85% Title Safe + Center Crosshair)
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

    // Title-safe 85% boundary
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    const safePadX = width * 0.075;
    const safePadY = innerH * 0.075;
    ctx.strokeRect(safePadX, innerTop + safePadY, width - safePadX * 2, innerH - safePadY * 2);
    ctx.setLineDash([]);

    // Center crosshair
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.moveTo(width / 2 - 10, height / 2);
    ctx.lineTo(width / 2 + 10, height / 2);
    ctx.moveTo(width / 2, height / 2 - 10);
    ctx.lineTo(width / 2, height / 2 + 10);
    ctx.stroke();
    ctx.restore();
  }

  // Transparent 3D Brand Logo Overlay (inset inside letterbox bounds when 2.39:1)
  if (brandLogoCanvas && brandLogoCanvas.width > 0 && brandLogoCanvas.height > 0) {
    const pos = brandLogoOptions?.position ?? 'top_right';
    const sizePct = Math.max(8, Math.min(45, brandLogoOptions?.sizePct ?? 18));
    const opacity = Math.max(0.1, Math.min(1, brandLogoOptions?.opacity ?? 0.96));
    const baseDim = Math.min(width, Math.max(100, height - barHeight * 2));
    const lw = Math.round(baseDim * (sizePct / 100));
    const lh = Math.round((lw * brandLogoCanvas.height) / Math.max(1, brandLogoCanvas.width));
    const padX = Math.round(baseDim * 0.038);
    const padY = Math.round(baseDim * 0.038) + barHeight;

    let lx = width - lw - padX;
    let ly = padY;
    if (pos === 'top_left') {
      lx = padX;
      ly = padY;
    } else if (pos === 'bottom_right') {
      lx = width - lw - padX;
      ly = height - lh - padY;
    } else if (pos === 'bottom_left') {
      lx = padX;
      ly = height - lh - padY;
    }

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(brandLogoCanvas, lx, ly, lw, lh);
    ctx.restore();
  }
}
